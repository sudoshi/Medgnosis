-- ============================================================================
-- AETHERIS Clinical Intelligence Engine — Canonical PostgreSQL 17 Schema
-- Extensions: TimescaleDB (36-month longitudinal labs/vitals) + pgvector (RAG)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Empaneled Patient Registry
CREATE TABLE IF NOT EXISTS patients (
    patient_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_fhir_id      TEXT NOT NULL UNIQUE,
    ehr_source            TEXT NOT NULL DEFAULT 'hapi_local',
    panel_provider_id     TEXT NOT NULL,
    mrn                   TEXT NOT NULL,
    full_name             TEXT NOT NULL,
    birth_date            DATE NOT NULL,
    sex_at_birth          CHAR(1) NOT NULL CHECK (sex_at_birth IN ('M', 'F')),
    next_visit_at         TIMESTAMPTZ,
    last_visit_at         TIMESTAMPTZ,
    fhir_watermark        TIMESTAMPTZ NOT NULL DEFAULT now(),
    state_hash            TEXT NOT NULL,
    updated_at            TIMESTAMPTZ DEFAULT now()
);

-- 2. Normalized Longitudinal Observations (TimescaleDB Hypertable)
CREATE TABLE IF NOT EXISTS clinical_observations (
    observed_at           TIMESTAMPTZ NOT NULL,
    patient_id            UUID NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
    canonical_code        TEXT NOT NULL,
    analyte_key           TEXT NOT NULL,
    organ_panel           TEXT NOT NULL,
    numeric_value         DOUBLE PRECISION NOT NULL,
    unit_ucum             TEXT NOT NULL,
    ref_low               DOUBLE PRECISION,
    ref_high              DOUBLE PRECISION,
    z_ref_score           DOUBLE PRECISION,
    source_fhir_ref       TEXT NOT NULL,
    provenance_origin     TEXT NOT NULL DEFAULT 'ehr_structured',
    PRIMARY KEY (patient_id, analyte_key, observed_at, source_fhir_ref)
);
SELECT create_hypertable('clinical_observations', 'observed_at', if_not_exists => TRUE);

-- 3. MedGemma 2 E4B Extracted Clinical Facts (Verbatim Span Provenance)
CREATE TABLE IF NOT EXISTS extracted_clinical_facts (
    fact_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id            UUID NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
    fact_category         TEXT NOT NULL,
    normalized_code       TEXT,
    structured_payload    JSONB NOT NULL,
    confidence            DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    source_document_ref   TEXT NOT NULL,
    quote_span            TEXT NOT NULL,
    char_start            INTEGER NOT NULL,
    char_end              INTEGER NOT NULL,
    model_version         TEXT NOT NULL,
    clinician_status      TEXT NOT NULL DEFAULT 'unreviewed',
    extracted_at          TIMESTAMPTZ DEFAULT now()
);

-- 4. Deterministic Clinical Evaluation Snapshot (Layer 2 Output)
CREATE TABLE IF NOT EXISTS clinical_evaluations (
    evaluation_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id            UUID NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
    state_hash            TEXT NOT NULL,
    guideline_bundle_ver  TEXT NOT NULL,
    leverage_score        SMALLINT NOT NULL,
    velocity_score        SMALLINT NOT NULL,
    modifiable_score      SMALLINT NOT NULL,
    prevent_10yr_cvd      DOUBLE PRECISION,
    prevent_30yr_cvd      DOUBLE PRECISION,
    kdigo_stage           TEXT,
    fib4_score            DOUBLE PRECISION,
    egfr_annual_slope     DOUBLE PRECISION,
    unlisted_conditions   JSONB NOT NULL,
    active_harm_clusters  JSONB NOT NULL,
    prevention_gaps       JSONB NOT NULL,
    derived_indices       JSONB NOT NULL,
    evaluated_at          TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_eval_leverage ON clinical_evaluations (leverage_score DESC);
CREATE INDEX IF NOT EXISTS idx_eval_patient_latest ON clinical_evaluations (patient_id, evaluated_at DESC);

-- 5. Verified MedGemma 2 Clinical Synthesis Cache (Layer 3 + Layer 4 Output)
CREATE TABLE IF NOT EXISTS verified_syntheses (
    synthesis_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id            UUID NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,
    evaluation_id         UUID NOT NULL REFERENCES clinical_evaluations(evaluation_id) ON DELETE CASCADE,
    model_version         TEXT NOT NULL,
    guideline_rag_ver     TEXT NOT NULL,
    organ_differentials   JSONB NOT NULL,
    tradeoff_notes        JSONB NOT NULL,
    ap_synthesis_struct   JSONB NOT NULL,
    patient_avs_text      TEXT NOT NULL,
    verification_status   TEXT NOT NULL,
    verification_report   JSONB NOT NULL,
    created_at            TIMESTAMPTZ DEFAULT now()
);

-- 6. Versioned Guideline Knowledge RAG Chunks (pgvector)
CREATE TABLE IF NOT EXISTS guideline_chunks (
    chunk_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    guideline_id          TEXT NOT NULL,
    authority             TEXT NOT NULL,
    grade_class           TEXT NOT NULL,
    effective_version     TEXT NOT NULL,
    content               TEXT NOT NULL,
    source_url            TEXT,
    embedding             vector(768),
    created_at            TIMESTAMPTZ DEFAULT now()
);

-- 7. Append-Only Immutable HIPAA & Clinical Provenance Audit Ledger
CREATE TABLE IF NOT EXISTS clinical_audit_ledger (
    audit_id              BIGSERIAL PRIMARY KEY,
    occurred_at           TIMESTAMPTZ DEFAULT now(),
    actor_user_id         TEXT NOT NULL,
    actor_role            TEXT NOT NULL,
    patient_id            UUID,
    action_type           TEXT NOT NULL,
    payload_digest        TEXT NOT NULL,
    fhir_transaction_id   TEXT,
    details               JSONB NOT NULL
);
