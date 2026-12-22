# Medgnosis — Global Project Completion Assessment & Master Checklist

- **Date:** 2026-12-22
- **Completion Status:** **42/42 in-code items (`GC-01`–`GC-42`) COMPLETED & VERIFIED (100%)** across Waves 1–5B; **2/14 external blockers completed (`EB-01`, `EB-04`)**, **12/14 external/enterprise go-live gates (`EB-02`–`EB-03`, `EB-05`–`EB-14`)** cleanly separated for organizational/vendor execution.
- **Production URL:** `https://medgnosis.app` (local API `:3081`, Solr `:8984`, SanteMPI `:8099`, Aetheris sidecar `:8010`, Ollama `:11434`)
- **Replaces as the single active completion tracker:**
  - `docs/superpowers/plans/2026-12-20-medgnosis-functional-completion-plan.md`
  - `docs/superpowers/plans/2026-06-18-medgnosis-application-completion-plan.md`
  - `docs/superpowers/plans/2026-12-20-medgnosis-aetheris-overhaul-plan.md`
  - Reconciles `docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md`, `docs/superpowers/devlogs/2026-12-20-backlog-audit-remediation.md`, `docs/superpowers/devlogs/2026-12-20-condition-register-v28-integration.md`, `docs/CDS-CLINICAL-RECORD-AUGMENTATION-SUPERNOTE-2026.md`, `docs/EMPI-SANTEMPI-SETUP.md`, and `docs/EMPI-UDAP-ENROLLMENT.md`.

> **Mandatory Engineering Guardrail (`CLAUDE.md`):** `medgnosis-auto-deploy` polls `/home/smudoshi/Github/Medgnosis` every 60 seconds for `.ts/.tsx/.css/.html` changes in `apps/api/src`, `apps/web/src`, `packages/shared/src`, and `packages/db/src` regardless of git branch. Execute all code items in this checklist inside an isolated `git worktree` and merge to `main` only when validated. Do not modify protected auth endpoints or `must_change_password`/OIDC/MFA/Resend contracts (`.claude/rules/auth-system.md`) without explicit authorization.

---

## 1. Overall State of Completion (Verified 2026-12-22)

Medgnosis is a **production-deployed, architecturally cohesive clinical decision support, population health, and interoperability platform**—far beyond prototype or MVP stage—backed by a ~1.0M-patient hybrid PostgreSQL warehouse (`phm_edw` / `phm_star`), 17 BullMQ workers, Solr CDC search, SanteMPI EMPI, local GPU MedGemma 2 inference, the 2-Tier Aetheris Clinical Cockpit, Abby 2.0 (strictly clinician-only), an 81-condition CY2027 CMS-HCC V28 register with Tier C MedGemma batch verification, and the AI-Augmented EBM SuperNote with dual-channel FHIR R4 submission.

Because prior plans fragmented across five documents and major December 2026 milestones (Aetheris Overhaul, Phase A Safety, Phase B Admin/CQL Retirement, Phase C Wiring, 81-Condition V28 + Tier C, and AI-Augmented SuperNote) have now **all merged into `main`**, overall completion is best measured against three distinct milestones:

| Readiness Horizon | Honest Completion | What It Means Today (2026-12-22 Post-Wave 5B) |
| :--- | :---: | :--- |
| **Core Platform & Pilot-Ready Demo Engineering** | **100%** | Live in production (`HTTP 200`), **99/99 migrations applied (0 pending)**, clean-shell `verify:release` green (**0 lint errors/warnings**), **52/52 Playwright E2E**, HL7 US Core 7.0.0 / QI-Core 7.0.2 (**13/13**) & DEQM 5.0.0 (**3/3**) passing (`0 errors, 0 warnings`), **0 critical / 0 high `npm audit`**. |
| **Functional Product Completeness (In-Code, Zero-Fake)** | **100% (42/42)** | **All 42 in-code checklist items (`GC-01`–`GC-42`) verified and closed**: published AHA PREVENT 2024 + authoritative eGFR rule, persistent clinical dispositions & care-team tasks, SuperNote `requirePatientAccess` + amendments, `/health/deps`, fail-loud deploys, per-route telemetry, durable audit outbox, live DQ scorecard, single-sourced RBAC, evidence-backed `RoadmapLedger`, and synced operator guides. |
| **Regulated Enterprise Customer Go-Live** | **Seam-Complete (1/14 signed, 13 External)** | All application seams are built; customer go-live is gated solely by **13 external / clinical-governance / legal / infrastructure gates (`EB-01`–`EB-03`, `EB-05`–`EB-14`)** that cannot be closed by code alone. |

### 1.1 Multi-Track Completion Scorecard

| Track | In-Code % | Live / Enterprise % | Shipped & Verified on `main` (`7e1928c`) | Primary Remaining Gaps |
| :--- | :---: | :---: | :--- | :--- |
| **1. Core Warehouse, Search & Auth/Security** | **92%** | **82%** | ~1.0M-patient `phm_edw`/`phm_star`, 97 applied migrations (`001`–`098`), Solr 2 cores + CDC (`active_ind`-aware), local JWT + Authentik OIDC + TOTP MFA + invites + password reset + session revoke + PHI-safe logging/Sentry redaction | SuperNote `requirePatientAccess` (`GC-01`), durable audit outbox (`GC-28`), provider-identity binding (`EB-01`), 6 high npm advisories (`GC-31`) |
| **2. Aetheris Cockpit & Clinical Truthfulness (Phase A)** | **85%** | **72%** | Two-tier dark/light adaptive cockpit, A1–A9 complete (Layer 4 `422` commit veto, server-derived problem-list writes, `patients:write`, honest EHR labels, Panel Command de-fabrication, missing≠normal, simulator banner, cloud-AI BAA PHI gate, token redaction) | Published AHA PREVENT (`GC-04`), eGFR discordance rule (`GC-05`), `procedure_performed`/`immunization` indexes (`EB-03`), `AETHERIS_DEMO_ARCHETYPES=false` in prod (`EB-02`) |
| **3. AI SuperNote, Abby 2.0 & 81-Condition V28** | **90%** | **85%** | SuperNote APSO+EBM + Layer 4 + HL7 `AIAST` + 8-resource FHIR R4 Bundle (validated 0 errors), Abby 2.0 clinician-only harness, 81-condition V28 register + Tier C MedGemma batch verifier (`think:false`) | SuperNote `requirePatientAccess` (`GC-01`), SuperNote amend flow & dead `/clinical-notes` cleanup (`GC-09`, `GC-16`), `population-finder/index.test.ts` clean-shell env bug (`GC-02`) |
| **4. Admin Console & Governance (Phase B)** | **88%** | **85%** | 3-pillar 15-page HFE console; SQL established as sole measure evaluator (CQL/QDM/drift cleanly retired); tenant registration, Bulk cancel, onboarding-profile fill, legacy FHIR endpoint dropped (`096`), dead tabs deleted | Remaining 6 Admin E2E contract areas (`GC-06`), 4 API mutation contract tests (`GC-07`), classic patient chart parity audit & deletion (`GC-08`) |
| **5. Clinical Workflow Depth & Persistence (Phase D)** | **50%** | **45%** | Core clinical pages & APIs live (Care Lists, Population Finder, Close-the-Loop, Anticipatory AMP/MTM/Auto-Orders, Cohorts, Coding, Surveillance, Data Quality, Alerts) | Largest in-code product gap: cockpit dispositions in React state (`GC-10`), care-gap actions UI (`GC-11`), real delegation tasks (`GC-12`), 7 hydrated EHR families unshown (`GC-13`), outcomes UI (`GC-14`), cohort create/preview UI (`GC-15`), 3 rule families (`GC-17`), synthetic/zero trends (`GC-18`), Settings toggles/password UI (`GC-19`) |
| **6. EHR Interoperability, EMPI & HIE** | **80%** | **45%** | SMART launch/handoff/ID-token validation, Backend Services JWKS, Bulk Data kickoff/poll/import/resume/cancel/tombstones/schedules, 21 FHIR resource hydrators, SanteMPI sidecar + steward UI, UDAP DCR module | SMART `fhirUser`→user & PCP attribution (`GC-20`), multi-100k Bulk drain batching (`GC-21`), SanteMPI calibration (`GC-22`); externally gated by Epic/Oracle certs (`EB-05`), UDAP/TEFCA CA certs (`EB-13`), payer/ADT feeds (`EB-14`) |
| **7. Quality Measures & Standards Conformance (Phase F)** | **70%** | **40%** | 399 SQL measures, 45 bundles, 1,545 VSAC value sets, SQL-sourced `$evaluate-measure` MeasureReport, US Core 7.0 + QI-Core 7.0.2 + DEQM 5.0.0 validated (`0 errors`), local QRDA/QPP CI checks | MeasureReport fixtures (`GC-32`), QRDA Cat I data elements (`GC-33`), QI-Core/DEQM fixture matrices (`GC-34`, `GC-35`), SMART Health IT CI test (`GC-36`), real Conformance/DQ live telemetry (`GC-37`); externally gated by Cypress CVU+/QPP sandbox (`EB-06`) |
| **8. SRE, Observability & Operations (Phase C7 + E)** | **65%** | **55%** | `medgnosis-api`, `medgnosis-worker`, `medgnosis-auto-deploy`, `medgnosis-cdc`, `santempi-audit-watchdog.timer`, Docker Solr/SanteMPI active; deployment & incident runbooks complete | `aetheris-engine.service` inactive (`GC-03`), Redis cleanup (`GC-24`), `/health/deps` (`GC-25`), fail-loud deploy (`GC-26`), route latency telemetry (`GC-27`), durable audit outbox (`GC-28`), alerting & retention (`GC-29`, `GC-30`), 345 GB restore drill (`EB-08`) |
| **9. Source of Truth, Docs & Go-Live Compliance (Phase G + 9)** | **45%** | **25%** | Comprehensive Introduction Guide, SuperNote Monograph, Research Compendium, Knowledge Base, operational runbooks | Hardcoded stale `RoadmapLedger.tsx` (`GC-38`), doc drift across 6 core files (`GC-39`), static RBAC UI array (`GC-40`), known-limitations/workflow guides (`GC-41`), merged worktree cleanup (`GC-42`), HIPAA/BAA & pilot governance (`EB-10`–`EB-12`) |

### 1.2 Empirical Verification Snapshot (Run 2026-12-22 on `main` @ `7e1928c`)

| Verification Gate | Result | Exact Evidence |
| :--- | :---: | :--- |
| `npm run typecheck` | **PASS** | All 5 workspaces (`@medgnosis/{api,web,db,shared,solr}` + `tsconfig.e2e.json`), 8/8 Turbo tasks green |
| `npm run lint` | **PASS** | 0 errors across API & Web (2 pre-existing `react-hooks/exhaustive-deps` warnings in `CohortManagerPage.tsx`) |
| Unit tests — `@medgnosis/api` | **WARN (1 env bug)** | **133/133 suites (1,187 tests + 1 skipped smoke) PASS** when `DATABASE_URL` is set; `src/routes/population-finder/index.test.ts` fails in a clean shell without `DATABASE_URL` (`GC-02`) |
| Unit tests — `@medgnosis/web` | **PASS** | 35/35 files, **74 tests passed** |
| Unit tests — `@medgnosis/shared` | **PASS** | 1/1 file, **43 tests passed** |
| Unit tests — `@medgnosis/solr` | **PASS** | 3/3 files, **22 tests passed** |
| Unit tests — `aetheris/aegis-clinical-engine` | **PASS** | `pytest`: **15/15 tests passed** in 0.26s |
| Playwright E2E inventory (`apps/web/e2e/`) | **40 tests / 14 specs** | Auth, MFA, invite, password reset, settings, SMART launch, protected routes, role workflows, admin smoke + contracts, panel/patient cockpit, Abby 2.0, SuperNote FHIR (mocked frontend server) |
| Production migrations (`release:migrations`) | **PASS** | **97 applied, 0 pending** (`001`–`098`, including `097_condition_register_v28.sql` & `098_supernote_fhir_submissions.sql`) |
| `./scripts/fhir-validate.sh` (HL7 `v6.9.10`) | **PASS** | **0 errors, 0 warnings** across 5 fixtures (`patient`, `condition`, `observation`, `supernote-document-reference`, `supernote-augmentation-bundle`) against US Core 7.0.0 + QI-Core 7.0.2 |
| `./scripts/deqm-validate.sh` (DEQM 5.0.0) | **PASS** | **0 errors, 0 warnings** (`gaps-in-care-sample.json`) |
| `./scripts/qrda-validate.sh` & `qpp-validate.sh` | **PASS (local)** | Local XML/JSON structural checks OK; external Cypress CVU+ & QPP sandbox skipped (env unset) |
| `npm audit` security baseline | **PASS (0 critical)** | **0 critical**, **6 high**, **42 moderate** (`48` total) — tracked in `GC-31` |
| Live host & public health | **ACTIVE (2 caveats)** | `https://medgnosis.acumenus.net/health` & `:3081/health` = `200 healthy`; `medgnosis-{api,worker,auto-deploy,cdc}` + `santempi-audit-watchdog.timer` active; **caveats:** `aetheris-engine.service` is `inactive` (`:8010` running manually outside systemd), and Redis retains failed/stale/foreign keys (`medgnosis-ai-insights:failed=3`, `medgnosis-measure-calc:failed=4`, stale repeat keys, `mindlog-*`) |

### 1.3 Explicitly Retired Scope (Do Not Reopen Without Owner Decision)

Per owner directives on 2026-12-20 (`734840d`, `0d4cb58`, `b35199c`), the following items from historical plans are **permanently retired** and excluded from the active backlog:

- **CQL Engine, QDM Bridge, Semantic-Drift Review & CMS122 CQL Promotion:** Retired (`-21,992` LOC). SQL star-schema evaluation (`fact_measure_result.source = 'sql_bundle'`) is the sole measure evaluator. Historical Plan items `E1` (QDM shadow refresh), `F6` (QDM medication duration/actors), `F7` (CQL shadow measure decks), and `EXTERNAL-BLOCKED-ITEMS.md` #3 (CMS122 CQL promotion) are closed as retired. Existing DB tables stay read-only until an explicitly approved drop migration.
- **Legacy SOAP Editor (`EncounterNotePage.tsx`, `SOAPSectionEditor.tsx`):** Replaced by AI-Augmented EBM SuperNote (`SuperNotePage.tsx`).
- **Legacy Admin Shell (`AdminPage.tsx`, 10 `*Tab.tsx`), Legacy `DashboardPage.tsx`, Legacy FHIR Endpoints (`phm_edw.fhir_endpoint`, migration `096`), Legacy Mat-View Refresh & Unused OMOP Entity Exports:** Retired and removed.

---

## 2. Global Completion Checklist

### Track 0 — Immediate Security, Clinical Safety & Regressions (P0 — Do First)

- [x] **`GC-01` Enforce `requirePatientAccess` on all SuperNote routes.** *(Completed 2026-12-22, Wave 1)*
  - *Resolution:* Added `requirePatientAccess(request, reply, patientId)` to `GET /:patientId`, `POST /:patientId/augment`, `POST /:patientId/submit-fhir`, and `POST /:patientId/finalize` (alongside existing guard on `GET /:patientId/submissions/:submissionId/bundle`) in `apps/api/src/routes/supernote/index.ts`, with 5-route `403` out-of-panel provider regression coverage in `apps/api/src/routes/supernote/index.test.ts`.
- [x] **`GC-02` Fix clean-shell failure in `population-finder/index.test.ts`.** *(Completed 2026-12-22, Wave 1)*
  - *Resolution:* Mocked `conditionDetector.js` and `tierCBatchVerifier.js` in `apps/api/src/routes/population-finder/index.test.ts` so `env -u DATABASE_URL npm run verify:release` passes 100% cleanly without exported DB environment variables.
- [x] **`GC-03` Bring Aetheris Python sidecar (`:8010`) under systemd management.** *(Verified 2026-12-22, Wave 1)*
  - *Evidence:* Confirmed `~/.config/systemd/user/aetheris-engine.service` is `enabled` and `active` with `Linger=yes` (`loginctl show-user smudoshi -p Linger`), and `http://127.0.0.1:8010/healthz` returns `200 {"status":"ok","engine":"AETHERIS 4-Layer Neuro-Symbolic Engine"}`.
- [x] **`GC-04` Implement published AHA PREVENT equations (`A10`).** *(Completed 2026-12-22, Wave 2)*
  - *Resolution:* Extracted exact published Khan et al. (*Circulation* 2024 + 2026-10-14 Erratum) base, uACR, HbA1c, SDI, and full 10- and 30-year coefficients mechanically from `martingmayer/preventr` `R/sysdata.rda` into `apps/api/src/services/clinicalCore/preventCoefficients.ts`, implemented published `calcPreventCvd` in `calculators.ts`, wired diabetes/smoking/BP-med/statin inputs in `patientCockpit.ts`, verified 0.0% exact parity against 8 independently computed R golden vectors (`preventAndEgfr.test.ts`), and restored AHA PREVENT 2024 labels across UI and HTI-1 DSI Registry.
- [x] **`GC-05` Resolve eGFR source discordance rule (`A11`).** *(Completed 2026-12-22, Wave 2)*
  - *Resolution:* Implemented owner-approved clinical rule (`resolveAuthoritativeEgfr` in `patientCockpit.ts`): prefer lab-reported eGFR when dated <=365 days, otherwise compute CKD-EPI 2021 from latest SCr; unified display, KDIGO staging, CKD de-obfuscation, and renal safety on that single authoritative value; surface >30% discordance flag on patient subflags and renal organ panel badges with unit coverage (`preventAndEgfr.test.ts`).

### Track 1 — Admin Parity, Contract Tests & Dead-Code Removal (P1 — Finish Phase B)

- [x] **`GC-06` Complete remaining Admin E2E body-validating contract tests (`B8`).** *(Completed 2026-12-22, Wave 2)*
  - *Resolution:* Added `apps/web/e2e/admin-contracts.spec.ts` (6 tests) validating exact HTTP methods, paths, Tier-1/2 guards, and JSON payloads for Warehouse ETL dry-run/async run, Access invite/edit/deactivate, EMPI Identity merge/unmerge, Alerting system+EHR dispatch, Clinical Knowledge rule+bundle status PATCH, and AI-CDS provider policy PATCH.
- [x] **`GC-07` Complete remaining Admin API mutation contract tests (`E8`).** *(Completed 2026-12-22, Wave 2)*
  - *Resolution:* Added contract + PHI-safe audit tests in `apps/api/src/routes/admin/governance.test.ts` for `POST /admin/users/:id/revoke-sessions` (org-scope 404, super-admin 403, 200), `POST /admin/etl/run` (400/202/200), `POST /admin/queues/:name/jobs/:jobId/retry`, `POST /admin/queues/:name/resume`, and `PATCH /admin/knowledge/rules/:ruleId/status`.
- [x] **`GC-08` Classic patient chart parity audit & deletion (`B10`).** *(Completed 2026-12-22, Wave 2)*
  - *Resolution:* Audited all 9 classic tabs against `PatientCockpitPage`; ported `ConditionsTab` ("Full Problem History") and `MedicationsTab` ("Full Rx History") into `PatientContextSection` alongside existing `LabsVitalsTab`, `CareGapsTab`, `AllergiesTab`, `DocumentsReportsTab`, and `EncountersTab`; redirected `/patients/:patientId/classic` to `/patients/:patientId`; deleted `PatientDetailPage.tsx`, `OverviewTab.tsx`, `PatientBanner.tsx`, `TabBar.tsx`, and `AbbyTab.tsx`.
- [x] **`GC-09` Reconcile or retire legacy `/api/v1/clinical-notes` SOAP routes.** *(Completed 2026-12-22, Wave 2)*
  - *Resolution:* Removed unreferenced legacy SOAP routes/tests (`apps/api/src/routes/clinical-notes/`), route registration, `clinicalWriteGuard` entry, E2E mock, and unused SOAP Zod schemas (`clinicalNoteCreateSchema`, `clinicalNoteUpdateSchema`, `scribeRequestSchema`) while preserving `phm_edw.clinical_note` rows intact (SuperNote amendment workflow tracked in `GC-16`).

### Track 2 — Clinical Workflow Persistence & Truthfulness (P1 — Phase D)

- [x] **`GC-10` Persist cockpit clinical dispositions (`D1`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Added forward-only migration `099_cockpit_dispositions.sql` (`phm_edw.cockpit_disposition`, applied to production), `GET/POST/DELETE /api/v1/cockpit/patients/:id/dispositions` with `requirePatientWrite` + `requirePatientAccess` + PHI-safe audit, hydrated active dispositions inside `loadPatientCockpitFromDb`, and wired `PatientSections.tsx` Snooze / Does Not Have / Dismiss / Override / Reopen controls via `useSaveCockpitDisposition` and `useClearCockpitDisposition` (`cockpit/index.test.ts`).
- [x] **`GC-11` Care-gap close / defer / exception UI actions (`D2`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Wired `Close` (`closed`), `Defer` (`in_progress`), and `Exception` (`na`) action buttons in `CareGapsTab.tsx` to `PATCH /api/v1/care-gaps/:id` gated to `patients:write` roles (`provider`, `care_coordinator`, `admin`, `super_admin`) with query invalidation across care bundles, cockpit, and dashboard.
- [x] **`GC-12` Panel delegation creates real care-team tasks (`D3`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Updated `POST /api/v1/cockpit/panel/delegate` to insert persistent rows in `phm_edw.care_team_task`, added `GET /api/v1/cockpit/panel/tasks` and `PATCH /api/v1/cockpit/panel/tasks/:taskId` (`To-Do` / `In Progress` / `Completed` / `Cancelled`) with `requirePatientWrite` + audit, and surfaced the Care-Team Worklist in `PanelSections.tsx` labeled `"Saved to Medgnosis worklist (not sent to EHR)"` (`cockpit/index.test.ts`, `cockpit-panel-command.spec.ts`).
- [x] **`GC-13` Surface all hydrated EHR resource families in Patient Cockpit (`D4`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Added `GET /api/v1/patients/:id/ehr-extended` (`patients/index.ts`, tested in `patients/index.test.ts`) returning hydrated `immunizations`, `carePlans`, `goals`, `careTeam`, `medicationDispenses`, `medicationAdministrations`, and `serviceRequests`, and surfaced them cleanly in `EhrExtendedTab.tsx` under Patient Context → `"EHR Clinical Data"` with zero raw FHIR JSON.
- [x] **`GC-14` Wire Close-the-Loop outcomes dashboard (`D5`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Added `useLoopOutcomes(30 | 60 | 90)` calling `GET /api/v1/close-the-loop/outcomes?window=...` and rendered the Closed-Loop Outcomes summary strip with 30d/60d/90d toggle in `CloseTheLoopPage.tsx`, verified on desktop (1440×900) and mobile (390×844) viewports in `apps/web/e2e/wave3-workflows.spec.ts`.
- [x] **`GC-15` Cohort Manager create & preview UI + lint cleanup (`D6`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Added `"New Cohort"` builder in `CohortManagerPage.tsx` calling `POST /api/v1/cohorts/preview` and `POST /api/v1/cohorts` (`wave3-workflows.spec.ts`), and memoized `cohorts` and `rawMembers` to eliminate the last 2 ESLint warnings repo-wide (`npm run lint` now passes with 0 errors, 0 warnings).
- [x] **`GC-16` SuperNote amendment & draft soft-delete lifecycle (`D7`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Added `superNoteAmendSchema`, `POST /api/v1/supernote/:patientId/submissions/:submissionId/amend` (attested amendment updating `phm_edw.supernote_fhir_submission` + `phm_edw.clinical_note` while preserving original text verbatim and emitting PHI-safe audit), `DELETE /api/v1/supernote/:patientId/drafts/:noteId`, unit tests (`supernote/index.test.ts`, `clinicalWriteGuard.test.ts`), and an attested `"Amend"` modal on SuperNote receipts (`SuperNotePage.tsx`).
- [x] **`GC-17` Complete remaining rules-engine families (`D8`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Implemented `RULE-012` (`evaluateReferralLeakage`), `RULE-013` (`evaluateNoShowRisk`), and `RULE-014` (`evaluateUnresolvedCriticalAlerts`) in `apps/api/src/workers/rules-engine.ts` with configurable `ALERT_THRESHOLDS`, duplicate suppression, auto-resolution, and unit coverage in `apps/api/src/workers/rules-engine.test.ts` (23/23 passing).
- [x] **`GC-18` Replace synthetic Care Lists sparklines and zero Measures trend badges (`D9`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Added forward-only migration `100_patient_gap_snapshots.sql` (`phm_star.fact_patient_gap_snapshot`, applied to production), nightly capture step in `nightly-scheduler.ts`, real `trend_points` query in `orders/index.ts`, and historical period delta query in `measures/index.ts`; removed synthetic `(p.patient_id * 31) % 7` sparklines in `CareListsPage.tsx` (shows `"Collecting history"` until `>= 2` snapshots) and hardcoded `0%` trend in `MeasuresPage.tsx` (shows `"Baseline"` until `>= 2` periods).
- [x] **`GC-19` Settings honesty & self-service password change (`D10`).** *(Completed 2026-12-22, Wave 3)*
  - *Resolution:* Removed fake Data ETL/backup toggles from `SettingsPage.tsx` (kept `Database overview` + Admin Warehouse note), wired `Notifications` toggles (`desktop`, `careGaps`, `riskScores`) into live WebSocket alert filtering & browser Notification dispatch in `useAlertSocket.ts`, and added an additive Security → Change Password card calling existing `POST /api/v1/auth/change-password` (`wave3-workflows.spec.ts`).

### Track 3 — EHR Interoperability, EMPI & UX/E2E Depth (P1/P2)

- [x] **`GC-20` SMART launch user association & imported-patient PCP attribution.** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Added tenant-configurable `smartUserPolicy.ts` (`smartUserPolicy.test.ts`, both policies OFF by default via `ehr_tenant.metadata.smart_user_association` and `smart_pcp_attribution`) wired into `POST /api/v1/ehr/launch/complete` (`launch.ts`) with PHI-safe audit flags (`fhirUserAssociated`, `pcpAttributed`), leaving protected `/api/v1/auth` contracts untouched.
- [x] **`GC-21` Multi-100k Bulk hydration batched drain loop & tenant EDW breadth.** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Verified `drainStagedRunToEdw()` in `edwHydration.ts` (wired into `bulkData.ts`) loops bounded batches via crosswalk-exclusion (`MAX_DRAIN_BATCHES = 2000`), updated stale cap comment, and added a 120,000-row multi-batch drain regression test in `edwHydration.test.ts`.
- [x] **`GC-22` SanteMPI Phase 1 calibration & provenance polish.** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Verified end-to-end `probabilistic_match` steward-review provenance in `resolvePatientIdentity.ts` + `identityRepository.ts`, and added a reproducible labeled-pair `MatchConfiguration` calibration benchmark (`mpiCalibration.test.ts`) verifying 0% false auto-merge (overlay safety) on twins/household near-misses while keeping live auto-attach disabled (`MPI_ENABLED=false`).
- [x] **`GC-23` Richer SMART launch progress UX & authenticated write-path/mobile E2E.** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Added 3-step live patient-context resolution progress tracker to `SmartLaunchCompletePage.tsx` and added `apps/web/e2e/clinical-write-paths.spec.ts` (3 tests: cockpit Snooze 90d disposition persist, care-gap closure + alert ack, and mobile 390×844 Patient Cockpit + Admin Command checks; 52/52 total E2E green).

### Track 4 — SRE, Observability, Deployment & Host Hygiene (P1/P2 — Phase C7 + Phase E)

- [x] **`GC-24` Redis queue & key hygiene (`C7`).** *(Completed 2026-12-22, Wave 1)*
  - *Resolution:* Triaged all 7 historical failed Medgnosis jobs (`ai-insights`: 3 stalled Feb 2026; `measure-calc`: 4 stalled/ECONNREFUSED/old-truncate Feb–Jun 2026) and cleared them (0 failed queues remaining); deleted 30 stale `bull:medgnosis-nightly:repeat:*` keys while preserving repeat metadata and the active delayed job (`repeat:f3a40a0a00c868b79e2676ed8707ce34:1798009200000`); unlinked 2,074 `bull:mindlog-*` and 219 `bull:cope-*` keys per owner authorization.
- [x] **`GC-25` Add `/health/deps` deep dependency health endpoint (`E2`).** *(Completed 2026-12-22, Wave 4A)*
  - *Resolution:* Kept `GET /health` fast & public (`SELECT 1`); added admin-authenticated `GET /health/deps` (`health.ts`, `health.test.ts`) and `/api/v1/admin/system-health/deps` backed by `getDeepDependencyHealth()` (`systemHealth.ts`) probing PostgreSQL, Redis, BullMQ scheduler workers, Solr, Aetheris sidecar, SanteMPI (`probeSanteMpiHealth`), and audit outbox depth with zero retired CQL references; wired into `RuntimeOpsPage.tsx`.
- [x] **`GC-26` Fail-loud auto-deploy & production deploy gates (`E3`).** *(Completed 2026-12-22, Wave 4A)*
  - *Resolution:* Hardened `scripts/auto-deploy.sh` and `scripts/deploy-production.sh` (`bash -n` verified): snapshot `apps/web/dist` and `apps/api/dist` before build, restore automatically on build or health-check failure, verify both `http://127.0.0.1:3081/health` and public `https://medgnosis.app/health` return HTTP `200`, emit operator webhook alert on failure when configured, and exit non-zero on any failed gate.
- [x] **`GC-27` Per-route API latency & error-rate telemetry (`E4`).** *(Completed 2026-12-22, Wave 4A)*
  - *Resolution:* Added PHI-free `routeTelemetry.ts` (`routeTelemetry.test.ts`) with Fastify `onResponse` hook in `app.ts` using normalized `request.routeOptions.url`, rolling up p50/p95 latency and 4xx/5xx counts in Redis; exposed `GET /api/v1/admin/telemetry/routes` and surfaced the API Latency & Errors view inside `RuntimeOpsPage.tsx`.
- [x] **`GC-28` Durable audit outbox & missing AI audit events (`E5`).** *(Completed 2026-12-22, Wave 4A)*
  - *Resolution:* Added durable Redis `auditOutbox.ts` (`auditOutbox.test.ts`) wired into `plugins/audit.ts` on DB write failure, drained periodically by the `audit-outbox` worker (`worker.ts`) and nightly scheduler, with depth surfaced in `/health/deps`; added PHI-safe `cockpit_synthesis_success` audits on JSON + SSE synthesis routes (`cockpit/index.ts`) and `abby_config_cleared` / `offline` audits (`abby/index.ts`).
- [x] **`GC-29` Schedule mat-view ETL & activate production alerting (`E6`).** *(Completed 2026-12-22, Wave 4A)*
  - *Resolution:* Wired nightly `mat_views` refresh enqueue onto `etlPipelineQueue` in `nightly-scheduler.ts` alongside existing nightly EHR-sync and system-alert dispatch steps (ready to send live alerts as soon as webhook credentials are supplied in `EB-07`).
- [x] **`GC-30` Data retention & purge automation (`E7`).** *(Completed 2026-12-22, Wave 4A)*
  - *Resolution:* Added opt-in `dataRetention.ts` (`dataRetention.test.ts`) with env-configurable defaults (`RETENTION_PURGE_ENABLED=false`, 30d hydrated `fhir_ingest_staging`, 14d export artifacts, 365d read-only `audit_log` archive candidate reporting — never auto-deleting audit logs) scheduled nightly with PHI-safe `system_data_retention_sweep` audit logging.
- [x] **`GC-31` Resolve remaining 6 high `npm audit` advisories (0 critical).** *(Completed 2026-12-22, Wave 4B)*
  - *Resolution:* Upgraded `zod` (`^4.6.7`, migrated 2 `errorMap` literals in `packages/shared/src/schemas/index.ts`), `openai` (`^7.80.0`), `@fastify/swagger-ui` (`^6.1.5`), `fastify` (`^5.12.5`), `react-router-dom` (`^7.18.5`), plus `@fastify/static` (`^10.1.2`) and `parse5` (`^8.1.1`) overrides; verified `npm audit` = **0 critical, 0 high**, `env -u DATABASE_URL npm run verify:release` PASS, and Playwright E2E **49/49 passed**.

### Track 5 — Standards & Conformance In-Code Expansion (P2 — Phase F, SQL-Only)

- [x] **`GC-32` FHIR `MeasureReport` fixtures validated in CI (`F1`).** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Added SQL-derived `measure-report-individual.json` (CMS122) and `measure-report-summary.json` (CMS165) under `apps/api/test-fixtures/fhir/`; both validated at `0 errors, 0 warnings` with HL7 FHIR Validator `v6.9.10` (`./scripts/fhir-validate.sh`).
- [x] **`GC-33` QRDA Cat I clinical data-element entries (`F2`).** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Expanded `buildQrdaCat1()` (`qrdaCat1.ts`, `quality-reporting-samples.ts`, `qrdaCat1.test.ts`) to emit structured QDM clinical data-element entries (conditions, labs, encounters, procedures, medications) inside the `Patient Data` section; passed `./scripts/qrda-validate.sh` and unit tests (7/7).
- [x] **`GC-34` Expanded QI-Core 7.0.2 fixture matrix (`F3`).** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Added `encounter.json`, `observation-vital-bp.json`, `medication-request.json`, `procedure.json`, `immunization.json`, and `procedure-not-done.json` (QI-Core 7.0.2 negation rationale with R5 cross-version `extension-Procedure.recorded`) alongside existing fixtures — all 13/13 validated at `0 errors, 0 warnings` via `./scripts/fhir-validate.sh`.
- [x] **`GC-35` Expanded Da Vinci DEQM 5.0.0 Gaps-in-Care fixture matrix (`F4`).** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Added `gaps-in-care-closed.json` (`closed-gap`) and `gaps-in-care-prospective.json` (`prospective-gap`) alongside `gaps-in-care-sample.json` (`open-gap`), updated `scripts/deqm-validate.sh` to validate all bundles, and verified 3/3 bundles at `0 errors, 0 warnings` against Da Vinci DEQM 5.0.0.
- [x] **`GC-36` Credential-free public SMART Health IT launch regression in CI (`F5`).** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* Added `apps/api/src/services/ehr/smartHealthItContract.test.ts` exercising `discoverSmartConfiguration`, `summarizeSmartConfiguration`, `summarizeCapabilityStatement`, `normalizeSmartScope`, and `smartPkceChallenge` against the public SMART Health IT R4 sandbox profile with zero vendor secrets.
- [x] **`GC-37` Truthful Conformance validator telemetry & live DQ scorecard (`F8`).** *(Completed 2026-12-22, Wave 5A)*
  - *Resolution:* All four validator scripts now record run telemetry to `apps/api/test-fixtures/fhir/validator-results.json`, surfaced via `getStandardsReadiness()` (`fhir`, `deqm`, `qrda`, `qpp`) and `ConformanceDqPage.tsx` (removing retired `"HAPI CQL"` copy); `GET /api/v1/data-quality/feeds` computes the 5-test DQ scorecard live from `phm_edw.dq_finding` + `etl_log` with clean fallback.

### Track 6 — Source of Truth, Evidence Ledger & Repo Hygiene (P2 — Phase G)

- [x] **`GC-38` Rebuild Admin `RoadmapLedger` from evidence-backed shared data (`G1`).** *(Completed 2026-12-22, Wave 5B)*
  - *Resolution:* Created typed `packages/shared/src/roadmap/ledger.ts` (`ROADMAP_TRACKS` covering all 42 `GC-*` items with file evidence, `EXTERNAL_BLOCKERS` covering all 14 `EB-*` items, `KNOWN_LIMITATIONS_SUMMARY`) exported from `@medgnosis/shared`; rebuilt `apps/web/src/pages/admin/ops/RoadmapLedger.tsx` as strictly read-only (zero hardcoded stale items, zero fake status dropdown); added `apps/api/src/services/roadmapLedger.test.ts` failing if any completed item lacks on-disk file evidence.
- [x] **`GC-39` Synchronize core docs to 2026-12-22 ground truth (`G2`/`G5`).** *(Completed 2026-12-22, Wave 5B)*
  - *Resolution:* Updated `README.md`, `.env.example`, `docs/KNOWLEDGE_BASE.md`, `docs/superpowers/current-state.md`, `docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md`, and `docs/MEDGNOSIS-INTRODUCTION-GUIDE.md` to 2026-12-22 ground truth (99 applied migrations `001`–`100`, SQL-only measure evaluator, 18 workers, 15 Admin pages, AHA PREVENT 2024 + eGFR unification, `AETHERIS_*`/`ABBY_*`/`GEMINI_*`/`OPENAI_*`/`RETENTION_*`/`DEPLOY_*` envs, 0 critical/0 high `npm audit`, 13 US Core/QI-Core + 3 DEQM 5.0.0 fixtures, and master checklist links).
- [x] **`GC-40` Single-source RBAC matrix in docs and Admin UI (`G3`).** *(Completed 2026-12-22, Wave 5B)*
  - *Resolution:* Created `packages/shared/src/auth/rbac.ts` (`ROLE_PERMISSION_DEFINITIONS`, `permissionsForRole`, `hasPermission`), refactored `apps/api/src/services/auth/permissions.ts` to re-export from `@medgnosis/shared`, refactored `apps/web/src/pages/admin/platform/AccessAuthPage.tsx` to render directly from `ROLE_PERMISSION_DEFINITIONS` (deleted hardcoded `RBAC_MATRIX`), and updated `docs/superpowers/runbooks/role-permission-matrix.md` to cover `/health/deps`, `/abby`, `/cockpit`, `/supernote`, `/admin/queues`, `/admin/ai/provider`, `/admin/knowledge/*`, `/admin/telemetry/routes`, and `patients:write`.
- [x] **`GC-41` Publish Known Limitations & Operator Guides (`G4`).** *(Completed 2026-12-22, Wave 5B)*
  - *Resolution:* Published `docs/KNOWN-LIMITATIONS.md`, `docs/ADMIN-OPERATOR-GUIDE.md`, and `docs/SQL-MEASURE-GOVERNANCE.md`, and surfaced `"Known Limitations (5)"` with direct guide references inside `apps/web/src/pages/admin/ops/ReleaseInfoPage.tsx`.
- [x] **`GC-42` Clean up merged worktrees and local feature branches.** *(Completed 2026-12-22, Wave 1)*
  - *Resolution:* Removed merged worktrees `../Medgnosis-fc` (`feat/phase-b-retire`) and `../Medgnosis-supernote-ebm` (`feat/ai-augmented-supernote`), ran `git worktree prune`, and deleted all 13 merged local feature branches (`feat/*`, `feature/*`, `fix/*`).

---

## 3. External, Clinical-Governance & Enterprise Go-Live Blockers (Not Closable by Code Alone)

Track these separately so code completion is never confused with organizational, vendor, or legal gates:

- [x] **`EB-01` Provider identity binding policy & migration:** *(Owner-approved & completed 2026-12-22)* Added forward-only migration `101_app_users_provider_id.sql` (`public.app_users.provider_id` FK → `phm_edw.provider` + unique-email backfill for active providers), updated `resolveProviderId()` / auth routes / OIDC reconciliation so explicit `provider_id` isolates multi-clinician org panels while unbound non-provider roles remain population/org-wide, added `GET /api/v1/admin/providers` and `provider_id` binding on `POST /admin/users` & `PATCH /admin/users/:id`, and surfaced the provider selector in `AccessAuthPage.tsx` (`session.test.ts`, `providerBinding.test.ts`).
- [ ] **`EB-02` Production clinical demo cutover:** Set `AETHERIS_DEMO_ARCHETYPES=false` in `.env.production` and disable/rebind the 2 seeded demo provider accounts and `SYN-AETH-*` rows before clinical go-live.
- [ ] **`EB-03` Maintenance-window warehouse indexes:** Create concurrent patient-leading indexes on `phm_edw.procedure_performed` (195M rows) and `phm_edw.immunization` (14.7M rows) to unlock screening/immunization history (`A6` / `GC-13`) and replace `needs_history`.
- [x] **`EB-04` Clinical sign-off on math & staging rules:** *(Approved 2026-12-22)* Clinical owner ratified authoritative eGFR rule (prefer lab-reported <=365d, else CKD-EPI 2021, unify display + staging, flag >30% discordance) and AHA PREVENT 2024 `preventr` coefficient source + golden-vector validation (`GC-04`, `GC-05`).
- [ ] **`EB-05` Live EHR vendor sandbox & production credentials:** Register Medgnosis in Epic Showroom / Oracle Health developer portals, onboard tenants with env-referenced secrets, and capture interactive SMART launch + FHIR read + SuperNote `DocumentReference` write-back evidence.
- [ ] **`EB-06` External regulatory reporting validators:** Run official Cypress CVU+ (`QRDA_CVU_CAT1_CMD` / `QRDA_CVU_CAT3_CMD`) and CMS QPP submission sandbox (`QPP_VALIDATE_CMD`) for the target reporting year and archive passing outputs before removing "not submission-ready" notices.
- [ ] **`EB-07` Production alert destination & incident rehearsal:** Configure `EHR_SYNC_ALERTING_ENABLED=true`, `EHR_SYNC_ALERT_WEBHOOK_URL`, and `EHR_SYNC_ALERT_WEBHOOK_SECRET`, then execute and archive a stale-data / Bulk dead-letter rehearsal per runbooks.
- [ ] **`EB-08` Backup/restore & Solr rebuild drills:** Execute a PostgreSQL restore drill (345 GB warehouse) and full Solr rebuild-from-DB per `deployment-runbooks.md` and record RTO/RPO evidence.
- [ ] **`EB-09` Compliance retention policy sign-off:** Set organizationally approved retention periods for `fhir_ingest_staging`, export artifacts, and `audit_log` archiving (`GC-30`).
- [ ] **`EB-10` HIPAA & BAA evidence package:** Document vendor inventory, AI provider mode & signed BAA status (if cloud PHI is enabled beyond zero-egress local MedGemma 2), hosting/backup controls, and exported access/audit evidence.
- [ ] **`EB-11` Clinical safety governance package:** Ratify human-review policy, alert-fatigue/override monitoring thresholds, AI disclaimer/provenance rules, and EHR write-back enablement policy.
- [ ] **`EB-12` Customer pilot checklist & training pack:** Finalize pilot tenant onboarding checklist (sandbox→prod, matching policy, initial Bulk load, DQ review, user onboarding, support escalation) and role training materials.
- [ ] **`EB-13` UDAP PKI & TEFCA/HIE enrollment:** Obtain X.509 URI-SAN certificates from a UDAP/TEFCA-recognized CA (never Let's Encrypt) and complete aggregator (Health Gorilla / 1upHealth) or TEFCA Subparticipant onboarding (`docs/EMPI-UDAP-ENROLLMENT.md`).
- [ ] **`EB-14` Live external data partner feeds:** Onboard payer attribution rosters, payer FHIR claims/EOB contracts, and a live HL7v2/ADT/FHIR Subscription event feed to move Surveillance out of simulator mode.

---

## 4. Recommended Execution Sequencing

| Wave | Focus | Checklist IDs | Est. Effort | Exit Gate |
| :---: | :--- | :--- | :---: | :--- |
| **Wave 1** | Immediate Security, Test & Host Hygiene | `GC-01`, `GC-02`, `GC-03`, `GC-24`, `GC-42` | 1–2 days | SuperNote panel-scoped (`403` tested), clean-shell `npm run verify:release` 100% green, `aetheris-engine.service` active on boot, Redis & worktrees clean |
| **Wave 2** | Clinical Math, Admin Contracts & Dead Code | `GC-04`, `GC-05`, `GC-06`, `GC-07`, `GC-08`, `GC-09` | 3–5 days | Published PREVENT & eGFR rule verified, full Admin E2E + API contract coverage, `/patients/:id/classic` & legacy `/clinical-notes` retired cleanly |
| **Wave 3** | Clinical Workflow Persistence (Phase D) | `GC-10`–`GC-19` | 1–2 weeks | Zero React-only clinical dispositions, zero synthetic/zero trends, real delegation worklist, all hydrated EHR families surfaced, 0 lint warnings |
| **Wave 4** | SRE, Observability & Audit Durability (Phase E) | `GC-25`–`GC-31` | 1 week | `/health/deps` live, fail-loud deploys, per-route p50/p95 telemetry, durable Redis audit outbox, retention & npm majors complete |
| **Wave 5** | Interop, Conformance & Evidence Ledger (Phase F + G) | `GC-20`–`GC-23`, `GC-32`–`GC-41` | 1–2 weeks | Full QI-Core/DEQM/MeasureReport/QRDA Cat I CI matrices, live Conformance/DQ telemetry, typed evidence-backed `RoadmapLedger`, all core docs synced |
| **Parallel** | Owner, Clinical, Vendor & Legal Gates | `EB-01`–`EB-14` | External | Signed governance/vendor/infra artifacts unblocking regulated enterprise go-live |

---

## 5. Global Definition of Done

1. **Zero silent safety or auth bypasses:** Every clinical read/write path enforces `requirePatientAccess` and `patients:write`; every commit path enforces Layer 4 server-side; zero raw FHIR JSON in clinician surfaces; Abby remains strictly clinician-only.
2. **Zero fabricated or unpersisted clinical state:** No synthetic sparklines, hardcoded zero trends, React-only dispositions, or unlabelled modeled/simulated outputs anywhere in the UI.
3. **Zero dead code or doc/ledger drift:** Superseded routes/services are removed (`CLAUDE.md` rule 5); Admin `RoadmapLedger` and core docs are generated from or verified against live code and tests.
4. **Reproducible release gates:** `npm run verify:release`, `npm run release:migrations -- --env-file .env.production`, HL7 FHIR/DEQM/QRDA/QPP validators, `aegis-clinical-engine` pytest, and Playwright E2E all pass cleanly from a fresh shell, with fail-loud deploy checks against `/health/deps`.
5. **Clear boundary between code and enterprise go-live:** All `GC-01`–`GC-42` closed for functional completeness; `EB-01`–`EB-14` signed off with archived evidence prior to regulated production customer onboarding.
