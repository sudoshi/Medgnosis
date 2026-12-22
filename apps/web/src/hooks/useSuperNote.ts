// =============================================================================
// Medgnosis Web — AI-Augmented EBM SuperNote & FHIR EHR Submission hooks
// =============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  SuperNoteAiAugmentationState,
  SuperNoteAugmentRequest,
  SuperNoteCockpitTelemetry,
  SuperNoteEbmAction,
  SuperNoteFhirReadiness,
  SuperNoteFhirSubmissionReceipt,
  SuperNoteFhirSubmitRequest,
} from '@medgnosis/shared';
import { api } from '../services/api.js';
import { useAuthStore } from '../stores/auth.js';

export interface ApScaffoldEntry {
  icd10_code: string;
  diagnosis_name: string;
  organ_system: string;
  ontology_id: number | null;
  generate_plan: boolean;
  previous_plan: string | null;
  current_plan: string;
}

export interface AssembledSuperNote {
  patient: {
    patient_id: number;
    first_name: string;
    last_name: string;
    age: number;
    gender: string;
    mrn?: string;
  };
  last_seen: string | null;
  brief_history: string;
  whats_due: string;
  problems_by_system: {
    organ_system: string;
    problems: { icd10_code: string; dx_name: string; disease_process?: string | null }[];
  }[];
  interval_events: { kind: string; event_date: string; detail: string | null; reason: string | null }[];
  care_gaps: {
    care_gap_id: number;
    measure_name: string;
    due_date: string | null;
    gap_priority: string | null;
  }[];
  lab_review: { observation_code: string; value_numeric: string | null; observed_date: string }[];
  assessment_plan: ApScaffoldEntry[];
  cockpit_telemetry?: SuperNoteCockpitTelemetry | null;
  ebm_actions?: SuperNoteEbmAction[];
  executive_synthesis?: string;
  patient_avs?: string;
  ai_augmentation?: SuperNoteAiAugmentationState;
  fhir_readiness?: SuperNoteFhirReadiness;
  prior_submissions?: SuperNoteFhirSubmissionReceipt[];
}

export function useSuperNote(patientId: string | undefined) {
  return useQuery({
    queryKey: ['supernote', patientId],
    queryFn: () => api.get<AssembledSuperNote>(`/supernote/${patientId}`),
    enabled: !!patientId,
  });
}

export function useAugmentSuperNote(patientId: string | undefined) {
  return useMutation({
    mutationFn: (body: Partial<SuperNoteAugmentRequest> = { include_patient_avs: true }) =>
      api.post<SuperNoteAiAugmentationState>(`/supernote/${patientId}/augment`, body),
  });
}

export function useSubmitSuperNoteFhir(patientId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SuperNoteFhirSubmitRequest) =>
      api.post<SuperNoteFhirSubmissionReceipt>(`/supernote/${patientId}/submit-fhir`, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['supernote', patientId] });
      void queryClient.invalidateQueries({ queryKey: ['cockpit', 'patient', patientId] });
    },
  });
}

export function useAmendSuperNote(patientId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      submissionId,
      reason,
      addendum,
      attested,
    }: {
      submissionId: string;
      reason: string;
      addendum?: string;
      attested: true;
    }) =>
      api.post<SuperNoteFhirSubmissionReceipt>(
        `/supernote/${patientId}/submissions/${submissionId}/amend`,
        { reason, addendum: addendum || undefined, attested },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['supernote', patientId] });
    },
  });
}

export interface FinalizeApEntry {
  icd10_code: string;
  diagnosis_name?: string;
  plan: string;
}

export function useFinalizeSuperNote(patientId: string | undefined) {
  return useMutation({
    mutationFn: (body: { chief_complaint?: string; ap: FinalizeApEntry[] }) =>
      api.post<{ note_id: string; coded: number }>(`/supernote/${patientId}/finalize`, body),
  });
}

/** Explicit interoperability export download (keeps clinician UI free of raw FHIR JSON). */
export async function downloadSuperNoteFhirArtifact(
  patientId: string | number,
  submissionId: string,
  format: 'bundle' | 'document_reference' = 'bundle',
): Promise<void> {
  const token = useAuthStore.getState().tokens?.access_token;
  const res = await fetch(
    `/api/v1/supernote/${patientId}/submissions/${submissionId}/bundle?format=${format}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  );
  if (!res.ok) {
    throw new Error(`FHIR artifact download failed (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `medgnosis-supernote-${submissionId}-${format}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const LAB_LABELS: Record<string, string> = {
  '4548-4': 'HbA1c',
  '18262-6': 'LDL',
  '33914-3': 'eGFR',
  '38483-4': 'Creatinine',
  '6298-4': 'Potassium',
  '2947-0': 'Sodium',
  '2339-0': 'Glucose',
  '6299-2': 'BUN',
};

export function labLabel(code: string): string {
  return LAB_LABELS[code] ?? code;
}
