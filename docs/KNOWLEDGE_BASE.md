# Medgnosis + Aetheris — Master Project Knowledge Base

> **Initialized:** 2026-12-20  
> **Repository:** `/home/smudoshi/Github/Medgnosis`  
> **Production URL:** `https://medgnosis.acumenus.net` (local nginx proxy `:3081`, API `:3002`, Vite dev `:5175`)  
> **Host Environment:** `kylo-ren` (Ubuntu Linux, 20 CPU threads, 121 GiB RAM, NVIDIA RTX 3080 10 GB VRAM, Node v22.22.1, Python 3.14.4, `uv`, `ollama`, `psql`)

---

## 1. Executive Summary & Locked Architectural Direction

**Medgnosis** is a mature (>2-year-old) Population Health Management (PHM), Quality Measurement, Value-Based Care (VBC), and Clinical Decision Support (CDSS) platform. Over two years it evolved from a Laravel/PHP + Next.js prototype (archived in `archive/`) into a production-deployed **TypeScript monorepo** backed by a **~1.0M-patient hybrid PostgreSQL warehouse**, standards-oriented interoperability (FHIR R4, SMART on FHIR, Bulk Data, CDS Hooks 2.0.1, QDM/CQL, Da Vinci DEQM 5.0.0, QRDA/QPP), SanteMPI EMPI, and 16 BullMQ background workers.

The **new face and next-generation clinical intelligence architecture** lives in `aetheris/` — **AETHERIS** (*Clinical Population Command & Patient De-Obfuscation Platform*), comprising `aetheris/aegis-clinical-cockpit/` (dual-mode adaptive neomorphic two-tier cockpit) and `aetheris/aegis-clinical-engine/` (4-Layer Neuro-Symbolic Python Engine + MedGemma 2 gateway + Layer 4 Deterministic Verification Gate).

### Locked-In Overhaul Decisions (Confirmed 2026-12-20)

| Decision Area | Confirmed Direction |
| :--- | :--- |
| **Product Branding** | Keep **Medgnosis** as the primary product brand; adopt **Aetheris** as the clinical cockpit architecture and dual-mode neomorphic design system. |
| **Frontend Architecture** | **Port Aetheris into React 19 inside `apps/web`** — adopting Aetheris's Dark Obsidian / Ceramic Alabaster neomorphic tokens, Two-Tier Spatial Continuity (`Panel Command ↔ Patient Cockpit`), ultra-narrow priority-ordered left rail, hover-morphing 2×2 organ lab workbench, What-If simulator, and clinician-first EHR To-Do drawers, while preserving protected Auth/MFA/OIDC, TanStack Query, Zustand, WebSockets, `Cmd+K`, and Admin/Settings. |
| **Backend & AI Architecture** | **Hybrid:** Implement deterministic panel sweeps, leverage scoring, clinical calculators, and safety/de-obfuscation queries natively in `apps/api` (TypeScript + PostgreSQL `phm_edw`/`phm_star` for sub-second scale over ~1M patients), while running `aetheris/aegis-clinical-engine` + **MedGemma 2** (`E4B` + `26B MoE` on RTX 3080 10 GB + 128 GB DDR4) as a dedicated GPU sidecar for unstructured note extraction, grounded clinical synthesis/DDx/A&P/AVS, and Layer 4 Deterministic Verification. |
| **Legacy Surface & Zero-Loss Policy** | Fold core clinical workflows into Aetheris Tier 1 / Tier 2 priority bands, keep power-user analytics (`Measures`, `Bundles`, `Cohorts`, `Data Quality`, `Surveillance`, `Coding`) and all **10 Admin tabs** accessible via a role-gated Workspace/Admin switcher styled in Aetheris tokens, and preserve every valuable legacy workflow/idea per **Section 6 (Zero-Loss Preservation Matrix)**. |
| **Demo & Verification Data** | **Seed Aetheris's 4 curated patient archetypes** (*Marcus Vance 62M*, *Elena Morales 58F*, *David Okafor 71M*, *Priya Nair 51F*) into `phm_edw` alongside the ~1M Synthea/real dataset for golden-patient verification and live demos. |
| **Isolation & Deployment Safety** | Develop strictly inside an isolated **`git worktree` + feature branch** (NEVER editing source files directly in `/home/smudoshi/Github/Medgnosis`) due to the active `medgnosis-auto-deploy` daemon. |

---

## 2. Critical Operational & Safety Guardrails

### 2.1 CRITICAL: `medgnosis-auto-deploy` Watches the Working Tree
Verified in `scripts/auto-deploy.sh`: the active systemd daemon (`medgnosis-auto-deploy`) polls `/home/smudoshi/Github/Medgnosis` every 60 seconds and checks `find apps/api/src apps/web/src packages/shared/src packages/db/src -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.css' -o -name '*.html' \) -newer /tmp/.medgnosis-last-deploy-hash`. It does **NOT** check the current git branch.

- **Switching branches in `/home/smudoshi/Github/Medgnosis` is NOT safe!** Any source file modification in this working tree will trigger a live production rebuild and service restart (`https://medgnosis.acumenus.net`).
- **Mandatory Isolation Protocol:** Always do overhaul/feature development in a separate worktree:
  ```bash
  git worktree add ../Medgnosis-aetheris -b feat/aetheris-overhaul
  ```
- Run dev/preview servers on non-production ports inside the worktree, verify all gates (`npm run verify:release`, Playwright E2E, standards validators), and merge into `main` only when ready to deploy.

### 2.2 Protected Authentication System (`.claude/rules/auth-system.md`)
NEVER overwrite, weaken, or bypass without explicit authorization:
- Preserve all `/api/v1/auth` endpoints (`login`, `register`, `change-password`, `refresh`, `logout`, `me`, MFA, OIDC, invites, password reset).
- Preserve `must_change_password` in the JWT payload and the non-dismissable `ChangePasswordModal` in `AuthGuard`.
- Preserve the "Create Account" link (policy-gated via `/auth/providers`), email enumeration prevention, bcrypt (12 rounds, min 8 chars), auth rate limiting, Resend sender (`Medgnosis <noreply@acumenus.net>`), and superuser `admin@acumenus.net`.

### 2.3 Aetheris HFE & FDA §3060 Non-Device CDS Guardrails
Per `aetheris/UBUNTU_MIGRATION_HANDOFF.md` & `aetheris/docs/ARCHITECTURE_AND_DEV_PLAN.md`:
1. **Never display raw FHIR JSON** in clinician-facing drawers (FHIR R4 runs silently underneath behind a compact status pill).
2. **Never re-add** filler banners (`"Zero-Click Synthesis"`, `"57% EHR Accuracy Gap Solver"`).
3. **Never let LLMs compute deterministic clinical math or override hard drug-safety vetoes** — deterministic Layer 2 + Layer 4 Verification Gate remain authoritative.
4. **FDA §3060 Criterion 4**: Every recommendation exposes raw longitudinal values/note spans, exact mathematical inputs, cited guideline authority/grade/year, and ranked differentials — zero autonomous order execution.
5. **Zero interruptive clinical modals**: Use preattentive chromatic discipline, tabular numerals (`tabular-nums`), and non-interruptive staging.
6. **SQL remains the authoritative quality-measure evaluator** (`MEASURE_EVALUATOR=sql`); CQL/QDM promotion is strictly per-measure and evidence-gated.

---

### 2.4 Replace, Then Remove (No Dead Code)

Superseded or retired features are deleted, not left unrouted. Capability parity is proven first: diff the old and new API calls and controls, and record every deliberate retirement in the active plan. Retirement removes code, never data; tables are dropped only by a separately confirmed migration. The §6 matrix preserves *capabilities*, not legacy files. See `CLAUDE.md` rule 5.

## 3. Repository & System Inventory

| Path | Role & Current State |
| :--- | :--- |
| `apps/api/` | Fastify 5 API, 34 route modules, ~110+ services, 16 BullMQ workers, 139 test files (~920+ tests). Production-deployed. |
| `apps/web/` | React 19 + Vite 8 SPA (`Clinical Obsidian v2`), 25+ pages, 10 patient tabs, 10 admin tabs, 30 Playwright E2E tests. Overhaul target. |
| `packages/db/` | Postgres client, checksum-tracked migration runner, **93 migrations** (`001`–`093`), demo/sandbox seeders, EMPI backfill script. |
| `packages/shared/` | Shared TypeScript types, Zod schemas, constants (43 tests). |
| `packages/solr/` | Solr client, 6 entity indexers, query builders, PG CDC listener (`medgnosis-cdc`), benchmarks (18 tests). |
| `aetheris/` | Reference prototype & specs (`aegis-clinical-cockpit/`, `aegis-clinical-engine/` 12/12 tests, `docs/` HFE specs, RTX 3080 scripts). |
| `docker/` & `docker-compose.yml` | Containers for nginx, api, worker, redis, solr, mailpit, HAPI CQL (`cql`), SanteMPI + ATNA ARR (`mpi`). |
| `docs/` | Active plans (`docs/superpowers/plans/`), devlogs (`docs/superpowers/devlogs/`), runbooks (`docs/superpowers/runbooks/`), CDSS Research Compendium (2026), CDSS Roadmap, EMPI setup. |
| `scripts/` | Deploy/auto-deploy scripts, systemd units, FHIR/DEQM/QRDA/QPP/CQL validators, CMS bundle fetcher, Authentik provisioner. |
| `archive/` | Legacy Laravel/PHP + Next.js (>2 years old). Historical reference only. |

### Active Host Services
- **Systemd:** `medgnosis-api`, `medgnosis-worker`, `medgnosis-auto-deploy`, `medgnosis-cdc`
- **Docker:** `medgnosis-solr` (`:8984`), `medgnosis-santempi` (`:8099`), `medgnosis-santedb-arr`, `medgnosis-santedb-db`

---

## 4. Medgnosis Backend, Data & Interoperability Summary

- **Hybrid Warehouse (`packages/db/`):** `phm_edw` (3NF, ~1,005,791 active patients, 17 FHIR resource families hydrated, clinical rules, EHR tenant/Bulk/QDM/EMPI tables), `phm_star` (Kimball star schema, `mv_dashboard_stats`, measure strata, MeasureReports, semantic drift dossiers), `public` (auth/OIDC/MFA/sessions/audit).
- **API Surface (`apps/api/src/routes/index.ts`):** Unprefixed `/health`, `/cds-services` (CDS Hooks 2.0.1 + `/feedback`), `/.well-known/jwks.json`; plus 30 `/api/v1/*` route families covering auth, patients, dashboard, measures, bundles, care-gaps, alerts, cds, insights, search, fhir, admin, clinical-notes, orders, rules, value-sets, problem-list, population-finder, close-the-loop, risk-models, auto-orders, amp, mtm, surveillance, glucometrics, supernote, data-quality, cohorts, coding, ehr.
- **16 BullMQ Workers (`apps/api/src/worker.ts`):** `rules-engine`, `ai-insights`, `measure-calculator`, `population-finder`, `close-the-loop`, `risk-model`, `auto-orders`, `amp`, `mtm`, `surveillance`, `data-quality`, `cohort-flags`, `ehr-bulk-import`, `ehr-patient-context-refresh`, `mpi-feed`, `nightly-scheduler`.
- **Standards:** FHIR R4 & Da Vinci DEQM 5.0.0 validated offline-by-default in CI; QRDA Cat I/III & QPP JSON structural checks passing in CI; HAPI clinical-reasoning CQL/QDM shadow-governance live; SanteMPI EMPI Phase 0 deployed + Phase 1 sidecar running.

---

## 5. Aetheris Design System & Two-Tier Cockpit Specification

- **Dual-Mode 22nd-Century Adaptive Neomorphism (`aetheris/aegis-clinical-cockpit/styles/tokens.css`):** Dark Obsidian default (`#0c1118` canvas / `#121923` raised / `#0a0f16` wells) + Daylight Ceramic Alabaster (`L` hotkey, `#e5ebf2` canvas / `#ecf1f7` raised / `#dfe6ef` wells for 1000-lux exam rooms).
- **Preattentive Chromatic Discipline:** Color strictly reserved for clinical meaning (`--sig-info` `#38bdf8`, `--sig-optimal` `#2ee6a6`, `--sig-caution` `#f5b041`, `--sig-critical` `#ff5a72`, `--sig-violet` `#a78bfa`). Mandatory `tabular-nums`.
- **Ultra-Narrow Priority-Ordered Left Rail (`184px` / `52px` collapsed via `[`):** Critical Safety Top (Band I) → De-Obfuscation & Guidelines (Band II) → Outreach & Context (Band III), with global controls docked at bottom.
- **Tier 1 (Panel Command):** `pop-command` (KPIs, Harm Clusters, Leverage Matrix SVG, Ranked Queue), `pop-safety`, `pop-huddle`, `pop-deob` (Chart Truth Ghost Bars), `pop-prevention` (Dual-Ring Coverage Radar), `pop-outreach` (Team Delegation), `pop-vbc` (Stars & RAF), plus Care-Team Delegation To-Do Drawer (`S`).
- **Tier 2 (Patient Organ-Synthesis Cockpit):** `pt-overview`, `pt-deob` (Listed vs. Unlisted Ghost Conditions), `pt-labs` (2×2 Hover-Morphing Organ Lab Workbench with $Z^{\text{ref}}$ normalization + auto DDx), `pt-simulator` (What-If PREVENT/KDIGO/FIB-4), `pt-prevention` (General + Specific Radar), `pt-meds` (Meds & Drug-Organ Toxicity), `pt-context` (Always-On Hover Longitudinal Vitals Graph + Progress Notes Summary), plus Clinician-First Bottom EHR To-Do Drawer (`S`).

---

## 6. Zero-Loss Legacy Feature & Idea Preservation Matrix

| Legacy Page / Component | Valuable Capabilities & Ideas to Preserve | Target Home in Unified Medgnosis-Aetheris UI |
| :--- | :--- | :--- |
| **`DashboardPage`** | Morning AI briefing (`useMorningBriefing`), schedule vs. recent activity | **Tier 1 · `pop-command` & `pop-huddle`** |
| **`PatientsPage`** | Fast Solr-backed search across ~1M patients, risk/measure/cohort filters, sortable table, pagination | **Global Patient Directory** + `Cmd+K` (`CommandPalette`) + **Tier 1 Ranked Queue** |
| **`PopulationFinderPage`** | Lab/vitals-evident unlabeled/under-staged conditions (`ckd_restage`, `ckd_unlabeled`, `obesity_unlabeled`) + **audited bulk accept + `"Does not have"` / `"Snooze"` dispositions** | **Tier 1 · `pop-deob`** & **Tier 2 · `pt-deob`** |
| **`CloseTheLoopPage`** | Open abnormal-result worklist, denominator census, **CHA₂DS₂-VASc anticoagulation gap panel**, explicit closure dispositions | **Tier 1 · `pop-safety`** & **`pop-outreach`** |
| **`AnticipatoryPage`** | **AMP T-14 pre-visit outreach** + **Capture-Rate ROI Slider** + **Auto-Orders Co-Sign Queue** + **MTM PharmD Auto-Referral Roster** | **Tier 1 · `pop-huddle`** & **`pop-outreach` / Delegation Drawer** |
| **`CareListsPage`** + `BatchOrderModal` | Bundle-grouped care-gap worklist + **CDS Hooks FHIR batch order placement** | **Tier 1 · `pop-prevention` & Delegation Drawer** |
| **`MeasuresPage`** + `ArcGauge` | 2-column eCQM master-detail, `ArcGauge`, population coverage, trend badges | **Analytics Workspace → Quality Measures** (linked from `pop-prevention` / `pop-vbc`) |
| **`BundlesPage`** | 45 disease bundles master-detail, risk distribution, deduplicated measure rules | **Analytics Workspace → Disease Bundles** (linked from `pop-prevention` / `pt-prevention`) |
| **`SurveillancePage`** | Inpatient/acute **MEWS & NEWS2 unit census**, bedside drill-down, **pharmacy-led Glucometrics** | **Analytics/Acute Workspace → Surveillance** + critical alerts into `pop-safety` |
| **`CohortManagerPage`** | **Specialist-to-PCP closed-loop messaging with required disposition** | **Analytics Workspace → Cohort Manager** + Tier 1 Q2 Complex Co-Management |
| **`DataQualityPage`** | **"The five tests, per feed"** board + **"Rogues' gallery"** triage | **Analytics/Governance Workspace → Data Quality** |
| **`CodingPage`** | Provider HCC capture %, **E&M visit-level shift**, missed-opportunity recognition gap | **Tier 1 · `pop-vbc` (Stars & RAF)** + Analytics Workspace drill-down |
| **`AlertsPage`** + `useAlertSocket` | Real-time WebSocket alert feed, severity filtering, acknowledge + auto-resolved audit | **Top-bar Alert Bell Slide-Over** + **Tier 1 · `pop-safety`** |
| **`SuperNotePage`** & **`EncounterNotePage`** | Deterministic pre-assembled **SuperNote** (A&P codes diagnoses) + TipTap **SOAP editor + AI Scribe** + sign/lock/amend lifecycle | **Tier 2 · EHR To-Do Drawer (Col 2: A&P Synthesis)** + full-screen documentation launch |
| **`FlowsheetGrid`** & **`ObservationTrendChart`** | Dense lab/vital flowsheet matrix (`All/Vitals/BMP/CBC/Lipids`) + reference-band trend chart | Optional **"Flowsheet Table View"** toggle inside **Tier 2 · `pt-labs`** |
| **`DocumentsReportsTab`** | EHR-hydrated `DiagnosticReport` + `DocumentReference` viewer | **Tier 2 · `pt-context`** + provenance jump targets for Layer 1B extracted note spans |
| **`AbbyTab`** | Patient-context AI chat powered by Ollama/MedGemma | **Grounded "Ask Abby / MedGemma" Co-Pilot Drawer** in Tier 2 (Layer 4 verified) |
| **`SettingsPage`** & **`AdminPage`** (10 Tabs) | MFA QR/recovery codes, session revoke, schedule/prefs, all 10 operational admin tabs | **Role-Gated Settings & Admin Workspaces** styled in Aetheris tokens |
| **Shared UX Primitives** | `CommandPalette` (`Cmd+K`/`/`), `LiveRegion` (WCAG), `DataBoundary`/`QueryError` (never read API failures as empty), `useUnsavedChangesGuard` | **100% Preserved in Unified App Shell** |

---

## 7. Open Technical Debt & External Blockers

- **Audit Backlog Open Decisions (`docs/superpowers/devlogs/2026-12-20-backlog-audit-remediation.md`):** Provider identity binding (`app_users → provider`), seeded demo providers in prod, audit write failure policy (`plugins/audit.ts`), static CMS122 deck evidence, Solr `active_ind` filtering, 5 high `npm audit` major upgrades, close-the-loop UI wiring.
- **External-Blocked Items (`docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md`):** Live Epic/Cerner sandbox credentials, Cypress CVU+ / QPP sandbox, CMS122 clinical promotion sign-off, HIPAA/BAA legal package, configured production webhook (`EHR_SYNC_ALERT_WEBHOOK_URL`) & restore drills.

---

## 8. Key Validation Commands

```bash
# Release validation (no Turbo cache)
npm run verify:release

# Safe production migration check (parses .env.production without shell-sourcing)
npm run release:migrations -- --env-file .env.production

# Offline-by-default standards validators
./scripts/fhir-validate.sh
./scripts/deqm-validate.sh
./scripts/qrda-validate.sh
./scripts/qpp-validate.sh

# Playwright release smoke & full web E2E
npm run test:e2e:release --workspace=apps/web
npm run test:e2e --workspace=apps/web

# Aetheris Python clinical engine golden-patient + Layer 4 safety gate tests (12/12)
cd aetheris/aegis-clinical-engine && pytest
```
