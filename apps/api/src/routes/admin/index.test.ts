import { beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify';
import type { JwtPayload } from '../../plugins/auth.js';

const {
  MockMeasurePromotionError,
  mockListConfigs,
  mockUpdateConfig,
  mockPromote,
  mockGenerateSemanticDriftDossier,
  mockGetSemanticDriftDetail,
  mockListSemanticDriftWorklist,
  mockSetDriftReviewState,
  mockSetDriftAssignee,
  mockAddDriftComment,
  mockListDriftComments,
  mockGetQdmBridgeOperationalStatus,
  mockListQdmBridgeRuns,
  mockListQdmBridgeIssues,
  mockSetQdmBridgeIssueTriageState,
  mockAuditLog,
  mockSql,
  mockGetSystemHealth,
  mockCreatePendingPasswordHash,
  mockCreateUserInvite,
  mockSendInviteEmail,
  mockDispatchEhrSyncAlertSnapshot,
  mockEhrSyncAlertAuditDetails,
  mockDispatchSystemAlertSnapshot,
  mockSystemAlertAuditDetails,
  mockGetSystemAlertingStatus,
  mockFetchOidcDiscovery,
  mockGetOidcProviderConfig,
  mockRecordAuthProviderTestEvent,
  mockGenerateDeidentifiedCohort,
  mockRefreshMeasures,
  MockMeasureExportError,
  mockBuildMeasureExport,
} = vi.hoisted(() => {
  class MeasurePromotionErrorMock extends Error {
    readonly code: string;
    readonly statusCode: number;
    readonly details?: Record<string, unknown>;

    constructor(code: string, message: string, statusCode = 400, details?: Record<string, unknown>) {
      super(message);
      this.name = 'MeasurePromotionError';
      this.code = code;
      this.statusCode = statusCode;
      this.details = details;
    }
  }

  class MeasureExportErrorMock extends Error {
    readonly code: string;
    readonly statusCode: number;

    constructor(code: string, message: string, statusCode = 404) {
      super(message);
      this.name = 'MeasureExportError';
      this.code = code;
      this.statusCode = statusCode;
    }
  }

  return {
    MockMeasurePromotionError: MeasurePromotionErrorMock,
    MockMeasureExportError: MeasureExportErrorMock,
    mockBuildMeasureExport: vi.fn(),
    mockListConfigs: vi.fn(),
    mockUpdateConfig: vi.fn(),
    mockPromote: vi.fn(),
    mockGenerateSemanticDriftDossier: vi.fn(),
    mockGetSemanticDriftDetail: vi.fn(),
    mockListSemanticDriftWorklist: vi.fn(),
    mockSetDriftReviewState: vi.fn(),
    mockSetDriftAssignee: vi.fn(),
    mockAddDriftComment: vi.fn(),
    mockListDriftComments: vi.fn(),
    mockGetQdmBridgeOperationalStatus: vi.fn(),
    mockListQdmBridgeRuns: vi.fn(),
    mockListQdmBridgeIssues: vi.fn(),
    mockSetQdmBridgeIssueTriageState: vi.fn(),
    mockAuditLog: vi.fn(),
    mockSql: vi.fn(),
    mockGetSystemHealth: vi.fn(),
    mockCreatePendingPasswordHash: vi.fn(),
    mockCreateUserInvite: vi.fn(),
    mockSendInviteEmail: vi.fn(),
    mockDispatchEhrSyncAlertSnapshot: vi.fn(),
    mockEhrSyncAlertAuditDetails: vi.fn(),
    mockDispatchSystemAlertSnapshot: vi.fn(),
    mockSystemAlertAuditDetails: vi.fn(),
    mockGetSystemAlertingStatus: vi.fn(),
    mockFetchOidcDiscovery: vi.fn(),
    mockGetOidcProviderConfig: vi.fn(),
    mockRecordAuthProviderTestEvent: vi.fn(),
    mockGenerateDeidentifiedCohort: vi.fn(),
    mockRefreshMeasures: vi.fn(),
  };
});

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));
vi.mock('../../services/measureReconciliation.js', () => ({
  listMeasurePromotionConfigs: mockListConfigs,
  updateMeasurePromotionConfig: mockUpdateConfig,
  promoteMeasureToCqlAuthoritative: mockPromote,
  MeasurePromotionError: MockMeasurePromotionError,
}));
vi.mock('../../services/measureSemanticDriftDossier.js', () => {
  const DRIFT_REVIEW_STATES = ['open', 'in_review', 'resolved', 'accepted', 'dismissed'] as const;
  return {
    generateMeasureSemanticDriftDossier: mockGenerateSemanticDriftDossier,
    getMeasureSemanticDriftDetail: mockGetSemanticDriftDetail,
    listMeasureSemanticDriftWorklist: mockListSemanticDriftWorklist,
    setDriftReviewState: mockSetDriftReviewState,
    setDriftAssignee: mockSetDriftAssignee,
    addDriftComment: mockAddDriftComment,
    listDriftComments: mockListDriftComments,
    DRIFT_REVIEW_STATES,
    isDriftReviewState: (value: unknown): boolean =>
      typeof value === 'string' && (DRIFT_REVIEW_STATES as readonly string[]).includes(value),
    MeasureSemanticDriftError: MockMeasurePromotionError,
  };
});
vi.mock('../../services/qdm/bridgeOps.js', () => ({
  getQdmBridgeOperationalStatus: mockGetQdmBridgeOperationalStatus,
  listQdmBridgeRuns: mockListQdmBridgeRuns,
  listQdmBridgeIssues: mockListQdmBridgeIssues,
}));
vi.mock('../../services/qdm/issueTriage.js', () => ({
  isQdmBridgeIssueTriageState: (value: string): boolean =>
    value === 'open' || value === 'acknowledged' || value === 'resolved' || value === 'suppressed',
  setQdmBridgeIssueTriageState: mockSetQdmBridgeIssueTriageState,
}));
vi.mock('../../services/omopExport.js', () => ({
  exportPatientsToOmop: vi.fn(),
  exportConditionsToOmop: vi.fn(),
  exportMeasurementsToOmop: vi.fn(),
  generateDeidentifiedCohort: mockGenerateDeidentifiedCohort,
}));
vi.mock('../../services/measureEvaluator.js', () => ({
  getMeasureEvaluator: vi.fn(() => ({ refresh: mockRefreshMeasures })),
}));
vi.mock('../../plugins/solr.js', () => ({
  getSolrClient: vi.fn(() => null),
  isSolrAvailable: vi.fn(() => false),
}));
vi.mock('../../config.js', () => ({
  config: {
    redisUrl: 'redis://localhost:6379',
    solrEnabled: false,
    nodeEnv: 'test',
    localAuthEnabled: true,
  },
}));
vi.mock('ioredis', () => ({
  Redis: vi.fn(() => ({
    connect: vi.fn(),
    ping: vi.fn(),
    disconnect: vi.fn(),
  })),
}));
vi.mock('../../services/auth/oidc/discovery.js', () => ({ fetchOidcDiscovery: mockFetchOidcDiscovery }));
vi.mock('../../services/auth/oidc/providerConfig.js', () => ({
  getOidcProviderConfig: mockGetOidcProviderConfig,
}));
vi.mock('../../services/auth/providerHealth.js', () => ({
  recordAuthProviderTestEvent: mockRecordAuthProviderTestEvent,
}));
vi.mock('../../services/systemHealth.js', () => ({
  getSystemHealth: mockGetSystemHealth,
}));
vi.mock('../../services/ehr/syncAlerts.js', () => ({
  dispatchEhrSyncAlertSnapshot: mockDispatchEhrSyncAlertSnapshot,
  ehrSyncAlertAuditDetails: mockEhrSyncAlertAuditDetails,
}));
vi.mock('../../services/systemAlerts.js', () => ({
  dispatchSystemAlertSnapshot: mockDispatchSystemAlertSnapshot,
  systemAlertAuditDetails: mockSystemAlertAuditDetails,
  getSystemAlertingStatus: mockGetSystemAlertingStatus,
}));
vi.mock('../../services/auth/invites.js', () => ({
  createPendingPasswordHash: mockCreatePendingPasswordHash,
  createUserInvite: mockCreateUserInvite,
  sendInviteEmail: mockSendInviteEmail,
}));
vi.mock('../../services/measureExports.js', () => {
  const EXPORT_ARTIFACTS = ['qrda-cat1', 'qrda-cat3', 'qpp', 'deqm', 'measure-report'] as const;
  return {
    EXPORT_ARTIFACTS,
    isExportArtifact: (value: string): boolean =>
      (EXPORT_ARTIFACTS as readonly string[]).includes(value),
    buildMeasureExport: mockBuildMeasureExport,
    exportAuditDetails: (result: { artifact: string; meta: { measureCode: string } }) => ({
      artifact: result.artifact,
      measureCode: result.meta.measureCode,
    }),
    MeasureExportError: MockMeasureExportError,
  };
});

import adminRoutes from './index.js';

const ADMIN_USER: JwtPayload = {
  sub: '00000000-0000-4000-8000-000000000001',
  email: 'admin@example.test',
  role: 'admin',
  org_id: '7',
};

const SUPER_ADMIN_USER: JwtPayload = {
  sub: '00000000-0000-4000-8000-000000000003',
  email: 'super@example.test',
  role: 'super_admin',
  org_id: '7',
};

const PROVIDER_USER: JwtPayload = {
  sub: '00000000-0000-4000-8000-000000000002',
  email: 'provider@example.test',
  role: 'provider',
  org_id: '7',
  provider_id: 7,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockSql.mockResolvedValue([]);
  mockGetSystemHealth.mockResolvedValue(systemHealthPayload());
  mockCreatePendingPasswordHash.mockResolvedValue('$2b$12$pendinginvitehash');
  mockCreateUserInvite.mockResolvedValue({
    invite: {
      id: '99999999-9999-4999-8999-999999999999',
      user_id: '11111111-1111-4111-8111-111111111111',
      expires_at: '2099-01-01T00:00:00Z',
      created_at: '2026-06-18T00:00:00Z',
    },
    token: 'raw-token-not-persisted',
    activationUrl: 'http://localhost:5173/accept-invite?token=raw-token-not-persisted',
  });
  mockSendInviteEmail.mockResolvedValue(false);
  mockFetchOidcDiscovery.mockResolvedValue({
    issuer: 'https://issuer.example.test',
    authorization_endpoint: 'https://issuer.example.test/oauth2/authorize',
    token_endpoint: 'https://issuer.example.test/oauth2/token',
    jwks_uri: 'https://issuer.example.test/oauth2/jwks',
  });
  mockGetOidcProviderConfig.mockResolvedValue({
    enabled: false,
    discoveryUrl: 'https://issuer.example.test/.well-known/openid-configuration',
    clientId: 'medgnosis-client',
    redirectUri: 'https://medgnosis.example.test/api/v1/auth/oidc/callback',
  });
  mockRecordAuthProviderTestEvent.mockResolvedValue(undefined);
  mockGenerateDeidentifiedCohort.mockResolvedValue([
    {
      person_id: 123,
      age_group: '50-59',
      gender: 'female',
      race: 'Unknown',
      ethnicity: 'Unknown',
    },
  ]);
  mockRefreshMeasures.mockResolvedValue({ rowCount: 42, durationMs: 1234 });
  mockDispatchEhrSyncAlertSnapshot.mockResolvedValue({
    status: 'sent',
    reason: 'sent',
    enabled: true,
    configured: true,
    endpointHost: 'ops.example',
    generatedAt: '2026-06-25T22:30:00Z',
    tenantCount: 1,
    issueCount: 3,
    criticalIssueCount: 1,
    warningIssueCount: 2,
    statusCode: 202,
  });
  mockEhrSyncAlertAuditDetails.mockReturnValue({
    status: 'sent',
    reason: 'sent',
    enabled: true,
    configured: true,
    endpointHost: 'ops.example',
    tenantCount: 1,
    issueCount: 3,
    criticalIssueCount: 1,
    warningIssueCount: 2,
    statusCode: 202,
    triggeredBy: 'manual',
  });
  mockDispatchSystemAlertSnapshot.mockResolvedValue({
    status: 'sent',
    reason: 'sent',
    enabled: true,
    configured: true,
    endpointHost: 'ops.example',
    generatedAt: '2026-06-25T22:30:00Z',
    overallStatus: 'degraded',
    severity: 'warning',
    issueCount: 2,
    criticalIssueCount: 0,
    warningIssueCount: 2,
    statusCode: 202,
  });
  mockSystemAlertAuditDetails.mockReturnValue({
    status: 'sent',
    reason: 'sent',
    issueCount: 2,
    triggeredBy: 'manual',
  });
  mockGetSystemAlertingStatus.mockResolvedValue({
    enabled: false,
    configured: false,
    nightlyEnabled: false,
    endpointHost: null,
    lastDispatchAt: null,
    lastDispatchStatus: null,
  });
});

function systemHealthPayload() {
  return {
    api: { status: 'ok', node_env: 'test' },
    database: { status: 'ok' },
    redis: {
      status: 'ok',
      endpoint: 'localhost:6379/0',
      pubsub: {
        alert_pattern: 'medgnosis:alerts:*',
        patterns: 1,
        alert_channels: 2,
      },
    },
    solr: {
      status: 'degraded',
      enabled: true,
      url: 'http://localhost:8984/solr',
      cores: [
        { role: 'search', name: 'search', healthy: true, status: { name: 'search' } },
        { role: 'clinical', name: 'clinical', healthy: false, status: { name: 'clinical' } },
      ],
    },
    auth: { local_enabled: true, oidc_enabled: false },
    workers: {
      status: 'degraded',
      total_workers: 3,
      counts: { waiting: 2, active: 1, delayed: 0, failed: 0 },
      queues: [
        {
          name: 'medgnosis-ehr-bulk-import',
          label: 'EHR Bulk import',
          role: 'ehr_bulk',
            status: 'ok',
            workers: 1,
            paused: false,
            counts: { waiting: 2, active: 1, delayed: 0, failed: 0 },
            latest_completed_at: '2026-06-20T02:00:00Z',
          },
      ],
    },
    ehr_tenants: {
      status: 'blocked',
      tenants: {
        total: 3,
        active: 2,
        disabled: 1,
        healthy: 1,
        degraded: 0,
        blocked: 1,
        production: 1,
        sandbox: 2,
        staging: 0,
      },
      discovery: {
        with_snapshots: 2,
        smart_ok: 1,
        capability_ok: 2,
        with_resource_support: 2,
        issuer_mismatches: 0,
        missing_authorization_endpoint: 0,
        missing_token_endpoint: 1,
        latest_snapshot_at: '2026-06-26T20:00:00Z',
      },
      backend_services: {
        tenants_with_enabled_clients: 2,
        enabled_clients: 2,
        ready_for_token_exchange: 1,
        credentials_incomplete: 1,
        scopes_missing: 0,
        token_requests_24h: 3,
        latest_token_issued_at: '2026-06-26T19:00:00Z',
        latest_token_expired: 0,
      },
      smart_launch: {
        launches_started_24h: 4,
        launches_denied_24h: 1,
        callbacks_succeeded_24h: 2,
        callbacks_failed_24h: 0,
        handoffs_completed_24h: 2,
        expired_pending_launches: 0,
        latest_success_at: '2026-06-26T19:30:00Z',
      },
      fhir_api: {
        failed_requests_24h: 6,
        auth_failures_24h: 3,
        rate_limit_failures_24h: 1,
        network_failures_24h: 2,
        backend_token_failures_24h: 1,
        backend_token_auth_failures_24h: 1,
        latest_failure_at: '2026-06-26T19:45:00Z',
        affected_resource_types: ['Observation', 'Patient'],
      },
      resource_coverage: {
        required_resource_types: ['Condition', 'Encounter', 'Observation', 'Patient'],
        tenants_with_required_bulk_coverage: 1,
        tenants_missing_required_bulk_coverage: 1,
        average_required_bulk_coverage: 0.875,
      },
      issues: [
        '1 active EHR tenant(s) are missing SMART token endpoints',
        '1 enabled Backend Services client(s) have incomplete credentials',
      ],
    },
    ehr_bulk: {
      status: 'ok',
      queue_enabled: true,
      tenants: {
        total: 2,
        active: 1,
        with_backend_services: 1,
        with_capability_snapshots: 1,
        ready_for_bulk: 1,
      },
      schedules: {
        enabled: 1,
        due: 0,
        failed_24h: 0,
        next_run_at: '2026-06-20 02:00:00+00',
      },
      bulk_jobs: {
        active: 1,
        failed_24h: 0,
        completed_24h: 3,
        latest_completed_at: '2026-06-19 01:30:00+00',
      },
      issues: [],
    },
    ehr_sync_alerts: {
      status: 'ok',
      enabled: true,
      configured: true,
      nightly_enabled: true,
      endpoint_host: 'ops.example',
      last_dispatch_at: '2026-06-25T22:00:00Z',
      last_dispatch_status: 'sent',
      last_dispatch_reason: 'sent',
      last_issue_count: 3,
      last_critical_issue_count: 1,
      last_warning_issue_count: 2,
    },
    standards: {
      status: 'ok',
      checks: [
        {
          key: 'cql',
          label: 'CQL Engine',
          status: 'disabled',
          runtime_configured: false,
          detail: 'Smoke assets present; optional sidecar runtime URL is not configured',
          commands: ['bash scripts/cql-engine-smoke.sh'],
          artifacts: { present: 4, total: 4, missing: [] },
        },
        {
          key: 'fhir',
          label: 'FHIR US Core / QI-Core',
          status: 'ok',
          runtime_configured: true,
          detail: 'FHIR validator and golden fixtures are available',
          commands: ['VALIDATOR_JAR=validator_cli.jar ./scripts/fhir-validate.sh'],
          artifacts: { present: 5, total: 5, missing: [] },
        },
        {
          key: 'deqm',
          label: 'Da Vinci DEQM',
          status: 'ok',
          runtime_configured: true,
          detail: 'DEQM validator and Gaps-in-Care fixture are available',
          commands: ['VALIDATOR_JAR=validator_cli.jar ./scripts/deqm-validate.sh'],
          artifacts: { present: 3, total: 3, missing: [] },
        },
      ],
      issues: [],
    },
    duration_ms: 12,
  };
}

describe('admin system health route', () => {
  it('returns worker queue and EHR Bulk readiness sections', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/system-health',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        workers: {
          total_workers: 3,
          queues: [{ name: 'medgnosis-ehr-bulk-import', status: 'ok', latest_completed_at: '2026-06-20T02:00:00Z' }],
        },
        redis: {
          endpoint: 'localhost:6379/0',
          pubsub: { patterns: 1, alert_channels: 2 },
        },
        solr: {
          cores: [
            { role: 'search', name: 'search', healthy: true },
            { role: 'clinical', name: 'clinical', healthy: false },
          ],
        },
        ehr_bulk: {
          status: 'ok',
          tenants: { ready_for_bulk: 1 },
          schedules: { enabled: 1 },
          bulk_jobs: { completed_24h: 3 },
        },
        ehr_tenants: {
          status: 'blocked',
          tenants: { active: 2, healthy: 1, blocked: 1 },
          backend_services: { ready_for_token_exchange: 1 },
          fhir_api: { failed_requests_24h: 6, auth_failures_24h: 3 },
          resource_coverage: { tenants_missing_required_bulk_coverage: 1 },
        },
        standards: {
          status: 'ok',
          checks: [
            { key: 'cql', status: 'disabled' },
            { key: 'fhir', status: 'ok' },
            { key: 'deqm', status: 'ok' },
          ],
        },
      },
    });
    expect(mockGetSystemHealth).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('dispatches an audited PHI-safe EHR sync alert snapshot', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/system-health/ehr-sync-alerts/dispatch',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        ehrSyncAlertDispatch: {
          status: 'sent',
          reason: 'sent',
          endpointHost: 'ops.example',
          issueCount: 3,
          criticalIssueCount: 1,
          warningIssueCount: 2,
        },
      },
    });
    expect(mockDispatchEhrSyncAlertSnapshot).toHaveBeenCalledTimes(1);
    expect(mockEhrSyncAlertAuditDetails).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'sent', issueCount: 3 }),
      'manual',
    );
    expect(mockAuditLog).toHaveBeenCalledWith(
      'ehr_sync_alert_dispatch',
      'ehr_sync_alert',
      'manual',
      expect.objectContaining({
        endpointHost: 'ops.example',
        issueCount: 3,
        triggeredBy: 'manual',
      }),
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('https://ops.example/hooks');
    await app.close();
  });

  it('dispatches an audited PHI-safe system alert snapshot', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/system-health/system-alerts/dispatch',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        systemAlertDispatch: {
          status: 'sent',
          reason: 'sent',
          overallStatus: 'degraded',
          issueCount: 2,
        },
      },
    });
    expect(mockDispatchSystemAlertSnapshot).toHaveBeenCalledTimes(1);
    expect(mockSystemAlertAuditDetails).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'sent', issueCount: 2 }),
      'manual',
    );
    expect(mockAuditLog).toHaveBeenCalledWith(
      'system_alert_dispatch',
      'system_alert',
      'manual',
      expect.objectContaining({ status: 'sent', triggeredBy: 'manual' }),
    );
    await app.close();
  });

  it('returns system alerting status', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/system-health/system-alerts/status',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: { systemAlertingStatus: { enabled: false, configured: false } },
    });
    expect(mockGetSystemAlertingStatus).toHaveBeenCalledTimes(1);
    await app.close();
  });
});

describe('admin OMOP cohort route', () => {
  it('generates a de-identified cohort and audits only aggregate criteria', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/omop/cohort',
      payload: {
        min_age: 40,
        max_age: 75,
        conditions: [' E11.9 ', 'I10'],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        count: 1,
        cohort: [
          {
            person_id: 123,
            age_group: '50-59',
          },
        ],
      },
    });
    expect(mockGenerateDeidentifiedCohort).toHaveBeenCalledWith({
      min_age: 40,
      max_age: 75,
      conditions: ['E11.9', 'I10'],
    });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'omop_deidentified_cohort_generate',
      'omop_cohort',
      undefined,
      {
        minAgePresent: true,
        maxAgePresent: true,
        conditionCount: 2,
        returnedRows: 1,
      },
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('E11.9');
    await app.close();
  });

  it.each([
    ['negative minimum age', { min_age: -1 }, 'min_age must be a non-negative integer'],
    ['minimum above maximum', { min_age: 80, max_age: 40 }, 'min_age must be less than or equal to max_age'],
    ['non-array conditions', { conditions: 'E11.9' }, 'conditions must be an array of strings'],
    ['empty condition entry', { conditions: ['E11.9', ' '] }, 'conditions must be an array of non-empty strings'],
  ])('rejects invalid cohort criteria for %s before service or audit calls', async (_name, payload, message) => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/omop/cohort',
      payload,
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      success: false,
      error: { code: 'BAD_REQUEST', message },
    });
    expect(mockGenerateDeidentifiedCohort).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });
});

describe('admin authentication provider routes', () => {
  it('rejects normal admins from auth provider listing before querying settings', async () => {
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/auth-providers',
    });

    expect(res.statusCode).toBe(403);
    expect(mockSql).not.toHaveBeenCalled();
    await app.close();
  });

  it('lists only currently supported auth provider surfaces and masks stored secrets', async () => {
    mockSql.mockResolvedValueOnce([
      {
        provider_type: 'ldap',
        display_name: 'LDAP',
        enabled: false,
        settings: { bind_password: 'stored-secret' },
        updated_at: '2026-06-19T00:00:00Z',
      },
      {
        provider_type: 'local',
        display_name: 'Local',
        enabled: true,
        settings: {},
        updated_at: '2026-06-19T00:00:00Z',
      },
      {
        provider_type: 'oidc',
        display_name: 'Authentik',
        enabled: true,
        settings: {
          client_id: 'medgnosis',
          client_secret: 'stored-secret',
          client_secret_ref: 'OIDC_CLIENT_SECRET',
        },
        updated_at: '2026-06-19T00:00:00Z',
      },
      {
        provider_type: 'saml2',
        display_name: 'SAML',
        enabled: false,
        settings: {},
        updated_at: '2026-06-19T00:00:00Z',
      },
    ]);
    const app = await buildApp(SUPER_ADMIN_USER);

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/auth-providers',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        providers: [
          { provider_type: 'local', display_name: 'Local', enabled: true },
          {
            provider_type: 'oidc',
            display_name: 'Authentik',
            enabled: true,
            settings: {
              client_id: 'medgnosis',
              client_secret: '__stored__',
              client_secret_ref: 'OIDC_CLIENT_SECRET',
            },
          },
        ],
      },
    });
    expect(JSON.stringify(res.json())).not.toContain('ldap');
    expect(JSON.stringify(res.json())).not.toContain('saml2');
    expect(JSON.stringify(res.json())).not.toContain('stored-secret');
    await app.close();
  });

  it('rejects normal admins from auth provider updates before persistence', async () => {
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/auth-providers/oidc',
      payload: { enabled: true },
    });

    expect(res.statusCode).toBe(403);
    expect(mockSql).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('updates only managed OIDC provider settings and audits the change', async () => {
    mockSql
      .mockResolvedValueOnce([
        {
          provider_type: 'oidc',
          display_name: 'Authentik',
          enabled: false,
          settings: { client_secret_ref: 'OIDC_CLIENT_SECRET' },
          updated_at: '2026-06-19T00:00:00Z',
        },
      ])
      .mockImplementationOnce(((strings: TemplateStringsArray, ...values: unknown[]) => {
        const query = strings.join('');
        expect(query).toContain('INSERT INTO public.auth_provider_settings');
        expect(values[0]).toBe('oidc');
        expect(values[1]).toBe('Enterprise SSO');
        expect(values[2]).toBe(true);
        expect(JSON.parse(values[3] as string)).toMatchObject({
          label: 'Enterprise SSO',
          discovery_url: 'https://auth.example.test/.well-known/openid-configuration',
          client_id: 'medgnosis',
          client_secret_ref: 'OIDC_CLIENT_SECRET',
          scopes: ['openid', 'email'],
          allowed_groups: ['Medgnosis Admins'],
          admin_groups: ['Medgnosis Admins'],
        });
        return Promise.resolve([
          {
            provider_type: 'oidc',
            display_name: 'Enterprise SSO',
            enabled: true,
            settings: JSON.parse(values[3] as string),
            updated_at: '2026-06-19T00:01:00Z',
          },
        ]);
      }) as typeof mockSql);
    const app = await buildApp(SUPER_ADMIN_USER);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/auth-providers/oidc',
      payload: {
        display_name: ' Enterprise SSO ',
        enabled: true,
        settings: {
          label: ' Enterprise SSO ',
          discovery_url: ' https://auth.example.test/.well-known/openid-configuration ',
          client_id: ' medgnosis ',
          client_secret_ref: ' OIDC_CLIENT_SECRET ',
          scopes: 'openid, email',
          allowed_groups: ['Medgnosis Admins'],
          admin_groups: 'Medgnosis Admins',
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: { provider: { provider_type: 'oidc', display_name: 'Enterprise SSO', enabled: true } },
    });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'auth_provider_update',
      'auth_provider',
      'oidc',
      { provider_type: 'oidc', enabled: true },
    );
    await app.close();
  });

  it.each(['local', 'ldap', 'oauth2', 'saml2'])(
    'rejects unsupported auth provider mutation for %s before persistence',
    async (providerType) => {
      const app = await buildApp(SUPER_ADMIN_USER);

      const res = await app.inject({
        method: 'PATCH',
        url: `/api/admin/auth-providers/${providerType}`,
        payload: { enabled: true },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({
        success: false,
        error: { code: 'UNSUPPORTED_PROVIDER' },
      });
      expect(mockSql).not.toHaveBeenCalled();
      expect(mockAuditLog).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it('records successful OIDC provider test evidence', async () => {
    const app = await buildApp(SUPER_ADMIN_USER);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/auth-providers/oidc/test',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        issuer: 'https://issuer.example.test',
        client_configured: true,
        redirect_uri: 'https://medgnosis.example.test/api/v1/auth/oidc/callback',
      },
    });
    expect(mockRecordAuthProviderTestEvent).toHaveBeenCalledWith(expect.objectContaining({
      providerType: 'oidc',
      status: 'ok',
      testedBy: SUPER_ADMIN_USER.sub,
      issuer: 'https://issuer.example.test',
      clientConfigured: true,
      redirectUri: 'https://medgnosis.example.test/api/v1/auth/oidc/callback',
      responseMs: expect.any(Number),
    }));
    expect(mockAuditLog).toHaveBeenCalledWith(
      'auth_provider_test',
      'auth_provider',
      'oidc',
      expect.objectContaining({
        provider_type: 'oidc',
        status: 'ok',
        client_configured: true,
      }),
    );
    await app.close();
  });

  it('records failed OIDC provider test evidence', async () => {
    mockFetchOidcDiscovery.mockRejectedValueOnce(new Error('discovery unavailable'));
    const app = await buildApp(SUPER_ADMIN_USER);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/auth-providers/oidc/test',
    });

    expect(res.statusCode).toBe(502);
    expect(res.json()).toMatchObject({
      success: false,
      error: {
        code: 'PROVIDER_TEST_FAILED',
        message: 'discovery unavailable',
      },
    });
    expect(mockRecordAuthProviderTestEvent).toHaveBeenCalledWith(expect.objectContaining({
      providerType: 'oidc',
      status: 'error',
      testedBy: SUPER_ADMIN_USER.sub,
      clientConfigured: true,
      redirectUri: 'https://medgnosis.example.test/api/v1/auth/oidc/callback',
      errorCode: 'PROVIDER_TEST_FAILED',
      errorMessage: 'discovery unavailable',
      responseMs: expect.any(Number),
    }));
    expect(mockAuditLog).toHaveBeenCalledWith(
      'auth_provider_test',
      'auth_provider',
      'oidc',
      expect.objectContaining({
        provider_type: 'oidc',
        status: 'error',
        client_configured: true,
        error_code: 'PROVIDER_TEST_FAILED',
      }),
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('discovery unavailable');
    await app.close();
  });
});

describe('admin user invitation routes', () => {
  it('lists users with pending invite status metadata', async () => {
    const pendingInvite = {
      id: '99999999-9999-4999-8999-999999999999',
      expires_at: '2099-01-01T00:00:00Z',
      created_at: '2026-06-18T00:00:00Z',
      status: 'pending',
    };
    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      expect(query).toContain('public.app_user_invites');
      expect(query).toContain('pending_invite');
      expect(query).toContain('WHERE u.org_id =');
      expect(query).toContain("u.role <> 'super_admin'");
      expect(values).toEqual([7]);
      return Promise.resolve([
        {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'pending@example.test',
          first_name: 'Pending',
          last_name: 'User',
          role: 'provider',
          is_active: false,
          created_at: '2026-06-18T00:00:00Z',
          last_login_at: null,
          provider_first_name: null,
          provider_last_name: null,
          pending_invite: pendingInvite,
        },
      ]);
    }) as typeof mockSql);
    const app = await buildApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/users',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        users: [
          {
            email: 'pending@example.test',
            is_active: false,
            pending_invite: pendingInvite,
          },
        ],
      },
    });
    await app.close();
  });

  it('keeps super-admin user listing global', async () => {
    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      expect(query).toContain('public.app_user_invites');
      expect(query).toContain('pending_invite');
      expect(query).not.toContain('WHERE u.org_id =');
      expect(values).toEqual([]);
      return Promise.resolve([]);
    }) as typeof mockSql);
    const app = await buildApp(SUPER_ADMIN_USER);

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/users',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: { users: [] },
    });
    await app.close();
  });

  it('rejects normal admin user listing without a numeric organization scope', async () => {
    const app = await buildApp({ ...ADMIN_USER, org_id: 'org-1' });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/users',
    });

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      success: false,
      error: { code: 'ADMIN_ORG_SCOPE_REQUIRED' },
    });
    expect(mockSql).not.toHaveBeenCalled();
    await app.close();
  });

  it('creates admin-invited users as inactive and issues a tokenized invite', async () => {
    const createdUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'new.user@example.test',
      first_name: 'New',
      last_name: 'User',
      role: 'provider',
      is_active: false,
      created_at: '2026-06-18T00:00:00Z',
    };

    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      if (query.includes('SELECT id FROM public.app_users')) {
        expect(values[0]).toBe('new.user@example.test');
        return Promise.resolve([]);
      }
      if (query.includes('INSERT INTO public.app_users')) {
        expect(values[0]).toBe('new.user@example.test');
        expect(values[1]).toBe('New');
        expect(values[2]).toBe('User');
        expect(values[3]).toBe('provider');
        expect(values[4]).toBe(7);
        expect(values[5]).toBe('$2b$12$pendinginvitehash');
        expect(query).toContain('role, org_id, password_hash');
        expect(query).toContain('must_change_password, is_active');
        expect(query).toContain('FALSE');
        return Promise.resolve([createdUser]);
      }
      return Promise.resolve([]);
    }) as typeof mockSql);
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      payload: {
        email: ' New.User@Example.Test ',
        first_name: ' New ',
        last_name: ' User ',
        role: 'provider',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        user: { email: 'new.user@example.test', is_active: false },
        invite: {
          id: '99999999-9999-4999-8999-999999999999',
          activation_url: 'http://localhost:5173/accept-invite?token=raw-token-not-persisted',
          email_sent: false,
        },
      },
    });
    expect(mockCreateUserInvite).toHaveBeenCalledWith({
      userId: createdUser.id,
      createdBy: ADMIN_USER.sub,
    });
    expect(mockSendInviteEmail).toHaveBeenCalledWith({
      toEmail: createdUser.email,
      firstName: createdUser.first_name,
      activationUrl: 'http://localhost:5173/accept-invite?token=raw-token-not-persisted',
      expiresAt: '2099-01-01T00:00:00Z',
    });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_invite_create',
      'app_user',
      createdUser.id,
      {
        invite_id: '99999999-9999-4999-8999-999999999999',
        role: createdUser.role,
        email_sent: false,
        expires_at: '2099-01-01T00:00:00Z',
      },
    );
    await app.close();
  });

  it('creates super-admin-invited non-super-admin users in the requested organization', async () => {
    const createdUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'org.admin@example.test',
      first_name: 'Org',
      last_name: 'Admin',
      role: 'admin',
      is_active: false,
      created_at: '2026-06-18T00:00:00Z',
    };

    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      if (query.includes('SELECT id FROM public.app_users')) {
        expect(values[0]).toBe('org.admin@example.test');
        return Promise.resolve([]);
      }
      if (query.includes('INSERT INTO public.app_users')) {
        expect(values[0]).toBe('org.admin@example.test');
        expect(values[3]).toBe('admin');
        expect(values[4]).toBe(42);
        expect(values[5]).toBe('$2b$12$pendinginvitehash');
        return Promise.resolve([createdUser]);
      }
      return Promise.resolve([]);
    }) as typeof mockSql);
    const app = await buildApp(SUPER_ADMIN_USER);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      payload: {
        email: 'org.admin@example.test',
        first_name: 'Org',
        last_name: 'Admin',
        role: 'admin',
        org_id: 42,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(mockCreateUserInvite).toHaveBeenCalledWith({
      userId: createdUser.id,
      createdBy: SUPER_ADMIN_USER.sub,
    });
    await app.close();
  });

  it('rejects super-admin-created non-super-admin users without any target organization', async () => {
    const app = await buildApp({ ...SUPER_ADMIN_USER, org_id: '' });

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      payload: {
        email: 'orgless.admin@example.test',
        first_name: 'Orgless',
        role: 'admin',
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      success: false,
      error: { code: 'TARGET_ORG_REQUIRED' },
    });
    expect(mockSql).not.toHaveBeenCalled();
    expect(mockCreateUserInvite).not.toHaveBeenCalled();
    await app.close();
  });

  it('rejects normal admins creating a super-admin invite before persistence', async () => {
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      payload: {
        email: 'super.new@example.test',
        first_name: 'Super',
        last_name: 'New',
        role: 'super_admin',
      },
    });

    expect(res.statusCode).toBe(403);
    expect(mockSql).not.toHaveBeenCalled();
    expect(mockCreateUserInvite).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('does not revoke invites for users outside a normal admin organization', async () => {
    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      expect(query).toContain('AND org_id =');
      expect(values).toEqual(['11111111-1111-4111-8111-111111111111', 7]);
      return Promise.resolve([]);
    }) as typeof mockSql);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111/revoke-invite',
    });

    expect(res.statusCode).toBe(404);
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('resends invites only for inactive users', async () => {
    const invitedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'pending@example.test',
      first_name: 'Pending',
      last_name: 'User',
      role: 'analyst',
      is_active: false,
    };
    mockSql.mockResolvedValueOnce([invitedUser]);
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: `/api/admin/users/${invitedUser.id}/resend-invite`,
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        user: { email: 'pending@example.test', is_active: false },
        invite: { email_sent: false },
      },
    });
    expect(mockCreateUserInvite).toHaveBeenCalledWith({
      userId: invitedUser.id,
      createdBy: ADMIN_USER.sub,
    });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_invite_resend',
      'app_user',
      invitedUser.id,
      {
        invite_id: '99999999-9999-4999-8999-999999999999',
        role: invitedUser.role,
        email_sent: false,
        expires_at: '2099-01-01T00:00:00Z',
      },
    );
    await app.close();
  });

  it('does not resend invites for already active users', async () => {
    mockSql.mockResolvedValueOnce([{
      id: '11111111-1111-4111-8111-111111111111',
      email: 'active@example.test',
      first_name: 'Active',
      last_name: 'User',
      role: 'analyst',
      is_active: true,
    }]);
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111/resend-invite',
    });

    expect(res.statusCode).toBe(409);
    expect(mockCreateUserInvite).not.toHaveBeenCalled();
    await app.close();
  });

  it('does not resend invites for users outside a normal admin organization', async () => {
    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      expect(query).toContain('AND org_id =');
      expect(values).toEqual(['11111111-1111-4111-8111-111111111111', 7]);
      return Promise.resolve([]);
    }) as typeof mockSql);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111/resend-invite',
    });

    expect(res.statusCode).toBe(404);
    expect(mockCreateUserInvite).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('revokes the latest pending invite for inactive users', async () => {
    const invitedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'pending@example.test',
      first_name: 'Pending',
      last_name: 'User',
      role: 'analyst',
      is_active: false,
    };
    const revokedInvite = {
      id: '99999999-9999-4999-8999-999999999999',
      user_id: invitedUser.id,
      expires_at: '2099-01-01T00:00:00Z',
      revoked_at: '2026-06-18T12:00:00Z',
    };
    mockSql
      .mockResolvedValueOnce([invitedUser])
      .mockResolvedValueOnce([revokedInvite]);
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: `/api/admin/users/${invitedUser.id}/revoke-invite`,
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        user: { email: 'pending@example.test', is_active: false },
        invite: revokedInvite,
      },
    });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_invite_revoke',
      'app_user',
      invitedUser.id,
      {
        invite_id: revokedInvite.id,
        role: invitedUser.role,
        expires_at: revokedInvite.expires_at,
        revoked_at: revokedInvite.revoked_at,
      },
    );
    await app.close();
  });

  it('does not revoke invites for already active users', async () => {
    mockSql.mockResolvedValueOnce([{
      id: '11111111-1111-4111-8111-111111111111',
      email: 'active@example.test',
      first_name: 'Active',
      last_name: 'User',
      role: 'analyst',
      is_active: true,
    }]);
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111/revoke-invite',
    });

    expect(res.statusCode).toBe(409);
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('rejects normal admins granting super-admin access before persistence', async () => {
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111',
      payload: { role: 'super_admin' },
    });

    expect(res.statusCode).toBe(403);
    expect(mockSql).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('audits admin user profile updates without email or name details', async () => {
    const updatedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'updated@example.test',
      first_name: 'Updated',
      last_name: 'User',
      role: 'analyst',
      is_active: true,
    };
    mockSql
      .mockResolvedValueOnce([{ id: updatedUser.id, role: 'analyst', is_active: true, org_id: 7 }])
      .mockResolvedValueOnce([updatedUser]);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'PATCH',
      url: `/api/admin/users/${updatedUser.id}`,
      payload: { first_name: 'Updated' },
    });

    expect(res.statusCode).toBe(200);
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_update',
      'app_user',
      updatedUser.id,
      {
        role_changed: false,
        is_active_changed: false,
        profile_changed: true,
        role: 'analyst',
        is_active: true,
      },
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('updated@example.test');
    await app.close();
  });

  it('does not let normal admins update users outside their organization', async () => {
    mockSql.mockResolvedValueOnce([]);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111',
      payload: { first_name: 'Outside' },
    });

    expect(res.statusCode).toBe(404);
    expect(mockSql).toHaveBeenCalledOnce();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('does not let normal admins mutate existing super-admin accounts', async () => {
    mockSql.mockResolvedValueOnce([{
      id: '11111111-1111-4111-8111-111111111111',
      role: 'super_admin',
      is_active: true,
      org_id: 7,
    }]);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111',
      payload: { first_name: 'Root' },
    });

    expect(res.statusCode).toBe(403);
    expect(mockSql).toHaveBeenCalledOnce();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('audits admin user deactivation without email details', async () => {
    const deactivatedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'deactivated@example.test',
      is_active: false,
    };
    mockSql
      .mockResolvedValueOnce([{ id: deactivatedUser.id, role: 'analyst', is_active: true, org_id: 7 }])
      .mockResolvedValueOnce([{ role: 'analyst', is_active: true }])
      .mockResolvedValueOnce([deactivatedUser]);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/admin/users/${deactivatedUser.id}`,
    });

    expect(res.statusCode).toBe(200);
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_deactivate',
      'app_user',
      deactivatedUser.id,
      { is_active: false },
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('deactivated@example.test');
    await app.close();
  });

  it('does not let normal admins deactivate users outside their organization', async () => {
    mockSql.mockResolvedValueOnce([]);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'DELETE',
      url: '/api/admin/users/11111111-1111-4111-8111-111111111111',
    });

    expect(res.statusCode).toBe(404);
    expect(mockSql).toHaveBeenCalledOnce();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });
});

describe('admin audit-log visibility routes', () => {
  it('scopes normal admin audit-log reads to actor users in their organization', async () => {
    const sqlCalls: Array<{ query: string; values: unknown[] }> = [];
    const auditRow = {
      audit_id: '99999999-9999-4999-8999-999999999999',
      event_type: 'user_update',
      target_type: 'app_user',
      target_id: '11111111-1111-4111-8111-111111111111',
      description: '{}',
      ip_address: '127.0.0.1',
      created_at: '2026-06-18T12:00:00Z',
      user_email: 'admin@example.test',
      user_first_name: 'Admin',
      user_last_name: 'User',
    };
    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      sqlCalls.push({ query, values });
      if (query.includes('COUNT(*)')) return Promise.resolve([{ count: '1' }]);
      return Promise.resolve([auditRow]);
    }) as typeof mockSql);
    const app = await buildApp(ADMIN_USER);

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/audit-log?event_type=user_update&limit=10&offset=5',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: { logs: [auditRow], total: 1 },
    });
    expect(sqlCalls[0]?.query).toContain('JOIN public.app_users au ON al.user_id = au.id');
    expect(sqlCalls[0]?.query).toContain('AND au.org_id =');
    expect(sqlCalls[0]?.values).toEqual(['user_update', 7, 10, 5]);
    expect(sqlCalls[1]?.query).toContain('JOIN public.app_users au ON al.user_id = au.id');
    expect(sqlCalls[1]?.query).toContain('AND au.org_id =');
    expect(sqlCalls[1]?.values).toEqual(['user_update', 7]);
    await app.close();
  });

  it('keeps super-admin audit-log reads global including system rows', async () => {
    const sqlCalls: Array<{ query: string; values: unknown[] }> = [];
    mockSql.mockImplementation(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join('');
      sqlCalls.push({ query, values });
      if (query.includes('COUNT(*)')) return Promise.resolve([{ count: '2' }]);
      return Promise.resolve([]);
    }) as typeof mockSql);
    const app = await buildApp(SUPER_ADMIN_USER);

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/audit-log?event_type=system_job&limit=10&offset=0',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: { logs: [], total: 2 },
    });
    expect(sqlCalls[0]?.query).toContain('LEFT JOIN public.app_users au ON al.user_id = au.id');
    expect(sqlCalls[0]?.query).not.toContain('au.org_id =');
    expect(sqlCalls[0]?.values).toEqual(['system_job', 10, 0]);
    expect(sqlCalls[1]?.query).not.toContain('au.org_id =');
    expect(sqlCalls[1]?.values).toEqual(['system_job']);
    await app.close();
  });

  it('rejects normal admin audit-log reads without a numeric organization scope', async () => {
    const app = await buildApp({ ...ADMIN_USER, org_id: 'org-1' });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/audit-log',
    });

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      success: false,
      error: { code: 'ADMIN_ORG_SCOPE_REQUIRED' },
    });
    expect(mockSql).not.toHaveBeenCalled();
    await app.close();
  });
});

describe('admin reporting artifact export routes', () => {
  function cat3Export() {
    return {
      artifact: 'qrda-cat3' as const,
      filename: 'qrda-cat3-CMS122v12-2026.xml',
      contentType: 'application/xml',
      content: '<?xml version="1.0"?>\n<ClinicalDocument/>\n',
      submissionReadiness: {
        validated: false as const,
        validator: 'Cypress / CVU+ (ONC official QRDA validator)',
        reason: 'Not submission-ready until external validation passes.',
      },
      meta: {
        measureCode: 'CMS122v12',
        period: { start: '2026-01-01', end: '2026-12-31' },
        bound: { bounded: false },
        populations: { initialPopulation: 100, denominator: 80, numerator: 55, denominatorExclusion: 5 },
      },
    };
  }

  function cat1Export() {
    return {
      ...cat3Export(),
      artifact: 'qrda-cat1' as const,
      filename: 'qrda-cat1-CMS122v12-2026-01-01-2026-12-31.xml',
      meta: {
        measureCode: 'CMS122v12',
        period: { start: '2026-01-01', end: '2026-12-31' },
        bound: { bounded: true, sampleCap: 25, patientCount: 3 },
        populations: { initialPopulation: 100, denominator: 80, numerator: 55, denominatorExclusion: 5 },
      },
    };
  }

  it('exports a QRDA Cat III artifact with a submission-readiness envelope and audits counts only', async () => {
    mockBuildMeasureExport.mockResolvedValueOnce(cat3Export());
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/measure-exports/CMS122v12/qrda-cat3',
      payload: {},
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      success: true,
      data: {
        artifact: 'qrda-cat3',
        filename: 'qrda-cat3-CMS122v12-2026.xml',
        contentType: 'application/xml',
        submissionReadiness: { validated: false },
      },
    });
    expect(mockBuildMeasureExport).toHaveBeenCalledWith('qrda-cat3', {
      measureCode: 'CMS122v12',
      period: undefined,
      sampleLimit: undefined,
    });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'measure_artifact_export',
      'measure_export',
      'CMS122v12:qrda-cat3',
      expect.objectContaining({ artifact: 'qrda-cat3', measureCode: 'CMS122v12' }),
    );
    await app.close();
  });

  it('exports a bounded QRDA Cat I artifact and surfaces the sample bound', async () => {
    mockBuildMeasureExport.mockResolvedValueOnce(cat1Export());
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/measure-exports/CMS122v12/qrda-cat1',
      payload: { sampleLimit: 5 },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      data: { contentType: string; submissionReadiness: { validated: boolean }; meta: { bound: { bounded: boolean; patientCount: number } } };
    };
    expect(body.data.contentType).toBe('application/xml');
    expect(body.data.submissionReadiness.validated).toBe(false);
    expect(body.data.meta.bound.bounded).toBe(true);
    expect(body.data.meta.bound.patientCount).toBe(3);
    expect(mockBuildMeasureExport).toHaveBeenCalledWith('qrda-cat1', {
      measureCode: 'CMS122v12',
      period: undefined,
      sampleLimit: 5,
    });
    await app.close();
  });

  it('passes through an explicit reporting period', async () => {
    mockBuildMeasureExport.mockResolvedValueOnce(cat3Export());
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/measure-exports/CMS122v12/qpp',
      payload: { periodStart: '2025-01-01', periodEnd: '2025-12-31' },
    });

    expect(res.statusCode).toBe(200);
    expect(mockBuildMeasureExport).toHaveBeenCalledWith('qpp', {
      measureCode: 'CMS122v12',
      period: { start: '2025-01-01', end: '2025-12-31' },
      sampleLimit: undefined,
    });
    await app.close();
  });

  it('rejects an unknown artifact before calling the generator', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/measure-exports/CMS122v12/not-an-artifact',
      payload: {},
    });

    expect(res.statusCode).toBe(400);
    expect(mockBuildMeasureExport).not.toHaveBeenCalled();
    await app.close();
  });

  it('rejects a half-specified reporting period', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/measure-exports/CMS122v12/qrda-cat3',
      payload: { periodStart: '2025-01-01' },
    });

    expect(res.statusCode).toBe(400);
    expect(mockBuildMeasureExport).not.toHaveBeenCalled();
    await app.close();
  });

  it('maps MeasureExportError to its status code', async () => {
    mockBuildMeasureExport.mockRejectedValueOnce(
      new MockMeasureExportError('NO_MEASURE_RESULTS', 'No SQL measure results', 404),
    );
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/measure-exports/CMS122v12/measure-report',
      payload: {},
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({
      success: false,
      error: { code: 'NO_MEASURE_RESULTS' },
    });
    await app.close();
  });

  it('forbids non-admin roles from exporting artifacts', async () => {
    const app = await buildApp(PROVIDER_USER);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/measure-exports/CMS122v12/qrda-cat3',
      payload: {},
    });

    expect(res.statusCode).toBe(403);
    expect(mockBuildMeasureExport).not.toHaveBeenCalled();
    await app.close();
  });
});

async function buildApp(user: JwtPayload = ADMIN_USER): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorate('authenticate', async (request: FastifyRequest) => {
    request.user = user;
  });
  app.decorate(
    'requireRole',
    (roles: JwtPayload['role'][]) =>
      async (request: FastifyRequest, reply: FastifyReply) => {
        const role = request.user.role;
        if (!(roles.includes(role) || (role === 'super_admin' && roles.includes('admin')))) {
          await reply.status(403).send({
            success: false,
            error: {
              code: 'FORBIDDEN',
              message: `Role '${role}' is not permitted to access this resource`,
            },
          });
        }
      },
  );
  app.decorate(
    'requirePermission',
    (permission: string) => async (request: FastifyRequest, reply: FastifyReply) => {
      const role = request.user.role;
      const superAdminOnly = new Set(['admin:auth-providers', 'admin:ai-providers', 'admin:roles']);
      if (superAdminOnly.has(permission) && role !== 'super_admin') {
        await reply.status(403).send({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: `Permission '${permission}' is required to access this resource`,
          },
        });
      }
    },
  );
  app.decorate('requireSuperAdmin', async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'super_admin') {
      await reply.status(403).send({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Super-admin access is required to access this resource',
        },
      });
    }
  });
  app.decorateRequest('auditLog', mockAuditLog);
  await app.register(adminRoutes, { prefix: '/api/admin' });
  await app.ready();
  return app;
}
