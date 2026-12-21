-- =============================================================================
-- Migration 096 — Drop the legacy phm_edw.fhir_endpoint registry.
--
-- Migration 028 created this table and seeded three illustrative endpoints
-- (Memorial Hermann, Geisinger, Cleveland Clinic) that were never real
-- connections. EHR integration runs entirely through public.ehr_tenant and its
-- client registrations; the /admin/fhir-endpoints API and the "Legacy FHIR
-- Probes" admin screen were retired in Phase B. Nothing references the table
-- (no foreign keys, views or materialized views).
--
-- Owner approved dropping the table and its seeded rows on 2026-12-20.
-- =============================================================================

DROP TABLE IF EXISTS phm_edw.fhir_endpoint;
