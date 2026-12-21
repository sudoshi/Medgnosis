// =============================================================================
// Medgnosis Web — Coding & HCC analytics hooks
// =============================================================================

import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api.js';

export interface ProviderCapture {
  provider_id: number | null;
  provider_name: string | null;
  evident: number;
  coded: number;
  capture_pct: number;
}
export interface EmShift {
  level3: number;
  level4: number;
  level5: number;
  total: number;
  pct_level4plus: number;
}
export interface ProviderEm extends EmShift {
  provider_id: number | null;
  provider_name: string | null;
}
export interface MissedOpportunities {
  lab_evident: { label: string; count: number }[];
  uncoded_hcc: { label: string; count: number }[];
  total_uncoded_hcc: number;
}

export type VbcScenarioCategory = 'specificity' | 'recapture' | 'lab_discovery' | 'em_alignment';

export interface ScenarioPatientRef {
  patient_id: number;
  patient_name: string;
  current_code: string;
  open_gaps: number;
}

export interface VbcScenario {
  id: string;
  title: string;
  category: VbcScenarioCategory;
  priority: 'CRITICAL' | 'HIGH' | 'MODERATE';
  hcc_v28: string;
  current_code: string;
  target_code: string;
  patient_count: number;
  raf_delta_per_patient: number;
  est_annual_revenue_usd: number;
  quality_cobenefit: string;
  clinical_rationale: string;
  meat_criteria: {
    monitor: string;
    evaluate: string;
    assess: string;
    treat: string;
  };
  sample_patients: ScenarioPatientRef[];
}

export interface V28TransitionImpact {
  condition_group: string;
  v24_hcc: string;
  v28_hcc: string;
  impact_direction: 'CONSTRICTED' | 'DROPPED' | 'ELEVATED' | 'SPLIT';
  panel_exposed: number;
  mitigation_action: string;
}

export interface VbcScenariosReport {
  benchmark_pmpy_per_raf: number;
  summary: {
    active_vbc_panel: number;
    avg_current_raf: number;
    projected_raf: number;
    projected_raf_lift: number;
    est_annual_revenue_usd: number;
    total_opportunity_cases: number;
    v28_at_risk_cases: number;
  };
  scenarios: VbcScenario[];
  v28_transitions: V28TransitionImpact[];
}

export function useHccCapture() {
  return useQuery({
    queryKey: ['coding', 'hcc-capture'],
    queryFn: () => api.get<{ byProvider: ProviderCapture[]; overall: ProviderCapture }>('/coding/hcc-capture'),
    staleTime: 5 * 60_000,
  });
}

export function useEmDistribution() {
  return useQuery({
    queryKey: ['coding', 'em-distribution'],
    queryFn: () => api.get<{ byProvider: ProviderEm[]; overall: EmShift }>('/coding/em-distribution'),
    staleTime: 5 * 60_000,
  });
}

export function useMissedOpportunities() {
  return useQuery({
    queryKey: ['coding', 'missed-opportunities'],
    queryFn: () => api.get<MissedOpportunities>('/coding/missed-opportunities'),
    staleTime: 5 * 60_000,
  });
}

export function useVbcScenarios() {
  return useQuery({
    queryKey: ['coding', 'vbc-scenarios'],
    queryFn: () => api.get<VbcScenariosReport>('/coding/vbc-scenarios'),
    staleTime: 5 * 60_000,
  });
}

const FINDING_LABEL: Record<string, string> = {
  obesity_unlabeled: 'Unlabeled obesity',
  ckd_restage: 'Generic CKD to re-stage',
  ckd_unlabeled: 'Unlabeled CKD',
};
export function findingLabel(key: string): string {
  return FINDING_LABEL[key] ?? key;
}

// =============================================================================
// 81-Condition Register & CY2027 CMS-HCC V28 Panel Model
// =============================================================================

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

export interface ConditionRegisterResponse {
  source: 'database' | 'canonical_seed';
  assumptions: {
    paymentYear: number;
    baseRatePmpm: number;
    normalizationFactor: number;
    codingAdjustmentPct: number;
    enrollmentMonths: number;
    cpiTargetIndex: number;
    revenuePerRaf: number;
    excludesUnlinkedCr: boolean;
    excludesAudioOnly: boolean;
  };
  entries: ConditionRegisterEntry[];
  domainSummary: DomainSummaryRow[];
  headlines: {
    totalConditions: number;
    hccBearingCount: number;
    costModeledCount: number;
    netSavingCount: number;
    oigAuditFlagCount: number;
    meanRevenuePerCaptureUsd: number;
    liveSuspectTotal: number;
  };
}

export interface ConditionRegisterQuery {
  domain?: string;
  tier?: string;
  hccOnly?: boolean;
  oigOnly?: boolean;
  netSavingOnly?: boolean;
  q?: string;
}

export interface PanelModelRow {
  condition_id: string;
  domain: string;
  condition_name: string;
  primary_hcc: string | null;
  incremental_raf: number;
  revenue_per_capture_usd: number;
  suspect_count: number;
  suspect_source: 'live_edw' | 'benchmark_placeholder';
  members_captured: number;
  annual_revenue_usd: number;
  gross_avoided_usd: number;
  intervention_cost_usd: number;
  net_medical_impact_usd: number;
  cost_modeled: boolean;
  oig_audit_risk: boolean;
}

export interface PanelModelResponse {
  assumptions: ConditionRegisterResponse['assumptions'];
  inputs: { panelSize: number; confirmPct: number; treatPct: number; useLiveCounts: boolean };
  sourceSummary?: {
    liveCountRows: number;
    benchmarkRows: number;
    liveSuspectTotal: number;
    panelLiveSuspectTotal: number;
  };
  totals: {
    membersCaptured: number;
    annualRevenueUsd: number;
    grossAvoidedUsd: number;
    interventionCostUsd: number;
    netMedicalImpactUsd: number;
    revenuePmpmAcrossPanelUsd: number;
  };
  rows: PanelModelRow[];
  domainSummary: DomainSummaryRow[];
  complianceNote: string;
}

export function useConditionRegister(filters: ConditionRegisterQuery = {}) {
  const params = new URLSearchParams();
  if (filters.domain && filters.domain !== 'all') params.set('domain', filters.domain);
  if (filters.tier && filters.tier !== 'all') params.set('tier', filters.tier);
  if (filters.hccOnly) params.set('hcc_only', 'true');
  if (filters.oigOnly) params.set('oig_only', 'true');
  if (filters.netSavingOnly) params.set('net_saving_only', 'true');
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  const qs = params.toString();

  return useQuery({
    queryKey: ['coding', 'condition-register', qs],
    queryFn: () => api.get<ConditionRegisterResponse>(`/coding/condition-register${qs ? `?${qs}` : ''}`),
    staleTime: 5 * 60_000,
  });
}

export function usePanelModel(params: { panelSize: number; confirmPct: number; treatPct: number; useLiveCounts?: boolean }) {
  const qs = new URLSearchParams({
    panel_size: String(params.panelSize),
    confirm_pct: String(params.confirmPct),
    treat_pct: String(params.treatPct),
    use_live: String(Boolean(params.useLiveCounts)),
  }).toString();

  return useQuery({
    queryKey: ['coding', 'panel-model', qs],
    queryFn: () => api.get<PanelModelResponse>(`/coding/panel-model?${qs}`),
    staleTime: 60_000,
  });
}
