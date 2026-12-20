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
