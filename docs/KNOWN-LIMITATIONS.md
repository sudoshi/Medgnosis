# Medgnosis — Known Limitations & Enterprise Go-Live Boundaries

*Last updated: 2026-12-22*
*Master Tracker:* [`docs/superpowers/plans/2026-12-22-global-completion-checklist.md`](superpowers/plans/2026-12-22-global-completion-checklist.md)

This document summarizes known operational boundaries, external go-live gates (`EB-01`–`EB-14`), and clinical/regulatory posture for operators and pilot customers. All 42 in-code completion items (`GC-01`–`GC-42`) are implemented and verified; the items below depend on external vendor credentials, maintenance windows, or organizational compliance sign-off.

| Area | Current Posture | Gate / Workaround |
| :--- | :--- | :--- |
| **EHR Write-Back & Delegation** | Panel delegation persists real rows in `phm_edw.care_team_task` labeled *"Saved to Medgnosis worklist (not sent to EHR)"*. Live SuperNote `DocumentReference` / Transaction Bundle write-back activates once a SMART user-context write token is active for an onboarded EHR tenant; otherwise submissions commit cleanly to the local FHIR R4 Legal Health Record repository with downloadable `.json` export. | `EB-05` (Epic Showroom / Oracle Health credentials) |
| **Regulatory Reporting (QRDA / QPP)** | SQL-derived QRDA Cat I (with clinical data-element entries), QRDA Cat III, and QPP JSON pass local structural validation (`./scripts/qrda-validate.sh`, `./scripts/qpp-validate.sh`). Official CMS Cypress CVU+ (`QRDA_CVU_CAT1_CMD` / `QRDA_CVU_CAT3_CMD`) and QPP Sandbox (`QPP_VALIDATE_CMD`) checks are opt-in external hooks. | `EB-06` (External CVU+ / QPP sandbox run) |
| **Surveillance Event Feed** | MEWS/NEWS2 scoring engine and triage UI are live, but real-time admission/vital ingestion runs in simulator mode until a live HL7v2/ADT or FHIR Subscription feed is connected. | `EB-14` (Live ADT / payer partner feeds) |
| **Warehouse Screening & Immunization Lookback** | Extended hydrated EHR tables (`Immunization`, `CarePlan`, `Goal`, `CareTeam`, `MedicationDispense`, `MedicationAdministration`, `ServiceRequest`) are surfaced in Patient Cockpit (`EHR Clinical Data`). High-volume history lookups across `phm_edw.procedure_performed` (195M rows) and `phm_edw.immunization` (14.7M rows) await concurrent patient-leading indexes created during a scheduled maintenance window. | `EB-03` (Maintenance-window concurrent indexes) |
| **Multi-Clinician Org Panel Binding** | `resolveProviderId` operates inside the protected auth system; adding `app_users.provider_id` for distinct per-clinician panels within a single org requires protected auth-system approval. | `EB-01` (Auth schema policy sign-off) |
| **Probabilistic EMPI Auto-Attach** | SanteMPI Phase 1 calibration benchmark passes with 0% false auto-merge on twins/household near-misses; `MPI_ENABLED=false` remains default until live multi-source feeds are connected and domain weights validated on site data. | `EB-05`, `EB-13`, `EB-14` |
| **Automated Data Retention Purge** | Nightly retention sweeps (`dataRetention.ts`) run in safe **dry-run mode** (`RETENTION_PURGE_ENABLED=false`) by default, reporting candidate counts without deleting rows/files. `audit_log` rows are never auto-deleted. | `EB-09` (Compliance TTL sign-off) |
| **Production Alert Webhooks & Demo Cutover** | Nightly alert snapshots and deploy-failure webhooks activate once `EHR_SYNC_ALERT_WEBHOOK_URL` / `DEPLOY_ALERT_WEBHOOK_URL` are populated. Demo archetypes (`AETHERIS_DEMO_ARCHETYPES=true`) must be disabled before clinical patient go-live. | `EB-02`, `EB-07` |

## Cross-References
- [Admin Operator Guide](ADMIN-OPERATOR-GUIDE.md)
- [SQL Measure Governance Guide](SQL-MEASURE-GOVERNANCE.md)
- [Role & Permission Matrix](superpowers/runbooks/role-permission-matrix.md)
- [External Blocked Items](superpowers/EXTERNAL-BLOCKED-ITEMS.md)
