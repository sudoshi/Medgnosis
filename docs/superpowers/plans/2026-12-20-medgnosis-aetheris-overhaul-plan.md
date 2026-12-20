# Medgnosis + Aetheris — Master Overhaul Plan & Checklist

> **Plan Date:** 2026-12-20  
> **Isolated Worktree:** `/home/smudoshi/Github/Medgnosis-aetheris` (`feat/aetheris-overhaul`)  
> **Production Repo (Untouched Until Cutover):** `/home/smudoshi/Github/Medgnosis` (`main` @ `02c68db`, live at `https://medgnosis.acumenus.net`)  
> **Companion Knowledge Base:** `docs/KNOWLEDGE_BASE.md`

---

## 1. Objective & Architectural Blueprint

Transform Medgnosis's frontend and clinical reasoning experience by porting the **Aetheris Dual-Mode Adaptive Neomorphic Two-Tier Clinical Cockpit** into Medgnosis's production **React 19 + Vite 8** SPA (`apps/web`) while wiring it to a **Hybrid Clinical Intelligence Backend**:
- **Native Deterministic Core (`apps/api` + PostgreSQL `phm_edw`/`phm_star`):** Sub-second panel sweeps, composite Clinical Leverage Scoring ($L_p$), validated clinical calculators (`CKD-EPI 2021`, `Cockcroft-Gault`, `FIB-4`, `De Ritis`, `KDIGO`, `AHA PREVENT™`, `CHA₂DS₂-VASc`), velocity/drift detection, hard drug-organ safety, and unlisted-condition de-obfuscation across Medgnosis's ~1M-patient warehouse + 4 seeded Aetheris golden archetypes.
- **Neuro-Symbolic GPU Sidecar (`aetheris/aegis-clinical-engine` + local Ollama/MedGemma on RTX 3080 10 GB + 128 GB RAM):** Async unstructured note extraction (with verbatim span provenance), grounded cross-organ ranked differential synthesis, A&P/AVS drafting, and the **Layer 4 Deterministic Verification Gate** (FDA §3060 Non-Device CDS compliant).
- **Zero-Loss Legacy Preservation:** Preserve every high-value clinical workflow from all 13 legacy Medgnosis pages, 10 patient chart tabs, protected Auth/MFA/OIDC, WebSockets, and all 10 Admin tabs.

### Isolated Dev Port Allocation (Zero Conflict with Production / Sibling Stacks)

| Service | Worktree Port (`../Medgnosis-aetheris`) | Production / Sibling Ports Avoided |
| :--- | :---: | :--- |
| Vite SPA (`apps/web`) | `:5180` | Prod `:5175`, nginx `:3081`, Parthenon `:8765` |
| Fastify API (`apps/api`) | `:3012` | Prod API `:3002` |
| Aetheris Python Engine | `:8010` | `python-ai` `:8002`, Parthenon `:8082`/`:8088` |
| Playwright E2E | `:5188` | Prod `:5175` |
| Local Ollama (shared, read-only inference) | `:11434` | Already has `MedAIBase/MedGemma1.5:4b`, `puyangwang/medgemma-27b-it:q4_0`, `gemma4:26b`, `embeddinggemma:300m` |

### Non-Negotiable Guardrails
1. **Production Isolation:** All code edits occur exclusively in `/home/smudoshi/Github/Medgnosis-aetheris` (`feat/aetheris-overhaul`). Never edit source files inside `/home/smudoshi/Github/Medgnosis` while `medgnosis-auto-deploy` is active.
2. **Protected Auth System (`.claude/rules/auth-system.md`):** Preserve all `/api/v1/auth` endpoints, `must_change_password` JWT/modal flow, OIDC, MFA, invite/reset flows, Resend sender (`noreply@acumenus.net`), and `admin@acumenus.net`.
3. **Aetheris HFE & FDA §3060 Rules:** Zero raw FHIR JSON in clinician-facing drawers; zero filler banners (`"Zero-Click Synthesis"`, `"57% EHR Accuracy Gap Solver"`); zero interruptive clinical modals; LLMs never compute math or override deterministic drug-safety vetoes; SQL remains the authoritative measure evaluator (`MEASURE_EVALUATOR=sql`).

---

## 2. Phase-by-Phase Roadmap & Master Checklist

### Phase 0 — Isolated Worktree Baseline & Dev Environment Verification
*Goal: Establish a clean, version-controlled, green baseline in `../Medgnosis-aetheris` with zero impact on live production.*

- [x] Create isolated git worktree `/home/smudoshi/Github/Medgnosis-aetheris` on branch `feat/aetheris-overhaul` (leaving host-specific `docker-compose.yml` & `santempi-audit-watchdog.timer` overrides untouched on `main`).
- [x] Copy cleaned `aetheris/` (stripped of `.DS_Store` and `__pycache__`), `docs/KNOWLEDGE_BASE.md`, `CLAUDE.md`, and `docs/strategy/2026-06-24-wellstack-parity-exceed-marketing-plan.md` into the worktree; add Python/GGUF ignore rules to `.gitignore`.
- [x] Verify Aetheris Python engine golden-patient + Layer 4 adversarial safety gate tests pass (`12/12` in `0.037s`).
- [ ] Commit Phase 0 baseline (docs, `.gitignore`, cleaned `aetheris/`, plan) on `feat/aetheris-overhaul`.
- [ ] Install Node dependencies (`npm ci`) in `/home/smudoshi/Github/Medgnosis-aetheris` and verify clean baseline gates (`npm run typecheck`, `npm run lint`, `npm run test`).
- [ ] Parameterize `apps/web/vite.config.ts` with `VITE_PORT` (default `5175`) and `VITE_API_TARGET` (default `http://localhost:3002`) so the worktree runs seamlessly on `:5180 → :3012` without mutating prod defaults.
- [ ] Confirm target PostgreSQL database for worktree dev/seeding (separate dev DB vs. read-safe testing against local PG) before executing any seed script.

**Acceptance Gate:** Clean `git status` on `feat/aetheris-overhaul`; all baseline TS tests, lint, typecheck, and 12/12 Python tests pass; worktree Vite (`:5180`) + API (`:3012`) boot without touching production (`:3002`/`:3081`).

---

### Phase 1 — Aetheris Design System & Unified React 19 Shell (`apps/web`)
*Goal: Introduce the complete Aetheris dual-mode neomorphic visual system, Two-Tier top bar, priority-ordered left navigation rail, and Workspace/Admin switcher while keeping every existing route, protected auth flow, and E2E spec green.*

- [ ] **Design Tokens & Neomorphic Primitives (`apps/web/src/styles/`):**
  - [ ] Port Aetheris Dark Obsidian (`#0c1118` / `#121923` / `#0a0f16`) and Daylight Ceramic Alabaster (`#e5ebf2` / `#ecf1f7` / `#dfe6ef`) tokens into `tokens-dark.css` and `tokens-light.css`, mapping Tailwind/shadcn semantic channels cleanly so existing pages inherit cohesive styling automatically.
  - [ ] Add `neomorphic.css` utilities (`.neo-surface`, `.neo-well`, `.neo-btn`, `.sig-chip`, `.beacon`, `.tabular-nums`) and strict preattentive signal tokens (`--sig-info`, `--sig-optimal`, `--sig-caution`, `--sig-critical`, `--sig-violet`).
  - [ ] Update `useThemeStore` so Dark Obsidian is default and pressing `L` (outside text inputs) toggles instantly between Dark Obsidian and Daylight Ceramic Alabaster with persistence.
- [ ] **Persistent Top Two-Tier Command Bar (`AppShell.tsx`):**
  - [ ] Display **Medgnosis** branding emblem + **Tier Switcher** (`Panel Command [P]` ↔ `Patient Cockpit [P]`) + quick archetype/recent patient pills.
  - [ ] Add role-gated **Workspace Switcher** (`Clinical Cockpit` | `Analytics & Quality` | `Admin` [admin/super_admin only] | `Settings`).
  - [ ] Include compact silent `EHR Sync · FHIR R4` status pill, WebSocket `Live` indicator (`useAlertSocket`), Alert Bell slide-over trigger, `Cmd+K` search trigger (`CommandPalette`), and Ceramic Light toggle (`L`).
- [ ] **Ultra-Narrow Priority-Ordered Left Navigation Rail (`184px` / `52px` collapsible `[`):**
  - [ ] Build `ClinicalNavRail.tsx` supporting acuity-ranked bands (Band I Critical → Band II Guidelines → Band III Context) with live count badges and tooltips when collapsed.
  - [ ] Dock global cockpit controls at rail bottom (`Hover-Agg [A]`, `Compare All`, `⚡ Stage Critical Gaps` / `⚡ Stage All Protocols`).
  - [ ] Wire `Analytics & Quality` workspace rail items (`Measures`, `Bundles`, `Surveillance`, `Cohort Manager`, `Data Quality`, `Coding/HCC`, `Patient Directory`).
- [ ] **Keyboard Shortcuts & Accessibility Reconciliation:**
  - [ ] Extend `useKeyboardShortcuts.ts` with `P` (Tier switch), `L` (Obsidian/Ceramic theme), `[` (collapse rail), `S` (toggle To-Do drawer), `A` (toggle Hover-Agg), `Esc` (close drawer), preserving `Cmd+K` / `/` and ignoring active input/textarea/TipTap editors.
  - [ ] Verify WCAG contrast (≥7:1 primary text in both themes) and `LiveRegion` screen-reader announcements.
- [ ] **Regression Verification:**
  - [ ] Verify all protected auth pages (`LoginPage`, `RegisterPage`, `ChangePasswordModal`, `AcceptInvitePage`, `ResetPasswordPage`, `OidcCallbackPage`, `SmartLaunchCompletePage`) and `npm run test:e2e:release --workspace=apps/web` pass with zero regressions.

**Acceptance Gate:** App renders in Aetheris Dark Obsidian & Ceramic Light with Medgnosis branding, collapsible priority rail, working workspace switcher, intact auth/admin flows, and green unit + release-smoke E2E tests.

---

### Phase 2 — Curated Archetype Seeding & Native Deterministic Clinical Engine (`packages/db` + `apps/api`)
*Goal: Power the Aetheris cockpit from real PostgreSQL (`phm_edw` / `phm_star`) data via fast, deterministic TypeScript APIs validated against Aetheris's golden mathematical vectors.*

- [ ] **Golden Archetype Seeder (`packages/db/src/seed-aetheris-archetypes.ts`):**
  - [ ] Build idempotent seeder reading `aetheris/aegis-clinical-engine/data/fhir_seed/patients/*.json` (Marcus Vance 62M, Elena Morales 58F, David Okafor 71M, Priya Nair 51F) and inserting their 30-month longitudinal labs, vitals, medications, allergies, listed conditions, procedures/screenings, immunizations, and intake/ECG `DocumentReference` notes into `phm_edw` (using deterministic MRN namespace `SYN-AETH-*` and dedicated demo provider attribution).
  - [ ] Add `npm run db:seed-aetheris` script in root & `packages/db/package.json`.
- [ ] **Native TypeScript Layer 2 Deterministic Clinical Core (`apps/api/src/services/clinicalCore/`):**
  - [ ] `terminology.ts`: Canonical LOINC analyte catalog, sex-specific reference corridors, UCUM unit normalizer (`mmol/L → mg/dL`, `µmol/L → mg/dL`), and $Z^{\text{ref}}$ reference-deviation score normalizer.
  - [ ] `calculators.ts`: Pure deterministic implementations of `CKD-EPI 2021`, `Cockcroft-Gault`, `FIB-4`, `De Ritis`, `KDIGO 2024 G/A`, calibrated `AHA PREVENT™ 10Y/30Y`, `CHA₂DS₂-VASc`, `Anion Gap`, `BUN/Cr`, and `TG/HDL`.
  - [ ] `velocity.ts`: Annualized OLS slope computation (`eGFR slope`, BP/weight drift) and silent reference-interval drift detectors (`Plt -25%`, `MCV Δ -8 fL`, `Hgb↓ + RDW↑`).
  - [ ] `safety.ts`: Deterministic RxNorm/drug-class safety evaluator (`Triple Whammy` NSAID+RAAS+Diuretic, FDA renal dosing caps e.g. Metformin eGFR 30–44 ≤1000 mg, hyperkalemia `K⁺ ≥ 5.2`, DOAC CrCl dosing, class allergy vs. intolerance).
  - [ ] `deobfuscation.ts`: Evidence-verified unlisted condition detection (CKD G3a/G3b, T2DM, MASLD/FIB-4, microcytic anemia/GI red flag, paroxysmal AFib/HFpEF, overt hypothyroidism/secondary LDL) fused with Medgnosis's `population_finder` disposition states (`pending` / `accepted` / `does_not_have` / `snoozed`).
  - [ ] `leverage.ts` & `simulator.ts`: Composite Clinical Leverage Score ($L_p = 100 \times (0.40 V + 0.35 M + 0.25 H)$), panel aggregation, and parameterized What-If intervention effect-size engine (+6m lab/vital/PREVENT/KDIGO projections + safety guardrails).
- [ ] **Cockpit API Route Module (`apps/api/src/routes/cockpit/index.ts`):**
  - [ ] `GET /api/v1/cockpit/panel/command` — Provider/org-scoped panel roll-up (Executive KPIs, Active Harm Clusters, Chart-Truth Ghost Bars, Dual-Ring Coverage, Leverage Matrix nodes, Ranked Queue, plus live counts from `close-the-loop`, `amp`, `mtm`, `auto-orders`, `coding`, `alerts`).
  - [ ] `POST /api/v1/cockpit/panel/simulate-batch` — Live deterministic projection of care-team batch protocols + AMP capture-rate ROI.
  - [ ] `POST /api/v1/cockpit/panel/delegate` — Dispatches approved batch protocols via existing Medgnosis services (`orders`, `amp`, `mtm`, `cohorts`) with PHI-safe `audit_log` entries.
  - [ ] `GET /api/v1/cockpit/patients/:id` — Full patient clinical state graph (30-month organ clusters w/ pre-computed $Z^{\text{ref}}$, vitals, medications + toxicity tags, listed vs. unlisted conditions, KDIGO, PREVENT, prevention radar, bundles, `DiagnosticReport`/`DocumentReference` metadata).
  - [ ] `POST /api/v1/cockpit/patients/:id/simulate` — Deterministic What-If therapy simulation.
  - [ ] `POST /api/v1/cockpit/patients/:id/commit-todo` — Pre-commit Layer 4 deterministic safety gate + audited execution of staged problem-list additions, orders, care-gap updates, and structured A&P / SuperNote handoff.
- [ ] **Shared Types & Parity Test Suite:**
  - [ ] Define Zod schemas and TypeScript contracts in `packages/shared/src/types/cockpit.ts`.
  - [ ] Port all 12 Aetheris mathematical, golden-patient, and adversarial safety-gate test vectors to Vitest in `apps/api/src/services/clinicalCore/*.test.ts` + RBAC/panel-scoping route tests in `apps/api/src/routes/cockpit/index.test.ts`.

**Acceptance Gate:** All 4 curated archetypes seed cleanly and query via `/api/v1/cockpit/patients/:id` with exact numerical parity to the Python engine (`±0.01`); panel command returns in `< 250 ms` for provider panels; all API tests + RBAC checks pass.

---

### Phase 3 — Tier 1 Panel Command Cockpit & Zero-Loss Population Workflows (`apps/web`)
*Goal: Deliver the complete 7-section Tier 1 Panel Command experience backed by live Fastify APIs, preserving every valuable population workflow from legacy Medgnosis pages.*

- [ ] **Custom SVG Visualization Components (`apps/web/src/components/cockpit/viz/`):**
  - [ ] `LeverageMatrixSVG.tsx` — `ResizeObserver` aspect-matched 2D Actionable Clinical Leverage Matrix (Velocity × Modifiable Leverage) with zero-click hover cross-filtering and 1-click drill-down.
  - [ ] `PanelCoverageRadarSVG.tsx` — 12-sector Dual-Ring Radar (Outer: General USPSTF/ACIP; Inner: Chronic Disease-Modifying Pillars) with hover sector highlight and batch simulation overlay.
  - [ ] `ChartTruthGhostBars.tsx` — Paired EHR Documented % vs. Evidence-Inferred True Prevalence bars.
- [ ] **Persistent Panel Executive Header & KPI Strip:**
  - [ ] Live KPIs (Modifiable 10-Yr Events Averted, Chart Truth %, Open Safety Harms, Dual-Ring Coverage & Projected Stars) + cadence filter (`All Panel` | `Today's Visits` | `Async Deteriorators`).
- [ ] **7 Priority-Ordered Tier 1 Views (`apps/web/src/pages/cockpit/panel/`):**
  - [ ] `pop-command`: Full-viewport `.is-viewport-fit` layout (Active Harm Strip + Leverage Matrix + Ranked Actionable Queue; 1-click drill-down into Tier 2).
  - [ ] `pop-safety`: Active Iatrogenic & Cancer Red-Flag Clusters + **integrated Close-the-Loop abnormal-result resolution (`reviewed`/`contacted`/`unable_to_reach`/`resolved`) & CHA₂DS₂-VASc anticoagulation gap panel** + critical inpatient MEWS/NEWS2 banners.
  - [ ] `pop-huddle`: Today's Scheduled Visits ranked by Leverage + **integrated Morning AI Briefing (`useMorningBriefing`)** + **AMP T-14 pre-visit prep**.
  - [ ] `pop-deob`: Chart Truth & Unlisted Dx Ghost-Bar Workspace + **integrated Population Finder `Accept / Does not have / Snooze` disposition actions**.
  - [ ] `pop-prevention`: Dual-Ring Coverage Radar + **integrated Care Lists / Disease Bundles batch order modal** + deep link to Analytics Measures/Bundles.
  - [ ] `pop-outreach`: Async Silent Deteriorators + Standing-Order Batch Protocols + **integrated AMP Capture-Rate ROI Slider, Auto-Orders Co-Sign Queue, and MTM PharmD Auto-Referral Roster**.
  - [ ] `pop-vbc`: Value-Based Stars & RAF powered by **live `/coding` HCC capture %, E&M visit-level shift distribution, and missed-opportunity worklist**.
- [ ] **Clinician-First Care-Team Delegation Drawer (`S` hotkey):**
  - [ ] 3-column drawer with **zero raw FHIR JSON**: Col 1 Grouped Care-Team Delegation Queue (PharmD / RN / Pre-Visit MD), Col 2 Copyable Morning Huddle Brief, Col 3 Workload Estimate + Standing-Order Guardrails + Projected Clinical Yield + post-commit handoff banner.
- [ ] **Routing Integration:** Set `/dashboard` (and `/`) to render Tier 1 Panel Command while preserving deep links and `QueryError` boundaries across all queries.

**Acceptance Gate:** Full-viewport Tier 1 Panel Command works end-to-end on live `/api/v1/cockpit/panel/*` + legacy endpoints; zero-click hover cross-filtering, batch simulation, delegation commit, and all preserved legacy workflows verified in Vitest + Playwright.

---

### Phase 4 — Tier 2 Single-Patient Organ-Synthesis Cockpit & Zero-Loss Chart Tools (`apps/web`)
*Goal: Deliver the complete 7-section Tier 2 Patient Cockpit with zero-click hover-morphing organ synthesis, live What-If simulation, clinician-first EHR To-Do drawer, and preserved chart tools.*

- [ ] **Custom Patient SVG Visualizations (`apps/web/src/components/cockpit/viz/`):**
  - [ ] `MicroSparklineSVG.tsx` (30-month analyte trend + normal corridor + What-If projected endpoint).
  - [ ] `AggregatedOrganChartSVG.tsx` (Normalized $Z^{\text{ref}}$ multi-analyte organ overlay + HIGH/LOW callout badges + derived ratios).
  - [ ] `KdigoMatrixSVG.tsx`, `PreventGaugeSVG.tsx`, `PreventionRadarSVG.tsx`, `LongitudinalVitalsChartSVG.tsx` (always-on hover vitals with full 4-digit years).
- [ ] **Persistent Patient Telemetry Strip (`PatientTelemetryBar.tsx`):**
  - [ ] `← Panel [P]` back navigation, visit slot, Leverage badge, demographics/subflags, interactive Vitals well (hover reveals longitudinal vitals chart), and Active Medications strip with real-time Drug-Organ Toxicity Badges (`Triple Whammy`, renal cap).
- [ ] **7 Priority-Ordered Tier 2 Views (`apps/web/src/pages/cockpit/patient/`):**
  - [ ] `pt-overview`: Unified Clinical Synthesis Overview connecting unlisted conditions, top organ trajectories, and open high-leverage actions.
  - [ ] `pt-deob`: EHR Documented vs. Obfuscated/Unlisted Ghost Conditions with cross-panel causal illumination + `Accept / Does Not Have / Snooze` disposition actions.
  - [ ] `pt-labs`: **Zero-Click Hover-Morphing 2×2 Organ Lab Workbench** (`Chem-7/RFT`, `Hepatic/LFT`, `Cardiometabolic`, `Hematology/CBC`) with Hover-Agg (`A`), Compare All, pin panel, ranked DDx cards + **preserved `FlowsheetGrid` & `ObservationTrendChart` toggle ("Table / Flowsheet View")**.
  - [ ] `pt-simulator`: Live **What-If Therapy Simulator** projecting +6m labs/vitals, AHA PREVENT™ 10Y/30Y risk curves, KDIGO migration, FIB-4, and dynamic safety guardrails (e.g., hyperkalemia watch, benign SGLT2i dip).
  - [ ] `pt-prevention`: General USPSTF/ACIP + Specific Chronic Disease Pillars Radar + **preserved CareGapsTab bundle deduplication** & red-flag upgrades (e.g., FIT → diagnostic colonoscopy).
  - [ ] `pt-meds`: Active Meds, PBM/Dispense history (`MedicationDispense` / `MedicationAdministration`), severity-bordered Allergies, and Drug-Organ Safety Matrix.
  - [ ] `pt-context`: Always-On Hover Longitudinal Vitals Graph + **Progress Notes Summary** + **preserved `DocumentsReportsTab` (`DiagnosticReport` & `DocumentReference` viewer with verbatim provenance span highlighting)** + Encounter History.
- [ ] **Clinician-First Bottom EHR To-Do Drawer (`S` hotkey):**
  - [ ] 3-column drawer with **zero raw FHIR JSON**: Col 1 Grouped Clinical To-Do Checklist (Problem List / Rx & Safety / Orders & Prevention), Col 2 Structured A&P Synthesis (**wired to SuperNote assembly + 1-click open in TipTap `EncounterNotePage`**), Col 3 Pre-Commit Safety Verification & Plain-Language Patient AVS + 1-gesture commit with post-action handoff banner.
- [ ] **Grounded "Ask Abby / MedGemma" Co-Pilot Slide-Over:**
  - [ ] Preserve `AbbyTab` interactive patient-context chat as a non-interruptive slide-over accessible from any Tier 2 view, showing provenance/verification status.
- [ ] **Routing Integration:** Mount Tier 2 at `/patients/:patientId` while keeping `/patients/:patientId/encounter-note` and `/patients/:patientId/supernote` seamlessly reachable from the To-Do Drawer.

**Acceptance Gate:** Zero-click hover morphing works across all 4 organ clusters; cross-panel causal illumination works; What-If updates PREVENT/KDIGO/sparklines live; EHR To-Do drawer stages & commits cleanly with zero raw JSON; all 4 archetypes + real `phm_edw` patients render cleanly.

---

### Phase 5 — Neuro-Symbolic Python Sidecar (`aegis-clinical-engine`) & Local MedGemma GPU Wiring
*Goal: Connect the Fastify API to the Python 4-Layer Neuro-Symbolic Engine on `:8010` powered by local Ollama MedGemma models on the RTX 3080 (10 GB VRAM + 128 GB DDR4), with SSE streaming and Layer 4 deterministic verification.*

- [ ] **Python Sidecar Environment (`aetheris/aegis-clinical-engine/`):**
  - [ ] Bootstrap isolated `uv` virtualenv (`uv sync --extra dev`) and configure `.env` for `:8010` + Ollama OpenAI-compatible gateway (`http://127.0.0.1:11434/v1`, `LLM_EXTRACTOR_MODEL=MedAIBase/MedGemma1.5:4b`, `LLM_SYNTH_MODEL=puyangwang/medgemma-27b-it:q4_0` or `gemma4:26b`, ready for 1-line swap to MedGemma 2 GGUFs).
  - [ ] Add `MedgnosisCanonicalSnapshotAdapter` accepting canonical patient state JSON posted from Fastify so the Python engine reasons over ANY real `phm_edw` patient (not only local FHIR seed files).
  - [ ] Implement SSE endpoint `POST /api/v1/synthesis/stream` streaming Layer 3 ranked DDx, multi-morbidity trade-off counseling, A&P synthesis, and patient AVS through Layer 4 Verification Gate (`±0.05` numeric match, provenance citation check, hard allergy/renal/K⁺ veto).
- [ ] **Fastify Sidecar Client & SSE Proxy (`apps/api/src/services/aetherisClient.ts`):**
  - [ ] Add env-configurable `AETHERIS_ENGINE_URL` (optional; off/graceful-fallback when unreachable so core Medgnosis never hard-depends on GPU availability).
  - [ ] Expose `GET /api/v1/cockpit/patients/:id/synthesis/stream` (SSE): immediately sends Frame 1 (deterministic Layer 2 telemetry < 250 ms), then streams Frame 2 (Layer 4 verified MedGemma synthesis), or falls back transparently with `"AI narrative synthesis paused — deterministic evidence active"` if sidecar times out (`> 4.0s`) or is offline.
  - [ ] Log any Layer 4 `gate_veto` events PHI-safely into Medgnosis's `audit_log` (aggregate/rule-code metadata only, zero raw PHI text).
- [ ] **Async Note Extraction Worker Hook:**
  - [ ] Add optional background job / hook to send new/changed `DocumentReference` notes through Tier-A MedGemma extractor and persist candidate extracted facts with verbatim `quote_span`, `char_start`, `char_end`, and clinician confirmation status (`unreviewed` / `confirmed` / `rejected`).
- [ ] **Admin Observability Integration:**
  - [ ] Surface optional Aetheris GPU sidecar health (`status`, `llmMode`, active models, FDA §3060 verification mode) inside **Admin → System Health** without slowing down the 60s health poll.

**Acceptance Gate:** Live SSE synthesis streams verified MedGemma output into Tier 2 on RTX 3080; adversarial veto test proves Layer 4 blocks unsafe suggestions (e.g., Lisinopril on ACEi cough, Metformin 2000 mg at eGFR 38) and logs a PHI-safe audit event; stopping the Python sidecar degrades gracefully to 100% deterministic cockpit mode with zero UI errors.

---

### Phase 6 — Analytics & Admin Visual Unification, Audit Carryovers, QA & Cutover Readiness
*Goal: Unify the rest of the application in the Aetheris Obsidian/Ceramic aesthetic, close remaining UI audit carryovers, pass every automated and standards gate, and prepare a safe, audited production cutover.*

- [ ] **Restyle Preserved Power-User & Operations Surfaces:**
  - [ ] Apply Aetheris Dark Obsidian / Ceramic Light neomorphic polish to **Analytics Workspace** pages (`MeasuresPage`, `BundlesPage`, `SurveillancePage`, `CohortManagerPage`, `DataQualityPage`, `CodingPage`, `PatientsPage` directory).
  - [ ] Apply cohesive Aetheris polish to `EncounterNotePage`, `SuperNotePage`, `SettingsPage`, and all **10 Admin Tabs** (`Dashboard`, `Users`, `Auth Providers`, `System Health`, `FHIR`, `EHR Integrations`, `ETL`, `Identity Review`, `Measure Governance`, `Audit`, `Roadmap`), verifying WCAG AA/AAA legibility in both modes.
- [ ] **Close Frontend Audit Carryover:**
  - [ ] Confirm `CloseTheLoop` UI (both integrated in `pop-safety` and any direct route) consumes the panel-scoped, windowed API with desktop + mobile E2E coverage (resolving remaining item #7 from `2026-12-20-backlog-audit-remediation.md`).
- [ ] **Comprehensive Playwright E2E Expansion (`apps/web/e2e/`):**
  - [ ] Add `cockpit-panel-command.spec.ts` (KPIs, hover cross-filtering, harm clusters, delegation drawer with zero raw JSON assertion, Dark/Ceramic `L` toggle, `[` rail collapse).
  - [ ] Add `cockpit-patient-drilldown.spec.ts` (4 curated archetypes, zero-click 2×2 organ hover morphing, What-If simulator live recalculation, To-Do drawer zero-JSON & commit flow, Flowsheet toggle, Abby drawer).
  - [ ] Re-run full Playwright suite (`npm run test:e2e --workspace=apps/web` + `test:e2e:release`) at desktop & mobile viewports.
- [ ] **Full Release Verification Gates (Mandatory Before Any Merge to `main`):**
  - [ ] `npm run verify:release` (no-cache typecheck, lint, test, build across all workspaces)
  - [ ] Python engine tests (`python3 -m unittest discover -s tests -v`) + live SSE & veto smoke test
  - [ ] Standards validators (`./scripts/fhir-validate.sh`, `./scripts/deqm-validate.sh`, `./scripts/qrda-validate.sh`, `./scripts/qpp-validate.sh`)
  - [ ] Safe migration dry-run (`npm run release:migrations -- --env-file .env.production`)
  - [ ] `git diff --check`
- [ ] **Side-by-Side Live Preview & Cutover Sign-Off:**
  - [ ] Launch full staging preview from `/home/smudoshi/Github/Medgnosis-aetheris` (`:5180` / `:3012` / `:8010`) for interactive visual review by user.
  - [ ] Obtain explicit user approval before merging `feat/aetheris-overhaul` into `main` (triggering controlled production deployment + post-deploy health & public smoke check on `https://medgnosis.acumenus.net`).

**Acceptance Gate:** Every code, standards, E2E, Python, and visual-review gate is green; user explicitly signs off on staging preview prior to merging to `main`.
