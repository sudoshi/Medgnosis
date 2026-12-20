// =============================================================================
// Medgnosis × Aetheris — Cockpit TanStack Query Hooks
// Connects Tier 1 (Panel Command) and Tier 2 (Patient Cockpit) to live Fastify
// /api/v1/cockpit/* endpoints with proper error propagation (never empty-on-err).
// =============================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CockpitAiSynthesisResponse,
  CockpitBatchSimulationResponse,
  CockpitDelegateResponse,
  CockpitPanelCommandResponse,
  CockpitPatientResponse,
  CockpitSimulationResult,
  CockpitTodoCommitRequest,
  CockpitTodoCommitResponse,
} from '@medgnosis/shared';
import { api } from '../services/api.js';

export interface ArchetypeSummary {
  patientId: string;
  slug: string;
  mrn: string;
  name: string;
  sex: 'M' | 'F';
  dob: string;
}

export function useCockpitArchetypes(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['cockpit', 'archetypes'],
    queryFn: () => api.get<ArchetypeSummary[]>('/cockpit/archetypes'),
    enabled: options?.enabled ?? true,
    staleTime: 5 * 60_000,
  });
}

export function usePanelCommand() {
  return useQuery({
    queryKey: ['cockpit', 'panel', 'command'],
    queryFn: () => api.get<CockpitPanelCommandResponse>('/cockpit/panel/command'),
    staleTime: 30_000,
  });
}

export function useSimulatePanelBatch() {
  return useMutation({
    mutationFn: (protocolIds: string[]) =>
      api.post<CockpitBatchSimulationResponse>('/cockpit/panel/simulate-batch', { protocolIds }),
  });
}

export function useDelegatePanelBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (protocolIds: string[]) =>
      api.post<CockpitDelegateResponse>('/cockpit/panel/delegate', { protocolIds }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['cockpit', 'panel'] });
    },
  });
}

export function usePatientCockpit(patientId: string | undefined) {
  return useQuery({
    queryKey: ['cockpit', 'patient', patientId],
    queryFn: () =>
      api.get<CockpitPatientResponse>(`/cockpit/patients/${encodeURIComponent(patientId!)}`),
    enabled: Boolean(patientId),
    staleTime: 20_000,
  });
}

export function useSimulatePatient() {
  return useMutation({
    mutationFn: ({
      patientId,
      activeInterventionIds,
    }: {
      patientId: string;
      activeInterventionIds: string[];
    }) =>
      api.post<CockpitSimulationResult>(
        `/cockpit/patients/${encodeURIComponent(patientId)}/simulate`,
        { activeInterventionIds },
      ),
  });
}

export function useCommitPatientTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      patientId,
      payload,
    }: {
      patientId: string;
      payload: CockpitTodoCommitRequest;
    }) =>
      api.post<CockpitTodoCommitResponse>(
        `/cockpit/patients/${encodeURIComponent(patientId)}/commit-todo`,
        payload,
      ),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['cockpit', 'patient', vars.patientId] });
      void qc.invalidateQueries({ queryKey: ['cockpit', 'panel'] });
    },
  });
}

export function useSynthesizePatient() {
  return useMutation({
    mutationFn: (patientId: string) =>
      api.post<CockpitAiSynthesisResponse>(
        `/cockpit/patients/${encodeURIComponent(patientId)}/synthesis`,
        {},
      ),
  });
}
