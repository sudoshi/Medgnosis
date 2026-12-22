# Medgnosis Current-State Index

Last updated: 2026-12-22

## Purpose

This index points to the active current-state, completion, and operations docs
for Medgnosis. Use it before starting new implementation work so older plans and
devlogs do not override the current codebase state.

## Active Completion Track

- **[Global Completion Checklist (2026-12-22)](plans/2026-12-22-global-completion-checklist.md) — ACTIVE master tracker.** All **42/42 in-code items (`GC-01`–`GC-42`)** are verified and merged on `main`; **13 external/enterprise go-live gates (`EB-01`–`EB-03`, `EB-05`–`EB-14`)** remain tracked separately in [EXTERNAL-BLOCKED-ITEMS.md](EXTERNAL-BLOCKED-ITEMS.md) (`EB-04` ratified 2026-12-22). SQL is the sole quality-measure evaluator (CQL, QDM bridge, semantic-drift review, and CMS122 CQL promotion were permanently retired on 2026-12-20).
- [Known Limitations](../KNOWN-LIMITATIONS.md) - transparent operational boundaries surfaced in-app on Release Info.
- [Admin Operator Guide](../ADMIN-OPERATOR-GUIDE.md) - 3-pillar 15-page Admin Console operations & daily checks.
- [SQL Measure Governance](../SQL-MEASURE-GOVERNANCE.md) - SQL-authoritative measure lifecycle, `MeasureReport`, DEQM, and QRDA/QPP governance.
- [Functional completion plan (2026-12-20)](plans/2026-12-20-medgnosis-functional-completion-plan.md) - superseded by the 2026-12-22 Global Completion Checklist (kept for audit trail).
- [Application completion plan (2026-06-18)](plans/2026-06-18-medgnosis-application-completion-plan.md) - historical ledger superseded by the 2026-12-22 Global Completion Checklist.
- [EHR integration current-state devlog](devlogs/2026-06-17-ehr-integration-current-state-devlog.md) - current EHR/SMART/Bulk/QDM integration status and gaps.
- [FHIR/QDM bridge completion devlog](devlogs/2026-06-18-fhir-qdm-dimensional-bridge-completion.md) - completed QDM/CQL shadow-governance milestone and CMS122 promotion hold evidence.
- [Worker restart runbook](runbooks/worker-restart.md) - production worker restart and post-restart evidence.
- [QRDA and QPP validation runbook](runbooks/qrda-qpp-validation.md) - local QRDA/QPP fixtures, structural validator scripts, and external Cypress/QPP handoff.
- [EHR Bulk replay and dead-letter runbook](runbooks/ehr-bulk-replay-dead-letter.md) - PHI-light Bulk import resume, QDM replay, and worker dead-letter triage.
- [EHR sync alerts and stale-data incident runbook](runbooks/ehr-sync-alerts-stale-data.md) - PHI-safe external alert routing, stale-data triage, and Bulk incident rehearsal checklist.
- [Role and permission matrix](runbooks/role-permission-matrix.md) - current route-family RBAC expectations and backend regression evidence.
- [Validation gates runbook](runbooks/validation-gates.md) - current command matrix for local/release validation.
- [Deployment runbooks](runbooks/deployment-runbooks.md) - normal deploy, rollback, DB migration failure recovery, worker restart, Solr core rebuild, CQL sidecar restart, EHR tenant incident, and Bulk replay command sequences.
- [Release checklist](runbooks/release-checklist.md) - ordered gate sequence (code gates, migration dry-run, standards validators, E2E, health, public smoke, rollback-readiness).
- [Environment separation](runbooks/environment-separation.md) - local/demo/staging/production env-file safety, EHR secret-reference strategy, and the no-demo-credentials-in-production rule.

## Active Implementation Plans

- [EHR integration implementation plan](plans/2026-06-16-ehr-integration-implementation-plan.md)
- [FHIR/QDM dimensional bridge implementation plan](plans/2026-06-17-fhir-qdm-dimensional-bridge-implementation-plan.md)
- [Phase 1 CQL engine plan](plans/2026-06-13-phase-1-cql-engine.md)
- [Phase 2 FHIR dQM plan](plans/2026-06-13-phase-2-fhir-dqm.md)
- [Phase 3 SMART/CDS Hooks/alert burden plan](plans/2026-06-14-phase-3-smart-cdshooks-alertburden.md)
- [UX/UI improvement plan](plans/2026-06-15-ux-ui-improvement-plan.md)

## Superseded / Historical Plans

These plans are kept for history but are not the active task list. Start from the
[application completion plan](plans/2026-06-18-medgnosis-application-completion-plan.md)
instead of reopening them.

- COMPLETED / shipped milestones (do not re-execute): the 2026-06-12 Geisinger
  CDS parity plan and its phase-1 through phase-8 plans, the 2026-06-12 VSAC
  value-sets integration plan, the 2026-06-12 clinical-fidelity hardening plan,
  and the 2026-06-13 phase-0 standards-foundation plan. Their outcomes are
  reflected in the current README and code; the completion plan tracks any
  residual work.
- SUPERSEDED design/UX plans: the 2026-03-12 Docker deployment plan (replaced by
  the current host-systemd deployment and the
  [deployment runbooks](runbooks/deployment-runbooks.md)), the 2026-03-12 Solr
  query-acceleration plan (shipped; operations now live in the
  [deployment runbooks](runbooks/deployment-runbooks.md) Solr section), the
  2026-03-13 measure-calculator-v2 plan (superseded by the QDM/CQL bridge track),
  and the 2026-06-13 shadcn-adoption migration plan. The original
  [DESIGNLOG](../DESIGNLOG.md) is a historical UI redesign log; its
  audit-reconciliation section (2026-06-26) marks its findings resolved or
  superseded.
- The 2026-06-19 EMPI/HIE connectivity architecture and the 2026-06-20 FHIR/EDW
  ingestion-expansion plan belong to the **parallel EMPI/identity track**, not the
  EHR completion track. Keep identity-merge policy decisions on that track.

## Current Authority Model

- **SQL star-schema measure results (`fact_measure_result.source = 'sql_bundle'`) are the ONLY quality-measure evaluator.** The CQL sidecar, QDM bridge, semantic-drift review, and CMS122 CQL promotion were permanently retired on 2026-12-20. FHIR `MeasureReport` (`$evaluate-measure`), Da Vinci DEQM 5.0.0 `$care-gaps`, QRDA Cat I/III, and QPP JSON outputs are generated directly from SQL results.
- **2026-12-22 Production Completion Checkpoint (Waves 1–5B merged to `main`):**
  - **Warehouse & Migrations:** **99 applied migrations (`001`–`100`), 0 pending** (including `097_condition_register_v28.sql`, `098_supernote_fhir_submissions.sql`, `099_cockpit_dispositions.sql`, `100_patient_gap_snapshots.sql`).
  - **Clinical Math & Safety:** Published AHA PREVENT 2024 equations (`preventr` exact parity), authoritative eGFR unification (`<=365d` lab else CKD-EPI 2021 + >30% discordance badge), Layer 4 server-side `HTTP 422` commit veto, SuperNote `requirePatientAccess` + `patients:write` + attested amendment/draft delete, retired classic patient chart and legacy `/api/v1/clinical-notes` SOAP routes.
  - **Clinical Workflow Persistence:** Persistent cockpit dispositions (`phm_edw.cockpit_disposition`), Care-Gap close/defer/exception UI, real care-team delegation worklist (`phm_edw.care_team_task`), extended EHR clinical resources tab (`EhrExtendedTab`), Close-the-Loop outcomes strip, Cohort preview/create builder, rules `RULE-012`/`013`/`014`, real nightly gap snapshots & measure historical deltas, honest Settings notification wiring + change-password UI.
  - **SRE, Observability & Security:** Systemd-managed `aetheris-engine.service` (`:8010`), clean Redis queues, admin-authenticated `/health/deps`, fail-loud auto-deploy & production deploy with rollback + local/public HTTP 200 gate, PHI-free per-route p50/p95 telemetry, durable Redis audit outbox (`audit-outbox` worker), nightly `mat_views` ETL schedule, opt-in nightly data retention (`RETENTION_PURGE_ENABLED=false` default), and **0 critical / 0 high `npm audit` advisories**.
  - **Interoperability & Standards Conformance:** Tenant-configurable SMART `fhirUser`/PCP attribution policy (`smartUserPolicy.ts`), verified multi-100k Bulk batched drain loop, SanteMPI labeled-pair calibration suite (`MPI_ENABLED=false` default), HL7 Validator `v6.9.10` passing **13/13 US Core 7.0.0 / QI-Core 7.0.2** fixtures and **3/3 Da Vinci DEQM 5.0.0** bundles at `0 errors, 0 warnings`, structured QDM QRDA Cat I, public SMART Health IT R4 discovery/PKCE CI regression, recorded validator telemetry + live 5-test DQ scorecard.
  - **Source of Truth:** Evidence-backed read-only `RoadmapLedger` from `@medgnosis/shared`, single-sourced RBAC definitions (`packages/shared/src/auth/rbac.ts`), published `KNOWN-LIMITATIONS.md`, `ADMIN-OPERATOR-GUIDE.md`, and `SQL-MEASURE-GOVERNANCE.md`, clean-shell `env -u DATABASE_URL npm run verify:release` (0 lint errors/warnings), and **52/52 Playwright E2E tests** passing.
- EHR integration has tenant registry, strict SMART launch validation, short-lived
  app handoff binding, initial SMART launch Patient import/crosswalk, bounded
  launch-context staging for supported patient-context resources with first-pass
  EDW hydration and automatic QDM replay, backend-services queued refresh with
  continuation jobs, recent tenant ingest-run sync visibility, diagnostics,
  tenant readiness evidence, onboarding scripts, SMART lifecycle audit/rate
  limits, Bulk kickoff/polling ledger support, completed-job NDJSON import
  worker support, manual/admin Bulk kickoff, vendor-safe worker polling,
  PHI-safe automated Bulk worker audit, automatic import enqueue on completion,
  manual completed-job import replay, failed-file-only resume, active-job
  cancellation, tenant-specific recurring Bulk schedules, optional manifest
  checksum/size validation, Bulk deleted-output tombstone processing for
  crosswalk-mapped EDW rows, Bulk Patient EMPI/crosswalk seeding, and admin
  Bulk job/file/schedule visibility with worker failure/overdue-poll sync metrics.
  First-pass EDW hydration now includes `DocumentReference`, `DiagnosticReport`,
  `MedicationDispense`, and `MedicationAdministration` in addition to the core
  patient workspace resources.
- Production checkpoint on 2026-06-25 deployed `e467846`; production migrations
  are current through `091_ehr_medication_events.sql`, post-deploy migration
  dry-run reported 90 applied migrations and no pending migrations, and both
  local and public health endpoints returned healthy.
  The EHR sync-status surface now includes bounded patient/resource rollups with
  stale-patient counts in addition to tenant/resource rollups.
- Follow-up production checkpoint on 2026-06-25 deployed the patient/resource
  sync-rollup application release `25b6f7d`; `medgnosis-api`,
  `medgnosis-worker`, and `medgnosis-auto-deploy` were active, public health was
  healthy, and production migration dry-run still reported no pending migrations.
- Follow-up production checkpoint on 2026-06-25 deployed the sync-status
  drilldown release `ab87e84`; tenant sync status now returns bounded crosswalk
  conflict targets, stale patient/resource drilldowns, and structured sync issue
  source/recommended-action metadata. Focused API tests, API/web typechecks,
  API/web lint, API/web builds, `git diff --check`, a read-only production
  tenant-2 service probe, `./scripts/deploy-production.sh`, public health,
  service status, and production migration dry-run passed; production still
  reports 90 applied migrations and no pending migrations.
- Follow-up production checkpoint on 2026-06-25 deployed the Bulk replay
  drilldown release `9ba7246`; Bulk job status now returns import/QDM replay
  summaries, poll-count and normalized-row visibility, a QDM replay action for
  linked Bulk ingest runs, durable manual QDM replay metadata, and the EHR Bulk
  replay and dead-letter runbook. Focused API tests, full `npm run test`,
  API/web typechecks, API/web lint, API/web builds, `git diff --check`, a
  read-only production tenant-2 Bulk summary probe, `./scripts/deploy-production.sh`,
  public health, service status, and production migration dry-run passed;
  production still reports 90 applied migrations and no pending migrations.
- Follow-up production checkpoint on 2026-06-25 deployed the ingest-run
  drilldown release `95af0de`; recent EHR ingest runs now return PHI-light
  operational summaries, selectable keyboard-accessible run details outside the
  Bulk table, context/EDW/QDM counts, QDM replay state, linked Bulk job ids,
  recommended actions, and an ingest-run QDM replay control. Focused API tests,
  full `npm run test`, API/web typechecks, API/web lint, API/web builds,
  `git diff --check`, a read-only production tenant-2 ingest-run summary probe,
  `./scripts/deploy-production.sh`, public health, service status, and
  production migration dry-run passed; production still reports 90 applied
  migrations and no pending migrations.
- Follow-up production checkpoint on 2026-06-25 deployed the readiness token
  diagnostics release `1c560e0`; tenant readiness evidence now includes
  previous-snapshot CapabilityStatement drift, required Bulk resource capability
  coverage, backend-services credential/token age evidence, aggregate Bulk
  diagnostics, and an explicit audited backend token-check admin action. Focused
  API tests, full `npm run test`, API/web typechecks, API/web lint, API/web
  builds, `git diff --check`, a read-only production tenant-2 readiness probe,
  `./scripts/deploy-production.sh`, public health, service status, and
  production migration dry-run passed; production still reports 90 applied
  migrations and no pending migrations.
- Follow-up production checkpoint on 2026-06-25 deployed the EHR sync alert
  dispatch release `1eba305`; System Health now includes EHR Sync Alerts
  configuration and last-dispatch state, admins can manually dispatch PHI-safe
  aggregate alert snapshots, nightly dispatch is available behind explicit env
  flags, webhook payloads are signed when `EHR_SYNC_ALERT_WEBHOOK_SECRET` is set,
  and the stale-data/Bulk incident runbook is linked from this index. Focused
  API/web tests, full `npm run test`, API/web typechecks, API/web lint, API/web
  builds, and `git diff --check` passed before release.
- Follow-up continuation added PHI-safe failed FHIR read/search and backend-token
  request audit rows plus EHR sync-alert summaries for FHIR 401/403/429, backend
  token auth failures, rate-limit spikes, and repeated FHIR network failures.
- This continuation adds PHI-safe QDM/CQL promotion attempt audits for validated
  dry-run, promoted, and failed CQL-authoritative promotion requests, with
  aggregate-only coverage, materialization, and guardrail-failure metadata.
- Follow-up continuation added PHI-safe EHR tenant mutation audit coverage for
  tenant/client upserts, diagnostics/test-connection actions, backend-token
  checks, manual refresh/replay controls, QDM/CQL load actions, Bulk
  schedule/export/import/resume/cancel controls, and worker-adjacent state
  transitions. Audit details record tenant/org/vendor, action flags, ids,
  statuses, and aggregate counts only; they do not store secrets, tokens, raw
  FHIR/NDJSON payloads, patient identifiers, group identifiers, or engine URLs.
- Follow-up continuation added API PHI redaction hardening for production Pino
  structured logs and Sentry error telemetry. Shared redaction configuration now
  covers common auth/secrets/patient identifiers, request query/params/body
  fields, settings secrets, and server-error message/stack paths, while Sentry
  `beforeSend` and captured exception context are sanitized before delivery.
- Follow-up continuation tightened production HTTP hardening. API Helmet options
  now use an explicit production CSP with named script/connect/img/font/form
  directives, HSTS remains production-only, local/test CSP remains disabled for
  tooling, and Swagger registration is blocked in production even if
  `SWAGGER_ENABLED=true` is accidentally set.
- Follow-up continuation closed the public auth exposure policy gap.
  `/auth/providers` now returns effective public-registration and demo quick-fill
  policy, production public registration requires both
  `PUBLIC_REGISTRATION_ENABLED=true` and
  `PUBLIC_REGISTRATION_ALLOW_PRODUCTION=true`, demo quick-fill is suppressed in
  production, and the login/register UI hides or blocks those surfaces when the
  backend policy disables them.
- Follow-up continuation documented the backend role/permission matrix and added
  regression coverage for admin-role inheritance, super-admin-only auth-provider
  governance, super-admin grants, EHR admin inheritance, and Bulk tenant/org
  mismatch rejection before import side effects.
- Follow-up continuation added auth-provider last-test evidence to System
  Health. OIDC provider tests now write PHI-free success/failure evidence, auth
  health aggregates provider status, and the admin System Health tab shows
  provider availability, issuer/error detail, and latest test timing.
- Follow-up continuation added OIDC JIT and group reconciliation regression
  coverage for denied groups, active analyst/admin JIT creation, inactive mapped
  account denial, additive admin promotion, super-admin preservation, and email
  alias linking.
- Follow-up continuation closed another admin audit gap: admin user profile
  updates and user deactivation now emit PHI-light audit rows with role/active
  state and changed-field categories rather than email or name details.
- Follow-up continuation scoped admin-user listing/mutations/invite controls and
  actor-user audit-log reads by org for normal admins while keeping
  `super_admin` global, including regression coverage for org-scoped reads,
  out-of-org mutation denial, malformed org claims, super-admin target-org user
  creation, and global super-admin audit visibility.
- Follow-up continuation added PHI-light audit rows and regression coverage for
  remaining admin FHIR endpoint mutations, auth-provider test attempts,
  materialized-view refresh runs, clinical-note lifecycle mutations, and manual
  surveillance tick runs. Audit details intentionally avoid endpoint URLs,
  provider test error text, SOAP note content, chief complaint text, and
  amendment reason text.
- Follow-up continuation expanded Playwright coverage with configurable E2E
  ports and a catch-all mocked authenticated protected-route smoke that walks
  every top-level protected route in `apps/web/src/App.tsx` without production
  credentials or API proxy leakage.
- Follow-up continuation added role-based Playwright workflow coverage with
  provider, analyst, normal-admin, and super-admin session fixtures. The focused
  spec proves provider patient-detail access, analyst measure/population access,
  non-admin Admin nav suppression and `/admin` redirect, normal-admin operations
  without the super-admin-only Auth Providers tab, and super-admin Auth
  Providers visibility.
- Follow-up continuation extended System Health with a Standards Readiness
  section for CQL, FHIR, and DEQM. The API reports CQL smoke-asset presence and
  optional runtime URL configuration, FHIR US Core/QI-Core validator script plus
  fixture availability, and Da Vinci DEQM validator script plus Gaps-in-Care
  fixture availability; the admin tab renders the readiness rows and operator
  validation commands without running expensive validators on every health poll.
- Follow-up continuation extended System Health runtime detail with Redis alert
  pub/sub counts, configured Redis endpoint display, configured Solr core names
  and per-core health, plus repeatable queue next-run and latest-completed
  timestamps for scheduler-style queues.
- Follow-up continuation extended System Health with aggregate EHR/FHIR tenant
  readiness. The API/UI now report disabled, degraded, blocked, and healthy
  tenant states from stored SMART discovery, CapabilityStatement, backend
  services, token metadata, SMART launch audit/session, and required Bulk
  resource coverage evidence, plus PHI-safe 24-hour FHIR API and backend-token
  failure counts, without calling live vendor diagnostics or EMPI services
  during the health poll.
- Follow-up continuation added release-evidence hardening for background workers
  and migration checks. The worker entrypoint now uses an import-safe lazy
  registry with focused boot/cleanup smoke tests, and `npm run release:migrations -- --env-file .env.production`
  runs migration list plus dry-run with a parsed env file instead of
  shell-sourcing production values.
  The production check reported 91 applied migrations and no pending
  migrations without the previous OIDC group shell warnings.
- Follow-up continuation added a fully mocked admin operational Playwright
  release smoke that loads System Health, EHR Integrations, and Measure
  Governance under a seeded admin session, dispatches the EHR sync alert
  snapshot, and fails on any unhandled `/api/v1/**` request. This is local
  frontend release evidence only; it does not use production credentials, call
  live vendor diagnostics, or touch the parallel EMPI track.
- Follow-up continuation hardened the non-EMPI admin OMOP de-identified cohort
  POST contract. The route now validates bounded cohort criteria before service
  calls and emits only aggregate audit details for the generated extract:
  presence of age bounds, condition-filter count, and returned row count. Raw
  condition codes are not persisted in audit details.
- Follow-up continuation made the role/admin E2E release-smoke path explicit in
  CI. `npm run test:e2e:release --workspace=apps/web` runs the role workflow and
  admin operational smoke specs before the full web E2E suite on `main` pushes,
  proving at least one role-based happy path and one admin operational path.
- Follow-up continuation added local structural reporting validation to CI. The
  new Reporting Conformance job runs `./scripts/qrda-validate.sh` and
  `./scripts/qpp-validate.sh` for deterministic QRDA Cat I/Cat III XML and QPP
  JSON fixtures; official Cypress CVU+ and QPP sandbox/API validation remain
  opt-in until external tools and credentials are configured.
- Follow-up continuation stabilized the existing FHIR Conformance CI job by
  defaulting `./scripts/fhir-validate.sh` and `./scripts/deqm-validate.sh` to
  offline terminology plus no terminology cache. The change preserves local
  US Core/QI-Core and DEQM profile/structure gates while avoiding release
  failures caused by transient `tx.fhir.org` timeout/cache-session errors; live
  terminology validation remains available through explicit env overrides.
- Follow-up continuation resolved the Turbo cache release-evidence decision by
  adding `npm run verify:release`, which forces root typecheck, lint, test, and
  build tasks to execute. The shorter root commands remain acceptable for fast
  local assessment, but release checklists now point at the no-cache aggregate
  gate.
- Follow-up continuation added PHI-safe auth/session audit hardening. Known-user
  local login failures, MFA verification and disable failures, refresh-token
  rotation/replay/expiry/MFA-gate/user-missing branches, rejected password
  changes, public registration creation, session revoke misses, and preference
  updates now emit route-level audit rows with aggregate or internal-id details
  only. Anti-enumeration and untrusted-token branches carry explicit no-audit
  rationale comments, and OIDC callback success audit details no longer store raw
  email claims.
- Follow-up continuation tightened non-EMPI mutation audit payloads. CDS feedback
  now emits a PHI-safe route-level audit row, admin measure refresh uses the
  request audit helper instead of a direct insert, and clinical-note, generated
  order, cohort message, population-finder accept, MTM advance, auto-order
  disenroll, invite, and refresh-token audit details use aggregate/bound flags
  instead of patient, care-gap, order-set, provider, diagnosis, note-content,
  session, or invite identifiers. Focused route/service validation passed 7 API
  files and 136 tests; full follow-up gates also passed with API 117 files/901
  tests, web 27 files/47 tests, shared 43 tests, Solr 18 tests, and one skipped
  API smoke.
- Follow-up continuation tightened EHR-specific audit redaction. Backend token
  checks and Bulk cancellations no longer persist token metadata ids in
  `audit_log`; SMART launch start no longer persists launch session ids; SMART
  callback denials no longer persist provider-supplied error text; and EHR sync
  alert dispatch audit details no longer persist webhook endpoint hosts or raw
  dispatch error strings. Focused EHR validation passed 4 API files and 68
  tests; full follow-up gates passed with API 117 files/903 tests, web 27
  files/47 tests, shared 43 tests, Solr 18 tests, and one skipped API smoke.
- Follow-up production checkpoint on 2026-06-26 deployed EHR audit-redaction
  release `737dfde`; the deploy script passed, all three production services
  were active, production migration dry-run reported 91 applied migrations and
  no pending migrations, public health was healthy, and
  `/api/v1/auth/providers` returned local plus Authentik enabled with public
  registration and demo quick-fill disabled. Sourcing `.env.production` still
  emits the existing lines 84/85 warnings.
- Follow-up production checkpoint on 2026-06-26 deployed non-EMPI mutation audit
  hardening release `0e82fb3`; the deploy script passed, all three production
  services were active, production migration dry-run reported 91 applied
  migrations and no pending migrations, public health was healthy, and
  `/api/v1/auth/providers` returned local plus Authentik enabled with public
  registration and demo quick-fill disabled. Sourcing `.env.production` still
  emits the existing lines 84/85 warnings.
- Follow-up production checkpoint on 2026-06-26 deployed auth/session audit
  hardening release `8d6ee91`; full root gates passed, production migration
  list reported 91 applied migrations and no pending migrations, the deploy
  script passed, `medgnosis-api`, `medgnosis-worker`, and
  `medgnosis-auto-deploy` were active, public health was healthy, and
  `/api/v1/auth/providers` returned local plus Authentik enabled with public
  registration and demo quick-fill disabled.
- EMPI Phase 0 schema is deployed. Legacy patient identity backfill is available
  as an explicit operator script, `npm run db:backfill-empi -- --dry-run`, but
  has not been applied to production.
- EHR production completion still requires remaining EDW/local-matching breadth
  for tenant-specific patient-detail needs, exercised Bulk replay/dead-letter
  incident evidence, vendor sandbox evidence, vendor tombstone edge-case
  evidence, a configured external alert destination, and live stale-data/Bulk
  incident evidence using the new runbook.

## Remaining External Go-Live Priorities (`EB-01`–`EB-03`, `EB-05`–`EB-14`)

All 42 in-code checklist items (`GC-01`–`GC-42`) are complete. Remaining work before regulated enterprise customer go-live consists of the 13 external/organizational gates tracked in [EXTERNAL-BLOCKED-ITEMS.md](EXTERNAL-BLOCKED-ITEMS.md):

1. Authorize provider identity binding (`app_users.provider_id`, `EB-01`) and flip `AETHERIS_DEMO_ARCHETYPES=false` in clinical production (`EB-02`).
2. Schedule maintenance-window patient-leading indexes on `procedure_performed` and `immunization` (`EB-03`).
3. Onboard live Epic / Oracle Health sandbox credentials and capture interactive SMART launch + FHIR write-back evidence (`EB-05`).
4. Execute official Cypress CVU+ and CMS QPP sandbox validation for the target reporting year (`EB-06`).
5. Configure live external alert webhooks (`EHR_SYNC_ALERT_WEBHOOK_URL`), execute stale-data/Bulk incident rehearsals (`EB-07`), and complete the 345 GB PG restore + Solr rebuild drills (`EB-08`).
6. Complete compliance retention sign-off (`EB-09`), HIPAA/BAA evidence package (`EB-10`), clinical safety governance sign-off (`EB-11`), customer pilot pack (`EB-12`), UDAP/TEFCA CA enrollment (`EB-13`), and live payer/ADT/FHIR Subscription event feeds (`EB-14`).
