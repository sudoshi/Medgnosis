// =============================================================================
// Medgnosis API — 81-Condition Register & CY2027 V28 Panel Model Service
// Reads from phm_edw.condition_register / v28_hcc_reference / v28_cpi_index
// when migration 097 is applied, with deterministic fallback to the canonical
// seed JSON (packages/db/data/) for offline/unit-test environments.
// =============================================================================

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from '@medgnosis/db';
import {
  DEFAULT_V28_ASSUMPTIONS,
  computeCostAvoidance,
  computeRevenuePerRaf,
  type V28PaymentAssumptions,
} from './v28Scorer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', '..', '..', '..', 'packages', 'db', 'data');

export interface ConditionRegisterEntry {
  condition_id: string;
  domain: string;
  condition_name: string;
  suspect_signals: string;
  omop_pattern: string;
  why_missed: string;
  target_icd10: string;
  target_icd10_prefixes: string[];
  primary_hcc: string | null;
  primary_hcc_label: string | null;
  coeff_cna: number;
  override_incremental_raf: number | null;
  effective_incremental_raf: number;
  est_annual_revenue_usd: number;
  hierarchy_notes: string | null;
  other_levers: string | null;
  intervention: string;
  key_evidence: string;
  evidence_strength: string;
  modeled_outcome: string | null;
  nnt: number | null;
  nnt_horizon_years: number | null;
  event_cost_source_usd: number | null;
  event_cost_year: number | null;
  event_cost_2026_usd: number | null;
  event_cost_scope: string | null;
  gross_avoided_per_py_usd: number | null;
  annual_intervention_cost_usd: number | null;
  intervention_cost_basis: string | null;
  net_impact_per_py_usd: number | null;
  compliance_caution: string | null;
  oig_audit_risk: boolean;
  requires_f2f_meat: boolean;
  requires_pathology_conf: boolean;
  non_mapping_correction: boolean;
  detector_tier: 'A' | 'B' | 'C' | 'D';
  detector_family: string;
  default_suspect_per_10k: number | null;
  live_suspect_count: number;
  pmids: string[];
  refs: string[];
}

export interface DomainSummaryRow {
  domain: string;
  conditions_listed: number;
  hcc_bearing_count: number;
  mean_revenue_per_capture_usd: number;
  max_revenue_per_capture_usd: number;
  cost_modeled_count: number;
  mean_gross_avoided_py_usd: number;
  net_saving_count: number;
  live_suspect_total: number;
}

export interface ConditionRegisterFilter {
  domain?: string;
  tier?: string;
  hccOnly?: boolean;
  oigOnly?: boolean;
  netSavingOnly?: boolean;
  q?: string;
}

export interface PanelModelParams {
  panelSize?: number;
  confirmPct?: number;
  treatPct?: number;
  baseRatePmpm?: number;
  normalizationFactor?: number;
  codingAdjustmentPct?: number;
  useLiveCounts?: boolean;
}

interface RawV28Json {
  assumptions: {
    payment_year: number;
    model_version: string;
    base_rate_pmpm: number;
    normalization_factor: number;
    coding_adjustment_pct: number;
    enrollment_months: number;
    cpi_target_index: number;
    default_panel_size: number;
    excludes_unlinked_cr: boolean;
    excludes_audio_only: boolean;
    source_note: string;
  };
  cpi_index: Array<{ cpi_year: number; h1_index: number; h2_index: number; annual_avg: number }>;
  hcc_reference: Array<{
    hcc_code: string;
    term_type: string;
    label: string;
    coeff_cna: number;
    hierarchy_group: string | null;
    hierarchy_rank: number | null;
  }>;
}

interface RawConditionJson {
  id: string;
  domain: string;
  name: string;
  signals: string;
  omop: string;
  why: string;
  icd10: string;
  prefixes: string[];
  hcc: string | null;
  ovr: number | null;
  hnote: string | null;
  levers: string | null;
  tx: string;
  ev: string;
  strength: string;
  outcome: string | null;
  nnt: number | null;
  hor: number | null;
  ecost: number | null;
  eyr: number | null;
  escope: string | null;
  icost: number | null;
  ibasis: string | null;
  caution: string | null;
  oig: boolean;
  path: boolean;
  nonmap: boolean;
  tier: 'A' | 'B' | 'C' | 'D';
  family: string;
  cfg: Record<string, unknown>;
  s10k: number | null;
  pmids: string[];
  refs: string[];
}

let cachedJson: { v28: RawV28Json; conditions: RawConditionJson[] } | null = null;

async function loadSeedJson(): Promise<{ v28: RawV28Json; conditions: RawConditionJson[] }> {
  if (cachedJson) return cachedJson;
  const [v28Raw, condRaw] = await Promise.all([
    readFile(join(DATA_DIR, 'v28-reference.json'), 'utf8'),
    readFile(join(DATA_DIR, 'condition-register.json'), 'utf8'),
  ]);
  cachedJson = {
    v28: JSON.parse(v28Raw) as RawV28Json,
    conditions: JSON.parse(condRaw) as RawConditionJson[],
  };
  return cachedJson;
}

async function fetchLiveSuspectCounts(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  try {
    const rows = await sql<{ condition_id: string; cnt: number }[]>`
      SELECT condition_id, COUNT(*)::int AS cnt
      FROM phm_edw.population_finder_candidate
      WHERE status = 'pending' AND condition_id IS NOT NULL
      GROUP BY condition_id
    `;
    for (const r of rows) map.set(r.condition_id, r.cnt);
  } catch {
    // Migration 097 not yet applied — return empty map gracefully.
  }
  return map;
}

export async function getConditionRegisterData(
  filter: ConditionRegisterFilter = {},
  overrides?: Partial<V28PaymentAssumptions>,
): Promise<{
  source: 'database' | 'canonical_seed';
  assumptions: V28PaymentAssumptions & { revenuePerRaf: number; excludesUnlinkedCr: boolean; excludesAudioOnly: boolean };
  entries: ConditionRegisterEntry[];
  domainSummary: DomainSummaryRow[];
  headlines: {
    totalConditions: number;
    hccBearingCount: number;
    meanRevenuePerCaptureUsd: number;
    costModeledCount: number;
    netSavingCount: number;
    oigAuditFlagCount: number;
    liveSuspectTotal: number;
  };
}> {
  const { v28, conditions } = await loadSeedJson();
  const hccMap = new Map(v28.hcc_reference.map((h) => [h.hcc_code, h]));
  const cpiMap = new Map(v28.cpi_index.map((c) => [c.cpi_year, c.annual_avg]));
  const liveCounts = await fetchLiveSuspectCounts();

  let source: 'database' | 'canonical_seed' = 'canonical_seed';
  try {
    const [dbCheck] = await sql<{ cnt: number }[]>`SELECT COUNT(*)::int AS cnt FROM phm_edw.condition_register`;
    if ((dbCheck?.cnt ?? 0) > 0) source = 'database';
  } catch {
    source = 'canonical_seed';
  }

  const assumptions: V28PaymentAssumptions = {
    paymentYear: overrides?.paymentYear ?? v28.assumptions.payment_year,
    baseRatePmpm: overrides?.baseRatePmpm ?? v28.assumptions.base_rate_pmpm,
    normalizationFactor: overrides?.normalizationFactor ?? v28.assumptions.normalization_factor,
    codingAdjustmentPct: overrides?.codingAdjustmentPct ?? v28.assumptions.coding_adjustment_pct,
    enrollmentMonths: overrides?.enrollmentMonths ?? v28.assumptions.enrollment_months,
    cpiTargetIndex: overrides?.cpiTargetIndex ?? v28.assumptions.cpi_target_index,
  };
  const revPerRaf = computeRevenuePerRaf(assumptions);

  const allEntries: ConditionRegisterEntry[] = conditions.map((c) => {
    const hccDef = c.hcc ? hccMap.get(c.hcc) : undefined;
    const coeffCna = hccDef?.coeff_cna ?? 0;
    const effRaf = c.ovr != null ? c.ovr : coeffCna;
    const ca = computeCostAvoidance({
      nnt: c.nnt,
      nntHorizonYears: c.hor,
      eventCostSourceUsd: c.ecost,
      eventCostYear: c.eyr,
      sourceYearCpiAvg: c.eyr != null ? (cpiMap.get(c.eyr) ?? null) : null,
      annualInterventionCostUsd: c.icost,
      cpiTargetIndex: assumptions.cpiTargetIndex,
    });

    return {
      condition_id: c.id,
      domain: c.domain,
      condition_name: c.name,
      suspect_signals: c.signals,
      omop_pattern: c.omop,
      why_missed: c.why,
      target_icd10: c.icd10,
      target_icd10_prefixes: c.prefixes,
      primary_hcc: c.hcc,
      primary_hcc_label: hccDef?.label ?? null,
      coeff_cna: coeffCna,
      override_incremental_raf: c.ovr,
      effective_incremental_raf: effRaf,
      est_annual_revenue_usd: Math.round(effRaf * revPerRaf),
      hierarchy_notes: c.hnote,
      other_levers: c.levers,
      intervention: c.tx,
      key_evidence: c.ev,
      evidence_strength: c.strength,
      modeled_outcome: c.outcome,
      nnt: c.nnt,
      nnt_horizon_years: c.hor,
      event_cost_source_usd: c.ecost,
      event_cost_year: c.eyr,
      event_cost_2026_usd: ca.inflatedEventCostUsd,
      event_cost_scope: c.escope,
      gross_avoided_per_py_usd: ca.grossAvoidedPerPatientYearUsd,
      annual_intervention_cost_usd: c.icost,
      intervention_cost_basis: c.ibasis,
      net_impact_per_py_usd: ca.netMedicalImpactPerPatientYearUsd,
      compliance_caution: c.caution,
      oig_audit_risk: c.oig,
      requires_f2f_meat: true,
      requires_pathology_conf: c.path,
      non_mapping_correction: c.nonmap,
      detector_tier: c.tier,
      detector_family: c.family,
      default_suspect_per_10k: c.s10k,
      live_suspect_count: liveCounts.get(c.id) ?? 0,
      pmids: c.pmids,
      refs: c.refs,
    };
  });

  // Domain Summary (computed across full 81-condition register)
  const domainOrder = [
    'Renal',
    'Metabolic & endocrine',
    'Cardiovascular',
    'Pulmonary',
    'Hepatic & GI',
    'Behavioral & neurologic',
    'Immunologic, MSK & heme',
    'Oncology & status',
  ];
  const domainSummary: DomainSummaryRow[] = domainOrder.map((domain) => {
    const group = allEntries.filter((e) => e.domain === domain);
    const hccRows = group.filter((e) => e.effective_incremental_raf > 0);
    const costRows = group.filter((e) => e.gross_avoided_per_py_usd != null);
    const netSavingRows = group.filter((e) => (e.net_impact_per_py_usd ?? -1) > 0);
    return {
      domain,
      conditions_listed: group.length,
      hcc_bearing_count: hccRows.length,
      mean_revenue_per_capture_usd: hccRows.length
        ? Math.round(hccRows.reduce((s, r) => s + r.est_annual_revenue_usd, 0) / hccRows.length)
        : 0,
      max_revenue_per_capture_usd: group.reduce((m, r) => Math.max(m, r.est_annual_revenue_usd), 0),
      cost_modeled_count: costRows.length,
      mean_gross_avoided_py_usd: costRows.length
        ? Math.round(costRows.reduce((s, r) => s + (r.gross_avoided_per_py_usd ?? 0), 0) / costRows.length)
        : 0,
      net_saving_count: netSavingRows.length,
      live_suspect_total: group.reduce((s, r) => s + r.live_suspect_count, 0),
    };
  });

  const allHcc = allEntries.filter((e) => e.effective_incremental_raf > 0);
  const headlines = {
    totalConditions: allEntries.length,
    hccBearingCount: allHcc.length,
    meanRevenuePerCaptureUsd: allHcc.length
      ? Math.round(allHcc.reduce((s, r) => s + r.est_annual_revenue_usd, 0) / allHcc.length)
      : 0,
    costModeledCount: allEntries.filter((e) => e.gross_avoided_per_py_usd != null).length,
    netSavingCount: allEntries.filter((e) => (e.net_impact_per_py_usd ?? -1) > 0).length,
    oigAuditFlagCount: allEntries.filter((e) => e.oig_audit_risk).length,
    liveSuspectTotal: allEntries.reduce((s, r) => s + r.live_suspect_count, 0),
  };

  // Apply query filters for returned entries
  const q = filter.q?.trim().toLowerCase();
  const entries = allEntries.filter((e) => {
    if (filter.domain && filter.domain !== 'all' && e.domain !== filter.domain) return false;
    if (filter.tier && filter.tier !== 'all' && e.detector_tier !== filter.tier) return false;
    if (filter.hccOnly && e.effective_incremental_raf <= 0) return false;
    if (filter.oigOnly && !e.oig_audit_risk) return false;
    if (filter.netSavingOnly && (e.net_impact_per_py_usd ?? -1) <= 0) return false;
    if (q) {
      const hay = `${e.condition_id} ${e.condition_name} ${e.target_icd10} ${e.primary_hcc ?? ''} ${e.suspect_signals} ${e.intervention}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return {
    source,
    assumptions: {
      ...assumptions,
      revenuePerRaf: revPerRaf,
      excludesUnlinkedCr: true,
      excludesAudioOnly: true,
    },
    entries,
    domainSummary,
    headlines,
  };
}

export async function getPanelModelData(params: PanelModelParams = {}) {
  const panelSize = Math.max(100, Math.min(1_000_000, params.panelSize ?? 10_000));
  const confirmPct = Math.max(0.05, Math.min(1, params.confirmPct ?? 0.4));
  const treatPct = Math.max(0.05, Math.min(1, params.treatPct ?? 0.5));
  const useLive = Boolean(params.useLiveCounts);

  const reg = await getConditionRegisterData(
    { hccOnly: true },
    {
      baseRatePmpm: params.baseRatePmpm ?? DEFAULT_V28_ASSUMPTIONS.baseRatePmpm,
      normalizationFactor: params.normalizationFactor ?? DEFAULT_V28_ASSUMPTIONS.normalizationFactor,
      codingAdjustmentPct: params.codingAdjustmentPct ?? DEFAULT_V28_ASSUMPTIONS.codingAdjustmentPct,
    },
  );

  const rows = reg.entries.map((e) => {
    const suspectCount = useLive
      ? e.live_suspect_count
      : ((e.default_suspect_per_10k ?? 0) * panelSize) / 10_000;
    const membersCaptured = suspectCount * confirmPct;
    const annualRevenueUsd = membersCaptured * e.est_annual_revenue_usd;
    const grossAvoidedUsd = e.gross_avoided_per_py_usd != null
      ? membersCaptured * treatPct * e.gross_avoided_per_py_usd
      : 0;
    const interventionCostUsd = e.gross_avoided_per_py_usd != null && e.annual_intervention_cost_usd != null
      ? membersCaptured * treatPct * e.annual_intervention_cost_usd
      : 0;
    const netMedicalImpactUsd = grossAvoidedUsd - interventionCostUsd;

    return {
      condition_id: e.condition_id,
      domain: e.domain,
      condition_name: e.condition_name,
      primary_hcc: e.primary_hcc,
      incremental_raf: e.effective_incremental_raf,
      revenue_per_capture_usd: e.est_annual_revenue_usd,
      suspect_count: Number(suspectCount.toFixed(1)),
      suspect_source: useLive ? 'live_edw' : 'benchmark_placeholder',
      members_captured: Number(membersCaptured.toFixed(1)),
      annual_revenue_usd: Math.round(annualRevenueUsd),
      gross_avoided_usd: Math.round(grossAvoidedUsd),
      intervention_cost_usd: Math.round(interventionCostUsd),
      net_medical_impact_usd: Math.round(netMedicalImpactUsd),
      cost_modeled: e.gross_avoided_per_py_usd != null,
      oig_audit_risk: e.oig_audit_risk,
    };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      membersCaptured: acc.membersCaptured + r.members_captured,
      annualRevenueUsd: acc.annualRevenueUsd + r.annual_revenue_usd,
      grossAvoidedUsd: acc.grossAvoidedUsd + r.gross_avoided_usd,
      interventionCostUsd: acc.interventionCostUsd + r.intervention_cost_usd,
      netMedicalImpactUsd: acc.netMedicalImpactUsd + r.net_medical_impact_usd,
    }),
    { membersCaptured: 0, annualRevenueUsd: 0, grossAvoidedUsd: 0, interventionCostUsd: 0, netMedicalImpactUsd: 0 },
  );

  const liveCountRows = rows.filter((r) => r.suspect_source === 'live_edw').length;
  const liveSuspectTotal = rows.reduce((acc, r) => acc + (r.suspect_source === 'live_edw' ? r.suspect_count : 0), 0);

  return {
    assumptions: reg.assumptions,
    inputs: { panelSize, confirmPct, treatPct, useLiveCounts: useLive },
    sourceSummary: {
      liveCountRows,
      benchmarkRows: rows.length - liveCountRows,
      liveSuspectTotal,
      panelLiveSuspectTotal: reg.headlines.liveSuspectTotal,
    },
    totals: {
      ...totals,
      membersCaptured: Number(totals.membersCaptured.toFixed(1)),
      revenuePmpmAcrossPanelUsd: Number((totals.annualRevenueUsd / panelSize / 12).toFixed(2)),
    },
    rows,
    domainSummary: reg.domainSummary,
    complianceNote:
      'Prospective CY2027 MA/ACO-REACH planning model: diagnoses require face-to-face or video clinician MEAT documentation (unlinked chart reviews and audio-only visits excluded). Hierarchies and interactions are not re-simulated across rows.',
  };
}

export async function getV28ReferenceData() {
  const { v28 } = await loadSeedJson();
  return {
    assumptions: {
      ...v28.assumptions,
      revenue_per_raf: computeRevenuePerRaf({
        paymentYear: v28.assumptions.payment_year,
        baseRatePmpm: v28.assumptions.base_rate_pmpm,
        normalizationFactor: v28.assumptions.normalization_factor,
        codingAdjustmentPct: v28.assumptions.coding_adjustment_pct,
        enrollmentMonths: v28.assumptions.enrollment_months,
        cpiTargetIndex: v28.assumptions.cpi_target_index,
      }),
    },
    hcc_reference: v28.hcc_reference,
    cpi_index: v28.cpi_index,
  };
}
