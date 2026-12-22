// =============================================================================
// Medgnosis Web — Cohort Manager hooks
// =============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api.js';

export type CohortCategory = 'cardiometabolic' | 'chronic' | 'prevention' | 'complex';
export type UrgencyTier = 'IMMEDIATE' | 'HIGH' | 'MODERATE' | 'ROUTINE';

export interface CohortDefinition {
  cohort_id: number;
  name: string;
  description: string | null;
  category?: CohortCategory;
  care_focus?: string | null;
  member_count?: number;
  immediate_count?: number;
  high_count?: number;
  criteria: {
    category?: CohortCategory;
    care_focus?: string;
    conditions?: string[];
    flags?: string[];
    composite_flag?: string;
    worst_bundle?: string[];
    open_gaps_min?: number;
    chronic_min?: number;
    days_unseen_min?: number;
    age_min?: number;
    age_max?: number;
    gender?: string;
  };
  created_by: string | null;
}

export interface CohortMember {
  patient_id: number;
  patient_name: string;
  mrn?: string | null;
  age?: number | null;
  gender?: string | null;
  conditions: string[];
  flags: string[];
  open_gaps?: number;
  compliance_pct?: number | null;
  chronic_count?: number;
  days_since_visit?: number | null;
  worst_bundle_code?: string | null;
  risk_tier?: string | null;
  urgency_score?: number;
  urgency_tier?: UrgencyTier;
  urgency_reason?: string;
}

export interface CohortMessage {
  message_id: number;
  patient_id: number;
  patient_name: string;
  from_user: string;
  subject: string;
  required_disposition: string | null;
  status: string;
  disposition: string | null;
  created_date: string;
}

export function useCohorts() {
  return useQuery({
    queryKey: ['cohorts'],
    queryFn: () => api.get<CohortDefinition[]>('/cohorts'),
    staleTime: 60_000,
  });
}

export function useCohortMembers(cohortId: number | null) {
  return useQuery({
    queryKey: ['cohorts', cohortId, 'patients'],
    queryFn: () => api.get<CohortMember[]>(`/cohorts/${cohortId}/patients`),
    enabled: cohortId != null,
  });
}

export function useCohortMessages(status?: string) {
  return useQuery({
    queryKey: ['cohorts', 'messages', status ?? 'all'],
    queryFn: () => api.get<CohortMessage[]>(`/cohorts/messages${status ? `?status=${status}` : ''}`),
    staleTime: 60_000,
  });
}

export function useCohortActions() {
  const queryClient = useQueryClient();
  const invalidate = (): void => void queryClient.invalidateQueries({ queryKey: ['cohorts'] });
  return {
    createCohort: useMutation({
      mutationFn: (body: {
        name: string;
        description?: string;
        criteria: { conditions?: string[]; flags?: string[] };
      }) => api.post<{ cohort_id: number }>('/cohorts', body),
      onSuccess: invalidate,
    }),
    previewCohort: useMutation({
      mutationFn: (criteria: { conditions?: string[]; flags?: string[] }) =>
        api.post<CohortMember[]>('/cohorts/preview', { criteria }),
    }),
    sendMessage: useMutation({
      mutationFn: (body: { patient_id: number; subject: string; required_disposition?: string; body?: string }) =>
        api.post('/cohorts/message', body),
      onSuccess: invalidate,
    }),
    resolveMessage: useMutation({
      mutationFn: ({ id, disposition }: { id: number; disposition: string }) =>
        api.post(`/cohorts/message/${id}/resolve`, { disposition }),
      onSuccess: invalidate,
    }),
  };
}
