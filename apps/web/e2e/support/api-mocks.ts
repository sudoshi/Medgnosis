import type { Page, Route } from '@playwright/test';
import type { SystemAlertingStatus, SystemHealth } from '../../src/pages/admin/types.js';

type MockResponseBody = Record<string, unknown>;

async function fulfillJson(route: Route, body: MockResponseBody, status = 200): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function successBody(data: unknown, meta?: MockResponseBody): MockResponseBody {
  return meta
    ? { success: true, data, meta }
    : { success: true, data };
}

export async function mockAuthProviderDiscovery(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/providers', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          local_enabled: true,
          oidc_enabled: false,
          oidc_label: null,
          oidc_redirect_path: null,
        },
      }),
    });
  });
}

export const invitedUser = {
  id: '00000000-0000-4000-8000-000000000111',
  email: 'invited.clinician@example.test',
  first_name: 'Invited',
  last_name: 'Clinician',
  role: 'provider',
  roles: ['provider'],
  permissions: ['patients:read'],
  org_id: '00000000-0000-4000-8000-000000000222',
  provider_id: 101,
  mfa_enabled: false,
  must_change_password: false,
  created_at: '2026-06-18T12:00:00.000Z',
  updated_at: '2026-06-18T12:00:00.000Z',
};

export const invitedAuthTokens = {
  access_token: 'e2e-access-token',
  refresh_token: 'e2e-refresh-token',
  expires_in: 900,
};

export const providerUser = {
  ...invitedUser,
  id: '00000000-0000-4000-8000-000000000121',
  email: 'provider@example.test',
  first_name: 'Priya',
  last_name: 'Provider',
  permissions: ['patients:read', 'patients:write'],
};

export const providerAuthTokens = {
  access_token: 'e2e-provider-access-token',
  refresh_token: 'e2e-provider-refresh-token',
  expires_in: 900,
};

export const analystUser = {
  id: '00000000-0000-4000-8000-000000000131',
  email: 'analyst@example.test',
  first_name: 'Alex',
  last_name: 'Analyst',
  role: 'analyst',
  roles: ['analyst'],
  permissions: ['patients:read'],
  org_id: invitedUser.org_id,
  provider_id: null,
  mfa_enabled: false,
  must_change_password: false,
  created_at: '2026-06-18T12:00:00.000Z',
  updated_at: '2026-06-18T12:00:00.000Z',
};

export const analystAuthTokens = {
  access_token: 'e2e-analyst-access-token',
  refresh_token: 'e2e-analyst-refresh-token',
  expires_in: 900,
};

export const adminUser = {
  id: '00000000-0000-4000-8000-000000000010',
  email: 'admin@example.test',
  first_name: 'Ada',
  last_name: 'Admin',
  role: 'super_admin',
  roles: ['super_admin', 'admin'],
  permissions: [
    'admin:access',
    'admin:users',
    'admin:roles',
    'admin:auth-providers',
    'admin:audit',
    'admin:system-health',
    'admin:etl',
    'admin:ehr',
  ],
  org_id: '00000000-0000-4000-8000-000000000333',
  provider_id: null,
  mfa_enabled: false,
  must_change_password: false,
  created_at: '2026-06-18T12:00:00.000Z',
  updated_at: '2026-06-18T12:00:00.000Z',
};

export const adminAuthTokens = {
  access_token: 'e2e-admin-access-token',
  refresh_token: 'e2e-admin-refresh-token',
  expires_in: 900,
};

export const superAdminUser = adminUser;
export const superAdminAuthTokens = adminAuthTokens;

export const standardAdminUser = {
  ...adminUser,
  id: '00000000-0000-4000-8000-000000000141',
  email: 'standard.admin@example.test',
  first_name: 'Anika',
  last_name: 'Admin',
  role: 'admin',
  roles: ['admin'],
  permissions: [
    'admin:access',
    'admin:users',
    'admin:audit',
    'admin:system-health',
    'admin:etl',
    'admin:ehr',
    'patients:read',
    'patients:write',
  ],
};

export const standardAdminAuthTokens = {
  access_token: 'e2e-standard-admin-access-token',
  refresh_token: 'e2e-standard-admin-refresh-token',
  expires_in: 900,
};

export const mfaEnabledAdminUser = {
  ...adminUser,
  mfa_enabled: true,
};

export const mfaChallenge = {
  mfa_required: true,
  mfa_token: 'e2e-pending-mfa-token',
  expires_in: 300,
  user: {
    id: adminUser.id,
    email: adminUser.email,
    first_name: adminUser.first_name,
    last_name: adminUser.last_name,
    role: adminUser.role,
  },
};

export const pendingInvite = {
  email: invitedUser.email,
  first_name: invitedUser.first_name,
  last_name: invitedUser.last_name,
  role: invitedUser.role,
  expires_at: '2026-06-25T12:00:00.000Z',
};

export function inviteLookupSuccessBody(body: MockResponseBody = {}): MockResponseBody {
  return {
    success: true,
    data: {
      invite: {
        ...pendingInvite,
        ...body,
      },
    },
  };
}

export function inviteActivationSuccessBody(body: MockResponseBody = {}): MockResponseBody {
  return {
    success: true,
    data: {
      message: 'Your account is active. Redirecting to sign in...',
      ...body,
    },
  };
}

export function inviteActivationErrorBody(message = 'Invite link has expired.'): MockResponseBody {
  return {
    success: false,
    error: {
      code: 'INVITE_INVALID',
      message,
    },
  };
}

export async function seedAuthenticatedSession(
  page: Page,
  user: MockResponseBody = adminUser,
  tokens: MockResponseBody = adminAuthTokens,
): Promise<void> {
  await page.addInitScript(({ seededUser, seededTokens }) => {
    window.localStorage.setItem('medgnosis-auth', JSON.stringify({
      state: {
        user: seededUser,
        tokens: seededTokens,
        isAuthenticated: true,
      },
      version: 0,
    }));
  }, { seededUser: user, seededTokens: tokens });
}

export const sampleCockpitPanelData = {
  provider: {
    id: 2816,
    name: 'Dr. Clinician',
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
    generalCoveragePct: 67,
    specificCoveragePct: 55,
    currentStars: 3.9,
    projectedStars: 4.6,
  },
  harmClusters: [
    {
      id: 'harm-triple-whammy',
      title: 'Triple Whammy (NSAID + RAAS + Diuretic)',
      shortTitle: 'Triple Whammy',
      count: 14,
      tone: 'critical',
      owner: 'PharmD + PCP',
      summary: 'Active nephrotoxic triad accelerating eGFR decline.',
      patientIds: ['123'],
    },
  ],
  chartTruthRows: [
    {
      id: 'unlisted-ckd',
      condition: 'CKD Stage 3a–3b',
      icd10: 'N18.31',
      documentedPct: 48,
      inferredTruePct: 86,
      unlistedCount: 46,
      rafDelta: 0.06,
      tone: 'critical',
      patientIds: ['123'],
    },
  ],
  coverageSectors: [
    { id: 'cov-crc', label: 'CRC Screen', ring: 'general', currentPct: 0, targetPct: 82, openGapCount: 0, authority: 'USPSTF A', tone: 'info', source: 'no_data', measureCodes: [] },
    { id: 'cov-sglt2', label: 'CKD SGLT2i', ring: 'specific', currentPct: 44, targetPct: 78, openGapCount: 24, authority: 'KDIGO 1A', tone: 'critical', source: 'care_gap', measureCodes: ['CKD-09'] },
  ],
  leverageNodes: [
    {
      patientId: '123',
      slug: 'marcus-vance',
      name: 'Launch, Ehr',
      ageSex: '62M',
      mrn: 'SYN-AETH-62M-88412',
      cadence: 'today',
      visitLabel: 'Today · 09:30',
      leverageScore: 96,
      velocityScore: 92,
      modifiableScore: 95,
      safetyScore: 98,
      unlistedCount: 4,
      safetyHazardCount: 2,
      prevent10Yr: 18.5,
      kdigoCode: 'G3aA2',
      headline: 'Active Triple Whammy + Unlisted CKD G3aA2',
      harmClusterIds: ['harm-triple-whammy'],
      conditionIds: ['unlisted-ckd'],
      isArchetype: true,
    },
  ],
  batchProtocols: [
    {
      id: 'proto-pharmd-tw',
      title: 'PharmD Triple-Whammy Deprescribing Sprint',
      ownerRole: 'PharmD',
      patientCount: 14,
      eventsAverted: 9.4,
      starsBoost: 0.18,
      harmsCleared: 14,
      unlistedClosed: 14,
      effortMinutes: 45,
      guardrail: 'Verify OTC NSAID cessation.',
      standingOrderTag: 'MTM Collaborative Practice Protocol',
      harmClusterIds: ['harm-triple-whammy'],
    },
  ],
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
  sweepLatencyMs: 14.2,
  dataSource: 'live_edw',
};

export function buildSampleCockpitPatientData(id: string | number = 123) {
  return {
    patient: {
      id: String(id),
      slug: 'marcus-vance',
      mrn: `MRN-${id}`,
      name: 'Launch, Ehr',
      firstName: 'Ehr',
      lastName: 'Launch',
      sex: 'M',
      age: 62,
      dob: '1964-08-14',
      cadence: 'today',
      visitLabel: 'Today · 09:30',
      ckmStage: 'CKM Stage 3',
      subflags: [{ label: 'CKD G3aA2', tone: 'critical' }],
    },
    leverage: { score: 96, velocityScore: 92, modifiableScore: 95, safetyScore: 98 },
    vitals: {
      sbp: 146,
      dbp: 88,
      homeSbp: 141,
      homeDbp: 85,
      hr: 74,
      spo2: 98,
      weightKg: 92.8,
      bmi: 29.3,
      waistCm: 104,
      history: [
        { date: '2024-06-15T09:00:00Z', label: 'Jun 2024', sbp: 132, dbp: 82, weightKg: 88.2, bmi: 27.8, hr: 72 },
        { date: '2026-12-15T09:00:00Z', label: 'Dec 2026', sbp: 146, dbp: 88, weightKg: 92.8, bmi: 29.3, hr: 74 },
      ],
    },
    medications: [
      {
        medId: 'med-1',
        name: 'Losartan 50 mg',
        ingredient: 'losartan',
        drugClass: 'ARB',
        dailyDoseMg: 50,
        doseText: '50 mg PO daily',
        source: 'ehr_structured',
        toxicityBadge: { label: 'Triple Whammy', tone: 'critical' },
      },
      {
        medId: 'ext-1',
        name: 'Ibuprofen 400 mg OTC',
        ingredient: 'ibuprofen',
        drugClass: 'NSAID',
        dailyDoseMg: 400,
        doseText: 'OTC PRN',
        source: 'medgemma_extracted',
        toxicityBadge: { label: 'Triple Whammy', tone: 'critical' },
        quoteSpan: 'takes OTC Ibuprofen 400 mg 3-4x/week',
        sourceRef: 'DocumentReference/doc-intake',
      },
    ],
    allergies: [{ id: 'alg-1', substance: 'Lisinopril (cough)', drugClass: 'ACEI', reaction: 'cough', severity: 'moderate' }],
    listedConditions: [
      { conditionId: 'c1', name: 'Essential Hypertension', icd10: 'I10', onsetDate: '2022-01-01', status: 'ACTIVE', controlStatus: 'suboptimal', summary: 'BP 146/88' },
    ],
    unlistedConditions: [
      {
        conditionId: 'unlisted-ckd',
        name: 'CKD Stage 3a (G3aA2)',
        icd10: 'N18.31',
        snomed: '700378005',
        severity: 'critical',
        confidence: 96,
        guideline: 'KDIGO 2024',
        hcc: 'HCC 329 (V28)',
        summary: '3 sequential eGFR <60 (latest 54, slope -10.0/yr) + uACR 64 mg/g.',
        evidenceTags: ['eGFR 54', 'uACR 64', 'Slope -10.0/yr'],
        linkedAnalytes: ['egfr', 'scr', 'uacr'],
        recommendedAction: 'Add N18.31 · Stop NSAID · Start SGLT2i',
        disposition: 'pending',
      },
    ],
    safetyHazards: [
      {
        hazardId: 'haz-triple-whammy',
        clusterId: 'harm-triple-whammy',
        title: 'Active "Triple Whammy" Nephrotoxicity (NSAID + RAAS + Diuretic)',
        severity: 'critical',
        detail: 'Concurrent Ibuprofen + Losartan + HCTZ accelerating eGFR decline.',
        owner: 'PharmD + PCP',
        triggerMeds: ['med-1', 'ext-1'],
        triggerAnalytes: ['egfr', 'scr'],
        evidenceRefs: ['DocumentReference/doc-intake'],
      },
    ],
    silentDrifts: [
      { analyte: 'egfr', code: 'RAPID_CKD_PROGRESSION', delta: -10.0, detail: 'Annualized eGFR slope -10.0 mL/min/yr.' },
    ],
    extractedFacts: [
      {
        factId: 'f1',
        category: 'otc_medication',
        payload: { drug: 'ibuprofen', mg: 400 },
        confidence: 0.96,
        sourceDocumentRef: 'DocumentReference/doc-intake',
        quoteSpan: 'takes OTC Ibuprofen 400 mg 3-4x/week',
        charStart: 10,
        charEnd: 46,
        verifiedSpan: true,
        clinicianStatus: 'unreviewed',
      },
    ],
    organPanels: [
      {
        key: 'renal',
        title: 'Renal / Chem-7 & Endocrine',
        subtitle: 'eGFR · SCr · uACR · Electrolytes',
        severity: 'critical',
        headline: 'CKD Stage 3a (G3aA2) + Hemodynamic Nephrotoxicity',
        analytes: [
          {
            key: 'egfr',
            loinc: '98979-8',
            name: 'eGFR (CKD-EPI)',
            shortName: 'eGFR',
            organPanel: 'renal',
            unit: 'mL/min',
            refLow: 60,
            refHigh: 120,
            polarity: 'low_bad',
            latestValue: 54,
            latestDate: '2026-12-15T09:00:00Z',
            latestZRef: -1.43,
            status: 'critical_low',
            annualSlope: -10.0,
            deltaText: '-24',
            points: [
              { date: '2024-06-15T09:00:00Z', label: 'Jun 2024', value: 78, zRef: -0.23 },
              { date: '2026-12-15T09:00:00Z', label: 'Dec 2026', value: 54, zRef: -1.43 },
            ],
          },
        ],
        derivedBadges: [{ label: 'KDIGO', value: 'G3aA2 (High Risk)', tone: 'critical' }],
        differentials: [
          {
            id: 'ddx-ckd',
            rank: 1,
            diagnosis: 'CKD Stage 3a (G3aA2) + Triple Whammy',
            icd10: 'N18.31',
            confidencePct: 96,
            tone: 'critical',
            rationale: 'eGFR declined 78 -> 54 with persistent uACR 64 and chronic OTC Ibuprofen.',
            guideline: 'KDIGO 2024',
            evidenceTags: ['eGFR 54', 'uACR 64'],
            linkedAnalytes: ['egfr', 'uacr'],
          },
        ],
      },
      { key: 'hepatic', title: 'Hepatic / LFT & Congestion', subtitle: 'ALT · AST · GGT', severity: 'caution', headline: 'MASLD Indeterminate Fibrosis (FIB-4 2.12)', analytes: [], derivedBadges: [{ label: 'FIB-4', value: '2.12', tone: 'caution' }], differentials: [] },
      { key: 'cardiometabolic', title: 'Cardiometabolic & Glycemic', subtitle: 'HbA1c · LDL · TG', severity: 'critical', headline: 'Unlisted Type 2 DM (A1c 6.8%)', analytes: [], derivedBadges: [{ label: 'PREVENT 10Y', value: '18.5%', tone: 'critical' }], differentials: [] },
      { key: 'hematology', title: 'Hematology / CBC', subtitle: 'Hgb · MCV · RDW · Plt', severity: 'critical', headline: 'Microcytic Anemia / Occult GI Loss', analytes: [], derivedBadges: [], differentials: [] },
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
      cockcroftGault: 68,
      prevent: { total10: 18.5, ascvd10: 12.6, hf10: 8.0, total30: 45.9, inputStatus: 'complete', missingInputs: [], assumedInputs: [] },
    },
    preventionItems: [
      {
        id: 'prev-crc',
        category: 'general',
        title: 'Diagnostic Colonoscopy (Upgraded)',
        authority: 'USPSTF / AGA',
        grade: 'Grade A',
        status: 'upgraded_diagnostic',
        tone: 'critical',
        detail: 'Microcytic anemia upgrades routine screen to Diagnostic Colonoscopy.',
        recommendedOrder: 'Fast-Track GI Diagnostic Colonoscopy',
      },
    ],
    interventions: [
      {
        id: 'int-stop-nsaid',
        title: 'Discontinue OTC NSAID -> Topical Diclofenac',
        category: 'safety',
        guideline: 'KDIGO 2024',
        description: 'Breaks Triple Whammy nephrotoxicity.',
        impactSummary: 'eGFR +4.5 · Hgb +0.8',
        safetyGuardrail: 'Confirm patient stops OTC Ibuprofen.',
        linkedAnalytes: ['egfr'],
        deltas: { egfr: 4.5, sbp: -3 },
      },
      {
        id: 'int-sglt2i',
        title: 'Initiate Empagliflozin 10 mg PO daily (SGLT2i)',
        category: 'renal',
        guideline: 'KDIGO 2024',
        description: 'Slows CKD progression and cuts uACR by 36%.',
        impactSummary: 'uACR -36% · HbA1c -0.6%',
        linkedAnalytes: ['egfr', 'uacr'],
        deltas: { sbp: -4, weight: -2.4 },
      },
    ],
    progressNotes: [
      {
        id: 'doc-intake',
        date: '2026-12-20T08:45:00Z',
        title: 'Intake RN Note',
        author: 'S. Holloway, RN',
        category: 'Clinical Note',
        excerpt: 'Reports right knee morning stiffness — takes OTC Ibuprofen 400 mg 3-4x/week.',
        fullText: 'Reports right knee morning stiffness — takes OTC Ibuprofen 400 mg 3-4x/week. Home BP log averages 141/85.',
      },
    ],
    verification: {
      status: 'passed',
      checksRun: 6,
      vetoReasons: [],
      fdaPosture: 'FDA §3060 Non-Device CDS · Deterministic Gate Verified',
    },
    engineLatencyMs: 3.1,
  };
}

export async function mockAuthenticatedShellApis(page: Page): Promise<void> {
  await page.route('**/api/v1/cockpit/panel/command', async (route) => {
    await fulfillJson(route, successBody(sampleCockpitPanelData));
  });

  await page.route('**/api/v1/cockpit/archetypes', async (route) => {
    await fulfillJson(route, successBody([
      { patientId: '123', slug: 'marcus-vance', mrn: 'SYN-AETH-62M-88412', name: 'Launch, Ehr', sex: 'M', dob: '1964-08-14' },
    ]));
  });

  await page.route('**/api/v1/cockpit/panel/delegate', async (route) => {
    await fulfillJson(route, successBody({
      delegated: true,
      auditId: 'audit-1',
      protocolCount: 1,
      tasksCreated: 1,
      taskIds: [401],
      impactedPatients: 14,
      huddleBrief: 'Morning huddle brief',
      handoffSummary: 'Saved 1 care-team task covering 14 patients to the Medgnosis worklist (not sent to EHR).',
    }));
  });

  await page.route('**/api/v1/cockpit/panel/tasks', async (route) => {
    await fulfillJson(route, successBody([]));
  });

  await page.route('**/api/v1/cockpit/panel/tasks/*', async (route) => {
    await fulfillJson(route, successBody({ taskId: 401, taskStatus: 'Completed' }));
  });

  await page.route('**/api/v1/cockpit/patients/*', async (route) => {
    await fulfillJson(route, successBody(buildSampleCockpitPatientData(123)));
  });

  await page.route('**/api/v1/dashboard', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          stats: {
            total_patients: { value: 0, trend: 0 },
            active_patients: 0,
            care_gaps: { value: 0, trend: 0 },
            risk_score: { high_risk_count: 0, high_risk_percentage: 0, trend: 0 },
            encounters: { value: 0, trend: 0 },
          },
          analytics: {
            care_gap_summary: {
              total: 0,
              by_priority: { high: 0, medium: 0, low: 0 },
            },
            risk_stratification: { distribution: [] },
            recent_encounters: [],
          },
          clinician: {
            todays_schedule: [],
            urgent_alerts: [],
            critical_alert_count: 0,
            abby_briefing: {
              enabled: true,
              message: 'Ask me about your patients or care gaps.',
            },
          },
        },
      }),
    });
  });

  await page.route('**/api/v1/alerts**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          alerts: [],
          pagination: { page: 1, per_page: 1, total: 0 },
        },
      }),
    });
  });

  await page.route('**/api/v1/insights/morning-briefing', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { briefing: 'Ask me about your patients or care gaps.' },
      }),
    });
  });
}

export async function mockSmartLaunchCompletion(
  page: Page,
  body: MockResponseBody = { patient_id: 123 },
  status = 200,
): Promise<void> {
  await page.route('**/api/v1/ehr/launch/complete', async (route) => {
    const success = status >= 200 && status < 300;
    await route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(success
        ? {
          success: true,
          data: {
            smart_session_id: '11111111-1111-4111-8111-111111111111',
            ehr_tenant_id: 42,
            patient_id: null,
            launch_context: {
              patient: 'Patient/pat-1',
              fhirUser: 'Practitioner/doc-1',
            },
            ...body,
          },
        }
        : {
          success: false,
          error: {
            code: 'SMART_HANDOFF_INVALID',
            message: 'SMART launch handoff is invalid or expired',
          },
        }),
    });
  });
}

export async function mockPatientDetailApis(page: Page, patientId = 123): Promise<void> {
  await page.route(`**/api/v1/patients/${patientId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          id: patientId,
          first_name: 'Ehr',
          last_name: 'Launch',
          mrn: 'MRN-123',
          date_of_birth: '1975-04-12',
          gender: 'female',
          race: null,
          ethnicity: null,
          primary_phone: null,
          email: null,
          active_ind: 'Y',
          pcp: null,
          insurance: null,
          address: null,
          allergies: [],
          summary: {
            conditions_count: 0,
            encounters_count: 0,
            allergies_count: 0,
            open_care_gaps_count: 0,
          },
        },
      }),
    });
  });

  for (const suffix of ['conditions', 'encounters', 'observations', 'medications']) {
    await page.route(`**/api/v1/patients/${patientId}/${suffix}**`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
      });
    });
  }

  await page.route(`**/api/v1/patients/${patientId}/care-bundle`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          overall_compliance_pct: 100,
          bundles: [],
          total_measures: 0,
          deduplicated_measures: 0,
        },
      }),
    });
  });
}

function releaseSmokeCommandSummary() {
  return {
    environment: 'production',
    authorityScope: { isGlobal: false, role: 'admin', orgId: 1 },
    truthSignals: {
      measureEvaluator: 'sql',
      surveillanceMode: 'simulated',
      cloudAiBaaSigned: false,
      localAuthEnabled: true,
      oidcEnabled: true,
    },
    badges: {
      exceptions: 2,
      terminologyDrift: 1,
      measureBlocked: 1,
      knowledgePending: 0,
      empiOpen: 1,
      aiVetoes: 0,
      warehouseStale: 0,
      interopIssues: 1,
      solrUnhealthy: 0,
      pendingInvites: 1,
      workerFailed: 0,
      dqOpen: 0,
      alertStatus: 0,
      audit24h: 12,
    },
    pillars: [
      {
        pillar: 'clinical',
        label: 'Pillar I · Core Clinical',
        status: 'degraded',
        headline: '2 clinical governance item(s) to review',
        issueCount: 2,
        metrics: [
          { label: 'VSAC Sets', value: 142 },
          { label: 'EMPI Open', value: 1 },
          { label: 'L4 Vetoes (30d)', value: 0 },
        ],
      },
      {
        pillar: 'platform',
        label: 'Pillar II · Technical & Data',
        status: 'degraded',
        headline: '1 warehouse or interop issue(s) active',
        issueCount: 1,
        metrics: [
          { label: 'EDW Patients', value: 1005791 },
          { label: 'Active Tenants', value: 1 },
          { label: 'Pending Invites', value: 1 },
        ],
      },
      {
        pillar: 'ops',
        label: 'Pillar III · Monitoring & Ops',
        status: 'ok',
        headline: 'Workers, scheduler, validators & audit healthy',
        issueCount: 0,
        metrics: [
          { label: 'Workers', value: 17 },
          { label: 'Failed Jobs', value: 0 },
          { label: 'Audit (24h)', value: 12 },
        ],
      },
    ],
    exceptions: [
      {
        id: 'vsac-drift',
        pillar: 'clinical',
        severity: 'warning',
        title: 'VSAC measure-to-value-set version drift present',
        detail: 'Local measure code versions differ from matched VSAC CMS versions.',
        metric: '1 measures',
        targetPath: '/admin/clinical/terminologies',
        actionLabel: 'Inspect drift',
      },
      {
        id: 'ehr-tenant-degraded',
        pillar: 'platform',
        severity: 'warning',
        title: 'EHR / FHIR tenant connectivity or readiness degraded',
        detail: '0 blocked · 1 degraded · 0 FHIR errors (24h).',
        metric: '1 tenants',
        targetPath: '/admin/platform/interop',
        actionLabel: 'Diagnose tenants',
      },
    ],
    dataStores: [
      {
        key: 'phm_edw',
        name: 'PHM EDW + Star Schema',
        kind: 'proprietary',
        status: 'ok',
        summary: '~1,005,791 patients · 94 migrations · 8/8 MVs',
        targetPath: '/admin/platform/warehouse',
      },
      {
        key: 'vsac',
        name: 'VSAC & Clinical Terminologies',
        kind: 'standard',
        status: 'degraded',
        summary: '142 value sets · 1 version-drift measure(s)',
        targetPath: '/admin/clinical/terminologies',
      },
    ],
    generatedAt: '2026-06-18T12:00:00.000Z',
  };
}

export async function mockAdminApis(page: Page): Promise<void> {
  await page.route('**/api/v1/admin/command-summary', async (route) => {
    await fulfillJson(route, successBody(releaseSmokeCommandSummary()));
  });

  await page.route('**/api/v1/admin/audit-log**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          logs: [
            {
              audit_id: 'audit-1',
              event_type: 'login',
              target_type: 'app_user',
              target_id: adminUser.id,
              description: 'Admin signed in',
              user_email: adminUser.email,
              user_first_name: adminUser.first_name,
              user_last_name: adminUser.last_name,
              created_at: '2026-06-18T12:00:00.000Z',
            },
          ],
          total: 1,
        },
      }),
    });
  });

  await page.route('**/api/v1/admin/users', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          users: [
            {
              id: adminUser.id,
              email: adminUser.email,
              first_name: adminUser.first_name,
              last_name: adminUser.last_name,
              role: adminUser.role,
              is_active: true,
              created_at: adminUser.created_at,
              last_login_at: '2026-06-18T12:00:00.000Z',
              provider_first_name: null,
              provider_last_name: null,
              pending_invite: null,
            },
            {
              id: '00000000-0000-4000-8000-000000000011',
              email: 'pending.clinician@example.test',
              first_name: 'Pending',
              last_name: 'Clinician',
              role: 'provider',
              is_active: false,
              created_at: '2026-06-18T12:10:00.000Z',
              last_login_at: null,
              provider_first_name: null,
              provider_last_name: null,
              pending_invite: {
                id: '00000000-0000-4000-8000-000000000012',
                expires_at: '2026-06-25T12:00:00.000Z',
                created_at: '2026-06-18T12:10:00.000Z',
                status: 'pending',
              },
            },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/admin/users/*/revoke-invite', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: {
            id: '00000000-0000-4000-8000-000000000011',
            email: 'pending.clinician@example.test',
            first_name: 'Pending',
            last_name: 'Clinician',
            role: 'provider',
            is_active: false,
          },
          invite: {
            id: '00000000-0000-4000-8000-000000000012',
            user_id: '00000000-0000-4000-8000-000000000011',
            expires_at: '2026-06-25T12:00:00.000Z',
            revoked_at: '2026-06-18T12:30:00.000Z',
          },
        },
      }),
    });
  });
}

export async function mockSettingsApis(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/me/preferences', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {},
      }),
    });
  });

  await page.route('**/api/v1/auth/sessions', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          sessions: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              created_at: '2026-06-18T12:00:00.000Z',
              expires_at: '2026-06-25T12:00:00.000Z',
              revoked: false,
              revoked_at: null,
              last_used_at: '2026-06-18T12:30:00.000Z',
              ip_address: '127.0.0.1',
              user_agent: 'Mozilla/5.0 Chrome/125.0',
              active: true,
              current: true,
            },
            {
              id: '22222222-2222-4222-8222-222222222222',
              created_at: '2026-06-18T10:00:00.000Z',
              expires_at: '2026-06-25T10:00:00.000Z',
              revoked: false,
              revoked_at: null,
              last_used_at: '2026-06-18T11:15:00.000Z',
              ip_address: '203.0.113.10',
              user_agent: 'Mozilla/5.0 Safari/605.1.15',
              active: true,
              current: false,
            },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/auth/sessions/*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          session: {
            id: '22222222-2222-4222-8222-222222222222',
            revoked_at: '2026-06-18T12:45:00.000Z',
          },
        },
      }),
    });
  });

  await page.route('**/api/v1/auth/mfa/setup', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          manual_secret: 'JBSWY3DPEHPK3PXP',
          otpauth_url: 'otpauth://totp/Medgnosis:admin@example.test?secret=JBSWY3DPEHPK3PXP&issuer=Medgnosis',
          qr_code_data_url: 'data:image/png;base64,iVBORw0KGgo=',
          expires_in: 600,
        },
      }),
    });
  });

  await page.route('**/api/v1/auth/mfa/confirm', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: mfaEnabledAdminUser,
          recovery_codes: [
            'MG-ABCDEFGH-234567AB',
            'MG-BCDEFGHI-34567ABC',
            'MG-CDEFGHIJ-4567ABCD',
            'MG-DEFGHIJK-567ABCDE',
            'MG-EFGHIJKL-67ABCDEF',
            'MG-FGHIJKLM-7ABCDEFG',
            'MG-GHIJKLMN-ABCDEFGH',
            'MG-HIJKLMNO-BCDEFGHI',
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/auth/mfa/disable', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: {
            ...adminUser,
            mfa_enabled: false,
          },
        },
      }),
    });
  });
}

const releaseSmokeNow = '2026-06-26T20:00:00.000Z';

const releaseSmokeTenant = {
  id: 42,
  orgId: 7,
  vendor: 'epic',
  name: 'Epic Sandbox Smoke',
  environment: 'sandbox',
  fhirBaseUrl: 'https://fhir.epic.example.test/interconnect-fhir-oauth/api/FHIR/R4',
  smartConfigUrl: 'https://fhir.epic.example.test/.well-known/smart-configuration',
  issuer: 'https://fhir.epic.example.test/interconnect-fhir-oauth/api/FHIR/R4',
  audience: 'https://fhir.epic.example.test/interconnect-fhir-oauth/api/FHIR/R4',
  status: 'testing',
  createdAt: releaseSmokeNow,
  updatedAt: releaseSmokeNow,
};

function releaseSmokeSystemAlerting(): SystemAlertingStatus {
  return {
    status: 'disabled',
    enabled: false,
    configured: false,
    nightly_enabled: false,
    endpoint_host: null,
    last_dispatch_at: null,
    last_dispatch_status: null,
    last_dispatch_reason: null,
    last_severity: null,
    last_issue_count: null,
    last_critical_issue_count: null,
    last_warning_issue_count: null,
  };
}

function releaseSmokeHealth(): SystemHealth {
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
      status: 'ok',
      enabled: true,
      url: 'http://localhost:8984/solr',
      cores: [
        { role: 'search', name: 'search', healthy: true, status: { name: 'search' } },
        { role: 'clinical', name: 'clinical', healthy: true, status: { name: 'clinical' } },
      ],
    },
    auth: {
      status: 'ok',
      local_enabled: true,
      oidc_enabled: true,
      providers: [
        {
          provider_type: 'local',
          display_name: 'Email and password',
          enabled: true,
          status: 'ok',
          updated_at: releaseSmokeNow,
          last_test: null,
          issues: [],
        },
      ],
    },
    workers: {
      status: 'ok',
      total_workers: 4,
      counts: { waiting: 0, active: 0, delayed: 1, failed: 0 },
      completed_recent: 3,
      failure_rate: 0,
      stalled_queues: 0,
      queues: [
        {
          name: 'medgnosis-ehr-bulk-import',
          label: 'EHR Bulk import',
          role: 'ehr_bulk',
          status: 'ok',
          workers: 1,
          paused: false,
          counts: { waiting: 0, active: 0, delayed: 0, failed: 0 },
        },
        {
          name: 'medgnosis-nightly',
          label: 'Nightly scheduler',
          role: 'scheduler',
          status: 'ok',
          workers: 1,
          paused: false,
          counts: { waiting: 0, active: 0, delayed: 1, failed: 0 },
          repeatable_jobs: 1,
          next_run_at: '2026-06-27T02:00:00.000Z',
          latest_completed_at: releaseSmokeNow,
        },
      ],
    },
    scheduler: {
      status: 'ok',
      queue: 'medgnosis-nightly',
      workers: 1,
      paused: false,
      repeatable_scheduled: true,
      next_run_at: '2026-06-27T02:00:00.000Z',
      last_run_at: releaseSmokeNow,
      last_success_at: releaseSmokeNow,
      last_failure_at: null,
      completed_recent: 3,
      failed_recent: 0,
      hours_since_last_run: 2,
      missed: false,
      stale_after_hours: 36,
      issues: [],
    },
    migrations: {
      status: 'ok',
      migrations: {
        applied: 93,
        latest_name: '093_measure_drift_review.sql',
        latest_applied_at: releaseSmokeNow,
        pending: 0,
      },
      materialized_views: {
        total: 4,
        populated: 4,
        unpopulated: 0,
        names_unpopulated: [],
      },
      issues: [],
    },
    observability: {
      status: 'ok',
      worker_queue: {
        depth: 1,
        failed: 0,
        failure_rate: 0,
        completed_recent: 3,
        stalled_queues: 0,
      },
      scheduler: {
        last_run_at: releaseSmokeNow,
        last_success_at: releaseSmokeNow,
        missed: false,
        hours_since_last_run: 2,
      },
      ehr_launch: {
        started_24h: 2,
        succeeded_24h: 2,
        failed_24h: 0,
        denied_24h: 0,
        success_rate_24h: 1,
      },
      bulk_import: {
        completed_24h: 1,
        failed_24h: 0,
        active: 0,
        failure_rate_24h: 0,
      },
    },
    ehr_tenants: {
      status: 'ok',
      tenants: {
        total: 1,
        active: 1,
        disabled: 0,
        healthy: 1,
        degraded: 0,
        blocked: 0,
        production: 0,
        sandbox: 1,
        staging: 0,
      },
      discovery: {
        with_snapshots: 1,
        smart_ok: 1,
        capability_ok: 1,
        with_resource_support: 1,
        issuer_mismatches: 0,
        missing_authorization_endpoint: 0,
        missing_token_endpoint: 0,
        latest_snapshot_at: releaseSmokeNow,
      },
      backend_services: {
        tenants_with_enabled_clients: 1,
        enabled_clients: 1,
        ready_for_token_exchange: 1,
        credentials_incomplete: 0,
        scopes_missing: 0,
        token_requests_24h: 1,
        latest_token_issued_at: releaseSmokeNow,
        latest_token_expired: 0,
      },
      smart_launch: {
        launches_started_24h: 2,
        launches_denied_24h: 0,
        callbacks_succeeded_24h: 2,
        callbacks_failed_24h: 0,
        handoffs_completed_24h: 2,
        expired_pending_launches: 0,
        latest_success_at: releaseSmokeNow,
      },
      fhir_api: {
        failed_requests_24h: 0,
        auth_failures_24h: 0,
        rate_limit_failures_24h: 0,
        network_failures_24h: 0,
        backend_token_failures_24h: 0,
        backend_token_auth_failures_24h: 0,
        latest_failure_at: null,
        affected_resource_types: [],
      },
      resource_coverage: {
        required_resource_types: ['Patient', 'Observation', 'Condition', 'Encounter'],
        tenants_with_required_bulk_coverage: 1,
        tenants_missing_required_bulk_coverage: 0,
        average_required_bulk_coverage: 1,
      },
      issues: [],
    },
    ehr_bulk: {
      status: 'ok',
      queue_enabled: true,
      tenants: {
        total: 1,
        active: 1,
        with_backend_services: 1,
        with_capability_snapshots: 1,
        ready_for_bulk: 1,
      },
      schedules: {
        enabled: 1,
        due: 0,
        failed_24h: 0,
        next_run_at: '2026-06-27T02:00:00.000Z',
      },
      bulk_jobs: {
        active: 0,
        failed_24h: 0,
        completed_24h: 1,
        latest_completed_at: releaseSmokeNow,
      },
      issues: [],
    },
    ehr_sync_alerts: {
      status: 'ok',
      enabled: true,
      configured: true,
      nightly_enabled: true,
      endpoint_host: 'ops.example.test',
      last_dispatch_at: releaseSmokeNow,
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
          key: 'fhir',
          label: 'FHIR US Core / QI-Core',
          status: 'ok',
          runtime_configured: true,
          detail: 'FHIR validator and golden fixtures are available',
          commands: ['./scripts/fhir-validate.sh'],
          artifacts: { present: 5, total: 5, missing: [] },
        },
        {
          key: 'deqm',
          label: 'Da Vinci DEQM',
          status: 'ok',
          runtime_configured: true,
          detail: 'DEQM validator and fixture are available',
          commands: ['./scripts/deqm-validate.sh'],
          artifacts: { present: 3, total: 3, missing: [] },
        },
      ],
      issues: [],
    },
    duration_ms: 9,
  };
}

function releaseSmokeTenantDetail() {
  return {
    tenant: releaseSmokeTenant,
    clientRegistrations: [
      {
        id: 101,
        ehrTenantId: releaseSmokeTenant.id,
        clientType: 'smart_launch',
        clientSlot: 'default',
        clientId: 'smart-launch-client',
        jwksUrl: null,
        redirectUris: ['http://127.0.0.1:5176/ehr/launch/complete'],
        launchUrl: 'https://medgnosis.example.test/ehr/launch',
        scopesRequested: 'openid fhirUser launch patient/Patient.r',
        scopesGranted: 'openid fhirUser launch patient/Patient.r',
        authMethod: 'public_pkce',
        profileId: null,
        profileVersion: null,
        portalAppId: null,
        approvalStatus: 'approved',
        approvalEvidence: {},
        enabled: true,
        hasClientSecretRef: false,
        hasPrivateKeyRef: false,
        createdAt: releaseSmokeNow,
        updatedAt: releaseSmokeNow,
      },
      {
        id: 102,
        ehrTenantId: releaseSmokeTenant.id,
        clientType: 'backend_services',
        clientSlot: 'default',
        clientId: 'backend-services-client',
        jwksUrl: 'https://medgnosis.example.test/.well-known/jwks.json',
        redirectUris: [],
        launchUrl: null,
        scopesRequested: 'system/Patient.rs system/Observation.rs',
        scopesGranted: 'system/Patient.rs system/Observation.rs',
        authMethod: 'private_key_jwt',
        profileId: null,
        profileVersion: null,
        portalAppId: null,
        approvalStatus: 'approved',
        approvalEvidence: {},
        enabled: true,
        hasClientSecretRef: false,
        hasPrivateKeyRef: true,
        createdAt: releaseSmokeNow,
        updatedAt: releaseSmokeNow,
      },
    ],
    latestCapabilitySnapshot: null,
    readiness: {
      clients: [
        {
          clientSlot: 'default',
          clientType: 'smart_launch',
          clientId: 'smart-launch-client',
          authMethod: 'public_pkce',
          status: 'ready',
          missing: [],
        },
        {
          clientSlot: 'default',
          clientType: 'backend_services',
          clientId: 'backend-services-client',
          authMethod: 'private_key_jwt',
          status: 'ready',
          missing: [],
        },
      ],
    },
  };
}

function releaseSmokeSyncStatus() {
  return {
    ehrTenantId: releaseSmokeTenant.id,
    generatedAt: releaseSmokeNow,
    crosswalk: {
      totalResources: 4,
      localTargetResources: 4,
      unmappedLocalResources: 0,
      patientLinkedResources: 4,
      missingPatientResources: 0,
      staleResources: 0,
      collisionResources: 0,
      collisionTargets: 0,
      patientCrosswalks: 1,
      resourceTypes: 4,
      lastSeenAt: releaseSmokeNow,
      staleAfterDays: 7,
    },
    resources: [],
    bulkSchedule: {
      enabledSchedules: 1,
      dueSchedules: 0,
      nextBulkScheduleAt: '2026-06-27T02:00:00.000Z',
      lastBulkScheduleSuccessAt: releaseSmokeNow,
      lastBulkScheduleFailureAt: null,
    },
    bulkWorker: {
      lastEventAt: releaseSmokeNow,
      latestAction: 'ehr_bulk_worker_import',
      lastFailureAt: null,
      failures24h: 0,
      incompleteImports24h: 0,
      activeOverdueJobs: 0,
      oldestOverdueJobAt: null,
    },
    patientSync: {
      totalPatients: 1,
      displayedPatients: 0,
      stalePatients: 0,
      lastPatientSeenAt: releaseSmokeNow,
      staleAfterDays: 7,
    },
    lastSuccessfulIngestAt: releaseSmokeNow,
    lastSuccessfulBulkExportAt: releaseSmokeNow,
    lastSuccessfulBulkImportAt: releaseSmokeNow,
    lastSeenAt: releaseSmokeNow,
    issues: [],
    patientResources: [],
    conflictTargets: [],
    stalePatientResources: [],
  };
}

function releaseSmokeReadinessEvidence() {
  return {
    ehrTenantId: releaseSmokeTenant.id,
    generatedAt: releaseSmokeNow,
    discovery: {
      latestSnapshotId: 12,
      capturedAt: releaseSmokeNow,
      smartConfigurationUrl: 'https://fhir.epic.example.test/.well-known/smart-configuration',
      capabilityStatementUrl: 'https://fhir.epic.example.test/metadata',
      smartOk: true,
      capabilityOk: true,
      registeredIssuer: releaseSmokeTenant.issuer,
      discoveredIssuer: releaseSmokeTenant.issuer,
      issuerMatches: true,
      authorizationEndpointPresent: true,
      tokenEndpointPresent: true,
      fhirVersion: '4.0.1',
      resourceCount: 4,
      drift: [],
    },
    capability: {
      previousSnapshotId: 11,
      previousCapturedAt: '2026-06-25T20:00:00.000Z',
      addedResourceTypes: [],
      removedResourceTypes: [],
      changedResourceTypes: [],
      changedResourceCount: 0,
      requiredBulkResourceTypes: ['Patient', 'Observation', 'Condition', 'Encounter'],
      supportedRequiredBulkResourceTypes: ['Patient', 'Observation', 'Condition', 'Encounter'],
      missingRequiredBulkResourceTypes: [],
      bulkResourceCoverageRatio: 1,
    },
    backendServices: {
      enabledClientCount: 1,
      authMethods: ['private_key_jwt'],
      credentialStatus: 'ready',
      hasClientSecretRef: false,
      hasPrivateKeyRef: true,
      hasJwksUrl: true,
      scopesRequestedCount: 2,
      scopesGrantedCount: 2,
      tokenEndpointPresent: true,
      readyForTokenExchange: true,
      latestTokenIssuedAt: releaseSmokeNow,
      latestTokenExpiresAt: '2026-06-26T21:00:00.000Z',
      latestTokenExpired: false,
      tokenRequests24h: 1,
    },
    launch: {
      latestLaunchStartedAt: releaseSmokeNow,
      latestLaunchDeniedAt: null,
      latestCallbackSucceededAt: releaseSmokeNow,
      latestCallbackFailedAt: null,
      latestHandoffCompletedAt: releaseSmokeNow,
      latestSessionCreatedAt: releaseSmokeNow,
      latestSessionConsumedAt: releaseSmokeNow,
      latestSessionHandoffConsumedAt: releaseSmokeNow,
      activePendingLaunches: 0,
      expiredPendingLaunches: 0,
      launchesStarted24h: 2,
      launchesDenied24h: 0,
      callbacksSucceeded24h: 2,
      callbacksFailed24h: 0,
      handoffsCompleted24h: 2,
    },
    bulkDiagnostics: {
      readyForManualKickoff: true,
      activeJobs: 0,
      failedJobs24h: 0,
      completedJobs24h: 1,
      latestJobRequestedAt: releaseSmokeNow,
      latestCompletedAt: releaseSmokeNow,
      enabledScheduleCount: 1,
      overdueScheduleCount: 0,
      nextScheduledAt: '2026-06-27T02:00:00.000Z',
    },
    issues: [],
  };
}

export async function mockAdminReleaseSmokeApis(page: Page, unhandledRequests: string[] = []): Promise<void> {
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const apiPath = url.pathname.replace(/^\/api\/v1/, '') || '/';
    const method = request.method();

    if (apiPath === '/cockpit/panel/command') {
      return fulfillJson(route, successBody(sampleCockpitPanelData));
    }

    if (apiPath === '/cockpit/archetypes') {
      return fulfillJson(route, successBody([
        { patientId: '123', slug: 'marcus-vance', mrn: 'SYN-AETH-62M-88412', name: 'Launch, Ehr', sex: 'M', dob: '1964-08-14' },
      ]));
    }

    if (apiPath === '/cockpit/panel/delegate' && method === 'POST') {
      return fulfillJson(route, successBody({
        delegated: true,
        auditId: 'audit-del-1',
        protocolCount: 1,
        tasksCreated: 1,
        taskIds: [401],
        impactedPatients: 14,
        huddleBrief: 'Morning huddle brief',
        handoffSummary: 'Saved 1 care-team task covering 14 patients to the Medgnosis worklist (not sent to EHR).',
      }));
    }

    if (apiPath === '/cockpit/panel/tasks' && method === 'GET') {
      return fulfillJson(route, successBody([]));
    }

    if (/^\/cockpit\/panel\/tasks\/\d+$/.test(apiPath) && method === 'PATCH') {
      return fulfillJson(route, successBody({ taskId: 401, taskStatus: 'Completed' }));
    }

    if (/^\/cockpit\/patients\/[^/]+\/dispositions$/.test(apiPath)) {
      if (method === 'POST') {
        return fulfillJson(route, successBody({
          dispositionId: 'disp-1',
          itemRef: 'unl-ckd3a',
          itemKind: 'unlisted_condition',
          action: 'snoozed',
          reason: 'Snoozed 90d',
          expiresAt: '2027-03-22T00:00:00Z',
          createdAt: '2026-12-22T00:00:00Z',
        }));
      }
      return fulfillJson(route, successBody([]));
    }

    if (/^\/cockpit\/patients\/[^/]+\/dispositions\/[^/]+$/.test(apiPath) && method === 'DELETE') {
      return fulfillJson(route, successBody({ cleared: true }));
    }

    if (/^\/cockpit\/patients\/[^/]+$/.test(apiPath) && method === 'GET') {
      const id = apiPath.split('/')[3];
      return fulfillJson(route, successBody(buildSampleCockpitPatientData(id)));
    }

    if (/^\/cockpit\/patients\/[^/]+\/simulate$/.test(apiPath) && method === 'POST') {
      return fulfillJson(route, successBody({
        activeInterventionIds: ['int-stop-nsaid'],
        projectedAnalytes: { egfr: 58.5 },
        projectedVitals: { sbp: 143, dbp: 86, weightKg: 90.4, bmi: 28.5 },
        projectedDerived: buildSampleCockpitPatientData(123).derived,
        projectedKdigo: { g: 'G3a', a: 'A1', code: 'G3aA1', risk: 'Moderate Risk', tone: 'caution' },
        eventsArrPct: 4.8,
        safetyGuardrails: [],
        apSynthesis: 'ASSESSMENT & PLAN — Projected reduction verified.',
        patientAvs: 'Summary for Ehr: protective steps staged.',
      }));
    }

    if (/^\/cockpit\/patients\/[^/]+\/commit-todo$/.test(apiPath) && method === 'POST') {
      return fulfillJson(route, successBody({
        committed: true,
        auditId: 'audit-commit-1',
        conditionsAdded: 1,
        ordersStaged: 2,
        ehrSync: 'not_sent',
        verification: { status: 'passed', vetoReasons: [] },
        apSynthesis: 'ASSESSMENT & PLAN — Committed.',
        patientAvs: 'Summary for Ehr.',
        handoffSummary:
          'Saved 1 problem-list addition to Medgnosis and carried 2 staged actions into the encounter plan (Layer 4 checked 1 therapy). Not sent to the EHR — place orders there.',
      }));
    }

    if (/^\/cockpit\/patients\/[^/]+\/synthesis$/.test(apiPath) && method === 'POST') {
      return fulfillJson(route, successBody({
        status: 'verified_llm',
        model: 'MedAIBase/MedGemma1.5:4b',
        usedLlm: true,
        synthesis: {
          executiveSummary: 'Launch, Ehr (62M, CKM Stage 3) shows active Triple Whammy nephrotoxicity and unlisted CKD G3aA2.',
          tradeoffs: ['Deprescribe OTC Ibuprofen before RAAS titration to restore afferent glomerular perfusion.'],
          apNote: '1. Stop OTC Ibuprofen immediately.\n2. Reconcile CKD Stage 3a (N18.31) and start SGLT2i.',
          patientAvs: 'Stop over-the-counter Ibuprofen to protect your kidneys and start your new kidney-protective medicine.',
        },
        verification: {
          status: 'passed',
          veto_reasons: [],
          numeric_checks_passed: 3,
          provenance_checks_passed: 1,
          safety_checks_passed: 2,
        },
        latencyMs: 642.0,
        fdaPosture: 'Non-Device CDS (§3060 Compliant · Layer 4 Verified)',
      }));
    }

    if (apiPath === '/abby/status' && method === 'GET') {
      return fulfillJson(route, successBody({
        enabled: true,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        proModel: 'gemini-2.5-pro',
        streaming: true,
        localSetupAllowed: true,
        phiMode: 'full',
        localOverrideActive: false,
        isAdmin: true,
        capabilities: {
          liveVoice: true,
          stt: true,
          vision: true,
          searchGrounding: true,
          deepMode: true,
          functionCalling: true,
        },
        tts: {
          enabled: true,
          provider: 'gemini',
          voice: 'Kore',
          voices: [{ id: 'Kore', label: 'Kore · Firm & clear', style: 'crisp' }],
        },
      }));
    }

    if (apiPath === '/abby/chat/stream' && method === 'POST') {
      const payload = {
        reply: '### Context-Aware Abby Synthesis\n- **Active Context:** Live Medgnosis chart & operations state verified.\n- Ready to stage clinical actions or open Admin tools.',
        spoken: 'Live Medgnosis context verified.',
        actions: [],
        citations: [],
        drafts: [],
        followUps: ['Open Organ Labs', 'Stage optimal bundle'],
        grounded: false,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        contextLabel: 'Patient · Launch, Ehr',
      };
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        body: `event: delta\ndata: ${JSON.stringify({ text: payload.reply })}\n\nevent: done\ndata: ${JSON.stringify(payload)}\n\n`,
      });
    }

    if (apiPath === '/abby/chat' && method === 'POST') {
      return fulfillJson(route, successBody({
        reply: 'Context-aware Abby response ready.',
        spoken: 'Context-aware Abby response ready.',
        actions: [],
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        followUps: ['Open Organ Labs'],
      }));
    }

    if (apiPath === '/insights/chat' && method === 'POST') {
      return fulfillJson(route, successBody({
        response: 'Hello! I am Abby, reviewing Launch, Ehr with Layer 4 deterministic guardrails.',
        context_summary: 'CKD G3aA2 · 1 active safety hazard · 2 active medications',
      }));
    }

    if (apiPath === '/dashboard') {
      return fulfillJson(route, successBody({
        stats: {
          total_patients: { value: 0, trend: 0 },
          active_patients: 0,
          care_gaps: { value: 0, trend: 0 },
          risk_score: { high_risk_count: 0, high_risk_percentage: 0, trend: 0 },
          encounters: { value: 0, trend: 0 },
        },
        analytics: {
          care_gap_summary: { total: 0, by_priority: { high: 0, medium: 0, low: 0 } },
          risk_stratification: { distribution: [] },
          recent_encounters: [],
        },
        clinician: {
          todays_schedule: [],
          urgent_alerts: [],
          critical_alert_count: 0,
          abby_briefing: { enabled: true, message: 'Ask me about your patients or care gaps.' },
        },
      }));
    }

    if (apiPath === '/alerts') {
      return fulfillJson(route, successBody([], { page: 1, per_page: 50, total: 0, total_pages: 1 }));
    }

    if (method === 'GET' && apiPath === '/admin/command-summary') {
      return fulfillJson(route, successBody(releaseSmokeCommandSummary()));
    }

    if (apiPath === '/admin/audit-log') {
      return fulfillJson(route, successBody({
        logs: [
          {
            audit_id: 'audit-1',
            event_type: 'login',
            target_type: 'app_user',
            target_id: adminUser.id,
            description: 'Admin signed in',
            user_email: adminUser.email,
            user_first_name: adminUser.first_name,
            user_last_name: adminUser.last_name,
            created_at: releaseSmokeNow,
          },
        ],
        total: 1,
      }));
    }

    if (method === 'GET' && apiPath === '/admin/system-health') {
      return fulfillJson(route, successBody(releaseSmokeHealth()));
    }

    if (method === 'GET' && apiPath === '/admin/system-health/deps') {
      return fulfillJson(route, successBody({
        status: 'healthy',
        timestamp: releaseSmokeNow,
        duration_ms: 14,
        dependencies: {
          database: { status: 'ok', latency_ms: 2 },
          redis: { status: 'ok', latency_ms: 1 },
          workers: { status: 'ok', latency_ms: 3, total_workers: 1, failed_jobs: 0 },
          solr: { status: 'disabled', latency_ms: 0 },
          aetheris_engine: { status: 'ok', latency_ms: 4 },
          santempi: { status: 'disabled', latency_ms: 0 },
          audit_outbox: { status: 'ok', latency_ms: 0, queued: 0 },
        },
      }));
    }

    if (method === 'GET' && apiPath === '/admin/telemetry/routes') {
      return fulfillJson(route, successBody({
        window: '24h_rolling',
        total_requests: 120,
        total_4xx: 2,
        total_5xx: 0,
        audit_outbox_depth: 0,
        routes: [
          { route: 'GET /api/v1/cockpit/panel/command', count: 42, p50_ms: 34, p95_ms: 88, err_4xx: 0, err_5xx: 0, error_rate_pct: 0 },
        ],
      }));
    }

    if (method === 'GET' && apiPath === '/admin/system-health/system-alerts/status') {
      return fulfillJson(route, successBody({ systemAlertingStatus: releaseSmokeSystemAlerting() }));
    }

    if (method === 'POST' && apiPath === '/admin/system-health/ehr-sync-alerts/dispatch') {
      return fulfillJson(route, successBody({
        ehrSyncAlertDispatch: {
          status: 'sent',
          reason: 'sent',
          enabled: true,
          configured: true,
          endpointHost: 'ops.example.test',
          generatedAt: releaseSmokeNow,
          tenantCount: 1,
          issueCount: 3,
          criticalIssueCount: 1,
          warningIssueCount: 2,
          statusCode: 202,
        },
      }));
    }

    if (method === 'GET' && apiPath === '/ehr/admin/tenants') {
      return fulfillJson(route, successBody({ tenants: [releaseSmokeTenant], count: 1 }));
    }

    if (method === 'GET' && apiPath === `/ehr/admin/tenants/${releaseSmokeTenant.id}`) {
      return fulfillJson(route, successBody(releaseSmokeTenantDetail()));
    }

    if (method === 'GET' && apiPath === `/ehr/admin/tenants/${releaseSmokeTenant.id}/ingest-runs`) {
      return fulfillJson(route, successBody({
        tenant: releaseSmokeTenant,
        ingestRuns: [],
        latest: null,
        count: 0,
      }));
    }

    if (method === 'GET' && apiPath === `/ehr/admin/tenants/${releaseSmokeTenant.id}/bulk-jobs`) {
      return fulfillJson(route, successBody({
        tenant: releaseSmokeTenant,
        bulkJobs: [],
        latest: null,
        count: 0,
      }));
    }

    if (method === 'GET' && apiPath === `/ehr/admin/tenants/${releaseSmokeTenant.id}/bulk-schedules`) {
      return fulfillJson(route, successBody({
        tenant: releaseSmokeTenant,
        bulkSchedules: [],
        latest: null,
        count: 0,
      }));
    }

    if (method === 'GET' && apiPath === `/ehr/admin/tenants/${releaseSmokeTenant.id}/sync-status`) {
      return fulfillJson(route, successBody({
        tenant: releaseSmokeTenant,
        syncStatus: releaseSmokeSyncStatus(),
      }));
    }

    if (method === 'GET' && apiPath === `/ehr/admin/tenants/${releaseSmokeTenant.id}/readiness-evidence`) {
      return fulfillJson(route, successBody({
        tenant: releaseSmokeTenant,
        readinessEvidence: releaseSmokeReadinessEvidence(),
      }));
    }

    if (method === 'GET' && apiPath === '/admin/measures/library') {
      return fulfillJson(route, successBody({
        totals: {
          totalActive: 399,
          totalInactive: 354,
          cmsCount: 45,
          chronicCount: 354,
          evaluatedCount: 203,
          avgCompliancePct: 26.4,
          totalValueSetLinks: 280,
        },
        measures: [
          {
            measureId: 1,
            measureCode: 'CMS122v12',
            measureName: 'Diabetes: Hemoglobin A1c Poor Control (>9%)',
            measureType: 'Outcome',
            category: 'cms',
            description: 'Percentage of patients 18-75 years of age with diabetes who had hemoglobin A1c > 9.0%.',
            denominatorCriteria: 'Patients 18-75 with diagnosis of diabetes',
            numeratorCriteria: 'Most recent HbA1c > 9.0% or missing',
            exclusionCriteria: 'Hospice or palliative care',
            denominatorException: null,
            isActive: true,
            effectiveStartDate: '2024-01-01',
            effectiveEndDate: null,
            bundleCode: null,
            bundleName: null,
            frequency: 'Annual',
            guidelineSource: 'CMS eCQM 2024',
            loincCode: '4548-4',
            targetText: '< 9.0%',
            valueSetCount: 14,
            vsacCmsId: 'CMS122v13',
            denominator: 273,
            numerator: 58,
            exclusion: 0,
            compliancePct: 21.2,
          },
          {
            measureId: 2,
            measureCode: 'CMS125v12',
            measureName: 'Breast Cancer Screening',
            measureType: 'Process',
            category: 'cms',
            description: 'Percentage of women 50-74 years of age who had a mammogram to screen for breast cancer.',
            denominatorCriteria: 'Women 50-74 years of age',
            numeratorCriteria: 'One or more mammograms in 27 months',
            exclusionCriteria: 'Bilateral mastectomy',
            denominatorException: null,
            isActive: true,
            effectiveStartDate: '2024-01-01',
            effectiveEndDate: null,
            bundleCode: null,
            bundleName: null,
            frequency: 'Biennial',
            guidelineSource: 'CMS eCQM 2024',
            loincCode: null,
            targetText: null,
            valueSetCount: 9,
            vsacCmsId: 'CMS125v12',
            denominator: 410,
            numerator: 312,
            exclusion: 4,
            compliancePct: 76.1,
          },
          {
            measureId: 3,
            measureCode: 'HTN-01',
            measureName: 'Blood Pressure Measurement',
            measureType: 'chronic',
            category: 'chronic',
            description: 'Routine blood pressure documentation for hypertension bundle.',
            denominatorCriteria: 'Patients with active Hypertension',
            numeratorCriteria: 'Recorded BP within 12 months',
            exclusionCriteria: null,
            denominatorException: null,
            isActive: true,
            effectiveStartDate: '2024-01-01',
            effectiveEndDate: null,
            bundleCode: 'HTN',
            bundleName: 'Hypertension',
            frequency: 'Every visit',
            guidelineSource: 'ACC/AHA',
            loincCode: '8480-6',
            targetText: '< 130/80 mmHg',
            valueSetCount: 0,
            vsacCmsId: null,
            denominator: 512,
            numerator: 120,
            exclusion: 0,
            compliancePct: 23.4,
          },
        ],
      }));
    }

    const measureStatusMatch = apiPath.match(/^\/admin\/measures\/(\d+)\/status$/);
    if (method === 'PATCH' && measureStatusMatch) {
      const body = request.postDataJSON() as { active?: boolean } | null;
      return fulfillJson(route, successBody({
        measureId: Number(measureStatusMatch[1]),
        measureCode: 'CMS122v12',
        isActive: body?.active ?? true,
      }));
    }

    if (method === 'GET' && apiPath === '/admin/terminologies/summary') {
      return fulfillJson(route, successBody({
        totals: {
          valueSets: 142,
          codes: 18420,
          bridgedMeasures: 5,
          unbridgedCmsMeasures: 0,
          expansionCacheEntries: 12,
          crosswalkEntries: 44,
          unmappedCrosswalks: 0,
          dxOntologyEntries: 86,
          measuresWithDrift: 1,
          totalUnclassifiedValueSets: 0,
        },
        codeSystems: [
          { codeSystem: 'SNOMEDCT', codeCount: 9210, valueSetCount: 68, latestVersion: '2025-03' },
          { codeSystem: 'LOINC', codeCount: 4100, valueSetCount: 34, latestVersion: '2.77' },
        ],
        measureBridges: [
          {
            measureCode: 'CMS122v12',
            measureName: 'Diabetes: Hemoglobin A1c Poor Control',
            vsacCmsId: 'CMS122v14',
            totalValueSets: 12,
            unclassifiedCount: 0,
            versionDrift: true,
            measureVersion: 'CMS122v12',
            vsacExpansionVersion: '2025-05',
          },
        ],
        unbridgedCmsMeasures: [],
        latestIngestedAt: releaseSmokeNow,
      }));
    }

    if (method === 'GET' && apiPath === '/value-sets') {
      return fulfillJson(route, successBody([
        {
          value_set_oid: '2.16.840.1.113883.3.464.1003.103.12.1001',
          name: 'Diabetes',
          qdm_category: 'Condition',
          expansion_version: '2025-05',
          code_count: 148,
        },
      ]));
    }

    if (method === 'GET' && apiPath === '/admin/warehouse/schema-health') {
      return fulfillJson(route, successBody({
        schemas: [
          { schema: 'phm_edw', label: 'Enterprise Data Warehouse (3NF)', tableCount: 173, approxTotalRows: 1005791, totalSizeBytes: 8589934592 },
          { schema: 'phm_star', label: 'Analytics Star Schema (Kimball)', tableCount: 32, approxTotalRows: 245000, totalSizeBytes: 1073741824 },
          { schema: 'phm_rt', label: 'Real-Time Acute Surveillance', tableCount: 5, approxTotalRows: 4200, totalSizeBytes: 16777216 },
          { schema: 'public', label: 'Auth, Security & Audit Platform', tableCount: 14, approxTotalRows: 9800, totalSizeBytes: 8388608 },
        ],
        edwTopTables: [{ schema_name: 'phm_edw', table_name: 'patient', approx_rows: 1005791, size_bytes: 536870912 }],
        starMatViews: [{ view_name: 'mv_dashboard_stats', is_populated: true, approx_rows: 1, size_bytes: 16384 }],
        realtimeLane: { sourceMode: 'simulated', admissions: 24, vitalStreams: 1200, ewsScores: 450, glucoseStreams: 180, latestVitalAt: releaseSmokeNow },
        tombstones: { softDeletedCrosswalkRows: 0, activeCrosswalkRows: 2880 },
        migrations: { applied: 94, latestName: '094_ai_provider_settings.sql', latestAppliedAt: releaseSmokeNow },
      }));
    }

    if (method === 'GET' && apiPath === '/admin/etl-status') {
      return fulfillJson(route, successBody({ etl_logs: [], migrations: [{ migration_name: '094_ai_provider_settings.sql', applied_at: releaseSmokeNow }] }));
    }

    if (method === 'POST' && apiPath === '/admin/etl/dry-run') {
      return fulfillJson(route, successBody({
        job: 'full_pipeline',
        estimatedSeconds: 95,
        targetViews: ['phm_star.mv_dashboard_stats'],
        targetFacts: ['phm_star.fact_measure_result'],
        activePatients: 1005791,
        activeLocks: 0,
        warnings: ['Full pipeline executes across ~1,005,791 patients'],
      }));
    }

    if (method === 'GET' && apiPath === '/admin/audit-log/facets') {
      return fulfillJson(route, successBody({
        actions: [{ action: 'login', count: 12 }, { action: 'quality_measure_status_update', count: 3 }],
        resourceTypes: [{ resourceType: 'app_user', count: 12 }, { resourceType: 'measure_definition', count: 3 }],
        isGlobalScope: true,
        orgId: null,
      }));
    }

    if (method === 'GET' && apiPath === '/admin/knowledge/summary') {
      return fulfillJson(route, successBody({
        totals: { activeRules: 42, totalRules: 48, activeBundles: 45, totalBundles: 45, overlapRules: 14, orderProtocols: 8, cohorts: 25, riskModels: 6, cmsBenchmarks: 18 },
        rules: Array.from({ length: 12 }, (_, idx) => ({
          rule_id: idx + 1,
          entity: idx % 2 === 0 ? 'diabetes' : 'hypertension',
          attribute: `threshold_${idx + 1}`,
          rule_name: `Clinical Threshold ${idx + 1}`,
          operator: '(mg/dL)',
          threshold_value: idx % 2 === 0 ? '9.0' : '140/90',
          effective_from: '2024-01-01',
          effective_to: null,
          is_active: true,
          source_citation: 'ADA Standards of Care / ACC-AHA 2024',
        })),
        bundles: Array.from({ length: 12 }, (_, idx) => ({
          bundle_code: ['DM', 'HTN', 'CKD', 'HF', 'CAD', 'COPD', 'ASTH', 'AFIB', 'OB', 'DEP', 'OST', 'LIP'][idx],
          bundle_name: ['Diabetes Mellitus', 'Hypertension', 'Chronic Kidney Disease', 'Heart Failure', 'Coronary Artery Disease', 'COPD', 'Asthma', 'Atrial Fibrillation', 'Obesity Management', 'Depression', 'Osteoporosis', 'Hyperlipidemia'][idx],
          category: 'Chronic',
          icd10_pattern: 'E11%, I10%, N18%',
          measure_count: 8,
          overlap_rule_count: 2,
          is_active: true,
        })),
        riskModels: [
          { model_code: 'CHA2DS2VASC', model_name: 'CHA2DS2-VASc Stroke Risk', model_version: 'v2.1', model_type: 'Deterministic', description: 'AFib stroke risk', is_active: true, scored_patients: 1295, open_care_gaps: 42, last_computed: releaseSmokeNow },
          { model_code: 'ASCVD', model_name: 'Pooled Cohort ASCVD 10-Yr', model_version: 'v1.4', model_type: 'Deterministic', description: '10-yr CV risk', is_active: true, scored_patients: 1295, open_care_gaps: 118, last_computed: releaseSmokeNow },
        ],
        cohorts: [
          { cohort_id: 1, cohort_code: 'COH-1', cohort_name: 'Uncontrolled Diabetes (A1c > 9%)', category: 'Standard', is_standard: true, member_count: 58 },
          { cohort_id: 2, cohort_code: 'COH-2', cohort_name: 'CKD Stage 3a-4 Without SGLT2i', category: 'Standard', is_standard: true, member_count: 94 },
        ],
        orderProtocols: [
          { protocol_id: 1, protocol_code: 'PROT-DM-A1C', protocol_name: 'Quarterly HbA1c Standing Order', item_count: 3, enrolled_patients: 142, is_active: true },
        ],
      }));
    }

    if (method === 'GET' && apiPath === '/admin/identity/reviews') {
      return fulfillJson(route, successBody({ reviews: [] }));
    }

    if (method === 'GET' && apiPath === '/admin/identity/metrics') {
      return fulfillJson(route, successBody({
        metrics: {
          persons: { active: 1005791, total: 1005810, provisional: 19 },
          patientLinks: 1005810,
          mpiCoverage: { personsWithMaster: 998420 },
          reviewQueue: { open: 0, byReason: {} },
          potentialDuplicates: 0,
          merges: { merged: 12, unmerged: 1 },
        },
      }));
    }

    if (method === 'GET' && apiPath === '/admin/identity/merges') {
      return fulfillJson(route, successBody({
        merges: [
          { id: 101, sourcePersonId: 9001, targetPersonId: 4002, performedBy: 'admin@example.test', createdAt: releaseSmokeNow, reason: 'Confirmed MRN + DOB match', reverted: false },
        ],
      }));
    }

    if (method === 'GET' && apiPath === '/admin/ai/governance') {
      return fulfillJson(route, successBody({
        providerConfig: {
          activeProvider: 'ollama',
          aiInsightsEnabled: true,
          anthropicBaaSigned: false,
          cloudPhiAllowed: false,
          ollamaBaseUrl: 'http://127.0.0.1:11434',
          ollamaModel: 'medgemma2',
          abbyProvider: 'ollama',
          abbyFastModel: 'medgemma2',
          abbyDeepModel: 'medgemma2',
          abbyTtsEnabled: false,
          aetherisEngineUrl: 'http://127.0.0.1:8100',
          persistedUpdatedAt: releaseSmokeNow,
          persistedUpdatedBy: 'admin@example.test',
        },
        aetherisSidecar: { status: 'ok', configured: true, reachable: true, engine: 'aegis', llmMode: 'local_gpu', synthModel: 'MedGemma 2', fdaMode: 'Non-Device CDS §3060' },
        layer4Vetoes30d: { total: 4, byReason: [{ reason: 'renal_dosing_threshold', count: 3 }, { reason: 'allergy_cross_reactivity', count: 1 }], latestAt: releaseSmokeNow },
        consentCoverage: { activeUsers: 18, consentedUsers: 15, adoptionPct: 83.3 },
        dsiRegistry: [
          { id: 'medgemma-l4', name: 'Aetheris MedGemma 2 Clinical Synthesis', category: 'generative_synthesis', version: '2.0', fdaClassification: 'FDA §3060 Non-Device CDS', intendedUse: 'Summarizes chart facts with provenance.', cautionedOutOfScope: 'Not for autonomous diagnosis.', trainingAndValidationBasis: 'Local cohort validation', fairnessAndBiasNotes: 'Audited across age/sex strata', maintenanceCadence: 'Quarterly', active: true, layer4Guarded: true },
          { id: 'v28-hcc', name: 'CMS-HCC V28 Suspected Coding Detector', category: 'deterministic_clinical', version: '2026.1', fdaClassification: 'Deterministic Rules', intendedUse: 'Identifies lab-evident undocumented HCCs.', cautionedOutOfScope: 'Requires clinician MEAT attestation.', trainingAndValidationBasis: 'CMS V28 mapping spec', fairnessAndBiasNotes: 'Deterministic code logic', maintenanceCadence: 'Annual CMS release', active: true, layer4Guarded: true },
        ],
      }));
    }

    if (method === 'GET' && apiPath === '/cds/burden') {
      return fulfillJson(route, successBody([
        { service_id: 'triple-whammy-nephro', total_feedback: 64, accepted: 52, overridden: 12, override_rate: 0.188, reasons: [] },
        { service_id: 'a1c-gap-nudge', total_feedback: 112, accepted: 78, overridden: 34, override_rate: 0.304, reasons: [] },
      ]));
    }

    if (method === 'GET' && apiPath === '/admin/solr-status') {
      return fulfillJson(route, successBody({
        available: true,
        enabled: true,
        searchCore: { healthy: true, status: {} },
        clinicalCore: { healthy: true, status: {} },
      }));
    }

    if (method === 'GET' && apiPath === '/admin/omop/coverage') {
      return fulfillJson(route, successBody({
        cdmVersion: 'OMOP CDM v5.4',
        vocabularyMode: 'Curated SNOMED/LOINC Static Map',
        domains: [
          { domain: 'person', sourceTable: 'phm_edw.patient', totalSourceRows: 1005791, mappedConceptRows: 985000, unmappedRows: 20791, coveragePct: 97.9, mappedCodeCount: 7 },
          { domain: 'condition_occurrence', sourceTable: 'phm_edw.condition_diagnosis', totalSourceRows: 420000, mappedConceptRows: 298000, unmappedRows: 122000, coveragePct: 71.0, mappedCodeCount: 16 },
          { domain: 'measurement', sourceTable: 'phm_edw.observation', totalSourceRows: 1850000, mappedConceptRows: 640000, unmappedRows: 1210000, coveragePct: 34.6, mappedCodeCount: 16 },
        ],
        topUnmappedCodes: [
          { domain: 'condition_occurrence', codeSystem: 'SNOMED', code: '271737000', label: 'Anemia (disorder)', rowCount: 18420 },
          { domain: 'measurement', codeSystem: 'LOINC', code: '2339-0', label: 'Glucose [Mass/volume] in Blood', rowCount: 41200 },
        ],
      }));
    }

    if (method === 'GET' && apiPath === '/admin/providers') {
      return fulfillJson(route, successBody({
        providers: [
          {
            provider_id: 101,
            first_name: 'Elena',
            last_name: 'Rostova',
            display_name: 'Dr. Elena Rostova',
            npi_number: '1234567890',
            specialty: 'Internal Medicine',
            email: 'clinician@acumenus.net',
            org_id: 1,
          },
          {
            provider_id: 202,
            first_name: 'Maya',
            last_name: 'Lin',
            display_name: 'Dr. Maya Lin',
            npi_number: '9876543210',
            specialty: 'Family Medicine',
            email: 'new.doc@medgnosis.test',
            org_id: 1,
          },
        ],
      }));
    }

    if (method === 'GET' && apiPath === '/admin/users') {
      return fulfillJson(route, successBody({
        users: [
          {
            id: adminUser.id,
            email: adminUser.email,
            first_name: adminUser.first_name,
            last_name: adminUser.last_name,
            role: 'super_admin',
            is_active: true,
            mfa_enabled: true,
            active_session_count: 2,
            created_at: releaseSmokeNow,
            last_login_at: releaseSmokeNow,
            provider_first_name: null,
            provider_last_name: null,
            pending_invite: null,
          },
          {
            id: '00000000-0000-4000-8000-000000000011',
            email: 'clinician@acumenus.net',
            first_name: 'Elena',
            last_name: 'Rostova',
            role: 'provider',
            is_active: true,
            mfa_enabled: true,
            active_session_count: 1,
            created_at: releaseSmokeNow,
            last_login_at: releaseSmokeNow,
            provider_first_name: 'Elena',
            provider_last_name: 'Rostova',
            pending_invite: null,
          },
        ],
      }));
    }

    if (method === 'GET' && apiPath === '/admin/auth-providers') {
      return fulfillJson(route, successBody({ providers: [] }));
    }

    if (method === 'GET' && apiPath === '/admin/integrations/registry') {
      return fulfillJson(route, successBody({
        integrations: [
          // Mirrors IntegrationDescriptor from apps/api/src/services/integrations/index.ts.
          { key: 'epic-fhir', title: 'Epic (EHR) via FHIR R4 / SMART / UDAP', status: 'enabled', standards: ['FHIR R4', 'SMART on FHIR'], note: 'Release smoke fixture.' },
          { key: 'ris-pacs', title: 'RIS / PACS (medical imaging)', status: 'planned', standards: ['DICOMweb (QIDO/WADO/STOW)'], note: 'Release smoke fixture.' },
        ],
        surveillanceSource: 'simulated',
      }));
    }

    if (method === 'GET' && apiPath === '/data-quality/feeds') {
      return fulfillJson(route, successBody([
        { feed_name: 'Synthea Clinical EDW', source: 'phm_edw', accurate: true, timely: true, complete: true, understood: true, trusted: true, latency: '12m', last_refreshed: releaseSmokeNow },
        { feed_name: 'HL7v2 Acute Surveillance', source: 'phm_rt', accurate: true, timely: true, complete: true, understood: true, trusted: false, latency: '5m', last_refreshed: releaseSmokeNow },
      ]));
    }

    if (method === 'GET' && apiPath === '/data-quality/findings') {
      return fulfillJson(route, successBody([
        { finding_id: 1, detector: 'null_loinc_units', entity_table: 'phm_edw.observation', field: 'units', observed: '42 rows missing UCUM', severity: 'warning', status: 'open', created_date: releaseSmokeNow },
      ]));
    }

    const label = `${method} ${apiPath}${url.search}`;
    unhandledRequests.push(label);
    return fulfillJson(route, {
      success: false,
      error: {
        code: 'E2E_UNHANDLED_ADMIN_RELEASE_SMOKE_API',
        message: `Unhandled admin release-smoke API request: ${label}`,
      },
    }, 500);
  });
}

export async function mockProtectedRouteSmokeApis(page: Page, unhandledRequests: string[] = []): Promise<void> {
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const apiPath = url.pathname.replace(/^\/api\/v1/, '') || '/';
    const method = request.method();

    if (apiPath === '/cockpit/panel/command') {
      return fulfillJson(route, successBody(sampleCockpitPanelData));
    }

    if (apiPath === '/cockpit/archetypes') {
      return fulfillJson(route, successBody([
        { patientId: '123', slug: 'marcus-vance', mrn: 'SYN-AETH-62M-88412', name: 'Launch, Ehr', sex: 'M', dob: '1964-08-14' },
      ]));
    }

    if (apiPath === '/cockpit/panel/delegate' && method === 'POST') {
      return fulfillJson(route, successBody({
        delegated: true,
        auditId: 'audit-del-1',
        protocolCount: 1,
        tasksCreated: 1,
        taskIds: [401],
        impactedPatients: 14,
        huddleBrief: 'Morning huddle brief',
        handoffSummary: 'Saved 1 care-team task covering 14 patients to the Medgnosis worklist (not sent to EHR).',
      }));
    }

    if (apiPath === '/cockpit/panel/tasks' && method === 'GET') {
      return fulfillJson(route, successBody([]));
    }

    if (/^\/cockpit\/panel\/tasks\/\d+$/.test(apiPath) && method === 'PATCH') {
      return fulfillJson(route, successBody({ taskId: 401, taskStatus: 'Completed' }));
    }

    if (/^\/cockpit\/patients\/[^/]+\/dispositions$/.test(apiPath)) {
      if (method === 'POST') {
        return fulfillJson(route, successBody({
          dispositionId: 'disp-1',
          itemRef: 'unl-ckd3a',
          itemKind: 'unlisted_condition',
          action: 'snoozed',
          reason: 'Snoozed 90d',
          expiresAt: '2027-03-22T00:00:00Z',
          createdAt: '2026-12-22T00:00:00Z',
        }));
      }
      return fulfillJson(route, successBody([]));
    }

    if (/^\/cockpit\/patients\/[^/]+\/dispositions\/[^/]+$/.test(apiPath) && method === 'DELETE') {
      return fulfillJson(route, successBody({ cleared: true }));
    }

    if (/^\/cockpit\/patients\/[^/]+$/.test(apiPath) && method === 'GET') {
      const id = apiPath.split('/')[3];
      return fulfillJson(route, successBody(buildSampleCockpitPatientData(id)));
    }

    if (/^\/cockpit\/patients\/[^/]+\/simulate$/.test(apiPath) && method === 'POST') {
      return fulfillJson(route, successBody({
        activeInterventionIds: ['int-stop-nsaid'],
        projectedAnalytes: { egfr: 58.5 },
        projectedVitals: { sbp: 143, dbp: 86, weightKg: 90.4, bmi: 28.5 },
        projectedDerived: buildSampleCockpitPatientData(123).derived,
        projectedKdigo: { g: 'G3a', a: 'A1', code: 'G3aA1', risk: 'Moderate Risk', tone: 'caution' },
        eventsArrPct: 4.8,
        safetyGuardrails: [],
        apSynthesis: 'ASSESSMENT & PLAN — Projected reduction verified.',
        patientAvs: 'Summary for Ehr: protective steps staged.',
      }));
    }

    if (/^\/cockpit\/patients\/[^/]+\/commit-todo$/.test(apiPath) && method === 'POST') {
      return fulfillJson(route, successBody({
        committed: true,
        auditId: 'audit-commit-1',
        conditionsAdded: 1,
        ordersStaged: 2,
        ehrSync: 'not_sent',
        verification: { status: 'passed', vetoReasons: [] },
        apSynthesis: 'ASSESSMENT & PLAN — Committed.',
        patientAvs: 'Summary for Ehr.',
        handoffSummary:
          'Saved 1 problem-list addition to Medgnosis and carried 2 staged actions into the encounter plan (Layer 4 checked 1 therapy). Not sent to the EHR — place orders there.',
      }));
    }

    if (/^\/cockpit\/patients\/[^/]+\/synthesis$/.test(apiPath) && method === 'POST') {
      return fulfillJson(route, successBody({
        status: 'verified_llm',
        model: 'MedAIBase/MedGemma1.5:4b',
        usedLlm: true,
        synthesis: {
          executiveSummary: 'Launch, Ehr (62M, CKM Stage 3) shows active Triple Whammy nephrotoxicity and unlisted CKD G3aA2.',
          tradeoffs: ['Deprescribe OTC Ibuprofen before RAAS titration to restore afferent glomerular perfusion.'],
          apNote: '1. Stop OTC Ibuprofen immediately.\n2. Reconcile CKD Stage 3a (N18.31) and start SGLT2i.',
          patientAvs: 'Stop over-the-counter Ibuprofen to protect your kidneys and start your new kidney-protective medicine.',
        },
        verification: {
          status: 'passed',
          veto_reasons: [],
          numeric_checks_passed: 3,
          provenance_checks_passed: 1,
          safety_checks_passed: 2,
        },
        latencyMs: 642.0,
        fdaPosture: 'Non-Device CDS (§3060 Compliant · Layer 4 Verified)',
      }));
    }

    if (apiPath === '/abby/status' && method === 'GET') {
      return fulfillJson(route, successBody({
        enabled: true,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        proModel: 'gemini-2.5-pro',
        streaming: true,
        localSetupAllowed: true,
        phiMode: 'full',
        localOverrideActive: false,
        isAdmin: true,
        capabilities: {
          liveVoice: true,
          stt: true,
          vision: true,
          searchGrounding: true,
          deepMode: true,
          functionCalling: true,
        },
        tts: {
          enabled: true,
          provider: 'gemini',
          voice: 'Kore',
          voices: [{ id: 'Kore', label: 'Kore · Firm & clear', style: 'crisp' }],
        },
      }));
    }

    if (apiPath === '/abby/chat/stream' && method === 'POST') {
      const payload = {
        reply: '### Context-Aware Abby Synthesis\n- **Active Context:** Live Medgnosis chart & operations state verified.\n- Ready to stage clinical actions or open Admin tools.',
        spoken: 'Live Medgnosis context verified.',
        actions: [],
        citations: [],
        drafts: [],
        followUps: ['Open Organ Labs', 'Stage optimal bundle'],
        grounded: false,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        contextLabel: 'Patient · Launch, Ehr',
      };
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        body: `event: delta\ndata: ${JSON.stringify({ text: payload.reply })}\n\nevent: done\ndata: ${JSON.stringify(payload)}\n\n`,
      });
    }

    if (apiPath === '/abby/chat' && method === 'POST') {
      return fulfillJson(route, successBody({
        reply: 'Context-aware Abby response ready.',
        spoken: 'Context-aware Abby response ready.',
        actions: [],
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        followUps: ['Open Organ Labs'],
      }));
    }

    if (apiPath === '/insights/chat' && method === 'POST') {
      return fulfillJson(route, successBody({
        response: 'Hello! I am Abby, reviewing Launch, Ehr with Layer 4 deterministic guardrails.',
        context_summary: 'CKD G3aA2 · 1 active safety hazard · 2 active medications',
      }));
    }

    if (apiPath === '/dashboard') {
      return fulfillJson(route, successBody({
        stats: {
          total_patients: { value: 0, trend: 0 },
          active_patients: 0,
          care_gaps: { value: 0, trend: 0 },
          risk_score: { high_risk_count: 0, high_risk_percentage: 0, trend: 0 },
          encounters: { value: 0, trend: 0 },
        },
        analytics: {
          care_gap_summary: { total: 0, by_priority: { high: 0, medium: 0, low: 0 } },
          risk_stratification: { distribution: [] },
          recent_encounters: [],
        },
        clinician: {
          todays_schedule: [],
          urgent_alerts: [],
          critical_alert_count: 0,
          abby_briefing: { enabled: true, message: 'Ask me about your patients or care gaps.' },
        },
      }));
    }

    if (apiPath === '/insights/morning-briefing') {
      return fulfillJson(route, successBody({ briefing: 'Ask me about your patients or care gaps.' }));
    }

    if (apiPath === '/patients') {
      return fulfillJson(route, successBody([], { page: 1, per_page: 20, total: 0, total_pages: 1 }));
    }

    if (/^\/patients\/\d+$/.test(apiPath)) {
      const id = Number(apiPath.split('/')[2]);
      return fulfillJson(route, successBody({
        id,
        first_name: 'Ehr',
        last_name: 'Launch',
        mrn: `MRN-${id}`,
        date_of_birth: '1975-04-12',
        gender: 'female',
        race: null,
        ethnicity: null,
        primary_phone: null,
        email: null,
        active_ind: 'Y',
        pcp: null,
        insurance: null,
        address: null,
        allergies: [],
        summary: {
          conditions_count: 0,
          encounters_count: 0,
          allergies_count: 0,
          open_care_gaps_count: 0,
        },
      }));
    }

    if (/^\/patients\/\d+\/(conditions|encounters|observations|medications|allergies|diagnostic-reports|documents|flowsheet|notes)$/.test(apiPath)) {
      return fulfillJson(route, successBody([], { page: 1, per_page: 20, total: 0, total_pages: 1 }));
    }

    if (/^\/patients\/\d+\/care-bundle$/.test(apiPath)) {
      return fulfillJson(route, successBody({
        overall_compliance_pct: 100,
        bundles: [],
        total_measures: 0,
        deduplicated_measures: 0,
      }));
    }

    if (apiPath === '/measures') {
      return fulfillJson(route, successBody([
        {
          id: 1,
          title: 'Diabetes: Hemoglobin A1c Poor Control',
          code: 'CMS122',
          description: 'Patients with diabetes and elevated HbA1c.',
          active_ind: 'Y',
        },
      ]));
    }

    if (apiPath === '/measures/1') {
      return fulfillJson(route, successBody({
        id: 1,
        title: 'Diabetes: Hemoglobin A1c Poor Control',
        code: 'CMS122',
        description: 'Patients with diabetes and elevated HbA1c.',
        active_ind: 'Y',
        population: { total_patients: 0, compliant: 0, eligible: 0 },
      }));
    }

    if (/^\/measures\/\d+\/patients$/.test(apiPath)) {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/bundles/population') {
      return fulfillJson(route, successBody({
        bundles: [
          {
            bundle_key: 1,
            bundle_code: 'DM',
            bundle_name: 'Diabetes Care',
            disease_category: 'Endocrine',
            patient_count: 0,
            avg_compliance_pct: 100,
            total_open_gaps: 0,
            total_closed_gaps: 0,
            critical_patients: 0,
            high_risk_patients: 0,
            bundle_size: 1,
            key_ecqm_refs: 'CMS122',
            description: 'Diabetes bundle smoke fixture.',
          },
        ],
        summary: {
          total_bundles: 1,
          total_patients: 0,
          avg_compliance: 100,
          total_open_gaps: 0,
          total_closed_gaps: 0,
        },
      }));
    }

    if (apiPath === '/bundles/DM') {
      return fulfillJson(route, successBody({
        bundle_code: 'DM',
        measures: [
          {
            measure_id: 1,
            measure_code: 'CMS122',
            measure_name: 'Diabetes: Hemoglobin A1c Poor Control',
            description: 'HbA1c control',
            frequency: 'annual',
            ecqm_reference: 'CMS122',
            ordinal: 1,
          },
        ],
      }));
    }

    if (apiPath === '/bundles/DM/patients') {
      return fulfillJson(route, successBody([], { page: 1, per_page: 20, total: 0, total_pages: 1 }));
    }

    if (apiPath === '/bundles') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/orders/worklist') {
      return fulfillJson(route, successBody([], { page: 1, per_page: 20, total: 0, total_pages: 1 }));
    }

    if (apiPath === '/alerts') {
      return fulfillJson(route, successBody([], { page: 1, per_page: 50, total: 0, total_pages: 1 }));
    }

    if (apiPath === '/population-finder') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/close-the-loop/stats') {
      return fulfillJson(route, successBody({ by_status: [], by_closure: [] }));
    }

    if (apiPath === '/close-the-loop/outcomes') {
      const url = new URL(request.url());
      const windowDays = Number(url.searchParams.get('window') ?? '90') as 30 | 60 | 90;
      return fulfillJson(route, successBody({
        window_days: windowDays,
        window_start: '2026-09-23',
        as_of: '2026-12-22',
        provider_scoped: false,
        overall: {
          outcome: 'gap_closure',
          eligible: 100,
          met: windowDays === 30 ? 64 : windowDays === 60 ? 71 : 78,
          open: windowDays === 30 ? 36 : windowDays === 60 ? 29 : 22,
          rate: windowDays === 30 ? 0.64 : windowDays === 60 ? 0.71 : 0.78,
          numerator_label: 'closed',
          denominator_label: 'eligible obligations',
        },
        metrics: [
          { outcome: 'gap_closure', eligible: 40, met: 30, open: 10, rate: 0.75, numerator_label: 'closed', denominator_label: 'eligible care gaps' },
          { outcome: 'order_completion', eligible: 20, met: 16, open: 4, rate: 0.8, numerator_label: 'completed', denominator_label: 'placed orders' },
          { outcome: 'referral_completion', eligible: 10, met: 7, open: 3, rate: 0.7, numerator_label: 'completed', denominator_label: 'placed referrals' },
          { outcome: 'alert_acknowledgment', eligible: 15, met: 13, open: 2, rate: 0.8667, numerator_label: 'acknowledged', denominator_label: 'actionable alerts' },
          { outcome: 'patient_outreach', eligible: 15, met: 12, open: 3, rate: 0.8, numerator_label: 'reached', denominator_label: 'outreach attempts' },
        ],
      }));
    }

    if (apiPath === '/close-the-loop') {
      return fulfillJson(route, successBody([]));
    }

    if (/^\/patients\/\d+\/ehr-extended$/.test(apiPath)) {
      return fulfillJson(route, successBody({
        immunizations: [],
        carePlans: [],
        goals: [],
        careTeam: [],
        medicationDispenses: [],
        medicationAdministrations: [],
        serviceRequests: [],
      }));
    }

    if (/^\/risk-models\/[^/]+\/scores$/.test(apiPath)) {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/amp/roi') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/amp') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/auto-orders/enrollments') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/mtm') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/surveillance/source-status') {
      return fulfillJson(route, successBody({
        mode: 'simulated',
        synthetic: true,
        lastEventAt: '2026-06-18T12:00:00.000Z',
        health: 'healthy',
        tickAllowed: true,
        tickBlockedReason: null,
      }));
    }

    if (apiPath === '/surveillance/census') {
      return fulfillJson(route, successBody({ score_type: url.searchParams.get('score') ?? 'MEWS', census: [] }));
    }

    if (apiPath === '/glucometrics/census') {
      return fulfillJson(route, successBody({ census: [], high_risk: 0, total: 0 }));
    }

    if (/^\/supernote\/\d+$/.test(apiPath)) {
      const patientId = Number(apiPath.split('/')[2]);
      return fulfillJson(route, successBody({
        patient: { patient_id: patientId, first_name: 'Ehr', last_name: 'Launch', age: 51, gender: 'female', mrn: 'MRN-123' },
        last_seen: '2026-11-12',
        brief_history: 'Route smoke clinical summary.',
        whats_due: 'Due for: HbA1c Control.',
        problems_by_system: [
          {
            organ_system: 'Endocrine',
            problems: [{ icd10_code: 'E11.9', dx_name: 'Type 2 diabetes mellitus', disease_process: 'Diabetes' }],
          },
        ],
        interval_events: [],
        care_gaps: [{ care_gap_id: 1, measure_name: 'HbA1c Control', due_date: '2026-12-31', gap_priority: 'high' }],
        lab_review: [{ observation_code: '4548-4', value_numeric: '7.8', observed_date: '2026-11-12' }],
        assessment_plan: [
          {
            icd10_code: 'E11.9',
            diagnosis_name: 'Type 2 diabetes mellitus',
            organ_system: 'Endocrine',
            ontology_id: null,
            generate_plan: true,
            previous_plan: null,
            current_plan: 'Continue current plan.',
          },
        ],
        cockpit_telemetry: {
          mrn: 'MRN-123',
          ckmStage: 'CKM Stage 2',
          leverageScore: 76,
          prevent10YrPct: 14.2,
          preventAscvd10YrPct: 8.4,
          preventHf10YrPct: 5.8,
          kdigoCode: 'G2A1',
          kdigoRisk: 'Low risk',
          ckdEpiEgfr: 74,
          egfrSlope: -1.1,
          fib4: 1.12,
          cha2ds2Vasc: null,
          bpDisplay: '132/82 mmHg',
          sbp: 132,
          dbp: 82,
          bmi: 28.4,
          safetyHazardCount: 0,
          unlistedConditionCount: 0,
          openCareGapCount: 1,
          layer4ChecksRun: 10,
          layer4Status: 'passed',
          fdaPosture: 'FDA §3060 Non-Device CDS',
        },
        ebm_actions: [
          {
            actionId: 'gap-1',
            domain: 'preventive_care_gap',
            priority: 'high',
            title: 'Close Care Gap: HbA1c Control',
            clinicalRationale: 'HbA1c 7.8% requires guideline glycemic follow-up.',
            recommendedOrder: 'Order Hemoglobin A1c and diabetes counseling',
            defaultPlanText: 'Order repeat HbA1c in 3 months and intensify glycemic therapy.',
            icd10Code: 'E11.9',
            organSystem: 'Endocrine',
            ownerRole: 'PCP',
            evidence: {
              authority: 'ADA Standards of Care',
              year: 2026,
              grade: 'Grade A',
              strength: 'strong',
              quality: 'high',
              citation: 'ADA 2026 Glycemic Goals',
            },
            patientBasis: ['HbA1c 7.8% (2026-11-12)', 'Open CMS122 care gap'],
            projectedImpact: 'Closes glycemic control quality gap',
            safetyCheck: { status: 'clear', detail: 'No pharmacologic contraindication detected' },
            fhirResourceTarget: 'ServiceRequest',
            defaultDisposition: 'accept',
          },
        ],
        executive_synthesis: '51F with CKM Stage 2 and T2DM (HbA1c 7.8%) with 1 priority EBM action synthesized.',
        patient_avs: 'Continue diabetes management and complete your follow-up HbA1c blood test.',
        ai_augmentation: {
          available: true,
          provider: 'ollama',
          model: 'medgemma2:latest',
          usedLlm: false,
          status: 'idle',
          aiSecurityTag: null,
          executiveNarrative: '51F with CKM Stage 2 and T2DM (HbA1c 7.8%).',
          clinicalTradeoffs: [],
          actionRationales: {},
          patientAvs: 'Continue diabetes management and complete your follow-up HbA1c blood test.',
          generatedAt: null,
          latencyMs: null,
          layer4Verification: { status: 'passed', checksRun: 10, vetoReasons: [] },
        },
        fhir_readiness: {
          defaultLoincCode: '51847-2',
          supportedDocumentTypes: [
            { code: '51847-2', display: 'Evaluation + Plan note', description: 'APSO+EBM Synthesis' },
            { code: '11506-3', display: 'Progress note', description: 'Progress note' },
          ],
          profiles: {
            documentReference: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-documentreference',
            carePlan: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-careplan',
            condition: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-condition-problems-health-concerns',
            provenance: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-provenance',
            aiProvenance: 'http://hl7.org/fhir/uv/aitransparency/StructureDefinition/AI-Provenance',
            aiSecuritySystem: 'http://terminology.hl7.org/CodeSystem/v3-ObservationValue',
            aiSecurityCode: 'AIAST',
          },
          targets: [
            {
              id: 'medgnosis-local-fhir',
              ehrTenantId: null,
              vendor: 'medgnosis_ehr',
              name: 'Medgnosis FHIR R4 Repository (Internal LHR)',
              environment: 'local',
              status: 'active',
              fhirBaseUrl: 'http://localhost:3002/api/v1/fhir',
              hasLiveToken: true,
              supportedModes: ['fhir_transaction_bundle', 'document_reference'],
              contentType: 'text/plain',
              allowedDocStatuses: ['final', 'preliminary'],
              vendorNotes: 'Commits validated US Core 7.0.0 DocumentReference + Transaction Bundle.',
            },
          ],
          hti1DsiPosture: {
            classification: 'evidence_based_and_ai_assisted_dsi',
            fdaPosture: 'FDA §3060 Non-Device CDS',
            requiresClinicianAttestation: true,
            autonomousOrderingPermitted: false,
          },
        },
        prior_submissions: [],
      }));
    }

    if (method === 'POST' && /^\/supernote\/\d+\/augment$/.test(apiPath)) {
      return fulfillJson(route, successBody({
        available: true,
        provider: 'ollama',
        model: 'medgemma2:latest',
        usedLlm: true,
        status: 'verified_llm',
        aiSecurityTag: 'AIAST',
        executiveNarrative: '51F with CKM Stage 2 and suboptimal glycemic control (HbA1c 7.8%). Recommend EBM glycemic intensification and repeat HbA1c.',
        clinicalTradeoffs: ['Glycemic intensification vs hypoglycemia monitoring'],
        actionRationales: { 'gap-1': 'Order repeat HbA1c in 3 months and titrate therapy per ADA 2026 Grade A.' },
        patientAvs: 'We reviewed your blood sugar test and recommend checking your HbA1c again in 3 months.',
        generatedAt: '2026-12-20T19:10:00.000Z',
        latencyMs: 320,
        layer4Verification: { status: 'passed', checksRun: 10, vetoReasons: [] },
      }));
    }

    if (method === 'POST' && /^\/supernote\/\d+\/submit-fhir$/.test(apiPath)) {
      const patientId = Number(apiPath.split('/')[2]);
      return fulfillJson(route, successBody({
        submissionId: '11111111-2222-4333-8444-555555555555',
        noteId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        patientId,
        targetVendor: 'medgnosis_ehr',
        targetName: 'Medgnosis FHIR R4 Repository (Internal LHR)',
        submissionMode: 'local_fhir_repository',
        deliveryStatus: 'staged_local_fhir',
        loincCode: '51847-2',
        loincDisplay: 'Evaluation + Plan note',
        docStatus: 'final',
        aiAugmented: true,
        aiModel: 'medgemma2:latest',
        aiSecurityTag: 'AIAST',
        layer4Status: 'passed',
        acceptedActionsCount: 1,
        deferredActionsCount: 0,
        declinedActionsCount: 0,
        codedDiagnosesCount: 1,
        externalDocumentRefId: 'supernote-doc-11111111-2222-4333-8444-555555555555',
        externalBundleId: 'supernote-bundle-11111111-2222-4333-8444-555555555555',
        fhirResourceSummary: [],
        attestedBy: 'Dr. Admin',
        attestedAt: '2026-12-20T19:12:00.000Z',
        submittedAt: '2026-12-20T19:12:00.000Z',
      }));
    }

    if (apiPath === '/auth/me/preferences') {
      return fulfillJson(route, successBody({}));
    }

    if (apiPath === '/auth/sessions') {
      return fulfillJson(route, successBody({
        sessions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            created_at: '2026-06-18T12:00:00.000Z',
            expires_at: '2026-06-25T12:00:00.000Z',
            revoked: false,
            revoked_at: null,
            last_used_at: '2026-06-18T12:30:00.000Z',
            ip_address: '127.0.0.1',
            user_agent: 'Mozilla/5.0 Chrome/125.0',
            active: true,
            current: true,
          },
        ],
      }));
    }

    if (apiPath === '/auth/me/db-overview') {
      return fulfillJson(route, successBody({ schemas: [], tables: [], summary: {} }));
    }

    if (apiPath === '/auth/me/schedule') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/data-quality/findings') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/data-quality/feeds') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/cohorts' && method === 'POST') {
      return fulfillJson(route, successBody({ cohort_id: 99 }));
    }

    if (apiPath === '/cohorts/preview' && method === 'POST') {
      return fulfillJson(route, successBody([
        { patient_id: 123, patient_name: 'Launch, Ehr', conditions: ['E11.9', 'N18.31'], flags: [] },
      ]));
    }

    if (apiPath === '/cohorts') {
      return fulfillJson(route, successBody([]));
    }

    if (/^\/cohorts\/\d+\/patients$/.test(apiPath)) {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/cohorts/messages') {
      return fulfillJson(route, successBody([]));
    }

    if (apiPath === '/coding/hcc-capture') {
      return fulfillJson(route, successBody({
        byProvider: [],
        overall: { provider_id: null, provider_name: 'All providers', evident: 0, coded: 0, capture_pct: 0 },
      }));
    }

    if (apiPath === '/coding/em-distribution') {
      return fulfillJson(route, successBody({
        byProvider: [],
        overall: { provider_id: null, provider_name: 'All providers', low_pct: 0, mid_pct: 0, high_pct: 0 },
      }));
    }

    if (apiPath === '/coding/missed-opportunities') {
      return fulfillJson(route, successBody({ lab_evident: [], uncoded_hcc: [], total_uncoded_hcc: 0 }));
    }

    if (apiPath === '/coding/vbc-scenarios') {
      return fulfillJson(route, successBody({
        benchmark_pmpy_per_raf: 11400,
        summary: {
          active_vbc_panel: 1295,
          avg_current_raf: 1.042,
          projected_raf: 1.248,
          projected_raf_lift: 0.206,
          est_annual_revenue_usd: 1120000,
          total_opportunity_cases: 240,
          v28_at_risk_cases: 120,
        },
        scenarios: [],
        v28_transitions: [],
      }));
    }

    if (apiPath === '/admin/command-summary') {
      return fulfillJson(route, successBody(releaseSmokeCommandSummary()));
    }

    if (apiPath === '/admin/providers') {
      return fulfillJson(route, successBody({ providers: [] }));
    }

    if (apiPath === '/admin/users') {
      return fulfillJson(route, successBody({
        users: [
          {
            id: adminUser.id,
            email: adminUser.email,
            first_name: adminUser.first_name,
            last_name: adminUser.last_name,
            role: adminUser.role,
            is_active: true,
            mfa_enabled: true,
            active_session_count: 1,
            created_at: '2026-06-18T12:00:00.000Z',
            last_login_at: '2026-06-18T12:00:00.000Z',
            provider_first_name: null,
            provider_last_name: null,
            pending_invite: null,
          },
        ],
      }));
    }

    if (apiPath === '/admin/auth-providers') {
      return fulfillJson(route, successBody({ providers: [] }));
    }

    if (apiPath === '/admin/system-health') {
      return fulfillJson(route, successBody(releaseSmokeHealth()));
    }

    if (apiPath === '/admin/system-health/deps') {
      return fulfillJson(route, successBody({
        status: 'healthy',
        timestamp: releaseSmokeNow,
        duration_ms: 14,
        dependencies: {
          database: { status: 'ok', latency_ms: 2 },
          redis: { status: 'ok', latency_ms: 1 },
          workers: { status: 'ok', latency_ms: 3, total_workers: 1, failed_jobs: 0 },
          solr: { status: 'disabled', latency_ms: 0 },
          aetheris_engine: { status: 'ok', latency_ms: 4 },
          santempi: { status: 'disabled', latency_ms: 0 },
          audit_outbox: { status: 'ok', latency_ms: 0, queued: 0 },
        },
      }));
    }

    if (apiPath === '/admin/telemetry/routes') {
      return fulfillJson(route, successBody({
        window: '24h_rolling',
        total_requests: 0,
        total_4xx: 0,
        total_5xx: 0,
        audit_outbox_depth: 0,
        routes: [],
      }));
    }

    if (apiPath === '/admin/audit-log') {
      return fulfillJson(route, successBody({
        logs: [
          {
            audit_id: 'audit-1',
            event_type: 'login',
            target_type: 'app_user',
            target_id: adminUser.id,
            description: 'Admin signed in',
            user_email: adminUser.email,
            user_first_name: adminUser.first_name,
            user_last_name: adminUser.last_name,
            created_at: '2026-06-18T12:00:00.000Z',
          },
        ],
        total: 1,
      }));
    }

    if (method === 'POST' && apiPath === '/auth/logout') {
      return fulfillJson(route, successBody({ message: 'Logged out' }));
    }

    const label = `${method} ${apiPath}${url.search}`;
    unhandledRequests.push(label);
    return fulfillJson(route, {
      success: false,
      error: {
        code: 'E2E_UNHANDLED_ROUTE_SMOKE_API',
        message: `Unhandled route smoke API request: ${label}`,
      },
    }, 500);
  });
}
