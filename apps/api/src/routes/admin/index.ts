// =============================================================================
// Medgnosis API — Admin routes
// All routes require authenticated admin role.
// Actual table schemas:
//   app_users: id (uuid), first_name, last_name, email, role, is_active, last_login_at
//   audit_log: id (uuid), user_id (uuid→app_users.id), action, resource_type, resource_id, details (jsonb), ip_address, user_agent, created_at
//   etl_log:   etl_log_id, source_system, load_status, rows_inserted, created_date
//   _migrations: id, name, applied_at
// =============================================================================

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import identityReviewRoutes from './identityReview.js';
import commandRoutes from './command.js';
import adminQueueRoutes from './queues.js';
import adminDataGovernanceRoutes from './dataGovernance.js';
import adminAiGovernanceRoutes from './aiGovernance.js';
import {
  enqueueEtlJob,
  estimateEtlDryRun,
  executeEtlJob,
  getEtlJobStatus,
  type EtlJobKind,
} from '../../workers/etl-pipeline.js';
import {
  generateDeidentifiedCohort,
} from '../../services/omopExport.js';
import { sql } from '@medgnosis/db';
import { getSolrClient, isSolrAvailable } from '../../plugins/solr.js';
import { config } from '../../config.js';
import { fetchOidcDiscovery } from '../../services/auth/oidc/discovery.js';
import { getOidcProviderConfig } from '../../services/auth/oidc/providerConfig.js';
import {
  recordAuthProviderTestEvent,
  type AuthProviderTestEventInput,
} from '../../services/auth/providerHealth.js';
import { getDeepDependencyHealth, getSystemHealth } from '../../services/systemHealth.js';
import { getRouteTelemetrySnapshot } from '../../services/routeTelemetry.js';
import { getAuditOutboxDepth } from '../../services/auditOutbox.js';
import {
  dispatchEhrSyncAlertSnapshot,
  ehrSyncAlertAuditDetails,
} from '../../services/ehr/syncAlerts.js';
import {
  dispatchSystemAlertSnapshot,
  systemAlertAuditDetails,
  getSystemAlertingStatus,
} from '../../services/systemAlerts.js';
import {
  createPendingPasswordHash,
  createUserInvite,
  sendInviteEmail,
  type CreatedInvite,
} from '../../services/auth/invites.js';
import {
  buildMeasureExport,
  exportAuditDetails,
  isExportArtifact,
  MeasureExportError,
  type ExportArtifact,
  type ExportRequest,
} from '../../services/measureExports.js';

interface AuthProviderRow {
  provider_type: string;
  display_name: string;
  enabled: boolean;
  settings: Record<string, unknown>;
  updated_at: string;
}

interface AdminUserScopeRow {
  id: string;
  role: string;
  is_active: boolean;
  org_id: number | null;
}

interface OmopCohortCriteria {
  min_age?: number;
  max_age?: number;
  conditions?: string[];
}

const VISIBLE_AUTH_PROVIDER_TYPES = ['local', 'oidc'] as const;
const MANAGED_AUTH_PROVIDER_TYPES = ['oidc'] as const;

type VisibleAuthProviderType = (typeof VISIBLE_AUTH_PROVIDER_TYPES)[number];
type ManagedAuthProviderType = (typeof MANAGED_AUTH_PROVIDER_TYPES)[number];

function isVisibleAuthProviderType(value: string): value is VisibleAuthProviderType {
  return (VISIBLE_AUTH_PROVIDER_TYPES as readonly string[]).includes(value);
}

function isManagedAuthProviderType(value: string): value is ManagedAuthProviderType {
  return (MANAGED_AUTH_PROVIDER_TYPES as readonly string[]).includes(value);
}

function requestAdminOrgId(request: FastifyRequest): number | null {
  return positiveIntFromUnknown(request.user.org_id);
}

function positiveIntFromUnknown(value: unknown): number | null {
  if (Array.isArray(value)) return null;
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim().length > 0
      ? Number(value)
      : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function isGlobalAdminRequest(request: FastifyRequest): boolean {
  return request.user.role === 'super_admin';
}

function adminScopeError(reply: FastifyReply) {
  return reply.status(403).send({
    success: false,
    error: {
      code: 'ADMIN_ORG_SCOPE_REQUIRED',
      message: 'Admin organization scope is required for this operation',
    },
  });
}

async function requireAdminUserInScope(
  request: FastifyRequest,
  reply: FastifyReply,
  userId: string,
): Promise<AdminUserScopeRow | undefined> {
  const orgId = requestAdminOrgId(request);
  if (!isGlobalAdminRequest(request) && orgId === null) {
    await adminScopeError(reply);
    return undefined;
  }

  const [target] = isGlobalAdminRequest(request)
    ? await sql<AdminUserScopeRow[]>`
        SELECT id, role, is_active, org_id
        FROM public.app_users
        WHERE id = ${userId}::uuid
      `
    : await sql<AdminUserScopeRow[]>`
        SELECT id, role, is_active, org_id
        FROM public.app_users
        WHERE id = ${userId}::uuid
          AND org_id = ${orgId}
      `;

  if (!target) {
    await reply.status(404).send({ success: false, error: { message: 'User not found' } });
    return undefined;
  }

  if (target.role === 'super_admin' && !isGlobalAdminRequest(request)) {
    await reply.status(403).send({
      success: false,
      error: { message: 'Only a super-admin can modify a super-admin account' },
    });
    return undefined;
  }

  return target;
}

function listFromUnknown(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return undefined;
}

function normalizeProviderSettings(settings: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  const stringKeys = [
    'label',
    'discovery_url',
    'client_id',
    'client_secret_ref',
    'redirect_uri',
  ];

  for (const key of stringKeys) {
    const value = settings[key];
    if (typeof value === 'string') normalized[key] = value.trim();
  }

  for (const key of ['scopes', 'allowed_groups', 'admin_groups']) {
    const list = listFromUnknown(settings[key]);
    if (list) normalized[key] = list;
  }

  return normalized;
}

function maskProvider(row: AuthProviderRow) {
  return {
    ...row,
    settings: Object.fromEntries(
      Object.entries(row.settings ?? {}).map(([key, value]) => [
        key,
        /secret|password|private_key/i.test(key) &&
        !/_ref$/i.test(key) &&
        typeof value === 'string' &&
        value.length > 0
          ? '__stored__'
          : value,
      ]),
    ),
  };
}

async function recordProviderTestEvidence(
  app: FastifyInstance,
  input: AuthProviderTestEventInput,
): Promise<void> {
  try {
    await recordAuthProviderTestEvent(input);
  } catch (err) {
    app.log.error(
      { err, provider_type: input.providerType, status: input.status },
      'Failed to record auth provider test evidence',
    );
  }
}

function positiveInt(value: unknown): number | null {
  if (typeof value === 'string' && !/^[1-9]\d*$/.test(value)) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function nonnegativeInt(value: unknown): number | null {
  if (typeof value === 'string' && !/^(0|[1-9]\d*)$/.test(value)) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseOmopCohortCriteria(value: unknown): { criteria: OmopCohortCriteria } | { error: string } {
  if (value === undefined || value === null) return { criteria: {} };
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'Request body must be an object' };
  }

  const body = value as Record<string, unknown>;
  const rawMinAge = body.min_age ?? body.minAge;
  const rawMaxAge = body.max_age ?? body.maxAge;
  let minAge: number | undefined;
  if (rawMinAge !== undefined) {
    const parsedMinAge = nonnegativeInt(rawMinAge);
    if (parsedMinAge === null) {
      return { error: 'min_age must be a non-negative integer' };
    }
    minAge = parsedMinAge;
  }
  let maxAge: number | undefined;
  if (rawMaxAge !== undefined) {
    const parsedMaxAge = nonnegativeInt(rawMaxAge);
    if (parsedMaxAge === null) {
      return { error: 'max_age must be a non-negative integer' };
    }
    maxAge = parsedMaxAge;
  }
  if (minAge !== undefined && maxAge !== undefined && minAge > maxAge) {
    return { error: 'min_age must be less than or equal to max_age' };
  }

  const rawConditions = body.conditions;
  let conditions: string[] | undefined;
  if (rawConditions !== undefined) {
    if (!Array.isArray(rawConditions)) {
      return { error: 'conditions must be an array of strings' };
    }
    conditions = rawConditions
      .map((condition) => (typeof condition === 'string' ? condition.trim() : ''))
      .filter(Boolean);
    if (conditions.length !== rawConditions.length) {
      return { error: 'conditions must be an array of non-empty strings' };
    }
    if (conditions.length > 50) {
      return { error: 'conditions must include at most 50 entries' };
    }
  }

  const criteria: OmopCohortCriteria = {};
  if (minAge !== undefined) criteria.min_age = minAge;
  if (maxAge !== undefined) criteria.max_age = maxAge;
  if (conditions !== undefined) criteria.conditions = conditions;
  return { criteria };
}

async function isLastActiveSuperAdmin(userId: string): Promise<boolean> {
  const [target] = await sql<{ role: string; is_active: boolean }[]>`
    SELECT role, is_active
    FROM public.app_users
    WHERE id = ${userId}::uuid
  `;

  if (target?.role !== 'super_admin' || !target.is_active) {
    return false;
  }

  const [remaining] = await sql<{ count: string }[]>`
    SELECT COUNT(*) AS count
    FROM public.app_users
    WHERE role = 'super_admin'
      AND is_active = TRUE
      AND id <> ${userId}::uuid
  `;

  return Number(remaining?.count ?? 0) === 0;
}

interface InviteRecipient {
  email: string;
  first_name: string;
}

interface RevokedInviteRow {
  id: string;
  user_id: string;
  expires_at: string;
  revoked_at: string;
}

async function sendInviteIfConfigured(
  app: FastifyInstance,
  recipient: InviteRecipient,
  invite: CreatedInvite,
): Promise<boolean> {
  try {
    return await sendInviteEmail({
      toEmail: recipient.email,
      firstName: recipient.first_name,
      activationUrl: invite.activationUrl,
      expiresAt: invite.invite.expires_at,
    });
  } catch (err) {
    app.log.error({ err, invite_id: invite.invite.id }, 'Failed to send invite email');
    return false;
  }
}

function invitePayload(invite: CreatedInvite, emailSent: boolean) {
  return {
    id: invite.invite.id,
    expires_at: invite.invite.expires_at,
    activation_url: invite.activationUrl,
    email_sent: emailSent,
  };
}

export default async function adminRoutes(app: FastifyInstance) {
  // Require admin role for all admin routes
  app.addHook('preHandler', app.authenticate);
  app.addHook('preHandler', app.requireRole(['admin']));

  // Identity steward review (EMPI) — inherits the admin hooks above.
  await app.register(identityReviewRoutes, { prefix: '/identity' });
  // Gold-standard Admin Console sub-plugins (all inherit authenticate + requireRole(['admin']))
  await app.register(commandRoutes);
  await app.register(adminQueueRoutes, { prefix: '/queues' });
  await app.register(adminDataGovernanceRoutes);
  await app.register(adminAiGovernanceRoutes, { prefix: '/ai' });

  // ---- Authentication Providers ----

  app.get('/auth-providers', { preHandler: app.requireSuperAdmin }, async () => {
    const providers = await sql<AuthProviderRow[]>`
      SELECT provider_type, display_name, enabled, settings, updated_at
      FROM public.auth_provider_settings
      ORDER BY provider_type
    `;

    return {
      success: true,
      data: { providers: providers.filter((provider) => isVisibleAuthProviderType(provider.provider_type)).map(maskProvider) },
    };
  });

  app.patch('/auth-providers/:type', { preHandler: app.requireSuperAdmin }, async (req, reply) => {
    const { type } = req.params as { type: string };
    const body = req.body as {
      display_name?: string;
      enabled?: boolean;
      settings?: Record<string, unknown>;
    };

    if (!isManagedAuthProviderType(type)) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'UNSUPPORTED_PROVIDER',
          message: 'Only OIDC provider settings are managed here; local auth is environment-controlled',
        },
      });
    }

    const [existing] = await sql<AuthProviderRow[]>`
      SELECT provider_type, display_name, enabled, settings, updated_at
      FROM public.auth_provider_settings
      WHERE provider_type = ${type}
    `;
    const nextSettings = {
      ...(existing?.settings ?? {}),
      ...normalizeProviderSettings(body.settings ?? {}),
    };

    const [provider] = await sql<AuthProviderRow[]>`
      INSERT INTO public.auth_provider_settings (
        provider_type, display_name, enabled, settings, updated_by, updated_at
      )
      VALUES (
        ${type},
        ${body.display_name?.trim() || existing?.display_name || type.toUpperCase()},
        ${body.enabled ?? existing?.enabled ?? false},
        ${JSON.stringify(nextSettings)}::jsonb,
        ${req.user.sub}::uuid,
        NOW()
      )
      ON CONFLICT (provider_type)
      DO UPDATE SET
        display_name = EXCLUDED.display_name,
        enabled = EXCLUDED.enabled,
        settings = EXCLUDED.settings,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING provider_type, display_name, enabled, settings, updated_at
    `;

    await req.auditLog('auth_provider_update', 'auth_provider', type, {
      provider_type: type,
      enabled: provider?.enabled ?? false,
    });

    return { success: true, data: { provider: provider ? maskProvider(provider) : null } };
  });

  app.post('/auth-providers/:type/test', { preHandler: app.requireSuperAdmin }, async (req, reply) => {
    const { type } = req.params as { type: string };
    if (type !== 'oidc') {
      return reply.status(400).send({
        success: false,
        error: { code: 'UNSUPPORTED_TEST', message: 'Only OIDC provider tests are currently supported' },
      });
    }

    const startedAt = Date.now();
    let clientConfigured: boolean | null = null;
    let redirectUri: string | null = null;

    try {
      const provider = await getOidcProviderConfig();
      clientConfigured = Boolean(provider.clientId);
      redirectUri = provider.redirectUri;
      const discovery = await fetchOidcDiscovery(provider.discoveryUrl);
      await recordProviderTestEvidence(app, {
        providerType: 'oidc',
        status: 'ok',
        testedBy: req.user.sub,
        responseMs: Date.now() - startedAt,
        issuer: discovery.issuer,
        authorizationEndpoint: discovery.authorization_endpoint,
        tokenEndpoint: discovery.token_endpoint,
        jwksUri: discovery.jwks_uri,
        clientConfigured,
        redirectUri,
      });
      await req.auditLog('auth_provider_test', 'auth_provider', 'oidc', {
        provider_type: 'oidc',
        status: 'ok',
        client_configured: clientConfigured,
      });
      return {
        success: true,
        data: {
          issuer: discovery.issuer,
          authorization_endpoint: discovery.authorization_endpoint,
          token_endpoint: discovery.token_endpoint,
          jwks_uri: discovery.jwks_uri,
          client_configured: Boolean(provider.clientId),
          redirect_uri: provider.redirectUri,
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await recordProviderTestEvidence(app, {
        providerType: 'oidc',
        status: 'error',
        testedBy: req.user.sub,
        responseMs: Date.now() - startedAt,
        clientConfigured,
        redirectUri,
        errorCode: 'PROVIDER_TEST_FAILED',
        errorMessage: message,
      });
      await req.auditLog('auth_provider_test', 'auth_provider', 'oidc', {
        provider_type: 'oidc',
        status: 'error',
        client_configured: clientConfigured,
        error_code: 'PROVIDER_TEST_FAILED',
      });
      return reply.status(502).send({
        success: false,
        error: { code: 'PROVIDER_TEST_FAILED', message },
      });
    }
  });

  // ---- System Health ----

  app.get('/system-health', { preHandler: app.requirePermission('admin:system-health') }, async () => {
    return {
      success: true,
      data: await getSystemHealth(),
    };
  });

  app.get('/system-health/deps', { preHandler: app.requirePermission('admin:system-health') }, async () => {
    return {
      success: true,
      data: await getDeepDependencyHealth(),
    };
  });

  app.get('/telemetry/routes', { preHandler: app.requirePermission('admin:system-health') }, async () => {
    const [telemetry, auditOutboxDepth] = await Promise.all([
      getRouteTelemetrySnapshot(25),
      getAuditOutboxDepth(),
    ]);
    return {
      success: true,
      data: {
        ...telemetry,
        audit_outbox_depth: auditOutboxDepth,
      },
    };
  });

  app.post('/system-health/ehr-sync-alerts/dispatch', { preHandler: app.requirePermission('admin:system-health') }, async (req) => {
    const result = await dispatchEhrSyncAlertSnapshot();
    await req.auditLog(
      'ehr_sync_alert_dispatch',
      'ehr_sync_alert',
      'manual',
      ehrSyncAlertAuditDetails(result, 'manual'),
    );
    return {
      success: true,
      data: { ehrSyncAlertDispatch: result },
    };
  });

  app.get('/system-health/system-alerts/status', { preHandler: app.requirePermission('admin:system-health') }, async () => {
    return {
      success: true,
      data: { systemAlertingStatus: await getSystemAlertingStatus() },
    };
  });

  app.post('/system-health/system-alerts/dispatch', { preHandler: app.requirePermission('admin:system-health') }, async (req) => {
    const result = await dispatchSystemAlertSnapshot();
    await req.auditLog(
      'system_alert_dispatch',
      'system_alert',
      'manual',
      systemAlertAuditDetails(result, 'manual'),
    );
    return {
      success: true,
      data: { systemAlertDispatch: result },
    };
  });

  // ---- OMOP Cohort Definition ----

  app.post('/omop/cohort', async (req, reply) => {
    const parsed = parseOmopCohortCriteria(req.body);
    if ('error' in parsed) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: parsed.error },
      });
    }

    const data = await generateDeidentifiedCohort(parsed.criteria);
    await req.auditLog('omop_deidentified_cohort_generate', 'omop_cohort', undefined, {
      minAgePresent: parsed.criteria.min_age !== undefined,
      maxAgePresent: parsed.criteria.max_age !== undefined,
      conditionCount: parsed.criteria.conditions?.length ?? 0,
      returnedRows: data.length,
    });
    return { success: true, data: { cohort: data, count: data.length } };
  });

  app.get('/providers', async (req, reply) => {
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);

    const query = req.query as { q?: string; limit?: string };
    const search = typeof query.q === 'string' ? query.q.trim() : '';
    const parsedLimit = Number(query.limit ?? 100);
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(Math.floor(parsedLimit), 200) : 100;
    const likePattern = `%${search}%`;

    const providers = isGlobalAdminRequest(req)
      ? await sql`
          SELECT
            provider_id,
            first_name,
            last_name,
            display_name,
            npi_number,
            specialty,
            email,
            org_id
          FROM phm_edw.provider
          WHERE active_ind = 'Y'
            AND (
              ${search} = ''
              OR first_name ILIKE ${likePattern}
              OR last_name ILIKE ${likePattern}
              OR COALESCE(display_name, '') ILIKE ${likePattern}
              OR COALESCE(npi_number, '') ILIKE ${likePattern}
              OR COALESCE(email, '') ILIKE ${likePattern}
            )
          ORDER BY last_name NULLS LAST, first_name NULLS LAST, provider_id
          LIMIT ${limit}
        `
      : await sql`
          SELECT
            provider_id,
            first_name,
            last_name,
            display_name,
            npi_number,
            specialty,
            email,
            org_id
          FROM phm_edw.provider
          WHERE active_ind = 'Y'
            AND org_id = ${orgId}
            AND (
              ${search} = ''
              OR first_name ILIKE ${likePattern}
              OR last_name ILIKE ${likePattern}
              OR COALESCE(display_name, '') ILIKE ${likePattern}
              OR COALESCE(npi_number, '') ILIKE ${likePattern}
              OR COALESCE(email, '') ILIKE ${likePattern}
            )
          ORDER BY last_name NULLS LAST, first_name NULLS LAST, provider_id
          LIMIT ${limit}
        `;

    return { success: true, data: { providers } };
  });

  app.get('/users', async (req, reply) => {
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);

    const users = isGlobalAdminRequest(req)
      ? await sql`
          SELECT
            u.id, u.email, u.first_name, u.last_name, u.role, u.org_id, u.provider_id, u.is_active,
            u.mfa_enabled, u.ai_consent_given_at,
            u.created_at, u.last_login_at,
            p.first_name   AS provider_first_name,
            p.last_name    AS provider_last_name,
            p.display_name AS provider_display_name,
            p.npi_number   AS provider_npi,
            (
              SELECT COUNT(*)::int
              FROM public.refresh_tokens rt
              WHERE rt.user_id = u.id
                AND rt.revoked = FALSE
                AND rt.expires_at > NOW()
            ) AS active_session_count,
            CASE
              WHEN pending_invite.id IS NULL THEN NULL
              ELSE jsonb_build_object(
                'id', pending_invite.id,
                'expires_at', pending_invite.expires_at::text,
                'created_at', pending_invite.created_at::text,
                'status',
                  CASE
                    WHEN pending_invite.expires_at <= NOW() THEN 'expired'
                    ELSE 'pending'
                  END
              )
            END AS pending_invite
          FROM public.app_users u
          LEFT JOIN phm_edw.provider p ON p.provider_id = u.provider_id AND p.active_ind = 'Y'
          LEFT JOIN LATERAL (
            SELECT i.id, i.expires_at, i.created_at
            FROM public.app_user_invites i
            WHERE i.user_id = u.id
              AND i.accepted_at IS NULL
              AND i.revoked_at IS NULL
            ORDER BY i.created_at DESC
            LIMIT 1
          ) pending_invite ON TRUE
          ORDER BY u.created_at DESC
        `
      : await sql`
          SELECT
            u.id, u.email, u.first_name, u.last_name, u.role, u.org_id, u.provider_id, u.is_active,
            u.mfa_enabled, u.ai_consent_given_at,
            u.created_at, u.last_login_at,
            p.first_name   AS provider_first_name,
            p.last_name    AS provider_last_name,
            p.display_name AS provider_display_name,
            p.npi_number   AS provider_npi,
            (
              SELECT COUNT(*)::int
              FROM public.refresh_tokens rt
              WHERE rt.user_id = u.id
                AND rt.revoked = FALSE
                AND rt.expires_at > NOW()
            ) AS active_session_count,
            CASE
              WHEN pending_invite.id IS NULL THEN NULL
              ELSE jsonb_build_object(
                'id', pending_invite.id,
                'expires_at', pending_invite.expires_at::text,
                'created_at', pending_invite.created_at::text,
                'status',
                  CASE
                    WHEN pending_invite.expires_at <= NOW() THEN 'expired'
                    ELSE 'pending'
                  END
              )
            END AS pending_invite
          FROM public.app_users u
          LEFT JOIN phm_edw.provider p ON p.provider_id = u.provider_id AND p.active_ind = 'Y'
          LEFT JOIN LATERAL (
            SELECT i.id, i.expires_at, i.created_at
            FROM public.app_user_invites i
            WHERE i.user_id = u.id
              AND i.accepted_at IS NULL
              AND i.revoked_at IS NULL
            ORDER BY i.created_at DESC
            LIMIT 1
          ) pending_invite ON TRUE
          WHERE u.org_id = ${orgId}
            AND u.role <> 'super_admin'
          ORDER BY u.created_at DESC
        `;
    return { success: true, data: { users } };
  });

  app.get('/users/:id/sessions', async (req, reply) => {
    const { id } = req.params as { id: string };
    const target = await requireAdminUserInScope(req, reply, id);
    if (target === undefined) return reply;

    const sessions = await sql`
      SELECT
        id,
        created_at::text AS created_at,
        expires_at::text AS expires_at,
        last_used_at::text AS last_used_at,
        user_agent,
        ip_address,
        (revoked = FALSE AND expires_at > NOW()) AS is_active
      FROM public.refresh_tokens
      WHERE user_id = ${id}::uuid
      ORDER BY created_at DESC
      LIMIT 25
    `;
    return { success: true, data: { sessions } };
  });

  app.post('/users/:id/revoke-sessions', async (req, reply) => {
    const { id } = req.params as { id: string };
    const target = await requireAdminUserInScope(req, reply, id);
    if (target === undefined) return reply;

    const revoked = await sql<{ id: string }[]>`
      UPDATE public.refresh_tokens
      SET revoked = TRUE, revoked_at = NOW()
      WHERE user_id = ${id}::uuid
        AND revoked = FALSE
      RETURNING id
    `;

    await req.auditLog('user_sessions_revoke', 'app_user', id, {
      revoked_count: revoked.length,
    });
    return { success: true, data: { revoked_count: revoked.length } };
  });

  app.post('/users', async (req, reply) => {
    const { email, first_name, last_name, role, org_id, orgId, provider_id } = req.body as {
      email: string;
      first_name: string;
      last_name?: string;
      role?: string;
      org_id?: string | number;
      orgId?: string | number;
      provider_id?: string | number | null;
    };
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const trimmedFirstName = typeof first_name === 'string' ? first_name.trim() : '';
    const trimmedLastName = typeof last_name === 'string' ? last_name.trim() : '';

    if (!normalizedEmail || !trimmedFirstName) {
      return reply.status(400).send({ success: false, error: { message: 'email and first_name are required' } });
    }

    const validRoles = ['provider', 'analyst', 'admin', 'super_admin', 'care_coordinator'];
    const resolvedRole = validRoles.includes(role ?? '') ? role! : 'provider';

    if (resolvedRole === 'super_admin' && req.user.role !== 'super_admin') {
      return reply.status(403).send({
        success: false,
        error: { message: 'Only a super-admin can create another super-admin' },
      });
    }
    const adminOrgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && adminOrgId === null) return adminScopeError(reply);
    const requestedOrgValue = org_id ?? orgId;
    const requestedOrgId = requestedOrgValue === undefined ? null : positiveIntFromUnknown(requestedOrgValue);
    if (requestedOrgValue !== undefined && requestedOrgId === null) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_ORG_ID',
          message: 'org_id must be a positive integer',
        },
      });
    }

    let targetOrgId: number | null;
    if (isGlobalAdminRequest(req)) {
      targetOrgId = resolvedRole === 'super_admin' ? null : (requestedOrgId ?? adminOrgId);
      if (targetOrgId === null) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'TARGET_ORG_REQUIRED',
            message: 'org_id is required when creating non-super-admin users',
          },
        });
      }
    } else {
      targetOrgId = adminOrgId;
    }

    let resolvedProviderId: number | null = null;
    if (provider_id !== undefined && provider_id !== null && provider_id !== '') {
      const parsedProviderId = positiveIntFromUnknown(provider_id);
      if (parsedProviderId === null) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'INVALID_PROVIDER_ID',
            message: 'provider_id must be a positive integer',
          },
        });
      }
      const [boundProvider] = isGlobalAdminRequest(req)
        ? await sql<{ provider_id: number }[]>`
            SELECT provider_id FROM phm_edw.provider
            WHERE provider_id = ${parsedProviderId} AND active_ind = 'Y'
          `
        : await sql<{ provider_id: number }[]>`
            SELECT provider_id FROM phm_edw.provider
            WHERE provider_id = ${parsedProviderId} AND org_id = ${targetOrgId} AND active_ind = 'Y'
          `;
      if (!boundProvider) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'INVALID_PROVIDER_ID',
            message: 'Provider not found or outside organization scope',
          },
        });
      }
      resolvedProviderId = boundProvider.provider_id;
    }

    const [existing] = await sql`SELECT id FROM public.app_users WHERE lower(email) = ${normalizedEmail}`;
    if (existing) {
      return reply.status(409).send({ success: false, error: { message: 'A user with this email already exists' } });
    }

    const pendingPasswordHash = await createPendingPasswordHash();
    const [user] = await sql`
      INSERT INTO public.app_users (email, first_name, last_name, role, org_id, password_hash, must_change_password, is_active, provider_id)
      VALUES (
        ${normalizedEmail},
        ${trimmedFirstName},
        ${trimmedLastName},
        ${resolvedRole},
        ${targetOrgId},
        ${pendingPasswordHash},
        FALSE,
        FALSE,
        ${resolvedProviderId}
      )
      RETURNING id, email, first_name, last_name, role, provider_id, is_active, created_at
    `;

    const invite = await createUserInvite({
      userId: String(user.id),
      createdBy: req.user.sub,
    });
    const emailSent = await sendInviteIfConfigured(app, {
      email: String(user.email),
      first_name: String(user.first_name),
    }, invite);
    await req.auditLog('user_invite_create', 'app_user', String(user.id), {
      invite_id: invite.invite.id,
      role: user.role,
      ...(resolvedProviderId !== null ? { provider_bound: true } : {}),
      email_sent: emailSent,
      expires_at: invite.invite.expires_at,
    });

    return { success: true, data: { user, invite: invitePayload(invite, emailSent) } };
  });

  app.post('/users/:id/resend-invite', async (req, reply) => {
    const { id } = req.params as { id: string };
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);
    const [user] = isGlobalAdminRequest(req) ? await sql<{
      id: string;
      email: string;
      first_name: string;
      last_name: string;
      role: string;
      is_active: boolean;
    }[]>`
      SELECT id, email, first_name, last_name, role, is_active
      FROM public.app_users
      WHERE id = ${id}::uuid
    ` : await sql<{
      id: string;
      email: string;
      first_name: string;
      last_name: string;
      role: string;
      is_active: boolean;
    }[]>`
      SELECT id, email, first_name, last_name, role, is_active
      FROM public.app_users
      WHERE id = ${id}::uuid
        AND org_id = ${orgId}
    `;

    if (!user) {
      return reply.status(404).send({ success: false, error: { message: 'User not found' } });
    }

    if (user.role === 'super_admin' && req.user.role !== 'super_admin') {
      return reply.status(403).send({
        success: false,
        error: { message: 'Only a super-admin can resend a super-admin invite' },
      });
    }

    if (user.is_active) {
      return reply.status(409).send({
        success: false,
        error: { message: 'User is already active' },
      });
    }

    const invite = await createUserInvite({
      userId: user.id,
      createdBy: req.user.sub,
    });
    const emailSent = await sendInviteIfConfigured(app, user, invite);
    await req.auditLog('user_invite_resend', 'app_user', user.id, {
      invite_id: invite.invite.id,
      role: user.role,
      email_sent: emailSent,
      expires_at: invite.invite.expires_at,
    });

    return { success: true, data: { user, invite: invitePayload(invite, emailSent) } };
  });

  app.post('/users/:id/revoke-invite', async (req, reply) => {
    const { id } = req.params as { id: string };
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);
    const [user] = isGlobalAdminRequest(req) ? await sql<{
      id: string;
      email: string;
      first_name: string;
      last_name: string;
      role: string;
      is_active: boolean;
    }[]>`
      SELECT id, email, first_name, last_name, role, is_active
      FROM public.app_users
      WHERE id = ${id}::uuid
    ` : await sql<{
      id: string;
      email: string;
      first_name: string;
      last_name: string;
      role: string;
      is_active: boolean;
    }[]>`
      SELECT id, email, first_name, last_name, role, is_active
      FROM public.app_users
      WHERE id = ${id}::uuid
        AND org_id = ${orgId}
    `;

    if (!user) {
      return reply.status(404).send({ success: false, error: { message: 'User not found' } });
    }

    if (user.role === 'super_admin' && req.user.role !== 'super_admin') {
      return reply.status(403).send({
        success: false,
        error: { message: 'Only a super-admin can revoke a super-admin invite' },
      });
    }

    if (user.is_active) {
      return reply.status(409).send({
        success: false,
        error: { message: 'User is already active' },
      });
    }

    const [invite] = await sql<RevokedInviteRow[]>`
      UPDATE public.app_user_invites
      SET revoked_at = NOW(),
          updated_at = NOW()
      WHERE id = (
        SELECT i.id
        FROM public.app_user_invites i
        WHERE i.user_id = ${id}::uuid
          AND i.accepted_at IS NULL
          AND i.revoked_at IS NULL
        ORDER BY i.created_at DESC
        LIMIT 1
      )
      RETURNING id, user_id, expires_at::text AS expires_at, revoked_at::text AS revoked_at
    `;

    if (!invite) {
      return reply.status(409).send({
        success: false,
        error: { message: 'No active invite exists for this user' },
      });
    }

    await req.auditLog('user_invite_revoke', 'app_user', user.id, {
      invite_id: invite.id,
      role: user.role,
      expires_at: invite.expires_at,
      revoked_at: invite.revoked_at,
    });

    return { success: true, data: { user, invite } };
  });

  app.patch('/users/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as {
      role?: string;
      is_active?: boolean;
      first_name?: string;
      last_name?: string;
      provider_id?: string | number | null;
    };
    const { role, is_active, first_name, last_name } = body;
    const hasProviderIdUpdate = Object.prototype.hasOwnProperty.call(body, 'provider_id');

    if (
      role === undefined &&
      is_active === undefined &&
      !first_name &&
      !last_name &&
      !hasProviderIdUpdate
    ) {
      return reply.status(400).send({ success: false, error: { message: 'No updates provided' } });
    }

    if (role === 'super_admin' && req.user.role !== 'super_admin') {
      return reply.status(403).send({
        success: false,
        error: { message: 'Only a super-admin can grant super-admin access' },
      });
    }

    const target = await requireAdminUserInScope(req, reply, id);
    if (target === undefined) return reply;

    let nextProviderId: number | null = null;
    if (hasProviderIdUpdate && body.provider_id !== null && body.provider_id !== '') {
      const parsedProviderId = positiveIntFromUnknown(body.provider_id);
      if (parsedProviderId === null) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'INVALID_PROVIDER_ID',
            message: 'provider_id must be a positive integer or null',
          },
        });
      }
      const [boundProvider] = isGlobalAdminRequest(req)
        ? await sql<{ provider_id: number }[]>`
            SELECT provider_id FROM phm_edw.provider
            WHERE provider_id = ${parsedProviderId} AND active_ind = 'Y'
          `
        : await sql<{ provider_id: number }[]>`
            SELECT provider_id FROM phm_edw.provider
            WHERE provider_id = ${parsedProviderId} AND org_id = ${target.org_id} AND active_ind = 'Y'
          `;
      if (!boundProvider) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'INVALID_PROVIDER_ID',
            message: 'Provider not found or outside organization scope',
          },
        });
      }
      nextProviderId = boundProvider.provider_id;
    }

    if ((role && role !== 'super_admin') || is_active === false) {
      const wouldRemoveLastSuperAdmin = await isLastActiveSuperAdmin(id);
      if (wouldRemoveLastSuperAdmin) {
        return reply.status(400).send({
          success: false,
          error: { message: 'At least one active super-admin must remain' },
        });
      }
    }

    const orgId = requestAdminOrgId(req);
    const [updated] = isGlobalAdminRequest(req)
      ? await sql`
          UPDATE public.app_users
          SET
            role        = COALESCE(${role ?? null}, role),
            is_active   = COALESCE(${is_active ?? null}, is_active),
            first_name  = COALESCE(${first_name ?? null}, first_name),
            last_name   = COALESCE(${last_name ?? null}, last_name),
            provider_id = CASE WHEN ${hasProviderIdUpdate} THEN ${nextProviderId}::int ELSE provider_id END,
            updated_at  = NOW()
          WHERE id = ${id}::uuid
          RETURNING id, email, first_name, last_name, role, provider_id, is_active
        `
      : await sql`
          UPDATE public.app_users
          SET
            role        = COALESCE(${role ?? null}, role),
            is_active   = COALESCE(${is_active ?? null}, is_active),
            first_name  = COALESCE(${first_name ?? null}, first_name),
            last_name   = COALESCE(${last_name ?? null}, last_name),
            provider_id = CASE WHEN ${hasProviderIdUpdate} THEN ${nextProviderId}::int ELSE provider_id END,
            updated_at  = NOW()
          WHERE id = ${id}::uuid
            AND org_id = ${orgId}
          RETURNING id, email, first_name, last_name, role, provider_id, is_active
        `;

    if (!updated) return reply.status(404).send({ success: false, error: { message: 'User not found' } });
    await req.auditLog('user_update', 'app_user', String(updated.id ?? id), {
      role_changed: role !== undefined,
      is_active_changed: is_active !== undefined,
      profile_changed: first_name !== undefined || last_name !== undefined,
      ...(hasProviderIdUpdate
        ? {
            provider_id_changed: true,
            provider_bound: updated.provider_id !== null && updated.provider_id !== undefined,
          }
        : {}),
      role: updated.role,
      is_active: updated.is_active,
    });
    return { success: true, data: { user: updated } };
  });

  app.delete('/users/:id', async (req, reply) => {
    const { id } = req.params as { id: string };

    const target = await requireAdminUserInScope(req, reply, id);
    if (target === undefined) return reply;

    const wouldRemoveLastSuperAdmin = await isLastActiveSuperAdmin(id);
    if (wouldRemoveLastSuperAdmin) {
      return reply.status(400).send({
        success: false,
        error: { message: 'At least one active super-admin must remain' },
      });
    }

    const orgId = requestAdminOrgId(req);
    const [updated] = isGlobalAdminRequest(req)
      ? await sql`
          UPDATE public.app_users
          SET is_active = FALSE, updated_at = NOW()
          WHERE id = ${id}::uuid
          RETURNING id, email, is_active
        `
      : await sql`
          UPDATE public.app_users
          SET is_active = FALSE, updated_at = NOW()
          WHERE id = ${id}::uuid
            AND org_id = ${orgId}
          RETURNING id, email, is_active
        `;

    if (!updated) return reply.status(404).send({ success: false, error: { message: 'User not found' } });
    await req.auditLog('user_deactivate', 'app_user', String(updated.id ?? id), {
      is_active: updated.is_active,
    });
    return { success: true, data: { user: updated } };
  });

  // ---- Audit Log ----
  // Schema: id (uuid), user_id (uuid), action, resource_type, resource_id, details (jsonb), ip_address, user_agent, created_at

  app.get('/audit-log/facets', async (req, reply) => {
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);

    const [actions, resourceTypes] = isGlobalAdminRequest(req)
      ? await Promise.all([
          sql<{ action: string; count: string }[]>`
            SELECT action, COUNT(*)::text AS count
            FROM public.audit_log
            GROUP BY action
            ORDER BY COUNT(*) DESC
            LIMIT 60
          `,
          sql<{ resource_type: string; count: string }[]>`
            SELECT COALESCE(resource_type, 'unspecified') AS resource_type, COUNT(*)::text AS count
            FROM public.audit_log
            GROUP BY 1
            ORDER BY COUNT(*) DESC
            LIMIT 40
          `,
        ])
      : await Promise.all([
          sql<{ action: string; count: string }[]>`
            SELECT al.action, COUNT(*)::text AS count
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE au.org_id = ${orgId}
            GROUP BY al.action
            ORDER BY COUNT(*) DESC
            LIMIT 60
          `,
          sql<{ resource_type: string; count: string }[]>`
            SELECT COALESCE(al.resource_type, 'unspecified') AS resource_type, COUNT(*)::text AS count
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE au.org_id = ${orgId}
            GROUP BY 1
            ORDER BY COUNT(*) DESC
            LIMIT 40
          `,
        ]);

    return {
      success: true,
      data: {
        actions: actions.map((r) => ({ action: r.action, count: Number(r.count) })),
        resourceTypes: resourceTypes.map((r) => ({ resourceType: r.resource_type, count: Number(r.count) })),
        isGlobalScope: isGlobalAdminRequest(req),
        orgId: isGlobalAdminRequest(req) ? null : orgId,
      },
    };
  });

  app.get('/audit-log/export', async (req, reply) => {
    const {
      format = 'json',
      event_type,
      resource_type,
      actor,
      from,
      to,
    } = req.query as {
      format?: string;
      event_type?: string;
      resource_type?: string;
      actor?: string;
      from?: string;
      to?: string;
    };
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);

    const exportFormat = format === 'csv' ? 'csv' : 'json';
    const actorPattern = actor?.trim() ? `%${actor.trim()}%` : null;
    const rows = isGlobalAdminRequest(req)
      ? await sql<Array<Record<string, unknown>>>`
          SELECT
            al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
            al.resource_id AS target_id, al.details::text AS description,
            al.ip_address, al.created_at::text AS created_at,
            au.email AS user_email
          FROM public.audit_log al
          LEFT JOIN public.app_users au ON al.user_id = au.id
          WHERE (${event_type ?? null}::text IS NULL OR al.action = ${event_type ?? null})
            AND (${resource_type ?? null}::text IS NULL OR al.resource_type = ${resource_type ?? null})
            AND (${actorPattern}::text IS NULL OR au.email ILIKE ${actorPattern})
            AND (${from ?? null}::text IS NULL OR al.created_at >= ${from ?? null}::timestamptz)
            AND (${to ?? null}::text IS NULL OR al.created_at <= ${to ?? null}::timestamptz)
          ORDER BY al.created_at DESC
          LIMIT 2000
        `
      : await sql<Array<Record<string, unknown>>>`
          SELECT
            al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
            al.resource_id AS target_id, al.details::text AS description,
            al.ip_address, al.created_at::text AS created_at,
            au.email AS user_email
          FROM public.audit_log al
          JOIN public.app_users au ON al.user_id = au.id
          WHERE au.org_id = ${orgId}
            AND (${event_type ?? null}::text IS NULL OR al.action = ${event_type ?? null})
            AND (${resource_type ?? null}::text IS NULL OR al.resource_type = ${resource_type ?? null})
            AND (${actorPattern}::text IS NULL OR au.email ILIKE ${actorPattern})
            AND (${from ?? null}::text IS NULL OR al.created_at >= ${from ?? null}::timestamptz)
            AND (${to ?? null}::text IS NULL OR al.created_at <= ${to ?? null}::timestamptz)
          ORDER BY al.created_at DESC
          LIMIT 2000
        `;

    await req.auditLog('audit_log_export', 'audit_log', exportFormat, {
      format: exportFormat,
      row_count: rows.length,
      filtered_action: Boolean(event_type),
      filtered_resource: Boolean(resource_type),
    });

    const timestamp = new Date().toISOString().slice(0, 10);
    if (exportFormat === 'csv') {
      const cols = ['audit_id', 'created_at', 'event_type', 'user_email', 'target_type', 'target_id', 'ip_address', 'description'];
      const esc = (v: unknown) => {
        const s = v === null || v === undefined ? '' : String(v);
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
      return {
        success: true,
        data: {
          filename: `medgnosis-audit-${timestamp}.csv`,
          contentType: 'text/csv;charset=utf-8',
          rowCount: rows.length,
          content: csv,
        },
      };
    }

    return {
      success: true,
      data: {
        filename: `medgnosis-audit-${timestamp}.json`,
        contentType: 'application/json;charset=utf-8',
        rowCount: rows.length,
        content: JSON.stringify(rows, null, 2),
      },
    };
  });

  app.get('/audit-log', async (req, reply) => {
    const {
      limit = '50',
      offset = '0',
      event_type,
      resource_type,
      actor,
      from,
      to,
      search,
    } = req.query as {
      limit?: string;
      offset?: string;
      event_type?: string;  // maps to audit_log.action
      resource_type?: string;
      actor?: string;
      from?: string;
      to?: string;
      search?: string;
    };
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);

    const hasAdvancedFilters = Boolean(resource_type || actor || from || to || search);
    const parsedLimit = Math.min(200, Math.max(1, Number(limit) || 50));
    const parsedOffset = Math.max(0, Number(offset) || 0);

    let logs: readonly unknown[];
    let countRows: readonly { count: number | string }[];

    if (!hasAdvancedFilters) {
      if (isGlobalAdminRequest(req)) {
        logs = event_type
          ? await sql`
            SELECT
              al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
              al.resource_id AS target_id, al.details::text AS description,
              al.ip_address, al.created_at,
              au.email AS user_email, au.first_name AS user_first_name, au.last_name AS user_last_name
            FROM public.audit_log al
            LEFT JOIN public.app_users au ON al.user_id = au.id
            WHERE al.action = ${event_type}
            ORDER BY al.created_at DESC
            LIMIT ${parsedLimit} OFFSET ${parsedOffset}
          `
          : await sql`
            SELECT
              al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
              al.resource_id AS target_id, al.details::text AS description,
              al.ip_address, al.created_at,
              au.email AS user_email, au.first_name AS user_first_name, au.last_name AS user_last_name
            FROM public.audit_log al
            LEFT JOIN public.app_users au ON al.user_id = au.id
            ORDER BY al.created_at DESC
            LIMIT ${parsedLimit} OFFSET ${parsedOffset}
          `;

        countRows = event_type
          ? await sql`SELECT COUNT(*) AS count FROM public.audit_log WHERE action = ${event_type}`
          : await sql`SELECT COUNT(*) AS count FROM public.audit_log`;
      } else {
        logs = event_type
          ? await sql`
            SELECT
              al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
              al.resource_id AS target_id, al.details::text AS description,
              al.ip_address, al.created_at,
              au.email AS user_email, au.first_name AS user_first_name, au.last_name AS user_last_name
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE al.action = ${event_type}
              AND au.org_id = ${orgId}
            ORDER BY al.created_at DESC
            LIMIT ${parsedLimit} OFFSET ${parsedOffset}
          `
          : await sql`
            SELECT
              al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
              al.resource_id AS target_id, al.details::text AS description,
              al.ip_address, al.created_at,
              au.email AS user_email, au.first_name AS user_first_name, au.last_name AS user_last_name
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE au.org_id = ${orgId}
            ORDER BY al.created_at DESC
            LIMIT ${parsedLimit} OFFSET ${parsedOffset}
          `;

        countRows = event_type
          ? await sql`
            SELECT COUNT(*) AS count
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE al.action = ${event_type}
              AND au.org_id = ${orgId}
          `
          : await sql`
            SELECT COUNT(*) AS count
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE au.org_id = ${orgId}
          `;
      }
    } else {
      const actorPat = actor?.trim() ? `%${actor.trim()}%` : null;
      const searchPat = search?.trim() ? `%${search.trim()}%` : null;
      if (isGlobalAdminRequest(req)) {
        [logs, countRows] = await Promise.all([
          sql`
            SELECT
              al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
              al.resource_id AS target_id, al.details::text AS description,
              al.ip_address, al.created_at,
              au.email AS user_email, au.first_name AS user_first_name, au.last_name AS user_last_name
            FROM public.audit_log al
            LEFT JOIN public.app_users au ON al.user_id = au.id
            WHERE (${event_type ?? null}::text IS NULL OR al.action = ${event_type ?? null})
              AND (${resource_type ?? null}::text IS NULL OR al.resource_type = ${resource_type ?? null})
              AND (${actorPat}::text IS NULL OR au.email ILIKE ${actorPat} OR (au.first_name || ' ' || COALESCE(au.last_name, '')) ILIKE ${actorPat})
              AND (${from ?? null}::text IS NULL OR al.created_at >= ${from ?? null}::timestamptz)
              AND (${to ?? null}::text IS NULL OR al.created_at <= ${to ?? null}::timestamptz)
              AND (${searchPat}::text IS NULL OR al.action ILIKE ${searchPat} OR COALESCE(al.resource_type, '') ILIKE ${searchPat} OR COALESCE(al.details::text, '') ILIKE ${searchPat})
            ORDER BY al.created_at DESC
            LIMIT ${parsedLimit} OFFSET ${parsedOffset}
          `,
          sql<{ count: string }[]>`
            SELECT COUNT(*)::text AS count
            FROM public.audit_log al
            LEFT JOIN public.app_users au ON al.user_id = au.id
            WHERE (${event_type ?? null}::text IS NULL OR al.action = ${event_type ?? null})
              AND (${resource_type ?? null}::text IS NULL OR al.resource_type = ${resource_type ?? null})
              AND (${actorPat}::text IS NULL OR au.email ILIKE ${actorPat} OR (au.first_name || ' ' || COALESCE(au.last_name, '')) ILIKE ${actorPat})
              AND (${from ?? null}::text IS NULL OR al.created_at >= ${from ?? null}::timestamptz)
              AND (${to ?? null}::text IS NULL OR al.created_at <= ${to ?? null}::timestamptz)
              AND (${searchPat}::text IS NULL OR al.action ILIKE ${searchPat} OR COALESCE(al.resource_type, '') ILIKE ${searchPat} OR COALESCE(al.details::text, '') ILIKE ${searchPat})
          `,
        ]);
      } else {
        [logs, countRows] = await Promise.all([
          sql`
            SELECT
              al.id AS audit_id, al.action AS event_type, al.resource_type AS target_type,
              al.resource_id AS target_id, al.details::text AS description,
              al.ip_address, al.created_at,
              au.email AS user_email, au.first_name AS user_first_name, au.last_name AS user_last_name
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE au.org_id = ${orgId}
              AND (${event_type ?? null}::text IS NULL OR al.action = ${event_type ?? null})
              AND (${resource_type ?? null}::text IS NULL OR al.resource_type = ${resource_type ?? null})
              AND (${actorPat}::text IS NULL OR au.email ILIKE ${actorPat} OR (au.first_name || ' ' || COALESCE(au.last_name, '')) ILIKE ${actorPat})
              AND (${from ?? null}::text IS NULL OR al.created_at >= ${from ?? null}::timestamptz)
              AND (${to ?? null}::text IS NULL OR al.created_at <= ${to ?? null}::timestamptz)
              AND (${searchPat}::text IS NULL OR al.action ILIKE ${searchPat} OR COALESCE(al.resource_type, '') ILIKE ${searchPat} OR COALESCE(al.details::text, '') ILIKE ${searchPat})
            ORDER BY al.created_at DESC
            LIMIT ${parsedLimit} OFFSET ${parsedOffset}
          `,
          sql<{ count: string }[]>`
            SELECT COUNT(*)::text AS count
            FROM public.audit_log al
            JOIN public.app_users au ON al.user_id = au.id
            WHERE au.org_id = ${orgId}
              AND (${event_type ?? null}::text IS NULL OR al.action = ${event_type ?? null})
              AND (${resource_type ?? null}::text IS NULL OR al.resource_type = ${resource_type ?? null})
              AND (${actorPat}::text IS NULL OR au.email ILIKE ${actorPat} OR (au.first_name || ' ' || COALESCE(au.last_name, '')) ILIKE ${actorPat})
              AND (${from ?? null}::text IS NULL OR al.created_at >= ${from ?? null}::timestamptz)
              AND (${to ?? null}::text IS NULL OR al.created_at <= ${to ?? null}::timestamptz)
              AND (${searchPat}::text IS NULL OR al.action ILIKE ${searchPat} OR COALESCE(al.resource_type, '') ILIKE ${searchPat} OR COALESCE(al.details::text, '') ILIKE ${searchPat})
          `,
        ]);
      }
    }

    const [{ count = 0 } = { count: 0 }] = countRows;
    return { success: true, data: { logs, total: Number(count) } };
  });

  // ---- ETL Status ----

  app.get('/etl-status', async () => {
    const [etlLogs, migrations, starCounts, matViews, edwTables] = await Promise.all([
      sql`
        SELECT source_system, load_status, rows_inserted, created_date AS created_at
        FROM phm_edw.etl_log
        ORDER BY created_date DESC
        LIMIT 15
      `.catch(() => []),
      sql`
        SELECT name AS migration_name, applied_at
        FROM public._migrations
        ORDER BY applied_at DESC
      `.catch(() => []),
      sql`
        SELECT
          (SELECT COUNT(*) FROM phm_star.fact_patient_composite)    AS composite_rows,
          (SELECT COUNT(*) FROM phm_star.fact_patient_bundle)        AS bundle_rows,
          (SELECT COUNT(*) FROM phm_star.fact_patient_bundle_detail) AS detail_rows,
          (SELECT COUNT(*) FROM phm_star.dim_patient)                AS dim_patient_rows,
          (SELECT COUNT(*) FROM phm_star.dim_provider)               AS dim_provider_rows,
          (SELECT COUNT(*) FROM phm_star.dim_care_gap_bundle)        AS dim_bundle_rows
      `.catch(() => [{}]),
      sql<{ view_name: string; is_populated: boolean; approx_rows: number }[]>`
        SELECT
          m.matviewname AS view_name,
          m.ispopulated AS is_populated,
          GREATEST(0, COALESCE(c.reltuples, 0))::bigint::int AS approx_rows
        FROM pg_matviews m
        LEFT JOIN pg_namespace n ON n.nspname = m.schemaname
        LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = m.matviewname
        WHERE m.schemaname = 'phm_star'
        ORDER BY m.matviewname ASC
      `.catch(() => [] as { view_name: string; is_populated: boolean; approx_rows: number }[]),
      sql<{ table_name: string; approx_rows: number }[]>`
        SELECT
          c.relname AS table_name,
          GREATEST(0, COALESCE(c.reltuples, 0))::bigint AS approx_rows
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'phm_edw'
          AND c.relname IN (
            'observation', 'medication_order', 'encounter', 'patient',
            'care_gap', 'problem_list', 'patient_flag', 'cohort_definition'
          )
        ORDER BY GREATEST(0, COALESCE(c.reltuples, 0)) DESC
      `.catch(() => [] as { table_name: string; approx_rows: number }[]),
    ]);

    return {
      success: true,
      data: {
        etl_logs:    etlLogs,
        migrations,
        star_counts: starCounts[0] ?? {},
        mat_views:   matViews,
        edw_tables:  edwTables.map((t) => ({ table_name: t.table_name, approx_rows: Number(t.approx_rows) })),
      },
    };
  });

  // ---- On-Demand ETL Pipeline Dry-Run, Async Queue & Runner ----

  app.post('/etl/dry-run', async (req, reply) => {
    const job = (req.body as { job?: string })?.job ?? 'mat_views';
    const allowedJobs: readonly EtlJobKind[] = ['mat_views', 'measures', 'cohort_flags', 'full_pipeline'];
    if (!allowedJobs.includes(job as EtlJobKind)) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Unsupported ETL job' },
      });
    }
    const estimate = await estimateEtlDryRun(job as EtlJobKind);
    return { success: true, data: estimate };
  });

  app.get<{ Params: { jobId: string } }>('/etl/jobs/:jobId', async (req, reply) => {
    const status = await getEtlJobStatus(req.params.jobId);
    if (!status) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'ETL job not found' },
      });
    }
    return { success: true, data: status };
  });

  app.post('/etl/run', async (req, reply) => {
    const body = (req.body as { job?: string; mode?: 'async' | 'sync'; reason?: string }) ?? {};
    const job = body.job ?? 'mat_views';
    const allowedJobs: readonly EtlJobKind[] = ['mat_views', 'measures', 'cohort_flags', 'full_pipeline'];
    if (!allowedJobs.includes(job as EtlJobKind)) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Unsupported ETL job' },
      });
    }

    if (body.mode === 'async') {
      try {
        const queued = await enqueueEtlJob({
          job: job as EtlJobKind,
          triggeredBy: req.user.email ?? req.user.sub,
          reason: body.reason?.trim() || undefined,
        });
        await req.auditLog('etl_run_queued', 'etl_pipeline', job, {
          job,
          mode: 'async',
          reason_provided: Boolean(body.reason?.trim()),
        });
        return reply.status(202).send({
          success: true,
          data: { ...queued, job },
        });
      } catch (err) {
        app.log.warn({ err, job }, 'Async BullMQ enqueue failed; falling back to inline ETL execution');
      }
    }

    const result = await executeEtlJob(job as EtlJobKind);
    const allOk = result.status === 'success';
    await req.auditLog('etl_run', 'etl_pipeline', job, {
      job,
      all_ok: allOk,
      total_duration_ms: result.total_duration_ms,
      steps: result.steps.length,
    });

    return reply.status(allOk ? 200 : 207).send({
      success: allOk,
      data: result,
    });
  });

  // ---- Reporting Artifact Exports (Phase 5) ----
  // Admin-gated, audited downloads of the reporting artifacts for a measure +
  // period: QRDA Cat I/III, QPP JSON, DEQM Gaps-in-Care, and FHIR MeasureReport.
  // The generators live in services/measureExports.ts (this route only wires
  // params -> generator -> envelope). Every artifact is returned with an
  // explicit submissionReadiness.validated === false: artifacts are well-formed
  // but NOT submission-ready until external validation (Cypress/CVU+ for QRDA,
  // CMS QPP sandbox for QPP) has run. The AUDIT row is PHI-safe: measure code +
  // artifact type + period + COUNTS only — never patient identifiers or content.

  app.post('/measure-exports/:measureCode/:artifact', async (req, reply) => {
    const { measureCode, artifact } = req.params as { measureCode: string; artifact: string };
    if (!isExportArtifact(artifact)) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'artifact must be one of: qrda-cat1, qrda-cat3, qpp, deqm, measure-report',
        },
      });
    }

    const body = (req.body ?? {}) as {
      periodStart?: unknown;
      periodEnd?: unknown;
      sampleLimit?: unknown;
    };
    const periodStart = typeof body.periodStart === 'string' && body.periodStart.trim().length > 0
      ? body.periodStart.trim()
      : undefined;
    const periodEnd = typeof body.periodEnd === 'string' && body.periodEnd.trim().length > 0
      ? body.periodEnd.trim()
      : undefined;
    if ((periodStart && !periodEnd) || (!periodStart && periodEnd)) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'periodStart and periodEnd must be provided together' },
      });
    }
    const sampleLimit = body.sampleLimit === undefined ? undefined : positiveInt(body.sampleLimit);
    if (body.sampleLimit !== undefined && sampleLimit === null) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'sampleLimit must be a positive integer' },
      });
    }

    const exportRequest: ExportRequest = {
      measureCode,
      period: periodStart && periodEnd ? { start: periodStart, end: periodEnd } : undefined,
      sampleLimit: sampleLimit ?? undefined,
    };

    let result;
    try {
      result = await buildMeasureExport(artifact as ExportArtifact, exportRequest);
    } catch (err) {
      if (err instanceof MeasureExportError) {
        return reply.status(err.statusCode).send({
          success: false,
          error: { code: err.code, message: err.message },
        });
      }
      const message = err instanceof Error ? err.message : String(err);
      return reply.status(500).send({
        success: false,
        error: { code: 'MEASURE_EXPORT_FAILED', message },
      });
    }

    await req.auditLog(
      'measure_artifact_export',
      'measure_export',
      `${measureCode}:${artifact}`,
      exportAuditDetails(result),
    );

    return reply.send({
      success: true,
      data: {
        artifact: result.artifact,
        filename: result.filename,
        contentType: result.contentType,
        content: result.content,
        submissionReadiness: result.submissionReadiness,
        meta: result.meta,
      },
    });
  });

  // ---- Solr Status ----

  app.get('/solr-status', async (_request, reply) => {
    const solr = getSolrClient();
    if (!solr) {
      return reply.send({
        success: true,
        data: {
          available: false,
          enabled: config.solrEnabled,
          message: 'Solr is not available',
        },
      });
    }

    const [searchStatus, clinicalStatus, searchPing, clinicalPing] =
      await Promise.all([
        solr.coreStatus('search').catch(() => null),
        solr.coreStatus('clinical').catch(() => null),
        solr.ping('search'),
        solr.ping('clinical'),
      ]);

    return reply.send({
      success: true,
      data: {
        available: isSolrAvailable(),
        searchCore: { healthy: searchPing, status: searchStatus },
        clinicalCore: { healthy: clinicalPing, status: clinicalStatus },
      },
    });
  });
}
