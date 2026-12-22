// =============================================================================
// Medgnosis Web — TanStack React Query hooks for all API endpoints
// =============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api.js';
import type { DashboardAnalytics } from '@medgnosis/shared';

// ---- Dashboard ----

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardAnalytics>('/dashboard'),
    staleTime: 5 * 60 * 1000, // 5 min — avoids re-fetching on every tab navigation
  });
}

// ---- Patients ----

interface PatientsParams {
  page?: number;
  limit?: number;
  search?: string;
  risk_band?: string;
}

export function usePatients(params: PatientsParams = {}) {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.search) qs.set('search', params.search);
  if (params.risk_band) qs.set('risk_band', params.risk_band);

  return useQuery({
    queryKey: ['patients', params],
    queryFn: () => api.get(`/patients?${qs}`),
  });
}

export function usePatient(id: string | undefined) {
  return useQuery({
    queryKey: ['patient', id],
    queryFn: () => api.get(`/patients/${id}`),
    enabled: !!id,
    staleTime: 2 * 60 * 1000, // 2 min — patient demographics rarely change mid-session
  });
}

// ---- Measures ----

export function useMeasures(params: { domain?: string; search?: string } = {}) {
  const qs = new URLSearchParams({ limit: '100' });
  if (params.domain) qs.set('domain', params.domain);
  if (params.search) qs.set('search', params.search);

  return useQuery({
    queryKey: ['measures', params],
    queryFn: () => api.get(`/measures?${qs}`),
    staleTime: 10 * 60 * 1000, // 10 min — measure definitions are nearly static
  });
}

export function useMeasure(id: string | undefined) {
  return useQuery({
    queryKey: ['measure', id],
    queryFn: () => api.get(`/measures/${id}`),
    enabled: !!id,
  });
}

// ---- Care Gaps ----

export function useCareGaps(params: { status?: string; patient_id?: string } = {}) {
  const qs = new URLSearchParams({ limit: '50' });
  if (params.status) qs.set('status', params.status);
  if (params.patient_id) qs.set('patient_id', params.patient_id);

  return useQuery({
    queryKey: ['care-gaps', params],
    queryFn: () => api.get(`/care-gaps?${qs}`),
  });
}

export function useUpdateCareGap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, notes }: { id: number; status: string; notes?: string }) =>
      api.patch(`/care-gaps/${id}`, notes ? { status, notes } : { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['care-gaps'] });
      queryClient.invalidateQueries({ queryKey: ['patient'] });
      queryClient.invalidateQueries({ queryKey: ['cockpit'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

// ---- Alerts ----

export function useAlerts() {
  return useQuery({
    queryKey: ['alerts'],
    queryFn: () => api.get('/alerts'),
    refetchInterval: 30_000,
  });
}

export function useAcknowledgeAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (alertId: number) => api.post(`/alerts/${alertId}/acknowledge`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });
}

// ---- Search ----

export function useSearch(query: string) {
  return useQuery({
    queryKey: ['search', query],
    queryFn: () => api.get(`/search?q=${encodeURIComponent(query)}`),
    enabled: query.length >= 2,
  });
}

// ---- Patient Sub-Resources (Phase 10: Clinical Workspace) ----

export function usePatientMedications(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', patientId, 'medications'],
    queryFn: () => api.get(`/patients/${patientId}/medications`),
    enabled: !!patientId,
    staleTime: 2 * 60 * 1000,
  });
}

export function usePatientAllergies(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', patientId, 'allergies'],
    queryFn: () => api.get(`/patients/${patientId}/allergies`),
    enabled: !!patientId,
    staleTime: 5 * 60 * 1000, // allergies rarely change within a session
  });
}

export function usePatientDiagnosticReports(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', patientId, 'diagnostic-reports'],
    queryFn: () => api.get(`/patients/${patientId}/diagnostic-reports`),
    enabled: !!patientId,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePatientDocuments(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', patientId, 'documents'],
    queryFn: () => api.get(`/patients/${patientId}/documents`),
    enabled: !!patientId,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePatientConditions(
  patientId: string | undefined,
  params: { limit?: number; offset?: number } = {},
) {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));

  return useQuery({
    queryKey: ['patient', patientId, 'conditions', params],
    queryFn: () => api.get(`/patients/${patientId}/conditions?${qs}`),
    enabled: !!patientId,
    staleTime: 2 * 60 * 1000,
  });
}
export function usePatientObservations(
  patientId: string | undefined,
  params: { category?: string; limit?: number; offset?: number; enabled?: boolean } = {},
) {
  const { enabled = true, ...queryParams } = params;
  const qs = new URLSearchParams();
  if (queryParams.category) qs.set('category', queryParams.category);
  if (queryParams.limit) qs.set('limit', String(queryParams.limit));
  if (queryParams.offset) qs.set('offset', String(queryParams.offset));

  return useQuery({
    queryKey: ['patient', patientId, 'observations', queryParams],
    queryFn: () => api.get(`/patients/${patientId}/observations?${qs}`),
    enabled: !!patientId && enabled,
    staleTime: 2 * 60 * 1000,
  });
}

export function useObservationTrending(patientId: string | undefined, code: string | null) {
  return useQuery({
    queryKey: ['patient', patientId, 'observations', 'trending', code],
    queryFn: () => api.get(`/patients/${patientId}/observations/trending?code=${encodeURIComponent(code!)}`),
    enabled: !!patientId && !!code,
    staleTime: 2 * 60 * 1000,
  });
}

export function usePatientEncounters(
  patientId: string | undefined,
  params: { limit?: number; page?: number } = {},
) {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.page) qs.set('page', String(params.page));

  return useQuery({
    queryKey: ['patient', patientId, 'encounters', params],
    queryFn: () => api.get<Record<string, unknown>[]>(`/patients/${patientId}/encounters?${qs}`),
    enabled: !!patientId,
    staleTime: 2 * 60 * 1000,
  });
}

export function usePatientFlowsheet(patientId: string | undefined, category?: string) {
  const qs = new URLSearchParams();
  if (category) qs.set('category', category);

  return useQuery({
    queryKey: ['patient', patientId, 'flowsheet', category],
    queryFn: () => api.get(`/patients/${patientId}/flowsheet?${qs}`),
    enabled: !!patientId,
    staleTime: 2 * 60 * 1000,
  });
}

// ---- Order Worklist + Placement (Tier 6: CDS Hooks) ----

export function useOrderWorklist(params: {
  search?: string;
  bundle?: string;
  page?: number;
  per_page?: number;
} = {}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.bundle) qs.set('bundle', params.bundle);
  if (params.page) qs.set('page', String(params.page));
  if (params.per_page) qs.set('per_page', String(params.per_page));

  return useQuery({
    queryKey: ['order-worklist', params],
    queryFn: () => api.get(`/orders/worklist?${qs}`),
  });
}

export function useOrderRecommendations(patientId: string | undefined) {
  return useQuery({
    queryKey: ['order-recommendations', patientId],
    queryFn: () => api.get(`/orders/recommendations/${patientId}`),
    enabled: !!patientId,
    staleTime: 2 * 60 * 1000,
  });
}

export function usePlaceOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      patient_id: number;
      care_gap_id: number;
      order_set_item_id: number;
      priority?: 'stat' | 'urgent' | 'routine';
      instructions?: string;
    }) => api.post('/orders/place', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order-worklist'] });
      queryClient.invalidateQueries({ queryKey: ['order-recommendations'] });
      queryClient.invalidateQueries({ queryKey: ['care-gaps'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function usePlaceOrderBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      patient_id: number;
      priority?: 'stat' | 'urgent' | 'routine';
      orders: { care_gap_id: number; order_set_item_id: number }[];
    }) => api.post('/orders/place-batch', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order-worklist'] });
      queryClient.invalidateQueries({ queryKey: ['order-recommendations'] });
      queryClient.invalidateQueries({ queryKey: ['care-gaps'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

// ---- Care Gap Bundles (Phase 10.6) ----

export function usePatientCareBundle(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', patientId, 'care-bundle'],
    queryFn: () => api.get(`/patients/${patientId}/care-bundle`),
    enabled: !!patientId,
    staleTime: 2 * 60 * 1000,
  });
}

export interface PatientEhrExtendedData {
  immunizations: Array<{
    id: number;
    code: string | null;
    name: string | null;
    administered_at: string | null;
    status: string | null;
    lot_number: string | null;
  }>;
  carePlans: Array<{
    id: number;
    title: string | null;
    status: string | null;
    start_date: string | null;
    end_date: string | null;
    description: string | null;
  }>;
  goals: Array<{
    id: number;
    care_plan_id: number;
    item_type: string | null;
    description: string | null;
    target_date: string | null;
    status: string | null;
  }>;
  careTeam: Array<{
    id: number;
    team_name: string | null;
    team_type: string | null;
    name: string | null;
    role: string | null;
    is_lead: boolean | null;
    joined_date: string | null;
  }>;
  medicationDispenses: Array<{
    id: number;
    name: string | null;
    code: string | null;
    status: string | null;
    quantity_value: number | null;
    quantity_unit: string | null;
    days_supply: number | null;
    dispensed_at: string | null;
    performer: string | null;
  }>;
  medicationAdministrations: Array<{
    id: number;
    name: string | null;
    code: string | null;
    status: string | null;
    dosage_text: string | null;
    administered_at: string | null;
    performer: string | null;
  }>;
  serviceRequests: Array<{
    id: number;
    order_type: string | null;
    name: string | null;
    loinc_code: string | null;
    cpt_code: string | null;
    priority: string | null;
    status: string | null;
    ordered_at: string | null;
  }>;
}

export function usePatientEhrExtended(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', patientId, 'ehr-extended'],
    queryFn: () => api.get<PatientEhrExtendedData>(`/patients/${patientId}/ehr-extended`),
    enabled: !!patientId,
    staleTime: 60 * 1000,
  });
}

export function useConditionBundles() {
  return useQuery({
    queryKey: ['bundles'],
    queryFn: () => api.get('/bundles'),
    staleTime: 10 * 60 * 1000, // 10 min — bundle definitions are static reference data
  });
}

export function useConditionBundle(bundleCode: string | undefined) {
  return useQuery({
    queryKey: ['bundles', bundleCode],
    queryFn: () => api.get(`/bundles/${bundleCode}`),
    enabled: !!bundleCode,
  });
}

// ---- Bundle Population (Tier 7: Bundles Page) ----

export function useBundlePopulation(category?: string) {
  const qs = new URLSearchParams();
  if (category) qs.set('category', category);
  return useQuery({
    queryKey: ['bundle-population', category],
    queryFn: () => api.get(`/bundles/population?${qs}`),
    staleTime: 5 * 60 * 1000,
  });
}

export function useBundlePatients(bundleCode: string | undefined, params: { page?: number; per_page?: number; risk_tier?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.per_page) qs.set('per_page', String(params.per_page));
  if (params.risk_tier) qs.set('risk_tier', params.risk_tier);
  return useQuery({
    queryKey: ['bundle-patients', bundleCode, params],
    queryFn: () => api.get(`/bundles/${bundleCode}/patients?${qs}`),
    enabled: !!bundleCode,
  });
}

// ---- Clinical Notes History ----

export function usePatientNotes(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', patientId, 'notes'],
    queryFn: () => api.get(`/patients/${patientId}/notes`),
    enabled: !!patientId,
  });
}

// ---- Settings / Profile ----

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { first_name?: string; last_name?: string; email?: string }) =>
      api.patch('/auth/me', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth-me'] });
    },
  });
}

export function useUserPreferences() {
  return useQuery({
    queryKey: ['user-preferences'],
    queryFn: () => api.get<Record<string, unknown>>('/auth/me/preferences'),
  });
}

export function useSavePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (prefs: Record<string, unknown>) =>
      api.patch('/auth/me/preferences', prefs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-preferences'] });
    },
  });
}

// ---- AI Insights ----

export function useAiChat() {
  return useMutation({
    mutationFn: ({
      message,
      patient_id,
      history,
    }: {
      message: string;
      patient_id?: number;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    }) =>
      api.post('/insights/chat', {
        message,
        patient_id,
        history,
      }),
  });
}

export function useMorningBriefing(enabled = true) {
  return useQuery({
    queryKey: ['morning-briefing'],
    queryFn: () => api.post('/insights/morning-briefing'),
    enabled,
    staleTime: 30 * 60 * 1000, // 30 min — don't re-fetch on tab switch
    retry: false, // Don't spam LLM on failure
  });
}

// ---- Database Overview ----

export function useDbOverview() {
  return useQuery({
    queryKey: ['db-overview'],
    queryFn: () => api.get('/auth/me/db-overview'),
    staleTime: 5 * 60 * 1000,
  });
}

// ---- Provider Schedule ----

export function useProviderSchedule() {
  return useQuery({
    queryKey: ['provider-schedule'],
    queryFn: () => api.get('/auth/me/schedule'),
    staleTime: 5 * 60 * 1000,
  });
}

export function useSaveProviderSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (updates: Array<{
      id: number;
      start_time?: string;
      end_time?: string;
      slot_duration_min?: number;
      schedule_type?: string;
      notes?: string;
    }>) => api.patch('/auth/me/schedule', updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['provider-schedule'] });
    },
  });
}
