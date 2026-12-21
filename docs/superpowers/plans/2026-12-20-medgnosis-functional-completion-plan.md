# Medgnosis Functional Completion Plan (Post-Aetheris)

- **Date:** 2026-12-20
- **Baseline:** `main` @ `70c15d2` (deployed, prod `/health` 200, CI + Migration Check green)
- **Supersedes as the active task list:** `2026-06-18-medgnosis-application-completion-plan.md`
  (kept as the item-level ledger; housekeeping changes listed in §7) and
  `2026-12-20-medgnosis-aetheris-overhaul-plan.md` (complete; `feat/aetheris-overhaul` merged).
- **Research basis:** four read-only audits at `70c15d2`. Each covered one area:
  1. every unchecked completion-plan item (107);
  2. every Admin roadmap ledger claim (60);
  3. route-by-route UI wiring and fake behavior;
  4. live runtime, CI, migrations and workers.

  P0 findings below were re-verified by hand against source.

> **Working rule:** the auto-deploy daemon ships any `.ts/.tsx/.css/.html` change under
> `apps/*/src` and `packages/*/src` within 60 s, regardless of branch. All work in this plan
> is done in a `git worktree` (e.g. `../Medgnosis-fc`) and merged to `main` per phase.

---

## 1. Where "41/60 deliverables" comes from

`apps/web/src/pages/admin/RoadmapTab.tsx` (rendered by `/admin/ops/release` →
`ops/ReleaseInfoPage.tsx`):

- `INITIAL_ROADMAP_ITEMS` is a **hardcoded array of 15 items × exactly 4 tasks = 60**.
- The counter is `items.flatMap(i => i.tasks).filter(t => t.done).length` → **41**.
  - 8 items "complete" × 4 = 32
  - CMS122 drift 2, QDM expansion 1, Prod onboarding 1, Validators 0, Scheduled ops 1,
    Payer/ADT 1, Release 3 → +9
- "Application Readiness %" is a different number: items with `status === 'complete'` / 15 =
  8/15 = **53%**.
- Nothing is computed from code, tests, the DB, or the completion plan. The 4-tasks-per-item
  shape is editorial, so the denominator 60 has no meaning beyond "15 headings × 4 bullets".
- The inline status dropdown only mutates React state and resets on reload.

### Is 41 true?

A claim-by-claim check against code gives **~38/60 actually done (31/60 strictly)**:

| Verdict | Count | Items |
|---|---:|---|
| Verified | 36 | Includes 7 with material caveats (#22, #24, #34, #49, #51, #57, #58) |
| Overstated (marked done, isn't) | 4 | #8 Gemini "escalation" (it's an alternate provider, no BAA gate); #10 Care Lists 6M trend (synthesized from `patient_id*31%7`, no history); #16 Surveillance/DQ (simulator default; DQ scorecard = 5 static rows from migration 043); #30 Measure Governance promotion/drift UI (now unreachable) |
| Unverifiable in code | 1 | #5 Ollama version / GPU latency |
| Understated (marked open, is done/partial) | 2 + 4 | Done: #46 DEQM validator samples (in CI), #51 stale/failed-run alerting (built, off by default). Partial: #38 negation fixtures, #43 sandbox evidence, #45 QI-Core fixtures (3, not a matrix), #50 nightly cron exists |

Item-level descriptions are also stale:
- "All 11 Admin tabs" → there are now 15 console pages.
- "Production deploys gated by typecheck/lint/E2E/migration dry-run" → `auto-deploy.sh` runs
  only build + local health. CI runs after the fact.
- The E2E admin smoke runs entirely against mocks.

**Fix:** Phase G replaces the static ledger with this plan's phases as the source, with
per-task evidence links and no fake inline status editing.

---

## 2. Current state in one page

**Solid and live:**
- Auth/OIDC/MFA.
- Patient search (Solr).
- Measures, Bundles, Population Finder, Close-the-Loop, Anticipatory/AMP, Data Quality,
  Coding/V28, Alerts.
- Encounter Note / SuperNote.
- Patient cockpit for **any** patient (not just the 4 archetypes).
- EHR tenant registry / SMART / Backend Services / Bulk ledger (Epic sandbox tenant 2 proven).
- QDM bridge + CQL shadow (SQL authoritative by default).
- Aetheris sidecar on `:8010` with medgemma2 on GPU.
- Abby 2.0.
- 17 BullMQ workers; nightly 02:00 + 5-min surveillance.
- 93/93 migrations applied.
- `tsc` clean for api + web.

**What's wrong, grouped:**

| Group | Finding | Evidence |
|---|---|---|
| **Safety** | Cockpit "Commit to EHR" never sends `proposedTherapies`, so the Layer 4 drug-safety veto loops over an empty array | `PatientTodoDrawer.tsx:238-249` vs `routes/cockpit/index.ts:231,256` |
| **Safety** | `commit-todo` inserts client-supplied ICD-10s as active chronic problems: no server re-derivation, no provenance, provider fallback `2816` | `routes/cockpit/index.ts:202-355, 292` |
| **Safety** | `patients:write` is declared but never enforced; analysts can mutate clinical data | `services/auth/permissions.ts:11`, `utils/authz.ts:109` |
| **Truthfulness** | "EHR FHIR R4 synced" / "FHIR R4 Task sync ready" messages; nothing is sent to an EHR | `routes/cockpit/index.ts:120-140, 353`; `PatientTodoDrawer.tsx:300` |
| **Truthfulness** | Panel Command (`/dashboard`, the default home) KPIs are constants/floors/scaled counts, labeled `live_edw_hybrid`; always injects `SYN-AETH-*` demo patients; "top leverage" = unordered 800-row sample | `services/clinicalCore/panelCommand.ts:73-137, 256-517` |
| **Truthfulness** | Cockpit missing-lab defaults (SBP 128, eGFR 80, HbA1c 5.5) make missing look normal; colonoscopy/mammogram always overdue and lung CT/AAA never fire for real patients | `patientCockpit.ts:700, 735, 1025-1032, 1316-1348` |
| **Truthfulness** | Surveillance shows a live dot over simulated vitals; "Advance stream" writes random-walk data to `phm_rt` | `SurveillancePage.tsx:412, 452-470`; `services/surveillance.ts:147` |
| **PHI** | Abby sends name/DOB/MRN to Gemini/OpenAI with no BAA gate (Anthropic has one); search grounding on by default; saved `ai_provider_settings` never read by Abby | `routes/abby/index.ts:332-378`; `contextBuilder.ts:91`; `config.ts:133` |
| **PHI** | Access JWT (`/ws?token=`) written in plaintext to the API journal | `journalctl -u medgnosis-api` |
| **Regression** | Admin rebuild (`44bb485`) unrouted `AdminPage.tsx`. Lost from the UI: measure CQL promotion, semantic-drift worklist/reviews, QDM bridge status/issue triage; Bulk replay/resume/cancel, Bulk schedule create; FHIR endpoint CRUD; mat-view refresh; tenant discover/test-connection. APIs intact, ~4k lines of dead tab code | `App.tsx:111-130`; `MeasureGovernanceTab.tsx`, `EhrIntegrationsTab.tsx` |
| **Broken wiring** | Alert slide-over Acknowledge sends `PATCH`; route is `POST` → 404 | `AlertSlideOver.tsx:46` vs `routes/alerts/index.ts:52` |
| **Broken wiring** | Admin HL7v2 ingest sends `{ raw }`; server reads `body.message` → 400 | `ClinicalInteropPage.tsx:293` vs `routes/surveillance/index.ts:106` |
| **Broken wiring** | "SMART discovery refresh" calls `GET diagnostics`, not `POST /discover` | `ClinicalInteropPage.tsx:242-245` |
| **Broken wiring** | Solr CDC selects `mo.order_datetime` (column is `start_datetime`); 667 queued events stuck | `packages/solr/src/sync/cdc-listener.ts:262` |
| **Ops** | SanteMPI audit watchdog timer dead since Dec 9 ("unit to trigger vanished"), not wanted by `timers.target`; MPI is enabled | `scripts/santempi-audit-watchdog.timer` (uncommitted edit pending) |
| **Ops** | Uncommitted: `docker-compose.yml` restart policy → `"no"`, watchdog timer cadence; untracked `aetheris/.../uv.lock` | `git status` |
| **Ops** | 60 failed surveillance jobs (PG `CONNECT_TIMEOUT` Dec 19); 31 leftover nightly repeat keys; stale `mindlog-*` queues in the shared Redis | Redis |
| **Local-only state** | Cockpit dispositions (Snooze 90d / Does Not Have / Dismiss / CDS override reason) live only in React state; no persist, no audit | `PatientSections.tsx:652, 755-848, 183-194` |
| **Local-only state** | Settings notification/data toggles persisted but never read; roadmap dropdown local-only; Abby threads/tasks in localStorage | `SettingsPage.tsx:287-305, 382-394` |

---

## 3. Phased plan

Order is by clinical risk first, then restoring what used to work, then completing workflows.
Each phase is one worktree branch → merge → auto-deploy → prod health + targeted smoke →
devlog entry. Every task ships with a regression test.

### Phase A — Clinical safety & truthfulness (P0)

Goal: nothing on screen claims a check, a sync, or a number that didn't happen.

**Status 2026-12-20:** A1–A9 shipped and deployed. Batch 1 (A1–A4, A9) is `0de1e06`, with
migration 095 applied to prod. Batch 2 (A5–A8) is `6580f99`. A10 and A11 were found during the
work and are still open. Deviations and findings:

- A1: the drawer sends intervention ids only. The server maps them to therapies
  (`interventionTherapies.ts`) and runs the gate on its own mapping, so the client
  can't send a dose to suppress a veto. A route-aware NSAID veto was added.
- A5: `AETHERIS_DEMO_ARCHETYPES` defaults to **true**, not false, so today's demo keeps
  working. **Owner decision:** set it false for any clinical deployment.
  Three Panel Command queues were silently 0 because of SQL errors on status values (fixed).
  CRC, mammography, Shingrix, AAA and FIB-4 sectors have no measure behind them and show
  "No measure data".
- A6: deriving colonoscopy/mammogram/immunization history is **deferred**.
  `phm_edw.procedure_performed` (195 M rows) and `phm_edw.immunization` (14.7 M) have no
  `patient_id` index, so those items report `needs_history`. **Owner decision:** create
  `procedure_performed(patient_id, procedure_id) WHERE active_ind='Y'` and an immunization
  patient index in a maintenance window (heavy build I/O on the NVMe).
- A7: the tick is also refused (409) whenever the source is a real feed, in any environment.
- A8: the streaming chat route had its own Gemini path that skipped the gate; both routes now
  share `executeAbbyTurn`. In de-identified mode the clinician's own typed message and history
  still go to the provider, and the UI tells them not to type identifiers. Cloud STT/TTS
  return 412 without a BAA. Prod runs local Ollama, so prod `phiMode` is `full`.

- [x] **A1 Layer 4 on commit.**
  - Drawer sends staged What-If therapies as `proposedTherapies: [{ ingredient, dailyDoseMg }]`,
    which means therapy items need an RxNorm ingredient on the intervention model.
  - Server **rejects** (422) any therapy-type intervention that arrives without an
    ingredient, instead of silently skipping the veto.
  - Tests: allergy veto, renal (eGFR) veto, K⁺ veto through the HTTP route.
- [x] **A2 Server-derived problem-list writes.**
  - `commit-todo` accepts only `conditionId`s present in the server's own
    `unlistedConditions` for that patient. Client-sent ICD-10/name are ignored.
  - Migration adds `source` (`aetheris_cockpit`), `source_evidence_ref`, `entered_by_user_id`
    to the problem-list write.
  - Remove the `?? 2816` provider fallback: 422 if no provider can be resolved.
- [x] **A3 Enforce `patients:write`.** Add a `requirePermission('patients:write')` preHandler on
  every clinical mutation: care gaps, notes, orders, problem list, cockpit commit/delegate,
  close-the-loop resolve, population-finder dispositions. Route-family test matrix in
  `utils/authz.test.ts`.
- [x] **A4 Honest integration labels.**
  - Replace "EHR FHIR R4 synced", "FHIR R4 Task sync ready" and the static "Host EHR
    Connected · FHIR R4 Auto-Mapped" with "Saved to Medgnosis (not sent to EHR)".
  - Show EHR write-back only when a tenant with write scope actually received it, which is
    future work.
- [x] **A5 Panel Command de-fabrication.** For each KPI either:
  - compute it from data (panel size, today's schedule from encounters, open loops / AMP /
    MTM / alerts **filtered by provider**); or
  - mark it `modeled` with a visible "Modeled estimate" chip; or
  - remove it.

  Also:
  - Rank "top leverage" with an `ORDER BY` on risk/gap burden within the provider panel.
  - Archetype injection only when `AETHERIS_DEMO_ARCHETYPES=true` (default false in prod).
  - Set `dataSource` honestly.
- [x] **A6 Missing ≠ normal.** Cockpit returns `null` + "No result on file" for missing
  analytes. Calculators that need them report "insufficient data". Derive colonoscopy and
  mammogram history from procedure/observation tables. Lung CT / AAA use smoking history
  from observations when present, otherwise "unknown".
- [x] **A7 Surveillance source banner.** When the source is the simulator, show "SIMULATED
  DATA" in place of the live dot. "Advance stream" is admin-only and non-prod-gated
  (`SURVEILLANCE_ALLOW_SIMULATOR_TICK`).
- [x] **A8 Cloud AI PHI gate.**
  - `GEMINI_BAA_SIGNED` / `OPENAI_BAA_SIGNED`, mirroring Anthropic; without one, Abby sends
    de-identified context only.
  - Search grounding defaults off.
  - Abby reads `ai_provider_settings` (migration 094) as the runtime override.
  - Add an AI-output disclaimer in the Abby panel and cockpit synthesis (completion-plan
    item 543).
- [x] **A9 Redact `token` query param** in Fastify request/error serializers. Test that
  a logged `/ws?token=` URL is masked.

- [ ] **A10 Implement the published AHA PREVENT equations** (Khan et al., *Circulation* 2024):
  10- and 30-year total CVD, ASCVD and HF, base and full models.
  - Today `calcPreventCvd` is a hand-tuned heuristic that was labelled "AHA PREVENT", and the
    HTI-1 registry claimed it was validated. Both now say "PREVENT-inspired heuristic".
  - Port coefficients from a vetted reference implementation (e.g. the `preventr` R package or
    the AHA supplement). Never transcribe them from memory.
  - Golden-vector tests come from the reference. Restore the "AHA PREVENT" label and the HTI-1
    validation text only after those tests pass.
- [ ] **A11 eGFR source discordance.** The cockpit shows a CKD-EPI 2021 eGFR recomputed from
  creatinine, while KDIGO staging, the CKD ghost condition and SGLT2i triggers use the
  lab-reported eGFR.
  - Prod patient 5001: CKD-EPI 16.9 vs reported eGFR in G2 (Synthea creatinine/eGFR are
    inconsistent).
  - Pick one authoritative eGFR (reported if dated within N days, else computed). Show a
    discordance flag when the two differ by more than 30 %. Never stage on one and display
    the other. Needs a clinical sign-off on the rule.

Exit: tests for A1–A9 ✅; Playwright cockpit commit spec asserts the veto path and honest
labels ✅; prod smoke on one real (non-archetype) patient ✅ (patient 5001, 597 ms;
CKM `assumed_optional`, screening `needs_history`, surfaced A11).

### Phase B — Admin console: restore, retire, remove (P0/P1)

**Re-audit 2026-12-20.** Old tabs made 57 distinct API calls and the new console makes 72. The losses
were concentrated in two areas:
- **Measure Governance:** promotion settings, the SQL-vs-CQL drift dossier and worklist, the QDM bridge
  and per-measure deck evidence. The rebuild (`44bb485`) had kept these; `70c15d2` (the 399-measure
  library) removed them.
- **EHR tenants:** tenant registration and editing had been broken since the rebuild. The form posted
  a flat body, so the server always returned 400. The SMART and backend-services client fields were
  also gone.

Users, OIDC, audit, system health (now split across Runtime, Alerting and Conformance), identity
review and ETL run all carried over.

**Owner decisions 2026-12-20**
1. **Eliminate drift.** It is a regulator concern, not a clinician one. Follow-up confirmed: SQL becomes the only evaluator; CQL promotion, nightly CQL/QDM work and the QDM bridge are retired (B1).
2. Restore full tenant/client registration.
3. Beta scope for Bulk Data is left to engineering.
4. Retire legacy FHIR endpoints.
5. Retire the mat-view refresh.
6. Never-wired APIs: onboarding-profile is wired as a fill button, patient-context-refresh is kept without UI, the rest are retired (B6).
7. Delete legacy code, and adopt replace-then-remove as a core practice (`CLAUDE.md` rule 5).

- [x] **B1 Eliminate drift; SQL is the only evaluator (done 2026-12-20).** Owner confirmed the wider
  scope: CQL promotion, the nightly CQL artifact load and QDM shadow refresh, and the QDM bridge all go.
  - Removed: drift dossier/worklist/review/assignee/comment routes, `measureSemanticDriftDossier`,
    `measureReconciliation`, the `qdm/` services, the QDM ingest hook (bulk import, SMART launch sync and
    patient-context refresh), `cqlEngineLoader`, `cqlMeasureEvaluator`, `cqlEngineClient`,
    `qicoreExport`, `measureDossier`, `measureEvaluator`, `measureReportStore`, the `cql-engine`
    compose service, the CQL/QDM smoke scripts, `npm run qdm:shadow-refresh`, the `CQL_*`,
    `QDM_SHADOW_*` and `MEASURE_EVALUATOR` env vars, nightly steps 12–13, and the CQL engine
    health/alert/command-center signals.
  - Also retired with them: `/measures/:code/dossier`, `/admin/measure-promotion-configs*`,
    `/admin/qdm-bridge/*`, tenant `/qdm/cql-load` and ingest-run `/qdm-normalization`, and
    `/admin/stats` (only the deleted legacy Dashboard tab used it).
  - `$evaluate-measure` and the MeasureReport export now build a summary MeasureReport from the SQL
    counts (`summaryMeasureReport.ts`, score = numerator / (denominator − exclusions)).
  - Measure queries pin `fact_measure_result.source = 'sql_bundle'`; the promotion-config join is gone.
  - Data kept: `measure_promotion_config`, `measure_report`, `qdm_event`, the 078/093 drift tables and the
    256 `qdm-cql/cql_shadow` result rows stay read-only until a confirmed drop migration.
  - Roadmap ledger: the QDM bridge, semantic-drift and QDM-expansion items are removed, so the
    deliverable count changes.
- [x] **B2 EHR tenant registration (done 2026-12-20):**
  - New `TenantRegistrationDrawer` and a pure `tenantForm.ts` produce the nested body; editing sends
    the tenant id.
  - SMART launch client fields: client ID, auth method, scopes, redirect URIs, launch URL, enabled.
  - Backend-services client fields: client ID, auth method, scopes, JWKS URL, key and secret
    references, enabled.
  - Server upsert now keeps any stored value the request omits, so an edit no longer resets status,
    issuer, org, key references, approval or enabled state.
  - E2E contract test asserts the body shape.
- [x] **B3 Bulk Data (beta scope, done 2026-12-20):**
  - Job cancel restored: shown only for `accepted`/`in_progress` jobs, behind a Tier-1 guard that
    requires a reason. The reason is written to the `ehr_bulk_cancel` audit entry.
  - Manual system export kept.
  - Deferred: schedule creation and import replay/resume. These are API-only for now; the runbook
    documents `/bulk-imports` with `resumeFailedOnly`.
- [x] **B4 Retire legacy FHIR endpoints (done 2026-12-20):** Interop "Legacy FHIR Probes" section,
  `/admin/fhir-endpoints*`, `FhirTab`, the types and the mocks are removed. Migration
  `096_drop_legacy_fhir_endpoint.sql` drops `phm_edw.fhir_endpoint` and its three seeded rows (owner
  approved).
- [x] **B5 Retire mat-view refresh (done 2026-12-20):** `/admin/refresh-mat-views` and
  `/admin/refresh-measures` removed. "Run ETL" and the nightly job cover both.
- [x] **B6 Never-wired APIs (done 2026-12-20):**
  - Wired: `onboarding-profile` is the drawer's "Fill recommended settings" button. It fills the SMART
    configuration URL, redirect and launch URLs, JWKS URL, scopes and auth methods, and never touches
    client ids or stored key references.
  - Kept without UI: `patient-context-refresh`, which the SMART/worker paths use.
  - Retired: the OMOP person/condition/measurement exports (`/admin/omop/cohort` kept),
    `/admin/analytics/overview`, `refresh-measures`, tenant `capabilities`, `test-connection` and
    `diagnostics` (`POST /discover` is the one diagnostics route).
- [x] **B7 HFE (done 2026-12-20):** the ingest-run inspector is now `IngestRunSummary`: next action, run
  timing, resource, warehouse and error counts. It never renders the metadata blob. Unit and E2E tests
  assert no `<pre>` and no metadata leak.
- [ ] **B8 Admin E2E contract (partial).** Body-validating contract tests now cover: diagnostics
  (`/discover`), HL7v2 ingest, tenant create/edit, Bulk cancel (path + reason) and onboarding-profile
  fill (query + resulting upsert).
  **Remaining:** the Warehouse pipeline runner, Access (invite/role/deactivate), Identity
  merge/unmerge, Alerting dispatch body, Knowledge and AI-CDS mutations.
- [x] **B9 Delete legacy code (done 2026-12-20):**
  - Deleted: `AdminPage.tsx`; the Audit, AuthProviders, Dashboard, EhrIntegrations, Etl, Fhir,
    IdentityReview, MeasureGovernance, SystemHealth and Users `*Tab.tsx` files and their tests;
    `DashboardPage.tsx` and `pages/dashboard/*`.
  - Moved: the EMPI types to `clinical/identityTypes.ts`; `RoadmapTab` became `ops/RoadmapLedger.tsx`.
  - Abby: `open_admin_tab` resolves only the 15 canonical page ids (`findAdminNavItem`). The legacy
    alias map, `legacyTabIds` and `ADMIN_TABS` are gone, and the Abby prompt no longer lists aliases.
  - **Deferred:** `/patients/:patientId/classic` (PatientDetailPage) is still routed. Deleting it needs
    a parity audit against the cockpit chart first (rule 5). Tracked as **B10**.
- [ ] **B10 Classic patient chart parity audit:** diff the API calls and controls of
  `PatientDetailPage` and its tabs against the cockpit patient view. Then port or retire each
  capability and delete the classic route.

### Phase C — Broken wiring & ops hygiene (P1, one small branch)

> **Status 2026-12-20:** C1–C6 shipped. `2dc806f` covers the ops files; `1f608f2` covers the code
> (deployed, prod health 200). The CDC drained 667 queued events on restart (150 upserts,
> 517 deletes of rows no longer fetchable as active; indexer and CDC JOINs are identical, so
> no live rows were dropped). The watchdog timer is enabled and fires every 15 min. C3 was
> not actually broken (GET `/diagnostics` and POST `/discover` share a handler) but now uses
> POST. Also found and fixed: the E2E integrations-registry mock had drifted from the API
> shape and crashed the External Feeds view under test. **C7 awaits owner confirmation**
> before any Redis deletion.

- [x] C1 Alert Acknowledge `api.patch` → `api.post` (`AlertSlideOver.tsx:46`) + test.
- [x] C2 HL7 ingest body `{ raw }` → `{ message }` (`ClinicalInteropPage.tsx:293`) + test.
- [x] C3 Discovery button → `POST /ehr/admin/tenants/:id/discover`.
- [x] C4 Solr CDC `mo.order_datetime` → `mo.start_datetime`. Drain the 667 queued
  events and confirm `medgnosis-cdc` clean. Solr indexers/CDC also honor `active_ind`
  (devlog open item 5), followed by a reindex.
- [x] C5 Watchdog timer:
  - fix the Description ("every 15 minutes");
  - commit the timer + `docker-compose.yml` restart-policy edits;
  - `systemctl enable --now santempi-audit-watchdog.timer` (WantedBy `timers.target`);
  - verify it fires.
- [x] C6 Decide on `aetheris/aegis-clinical-engine/uv.lock`. Recommend committing it,
  since the systemd unit runs from the tree.
- [ ] C7 Redis hygiene:
  - clear the 31 stale `bull:medgnosis-nightly:repeat:*` job keys;
  - retry or clean the 60 failed surveillance jobs after confirming the PG timeout cause;
  - move or retire the `mindlog-*` queues (owner confirmation before deleting anything).

### Phase D — Clinical workflow completion (P1)

- [ ] **D1 Persist cockpit dispositions.**
  - New `app.cockpit_disposition` table: patient, item ref, action, reason, user, expires_at
    for snooze.
  - API + audit, wired to `/population-finder/:id/reject` where it applies.
  - Dispositions survive reload and suppress the item until expiry.
- [ ] **D2 Care-gap actions:** close / defer / document-exception UI on the cockpit
  prevention view and the patient care-gaps tab using the existing
  `GET/PATCH /care-gaps` hooks.
- [ ] **D3 Panel delegation creates real work:** delegation writes a care-team task
  (reuse close-the-loop or a new `app.care_task`) visible in a worklist. Labeled "not sent
  to EHR".
- [ ] **D4 Surface hydrated EHR data:** immunizations, care plans, goals, care team,
  medication dispense/administration, service requests in the patient workspace
  (completion-plan items 312/608). Immunizations also feed cockpit prevention.
- [ ] **D5 Close-the-loop outcomes:** wire `GET /close-the-loop/outcomes` into
  `CloseTheLoopPage` (time-to-close, closure rate by type). Finish the scoped/windowed API +
  desktop/mobile E2E (devlog open item 7).
- [ ] **D6 Cohorts:** create + preview UI on `CohortManagerPage` (`POST /cohorts`,
  `/cohorts/preview`).
- [ ] **D7 Notes:** amend / delete (soft) for finalized notes (`/clinical-notes/:id/amend`)
  with audit.
- [ ] **D8 Rule families:** referral leakage, no-show risk, unresolved-critical-alert
  escalation in `workers/rules-engine.ts`, with fixtures.
- [ ] **D9 Real trends:** Care Lists sparklines from a nightly per-patient gap-count snapshot
  (new small table written by the nightly job). Measures "vs last month" from
  `fact_measure_result` history. Until then, remove both.
- [ ] **D10 Settings honesty:** remove the notification/data toggles that nothing reads, or
  wire the notification ones to alert dispatch. Add a self-service password-change section,
  additive only and using the existing `change-password` endpoint (auth rules apply).

### Phase E — Operator & release hardening (P1/P2)

- [ ] E1 Admin "Run QDM/CQL shadow refresh" endpoint + button wrapping `runQdmShadowRefresh`
  (bounded, audited, single-flight lock).
- [ ] E2 Health: keep `/health` cheap; add `/health/deps` (Redis, worker heartbeat, Solr,
  CQL sidecar, Aetheris sidecar, MPI). Auto-deploy and System Health use it.
- [ ] E3 Auto-deploy gates: after build, run the public-hostname smoke and `/health/deps`,
  and **fail loudly** (keep the previous `dist` and alert) instead of logging.
  `deploy-production.sh:52` must exit non-zero on failure.
- [ ] E4 API latency/error metrics: Fastify `onResponse` hook → per-route p50/p95/error-rate
  rollup in Redis, shown on Runtime Ops.
- [ ] E5 Audit durability: replace the swallowed failure (`plugins/audit.ts:35`) with a
  durable outbox (Redis list → drain worker) + system alert on backlog. Audit cockpit
  synthesis **successes** and Abby config `clear`/`offline`.
- [ ] E6 Enable system + EHR-sync nightly alerts with a configured destination (owner picks
  webhook/email). Schedule mat-view ETL in the nightly job. Turn on `QDM shadow nightly`
  once E1 confirms runtime cost.
- [ ] E7 Retention: `fhir_ingest_staging` purge after successful EDW hydration (N days),
  export-artifact retention, audit retention + archive export. Policy values need an owner
  decision; code defaults are conservative and configurable.
- [ ] E8 Admin mutation contract tests for the untested routes: `revoke-sessions`,
  `etl/run`, queue retry/resume, knowledge rule status.

### Phase F — Standards & conformance (in-code portion, P2)

- [ ] F1 FHIR MeasureReport fixtures (individual + summary) validated in CI.
- [ ] F2 QRDA Cat I: emit QDM data-element entries, not only population organizers.
- [ ] F3 QI-Core fixture matrix: Patient, Encounter, Condition, Observation (lab/vital),
  MedicationRequest, Procedure, Immunization, negation rationale. Run in CI.
- [ ] F4 DEQM: additional Gaps-in-Care bundles (open gap, closed gap, prospective).
- [ ] F5 Public SMART Health IT launch regression in CI (no credentials needed).
- [ ] F6 QDM: cumulative medication duration (daysSupply), actor/entity relationships
  (performer/requester → QDM participant).
- [ ] F7 Measure deck evidence tied to a persisted smoke-run execution, not a static record.
  Extend the deck to CMS165/130/125 as shadow-only.
- [ ] F8 Conformance page chips reflect last actual validator **results** (CI artifact or
  local run record), not file existence. DQ scorecard computed by the DQ worker, not
  migration-043 seed rows.

### Phase G — Source of truth & docs (P2, runs alongside)

- [ ] G1 **Roadmap ledger rebuilt:**
  - Move it to `packages/shared/src/roadmap/ledger.ts` (typed, one entry per plan phase/task
    with `evidence: string[]` file refs).
  - Drop the fixed 4-task shape.
  - Remove the local-only status dropdown.
  - The KPI reads "N of M tasks verified" with the denominator defined by this plan.
  - A unit test fails if an entry is marked done without evidence.
- [ ] G2 README / `.env.example` truth pass:
  - Gemini/OpenAI/Abby/`AETHERIS_ENGINE_URL` envs.
  - Remove stale "gaps" that are done.
  - Correct the surveillance and QDM-scheduling statements.
  - Remove the BAA claim until A8 lands.
- [ ] G3 Role/permission matrix runbook updated: `/abby`, `/cockpit`, `/admin/queues`,
  `/admin/ai/provider`, `/admin/knowledge/*`, `patients:write` from A3. Access page reads
  the matrix from `permissions.ts` (export it), not a static array.
- [ ] G4 Known-limitations doc + user-visible link; admin workflow doc; measure governance
  workflow doc.
- [ ] G5 Update `current-state.md` (last updated 2026-06-26) to point here; record this
  baseline.

---

## 4. Blocked on owner, clinical, or external input (not scheduled as code work)

| Item | Needs | Unblocks |
|---|---|---|
| Provider identity binding (`resolveProviderId` `LIMIT 1` → `app_users.provider_id`) | Policy for analysts/admins; touches protected auth | Correct per-clinician panels; A5 provider filtering |
| Two seeded demo provider accounts + `SYN-AETH` patients in prod | Keep, rebind, or disable | Completion-plan 507; A5 default |
| CMS122 drift adjudication + promotion decision | Clinical reviewer | Roadmap #35/#36; any CQL-authoritative measure |
| Production Epic / Oracle Health registration, interactive SMART launch cert | Vendor credentials | Completion-plan Phase 3 externals |
| Cypress/CVU+, QPP validator runs | Tool access / accounts | F2 external pass, roadmap #47 |
| BAA (Gemini/OpenAI), HIPAA program, safety governance, pilot site | Legal / org | A8 identified-PHI mode; Phase 9 |
| `AETHERIS_DEMO_ARCHETYPES` default (true today) | Owner | A5 clinical posture |
| Patient indexes on `procedure_performed` (195 M) / `immunization` (14.7 M) | Maintenance window | A6 screening-history derivation |
| eGFR authority rule (reported vs computed) | Clinical reviewer | A11 |
| Backup/restore drill for the 345 GB warehouse | Ops window | Completion-plan 499–501 |
| Retention periods (staging, exports, audit) | Compliance decision | E7 values |
| Attribution rosters, payer claims/EOB, ADT/HIE feed | Data partner | Roadmap #54–#56 |
| Remaining 5 high npm advisories (openai, zod, @fastify/swagger-ui majors) | Upgrade window | Security baseline |

---

## 5. Sequencing & sizing

| Phase | Priority | Est. effort | Depends on |
|---|---|---|---|
| C Broken wiring & ops | P1 (do first, ~½ day, low risk) | S | — |
| A Safety & truthfulness | P0 | L | A3 before D1–D3 |
| B Restore admin capability | P0/P1 | M | — |
| D Clinical workflows | P1 | L | A2, A3 |
| E Operator & release | P1/P2 | M | E2 before E3 |
| F Standards in-code | P2 | M | — |
| G Source of truth | P2 | S | G1 after A–B land |

Recommended order: **C → A → B → D → E → F**, with G alongside. C goes first because it is
small and fixes things that are broken today. A and B are the gate for calling the product
"functionally complete".

## 6. Definition of functionally complete

1. No user-visible number, status, or sync claim that isn't computed from data or explicitly
   labeled modeled/simulated.
2. Every safety gate described in the guardrails executes on every path that can commit
   clinical content.
3. Every admin capability that has an API has a reachable, E2E-asserted control, or is
   documented as API-only.
4. Every clinician action that looks persistent is persisted and audited.
5. The roadmap ledger is generated from evidence-backed entries.

## 7. Housekeeping on the 2026-06-18 completion plan

- Tick now (done in code): lines 286, 293, 300, 342.
- Annotate as **regressed until Phase B** (UI lost in `44bb485`): 318, 319, 320, 362, 371,
  372, 430, 443, 446, 449; weakened 465.
- Item counts at `70c15d2`: 107 unchecked = 4 done-in-code, 44 partial, 18 open-code,
  41 open-external.
