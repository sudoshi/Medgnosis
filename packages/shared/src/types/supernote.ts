// =============================================================================
// @medgnosis/shared — AI-Augmented EBM SuperNote & FHIR Submission Contracts
// =============================================================================

export type SuperNoteEbmDomain =
  | 'safety_reconciliation'
  | 'diagnosis_deobfuscation'
  | 'gdmt_therapy'
  | 'preventive_care_gap'
  | 'chronic_management';

export type SuperNoteActionPriority = 'critical' | 'high' | 'moderate' | 'routine';

export type SuperNoteActionDisposition = 'accept' | 'defer' | 'decline';

export type SuperNoteOverrideReason =
  | 'clinical_contraindication'
  | 'patient_declined'
  | 'addressed_externally'
  | 'inaccurate_chart_data'
  | 'benefit_outweighs_risk'
  | 'deferred_next_visit';

export type SuperNoteFhirResourceTarget =
  | 'DetectedIssue'
  | 'Condition'
  | 'MedicationRequest'
  | 'ServiceRequest'
  | 'CarePlan';

export type SuperNoteLoincCode = '51847-2' | '11506-3' | '11488-4' | '18776-5';

export type SuperNoteDocStatus = 'preliminary' | 'final';

export type SuperNoteSubmissionMode =
  | 'document_reference'
  | 'fhir_transaction_bundle';

export type SuperNoteDeliveryStatus =
  | 'submitted_live'
  | 'staged_local_fhir'
  | 'failed'
  | 'amended';

export interface SuperNoteEvidenceGrade {
  authority: string;
  year: number;
  grade: string;
  strength: 'strong' | 'conditional' | 'safety_mandate';
  quality: 'high' | 'moderate' | 'low';
  citation: string;
}

export interface SuperNoteEbmAction {
  actionId: string;
  domain: SuperNoteEbmDomain;
  priority: SuperNoteActionPriority;
  title: string;
  clinicalRationale: string;
  recommendedOrder: string;
  defaultPlanText: string;
  icd10Code?: string;
  snomedCode?: string;
  loincCode?: string;
  hccTag?: string;
  organSystem: string;
  ownerRole: string;
  evidence: SuperNoteEvidenceGrade;
  /** FDA §3060 Criterion 4: explicit raw values/dates/quote spans backing this action */
  patientBasis: string[];
  projectedImpact?: string;
  safetyCheck: {
    status: 'clear' | 'caution' | 'contraindicated';
    detail: string;
  };
  fhirResourceTarget: SuperNoteFhirResourceTarget;
  defaultDisposition: SuperNoteActionDisposition;
  sourceCockpitId?: string;
}

export interface SuperNoteCockpitTelemetry {
  mrn: string;
  ckmStage: string;
  leverageScore: number;
  prevent10YrPct: number;
  preventAscvd10YrPct: number;
  preventHf10YrPct: number;
  kdigoCode: string | null;
  kdigoRisk: string | null;
  ckdEpiEgfr: number | null;
  egfrSlope: number | null;
  fib4: number | null;
  cha2ds2Vasc: number | null;
  bpDisplay: string | null;
  sbp: number | null;
  dbp: number | null;
  bmi: number | null;
  safetyHazardCount: number;
  unlistedConditionCount: number;
  openCareGapCount: number;
  layer4ChecksRun: number;
  layer4Status: 'passed' | 'repaired' | 'vetoed' | 'fallback_deterministic';
  fdaPosture: string;
}

export interface SuperNoteAiAugmentationState {
  available: boolean;
  provider: string;
  model: string;
  usedLlm: boolean;
  status: 'idle' | 'verified_llm' | 'vetoed_fallback' | 'deterministic_only';
  aiSecurityTag: 'AIAST' | null;
  executiveNarrative: string;
  clinicalTradeoffs: string[];
  actionRationales: Record<string, string>;
  patientAvs: string;
  generatedAt: string | null;
  latencyMs: number | null;
  layer4Verification: {
    status: 'passed' | 'repaired' | 'vetoed';
    checksRun: number;
    vetoReasons: string[];
  };
}

export interface SuperNoteFhirTargetOption {
  id: string;
  ehrTenantId: number | null;
  vendor: 'epic' | 'oracle_cerner' | 'hapi' | 'smart_generic' | 'medgnosis_ehr';
  name: string;
  environment: 'sandbox' | 'staging' | 'production' | 'local';
  status: string;
  fhirBaseUrl: string;
  hasLiveToken: boolean;
  supportedModes: SuperNoteSubmissionMode[];
  contentType: 'text/plain' | 'text/html';
  allowedDocStatuses: SuperNoteDocStatus[];
  vendorNotes: string;
}

export interface SuperNoteFhirResourceSummaryItem {
  resourceType: string;
  count: number;
  profile: string;
  purpose: string;
  ids?: string[];
}

export interface SuperNoteFhirSubmissionReceipt {
  submissionId: string;
  noteId: string;
  patientId: number;
  targetVendor: string;
  targetName: string;
  submissionMode: SuperNoteSubmissionMode | 'local_fhir_repository';
  deliveryStatus: SuperNoteDeliveryStatus;
  loincCode: string;
  loincDisplay: string;
  docStatus: SuperNoteDocStatus | 'amended';
  aiAugmented: boolean;
  aiModel: string | null;
  aiSecurityTag: 'AIAST' | null;
  layer4Status: string;
  acceptedActionsCount: number;
  deferredActionsCount: number;
  declinedActionsCount: number;
  codedDiagnosesCount: number;
  externalDocumentRefId: string | null;
  externalBundleId: string | null;
  fhirResourceSummary: SuperNoteFhirResourceSummaryItem[];
  attestedBy: string;
  attestedAt: string;
  submittedAt: string;
  errorMessage?: string | null;
  amendedAt?: string | null;
  amendedBy?: string | null;
  amendmentReason?: string | null;
  amendmentAddendum?: string | null;
}

export interface SuperNoteFhirReadiness {
  defaultLoincCode: SuperNoteLoincCode;
  supportedDocumentTypes: Array<{
    code: SuperNoteLoincCode;
    display: string;
    description: string;
  }>;
  profiles: {
    documentReference: string;
    carePlan: string;
    condition: string;
    provenance: string;
    aiProvenance: string;
    aiSecuritySystem: string;
    aiSecurityCode: 'AIAST';
  };
  targets: SuperNoteFhirTargetOption[];
  hti1DsiPosture: {
    classification: 'evidence_based_and_ai_assisted_dsi';
    fdaPosture: string;
    requiresClinicianAttestation: true;
    autonomousOrderingPermitted: false;
  };
}

export interface SuperNoteCuratedActionInput {
  actionId: string;
  domain: SuperNoteEbmDomain;
  priority: SuperNoteActionPriority;
  title: string;
  disposition: SuperNoteActionDisposition;
  planText?: string;
  overrideReason?: SuperNoteOverrideReason;
  overrideNote?: string;
  icd10Code?: string;
  snomedCode?: string;
  loincCode?: string;
  diagnosisName?: string;
  hccTag?: string;
  recommendedOrder?: string;
  ownerRole?: string;
  authority?: string;
  evidenceGrade?: string;
  fhirResourceTarget?: SuperNoteFhirResourceTarget;
}
