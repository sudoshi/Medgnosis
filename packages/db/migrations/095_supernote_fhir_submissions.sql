-- =============================================================================
-- Migration 095 — AI-Augmented SuperNote FHIR R4 Submissions
-- Stores auditable Legal Health Record (LHR) receipts and validated FHIR R4
-- clinical augmentation bundles (US Core DocumentReference + Composition +
-- GuidanceResponse + RequestGroup + CarePlan + Condition + DetectedIssue +
-- HL7 AI-Provenance) submitted from the re-imagined AI-Augmented SuperNote.
-- =============================================================================

CREATE TABLE IF NOT EXISTS phm_edw.supernote_fhir_submission (
  submission_id            UUID         PRIMARY KEY,
  note_id                  UUID         NOT NULL REFERENCES phm_edw.clinical_note(note_id),
  patient_id               INTEGER      NOT NULL REFERENCES phm_edw.patient(patient_id),
  author_user_id           UUID         NOT NULL REFERENCES public.app_users(id),
  ehr_tenant_id            BIGINT       NULL REFERENCES phm_edw.ehr_tenant(id),
  target_vendor            VARCHAR(40)  NOT NULL DEFAULT 'medgnosis_ehr',
  target_name              VARCHAR(200) NOT NULL DEFAULT 'Medgnosis FHIR R4 Repository',
  submission_mode          VARCHAR(32)  NOT NULL DEFAULT 'fhir_transaction_bundle'
                           CHECK (submission_mode IN ('document_reference', 'fhir_transaction_bundle', 'local_fhir_repository')),
  delivery_status          VARCHAR(32)  NOT NULL DEFAULT 'staged_local_fhir'
                           CHECK (delivery_status IN ('submitted_live', 'staged_local_fhir', 'failed', 'amended')),
  loinc_code               VARCHAR(20)  NOT NULL DEFAULT '51847-2',
  loinc_display            VARCHAR(120) NOT NULL DEFAULT 'Evaluation + Plan note',
  doc_status               VARCHAR(20)  NOT NULL DEFAULT 'final'
                           CHECK (doc_status IN ('preliminary', 'final', 'amended')),
  ai_augmented             BOOLEAN      NOT NULL DEFAULT FALSE,
  ai_model                 VARCHAR(120) NULL,
  ai_security_tag          VARCHAR(32)  NULL,
  layer4_status            VARCHAR(32)  NOT NULL DEFAULT 'passed',
  accepted_actions_count   INTEGER      NOT NULL DEFAULT 0,
  deferred_actions_count   INTEGER      NOT NULL DEFAULT 0,
  declined_actions_count   INTEGER      NOT NULL DEFAULT 0,
  coded_diagnoses_count    INTEGER      NOT NULL DEFAULT 0,
  external_document_ref_id VARCHAR(200) NULL,
  external_bundle_id       VARCHAR(200) NULL,
  fhir_resource_summary    JSONB        NOT NULL DEFAULT '[]'::jsonb,
  fhir_document_reference  JSONB        NOT NULL DEFAULT '{}'::jsonb,
  fhir_bundle              JSONB        NOT NULL DEFAULT '{}'::jsonb,
  clinician_attestation    JSONB        NOT NULL DEFAULT '{}'::jsonb,
  error_message            TEXT         NULL,
  submitted_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  created_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supernote_fhir_sub_patient
  ON phm_edw.supernote_fhir_submission (patient_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_supernote_fhir_sub_note
  ON phm_edw.supernote_fhir_submission (note_id);

CREATE INDEX IF NOT EXISTS idx_supernote_fhir_sub_tenant
  ON phm_edw.supernote_fhir_submission (ehr_tenant_id, submitted_at DESC)
  WHERE ehr_tenant_id IS NOT NULL;

COMMENT ON TABLE phm_edw.supernote_fhir_submission IS
  'Auditable FHIR R4 clinical augmentation submissions from the AI-Augmented SuperNote (US Core 7.0.0 DocumentReference + CPG-on-FHIR Transaction Bundle + HL7 AI-Provenance).';
