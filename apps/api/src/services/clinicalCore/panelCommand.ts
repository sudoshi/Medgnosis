// =============================================================================
// Medgnosis × Aetheris — Layer 2D Live Panel Command Aggregator & Batch
// Delegation Simulator (Provider/Org-Scoped over real phm_edw + phm_star).
// =============================================================================

import { sql } from '@medgnosis/db';
import type {
  CockpitBatchProtocol,
  CockpitBatchSimulationResponse,
  CockpitChartTruthRow,
  CockpitCoverageSector,
  CockpitHarmCluster,
  CockpitLeverageNode,
  CockpitPanelCommandResponse,
} from '@medgnosis/shared';
import { config } from '../../config.js';
import { loadPatientCockpitFromDb } from './patientCockpit.js';

function roundTo(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

const PANEL_CACHE_TTL_MS = 30_000;
const panelCache = new Map<string, { expiresAt: number; data: CockpitPanelCommandResponse }>();

export function clearPanelCommandCache(): void {
  panelCache.clear();
}

export type PanelEvaluation = NonNullable<Awaited<ReturnType<typeof loadPatientCockpitFromDb>>>;

/** Values that are model estimates, not counts from data; the UI shows a "Modeled" chip. */
export const PANEL_MODELED_FIELDS = [
  'kpis.modifiableEvents10Yr',
  'kpis.rafDelta',
  'kpis.currentStars',
  'kpis.projectedStars',
  'chartTruthRows.rafDelta',
  'batchProtocols.eventsAverted',
  'batchProtocols.starsBoost',
  'batchProtocols.effortMinutes',
] as const;

interface ChartTruthDef {
  id: string;
  condition: string;
  icd10: string;
  /** Unlisted-condition ids (from the deterministic engine) rolled into this row. */
  conditionIds: string[];
  /** ICD-10 prefixes that count as "documented" on the problem list. */
  listedPrefixes: string[];
  /** Modeled per-patient RAF increment when the condition is captured. */
  rafPerPatient: number;
  tone: CockpitChartTruthRow['tone'];
}

const CHART_TRUTH_DEFS: ChartTruthDef[] = [
  { id: 'unlisted-ckd', condition: 'CKD Stage 3a–3b (G3a/G3b)', icd10: 'N18.31/32', conditionIds: ['unlisted-ckd'], listedPrefixes: ['N18'], rafPerPatient: 0.06, tone: 'critical' },
  { id: 'unlisted-t2dm', condition: 'Type 2 Diabetes Mellitus', icd10: 'E11.9', conditionIds: ['unlisted-t2dm'], listedPrefixes: ['E11'], rafPerPatient: 0.04, tone: 'critical' },
  { id: 'unlisted-masld', condition: 'MASLD w/ Fibrosis Risk (FIB-4 >= 1.3)', icd10: 'K76.0', conditionIds: ['unlisted-masld'], listedPrefixes: ['K76.0', 'K75.81'], rafPerPatient: 0.02, tone: 'caution' },
  { id: 'unlisted-afib', condition: 'Paroxysmal Atrial Fibrillation', icd10: 'I48.0', conditionIds: ['unlisted-afib'], listedPrefixes: ['I48'], rafPerPatient: 0.03, tone: 'critical' },
  { id: 'unlisted-hfpef', condition: 'Subclinical HFpEF (NT-proBNP >= 300)', icd10: 'I50.30', conditionIds: ['unlisted-hfpef'], listedPrefixes: ['I50'], rafPerPatient: 0.05, tone: 'critical' },
  { id: 'unlisted-hypothyroid', condition: 'Overt Hypothyroidism & Microcytic Anemia', icd10: 'E03.9 / D50.9', conditionIds: ['unlisted-hypothyroid', 'unlisted-gi-anemia'], listedPrefixes: ['E03', 'D50'], rafPerPatient: 0.01, tone: 'caution' },
];

interface CoverageDef {
  id: string;
  label: string;
  ring: CockpitCoverageSector['ring'];
  targetPct: number;
  authority: string;
  /** Care-gap measure codes whose closed/total ratio is this sector's coverage. Empty = no EDW measure. */
  measureCodes: string[];
}

const COVERAGE_DEFS: CoverageDef[] = [
  { id: 'cov-crc', label: 'CRC Screen', ring: 'general', targetPct: 82, authority: 'USPSTF A', measureCodes: [] },
  { id: 'cov-mammo', label: 'Mammogram', ring: 'general', targetPct: 80, authority: 'USPSTF B', measureCodes: [] },
  { id: 'cov-ldct', label: 'LDCT Lung', ring: 'general', targetPct: 65, authority: 'USPSTF B', measureCodes: ['TOB-06'] },
  { id: 'cov-pcv21', label: 'Pneumococcal', ring: 'general', targetPct: 75, authority: 'ACIP', measureCodes: ['COPD-05'] },
  { id: 'cov-shingrix', label: 'Shingrix', ring: 'general', targetPct: 72, authority: 'ACIP', measureCodes: [] },
  { id: 'cov-aaa', label: 'AAA / Tdap', ring: 'general', targetPct: 80, authority: 'USPSTF/ACIP', measureCodes: [] },
  { id: 'cov-sglt2', label: 'CKD SGLT2i', ring: 'specific', targetPct: 78, authority: 'KDIGO 1A', measureCodes: ['CKD-09', 'HF-07'] },
  { id: 'cov-bp', label: 'BP Control', ring: 'specific', targetPct: 78, authority: 'AHA/ACC', measureCodes: ['CKD-03', 'STR-03', 'CAD-05', 'DM-05'] },
  { id: 'cov-statin', label: 'Statin Therapy', ring: 'specific', targetPct: 80, authority: 'AHA/ADA', measureCodes: ['CAD-02', 'DM-06', 'LIPID-03', 'STR-02'] },
  { id: 'cov-a1c', label: 'A1c Control', ring: 'specific', targetPct: 80, authority: 'ADA', measureCodes: ['DM-02'] },
  { id: 'cov-doac', label: 'AFib Anticoag', ring: 'specific', targetPct: 90, authority: 'ACC/AHA 1A', measureCodes: ['AFIB-02'] },
  { id: 'cov-fib4', label: 'MASLD FIB-4', ring: 'specific', targetPct: 70, authority: 'AASLD', measureCodes: [] },
];

const COVERAGE_MEASURE_CODES = Array.from(new Set(COVERAGE_DEFS.flatMap((d) => d.measureCodes)));
const VACCINE_AND_CRC_PREVENTION_IDS = new Set(['prev-crc', 'prev-pcv21', 'prev-shingrix']);

export interface PanelCommandInputs {
  providerId: number | null;
  scoped: boolean;
  clinicianDisplayName: string;
  panelSize: number;
  evaluations: PanelEvaluation[];
  archetypePatientIds: Set<string>;
  todayAppointmentCount: number;
  todayPatientIds: Set<string>;
  measureCounts: Array<{ measure_code: string; open_count: number; total_count: number }>;
  queueCounts: {
    openLoops: number;
    ampDue: number;
    autoOrdersPendingCosign: number;
    mtmOpen: number;
    criticalAlerts: number;
  };
  sweepLatencyMs: number;
}

function toLeverageNode(ev: PanelEvaluation, archetypeIds: Set<string>): CockpitLeverageNode {
  const topHeadline =
    ev.safetyHazards[0]?.title ??
    ev.unlistedConditions[0]?.name ??
    ev.preventionItems.find((p) => p.status !== 'up_to_date')?.title ??
    'Routine longitudinal monitoring';

  const nextAction =
    ev.interventions[0]?.title ??
    ev.unlistedConditions[0]?.recommendedAction ??
    ev.preventionItems.find((p) => p.status === 'overdue' || p.status === 'upgraded_diagnostic')
      ?.recommendedOrder ??
    'Annual wellness & lab recall';

  const compactDrift = ev.silentDrifts[0]
    ? `${ev.silentDrifts[0].analyte.toUpperCase()} ${ev.silentDrifts[0].delta > 0 ? '+' : ''}${ev.silentDrifts[0].delta}`
    : null;
  const velocityTag =
    compactDrift ??
    (ev.derived.egfrSlope != null && ev.derived.egfrSlope <= -3
      ? `eGFR ${ev.derived.egfrSlope}/yr`
      : ev.derived.kdigo && ev.derived.kdigo.code !== 'G1A1'
        ? `KDIGO ${ev.derived.kdigo.code}`
        : ev.derived.prevent.inputStatus === 'insufficient'
          ? 'CVD risk n/a'
          : `CVD est. ${ev.derived.prevent.total10}%`);

  const owner =
    ev.safetyHazards[0]?.owner ??
    (ev.patient.cadence === 'today'
      ? 'PCP Today'
      : ev.leverage.modifiableScore >= 50 && ev.leverage.velocityScore < 50
        ? 'RN Standing'
        : ev.leverage.velocityScore >= 50 && ev.leverage.modifiableScore < 50
          ? 'Specialty Co-Mgt'
          : 'Routine Recall');

  const tier: CockpitLeverageNode['tier'] =
    ev.leverage.modifiableScore >= 50 && ev.leverage.velocityScore >= 50
      ? 'urgent'
      : ev.leverage.modifiableScore >= 50
        ? 'batch'
        : ev.leverage.velocityScore >= 50
          ? 'complex'
          : 'stable';

  return {
    patientId: ev.patient.id,
    slug: ev.patient.slug,
    name: ev.patient.name,
    ageSex: `${ev.patient.age}${ev.patient.sex}`,
    mrn: ev.patient.mrn,
    cadence: ev.patient.cadence,
    visitLabel: ev.patient.visitLabel,
    leverageScore: ev.leverage.score,
    velocityScore: ev.leverage.velocityScore,
    modifiableScore: ev.leverage.modifiableScore,
    safetyScore: ev.leverage.safetyScore,
    unlistedCount: ev.unlistedConditions.length,
    safetyHazardCount: ev.safetyHazards.length,
    prevent10Yr: ev.derived.prevent.inputStatus === 'insufficient' ? null : ev.derived.prevent.total10,
    kdigoCode: ev.derived.kdigo?.code ?? 'G1A1',
    headline: topHeadline,
    nextAction,
    velocityTag,
    owner,
    tier,
    harmClusterIds: Array.from(new Set(ev.safetyHazards.map((h) => h.clusterId))),
    conditionIds: ev.unlistedConditions.map((u) => u.conditionId),
    isArchetype: archetypeIds.has(ev.patient.id),
  };
}

function pct(numerator: number, denominator: number): number {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) : 0;
}

/**
 * Pure aggregation of the Panel Command view. Every count is derived from the
 * inputs; values that are model estimates are listed in PANEL_MODELED_FIELDS.
 */
export function assemblePanelCommand(input: PanelCommandInputs): CockpitPanelCommandResponse {
  const { evaluations } = input;
  const evaluatedCount = evaluations.length;

  const leverageNodes = evaluations
    .map((ev) => toLeverageNode(ev, input.archetypePatientIds))
    .sort((a, b) => b.leverageScore - a.leverageScore);

  const clusterIds = (cid: string) =>
    leverageNodes.filter((n) => n.harmClusterIds.includes(cid)).map((n) => n.patientId);
  const conditionPids = (ids: string[]) =>
    Array.from(
      new Set(
        leverageNodes.filter((n) => n.conditionIds.some((c) => ids.includes(c))).map((n) => n.patientId),
      ),
    );

  const twIds = clusterIds('harm-triple-whammy');
  const rcIds = clusterIds('harm-renal-cap');
  const giIds = clusterIds('harm-gi-anemia');
  const afibEndoIds = Array.from(new Set([...clusterIds('harm-afib-nodoc'), ...clusterIds('harm-endocrine-lipid')]));

  const harmClusters: CockpitHarmCluster[] = [
    {
      id: 'harm-triple-whammy',
      title: 'Triple Whammy (NSAID + RAAS + Diuretic)',
      shortTitle: 'Triple Whammy',
      count: twIds.length,
      tone: 'critical',
      owner: 'PharmD + PCP',
      summary: 'Active nephrotoxic triad accelerating eGFR decline; deprescribe OTC NSAID.',
      patientIds: twIds,
    },
    {
      id: 'harm-renal-cap',
      title: 'Renal Dosing Cap & Hyperkalemia (K+ >= 5.2)',
      shortTitle: 'Renal Cap / K+',
      count: rcIds.length,
      tone: 'critical',
      owner: 'PharmD Urgent',
      summary: 'Metformin/DOAC exceeding eGFR ceiling or hyperkalemia on MRA/ARB.',
      patientIds: rcIds,
    },
    {
      id: 'harm-gi-anemia',
      title: 'Microcytic Anemia + Overdue CRC Screen',
      shortTitle: 'Occult GI / CRC',
      count: giIds.length,
      tone: 'critical',
      owner: 'PCP -> Fast-Track GI',
      summary: 'Falling Hgb/MCV upgrades routine stool test to fast-track Diagnostic Colonoscopy.',
      patientIds: giIds,
    },
    {
      id: 'harm-afib-nodoc',
      title: 'Unanticoagulated AFib & Endocrine Traps',
      shortTitle: 'AFib / Endocrine',
      count: afibEndoIds.length,
      tone: 'caution',
      owner: 'PCP Priority',
      summary: 'High CHA2DS2-VASc AFib without DOAC or overt hypothyroidism masking LDL.',
      patientIds: afibEndoIds,
    },
  ];

  // Chart truth over the evaluated sample: documented = on the problem list,
  // inferred = documented or flagged unlisted by the deterministic engine.
  let documentedTotal = 0;
  const chartTruthRows: CockpitChartTruthRow[] = CHART_TRUTH_DEFS.map((def) => {
    const unlisted = conditionPids(def.conditionIds);
    const documented = evaluations
      .filter((ev) => ev.listedConditions.some((c) => def.listedPrefixes.some((p) => c.icd10.startsWith(p))))
      .map((ev) => ev.patient.id);
    const inferred = new Set([...documented, ...unlisted]);
    documentedTotal += documented.length;
    return {
      id: def.id,
      condition: def.condition,
      icd10: def.icd10,
      documentedPct: pct(documented.length, evaluatedCount),
      inferredTruePct: pct(inferred.size, evaluatedCount),
      unlistedCount: unlisted.length,
      rafDelta: def.rafPerPatient,
      tone: def.tone,
      patientIds: unlisted,
    };
  });

  const totalUnlistedDx = chartTruthRows.reduce((s, r) => s + r.unlistedCount, 0);
  const chartTruthPct =
    documentedTotal + totalUnlistedDx > 0
      ? roundTo((documentedTotal / (documentedTotal + totalUnlistedDx)) * 100, 1)
      : 100;
  const rafDelta = roundTo(
    chartTruthRows.reduce((s, r) => s + r.rafDelta * r.unlistedCount, 0),
    2,
  );

  const measureByCode = new Map(input.measureCounts.map((m) => [m.measure_code, m]));
  const coverageSectors: CockpitCoverageSector[] = COVERAGE_DEFS.map((def) => {
    const rows = def.measureCodes.map((c) => measureByCode.get(c)).filter((m) => m !== undefined);
    const total = rows.reduce((s, m) => s + m.total_count, 0);
    const open = rows.reduce((s, m) => s + m.open_count, 0);
    const hasData = total > 0;
    const currentPct = hasData ? pct(total - open, total) : 0;
    return {
      id: def.id,
      label: def.label,
      ring: def.ring,
      currentPct,
      targetPct: def.targetPct,
      openGapCount: open,
      authority: def.authority,
      tone: !hasData ? 'info' : currentPct >= def.targetPct ? 'optimal' : currentPct >= def.targetPct - 15 ? 'caution' : 'critical',
      source: hasData ? 'care_gap' : 'no_data',
      measureCodes: def.measureCodes,
    };
  });

  const ringAverage = (ring: CockpitCoverageSector['ring']) => {
    const withData = coverageSectors.filter((s) => s.ring === ring && s.source === 'care_gap');
    return withData.length > 0
      ? Math.round(withData.reduce((acc, s) => acc + s.currentPct, 0) / withData.length)
      : 0;
  };
  const genAvg = ringAverage('general');
  const specAvg = ringAverage('specific');

  const vaccineCrcPids = evaluations
    .filter((ev) =>
      ev.preventionItems.some((p) => VACCINE_AND_CRC_PREVENTION_IDS.has(p.id) && p.status === 'overdue'),
    )
    .map((ev) => ev.patient.id);
  const ckdUnlisted = conditionPids(['unlisted-ckd']);
  const giUnlisted = conditionPids(['unlisted-gi-anemia']);
  const huddleUnlisted = conditionPids(['unlisted-afib', 'unlisted-hypothyroid']);
  const twRc = new Set([...twIds, ...rcIds]);

  // eventsAverted / starsBoost / effortMinutes are modeled protocol effect sizes
  // and are zeroed when no evaluated patient qualifies.
  const modeled = (count: number, value: number) => (count > 0 ? value : 0);
  const batchProtocols: CockpitBatchProtocol[] = [
    {
      id: 'proto-pharmd-tw',
      title: 'PharmD Triple-Whammy & Renal-Cap Deprescribing Sprint',
      ownerRole: 'PharmD',
      patientCount: twRc.size,
      eventsAverted: modeled(twRc.size, 9.4),
      starsBoost: modeled(twRc.size, 0.18),
      harmsCleared: twIds.length + rcIds.length,
      unlistedClosed: 0,
      effortMinutes: modeled(twRc.size, 45),
      guardrail: 'Verify OTC NSAID stop, hold MRA if K+ >= 5.2, order 48h BMP.',
      standingOrderTag: 'MTM Collaborative Practice Protocol',
      harmClusterIds: ['harm-triple-whammy', 'harm-renal-cap'],
    },
    {
      id: 'proto-rn-vaccines',
      title: 'RN Standing-Order PCV21 / Shingrix & FIT Outreach',
      ownerRole: 'RN Care Manager',
      patientCount: vaccineCrcPids.length,
      eventsAverted: modeled(vaccineCrcPids.length, 6.2),
      starsBoost: modeled(vaccineCrcPids.length, 0.24),
      harmsCleared: 0,
      unlistedClosed: 0,
      effortMinutes: modeled(vaccineCrcPids.length, 35),
      guardrail: 'Excludes patients with microcytic anemia (routed to diagnostic GI).',
      standingOrderTag: 'AMP T-14 Standing Order Bundle',
      harmClusterIds: [],
    },
    {
      id: 'proto-ckd-sglt2',
      title: 'CKD G3a/G3b SGLT2i & Problem-List Closure Cohort',
      ownerRole: 'PharmD',
      patientCount: ckdUnlisted.length,
      eventsAverted: modeled(ckdUnlisted.length, 11.8),
      starsBoost: modeled(ckdUnlisted.length, 0.22),
      harmsCleared: 0,
      unlistedClosed: ckdUnlisted.length,
      effortMinutes: modeled(ckdUnlisted.length, 55),
      guardrail: 'Require eGFR >= 20, exclude Type 1 DM, counsel on benign initial eGFR dip.',
      standingOrderTag: 'KDIGO 2024 Auto-Order Co-Sign',
      harmClusterIds: [],
    },
    {
      id: 'proto-gi-recall',
      title: 'Fast-Track GI / Diagnostic Colonoscopy Safety Recall',
      ownerRole: 'RN Care Manager',
      patientCount: giIds.length,
      eventsAverted: modeled(giIds.length, 5.1),
      starsBoost: modeled(giIds.length, 0.11),
      harmsCleared: giIds.length,
      unlistedClosed: giUnlisted.length,
      effortMinutes: modeled(giIds.length, 25),
      guardrail: 'Order Iron/Ferritin/TIBC + warm handoff to GI navigation within 72h.',
      standingOrderTag: 'Close-the-Loop Red-Flag Protocol',
      harmClusterIds: ['harm-gi-anemia'],
    },
    {
      id: 'proto-md-huddle',
      title: 'Pre-Visit MD Huddle: AFib DOAC & Hypothyroid Trap Review',
      ownerRole: 'Pre-Visit MD',
      patientCount: afibEndoIds.length,
      eventsAverted: modeled(afibEndoIds.length, 7.3),
      starsBoost: modeled(afibEndoIds.length, 0.14),
      harmsCleared: afibEndoIds.length,
      unlistedClosed: huddleUnlisted.length,
      effortMinutes: modeled(afibEndoIds.length, 30),
      guardrail: 'Confirm CrCl before Apixaban; defer statin until euthyroid TSH on Levothyroxine.',
      standingOrderTag: 'Morning Huddle High-Leverage Queue',
      harmClusterIds: ['harm-afib-nodoc'],
    },
  ];

  const openHarmsCount = harmClusters.reduce((s, c) => s + c.count, 0);
  const currentStars = roundTo(Math.min(4.8, Math.max(3.2, 2.7 + (genAvg + specAvg) / 100)), 1);
  const modifiableEvents10Yr = roundTo(
    batchProtocols.reduce((s, p) => s + p.eventsAverted, 0),
    1,
  );

  return {
    provider: {
      id: input.providerId,
      name: input.clinicianDisplayName,
      scopeLabel: input.scoped ? 'Attributed Primary Care Panel' : 'Enterprise Population Command',
      panelSize: input.panelSize,
      todayScheduledTotal: input.todayAppointmentCount,
      todayHighLeverage: leverageNodes.filter(
        (n) => input.todayPatientIds.has(n.patientId) && n.leverageScore >= 75,
      ).length,
      asyncDeteriorators: leverageNodes.filter((n) => n.cadence === 'async').length,
    },
    kpis: {
      modifiableEvents10Yr,
      chartTruthPct,
      totalUnlistedDx,
      rafDelta,
      openHarmsCount,
      generalCoveragePct: genAvg,
      specificCoveragePct: specAvg,
      currentStars,
      projectedStars: roundTo(Math.min(5.0, currentStars + 0.7), 1),
    },
    harmClusters,
    chartTruthRows,
    coverageSectors,
    leverageNodes,
    batchProtocols,
    legacyIntegrations: {
      openLoopsCount: input.queueCounts.openLoops,
      afibAnticoagGaps: harmClusters[3]!.count,
      ampDueCount: input.queueCounts.ampDue,
      autoOrdersPendingCosign: input.queueCounts.autoOrdersPendingCosign,
      mtmReferralsOpen: input.queueCounts.mtmOpen,
      hccCapturePct: null,
      criticalSurveillanceAlerts: input.queueCounts.criticalAlerts,
    },
    sample: {
      evaluatedPatients: evaluatedCount,
      demoArchetypes: leverageNodes.filter((n) => n.isArchetype).length,
    },
    modeledFields: [...PANEL_MODELED_FIELDS],
    sweepLatencyMs: input.sweepLatencyMs,
    dataSource: 'live_edw',
  };
}

export interface PanelCommandOptions {
  /** Include seeded SYN-AETH golden archetypes (AETHERIS_DEMO_ARCHETYPES). */
  includeDemoArchetypes: boolean;
}

export async function getPanelCommandFromDb(
  providerId: number | undefined,
  clinicianDisplayName: string,
  options: PanelCommandOptions = { includeDemoArchetypes: config.aetherisDemoArchetypes },
): Promise<CockpitPanelCommandResponse> {
  const cacheKey = `${providerId ?? 'all'}:${clinicianDisplayName}:${options.includeDemoArchetypes}`;
  const cached = panelCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const t0 = performance.now();
  const scoped = providerId !== undefined;
  // Fresh fragment per query: restricts a patient-keyed table to this provider's panel.
  const inPanel = () =>
    scoped
      ? sql`AND patient_id IN (SELECT p.patient_id FROM phm_edw.patient p WHERE p.pcp_provider_id = ${providerId!} AND p.active_ind = 'Y')`
      : sql``;
  const count = (rows: Array<{ cnt: number }>) => Number(rows[0]?.cnt ?? 0);

  const [
    dashRows,
    archetypeRows,
    panelRows,
    todayRows,
    measureRows,
    openLoopsRows,
    ampRows,
    autoOrderRows,
    mtmRows,
    alertRows,
  ] = await Promise.all([
    sql<Array<{ total_patients: number; active_patients: number }>>`
      SELECT total_patients, active_patients
      FROM phm_star.mv_dashboard_stats
      WHERE ${scoped ? sql`provider_id = ${providerId!}` : sql`provider_id IS NULL`}
      LIMIT 1
    `,

    options.includeDemoArchetypes
      ? sql<Array<{ patient_id: number }>>`
          SELECT patient_id
          FROM phm_edw.patient
          WHERE mrn LIKE 'SYN-AETH-%' AND active_ind = 'Y'
            ${scoped ? sql`AND pcp_provider_id = ${providerId!}` : sql``}
          ORDER BY patient_id ASC
          LIMIT 8
        `
      : Promise.resolve([] as Array<{ patient_id: number }>),

    // Stratified cross-section of real panel patients across the four leverage
    // quadrants, drawn from the highest open-gap burden first.
    sql<Array<{ patient_id: number; stratum: string }>>`
      WITH scoped_patients AS (
        SELECT p.patient_id,
               EXTRACT(YEAR FROM age(CURRENT_DATE, p.date_of_birth))::int AS age_yrs,
               COALESCE(g.gap_count, 0)::int AS gap_count
        FROM phm_edw.patient p
        LEFT JOIN (
          SELECT patient_id, COUNT(*)::int AS gap_count
          FROM phm_edw.care_gap
          WHERE active_ind = 'Y' AND gap_status = 'open'
          GROUP BY patient_id
        ) g ON g.patient_id = p.patient_id
        WHERE p.active_ind = 'Y'
          AND p.mrn NOT LIKE 'SYN-AETH-%'
          ${scoped ? sql`AND p.pcp_provider_id = ${providerId!}` : sql``}
        ORDER BY COALESCE(g.gap_count, 0) DESC, p.patient_id ASC
        LIMIT 800
      )
      (SELECT patient_id, 'high' AS stratum FROM scoped_patients WHERE gap_count >= 3 ORDER BY gap_count DESC, patient_id ASC LIMIT 8)
      UNION ALL
      (SELECT patient_id, 'batch' AS stratum FROM scoped_patients WHERE gap_count BETWEEN 1 AND 3 AND age_yrs BETWEEN 45 AND 69 ORDER BY gap_count DESC, patient_id ASC LIMIT 8)
      UNION ALL
      (SELECT patient_id, 'complex' AS stratum FROM scoped_patients WHERE gap_count <= 1 AND age_yrs >= 74 ORDER BY age_yrs DESC, patient_id ASC LIMIT 5)
      UNION ALL
      (SELECT patient_id, 'stable' AS stratum FROM scoped_patients WHERE gap_count = 0 AND age_yrs BETWEEN 30 AND 64 ORDER BY patient_id ASC LIMIT 6)
    `,

    sql<Array<{ patient_id: number }>>`
      SELECT patient_id
      FROM phm_edw.appointment
      WHERE active_ind = 'Y'
        AND appointment_date::date = CURRENT_DATE
        AND COALESCE(status, '') NOT IN ('Cancelled', 'No-Show', 'cancelled', 'no_show')
        ${scoped ? sql`AND provider_id = ${providerId!}` : sql``}
    `,

    sql<Array<{ measure_code: string; open_count: number; total_count: number }>>`
      SELECT md.measure_code,
             COUNT(*) FILTER (WHERE cg.gap_status = 'open')::int AS open_count,
             COUNT(*)::int AS total_count
      FROM phm_edw.care_gap cg
      JOIN phm_edw.measure_definition md ON md.measure_id = cg.measure_id
      WHERE cg.active_ind = 'Y'
        AND md.measure_code IN ${sql(COVERAGE_MEASURE_CODES)}
        ${scoped ? sql`AND cg.patient_id IN (SELECT p.patient_id FROM phm_edw.patient p WHERE p.pcp_provider_id = ${providerId!} AND p.active_ind = 'Y')` : sql``}
      GROUP BY md.measure_code
    `,

    sql<Array<{ cnt: number }>>`
      SELECT COUNT(*)::int AS cnt FROM phm_edw.result_loop WHERE loop_status = 'open' ${inPanel()}
    `,
    sql<Array<{ cnt: number }>>`
      SELECT COUNT(*)::int AS cnt FROM phm_edw.amp_outreach WHERE disposition = 'pending' ${inPanel()}
    `,
    sql<Array<{ cnt: number }>>`
      SELECT COUNT(*)::int AS cnt FROM phm_edw.protocol_enrollment WHERE status = 'pending' ${inPanel()}
    `,
    sql<Array<{ cnt: number }>>`
      SELECT COUNT(*)::int AS cnt FROM phm_edw.mtm_referral
      WHERE active_ind = 'Y' AND mtm_status IN ('referred', 'managed') ${inPanel()}
    `,
    sql<Array<{ cnt: number }>>`
      SELECT COUNT(*)::int AS cnt FROM clinical_alerts
      WHERE acknowledged_at IS NULL AND resolved_at IS NULL AND severity IN ('critical', 'high') ${inPanel()}
    `,
  ]);

  const dash = dashRows[0];
  const candidateIds = Array.from(
    new Set([...archetypeRows.map((r) => r.patient_id), ...panelRows.slice(0, 26).map((r) => r.patient_id)]),
  );
  const evaluations = (
    await Promise.all(candidateIds.map((pid) => loadPatientCockpitFromDb(pid).catch(() => null)))
  ).filter((x): x is PanelEvaluation => x !== null);

  const result = assemblePanelCommand({
    providerId: providerId ?? null,
    scoped,
    clinicianDisplayName,
    panelSize: Number(dash?.active_patients ?? dash?.total_patients ?? 0),
    evaluations,
    archetypePatientIds: new Set(archetypeRows.map((r) => String(r.patient_id))),
    todayAppointmentCount: todayRows.length,
    todayPatientIds: new Set(todayRows.map((r) => String(r.patient_id))),
    measureCounts: measureRows,
    queueCounts: {
      openLoops: count(openLoopsRows),
      ampDue: count(ampRows),
      autoOrdersPendingCosign: count(autoOrderRows),
      mtmOpen: count(mtmRows),
      criticalAlerts: count(alertRows),
    },
    sweepLatencyMs: roundTo(performance.now() - t0, 2),
  });

  panelCache.set(cacheKey, { expiresAt: Date.now() + PANEL_CACHE_TTL_MS, data: result });
  return result;
}

export function simulatePanelBatch(
  panel: CockpitPanelCommandResponse,
  protocolIds: string[],
): CockpitBatchSimulationResponse {
  const chosenSet = new Set(protocolIds);
  const chosen = panel.batchProtocols.filter((p) => chosenSet.has(p.id));

  const eventsAverted = roundTo(chosen.reduce((s, p) => s + p.eventsAverted, 0), 1);
  const starsBoost = chosen.reduce((s, p) => s + p.starsBoost, 0);
  const harmsCleared = chosen.reduce((s, p) => s + p.harmsCleared, 0);
  const unlistedClosed = chosen.reduce((s, p) => s + p.unlistedClosed, 0);
  const totalEffortMinutes = chosen.reduce((s, p) => s + p.effortMinutes, 0);

  const remainingEvents10Yr = roundTo(Math.max(0, panel.kpis.modifiableEvents10Yr - eventsAverted), 1);
  const projectedStars = roundTo(Math.min(5.0, panel.kpis.currentStars + starsBoost), 1);
  const truthBoost =
    panel.kpis.totalUnlistedDx > 0
      ? (unlistedClosed / panel.kpis.totalUnlistedDx) * 34
      : 0;
  const projectedChartTruthPct = roundTo(Math.min(96.5, panel.kpis.chartTruthPct + truthBoost), 1);
  const remainingOpenHarms = Math.max(0, panel.kpis.openHarmsCount - harmsCleared);
  const projectedSpecificCoveragePct = Math.min(
    94,
    panel.kpis.specificCoveragePct + Math.round(starsBoost * 24),
  );

  const topUrgent = panel.leverageNodes.slice(0, 4);
  const briefLines: string[] = [
    `MORNING HUDDLE CLINICAL ACTION BRIEF — ${panel.provider.name}`,
    `Panel Scope: ${panel.provider.panelSize.toLocaleString()} active adults · Projected CMS Stars: ${panel.kpis.currentStars}★ -> ${projectedStars}★`,
    '',
    'Top Actionable Leverage Patients:',
    ...topUrgent.map(
      (n) => `• ${n.name} (${n.ageSex}, LEV ${n.leverageScore}) — ${n.headline}`,
    ),
    '',
    chosen.length > 0
      ? `Staged Care-Team Standing Protocols (${chosen.length} · ~${totalEffortMinutes} min total effort):`
      : 'No batch standing protocols staged yet.',
    ...chosen.map(
      (p) => `• [${p.ownerRole}] ${p.title} (${p.patientCount} pts · ${p.eventsAverted} events averted)`,
    ),
  ];

  return {
    activeProtocolIds: chosen.map((p) => p.id),
    eventsAverted,
    remainingEvents10Yr,
    projectedStars,
    projectedChartTruthPct,
    remainingOpenHarms,
    projectedSpecificCoveragePct,
    totalEffortMinutes,
    huddleBrief: briefLines.join('\n'),
  };
}
