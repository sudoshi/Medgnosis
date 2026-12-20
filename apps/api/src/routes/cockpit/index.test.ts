// =============================================================================
// Medgnosis × Aetheris — Cockpit Routes Contract, Auth & Safety Gate Tests
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import Fastify from 'fastify';
import type { CockpitPatientResponse, CockpitPanelCommandResponse } from '@medgnosis/shared';

const {
  mockResolvePatientId,
  mockLoadPatientCockpit,
  mockGetPanelCommand,
  mockRequirePatientAccess,
  mockScopedProviderId,
  mockRequestAetherisSynthesis,
} = vi.hoisted(() => ({
  mockResolvePatientId: vi.fn(),
  mockLoadPatientCockpit: vi.fn(),
  mockGetPanelCommand: vi.fn(),
  mockRequirePatientAccess: vi.fn(),
  mockScopedProviderId: vi.fn(),
  mockRequestAetherisSynthesis: vi.fn(),
}));

vi.mock('@medgnosis/db', () => ({
  sql: vi.fn(async () => []),
}));

vi.mock('../../utils/authz.js', () => ({
  requirePatientAccess: mockRequirePatientAccess,
  scopedProviderId: mockScopedProviderId,
}));

vi.mock('../../services/clinicalCore/patientCockpit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/clinicalCore/patientCockpit.js')>();
  return {
    ...actual,
    resolveCockpitPatientId: mockResolvePatientId,
    loadPatientCockpitFromDb: mockLoadPatientCockpit,
  };
});

vi.mock('../../services/clinicalCore/panelCommand.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/clinicalCore/panelCommand.js')>();
  return {
    ...actual,
    getPanelCommandFromDb: mockGetPanelCommand,
  };
});

vi.mock('../../config.js', () => ({
  config: {
    aetherisEngineUrl: '',
    aetherisEngineTimeoutMs: 5000,
  },
}));

vi.mock('../../services/aetherisClient.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/aetherisClient.js')>();
  return {
    ...actual,
    requestAetherisSnapshotSynthesis: mockRequestAetherisSynthesis,
  };
});

import cockpitRoutes from './index.js';

const samplePatientCockpit: CockpitPatientResponse = {
  patient: {
    id: '1005799',
    slug: 'marcus-vance',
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
  leverage: { score: 96, velocityScore: 92, modifiableScore: 95, safetyScore: 98 },
  vitals: { sbp: 146, dbp: 88, homeSbp: 141, homeDbp: 85, hr: 74, spo2: 98, weightKg: 92.8, bmi: 29.3, waistCm: 104, history: [] },
  medications: [],
  allergies: [{ id: 'alg-1', substance: 'Lisinopril (cough)', drugClass: 'ACEI', reaction: 'cough', severity: 'moderate' }],
  listedConditions: [],
  unlistedConditions: [],
  safetyHazards: [],
  silentDrifts: [],
  extractedFacts: [],
  organPanels: [
    {
      key: 'renal',
      title: 'Renal',
      subtitle: 'eGFR',
      severity: 'critical',
      headline: 'CKD G3aA2',
      analytes: [
        {
          key: 'egfr',
          loinc: '98979-8',
          name: 'eGFR',
          shortName: 'eGFR',
          organPanel: 'renal',
          unit: 'mL/min',
          refLow: 60,
          refHigh: 120,
          polarity: 'low_bad',
          latestValue: 54,
          latestDate: '2026-12-01',
          latestZRef: -1.4,
          status: 'low',
          annualSlope: -10,
          deltaText: '-24',
          points: [{ date: '2026-12-01', label: 'Dec 2026', value: 54, zRef: -1.4 }],
        },
      ],
      derivedBadges: [],
      differentials: [],
    },
  ],
  derived: {
    ckdEpiEgfr: 54,
    egfrSlope: -10,
    kdigo: { g: 'G3a', a: 'A2', code: 'G3aA2', risk: 'High Risk', tone: 'critical' },
    fib4: 2.12,
    deRitis: 0.73,
    tgHdlRatio: 6.43,
    anionGap: 13,
    bunCrRatio: 16,
    cha2ds2Vasc: 2,
    cockcroftGault: 65,
    prevent: { total10: 18.5, ascvd10: 12.6, hf10: 8.0, total30: 45.9 },
  },
  preventionItems: [],
  interventions: [
    {
      id: 'int-sglt2i',
      title: 'Start Empagliflozin 10 mg daily',
      category: 'renal',
      guideline: 'KDIGO 2024',
      description: 'Reduces CKD progression',
      impactSummary: 'uACR -36%',
      linkedAnalytes: ['egfr', 'uacr'],
      deltas: { hba1c: -0.6 },
    },
  ],
  progressNotes: [],
  verification: { status: 'passed', checksRun: 4, vetoReasons: [], fdaPosture: 'FDA §3060' },
  engineLatencyMs: 2.1,
};

const samplePanel: CockpitPanelCommandResponse = {
  provider: {
    id: 2816,
    name: 'dr.udoshi',
    scopeLabel: 'Attributed Primary Care Panel',
    panelSize: 1299,
    todayScheduledTotal: 18,
    todayHighLeverage: 7,
    asyncDeteriorators: 44,
  },
  kpis: {
    modifiableEvents10Yr: 44.0,
    chartTruthPct: 58.4,
    totalUnlistedDx: 88,
    rafDelta: 0.21,
    openHarmsCount: 24,
    generalCoveragePct: 66,
    specificCoveragePct: 56,
    currentStars: 3.9,
    projectedStars: 4.6,
  },
  harmClusters: [],
  chartTruthRows: [],
  coverageSectors: [],
  leverageNodes: [],
  batchProtocols: [
    {
      id: 'proto-pharmd-tw',
      title: 'PharmD Triple-Whammy Sprint',
      ownerRole: 'PharmD',
      patientCount: 14,
      eventsAverted: 9.4,
      starsBoost: 0.18,
      harmsCleared: 14,
      unlistedClosed: 14,
      effortMinutes: 45,
      guardrail: 'Verify NSAID stop',
      standingOrderTag: 'MTM Protocol',
      harmClusterIds: ['harm-triple-whammy'],
    },
  ],
  legacyIntegrations: {
    openLoopsCount: 12,
    afibAnticoagGaps: 4,
    ampDueCount: 20,
    autoOrdersPendingCosign: 8,
    mtmReferralsOpen: 6,
    hccCapturePct: 70,
    criticalSurveillanceAlerts: 2,
  },
  sweepLatencyMs: 14.2,
  dataSource: 'live_edw_hybrid',
};

async function buildTestApp(auditSpy = vi.fn(async () => undefined)) {
  const app = Fastify();
  app.decorate('authenticate', async (req: { user?: unknown }) => {
    req.user = { sub: 'u-1', email: 'dr.udoshi@medgnosis.app', role: 'provider', org_id: '2738' };
  });
  app.addHook('onRequest', async (req) => {
    (req as unknown as { auditLog: typeof auditSpy }).auditLog = auditSpy;
  });
  await app.register(cockpitRoutes, { prefix: '/api/v1/cockpit' });
  return app;
}

describe('Cockpit API Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScopedProviderId.mockReturnValue(2816);
    mockRequirePatientAccess.mockResolvedValue(true);
    mockResolvePatientId.mockResolvedValue(1005799);
    mockLoadPatientCockpit.mockResolvedValue(samplePatientCockpit);
    mockGetPanelCommand.mockResolvedValue(samplePanel);
  });

  it('serves Tier 1 Panel Command and batch delegation with PHI-safe audit', async () => {
    const auditSpy = vi.fn(async () => undefined);
    const app = await buildTestApp(auditSpy);

    const res = await app.inject({ method: 'GET', url: '/api/v1/cockpit/panel/command' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.provider.panelSize).toBe(1299);

    const del = await app.inject({
      method: 'POST',
      url: '/api/v1/cockpit/panel/delegate',
      payload: { protocolIds: ['proto-pharmd-tw'] },
    });
    expect(del.statusCode).toBe(200);
    expect(del.json().data.delegated).toBe(true);
    expect(del.json().data.impactedPatients).toBe(14);
    expect(auditSpy).toHaveBeenCalledWith(
      'cockpit_panel_delegate',
      'cockpit_panel',
      undefined,
      expect.objectContaining({ protocol_count: 1, impacted_patients: 14 }),
    );
  });

  it('blocks commit-todo with HTTP 422 when Layer 4 Safety Gate vetoes an allergic therapy', async () => {
    const auditSpy = vi.fn(async () => undefined);
    const app = await buildTestApp(auditSpy);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/cockpit/patients/marcus-vance/commit-todo',
      payload: {
        stagedConditions: [],
        activeInterventions: ['int-sglt2i'],
        stagedPrevention: [],
        proposedTherapies: [{ ingredient: 'lisinopril', dailyDoseMg: 10 }],
      },
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('SAFETY_GATE_VETO');
    expect(res.json().data.verification.status).toBe('vetoed');
    expect(auditSpy).toHaveBeenCalledWith(
      'cockpit_gate_veto',
      'cockpit_patient',
      undefined,
      expect.objectContaining({ has_allergy_veto: true }),
    );
  });

  it('runs What-If simulation and commits safe staged actions with PHI-safe audit', async () => {
    const auditSpy = vi.fn(async () => undefined);
    const app = await buildTestApp(auditSpy);

    const sim = await app.inject({
      method: 'POST',
      url: '/api/v1/cockpit/patients/1005799/simulate',
      payload: { activeInterventionIds: ['int-sglt2i'] },
    });
    expect(sim.statusCode).toBe(200);
    expect(sim.json().data.activeInterventionIds).toEqual(['int-sglt2i']);

    const commit = await app.inject({
      method: 'POST',
      url: '/api/v1/cockpit/patients/1005799/commit-todo',
      payload: {
        stagedConditions: [],
        activeInterventions: ['int-sglt2i'],
        stagedPrevention: ['prev-crc'],
      },
    });
    expect(commit.statusCode).toBe(200);
    expect(commit.json().data.committed).toBe(true);
    expect(commit.json().data.ordersStaged).toBe(2);
  });

  it('serves grounded synthesis JSON and SSE stream and audits Layer 4 veto fallbacks PHI-safely', async () => {
    const auditSpy = vi.fn(async () => undefined);
    const app = await buildTestApp(auditSpy);

    mockRequestAetherisSynthesis.mockResolvedValueOnce({
      status: 'vetoed_fallback',
      model: 'MedAIBase/MedGemma1.5:4b',
      usedLlm: true,
      synthesis: {
        executiveSummary: 'Safe deterministic synthesis',
        tradeoffs: ['Avoid ACEI'],
        apNote: 'Safe A&P',
        patientAvs: 'Safe AVS',
      },
      verification: {
        status: 'vetoed',
        veto_reasons: ['ALLERGY_VETO: lisinopril'],
        numeric_checks_passed: 2,
        provenance_checks_passed: 1,
        safety_checks_passed: 0,
      },
      latencyMs: 120.4,
      fdaPosture: 'Non-Device CDS',
    });

    const syn = await app.inject({
      method: 'POST',
      url: '/api/v1/cockpit/patients/1005799/synthesis',
    });
    expect(syn.statusCode).toBe(200);
    expect(syn.json().data.status).toBe('vetoed_fallback');
    expect(auditSpy).toHaveBeenCalledWith(
      'cockpit_gate_veto',
      'cockpit_synthesis',
      undefined,
      expect.objectContaining({ veto_count: 1, fallback_enforced: true }),
    );

    mockRequestAetherisSynthesis.mockResolvedValueOnce({
      status: 'verified_llm',
      model: 'MedAIBase/MedGemma1.5:4b',
      usedLlm: true,
      synthesis: {
        executiveSummary: 'Verified MedGemma synthesis',
        tradeoffs: ['Prioritize nephroprotection'],
        apNote: '1. Stop NSAID',
        patientAvs: 'Plain language AVS',
      },
      verification: {
        status: 'passed',
        veto_reasons: [],
        numeric_checks_passed: 3,
        provenance_checks_passed: 1,
        safety_checks_passed: 2,
      },
      latencyMs: 980.0,
      fdaPosture: 'Non-Device CDS',
    });

    const sse = await app.inject({
      method: 'GET',
      url: '/api/v1/cockpit/patients/1005799/synthesis/stream',
    });
    expect(sse.statusCode).toBe(200);
    expect(sse.headers['content-type']).toContain('text/event-stream');
    expect(sse.body).toContain('event: deterministic');
    expect(sse.body).toContain('event: synthesis');
    expect(sse.body).toContain('Verified MedGemma synthesis');
    expect(sse.body).toContain('event: done');
  });
});
