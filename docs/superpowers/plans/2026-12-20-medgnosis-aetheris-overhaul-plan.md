# Medgnosis + Aetheris + Abby 2.0 — Master Overhaul Plan & Checklist

> **Completed & Verified:** 2026-12-20  
> **Isolated Worktree:** `/home/smudoshi/Github/Medgnosis-aetheris` (`feat/aetheris-overhaul`)  
> **Production Repo (Untouched Until Cutover Approval):** `/home/smudoshi/Github/Medgnosis` (`main` @ `02c68db`, live at `https://medgnosis.acumenus.net`)  
> **Companion Knowledge Base:** [docs/KNOWLEDGE_BASE.md](file:///home/smudoshi/Github/Medgnosis-aetheris/docs/KNOWLEDGE_BASE.md)

---

## 1. Completed Architecture & Staging Ports

| Service | Live Staging Port (`../Medgnosis-aetheris`) | Status |
| :--- | :---: | :--- |
| Vite React 19 SPA (`apps/web`) | `http://localhost:5180` | Live Preview Ready |
| Fastify API (`apps/api`) | `http://127.0.0.1:3012` | Live Preview Ready |
| Aetheris Python Neuro-Symbolic Engine | `http://127.0.0.1:8010` | Live Preview Ready (`15/15` pytest) |
| Local Ollama GPU Inference (`RTX 3080`) | `http://127.0.0.1:11434` | Live (`qwen3:8b`, `MedGemma1.5:4b`, `medgemma-27b-it:q4_0`) |

---

## 2. Master Checklist (All Pre-Cutover Gates Verified)

### Phase 0 — Isolated Worktree Baseline & Dev Environment Verification
- [x] Isolated git worktree `/home/smudoshi/Github/Medgnosis-aetheris` on `feat/aetheris-overhaul` (main production repo untouched at `02c68db`).
- [x] Copied cleaned `aetheris/`, `docs/KNOWLEDGE_BASE.md`, `CLAUDE.md`, marketing strategy doc, and updated `.gitignore`.
- [x] Parameterized `apps/web/vite.config.ts` (`VITE_PORT`, `VITE_API_TARGET`).
- [x] Installed `npm ci` and verified clean baseline across all packages & Python tests.

### Phase 1 — Aetheris Design System & Unified React 19 Shell (`apps/web`)
- [x] Ported Dark Obsidian (`#0c1118`/`#121923`/`#0a0f16`) & Daylight Ceramic Alabaster (`#e5ebf2`/`#ecf1f7`/`#dfe6ef`) tokens + `aetheris.css` neomorphic primitives & causal illumination (`[data-evidence-lit]`).
- [x] Built Persistent Two-Tier Command Bar (`AppShell.tsx`) with Medgnosis branding, Tier Switcher (`P`), Workspace Switcher, silent `EHR Sync · FHIR R4` pill, WebSocket `Live`, Obsidian/Ceramic toggle (`L`), Alert Slide-Over, `Cmd+K`, and role-gated `Admin`.
- [x] Built Priority-Ordered Collapsible Left Navigation Rail (`ClinicalNavRail.tsx`, `[` collapse) adapting across Tier 1 Panel, Tier 2 Patient, and Analytics Suite.
- [x] Preserved protected Auth/MFA/OIDC/invite/reset/SMART launch flows and logout modal.

### Phase 2 — Curated Archetype Seeding & Native Deterministic Clinical Engine (`packages/db` + `apps/api`)
- [x] Built idempotent `seed-aetheris-archetypes.ts` (`npm run db:seed-aetheris`) and seeded all 4 archetypes into local Medgnosis Postgres (`SYN-AETH-*`: Marcus Vance `1005799`, Elena Morales `1005800`, David Okafor `1005801`, Priya Nair `1005802`).
- [x] Built native TypeScript Layer 2 & Layer 4 Clinical Core (`terminology.ts`, `calculators.ts`, `extractor.ts`, `safety.ts`, `patientCockpit.ts`, `panelCommand.ts`) with partial-index-safe Postgres queries (`coldMs ~193ms`, `warmMs ~0.02ms`).
- [x] Mounted `/api/v1/cockpit` (`GET /archetypes`, `GET /panel/command`, `POST /panel/simulate-batch`, `POST /panel/delegate`, `GET /patients/:id`, `POST /patients/:id/simulate`, `POST /patients/:id/commit-todo` with HTTP 422 Layer 4 veto & PHI-safe audit).

### Phase 3 — Tier 1 Panel Command Cockpit (`apps/web`)
- [x] Built `LeverageMatrixSVG`, `PanelCoverageRadarSVG`, `ChartTruthGhostBars`.
- [x] Built all 7 Priority-Ordered Tier 1 views integrating Close-the-Loop, Morning Briefing, AMP T-14, Population Finder dispositions, Care Lists, AMP ROI Slider, Auto-Orders Co-Sign, MTM Referrals, and Coding/HCC/E&M.
- [x] Built clinician-first 3-column Care-Team Delegation Drawer (`S`, zero raw FHIR JSON).

### Phase 4 — Tier 2 Single-Patient Organ-Synthesis Cockpit (`apps/web`)
- [x] Built 6 patient SVG visualizations (`MicroSparklineSVG`, `AggregatedOrganChartSVG`, `KdigoMatrixSVG`, `PreventGaugeSVG`, `PreventionRadarSVG`, `LongitudinalVitalsChartSVG`).
- [x] Built Persistent Patient Telemetry Strip with always-on hover Longitudinal Vitals chart, real-time Medication Toxicity Badges, and Archetype Switcher.
- [x] Built all 7 Priority-Ordered Tier 2 views: Unified Synthesis, Unlisted & Safety (with verbatim note provenance & disposition controls), Zero-Click Hover-Morph 2×2 Organ Labs + preserved `FlowsheetGrid`/`ObservationTrendChart` toggle, Live What-If Simulator, Dual-Ring Prevention Radar + preserved 45-Bundle `CareGapsTab`, Meds & Severity-Bordered Allergies, and Context + preserved `DocumentsReportsTab`/`EncountersTab`.
- [x] Built clinician-first 3-column EHR To-Do Drawer (`S`, zero raw FHIR JSON, SuperNote/EncounterNote handoffs, Layer 4 safety check & commit).

### Phase 5 — Neuro-Symbolic Python Sidecar (`aegis-clinical-engine`) & Local GPU Wiring
- [x] Bootstrapped `uv` venv (`15/15` pytest including snapshot synthesis, Layer 4 adversarial veto, and FastAPI SSE).
- [x] Extended `aegis-clinical-engine` with `POST /api/v1/synthesis/snapshot` & `POST /api/v1/synthesis/stream` + verified live RTX 3080 `verified_llm` inference passing Layer 4.
- [x] Built `apps/api/src/services/aetherisClient.ts`, mounted `POST /cockpit/patients/:id/synthesis` & `GET /cockpit/patients/:id/synthesis/stream` (with PHI-safe `cockpit_gate_veto` audit), surfaced optional sidecar telemetry in Admin → System Health, and wired on-demand `"MedGemma Synth"` UI in Patient Cockpit.

### Phase 6 — Analytics/Admin Visual Unification, Close-the-Loop Carryover & Release Verification
- [x] Unified `.surface` / `.card` tokens in `globals.css` so Analytics Suite, Encounter/SuperNote, Settings, and all 10 Admin tabs share Aetheris Dark Obsidian & Ceramic Light neomorphic depth.
- [x] Enhanced `CloseTheLoopPage` with windowed pagination and full `QueryError` handling on stats, loops, and risk scores.
- [x] Added dedicated E2E specs: `cockpit-panel-command.spec.ts`, `cockpit-patient-drilldown.spec.ts`, and `abby-assistant.spec.ts`.

### Phase 7 — Abby 2.0 Total Revamp (Ported from UDC/DayFlow Glance Architecture)
- [x] Ported Glance's Gemini 2.5 Flash (`fast`) / Gemini 2.5 Pro (`deep`) SSE streaming engine, native Medgnosis clinical & admin function calling, Google Search grounding with citations, multimodal attachments (images/PDF/CSV/TXT), `<followups>` chips, Gemini Native HD TTS (8 voices), and Multimodal Audio STT (`apps/api/src/services/abby/gemini.ts`).
- [x] Built Full Live Context Hydrator (`apps/api/src/services/abby/contextBuilder.ts`) fusing live screen state + RBAC-scoped Patient Cockpit + Provider Panel Command + Admin-only live System Health / Workers / Scheduler / Migrations / EHR Tenants / Users / Invites / Audit telemetry + Built-in Deterministic Fallback Engine (never gates the product!).
- [x] Mounted `/api/v1/abby/*` (`GET /status`, `POST /config/local`, `POST /chat`, `POST /chat/stream`, `POST /tts`, `POST /transcribe`) with RBAC patient/admin gating and PHI-safe audit (`apps/api/src/routes/abby/index.test.ts`).
- [x] Built global Glance-style `AbbyPanel`, `AbbyMarkdown` (XSS-safe tables/code/copy), and persistent `useAbbyStore` (multi-thread history, follow-up tasks, non-PHI workflow memory, slash commands `/`, Fast/Deep, Search, Persona, Voice, Mic, In-App Gemini/Ollama Setup), wired globally in `AppShell` (`G` hotkey), `AdminPage` (live tab sync), and `AbbyTab`.

### Release & Standards Verification Gates
- [x] `npm run verify:release` (all 5 packages: typecheck, lint, unit tests, production build)
- [x] Full Playwright E2E suite (`33/33` passed, zero unhandled API calls)
- [x] Python `aegis-clinical-engine` pytest (`15/15` passed in `0.28s`)
- [x] HL7 FHIR US Core 7.0 + QI-Core 7.0.2 + Da Vinci DEQM 5.0 (`0 errors, 0 warnings`)
- [x] QRDA Cat I/III + QPP JSON validation (`OK`)
- [x] Migration parity dry-run (`92` applied, `0` pending)
- [x] `git diff --check` (clean)
- [ ] **Pending User Sign-Off:** Interactive visual review on live staging preview (`http://localhost:5180`) before merging `feat/aetheris-overhaul` → `main`.
