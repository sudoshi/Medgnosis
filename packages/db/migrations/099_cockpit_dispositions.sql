-- =============================================================================
-- Migration 099 — Persisted Cockpit Clinical Dispositions (GC-10 / D1)
-- Persists clinician Snooze 90d, Does Not Have, Dismiss, and CDS override
-- dispositions across reloads with expiry and audit traceability.
-- =============================================================================

CREATE TABLE IF NOT EXISTS phm_edw.cockpit_disposition (
  disposition_id   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id       INTEGER      NOT NULL REFERENCES phm_edw.patient(patient_id),
  item_ref         VARCHAR(160) NOT NULL,
  item_kind        VARCHAR(40)  NOT NULL DEFAULT 'opportunity'
                   CHECK (item_kind IN ('unlisted_condition', 'safety_hazard', 'prevention', 'intervention', 'opportunity')),
  action           VARCHAR(32)  NOT NULL
                   CHECK (action IN ('snoozed', 'does_not_have', 'dismissed', 'override')),
  reason           VARCHAR(500) NOT NULL DEFAULT '',
  user_id          UUID         NOT NULL REFERENCES public.app_users(id),
  expires_at       TIMESTAMPTZ  NULL,
  active_ind       CHAR(1)      NOT NULL DEFAULT 'Y' CHECK (active_ind IN ('Y', 'N')),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cockpit_disposition_active_item
  ON phm_edw.cockpit_disposition (patient_id, item_ref)
  WHERE active_ind = 'Y';

CREATE INDEX IF NOT EXISTS idx_cockpit_disposition_patient_active
  ON phm_edw.cockpit_disposition (patient_id, active_ind, expires_at);

COMMENT ON TABLE phm_edw.cockpit_disposition IS
  'Persisted clinician dispositions (Snooze, Does Not Have, Dismiss, CDS Override) from the Aetheris Patient Cockpit.';
