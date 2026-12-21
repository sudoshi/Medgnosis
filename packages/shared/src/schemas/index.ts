// =============================================================================
// Medgnosis — Zod Validation Schemas
// Runtime validation for API requests shared between client and server
// =============================================================================

import { z } from 'zod';

// ---------------------------------------------------------------------------
// Auth schemas
// ---------------------------------------------------------------------------

export const loginRequestSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const registerRequestSchema = z.object({
  email: z.string().email('Invalid email address'),
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  phone: z.string().max(20).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
});

export const passwordResetConfirmSchema = z.object({
  token: z.string().trim().min(16, 'Reset token is required').max(256),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const mfaCodeSchema = z.string().trim().regex(
  /^(\d{6}|MG-[A-Z2-7]{8}-[A-Z2-7]{8})$/i,
  'Enter a 6-digit authenticator code or recovery code',
);

export const mfaSetupConfirmSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'MFA code must be 6 digits'),
});

export const mfaVerifySchema = z.object({
  code: mfaCodeSchema,
  mfa_token: z.string().trim().min(16, 'MFA token is required').max(2048),
});

export const mfaDisableSchema = z.object({
  code: mfaCodeSchema,
});

// ---------------------------------------------------------------------------
// Patient schemas
// ---------------------------------------------------------------------------

export const patientSearchSchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  per_page: z.coerce.number().int().positive().max(100).default(25),
  sort_by: z.enum(['name', 'mrn', 'risk_score', 'last_encounter']).default('name'),
  sort_order: z.enum(['asc', 'desc']).default('asc'),
  risk_level: z.enum(['low', 'medium', 'moderate', 'high', 'critical']).optional(),
  measure: z.string().min(1).max(100).optional(),
  cohort: z.enum(['eligible', 'compliant', 'noncompliant']).optional(),
});

export const patientCreateSchema = z.object({
  first_name: z.string().min(1).max(100),
  last_name: z.string().min(1).max(100),
  mrn: z.string().min(1).max(50),
  date_of_birth: z.string().date(),
  gender: z.string().min(1).max(20),
  email: z.string().email().optional(),
  phone: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Care gap schemas
// ---------------------------------------------------------------------------

export const careGapUpdateSchema = z.object({
  status: z.enum([
    'open', 'closed', 'resolved', 'in_progress',
    'met', 'not_met', 'overdue', 'due_soon', 'due', 'ongoing', 'na', 'at_risk',
  ]),
  notes: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Alert schemas
// ---------------------------------------------------------------------------

export const alertAcknowledgeSchema = z.object({
  alert_id: z.string().uuid(),
  notes: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Measure filter schema
// ---------------------------------------------------------------------------

export const measureFilterSchema = z.object({
  domain: z.enum(['preventive', 'chronic', 'acute', 'safety']).optional(),
  type: z.enum(['process', 'outcome', 'structural']).optional(),
  search: z.string().optional(),
  status: z.enum(['active', 'draft', 'retired']).optional(),
});

// ---------------------------------------------------------------------------
// Clinical note schemas
// ---------------------------------------------------------------------------

export const clinicalNoteCreateSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  visit_type: z.enum(['initial', 'followup', 'procedure', 'telehealth']).default('followup'),
  encounter_id: z.coerce.number().int().positive().optional(),
  chief_complaint: z.string().optional(),
});

export const clinicalNoteUpdateSchema = z.object({
  chief_complaint: z.string().optional(),
  subjective: z.string().optional(),
  objective: z.string().optional(),
  assessment: z.string().optional(),
  plan_text: z.string().optional(),
  visit_type: z.enum(['initial', 'followup', 'procedure', 'telehealth']).optional(),
});

export const scribeRequestSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  visit_type: z.enum(['initial', 'followup', 'procedure', 'telehealth']).default('followup'),
  sections: z.array(z.enum(['subjective', 'objective', 'assessment', 'plan_text'])).min(1),
  chief_complaint: z.string().optional(),
  existing_content: z.record(z.string()).optional(),
});

// ---------------------------------------------------------------------------
// Order placement schemas
// ---------------------------------------------------------------------------

export const placeOrderSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  care_gap_id: z.coerce.number().int().positive(),
  order_set_item_id: z.coerce.number().int().positive(),
  priority: z.enum(['stat', 'urgent', 'routine']).default('routine'),
  instructions: z.string().max(1000).optional(),
});

export const placeOrderBatchSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  priority: z.enum(['stat', 'urgent', 'routine']).default('routine'),
  orders: z.array(z.object({
    care_gap_id: z.coerce.number().int().positive(),
    order_set_item_id: z.coerce.number().int().positive(),
  })).min(1).max(50),
});

// ---------------------------------------------------------------------------
// Problem-list curation + population finder schemas (CDS parity Phase 2)
// ---------------------------------------------------------------------------

const addActionSchema = z.object({
  type: z.literal('add'),
  patient_id: z.coerce.number().int().positive(),
  icd10_code: z.string().min(1).max(20),
  problem_name: z.string().min(1).max(255),
  ontology_id: z.coerce.number().int().positive().optional(),
  provenance: z.string().max(40).optional(),
});
const resolveActionSchema = z.object({
  type: z.literal('resolve'),
  patient_id: z.coerce.number().int().positive(),
  problem_id: z.coerce.number().int().positive(),
});
const restageActionSchema = z.object({
  type: z.literal('restage'),
  patient_id: z.coerce.number().int().positive(),
  old_problem_id: z.coerce.number().int().positive(),
  icd10_code: z.string().min(1).max(20),
  problem_name: z.string().min(1).max(255),
  ontology_id: z.coerce.number().int().positive().optional(),
});

export const bulkProblemActionSchema = z.object({
  actions: z
    .array(z.discriminatedUnion('type', [addActionSchema, resolveActionSchema, restageActionSchema]))
    .min(1)
    .max(500),
});

export const finderDismissSchema = z.object({
  reason: z.enum(['does_not_have', 'snooze']),
});

// Close the Loop — resolve an open loop with a documented disposition
export const loopResolveSchema = z.object({
  closure_type: z.enum(['appropriate_care', 'refused', 'unable_to_reach', 'reviewed']),
  note: z.string().max(1000).optional(),
});

// Auto-Orders — enroll a patient in a protocol (pending co-sign)
export const protocolEnrollSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  protocol_id: z.coerce.number().int().positive(),
});

// AMP — record an outreach disposition (declined is a counted outcome)
export const ampDispositionSchema = z.object({
  disposition: z.enum(['labs_completed', 'procedure', 'reminder', 'declined', 'education', 'referral']),
  note: z.string().max(1000).optional(),
});

// SuperNote — finalize the note, coding the A&P diagnoses (legacy-compatible)
export const superNoteFinalizeSchema = z.object({
  chief_complaint: z.string().max(500).optional(),
  ap: z
    .array(z.object({
      icd10_code: z.string().min(1).max(20),
      diagnosis_name: z.string().max(255).optional(),
      plan: z.string().max(2000),
    }))
    .min(1)
    .max(50),
});

// AI-Augmented SuperNote — on-demand grounded AI clinical synthesis (Layer 4 verified)
export const superNoteAugmentSchema = z.object({
  focus_action_ids: z.array(z.string().min(1).max(120)).max(40).optional(),
  clinician_context: z.string().max(2000).optional(),
  include_patient_avs: z.boolean().optional().default(true),
});

const superNoteCuratedActionSchema = z.object({
  actionId: z.string().min(1).max(120),
  domain: z.enum([
    'safety_reconciliation',
    'diagnosis_deobfuscation',
    'gdmt_therapy',
    'preventive_care_gap',
    'chronic_management',
  ]),
  priority: z.enum(['critical', 'high', 'moderate', 'routine']),
  title: z.string().min(1).max(300),
  disposition: z.enum(['accept', 'defer', 'decline']),
  planText: z.string().max(2000).optional(),
  overrideReason: z
    .enum([
      'clinical_contraindication',
      'patient_declined',
      'addressed_externally',
      'inaccurate_chart_data',
      'benefit_outweighs_risk',
      'deferred_next_visit',
    ])
    .optional(),
  overrideNote: z.string().max(500).optional(),
  icd10Code: z.string().max(20).optional(),
  snomedCode: z.string().max(40).optional(),
  loincCode: z.string().max(40).optional(),
  diagnosisName: z.string().max(255).optional(),
  hccTag: z.string().max(40).optional(),
  recommendedOrder: z.string().max(500).optional(),
  ownerRole: z.string().max(80).optional(),
  authority: z.string().max(120).optional(),
  evidenceGrade: z.string().max(80).optional(),
  fhirResourceTarget: z
    .enum(['DetectedIssue', 'Condition', 'MedicationRequest', 'ServiceRequest', 'CarePlan'])
    .optional(),
});

// AI-Augmented SuperNote — clinician-attested FHIR R4 submission to EHR
export const superNoteFhirSubmitSchema = z.object({
  chief_complaint: z.string().max(500).optional(),
  executive_synthesis: z.string().min(10).max(8000),
  patient_avs: z.string().max(6000).optional(),
  include_patient_avs: z.boolean().optional().default(true),
  curated_actions: z.array(superNoteCuratedActionSchema).min(1).max(60),
  ap: z
    .array(z.object({
      icd10_code: z.string().min(1).max(20),
      diagnosis_name: z.string().max(255).optional(),
      plan: z.string().max(2000),
    }))
    .max(50)
    .optional()
    .default([]),
  loinc_code: z.enum(['51847-2', '11506-3', '11488-4', '18776-5']).default('51847-2'),
  doc_status: z.enum(['preliminary', 'final']).default('final'),
  submission_mode: z
    .enum(['document_reference', 'fhir_transaction_bundle'])
    .default('fhir_transaction_bundle'),
  ehr_tenant_id: z.coerce.number().int().positive().nullable().optional(),
  encounter_ref: z.string().max(120).optional(),
  ai_augmented: z.boolean().default(false),
  ai_model: z.string().max(120).nullable().optional(),
  attested: z.literal(true, {
    errorMap: () => ({ message: 'Explicit clinician attestation is required before FHIR submission.' }),
  }),
  attestation_statement: z.string().min(10).max(1000),
  reviewed_safety_hazards: z.boolean().default(true),
  reviewed_ai_content: z.boolean().default(true),
});

// Cohort Manager — create a cohort definition
export const cohortCreateSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  criteria: z.object({
    conditions: z.array(z.string().max(20)).max(40).optional(),
    flags: z.array(z.string().max(60)).max(20).optional(),
  }),
});

// Cohort Manager — closed-loop message specialist → PCP
export const cohortMessageSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  to_provider_id: z.coerce.number().int().positive().optional(),
  subject: z.string().min(1).max(200),
  body: z.string().max(2000).optional(),
  required_disposition: z.string().max(80).optional(),
});

// ---------------------------------------------------------------------------
// Infer types from schemas
// ---------------------------------------------------------------------------

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordSchema>;
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>;
export type PasswordResetConfirmRequest = z.infer<typeof passwordResetConfirmSchema>;
export type MfaSetupConfirmRequest = z.infer<typeof mfaSetupConfirmSchema>;
export type MfaVerifyRequest = z.infer<typeof mfaVerifySchema>;
export type MfaDisableRequest = z.infer<typeof mfaDisableSchema>;
export type PatientSearchParams = z.infer<typeof patientSearchSchema>;
export type PatientCreateRequest = z.infer<typeof patientCreateSchema>;
export type CareGapUpdateRequest = z.infer<typeof careGapUpdateSchema>;
export type AlertAcknowledgeRequest = z.infer<typeof alertAcknowledgeSchema>;
export type MeasureFilterParams = z.infer<typeof measureFilterSchema>;
export type ClinicalNoteCreateRequest = z.infer<typeof clinicalNoteCreateSchema>;
export type ClinicalNoteUpdateRequest = z.infer<typeof clinicalNoteUpdateSchema>;
export type ScribeRequest = z.infer<typeof scribeRequestSchema>;
export type PlaceOrderRequest = z.infer<typeof placeOrderSchema>;
export type PlaceOrderBatchRequest = z.infer<typeof placeOrderBatchSchema>;
export type BulkProblemActionRequest = z.infer<typeof bulkProblemActionSchema>;
export type FinderDismissRequest = z.infer<typeof finderDismissSchema>;
export type LoopResolveRequest = z.infer<typeof loopResolveSchema>;
export type ProtocolEnrollRequest = z.infer<typeof protocolEnrollSchema>;
export type AmpDispositionRequest = z.infer<typeof ampDispositionSchema>;
export type SuperNoteFinalizeRequest = z.infer<typeof superNoteFinalizeSchema>;
export type SuperNoteAugmentRequest = z.infer<typeof superNoteAugmentSchema>;
export type SuperNoteFhirSubmitRequest = z.infer<typeof superNoteFhirSubmitSchema>;
export type CohortCreateRequest = z.infer<typeof cohortCreateSchema>;
export type CohortMessageRequest = z.infer<typeof cohortMessageSchema>;
