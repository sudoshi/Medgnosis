// =============================================================================
// Medgnosis API — Gold-Standard Admin Governance Routes Contract Tests
// Covers command-summary, dataGovernance, aiGovernance, queues, etl dry-run,
// audit facets/export, and user sessions revocation + RBAC/BAA/PHI guardrails.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import Fastify from 'fastify';
import type { FastifyRequest, FastifyReply } from 'fastify';

const mockSql = vi.fn();
const mockSqlUnsafe = vi.fn();
const mockBuildCommandSummary = vi.fn();
const mockFetchAetherisHealth = vi.fn();
const mockListIntegrations = vi.fn();
const mockEstimateEtlDryRun = vi.fn();
const mockEnqueueEtlJob = vi.fn();
const mockGetEtlJobStatus = vi.fn();
const mockExecuteEtlJob = vi.fn();
const mockRefreshAllStarMatViews = vi.fn();

vi.mock('../../config.js', () => ({
  config: {
    nodeEnv: 'test',
    aiProvider: 'ollama',
    aiInsightsEnabled: true,
    anthropicBaaSigned: false,
    ollamaBaseUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'medgemma2',
    abbyAiProvider: 'ollama',
    solrEnabled: false,
    localAuthEnabled: true,
    oidcEnabled: false,
    mpiEnabled: false,
  },
}));

vi.mock('@medgnosis/db', () => ({
  sql: Object.assign((...args: unknown[]) => mockSql(...args), {
    unsafe: (...args: unknown[]) => mockSqlUnsafe(...args),
  }),
}));

vi.mock('../../services/admin/commandSummary.js', () => ({
  buildAdminCommandSummary: (...args: unknown[]) => mockBuildCommandSummary(...args),
}));

vi.mock('../../services/aetherisClient.js', () => ({
  fetchAetherisHealth: (...args: unknown[]) => mockFetchAetherisHealth(...args),
}));

vi.mock('../../services/integrations/index.js', () => ({
  listIntegrations: (...args: unknown[]) => mockListIntegrations(...args),
}));

vi.mock('../../workers/etl-pipeline.js', () => ({
  estimateEtlDryRun: (...args: unknown[]) => mockEstimateEtlDryRun(...args),
  enqueueEtlJob: (...args: unknown[]) => mockEnqueueEtlJob(...args),
  getEtlJobStatus: (...args: unknown[]) => mockGetEtlJobStatus(...args),
  executeEtlJob: (...args: unknown[]) => mockExecuteEtlJob(...args),
  refreshAllStarMatViews: (...args: unknown[]) => mockRefreshAllStarMatViews(...args),
}));

vi.mock('../../workers/rules-engine.js', () => ({
  connection: { host: '127.0.0.1', port: 6379 },
}));

const mockQueueGetJob = vi.fn().mockResolvedValue(null);
const mockQueueResume = vi.fn().mockResolvedValue(undefined);

vi.mock('bullmq', () => ({
  Queue: class MockQueue {
    getJobs = vi.fn().mockResolvedValue([]);
    getJob = mockQueueGetJob;
    pause = vi.fn().mockResolvedValue(undefined);
    resume = mockQueueResume;
    close = vi.fn().mockResolvedValue(undefined);
  },
}));

import adminRoutes from './index.js';

interface TestUser {
  sub: string;
  email: string;
  role: string;
  org_id: number | null;
}

async function buildTestApp(user: TestUser) {
  const app = Fastify();
  const auditSpy = vi.fn().mockResolvedValue(undefined);

  app.decorate('authenticate', async (req: FastifyRequest) => {
    (req as FastifyRequest & { user: TestUser }).user = user;
  });
  app.decorate('requireRole', (roles: string[]) => async (req: FastifyRequest, reply: FastifyReply) => {
    const r = (req as FastifyRequest & { user?: TestUser }).user?.role ?? '';
    if (r === 'super_admin' && roles.includes('admin')) return;
    if (!roles.includes(r)) {
      return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Forbidden' } });
    }
  });
  app.decorate('requireSuperAdmin', async (req: FastifyRequest, reply: FastifyReply) => {
    const r = (req as FastifyRequest & { user?: TestUser }).user?.role ?? '';
    if (r !== 'super_admin') {
      return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Super-admin required' } });
    }
  });
  app.decorate('requirePermission', (_perm: string) => async () => undefined);
  app.decorateRequest('auditLog', auditSpy);

  await app.register(adminRoutes, { prefix: '/api/v1/admin' });
  await app.ready();
  return { app, auditSpy };
}

describe('Admin Governance Sub-Plugins', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSql.mockResolvedValue([]);
    mockFetchAetherisHealth.mockResolvedValue({
      status: 'disabled',
      configured: false,
      reachable: false,
      url: '',
      engine: null,
      llm_mode: null,
      synth_model: null,
      fda_mode: null,
    });
    mockListIntegrations.mockReturnValue([
      { key: 'epic-fhir', title: 'Epic', status: 'planned', standards: ['FHIR R4'], note: '' },
    ]);
  });

  it('serves GET /admin/command-summary for admins and rejects providers', async () => {
    mockBuildCommandSummary.mockResolvedValue({
      environment: 'test',
      authorityScope: { isGlobal: false, role: 'admin', orgId: 2 },
      truthSignals: {
        measureEvaluator: 'sql',
        surveillanceMode: 'simulated',
        cloudAiBaaSigned: false,
        localAuthEnabled: true,
        oidcEnabled: false,
      },
      badges: {
        exceptions: 1,
        terminologyDrift: 0,
        measureBlocked: 0,
        knowledgePending: 0,
        empiOpen: 1,
        aiVetoes: 0,
        warehouseStale: 0,
        interopIssues: 0,
        solrUnhealthy: 0,
        pendingInvites: 0,
        workerFailed: 0,
        dqOpen: 0,
        alertStatus: 0,
        audit24h: 4,
      },
      pillars: [],
      exceptions: [],
      dataStores: [],
      generatedAt: '2026-12-20T00:00:00Z',
    });

    const { app: adminApp } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'admin@org.test',
      role: 'admin',
      org_id: 2,
    });
    const res = await adminApp.inject({ method: 'GET', url: '/api/v1/admin/command-summary' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.authorityScope).toEqual({ isGlobal: false, role: 'admin', orgId: 2 });
    await adminApp.close();

    const { app: provApp } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000002',
      email: 'doc@org.test',
      role: 'provider',
      org_id: 2,
    });
    const denied = await provApp.inject({ method: 'GET', url: '/api/v1/admin/command-summary' });
    expect(denied.statusCode).toBe(403);
    await provApp.close();
  });

  it('rejects unknown BullMQ queues and requires operational reason to pause', async () => {
    const { app } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'admin@org.test',
      role: 'admin',
      org_id: 1,
    });

    const unknown = await app.inject({ method: 'GET', url: '/api/v1/admin/queues/not-a-queue/jobs' });
    expect(unknown.statusCode).toBe(404);

    const noReason = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/queues/medgnosis-rules/pause',
      payload: { reason: 'no' },
    });
    expect(noReason.statusCode).toBe(400);

    const okPause = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/queues/medgnosis-rules/pause',
      payload: { reason: 'Planned maintenance window' },
    });
    expect(okPause.statusCode).toBe(200);
    expect(okPause.json().data.paused).toBe(true);
    await app.close();
  });

  it('enforces super_admin + BAA guardrails on PATCH /admin/ai/provider', async () => {
    const { app: normalAdmin } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'admin@org.test',
      role: 'admin',
      org_id: 1,
    });
    const denied = await normalAdmin.inject({
      method: 'PATCH',
      url: '/api/v1/admin/ai/provider',
      payload: { activeProvider: 'ollama', reason: 'Switch to local GPU' },
    });
    expect(denied.statusCode).toBe(403);
    await normalAdmin.close();

    const { app: superAdmin, auditSpy } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'super@acumenus.net',
      role: 'super_admin',
      org_id: null,
    });

    const baaBlocked = await superAdmin.inject({
      method: 'PATCH',
      url: '/api/v1/admin/ai/provider',
      payload: { activeProvider: 'anthropic', reason: 'Enable cloud model' },
    });
    expect(baaBlocked.statusCode).toBe(412);

    mockSql.mockResolvedValueOnce([{ active_provider: 'ollama', updated_at: '2026-12-20T00:00:00Z' }]);
    const saved = await superAdmin.inject({
      method: 'PATCH',
      url: '/api/v1/admin/ai/provider',
      payload: { activeProvider: 'ollama', abbyProvider: 'ollama', reason: 'Keep inference local on GPU' },
    });
    expect(saved.statusCode).toBe(200);
    expect(auditSpy).toHaveBeenCalledWith(
      'ai_provider_config_update',
      'ai_provider_settings',
      'default',
      expect.objectContaining({ active_provider: 'ollama', reason_provided: true }),
    );
    await superAdmin.close();
  });

  it('serves ETL dry-run estimates and external integrations registry', async () => {
    mockEstimateEtlDryRun.mockResolvedValue({
      job: 'full_pipeline',
      estimatedSeconds: 95,
      targetViews: ['phm_star.mv_dashboard_stats'],
      targetFacts: ['phm_star.fact_measure_result'],
      activePatients: 1005791,
      activeLocks: 0,
      warnings: ['Full pipeline executes across ~1,005,791 patients'],
    });

    const { app } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'super@acumenus.net',
      role: 'super_admin',
      org_id: null,
    });

    const dryRun = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/etl/dry-run',
      payload: { job: 'full_pipeline' },
    });
    expect(dryRun.statusCode).toBe(200);
    expect(dryRun.json().data.activePatients).toBe(1005791);

    const reg = await app.inject({ method: 'GET', url: '/api/v1/admin/integrations/registry' });
    expect(reg.statusCode).toBe(200);
    expect(reg.json().data.integrations).toHaveLength(1);
    await app.close();
  });

  it('audits bundle lifecycle toggles and supports forensic audit export', async () => {
    const { app, auditSpy } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'super@acumenus.net',
      role: 'super_admin',
      org_id: null,
    });

    mockSql.mockResolvedValueOnce([{ bundle_code: 'DM', active_ind: 'N' }]);
    const toggle = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/knowledge/bundles/DM/status',
      payload: { active: false, reason: 'Temporary review' },
    });
    expect(toggle.statusCode).toBe(200);
    expect(toggle.json().data.is_active).toBe(false);
    expect(auditSpy).toHaveBeenCalledWith(
      'clinical_bundle_status_update',
      'condition_bundle',
      'DM',
      expect.objectContaining({ active: false, reason_provided: true }),
    );

    mockSql.mockResolvedValueOnce([
      {
        audit_id: 'a1',
        created_at: '2026-12-20T00:00:00Z',
        event_type: 'login',
        user_email: 'super@acumenus.net',
        target_type: 'session',
        target_id: 's1',
        ip_address: '127.0.0.1',
        description: '{}',
      },
    ]);
    const exp = await app.inject({ method: 'GET', url: '/api/v1/admin/audit-log/export?format=csv' });
    expect(exp.statusCode).toBe(200);
    expect(exp.json().data.content).toContain('audit_id,created_at,event_type');
    expect(auditSpy).toHaveBeenCalledWith(
      'audit_log_export',
      'audit_log',
      'csv',
      expect.objectContaining({ format: 'csv', row_count: 1 }),
    );
    await app.close();
  });

  it('serves GET /admin/etl-status using phm_star.dim_care_gap_bundle and GET /admin/measures/library', async () => {
    const { app, auditSpy } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'super@acumenus.net',
      role: 'super_admin',
      org_id: null,
    });

    mockSql
      .mockResolvedValueOnce([{ source_system: 'nightly', load_status: 'success', rows_inserted: 120, created_at: '2026-12-20T00:00:00Z' }])
      .mockResolvedValueOnce([{ migration_name: '094_ai_provider_settings.sql', applied_at: '2026-12-20T00:00:00Z' }])
      .mockResolvedValueOnce([{ composite_rows: 1295, bundle_rows: 3698, detail_rows: 26967, dim_patient_rows: 1005798, dim_provider_rows: 2816, dim_bundle_rows: 45 }])
      .mockResolvedValueOnce([{ view_name: 'mv_dashboard_stats', is_populated: true, approx_rows: 1 }])
      .mockResolvedValueOnce([{ table_name: 'patient', approx_rows: 1005798 }]);

    const etlRes = await app.inject({ method: 'GET', url: '/api/v1/admin/etl-status' });
    expect(etlRes.statusCode).toBe(200);
    expect(etlRes.json().data.star_counts.dim_bundle_rows).toBe(45);

    mockSql.mockResolvedValueOnce([
      {
        measure_id: 1,
        measure_code: 'CMS122v12',
        measure_name: 'Diabetes: Hemoglobin A1c Poor Control (>9%)',
        measure_type: 'Outcome',
        description: 'A1c > 9%',
        denominator_criteria: 'Diabetic patients 18-75',
        numerator_criteria: 'HbA1c > 9%',
        exclusion_criteria: null,
        denominator_exception: null,
        active_ind: 'Y',
        effective_start_date: '2024-01-01',
        effective_end_date: null,
        bundle_code: null,
        bundle_name: null,
        frequency: 'Annual',
        guideline_source: 'CMS',
        loinc_code: '4548-4',
        target_text: '< 9%',
        value_set_count: '14',
        vsac_cms_id: 'CMS122v13',
        denominator_count: '273',
        numerator_count: '58',
        exclusion_count: '0',
      },
      {
        measure_id: 2,
        measure_code: 'HTN-01',
        measure_name: 'Blood Pressure Measurement',
        measure_type: 'chronic',
        description: null,
        denominator_criteria: null,
        numerator_criteria: null,
        exclusion_criteria: null,
        denominator_exception: null,
        active_ind: 'Y',
        effective_start_date: '2024-01-01',
        effective_end_date: null,
        bundle_code: 'HTN',
        bundle_name: 'Hypertension',
        frequency: 'Every visit',
        guideline_source: 'ACC/AHA',
        loinc_code: '8480-6',
        target_text: '< 130/80',
        value_set_count: '0',
        vsac_cms_id: null,
        denominator_count: '512',
        numerator_count: '120',
        exclusion_count: '0',
      },
    ]);

    const libRes = await app.inject({ method: 'GET', url: '/api/v1/admin/measures/library' });
    expect(libRes.statusCode).toBe(200);
    const lib = libRes.json().data;
    expect(lib.totals.totalActive).toBe(2);
    expect(lib.totals.cmsCount).toBe(1);
    expect(lib.totals.chronicCount).toBe(1);
    expect(lib.measures).toHaveLength(2);

    mockSql.mockResolvedValueOnce([{ measure_id: 2, measure_code: 'HTN-01', active_ind: 'N' }]);
    const toggleRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/measures/2/status',
      payload: { active: false, reason: 'Archive retired indicator' },
    });
    expect(toggleRes.statusCode).toBe(200);
    expect(toggleRes.json().data.isActive).toBe(false);
    expect(auditSpy).toHaveBeenCalledWith(
      'quality_measure_status_update',
      'measure_definition',
      '2',
      expect.objectContaining({ measure_code: 'HTN-01', active: false, reason_provided: true }),
    );

    await app.close();
  });

  it('contracts POST /admin/users/:id/revoke-sessions with org scoping and PHI-safe audit (GC-07)', async () => {
    const { app, auditSpy } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'admin@org.test',
      role: 'admin',
      org_id: 1,
    });

    // Out-of-org target (scoped SQL returns no row) denied with 404 before any token update
    mockSql.mockResolvedValueOnce([]);
    const crossOrg = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users/22222222-2222-4222-8222-222222222222/revoke-sessions',
    });
    expect(crossOrg.statusCode).toBe(404);
    expect(auditSpy).not.toHaveBeenCalled();

    // Super-admin target denied with 403 for a normal org admin
    mockSql.mockResolvedValueOnce([{ id: '33333333-3333-4333-8333-333333333333', org_id: 1, role: 'super_admin' }]);
    const superTarget = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users/33333333-3333-4333-8333-333333333333/revoke-sessions',
    });
    expect(superTarget.statusCode).toBe(403);
    expect(auditSpy).not.toHaveBeenCalled();

    // Same-org target revokes active refresh tokens and audits count only
    mockSql
      .mockResolvedValueOnce([{ id: '11111111-1111-4111-8111-111111111111', org_id: 1, role: 'provider' }])
      .mockResolvedValueOnce([{ id: 'tok-1' }, { id: 'tok-2' }]);
    const ok = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users/11111111-1111-4111-8111-111111111111/revoke-sessions',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().data).toEqual({ revoked_count: 2 });
    expect(auditSpy).toHaveBeenCalledWith(
      'user_sessions_revoke',
      'app_user',
      '11111111-1111-4111-8111-111111111111',
      { revoked_count: 2 },
    );
    await app.close();
  });

  it('contracts POST /admin/etl/run (invalid job, async queue, and sync execution) (GC-07)', async () => {
    const { app, auditSpy } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'super@acumenus.net',
      role: 'super_admin',
      org_id: null,
    });

    const bad = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/etl/run',
      payload: { job: 'drop_database' },
    });
    expect(bad.statusCode).toBe(400);

    mockEnqueueEtlJob.mockResolvedValueOnce({ jobId: 'etl-job-42', queuedAt: '2026-12-22T10:00:00Z' });
    const asyncRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/etl/run',
      payload: { job: 'full_pipeline', mode: 'async', reason: 'Nightly catch-up' },
    });
    expect(asyncRes.statusCode).toBe(202);
    expect(asyncRes.json().data).toMatchObject({ jobId: 'etl-job-42', job: 'full_pipeline' });
    expect(auditSpy).toHaveBeenCalledWith(
      'etl_run_queued',
      'etl_pipeline',
      'full_pipeline',
      { job: 'full_pipeline', mode: 'async', reason_provided: true },
    );

    mockExecuteEtlJob.mockResolvedValueOnce({
      status: 'success',
      total_duration_ms: 412,
      steps: [{ name: 'mat_views', status: 'success' }],
    });
    const syncRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/etl/run',
      payload: { job: 'mat_views', mode: 'sync' },
    });
    expect(syncRes.statusCode).toBe(200);
    expect(auditSpy).toHaveBeenCalledWith(
      'etl_run',
      'etl_pipeline',
      'mat_views',
      { job: 'mat_views', all_ok: true, total_duration_ms: 412, steps: 1 },
    );
    await app.close();
  });

  it('contracts queue job retry and queue resume mutations with PHI-safe audit (GC-07)', async () => {
    const { app, auditSpy } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'admin@org.test',
      role: 'admin',
      org_id: 1,
    });

    const unknownRetry = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/queues/fake-queue/jobs/1/retry',
    });
    expect(unknownRetry.statusCode).toBe(404);

    mockQueueGetJob.mockResolvedValueOnce(null);
    const missingJob = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/queues/medgnosis-rules/jobs/999/retry',
    });
    expect(missingJob.statusCode).toBe(404);

    const retryFn = vi.fn().mockResolvedValue(undefined);
    mockQueueGetJob.mockResolvedValueOnce({ id: '77', retry: retryFn });
    const retried = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/queues/medgnosis-rules/jobs/77/retry',
    });
    expect(retried.statusCode).toBe(200);
    expect(retryFn).toHaveBeenCalledTimes(1);
    expect(retried.json().data).toEqual({ queue: 'medgnosis-rules', jobId: '77', retried: true });
    expect(auditSpy).toHaveBeenCalledWith('queue_job_retry', 'bullmq_queue', 'medgnosis-rules', {
      queue: 'medgnosis-rules',
      retried: true,
    });

    mockQueueResume.mockClear();
    const unknownResume = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/queues/fake-queue/resume',
    });
    expect(unknownResume.statusCode).toBe(404);

    const resumed = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/queues/medgnosis-rules/resume',
    });
    expect(resumed.statusCode).toBe(200);
    expect(mockQueueResume).toHaveBeenCalledTimes(1);
    expect(resumed.json().data).toEqual({ queue: 'medgnosis-rules', paused: false });
    expect(auditSpy).toHaveBeenCalledWith('queue_resume', 'bullmq_queue', 'medgnosis-rules', {
      queue: 'medgnosis-rules',
      paused: false,
    });
    await app.close();
  });

  it('contracts PATCH /admin/knowledge/rules/:ruleId/status validation, 404, and audit (GC-07)', async () => {
    const { app, auditSpy } = await buildTestApp({
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'super@acumenus.net',
      role: 'super_admin',
      org_id: null,
    });

    const bad = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/knowledge/rules/abc/status',
      payload: { active: 'yes' },
    });
    expect(bad.statusCode).toBe(400);

    mockSql.mockResolvedValueOnce([]);
    const missing = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/knowledge/rules/9999/status',
      payload: { active: false, reason: 'Retire obsolete rule' },
    });
    expect(missing.statusCode).toBe(404);

    mockSql.mockResolvedValueOnce([
      { rule_id: 14, entity: 'ALERT_THRESHOLDS', attribute: 'CARE_GAP_CRITICAL_DAYS', active_ind: 'N' },
    ]);
    const updated = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/knowledge/rules/14/status',
      payload: { active: false, reason: 'Clinical committee review' },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().data).toEqual({ rule_id: 14, is_active: false });
    expect(auditSpy).toHaveBeenCalledWith(
      'clinical_rule_status_update',
      'clinical_rule',
      '14',
      {
        entity: 'ALERT_THRESHOLDS',
        attribute: 'CARE_GAP_CRITICAL_DAYS',
        active: false,
        reason_provided: true,
      },
    );
    await app.close();
  });
});
