# External-Blocked Enterprise Go-Live Items

Created: 2026-06-26 · Updated: 2026-12-22
Master Tracker: `docs/superpowers/plans/2026-12-22-global-completion-checklist.md`
Step-by-Step Instructions: `docs/OWNER-GOLIVE-ACTION-GUIDE.md`

This document inventories the **14 external, clinical-governance, vendor, and infrastructure gates (`EB-01`–`EB-14`)** that **cannot be completed by code changes alone**. All **42/42 in-code engineering items (`GC-01`–`GC-42`)** are built, verified, and merged on `main`; **`EB-01`** (owner-authorized `app_users.provider_id` binding) and **`EB-04`** (clinical sign-off on AHA PREVENT 2024 and authoritative eGFR unification) were completed on 2026-12-22, leaving **12 external/organizational go-live gates**.

> **Retired Historical Blocker (2026-12-20):** Historical item #3 (**CMS122 CQL promotion / semantic-drift sign-off**) is **permanently retired**. SQL star-schema evaluation (`fact_measure_result.source = 'sql_bundle'`) is the sole quality-measure evaluator; CQL, QDM bridge, and semantic-drift review were removed on 2026-12-20. See `docs/SQL-MEASURE-GOVERNANCE.md`.

---

## Summary Table (`EB-01`–`EB-14`)

| ID | Gate | Status | In-Repo Seam Ready Today | External Action Required |
| :--- | :--- | :---: | :--- | :--- |
| **`EB-01`** | Provider identity binding (`app_users.provider_id`) | **Completed (2026-12-22)** | Migration `101_app_users_provider_id.sql`, authoritative `resolveProviderId`, `GET /admin/providers`, `AccessAuthPage` selector | *Owner-approved & deployed 2026-12-22* |
| **`EB-02`** | Production clinical demo cutover | Blocked (Ops Cutover) | `AETHERIS_DEMO_ARCHETYPES` env flag + honest demo badges | Set `AETHERIS_DEMO_ARCHETYPES=false` in `.env.production` and disable/rebind seeded demo providers & `SYN-AETH-*` rows |
| **`EB-03`** | Maintenance-window warehouse indexes | Blocked (DBA Window) | `procedure_performed` (195M rows) & `immunization` (14.7M rows) queries + `needs_history` fallback | Execute `CREATE INDEX CONCURRENTLY` patient-leading indexes during a scheduled maintenance window |
| **`EB-04`** | Clinical sign-off on AHA PREVENT 2024 & eGFR rule | **Completed (2026-12-22)** | Published `preventr` coefficients (`GC-04`) + authoritative eGFR rule (`GC-05`) | *Ratified 2026-12-22 by clinical owner* |
| **`EB-05`** | Live EHR vendor sandbox & production credentials | Blocked (Vendor Portal) | SMART 2.2, JWKS, Bulk `$export` multi-100k drain, vendor adapters, SMART Health IT CI test | Register Medgnosis in Epic Showroom / Oracle Health portals, onboard env-referenced secrets, capture live SMART + FHIR write-back evidence |
| **`EB-06`** | Official Cypress CVU+ & CMS QPP sandbox | Blocked (External Tooling) | Structured QDM QRDA Cat I, QRDA Cat III, QPP JSON local structural CI validators | Configure `QRDA_CVU_CAT1_CMD`, `QRDA_CVU_CAT3_CMD`, `QPP_VALIDATE_CMD` for target reporting year and archive passing outputs |
| **`EB-07`** | Production alert destination & incident rehearsal | Blocked (Ops Config) | Signed PHI-safe EHR/system/deploy alert webhooks + runbooks | Configure `EHR_SYNC_ALERT_WEBHOOK_URL` / `SYSTEM_ALERT_WEBHOOK_URL` / `DEPLOY_ALERT_WEBHOOK_URL` and archive rehearsal evidence |
| **`EB-08`** | 345 GB PostgreSQL restore & Solr rebuild drills | Blocked (Ops Drill) | `deployment-runbooks.md` restore and Solr rebuild procedures | Execute full PG restore + Solr rebuild-from-DB drill and record measured RTO/RPO |
| **`EB-09`** | Compliance retention policy sign-off | Blocked (Governance) | Nightly `dataRetention.ts` dry-run sweep (`RETENTION_PURGE_ENABLED=false`) | Ratify staging/export/audit archive retention windows before enabling `RETENTION_PURGE_ENABLED=true` |
| **`EB-10`** | HIPAA & BAA evidence package | Blocked (Legal/Privacy) | Cloud-AI BAA gate (`phiGate.ts`), zero-egress local MedGemma 2 default, PHI-safe logging/audit | Assemble vendor inventory, executed BAAs (if cloud PHI enabled), hosting/backup controls, and exported audit evidence |
| **`EB-11`** | Clinical safety governance package | Blocked (Clinical Gov) | Layer 4 `HTTP 422` veto, HL7 `AIAST`, explicit attestation, CDS burden metrics | Ratify human-review policy, override thresholds, AI provenance policy, and EHR write-back enablement policy |
| **`EB-12`** | Customer pilot checklist & training pack | Blocked (Customer Ops) | `ADMIN-OPERATOR-GUIDE.md`, `KNOWN-LIMITATIONS.md`, `MEDGNOSIS-INTRODUCTION-GUIDE.md` | Finalize customer-specific pilot onboarding runbook and role training delivery |
| **`EB-13`** | UDAP PKI & TEFCA/HIE enrollment | Blocked (PKI / QHIN) | UDAP DCR module & `docs/EMPI-UDAP-ENROLLMENT.md` | Obtain X.509 URI-SAN certificates from a UDAP/TEFCA CA (never Let's Encrypt) and complete QHIN/aggregator onboarding |
| **`EB-14`** | Live external payer/ADT/FHIR Subscription feeds | Blocked (Data Partners) | Surveillance `SURVEILLANCE_SOURCE=hl7v2` boundary + honest `Simulated data` badge | Connect live payer attribution rosters, claims/EOB contracts, and HL7v2/ADT or FHIR Subscription event streams |

---

## Operator Unblock Notes

1. **Vendor Sandboxes (`EB-05`):** Register SMART apps in Epic/Oracle portals, onboard tenants via `npm run ehr:onboard` using `env:` secret references (`docs/superpowers/runbooks/environment-separation.md`), and capture readiness evidence + SuperNote `DocumentReference` relay receipts. Public SMART Health IT R4 remains the credential-free CI baseline (`smartHealthItContract.test.ts`).
2. **External Reporting Validators (`EB-06`):** Local US Core 7.0.0 / QI-Core 7.0.2 (13/13 fixtures) and Da Vinci DEQM 5.0.0 (3/3 bundles) already pass at `0 errors, 0 warnings` offline via HL7 Validator `v6.9.10`. External Cypress CVU+ and CMS QPP sandbox checks activate automatically as soon as `QRDA_CVU_*` / `QPP_VALIDATE_CMD` are set.
3. **Live Ops & Compliance (`EB-07`–`EB-12`):** All alerting, durable audit outbox, retention dry-run, and BAA PHI-gating mechanisms are wired in code; closing these gates requires organizational credentials, rehearsals, and signed governance artifacts rather than application code changes.
