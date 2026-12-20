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
  refreshAllStarMatViews,
  type EtlJobKind,
} from '../../workers/etl-pipeline.js';
import {
  exportPatientsToOmop,
  exportConditionsToOmop,
  exportMeasurementsToOmop,
  generateDeidentifiedCohort,
} from '../../services/omopExport.js';
import { sql } from '@medgnosis/db';
import { getMeasureEvaluator } from '../../services/measureEvaluator.js';
import { getSolrClient, isSolrAvailable } from '../../plugins/solr.js';
import { config } from '../../config.js';
import { fetchOidcDiscovery } from '../../services/auth/oidc/discovery.js';
import { getOidcProviderConfig } from '../../services/auth/oidc/providerConfig.js';
import {
  recordAuthProviderTestEvent,
  type AuthProviderTestEventInput,
} from '../../services/auth/providerHealth.js';
import { getSystemHealth } from '../../services/systemHealth.js';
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
  listMeasurePromotionConfigs,
  updateMeasurePromotionConfig,
  promoteMeasureToCqlAuthoritative,
  MeasurePromotionError,
  type MeasurePromotionMode,
  type PromoteMeasureToCqlAuthoritativeResult,
} from '../../services/measureReconciliation.js';
import {
  generateMeasureSemanticDriftDossier,
  getMeasureSemanticDriftDetail,
  listMeasureSemanticDriftWorklist,
  setDriftReviewState,
  setDriftAssignee,
  addDriftComment,
  listDriftComments,
  isDriftReviewState,
  DRIFT_REVIEW_STATES,
  MeasureSemanticDriftError,
} from '../../services/measureSemanticDriftDossier.js';
import {
  getQdmBridgeOperationalStatus,
  listQdmBridgeIssues,
  listQdmBridgeRuns,
  type QdmBridgeIssueSeverity,
  type QdmBridgeIssueStatus,
  type QdmBridgeOperation,
  type QdmBridgeRunStatus,
} from '../../services/qdm/bridgeOps.js';
import {
  isQdmBridgeIssueTriageState,
  setQdmBridgeIssueTriageState,
} from '../../services/qdm/issueTriage.js';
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

const PROMOTION_MODES: MeasurePromotionMode[] = [
  'sql_only',
  'cql_shadow',
  'cql_authoritative',
  'manual_hold',
];
const QDM_BRIDGE_OPERATIONS: QdmBridgeOperation[] = [
  'normalization',
  'cql_shadow_refresh',
  'star_refresh',
  'reconciliation',
  'semantic_drift_dossier',
  'promotion_validation',
  'manual_review',
];
const QDM_BRIDGE_RUN_STATUSES: QdmBridgeRunStatus[] = ['running', 'completed', 'failed', 'canceled'];
const QDM_BRIDGE_ISSUE_SEVERITIES: QdmBridgeIssueSeverity[] = ['info', 'warning', 'error', 'critical'];
const QDM_BRIDGE_ISSUE_STATUSES: QdmBridgeIssueStatus[] = [
  'open',
  'acknowledged',
  'resolved',
  'suppressed',
];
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

function optionalEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !allowed.includes(value as T)) return null;
  return value as T;
}

function mapMeasurePromotionError(err: unknown, reply: FastifyReply) {
  if (err instanceof MeasurePromotionError) {
    const details = safePromotionErrorDetails(err.details);
    return reply.status(err.statusCode).send({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(Object.keys(details).length > 0 ? { details } : {}),
      },
    });
  }
  if (err instanceof MeasureSemanticDriftError) {
    return reply.status(err.statusCode).send({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }
  const message = err instanceof Error ? err.message : String(err);
  return reply.status(500).send({
    success: false,
    error: { code: 'PROMOTION_GOVERNANCE_FAILED', message },
  });
}

interface PromotionAttemptAuditInput {
  measureCode: string;
  reconciliationRunId: number;
  measureReportId: number;
  qdmRunId?: string | null;
  dryRunRequested?: boolean;
  requireFullPopulation?: boolean;
  statementTimeoutMs?: number;
}

function promotionAttemptBaseAuditDetails(input: PromotionAttemptAuditInput): Record<string, unknown> {
  const details: Record<string, unknown> = {
    measureCode: input.measureCode,
    reconciliationRunId: input.reconciliationRunId,
    measureReportId: input.measureReportId,
    qdmRunIdPresent: typeof input.qdmRunId === 'string' && input.qdmRunId.trim().length > 0,
    dryRunRequested: input.dryRunRequested === true,
    requireFullPopulation: input.requireFullPopulation !== false,
  };
  if (input.statementTimeoutMs !== undefined) details.statementTimeoutMs = input.statementTimeoutMs;
  return details;
}

function promotionCoverageAuditDetails(
  coverage: PromoteMeasureToCqlAuthoritativeResult['coverage'] | null | undefined,
): Record<string, unknown> | undefined {
  if (!coverage) return undefined;
  return {
    evidenceRowsSeen: Number(coverage.evidenceRowsSeen ?? 0),
    evidenceRowsPromotable: Number(coverage.evidenceRowsPromotable ?? 0),
    distinctPatientKeys: Number(coverage.distinctPatientKeys ?? 0),
    distinctMeasureKeys: Number(coverage.distinctMeasureKeys ?? 0),
    expectedInitialPopulation: coverage.expectedInitialPopulation ?? null,
  };
}

function promotionMaterializationAuditDetails(
  materialization: PromoteMeasureToCqlAuthoritativeResult['materialization'] | null | undefined,
): Record<string, unknown> | undefined {
  if (!materialization) return undefined;
  return {
    measureReportId: Number(materialization.measureReportId),
    source: materialization.source,
    evaluationScope: materialization.evaluationScope,
    evidenceRowsSeen: Number(materialization.evidenceRowsSeen),
    evidenceRowsPromoted: Number(materialization.evidenceRowsPromoted),
    evidenceRowsSkipped: Number(materialization.evidenceRowsSkipped),
    resultRowsUpserted: Number(materialization.resultRowsUpserted),
    selectedEvidenceRows: Number(materialization.qdmEvidenceSelected),
    bridgeRowsUpserted: Number(materialization.bridgeRowsUpserted),
    factEvidenceRowsUpserted: Number(materialization.factEvidenceRowsUpserted),
  };
}

function promotionSuccessAuditDetails(input: PromotionAttemptAuditInput & {
  promotion: PromoteMeasureToCqlAuthoritativeResult;
}): Record<string, unknown> {
  const details: Record<string, unknown> = {
    ...promotionAttemptBaseAuditDetails(input),
    status: input.promotion.dryRun ? 'dry_run' : 'promoted',
    rowsPromoted: input.promotion.rowsPromoted,
    promotionMode: input.promotion.config?.promotionMode,
    authoritativeSource: input.promotion.config?.authoritativeSource,
    evaluatorSource: input.promotion.config?.evaluatorSource,
  };
  const coverage = promotionCoverageAuditDetails(input.promotion.coverage);
  const materialization = promotionMaterializationAuditDetails(input.promotion.materialization);
  if (coverage) details.coverage = coverage;
  if (materialization) details.materialization = materialization;
  return details;
}

function promotionFailureAuditDetails(input: PromotionAttemptAuditInput & {
  err: unknown;
}): Record<string, unknown> {
  const details: Record<string, unknown> = {
    ...promotionAttemptBaseAuditDetails(input),
    status: 'failed',
  };
  if (input.err instanceof MeasurePromotionError || input.err instanceof MeasureSemanticDriftError) {
    details.errorCode = input.err.code;
    details.httpStatus = input.err.statusCode;
    const errorDetails = safePromotionErrorDetails(input.err.details);
    if (Object.keys(errorDetails).length > 0) details.errorDetails = errorDetails;
  } else {
    details.errorCode = 'PROMOTION_GOVERNANCE_FAILED';
    details.httpStatus = 500;
  }
  return details;
}

function safePromotionErrorDetails(details?: Record<string, unknown>): Record<string, unknown> {
  if (!details) return {};
  const sanitized: Record<string, unknown> = {};
  copyStringDetail(sanitized, details, 'evaluationScope');
  copyStringDetail(sanitized, details, 'status');
  copyStringDetail(sanitized, details, 'reportMeasureCode');
  copyStringDetail(sanitized, details, 'measureCode');
  copyStringDetail(sanitized, details, 'reportType');
  copyBooleanDetail(sanitized, details, 'promotionEligible');
  copyBooleanDetail(sanitized, details, 'agree');
  copyNumberDetail(sanitized, details, 'configuredArtifactId');
  copyNumberDetail(sanitized, details, 'latestArtifactId');
  copyNumberDetail(sanitized, details, 'runArtifactId');
  copyNumberDetail(sanitized, details, 'reconciliationMeasureReportId');
  copyNumberDetail(sanitized, details, 'measureReportId');
  copyNumberDetail(sanitized, details, 'tolerance');
  copyNumberDetail(sanitized, details, 'evidenceRowsSeen');
  copyNumberDetail(sanitized, details, 'evidenceRowsPromotable');
  copyNumberDetail(sanitized, details, 'distinctPatientKeys');
  copyNumberDetail(sanitized, details, 'distinctMeasureKeys');
  copyNullableNumberDetail(sanitized, details, 'expectedInitialPopulation');
  copyPopulationCountsDetail(sanitized, details, 'deltas');
  copyPopulationCountsDetail(sanitized, details, 'reportCounts');
  copyPopulationCountsDetail(sanitized, details, 'runCqlCounts');
  copyPeriodDetail(sanitized, details, 'reportPeriod');
  copyPeriodDetail(sanitized, details, 'reconciliationPeriod');
  return sanitized;
}

function copyStringDetail(target: Record<string, unknown>, source: Record<string, unknown>, key: string) {
  const value = source[key];
  if (typeof value === 'string') target[key] = value;
}

function copyBooleanDetail(target: Record<string, unknown>, source: Record<string, unknown>, key: string) {
  const value = source[key];
  if (typeof value === 'boolean') target[key] = value;
}

function copyNumberDetail(target: Record<string, unknown>, source: Record<string, unknown>, key: string) {
  const value = source[key];
  if (typeof value === 'number' && Number.isFinite(value)) target[key] = value;
}

function copyNullableNumberDetail(target: Record<string, unknown>, source: Record<string, unknown>, key: string) {
  const value = source[key];
  if (value === null) {
    target[key] = null;
    return;
  }
  copyNumberDetail(target, source, key);
}

function copyPopulationCountsDetail(target: Record<string, unknown>, source: Record<string, unknown>, key: string) {
  const value = source[key];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const record = value as Record<string, unknown>;
  const counts: Record<string, number> = {};
  for (const countKey of ['denominator', 'numerator', 'exclusion'] as const) {
    if (typeof record[countKey] === 'number' && Number.isFinite(record[countKey])) {
      counts[countKey] = record[countKey];
    }
  }
  if (Object.keys(counts).length > 0) target[key] = counts;
}

function copyPeriodDetail(target: Record<string, unknown>, source: Record<string, unknown>, key: string) {
  const value = source[key];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const record = value as Record<string, unknown>;
  const period: Record<string, string> = {};
  if (typeof record.start === 'string') period.start = record.start;
  if (typeof record.end === 'string') period.end = record.end;
  if (Object.keys(period).length > 0) target[key] = period;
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

  // ---- OMOP CDM Export ----

  app.get('/omop/persons', async () => {
    const data = await exportPatientsToOmop();
    return { success: true, data: { persons: data, count: data.length } };
  });

  // A malformed patient_id must be rejected: falling through to `undefined`
  // would silently widen a single-patient export to the all-patient sample.
  function omopPatientFilter(req: FastifyRequest, reply: FastifyReply): { patientId?: number } | null {
    const { patient_id } = req.query as { patient_id?: string };
    if (patient_id === undefined) return {};
    const patientId = positiveInt(patient_id);
    if (patientId === null) {
      void reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'patient_id must be a positive integer' },
      });
      return null;
    }
    return { patientId };
  }

  app.get('/omop/conditions', async (req, reply) => {
    const filter = omopPatientFilter(req, reply);
    if (!filter) return reply;
    const data = await exportConditionsToOmop(filter.patientId);
    return { success: true, data: { conditions: data, count: data.length } };
  });

  app.get('/omop/measurements', async (req, reply) => {
    const filter = omopPatientFilter(req, reply);
    if (!filter) return reply;
    const data = await exportMeasurementsToOmop(filter.patientId);
    return { success: true, data: { measurements: data, count: data.length } };
  });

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

  // ---- System Stats ----

  app.get('/stats', async () => {
    const [patients, providers, openGaps, starBundle, starComposite, etlLog] = await Promise.all([
      sql`SELECT COUNT(*) AS count FROM phm_edw.patient`,
      sql`SELECT COUNT(*) AS count FROM phm_edw.provider`,
      sql`SELECT COUNT(*) AS count FROM phm_edw.care_gap WHERE resolved_date IS NULL`,
      sql`SELECT COUNT(*) AS count FROM phm_star.fact_patient_bundle`,
      sql`SELECT COUNT(*) AS count FROM phm_star.fact_patient_composite`,
      sql`SELECT load_status, source_system, rows_inserted, created_date
          FROM phm_edw.etl_log ORDER BY created_date DESC LIMIT 1`,
    ]);

    const lastEtl = etlLog[0] ?? null;

    return {
      success: true,
      data: {
        total_providers:        Number(providers[0].count),
        active_patients:        Number(patients[0].count),
        open_care_gaps:         Number(openGaps[0].count),
        star_bundle_rows:       Number(starBundle[0].count),
        star_composite_rows:    Number(starComposite[0].count),
        last_etl_status:        lastEtl?.load_status ?? null,
        last_etl_system:        lastEtl?.source_system ?? null,
        last_etl_rows_inserted: lastEtl ? Number(lastEtl.rows_inserted) : null,
        last_etl_at:            lastEtl?.created_date ?? null,
      },
    };
  });

  // ---- User Management ----

  app.get('/users', async (req, reply) => {
    const orgId = requestAdminOrgId(req);
    if (!isGlobalAdminRequest(req) && orgId === null) return adminScopeError(reply);

    const users = isGlobalAdminRequest(req)
      ? await sql`
          SELECT
            u.id, u.email, u.first_name, u.last_name, u.role, u.is_active,
            u.mfa_enabled, u.ai_consent_given_at,
            u.created_at, u.last_login_at,
            p.first_name AS provider_first_name,
            p.last_name  AS provider_last_name,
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
          LEFT JOIN phm_edw.provider p ON p.email = u.email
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
            u.id, u.email, u.first_name, u.last_name, u.role, u.is_active,
            u.mfa_enabled, u.ai_consent_given_at,
            u.created_at, u.last_login_at,
            p.first_name AS provider_first_name,
            p.last_name  AS provider_last_name,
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
          LEFT JOIN phm_edw.provider p ON p.email = u.email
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
    const { email, first_name, last_name, role, org_id, orgId } = req.body as {
      email: string;
      first_name: string;
      last_name?: string;
      role?: string;
      org_id?: string | number;
      orgId?: string | number;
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

    const [existing] = await sql`SELECT id FROM public.app_users WHERE lower(email) = ${normalizedEmail}`;
    if (existing) {
      return reply.status(409).send({ success: false, error: { message: 'A user with this email already exists' } });
    }

    const pendingPasswordHash = await createPendingPasswordHash();
    const [user] = await sql`
      INSERT INTO public.app_users (email, first_name, last_name, role, org_id, password_hash, must_change_password, is_active)
      VALUES (
        ${normalizedEmail},
        ${trimmedFirstName},
        ${trimmedLastName},
        ${resolvedRole},
        ${targetOrgId},
        ${pendingPasswordHash},
        FALSE,
        FALSE
      )
      RETURNING id, email, first_name, last_name, role, is_active, created_at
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
    const { role, is_active, first_name, last_name } = req.body as {
      role?: string;
      is_active?: boolean;
      first_name?: string;
      last_name?: string;
    };

    if (role === undefined && is_active === undefined && !first_name && !last_name) {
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
            role       = COALESCE(${role ?? null}, role),
            is_active  = COALESCE(${is_active ?? null}, is_active),
            first_name = COALESCE(${first_name ?? null}, first_name),
            last_name  = COALESCE(${last_name ?? null}, last_name),
            updated_at = NOW()
          WHERE id = ${id}::uuid
          RETURNING id, email, first_name, last_name, role, is_active
        `
      : await sql`
          UPDATE public.app_users
          SET
            role       = COALESCE(${role ?? null}, role),
            is_active  = COALESCE(${is_active ?? null}, is_active),
            first_name = COALESCE(${first_name ?? null}, first_name),
            last_name  = COALESCE(${last_name ?? null}, last_name),
            updated_at = NOW()
          WHERE id = ${id}::uuid
            AND org_id = ${orgId}
          RETURNING id, email, first_name, last_name, role, is_active
        `;

    if (!updated) return reply.status(404).send({ success: false, error: { message: 'User not found' } });
    await req.auditLog('user_update', 'app_user', String(updated.id ?? id), {
      role_changed: role !== undefined,
      is_active_changed: is_active !== undefined,
      profile_changed: first_name !== undefined || last_name !== undefined,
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

  // ---- FHIR Endpoints ----

  app.get('/fhir-endpoints', async () => {
    const endpoints = await sql`
      SELECT * FROM phm_edw.fhir_endpoint
      WHERE is_active = TRUE
      ORDER BY created_at DESC
    `;
    return { success: true, data: { endpoints } };
  });

  app.post('/fhir-endpoints', async (req) => {
    const { name, ehr_type, base_url, auth_type, version, notes } = req.body as {
      name: string;
      ehr_type: string;
      base_url: string;
      auth_type?: string;
      version?: string;
      notes?: string;
    };

    const [endpoint] = await sql`
      INSERT INTO phm_edw.fhir_endpoint (name, ehr_type, base_url, auth_type, version, notes)
      VALUES (
        ${name}, ${ehr_type}, ${base_url},
        ${auth_type ?? 'oauth2'}, ${version ?? 'R4'}, ${notes ?? null}
      )
      RETURNING *
    `;
    await req.auditLog('fhir_endpoint_create', 'fhir_endpoint', String(endpoint?.endpoint_id ?? ''), {
      ehr_type: endpoint?.ehr_type ?? ehr_type,
      auth_type: endpoint?.auth_type ?? auth_type ?? 'oauth2',
      version: endpoint?.version ?? version ?? 'R4',
    });
    return { success: true, data: { endpoint } };
  });

  app.patch('/fhir-endpoints/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { name, base_url, auth_type, status, version, notes } = req.body as {
      name?: string;
      base_url?: string;
      auth_type?: string;
      status?: string;
      version?: string;
      notes?: string;
    };

    const [endpoint] = await sql`
      UPDATE phm_edw.fhir_endpoint
      SET
        name       = COALESCE(${name ?? null}, name),
        base_url   = COALESCE(${base_url ?? null}, base_url),
        auth_type  = COALESCE(${auth_type ?? null}, auth_type),
        status     = COALESCE(${status ?? null}, status),
        version    = COALESCE(${version ?? null}, version),
        notes      = COALESCE(${notes ?? null}, notes),
        updated_at = NOW()
      WHERE endpoint_id = ${id}
      RETURNING *
    `;

    if (!endpoint) return reply.status(404).send({ success: false, error: { message: 'Endpoint not found' } });
    await req.auditLog('fhir_endpoint_update', 'fhir_endpoint', String(endpoint.endpoint_id ?? id), {
      fields_changed: {
        name: name !== undefined,
        base_url: base_url !== undefined,
        auth_type: auth_type !== undefined,
        status: status !== undefined,
        version: version !== undefined,
        notes: notes !== undefined,
      },
      status: endpoint.status ?? status ?? null,
    });
    return { success: true, data: { endpoint } };
  });

  app.delete('/fhir-endpoints/:id', async (req, reply) => {
    const { id } = req.params as { id: string };

    const [endpoint] = await sql`
      UPDATE phm_edw.fhir_endpoint
      SET is_active = FALSE, updated_at = NOW()
      WHERE endpoint_id = ${id}
      RETURNING endpoint_id
    `;

    if (!endpoint) return reply.status(404).send({ success: false, error: { message: 'Endpoint not found' } });
    await req.auditLog('fhir_endpoint_deactivate', 'fhir_endpoint', String(endpoint.endpoint_id ?? id), {
      is_active: false,
    });
    return { success: true };
  });

  interface FhirProbeResult {
    reachable: boolean;
    http_status: number | null;
    latency_ms: number;
    fhir_version: string | null;
    software_name: string | null;
    software_version: string | null;
    publisher: string | null;
    supported_resources: string[];
    total_resources: number;
    status: 'connected' | 'degraded' | 'disconnected';
    message: string;
    checked_at: string;
  }

  async function probeFhirEndpoint(baseUrl: string): Promise<FhirProbeResult> {
    const checked_at = new Date().toISOString();
    const start = Date.now();
    const cleaned = baseUrl.replace(/\/+$/, '');
    let metadataUrl: URL;
    try {
      metadataUrl = new URL(`${cleaned}/metadata`);
      if (!['http:', 'https:'].includes(metadataUrl.protocol)) {
        throw new Error('Only HTTP/HTTPS endpoints are supported');
      }
    } catch (err) {
      return {
        reachable: false,
        http_status: null,
        latency_ms: Date.now() - start,
        fhir_version: null,
        software_name: null,
        software_version: null,
        publisher: null,
        supported_resources: [],
        total_resources: 0,
        status: 'disconnected',
        message: err instanceof Error ? err.message : 'Invalid FHIR URL',
        checked_at,
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(metadataUrl.toString(), {
        method: 'GET',
        headers: { Accept: 'application/fhir+json, application/json' },
        signal: controller.signal,
      });
      const latency_ms = Date.now() - start;

      if (res.status === 401 || res.status === 403) {
        return {
          reachable: true,
          http_status: res.status,
          latency_ms,
          fhir_version: null,
          software_name: null,
          software_version: null,
          publisher: null,
          supported_resources: [],
          total_resources: 0,
          status: 'degraded',
          message: `Reachable (${res.status}) — SMART/OAuth bearer token required for /metadata`,
          checked_at,
        };
      }

      if (!res.ok) {
        return {
          reachable: false,
          http_status: res.status,
          latency_ms,
          fhir_version: null,
          software_name: null,
          software_version: null,
          publisher: null,
          supported_resources: [],
          total_resources: 0,
          status: 'disconnected',
          message: `HTTP ${res.status} ${res.statusText || 'error'} from /metadata`,
          checked_at,
        };
      }

      const body = (await res.json().catch(() => null)) as {
        resourceType?: string;
        fhirVersion?: string;
        publisher?: string;
        software?: { name?: string; version?: string };
        rest?: Array<{ resource?: Array<{ type?: string }> }>;
      } | null;

      if (!body || body.resourceType !== 'CapabilityStatement') {
        return {
          reachable: true,
          http_status: res.status,
          latency_ms,
          fhir_version: body?.fhirVersion ?? null,
          software_name: body?.software?.name ?? null,
          software_version: body?.software?.version ?? null,
          publisher: body?.publisher ?? null,
          supported_resources: [],
          total_resources: 0,
          status: 'degraded',
          message: 'HTTP 200 received, but response was not a FHIR CapabilityStatement',
          checked_at,
        };
      }

      const allResources = Array.from(
        new Set(
          (body.rest ?? [])
            .flatMap((r) => r.resource ?? [])
            .map((r) => r.type)
            .filter((t): t is string => typeof t === 'string' && t.length > 0),
        ),
      );
      const priority = [
        'Patient',
        'Observation',
        'Condition',
        'MedicationRequest',
        'Encounter',
        'DiagnosticReport',
        'AllergyIntolerance',
        'Immunization',
        'CarePlan',
        'MeasureReport',
      ];
      const supported_resources = [
        ...priority.filter((p) => allResources.includes(p)),
        ...allResources.filter((r) => !priority.includes(r)),
      ].slice(0, 12);

      return {
        reachable: true,
        http_status: res.status,
        latency_ms,
        fhir_version: body.fhirVersion ?? null,
        software_name: body.software?.name ?? null,
        software_version: body.software?.version ?? null,
        publisher: body.publisher ?? null,
        supported_resources,
        total_resources: allResources.length,
        status: 'connected',
        message: `CapabilityStatement verified (${body.fhirVersion ?? 'R4'} · ${allResources.length} resources · ${latency_ms}ms)`,
        checked_at,
      };
    } catch (err) {
      const latency_ms = Date.now() - start;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        reachable: false,
        http_status: null,
        latency_ms,
        fhir_version: null,
        software_name: null,
        software_version: null,
        publisher: null,
        supported_resources: [],
        total_resources: 0,
        status: 'disconnected',
        message: isAbort
          ? 'Connection timed out after 6s probing /metadata'
          : err instanceof Error
            ? err.message
            : 'Network probe failed',
        checked_at,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  app.post('/fhir-endpoints/:id/test', async (req, reply) => {
    const { id } = req.params as { id: string };
    const [existing] = await sql<{ endpoint_id: number; base_url: string; version: string }[]>`
      SELECT endpoint_id, base_url, version FROM phm_edw.fhir_endpoint
      WHERE endpoint_id = ${id} AND is_active = TRUE
      LIMIT 1
    `;
    if (!existing) return reply.status(404).send({ success: false, error: { message: 'Endpoint not found' } });

    const probe = await probeFhirEndpoint(existing.base_url);
    const detectedVersion = probe.fhir_version?.startsWith('4.') ? 'R4' : existing.version;
    const [endpoint] = await sql`
      UPDATE phm_edw.fhir_endpoint
      SET status = ${probe.status},
          version = ${detectedVersion},
          updated_at = NOW()
      WHERE endpoint_id = ${id}
      RETURNING *
    `;

    await req.auditLog('fhir_endpoint_test', 'fhir_endpoint', String(existing.endpoint_id), {
      status: probe.status,
      http_status: probe.http_status,
      latency_ms: probe.latency_ms,
      fhir_version: probe.fhir_version,
      total_resources: probe.total_resources,
    });
    return { success: true, data: { endpoint, probe } };
  });

  app.post('/fhir-endpoints/:id/sync', async (req, reply) => {
    const { id } = req.params as { id: string };

    const [initial] = await sql<{ endpoint_id: number; base_url?: string; status?: string }[]>`
      UPDATE phm_edw.fhir_endpoint
      SET
        last_sync_at = NOW(),
        status       = 'connected',
        updated_at   = NOW()
      WHERE endpoint_id = ${id}
      RETURNING *
    `;

    if (!initial) return reply.status(404).send({ success: false, error: { message: 'Endpoint not found' } });

    if (typeof initial.base_url === 'string' && initial.base_url.trim().length > 0) {
      const probe = await probeFhirEndpoint(initial.base_url);
      const [endpoint] = await sql`
        UPDATE phm_edw.fhir_endpoint
        SET status = ${probe.status}, last_sync_at = NOW(), updated_at = NOW()
        WHERE endpoint_id = ${id}
        RETURNING *
      `;
      await req.auditLog('fhir_endpoint_sync', 'fhir_endpoint', String(initial.endpoint_id ?? id), {
        status: probe.status,
        synced: probe.reachable,
      });
      return { success: true, data: { endpoint: endpoint ?? initial, probe } };
    }

    await req.auditLog('fhir_endpoint_sync', 'fhir_endpoint', String(initial.endpoint_id ?? id), {
      status: initial.status ?? 'connected',
      synced: true,
    });
    return { success: true, data: { endpoint: initial } };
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

  // ---- Refresh Materialized Views ----

  app.post('/refresh-mat-views', async (req, reply) => {
    const startedAt = new Date();
    const mvSteps = await refreshAllStarMatViews();
    const results: Array<{ view: string; status: string; duration_ms: number; error?: string }> = mvSteps.map((s) => ({
      view: s.name,
      status: s.status,
      duration_ms: s.duration_ms,
      ...(s.detail ? { error: s.detail } : {}),
    }));

    // Also refresh measure results after mat views
    const mStart = Date.now();
    try {
      await getMeasureEvaluator().refresh();
      results.push({ view: 'fact_measure_result', status: 'ok', duration_ms: Date.now() - mStart });
    } catch (err) {
      results.push({ view: 'fact_measure_result', status: 'error', duration_ms: Date.now() - mStart, error: String(err) });
    }

    const allOk = results.every((r) => r.status === 'ok');
    await sql`
      INSERT INTO phm_edw.etl_log (source_system, load_start_timestamp, load_end_timestamp, rows_inserted, load_status, error_message)
      VALUES (
        'star_mat_views',
        ${startedAt},
        NOW(),
        ${results.filter((r) => r.status === 'ok').length},
        ${allOk ? 'success' : 'partial'},
        ${allOk ? null : results.filter((r) => r.status !== 'ok').map((r) => `${r.view}: ${r.error}`).join('; ').slice(0, 1800)}
      )
    `.catch(() => undefined);

    await req.auditLog('materialized_views_refresh', 'materialized_view', 'admin_refresh', {
      total: results.length,
      ok: results.filter((result) => result.status === 'ok').length,
      error: results.filter((result) => result.status === 'error').length,
      all_ok: allOk,
      views: results.map((result) => ({ view: result.view, status: result.status })),
    });
    return reply
      .status(allOk ? 200 : 207)
      .send({ success: allOk, data: { results } });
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

  // ---- Measure Promotion Governance ----

  app.get('/measure-promotion-configs', async (req, reply) => {
    const { measure_code, limit } = req.query as { measure_code?: string; limit?: string };
    const parsedLimit = limit === undefined ? undefined : positiveInt(limit);
    if (limit !== undefined && parsedLimit === null) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'limit must be a positive integer' },
      });
    }

    const configs = await listMeasurePromotionConfigs({
      measureCode: measure_code,
      limit: parsedLimit ?? undefined,
    });
    return reply.send({ success: true, data: { configs } });
  });

  app.patch('/measure-promotion-configs/:measureCode', async (req, reply) => {
    const { measureCode } = req.params as { measureCode: string };
    const body = req.body as {
      promotionMode?: string;
      tolerance?: number;
      evaluatorSource?: string;
      requireReconciliationAgreement?: boolean;
      metadata?: Record<string, unknown>;
    };

    if (body.promotionMode !== undefined && !PROMOTION_MODES.includes(body.promotionMode as MeasurePromotionMode)) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Unsupported promotionMode' },
      });
    }
    const parsedTolerance = body.tolerance === undefined ? undefined : nonnegativeInt(body.tolerance);
    if (body.tolerance !== undefined && parsedTolerance === null) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'tolerance must be a non-negative integer' },
      });
    }

    try {
      const config = await updateMeasurePromotionConfig({
        measureCode,
        promotionMode: body.promotionMode as MeasurePromotionMode | undefined,
        tolerance: parsedTolerance ?? undefined,
        evaluatorSource: body.evaluatorSource,
        requireReconciliationAgreement: body.requireReconciliationAgreement,
        metadata: body.metadata,
      });
      await req.auditLog('measure_promotion_config_update', 'measure_promotion_config', measureCode, {
        promotionMode: config.promotionMode,
        tolerance: config.tolerance,
        authoritativeSource: config.authoritativeSource,
      });
      return reply.send({ success: true, data: { config } });
    } catch (err) {
      return mapMeasurePromotionError(err, reply);
    }
  });

  app.post('/measure-promotion-configs/:measureCode/promote-cql-authoritative', async (req, reply) => {
    const { measureCode } = req.params as { measureCode: string };
    const body = req.body as {
      reconciliationRunId?: number;
      measureReportId?: number;
      qdmRunId?: string | null;
      dryRun?: boolean;
      requireFullPopulation?: boolean;
      statementTimeoutMs?: number;
    };
    const reconciliationRunId = positiveInt(body.reconciliationRunId);
    const measureReportId = positiveInt(body.measureReportId);
    if (reconciliationRunId === null || measureReportId === null) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'reconciliationRunId and measureReportId must be positive integers',
        },
      });
    }
    const parsedStatementTimeoutMs = body.statementTimeoutMs === undefined
      ? undefined
      : positiveInt(body.statementTimeoutMs);
    if (body.statementTimeoutMs !== undefined && parsedStatementTimeoutMs === null) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'statementTimeoutMs must be a positive integer' },
      });
    }
    const attemptAuditInput: PromotionAttemptAuditInput = {
      measureCode,
      reconciliationRunId,
      measureReportId,
      qdmRunId: body.qdmRunId,
      dryRunRequested: body.dryRun,
      requireFullPopulation: body.requireFullPopulation,
      statementTimeoutMs: parsedStatementTimeoutMs ?? undefined,
    };

    try {
      const promotion = await promoteMeasureToCqlAuthoritative({
        measureCode,
        reconciliationRunId,
        measureReportId,
        actorId: req.user.sub,
        qdmRunId: body.qdmRunId,
        dryRun: body.dryRun,
        requireFullPopulation: body.requireFullPopulation,
        statementTimeoutMs: parsedStatementTimeoutMs ?? undefined,
      });
      await req.auditLog(
        'measure_promotion_cql_authoritative_attempt',
        'measure_promotion_config',
        measureCode,
        promotionSuccessAuditDetails({ ...attemptAuditInput, promotion }),
      );
      if (!promotion.dryRun) {
        await req.auditLog('measure_promotion_cql_authoritative', 'measure_promotion_config', measureCode, {
          reconciliationRunId,
          measureReportId,
          rowsPromoted: promotion.rowsPromoted,
        });
      }
      return reply.send({ success: true, data: { promotion } });
    } catch (err) {
      try {
        await req.auditLog(
          'measure_promotion_cql_authoritative_attempt',
          'measure_promotion_config',
          measureCode,
          promotionFailureAuditDetails({ ...attemptAuditInput, err }),
        );
      } catch (auditErr) {
        req.log.error(
          { err: auditErr, measureCode, reconciliationRunId, measureReportId },
          'Failed to write measure promotion failure audit',
        );
      }
      return mapMeasurePromotionError(err, reply);
    }
  });

  app.post('/measure-promotion-configs/:measureCode/semantic-drift-dossier', async (req, reply) => {
    const { measureCode } = req.params as { measureCode: string };
    const body = (req.body ?? {}) as {
      reconciliationRunId?: number;
      measureReportId?: number;
      patientSampleLimit?: number;
      persist?: boolean;
    };
    const reconciliationRunId =
      body.reconciliationRunId === undefined ? undefined : positiveInt(body.reconciliationRunId);
    const measureReportId =
      body.measureReportId === undefined ? undefined : positiveInt(body.measureReportId);
    const patientSampleLimit =
      body.patientSampleLimit === undefined ? undefined : positiveInt(body.patientSampleLimit);
    if (
      (body.reconciliationRunId !== undefined && reconciliationRunId === null) ||
      (body.measureReportId !== undefined && measureReportId === null) ||
      (body.patientSampleLimit !== undefined && patientSampleLimit === null)
    ) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'reconciliationRunId, measureReportId, and patientSampleLimit must be positive integers when provided',
        },
      });
    }
    if (body.persist !== undefined && typeof body.persist !== 'boolean') {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'persist must be a boolean when provided' },
      });
    }

    try {
      const dossier = await generateMeasureSemanticDriftDossier({
        measureCode,
        reconciliationRunId: reconciliationRunId ?? undefined,
        measureReportId: measureReportId ?? undefined,
        patientSampleLimit: patientSampleLimit ?? undefined,
        persist: body.persist,
        actorId: req.user.sub,
      });
      await req.auditLog(
        'measure_semantic_drift_dossier_generate',
        'measure_semantic_drift_dossier',
        dossier.dossierId == null ? measureCode : String(dossier.dossierId),
        {
          measureCode,
          reconciliationRunId: dossier.reconciliationRunId,
          measureReportId: dossier.measureReportId,
          persisted: dossier.persisted,
          patientRowsPersisted: dossier.patientsPersisted,
          patientRowsReturned: dossier.patientRowsReturned,
        },
      );
      return reply.send({ success: true, data: { dossier } });
    } catch (err) {
      return mapMeasurePromotionError(err, reply);
    }
  });

  // ---- Refresh Measure Results ----

  app.post('/refresh-measures', async (req, reply) => {
    try {
      const result = await getMeasureEvaluator().refresh();

      await req.auditLog('measure_refresh', 'measure_result', undefined, {
        rowCount: result.rowCount,
        durationMs: result.durationMs,
      });

      return reply.send({
        success: true,
        data: {
          rows_refreshed: result.rowCount,
          duration_ms: result.durationMs,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return reply.status(500).send({
        success: false,
        error: { message: `Measure refresh failed: ${msg}` },
      });
    }
  });

  app.get('/measure-promotion-configs/:measureCode/semantic-drift-worklist', async (req, reply) => {
    const { measureCode } = req.params as { measureCode: string };
    const query = req.query as {
      dossierId?: string;
      denominatorDrift?: string;
      numeratorDrift?: string;
      exclusionDrift?: string;
      patientId?: string;
      limit?: string;
      offset?: string;
    };
    const dossierId = query.dossierId === undefined ? undefined : positiveInt(query.dossierId);
    const patientId = query.patientId === undefined ? undefined : positiveInt(query.patientId);
    const limit = query.limit === undefined ? undefined : positiveInt(query.limit);
    const offset = query.offset === undefined ? undefined : nonnegativeInt(query.offset);
    if (
      (query.dossierId !== undefined && dossierId === null) ||
      (query.patientId !== undefined && patientId === null) ||
      (query.limit !== undefined && limit === null) ||
      (query.offset !== undefined && offset === null)
    ) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'dossierId, patientId, and limit must be positive integers; offset must be non-negative',
        },
      });
    }

    try {
      const worklist = await listMeasureSemanticDriftWorklist({
        measureCode,
        dossierId: dossierId ?? undefined,
        denominatorDrift: query.denominatorDrift,
        numeratorDrift: query.numeratorDrift,
        exclusionDrift: query.exclusionDrift,
        patientId: patientId ?? undefined,
        limit: limit ?? undefined,
        offset: offset ?? undefined,
      });
      await req.auditLog(
        'measure_semantic_drift_worklist_view',
        'measure_semantic_drift_dossier',
        String(worklist.dossierId),
        {
          measureCode,
          dossierId: worklist.dossierId,
          filters: {
            denominatorDrift: worklist.filters.denominatorDrift,
            numeratorDrift: worklist.filters.numeratorDrift,
            exclusionDrift: worklist.filters.exclusionDrift,
            hasPatientFilter: worklist.filters.patientId !== null,
          },
          pagination: {
            limit: worklist.pagination.limit,
            offset: worklist.pagination.offset,
            returned: worklist.pagination.returned,
            total: worklist.pagination.total,
          },
        },
      );
      return reply.send({ success: true, data: { worklist } });
    } catch (err) {
      return mapMeasurePromotionError(err, reply);
    }
  });

  app.get('/measure-promotion-configs/:measureCode/semantic-drift-worklist/:dossierPatientId', async (req, reply) => {
    const { measureCode, dossierPatientId: rawDossierPatientId } = req.params as {
      measureCode: string;
      dossierPatientId: string;
    };
    const dossierPatientId = positiveInt(rawDossierPatientId);
    if (dossierPatientId === null) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'dossierPatientId must be a positive integer' },
      });
    }

    try {
      const detail = await getMeasureSemanticDriftDetail({ measureCode, dossierPatientId });
      await req.auditLog(
        'measure_semantic_drift_detail_view',
        'measure_semantic_drift_patient',
        String(detail.dossierPatientId),
        {
          measureCode,
          dossierId: detail.dossierId,
          dossierPatientId: detail.dossierPatientId,
          patientId: detail.worklistRow.patientId,
          patientRef: detail.worklistRow.patientRef,
          measureReportEvidenceId: detail.measureReportEvidence?.id ?? null,
          qdmEvidenceCount: detail.measureReportEvidence?.qdmEvidenceCount ?? 0,
          fhirSubjectReportPresent:
            detail.measureReportEvidence?.fhirSubjectReportPresent ?? false,
        },
      );
      return reply.send({ success: true, data: { detail } });
    } catch (err) {
      return mapMeasurePromotionError(err, reply);
    }
  });

  // ---- Semantic Drift Review Workflow (Phase 7) ----
  // PHI-safe by construction: audit details carry only measure code, drift id,
  // review state/assignee, and comment length — never patient identifiers or
  // comment bodies.

  app.patch(
    '/measure-promotion-configs/:measureCode/semantic-drift-worklist/:dossierPatientId/review-state',
    async (req, reply) => {
      const { measureCode, dossierPatientId: rawDossierPatientId } = req.params as {
        measureCode: string;
        dossierPatientId: string;
      };
      const dossierPatientId = positiveInt(rawDossierPatientId);
      if (dossierPatientId === null) {
        return reply.status(400).send({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'dossierPatientId must be a positive integer' },
        });
      }
      const body = (req.body ?? {}) as { reviewState?: string };
      if (!isDriftReviewState(body.reviewState)) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'BAD_REQUEST',
            message: `reviewState must be one of: ${DRIFT_REVIEW_STATES.join(', ')}`,
          },
        });
      }

      try {
        const review = await setDriftReviewState({
          measureCode,
          dossierPatientId,
          reviewState: body.reviewState,
          actorId: req.user.sub,
        });
        await req.auditLog(
          'measure_drift_review_state_update',
          'measure_semantic_drift_patient',
          String(review.dossierPatientId),
          {
            measureCode,
            dossierId: review.dossierId,
            dossierPatientId: review.dossierPatientId,
            reviewState: review.reviewState,
          },
        );
        return reply.send({ success: true, data: { review } });
      } catch (err) {
        return mapMeasurePromotionError(err, reply);
      }
    },
  );

  app.patch(
    '/measure-promotion-configs/:measureCode/semantic-drift-worklist/:dossierPatientId/assignee',
    async (req, reply) => {
      const { measureCode, dossierPatientId: rawDossierPatientId } = req.params as {
        measureCode: string;
        dossierPatientId: string;
      };
      const dossierPatientId = positiveInt(rawDossierPatientId);
      if (dossierPatientId === null) {
        return reply.status(400).send({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'dossierPatientId must be a positive integer' },
        });
      }
      const body = (req.body ?? {}) as { assigneeUserId?: string | null };
      if (
        body.assigneeUserId !== null &&
        body.assigneeUserId !== undefined &&
        typeof body.assigneeUserId !== 'string'
      ) {
        return reply.status(400).send({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'assigneeUserId must be a UUID string or null' },
        });
      }

      try {
        const review = await setDriftAssignee({
          measureCode,
          dossierPatientId,
          assigneeUserId: body.assigneeUserId ?? null,
          actorId: req.user.sub,
        });
        await req.auditLog(
          'measure_drift_review_assignee_update',
          'measure_semantic_drift_patient',
          String(review.dossierPatientId),
          {
            measureCode,
            dossierId: review.dossierId,
            dossierPatientId: review.dossierPatientId,
            assigned: review.assigneeUserId !== null,
            assigneeUserId: review.assigneeUserId,
          },
        );
        return reply.send({ success: true, data: { review } });
      } catch (err) {
        return mapMeasurePromotionError(err, reply);
      }
    },
  );

  app.get(
    '/measure-promotion-configs/:measureCode/semantic-drift-worklist/:dossierPatientId/comments',
    async (req, reply) => {
      const { measureCode, dossierPatientId: rawDossierPatientId } = req.params as {
        measureCode: string;
        dossierPatientId: string;
      };
      const dossierPatientId = positiveInt(rawDossierPatientId);
      if (dossierPatientId === null) {
        return reply.status(400).send({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'dossierPatientId must be a positive integer' },
        });
      }
      const query = req.query as { limit?: string };
      const limit = query.limit === undefined ? undefined : positiveInt(query.limit);
      if (query.limit !== undefined && limit === null) {
        return reply.status(400).send({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'limit must be a positive integer' },
        });
      }

      try {
        const comments = await listDriftComments({
          measureCode,
          dossierPatientId,
          limit: limit ?? undefined,
        });
        await req.auditLog(
          'measure_drift_comment_list',
          'measure_semantic_drift_patient',
          String(dossierPatientId),
          {
            measureCode,
            dossierPatientId,
            commentCount: comments.length,
          },
        );
        return reply.send({ success: true, data: { comments } });
      } catch (err) {
        return mapMeasurePromotionError(err, reply);
      }
    },
  );

  app.post(
    '/measure-promotion-configs/:measureCode/semantic-drift-worklist/:dossierPatientId/comments',
    async (req, reply) => {
      const { measureCode, dossierPatientId: rawDossierPatientId } = req.params as {
        measureCode: string;
        dossierPatientId: string;
      };
      const dossierPatientId = positiveInt(rawDossierPatientId);
      if (dossierPatientId === null) {
        return reply.status(400).send({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'dossierPatientId must be a positive integer' },
        });
      }
      const body = (req.body ?? {}) as { body?: unknown };
      if (typeof body.body !== 'string' || body.body.trim().length === 0) {
        return reply.status(400).send({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'body must be a non-empty string' },
        });
      }

      try {
        const comment = await addDriftComment({
          measureCode,
          dossierPatientId,
          body: body.body,
          actorId: req.user.sub,
        });
        await req.auditLog(
          'measure_drift_comment_add',
          'measure_semantic_drift_patient',
          String(comment.driftPatientId),
          {
            measureCode,
            dossierPatientId: comment.driftPatientId,
            commentId: comment.id,
            commentLength: comment.body.length,
          },
        );
        return reply.send({ success: true, data: { comment } });
      } catch (err) {
        return mapMeasurePromotionError(err, reply);
      }
    },
  );

  // ---- QDM Bridge Operations ----

  app.get('/qdm-bridge/status', async (req, reply) => {
    const query = req.query as { measureCode?: string };
    try {
      const status = await getQdmBridgeOperationalStatus(query.measureCode);
      await req.auditLog(
        'qdm_bridge_status_view',
        'qdm_bridge_run',
        query.measureCode ?? 'all',
        {
          measureCode: query.measureCode ?? null,
          returned: status.length,
        },
      );
      return reply.send({ success: true, data: { status } });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message },
      });
    }
  });

  app.get('/qdm-bridge/runs', async (req, reply) => {
    const query = req.query as {
      measureCode?: string;
      operation?: string;
      status?: string;
      limit?: string;
      offset?: string;
    };
    const operation = optionalEnum(query.operation, QDM_BRIDGE_OPERATIONS);
    const status = optionalEnum(query.status, QDM_BRIDGE_RUN_STATUSES);
    const limit = query.limit === undefined ? undefined : positiveInt(query.limit);
    const offset = query.offset === undefined ? undefined : nonnegativeInt(query.offset);
    if (operation === null || status === null || limit === null || offset === null) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Invalid QDM bridge run filters' },
      });
    }

    try {
      const runs = await listQdmBridgeRuns({
        measureCode: query.measureCode,
        operation,
        status,
        limit,
        offset,
      });
      await req.auditLog(
        'qdm_bridge_runs_view',
        'qdm_bridge_run',
        query.measureCode ?? 'all',
        {
          measureCode: query.measureCode ?? null,
          operation: operation ?? null,
          status: status ?? null,
          pagination: {
            limit: limit ?? null,
            offset: offset ?? null,
            returned: runs.length,
          },
        },
      );
      return reply.send({ success: true, data: { runs } });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message },
      });
    }
  });

  app.get('/qdm-bridge/issues', async (req, reply) => {
    const query = req.query as {
      measureCode?: string;
      runId?: string;
      severity?: string;
      status?: string;
      limit?: string;
      offset?: string;
    };
    const severity = optionalEnum(query.severity, QDM_BRIDGE_ISSUE_SEVERITIES);
    const status = optionalEnum(query.status, QDM_BRIDGE_ISSUE_STATUSES);
    const limit = query.limit === undefined ? undefined : positiveInt(query.limit);
    const offset = query.offset === undefined ? undefined : nonnegativeInt(query.offset);
    if (severity === null || status === null || limit === null || offset === null) {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Invalid QDM bridge issue filters' },
      });
    }

    try {
      const issues = await listQdmBridgeIssues({
        measureCode: query.measureCode,
        runId: query.runId,
        severity,
        status,
        limit,
        offset,
      });
      await req.auditLog(
        'qdm_bridge_issues_view',
        'qdm_bridge_issue',
        query.measureCode ?? query.runId ?? 'all',
        {
          measureCode: query.measureCode ?? null,
          hasRunFilter: Boolean(query.runId),
          severity: severity ?? null,
          status: status ?? null,
          pagination: {
            limit: limit ?? null,
            offset: offset ?? null,
            returned: issues.length,
          },
        },
      );
      return reply.send({ success: true, data: { issues } });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message },
      });
    }
  });

  // Triage-state transition for a single QDM bridge issue. Guarded by the same
  // admin route hooks as the other /qdm-bridge endpoints. Audit metadata is
  // PHI-safe: only the issue id and the from/to triage states are recorded.
  app.patch('/qdm-bridge/issues/:id/triage', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { state?: unknown };
    if (typeof body.state !== 'string' || !isQdmBridgeIssueTriageState(body.state)) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'state must be one of: open, acknowledged, resolved, suppressed',
        },
      });
    }

    let result;
    try {
      result = await setQdmBridgeIssueTriageState({
        issueId: id,
        toState: body.state,
        resolvedBy: req.user.sub,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message },
      });
    }

    if (!result.ok) {
      if (result.error.code === 'ISSUE_NOT_FOUND') {
        return reply.status(404).send({
          success: false,
          error: { code: 'ISSUE_NOT_FOUND', message: 'QDM bridge issue not found' },
        });
      }
      await req.auditLog('qdm_bridge_issue_triage', 'qdm_bridge_issue', id, {
        issueId: id,
        from: result.error.from,
        to: result.error.to,
        outcome: 'rejected',
      });
      return reply.status(409).send({
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot transition QDM bridge issue from '${result.error.from}' to '${result.error.to}'`,
        },
      });
    }

    await req.auditLog('qdm_bridge_issue_triage', 'qdm_bridge_issue', id, {
      issueId: id,
      from: result.from,
      to: result.to,
      outcome: 'applied',
    });
    return reply.send({ success: true, data: { issue: result.issue } });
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

  // ---- Analytics Overview (legacy endpoint — kept for backwards compatibility) ----

  app.get('/analytics/overview', async () => {
    const [patients, conditions, encounters, measures] = await Promise.all([
      sql`SELECT COUNT(*) AS count FROM phm_edw.patient`,
      sql`SELECT COUNT(*) AS count FROM phm_edw.condition_diagnosis`,
      sql`
        SELECT COUNT(*) AS count FROM phm_edw.encounter
        WHERE encounter_datetime >= NOW() - INTERVAL '30 days'
      `,
      sql`
        SELECT COUNT(DISTINCT fmr.measure_key) AS count
        FROM phm_star.fact_measure_result fmr
        JOIN phm_star.dim_measure dm
          ON dm.measure_key = fmr.measure_key
        LEFT JOIN phm_edw.measure_promotion_config mpc
          ON mpc.measure_code = dm.measure_code
        WHERE fmr.source = COALESCE(NULLIF(mpc.authoritative_source, ''), 'sql_bundle')
          AND fmr.evaluation_scope = 'full_population'
          AND fmr.reconciliation_status = 'authoritative'
      `,
    ]);

    return {
      success: true,
      data: {
        total_patients:    Number(patients[0].count),
        active_conditions: Number(conditions[0].count),
        recent_encounters: Number(encounters[0].count),
        active_measures:   Number(measures[0].count),
      },
    };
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
