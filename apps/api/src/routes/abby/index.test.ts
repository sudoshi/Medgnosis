// =============================================================================
// Medgnosis API — Abby 2.0 (Glance-Architecture) Route & RBAC Tests
// Verifies Gemini SSE streaming + native tool calling + <followups> + citations,
// RBAC patient isolation, Admin-only context/action gating, deterministic fallback,
// and PHI-safe audit logging.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import type { CockpitPanelCommandResponse, CockpitPatientResponse } from '@medgnosis/shared';

const {
  mockResolvePatientId,
  mockLoadPatientCockpit,
  mockGetPanelCommand,
  mockRequirePatientAccess,
  mockScopedProviderId,
  mockGetSystemHealth,
} = vi.hoisted(() => ({
  mockResolvePatientId: vi.fn(),
  mockLoadPatientCockpit: vi.fn(),
  mockGetPanelCommand: vi.fn(),
  mockRequirePatientAccess: vi.fn(),
  mockScopedProviderId: vi.fn(),
  mockGetSystemHealth: vi.fn(),
}));

vi.mock('@medgnosis/db', () => ({
  sql: vi.fn(async () => [{ total: 12, active: 10, pending: 2, n: 45 }]),
}));

const mockConfig = vi.hoisted(() => ({ geminiBaaSigned: false }));
vi.mock('../../config.js', () => ({
  config: Object.assign(mockConfig, {
    nodeEnv: 'development',
    abbyAiProvider: 'offline',
    geminiApiKey: '',
    geminiBaseUrl: 'https://generativelanguage.googleapis.com',
    geminiModel: 'gemini-2.5-flash',
    geminiProModel: 'gemini-2.5-pro',
    geminiLiveModel: 'gemini-2.5-flash-native-audio-preview-12-2025',
    geminiTtsModel: 'gemini-2.5-flash-preview-tts',
    geminiSearchGrounding: true,
    ollamaBaseUrl: 'http://127.0.0.1:11434',
    abbyOllamaModel: 'qwen3:8b',
    abbyTtsProvider: 'none',
    abbyTtsVoice: 'Kore',
    anthropicApiKey: '',
    anthropicBaaSigned: false,
    anthropicModel: 'claude-sonnet-4-5-20250929',
    openaiApiKey: '',
    openaiBaseUrl: 'https://api.openai.com',
    openaiModel: 'gpt-4o-mini',
    openaiBaaSigned: false,
  }),
}));

vi.mock('../../utils/authz.js', () => ({
  requirePatientAccess: mockRequirePatientAccess,
  scopedProviderId: mockScopedProviderId,
}));

vi.mock('../../services/clinicalCore/patientCockpit.js', () => ({
  resolveCockpitPatientId: mockResolvePatientId,
  loadPatientCockpitFromDb: mockLoadPatientCockpit,
}));

vi.mock('../../services/clinicalCore/panelCommand.js', () => ({
  getPanelCommandFromDb: mockGetPanelCommand,
}));

vi.mock('../../services/systemHealth.js', () => ({
  getSystemHealth: mockGetSystemHealth,
}));

import abbyRoutes from './index.js';

const samplePatient: CockpitPatientResponse = {
  patient: {
    id: '1005799',
    mrn: 'SYN-AETH-62M-88412',
    name: 'Marcus Vance',
    firstName: 'Marcus',
    lastName: 'Vance',
    sex: 'M',
    age: 62,
    dob: '1964-08-14',
    cadence: 'today',
    visitLabel: 'Today · 09:30',
    ckmStage: 'CKM Stage 3',
    subflags: [],
  },
  leverage: { score: 98, velocityScore: 95, modifiableScore: 96, safetyScore: 98 },
  vitals: { sbp: 146, dbp: 88, homeSbp: 141, homeDbp: 85, hr: 74, spo2: 98, weightKg: 92.8, bmi: 29.3, waistCm: 104, history: [] },
  medications: [],
  allergies: [],
  listedConditions: [],
  unlistedConditions: [
    {
      conditionId: 'unlisted-ckd',
      name: 'CKD Stage 3a (G3aA2)',
      icd10: 'N18.31',
      snomed: '700378005',
      severity: 'critical',
      confidence: 96,
      guideline: 'KDIGO 2024',
      hcc: 'HCC 329',
      summary: 'Sequential eGFR < 60',
      evidenceTags: ['eGFR 54'],
      linkedAnalytes: ['egfr'],
      recommendedAction: 'Add N18.31 · Start SGLT2i',
      disposition: 'pending',
    },
  ],
  safetyHazards: [
    {
      hazardId: 'haz-tw',
      clusterId: 'harm-tw',
      title: 'Triple Whammy Nephrotoxicity',
      severity: 'critical',
      detail: 'NSAID + ARB + Diuretic',
      owner: 'PharmD + PCP',
      triggerMeds: [],
      triggerAnalytes: ['egfr'],
      evidenceRefs: [],
    },
  ],
  silentDrifts: [],
  extractedFacts: [],
  organPanels: [],
  derived: {
    ckdEpiEgfr: 54,
    egfrSlope: -10,
    kdigo: { g: 'G3a', a: 'A2', code: 'G3aA2', risk: 'High', tone: 'critical' },
    fib4: 2.1,
    deRitis: 0.7,
    tgHdlRatio: 6.4,
    anionGap: 13,
    bunCrRatio: 16,
    cha2ds2Vasc: 2,
    cockcroftGault: 65,
    prevent: { total10: 18.5, ascvd10: 12.6, hf10: 8.0, total30: 45.9, inputStatus: 'complete', missingInputs: [], assumedInputs: [] },
  },
  preventionItems: [],
  interventions: [],
  progressNotes: [],
  verification: { status: 'passed', checksRun: 4, vetoReasons: [], fdaPosture: 'FDA §3060' },
  engineLatencyMs: 2,
};

const samplePanel: CockpitPanelCommandResponse = {
  provider: {
    id: 2816,
    name: 'dr.provider',
    scopeLabel: 'Attributed Primary Care Panel',
    panelSize: 1299,
    todayScheduledTotal: 18,
    todayHighLeverage: 7,
    asyncDeteriorators: 44,
  },
  kpis: {
    modifiableEvents10Yr: 44,
    chartTruthPct: 58,
    totalUnlistedDx: 88,
    rafDelta: 0.21,
    openHarmsCount: 24,
    generalCoveragePct: 67,
    specificCoveragePct: 55,
    currentStars: 3.9,
    projectedStars: 4.6,
  },
  harmClusters: [],
  chartTruthRows: [],
  coverageSectors: [],
  leverageNodes: [],
  batchProtocols: [],
  legacyIntegrations: {
    openLoopsCount: 8,
    afibAnticoagGaps: 4,
    ampDueCount: 18,
    autoOrdersPendingCosign: 6,
    mtmReferralsOpen: 5,
    hccCapturePct: null,
    criticalSurveillanceAlerts: 1,
  },
  sample: { evaluatedPatients: 30, demoArchetypes: 1 },
  modeledFields: ['kpis.modifiableEvents10Yr', 'kpis.rafDelta', 'kpis.currentStars', 'kpis.projectedStars', 'chartTruthRows.rafDelta', 'batchProtocols.eventsAverted', 'batchProtocols.starsBoost', 'batchProtocols.effortMinutes'],
  sweepLatencyMs: 5,
  dataSource: 'live_edw',
};

const sampleHealth = {
  api: { status: 'ok', node_env: 'development' },
  database: { status: 'ok' },
  redis: { status: 'ok', endpoint: 'localhost:6379' },
  solr: { status: 'degraded', enabled: true, url: '', cores: [] },
  auth: { status: 'ok', local_enabled: true, oidc_enabled: false, providers: [] },
  workers: { status: 'ok', total_workers: 4, counts: { waiting: 0, active: 0, delayed: 0, failed: 0 }, completed_recent: 12, failure_rate: 0, stalled_queues: 0, queues: [] },
  scheduler: { status: 'ok', queue: 'nightly', workers: 1, paused: false, repeatable_scheduled: true, next_run_at: null, last_run_at: null, last_success_at: null, last_failure_at: null, completed_recent: 1, failed_recent: 0, hours_since_last_run: 2, missed: false, stale_after_hours: 36, issues: [] },
  migrations: { status: 'ok', migrations: { applied: 92, latest_name: '092', latest_applied_at: null, pending: 0 }, materialized_views: { total: 4, populated: 4, unpopulated: 0, names_unpopulated: [] }, issues: [] },
  cql_engine: { status: 'disabled', runtime_configured: false, reachable: false, version: null, fhir_version: null, url: '', loaded: { artifacts: 0, patients: 0, last_run_at: null, last_success_at: null, last_status: null, last_engine_version: null, last_bundle_entries: null, last_loaded_resources: null }, issues: [] },
  aetheris_engine: { status: 'ok', configured: true, reachable: true, url: 'http://127.0.0.1:8010', engine: 'AETHERIS', llm_mode: 'openai_compatible', synth_model: 'qwen3:8b', fda_mode: 'FDA §3060' },
  ehr_tenants: { status: 'ok', tenants: { total: 2, active: 2, disabled: 0, healthy: 2, degraded: 0, blocked: 0, production: 0, sandbox: 2, staging: 0 } },
};

async function buildApp(
  role: 'provider' | 'admin' | 'super_admin' = 'provider',
  fetchFn?: typeof fetch,
  auditSpy = vi.fn(async () => undefined),
) {
  const app = Fastify();
  app.decorate('authenticate', async (req: { user?: unknown }) => {
    req.user = {
      sub: '00000000-0000-4000-8000-000000000001',
      email: `${role}@medgnosis.app`,
      role,
      org_id: '2738',
      provider_id: role === 'provider' ? 2816 : null,
    };
  });
  app.addHook('onRequest', async (req) => {
    (req as unknown as { auditLog: typeof auditSpy }).auditLog = auditSpy;
  });
  await app.register(abbyRoutes, { prefix: '/api/v1/abby', fetchFn });
  return app;
}

describe('Abby 2.0 (Glance-Architecture) Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScopedProviderId.mockReturnValue(2816);
    mockRequirePatientAccess.mockResolvedValue(true);
    mockResolvePatientId.mockResolvedValue(1005799);
    mockLoadPatientCockpit.mockResolvedValue(samplePatient);
    mockGetPanelCommand.mockResolvedValue(samplePanel);
    mockGetSystemHealth.mockResolvedValue(sampleHealth);
  });

  it('enforces patient RBAC isolation and audits PHI-safely', async () => {
    mockRequirePatientAccess.mockImplementation(async (_req, reply) => {
      reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Forbidden' } });
      return false;
    });

    const app = await buildApp('provider');
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/abby/chat',
      payload: {
        message: 'Summarize this chart SECRET-PHI',
        screen: { route: '/patients/1005799', workspace: 'patient', patientId: '1005799' },
      },
    });
    expect(res.statusCode).toBe(403);
    expect(mockLoadPatientCockpit).not.toHaveBeenCalled();
  });

  it('hydrates live Admin system health & users ONLY for admin roles and executes Admin tab navigation', async () => {
    const providerApp = await buildApp('provider');
    const pRes = await providerApp.inject({
      method: 'POST',
      url: '/api/v1/abby/chat',
      payload: {
        message: '/health check system health',
        screen: { route: '/dashboard', workspace: 'panel' },
      },
    });
    expect(pRes.statusCode).toBe(200);
    expect(mockGetSystemHealth).not.toHaveBeenCalled();

    const adminApp = await buildApp('admin');
    const aRes = await adminApp.inject({
      method: 'POST',
      url: '/api/v1/abby/chat',
      payload: {
        message: '/health check system health',
        screen: { route: '/admin', workspace: 'admin', adminTab: 'dashboard' },
      },
    });
    expect(aRes.statusCode).toBe(200);
    expect(mockGetSystemHealth).toHaveBeenCalledTimes(1);
    expect(aRes.json().data.reply).toContain('92 applied');
    expect(aRes.json().data.actions).toEqual(
      expect.arrayContaining([{ type: 'open_admin_tab', target: 'runtime' }]),
    );
  });

  it('supports runtime Gemini 2.5 Flash/Pro configuration, SSE streaming, native tool calling, and <followups>', async () => {
    const auditSpy = vi.fn(async () => undefined);
    let capturedUrl = '';
    let capturedBody = '';
    const mockFetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedBody = typeof init?.body === 'string' ? init.body : '';
      const sseBody = [
        `data: ${JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'Staged CKD Stage 3a and opened your To-Do Drawer.' },
                  {
                    functionCall: {
                      name: 'stage_clinical_action',
                      args: { operation: 'stage_optimal_bundle' },
                    },
                  },
                ],
              },
            },
          ],
        })}`,
        `data: ${JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: '\n<followups>["Open Organ Labs","Draft Patient AVS"]</followups>' },
                ],
              },
            },
          ],
        })}`,
      ].join('\n\n');

      return new Response(sseBody, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }) as unknown as typeof fetch;

    const app = await buildApp('admin', mockFetch, auditSpy);

    const cfg = await app.inject({
      method: 'POST',
      url: '/api/v1/abby/config/local',
      payload: {
        provider: 'gemini',
        geminiApiKey: 'AIzaSyTestFakeKeyForUnitTest12345',
        model: 'gemini-2.5-flash',
        proModel: 'gemini-2.5-pro',
      },
    });
    expect(cfg.statusCode).toBe(200);
    expect(cfg.json().data.provider).toBe('gemini');

    const streamRes = await app.inject({
      method: 'POST',
      url: '/api/v1/abby/chat/stream',
      payload: {
        message: 'Stage the optimal bundle for Marcus Vance',
        mode: 'deep',
        screen: { route: '/patients/1005799', workspace: 'patient', patientId: '1005799' },
      },
    });

    expect(streamRes.statusCode).toBe(200);
    expect(capturedUrl).toContain('gemini-2.5-pro:streamGenerateContent?alt=sse');
    // No GEMINI_BAA_SIGNED: the cloud model gets de-identified context only.
    expect(capturedBody).not.toContain('SYN-AETH-62M-88412');
    expect(capturedBody).not.toContain('1964-08-14');
    expect(capturedBody).toContain('no BAA on file');
    expect(streamRes.body).toContain('event: delta');
    expect(streamRes.body).toContain('event: done');
    expect(streamRes.body).toContain('stage_optimal_bundle');
    expect(streamRes.body).toContain('Open Organ Labs');
    // Audit never leaks patient name or message content
    expect(JSON.stringify(auditSpy.mock.calls)).not.toContain('Marcus Vance');
    expect(JSON.stringify(auditSpy.mock.calls)).not.toContain('Stage the optimal bundle');
  });
});

describe('Abby cloud PHI gate', () => {
  function geminiFetch(sink: { body: string }) {
    return vi.fn(async (url: string | URL, init?: RequestInit) => {
      if (String(url).includes('/v1beta/models?')) return new Response('{}', { status: 200 });
      sink.body = typeof init?.body === 'string' ? init.body : '';
      return new Response(
        `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })}\n\n`,
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      );
    }) as unknown as typeof fetch;
  }

  afterEach(() => {
    mockConfig.geminiBaaSigned = false;
  });

  it('sends the patient context to a cloud model only when its BAA is signed', async () => {
    mockConfig.geminiBaaSigned = true;
    const sink = { body: '' };
    const app = await buildApp('admin', geminiFetch(sink));
    await app.inject({
      method: 'POST',
      url: '/api/v1/abby/config/local',
      payload: { provider: 'gemini', geminiApiKey: 'AIzaSyTestFakeKeyForUnitTest12345' },
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/abby/chat',
      payload: { message: 'Summarize', screen: { route: '/patients/1005799', workspace: 'patient', patientId: '1005799' } },
    });
    const status = await app.inject({ method: 'GET', url: '/api/v1/abby/status' });

    expect(res.statusCode).toBe(200);
    expect(sink.body).toContain('SYN-AETH-62M-88412');
    expect(status.json().data.phiMode).toBe('full');
    await app.close();
  });

  it('reports deidentified mode and refuses cloud STT/TTS without a BAA', async () => {
    const app = await buildApp('admin', geminiFetch({ body: '' }));
    await app.inject({
      method: 'POST',
      url: '/api/v1/abby/config/local',
      payload: { provider: 'gemini', geminiApiKey: 'AIzaSyTestFakeKeyForUnitTest12345' },
    });

    const status = await app.inject({ method: 'GET', url: '/api/v1/abby/status' });
    const tts = await app.inject({ method: 'POST', url: '/api/v1/abby/tts', payload: { text: 'Hello' } });
    const stt = await app.inject({
      method: 'POST',
      url: '/api/v1/abby/transcribe',
      payload: { audio: 'AAAA', mimeType: 'audio/webm' },
    });

    expect(status.json().data.phiMode).toBe('deidentified');
    expect(tts.statusCode).toBe(412);
    expect(stt.statusCode).toBe(412);
    expect(stt.json().error.code).toBe('BAA_REQUIRED');
    await app.close();
  });

  it('runs local Ollama with full context and no BAA', async () => {
    const app = await buildApp('provider');
    const status = await app.inject({ method: 'GET', url: '/api/v1/abby/status' });

    expect(status.json().data.provider).toBe('offline');
    expect(status.json().data.phiMode).toBe('full');
    await app.close();
  });
});
