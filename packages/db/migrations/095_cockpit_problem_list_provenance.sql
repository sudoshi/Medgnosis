-- =============================================================================
-- Migration 095 — Provenance for problem-list entries committed from the
-- Aetheris patient cockpit.
--
-- The cockpit commit writes phm_edw.condition_diagnosis rows from conditions the
-- server itself derived (unlisted-condition detection). This side table records
-- who accepted each one, from which derived finding, and on what evidence, so a
-- cockpit-sourced diagnosis is distinguishable from EHR-sourced history and can
-- be reviewed or reversed. Additive only; the EDW table is not altered.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.cockpit_problem_list_provenance (
  id                       BIGSERIAL PRIMARY KEY,
  condition_diagnosis_id   INTEGER NOT NULL
                           REFERENCES phm_edw.condition_diagnosis(condition_diagnosis_id),
  patient_id               INTEGER NOT NULL,
  source                   TEXT NOT NULL DEFAULT 'aetheris_cockpit',
  derived_condition_id     TEXT NOT NULL,
  icd10_code               TEXT NOT NULL,
  snomed_code              TEXT,
  confidence               NUMERIC(5, 2),
  evidence_tags            JSONB NOT NULL DEFAULT '[]'::jsonb,
  guideline                TEXT,
  entered_by_user_id       UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  entered_by_provider_id   INTEGER,
  audit_id                 UUID NOT NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cockpit_pl_provenance_patient
  ON public.cockpit_problem_list_provenance (patient_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cockpit_pl_provenance_diagnosis
  ON public.cockpit_problem_list_provenance (condition_diagnosis_id);

COMMENT ON TABLE public.cockpit_problem_list_provenance IS
  'Who accepted a cockpit-derived unlisted condition onto the problem list, from which finding and evidence. Not sent to any EHR.';
