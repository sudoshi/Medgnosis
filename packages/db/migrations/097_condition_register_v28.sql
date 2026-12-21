-- =============================================================================
-- 097: CY2027 CMS-HCC V28 Reference, 81-Condition Register & Cost-Avoidance Model
-- Extends Medgnosis's CKD/Obesity Population Finder to all 81 primary-care-
-- addressable under-documented conditions across 8 clinical domains.
-- All revenue/inflation math derives from effective-dated payment assumptions
-- and BLS CPI-U Medical Care Services indices. Never auto-codes diagnoses:
-- every suspect requires face-to-face / video clinician MEAT documentation.
-- =============================================================================

-- ─── 1. Effective-dated MA / ACO REACH payment & inflation assumptions ───────
CREATE TABLE IF NOT EXISTS phm_edw.v28_payment_assumptions (
  assumption_id            SERIAL         PRIMARY KEY,
  payment_year             SMALLINT       NOT NULL UNIQUE,
  model_version            VARCHAR(32)    NOT NULL DEFAULT 'CMS-HCC 2024 (V28)',
  base_rate_pmpm           NUMERIC(10,2)  NOT NULL,
  normalization_factor     NUMERIC(8,4)   NOT NULL,
  coding_adjustment_pct    NUMERIC(6,4)   NOT NULL,
  enrollment_months        SMALLINT       NOT NULL DEFAULT 12,
  revenue_per_raf          NUMERIC(12,2)  NOT NULL,
  cpi_target_year          SMALLINT       NOT NULL DEFAULT 2026,
  cpi_target_label         VARCHAR(60)    NOT NULL DEFAULT 'H2 2025 proxy',
  cpi_target_index         NUMERIC(10,3)  NOT NULL,
  default_panel_size       INT            NOT NULL DEFAULT 10000,
  excludes_unlinked_cr     BOOLEAN        NOT NULL DEFAULT TRUE,
  excludes_audio_only      BOOLEAN        NOT NULL DEFAULT TRUE,
  source_note              TEXT,
  effective_date           DATE           NOT NULL DEFAULT DATE '2026-01-01',
  updated_date             TIMESTAMP      NOT NULL DEFAULT NOW()
);

-- ─── 2. BLS CPI-U Medical Care Services (CUUS0000SAM2, 1982-84 = 100) ────────
CREATE TABLE IF NOT EXISTS phm_edw.v28_cpi_index (
  cpi_year                 SMALLINT       PRIMARY KEY,
  h1_index                 NUMERIC(10,3)  NOT NULL,
  h2_index                 NUMERIC(10,3)  NOT NULL,
  annual_avg               NUMERIC(10,3)  NOT NULL,
  source                   VARCHAR(120)   NOT NULL DEFAULT 'BLS CUUS0000SAM2 via FRED'
);

-- ─── 3. CMS-HCC V28 CNA reference coefficients, hierarchies & interactions ───
CREATE TABLE IF NOT EXISTS phm_edw.v28_hcc_reference (
  hcc_code                 VARCHAR(40)    PRIMARY KEY,   -- e.g. '329', 'HF_KIDNEY_V28', 'D5'
  term_type                VARCHAR(20)    NOT NULL DEFAULT 'hcc'
    CHECK (term_type IN ('hcc', 'interaction', 'hcc_count', 'demographic')),
  label                    VARCHAR(255)   NOT NULL,
  coeff_cna                NUMERIC(8,4)   NOT NULL,
  hierarchy_group          VARCHAR(60)    NULL,
  hierarchy_rank           SMALLINT       NULL,          -- lower = higher priority (1 outranks 2)
  model_year               SMALLINT       NOT NULL DEFAULT 2027,
  updated_date             TIMESTAMP      NOT NULL DEFAULT NOW()
);

-- ─── 4. Verified literature & agency references (PubMed PMIDs + DOIs/URLs) ───
CREATE TABLE IF NOT EXISTS phm_edw.condition_reference (
  ref_id                   VARCHAR(40)    PRIMARY KEY,
  citation                 TEXT           NOT NULL,
  ref_type                 VARCHAR(80)    NOT NULL,
  pmid                     VARCHAR(24)    NULL,
  doi_or_url               TEXT           NULL,
  verified_via             VARCHAR(60)    NOT NULL DEFAULT 'PubMed',
  created_date             TIMESTAMP      NOT NULL DEFAULT NOW()
);

-- ─── 5. 81-Condition Under-Documentation Register ────────────────────────────
CREATE TABLE IF NOT EXISTS phm_edw.condition_register (
  condition_id             VARCHAR(16)    PRIMARY KEY,   -- RN-01 .. ON-10
  domain                   VARCHAR(60)    NOT NULL,
  condition_name           VARCHAR(255)   NOT NULL,
  suspect_signals          TEXT           NOT NULL,
  omop_pattern             TEXT           NOT NULL,
  why_missed               TEXT           NOT NULL,
  target_icd10             VARCHAR(120)   NOT NULL,
  target_icd10_prefixes    TEXT[]         NOT NULL DEFAULT '{}',
  primary_hcc              VARCHAR(20)    NULL REFERENCES phm_edw.v28_hcc_reference(hcc_code),
  override_incremental_raf NUMERIC(8,4)   NULL,
  hierarchy_notes          TEXT           NULL,
  other_levers             TEXT           NULL,
  intervention             TEXT           NOT NULL,
  key_evidence             TEXT           NOT NULL,
  evidence_strength        VARCHAR(60)    NOT NULL,
  modeled_outcome          VARCHAR(255)   NULL,
  nnt                      NUMERIC(8,2)   NULL,
  nnt_horizon_years        NUMERIC(6,2)   NULL,
  event_cost_source_usd    NUMERIC(12,2)  NULL,
  event_cost_year          SMALLINT       NULL,
  event_cost_scope         TEXT           NULL,
  annual_intervention_cost NUMERIC(12,2)  NULL,
  intervention_cost_basis  TEXT           NULL,
  compliance_caution       TEXT           NULL,
  oig_audit_risk           BOOLEAN        NOT NULL DEFAULT FALSE,
  requires_f2f_meat        BOOLEAN        NOT NULL DEFAULT TRUE,
  requires_pathology_conf  BOOLEAN        NOT NULL DEFAULT FALSE,
  non_mapping_correction   BOOLEAN        NOT NULL DEFAULT FALSE,
  -- Execution metadata for 4-Tier Detector Engine
  detector_tier            CHAR(1)        NOT NULL DEFAULT 'B'
    CHECK (detector_tier IN ('A', 'B', 'C', 'D')),
  detector_family          VARCHAR(40)    NOT NULL DEFAULT 'med_device_link',
  detector_config          JSONB          NOT NULL DEFAULT '{}'::jsonb,
  default_suspect_per_10k  NUMERIC(8,2)   NULL,
  default_confirm_pct      NUMERIC(5,4)   NOT NULL DEFAULT 0.40,
  default_treat_pct        NUMERIC(5,4)   NOT NULL DEFAULT 0.50,
  enabled                  BOOLEAN        NOT NULL DEFAULT TRUE,
  updated_date             TIMESTAMP      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_condition_register_domain
  ON phm_edw.condition_register (domain, detector_tier);

-- Join table: Condition <-> Verified References
CREATE TABLE IF NOT EXISTS phm_edw.condition_register_ref (
  condition_id             VARCHAR(16)    NOT NULL REFERENCES phm_edw.condition_register(condition_id) ON DELETE CASCADE,
  ref_id                   VARCHAR(40)    NOT NULL REFERENCES phm_edw.condition_reference(ref_id) ON DELETE CASCADE,
  PRIMARY KEY (condition_id, ref_id)
);

-- ─── 6. Extend population_finder_candidate additively (zero breaking change) ─
ALTER TABLE phm_edw.population_finder_candidate
  ADD COLUMN IF NOT EXISTS condition_id       VARCHAR(16)  NULL REFERENCES phm_edw.condition_register(condition_id),
  ADD COLUMN IF NOT EXISTS evidence_tier      VARCHAR(24)  NOT NULL DEFAULT 'lab_structured',
  ADD COLUMN IF NOT EXISTS source_provenance  JSONB        NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS incremental_raf    NUMERIC(8,4) NULL,
  ADD COLUMN IF NOT EXISTS compliance_flags   TEXT[]       NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_finder_condition_status
  ON phm_edw.population_finder_candidate (condition_id, status)
  WHERE condition_id IS NOT NULL;

COMMENT ON TABLE phm_edw.condition_register IS
  '81 under-documented primary-care conditions (CY2027 CMS-HCC V28, NNT x CPI cost-avoidance, PubMed refs & OIG/MEAT guardrails).';
