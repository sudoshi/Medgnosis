-- =============================================================================
-- Migration 100 — Nightly Per-Patient Care-Gap Trend Snapshots (GC-18 / D9)
-- Replaces synthetic Care Lists 6M sparklines with real nightly open-gap counts.
-- =============================================================================

CREATE TABLE IF NOT EXISTS phm_star.fact_patient_gap_snapshot (
  patient_id         INTEGER NOT NULL REFERENCES phm_edw.patient(patient_id),
  snapshot_date      DATE    NOT NULL DEFAULT CURRENT_DATE,
  open_gap_count     INTEGER NOT NULL DEFAULT 0,
  overdue_gap_count  INTEGER NOT NULL DEFAULT 0,
  in_progress_count  INTEGER NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (patient_id, snapshot_date)
);

CREATE INDEX IF NOT EXISTS idx_fact_patient_gap_snapshot_date
  ON phm_star.fact_patient_gap_snapshot (snapshot_date DESC);

COMMENT ON TABLE phm_star.fact_patient_gap_snapshot IS
  'Nightly per-patient open/overdue/in-progress care-gap counts powering real historical sparklines on Care Lists.';
