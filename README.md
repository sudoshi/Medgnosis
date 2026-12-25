<div align="center">

# Medgnosis

### Clinical Population Command, De-Obfuscation & Evidence-Based Decision Support

**Every patient. Every hidden diagnosis. Every gap. Zero black boxes.**

Powered by the **Aetheris** 4-layer neuro-symbolic EBM engine and the **Abby 2.0** strictly clinician-only harness, Medgnosis unifies a **1M+ patient hybrid warehouse**, a **2-tier adaptive neomorphic clinical cockpit**, **SQL-authoritative quality measurement**, and **HL7-validated FHIR R4 / CDS Hooks / DEQM interoperability** into one open, auditable platform.

[![Completion](https://img.shields.io/badge/Global_Checklist-42%2F42_GC_Verified-2EE6A6)](docs/superpowers/plans/2026-12-22-global-completion-checklist.md)
[![FHIR R4](https://img.shields.io/badge/US_Core_7.0.0_%2F_QI--Core_7.0.2-13%2F13_Pass_(0_err)-38BDF8)](scripts/fhir-validate.sh)
[![Da Vinci DEQM](https://img.shields.io/badge/Da_Vinci_DEQM_5.0.0-3%2F3_Pass_(0_err)-38BDF8)](scripts/deqm-validate.sh)
[![Stack](https://img.shields.io/badge/Fastify_5_%C2%B7_React_19_%C2%B7_MedGemma_2-0C1118)](#architecture)
[![License](https://img.shields.io/badge/License-Apache_2.0-F5B041.svg)](LICENSE)

[**Live Platform (medgnosis.app)**](https://medgnosis.app) · [**Introduction Guide**](docs/MEDGNOSIS-INTRODUCTION-GUIDE.md) · [**Knowledge Base**](docs/KNOWLEDGE_BASE.md) · [**Interactive Showcase**](website/index.html)

</div>

---

![Medgnosis Aetheris Tier 1 Panel Command](docs/screenshots/01-aetheris-panel-command.png)

> **Tier 1 · Aetheris Panel Command** — Real-time harm-cluster surveillance (*Triple Whammy NSAID+RAAS+Diuretic*, *Renal-Dosing Overdose*, *Microcytic Drift + Overdue Colonoscopy*, *Unanticoagulated AFib*), an **Actionable Clinical Leverage Matrix** plotting deterioration velocity against modifiable guideline impact, and a priority-ranked patient queue.

---

## Why Medgnosis Exists

Value-based care and clinical decision support suffer from three compounding failures:

1. **Chart Obfuscation**: Critical chronic conditions (CKD Stage 3a, T2DM, MASLD with elevated FIB-4, occult GI anemia, paroxysmal AFib) sit buried in longitudinal labs and intake notes — missing from the EHR problem list until an avoidable hospitalization occurs.
2. **Opaque Measurement**: Closed quality vendors ship proprietary eCQM math clinicians can neither inspect nor defend at audit time.
3. **Alert Fatigue & Unverified AI**: Interruptive pop-ups overwhelm providers while unconstrained LLMs risk hallucinated dosing math or ungrounded patient interactions.

**Medgnosis + Aetheris flips the model.** Deterministic clinical math (AHA PREVENT 2024, CKD-EPI 2021, KDIGO G/A, FIB-4) and **SQL-authoritative quality measures** establish unshakeable clinical ground truth. Local GPU **MedGemma 2** extracts unstructured note spans and drafts APSO+EBM **SuperNotes**, while **Layer 4 server-side drug-safety vetoes (`HTTP 422`)** ensure an LLM can never override hard clinical guardrails. **Abby 2.0** operates strictly as a clinician-only ambient harness — AI augments cognition behind the scenes and never steps between clinician and patient.

---

## Visual Tour — The 2-Tier Aetheris Clinical Cockpit

| Tier 2 · Patient Organ-Synthesis Cockpit | Tier 2 · What-If Therapy Simulator (AHA PREVENT 2024 + KDIGO) |
|---|---|
| ![Patient Organ-Synthesis Cockpit](docs/screenshots/02-aetheris-patient-cockpit.png) | ![What-If Guideline Therapy Simulator](docs/screenshots/04-aetheris-simulator.png) |
| Problem-list reconciliation exposes unlisted diagnoses with longitudinal proof alongside cross-panel renal/hepatic organ synthesis and drug-organ hazard alerts. | Toggle guideline pillars (stop NSAID, start SGLT2i, titrate ARB, intensify statin) and watch 10-year/30-year **AHA PREVENT** CVD risk and **KDIGO 2024** renal prognosis shift in real time. |

| Tier 2 · 2×2 Organ Labs Workbench | Tier 1 · Chart Truth vs. Clinical Reality |
|---|---|
| ![Organ Labs Workbench](docs/screenshots/03-aetheris-organ-labs.png) | ![Chart Truth Ghost Bars](docs/screenshots/05-aetheris-deobfuscation.png) |
| Normalized multi-organ longitudinal trajectories (`CKD-EPI 2021` eGFR slope, `uACR`, `FIB-4` cross-panel fusion with CBC platelets, De Ritis ratio) with preattentive chromatic discipline. | Striped ghost bars expose every gap between coded EHR diagnoses and laboratory/note-evidenced clinical reality across the entire panel, tied directly to CY2027 **CMS-HCC V28** capture. |

| Dual-Mode Ceramic Alabaster (1000-Lux Exam Room · Hotkey `L`) | 1M+ Patient Warehouse Population Workspace |
|---|---|
| ![Daylight Ceramic Alabaster Mode](docs/screenshots/06-aetheris-daylight.png) | ![Population Dashboard](docs/screenshots/07-population-dashboard.webp) |
| Press `L` anywhere to toggle from Dark Obsidian biometric telemetry to high-luminance **Ceramic Alabaster** engineered for sunlit exam rooms. | Sub-second population command across **1,005,798 active patients**, daily clinic schedules, 20,270+ open care gaps, and real-time WebSocket critical alerts. |

| Population Finder (Lab-Evident Unlabeled Conditions) | 45 Evidence-Based Disease Bundles & 750+ Quality Measures |
|---|---|
| ![Population Finder](docs/screenshots/08-population-finder.webp) | ![Disease Bundles](docs/screenshots/09-care-bundles.webp) |
| Audited clinician disposition (`Accept`, `Reject`, `Does not have`, `Snooze 12mo`) for unlabeled CKD and under-staged chronic conditions. | 45 deduplicated clinical condition bundles and 750+ SQL-authoritative eCQM / HEDIS / APM quality measures with Wilson confidence intervals and auditable measure dossiers. |

---

## Core Clinical & Platform Capabilities

- **2-Tier Aetheris Clinical Cockpit**: Seamless spatial continuity between **Tier 1 Panel Command** (`pop-command`, `pop-safety`, `pop-huddle`, `pop-deob`, `pop-prevention`, `pop-outreach`, `pop-vbc`) and **Tier 2 Patient Organ-Synthesis Cockpit** (`pt-overview`, `pt-deob`, `pt-labs`, `pt-simulator`, `pt-prevention`, `pt-meds`, `pt-context`), with persistent cockpit dispositions (`phm_edw.cockpit_disposition`) and care-team delegation tasks (`phm_edw.care_team_task`).
- **Deterministic EBM Math & FDA §3060 Non-Device CDS**: Published **AHA PREVENT 2024** equations (`preventr` parity), authoritative **eGFR unification** (`<=365d` lab else **CKD-EPI 2021** + >30% discordance badge), **KDIGO 2024** G/A staging, **FIB-4**, **CHA₂DS₂-VASc**, **NEWS2/MEWS**, and **Layer 4 server-side drug-safety vetoes (`HTTP 422`)**. Every recommendation exposes raw longitudinal inputs, exact math, and cited guidelines — zero autonomous order execution.
- **AI-Augmented EBM SuperNote & 81-Condition CMS-HCC V28**: Pre-assembled APSO+EBM notes with Layer 4 verification, HL7 `AIAST` tagging, attested 8-resource FHIR R4 Bundle submission, amendment / soft-delete lifecycle, and an **81-condition CY2027 CMS-HCC V28 register** backed by Tier C MedGemma batch verification.
- **Abby 2.0 (Strictly Clinician-Only Harness)**: Multimodal streaming clinical assistant (`G` hotkey) running locally on GPU **MedGemma 2** (`:8010`) with zero PHI egress by default, plus **Cloud-AI BAA PHI gating** (`phiGate.ts`) when Anthropic cloud mode is explicitly approved.
- **HL7-Validated Interoperability**:
  - **13/13 US Core 7.0.0 / QI-Core 7.0.2** fixtures and **3/3 Da Vinci DEQM 5.0.0** bundles passing HL7 Validator `v6.9.10` at **`0 errors, 0 warnings`**
  - **CDS Hooks 2.0.1** discovery & feedback (`/cds-services`), **SMART App Launch 2.2** with tenant-configurable PCP/user attribution, **SMART Backend Services JWKS** (`/.well-known/jwks.json`), and **>100k-patient Bulk Data `$export`** kickoff/poll/import/resume/cancel/tombstone orchestration
  - **SQL-authoritative quality measures** generating FHIR `MeasureReport`, structured QDM **QRDA Cat I**, **QRDA Cat III**, and **QPP JSON**
- **3-Pillar 15-Page HFE Admin Console**: Deep dependency probes (`/health/deps`), PHI-free per-route p50/p95 latency telemetry (`/api/v1/admin/telemetry/routes`), durable Redis audit outbox, opt-in nightly retention, live 5-test Data Quality scorecard, SanteMPI EMPI calibration controls, and an evidence-backed read-only `RoadmapLedger`.
- **Enterprise Auth & Single-Source RBAC**: Local JWT access/refresh tokens, TOTP MFA (QR + hashed recovery codes), tokenized invite activation, active session revocation, Authentik OIDC federation + JIT group mapping, `EB-01` explicit provider identity binding (`app_users.provider_id`), and single-sourced 5-role RBAC (`provider`, `care_coordinator`, `analyst`, `admin`, `super_admin`) with `requirePatientAccess` enforcement.

---

## Current Status & Transparent Limitations

All **42/42 in-code completion items (`GC-01`–`GC-42`)** plus **`EB-01` (explicit provider identity binding)** are verified and deployed on `main` (`0 critical / 0 high` npm audit advisories, `0` ESLint warnings, `52` Playwright E2E tests). The remaining external/organizational go-live gates (`EB-02`–`EB-03`, `EB-05`–`EB-14` — vendor sandbox credentials, external Cypress/QPP validators, HIPAA/BAA package, 345 GB restore drill) are tracked transparently in [docs/OWNER-GOLIVE-ACTION-GUIDE.md](docs/OWNER-GOLIVE-ACTION-GUIDE.md).

Key documented boundaries (see [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md)):
- **SQL is the sole quality-measure evaluator** — the CQL sidecar, QDM bridge, semantic-drift review, and CMS122 CQL promotion were permanently retired on 2026-12-20; FHIR `MeasureReport` and DEQM payloads derive directly from governed SQL star-schema results.
- **Simulated Inpatient Surveillance**: Acute MEWS/NEWS2 surveillance runs on a clearly badged `Simulated data` stream until connected to a live HL7v2/ADT or FHIR Subscription feed (`EB-14`).
- **External EHR Write-Back**: Local commits explicitly badge `Saved to Medgnosis (not sent to EHR)` until live Epic/Oracle user-context write tokens are onboarded (`EB-05`).
- **EMPI Probabilistic Matching**: SanteMPI Phase 1 sidecar and calibration suite achieve `0%` false auto-merge on twins/households; live auto-attach remains disabled (`MPI_ENABLED=false`) pending clinical sign-off.

---

## Architecture

```text
apps/
  api/         Fastify 5 API (34+ route modules, 120+ services, 18 BullMQ workers)
  web/         Vite 8 + React 19 SPA (2-Tier Aetheris Cockpit + 15-Page HFE Admin Console)
aetheris/
  aegis-clinical-engine/   4-Layer Neuro-Symbolic Python GPU Sidecar (:8010, MedGemma 2)
  aegis-clinical-cockpit/  Aetheris Adaptive Neomorphic Design Tokens & Reference Cockpit
packages/
  db/          PostgreSQL client & checksum-tracked runner (99 applied migrations 001–100)
  shared/      Zod v4 schemas, single-sourced RBAC (rbac.ts), RoadmapLedger
  solr/        Apache Solr search acceleration (search & clinical cores + PG CDC)
docker/        Container definitions (nginx, api, worker, redis, solr, SanteMPI + ATNA ARR)
```

### Hybrid Data Layer
- **`phm_edw`** (3NF Enterprise Data Warehouse): ~1,005,791 active patients, 21 FHIR resource hydrators, `cockpit_disposition`, `care_team_task`, `supernote_fhir_submission`, clinical rules, EHR tenant/Bulk/EMPI ledgers.
- **`phm_star`** (Kimball Analytics Star Schema): Pre-aggregated `mv_dashboard_stats`, `fact_patient_gap_snapshot`, quality measure strata, and Wilson CI analytics.
- **`public`**: Auth, OIDC/MFA, sessions, durable audit ledger, and advisory-locked `_migrations`.

### API Surface

| Public / Standards Route | Description |
|---|---|
| `/health` | Fast runtime + PostgreSQL liveness check |
| `/health/deps` | Admin-authenticated deep dependency probe (PG, Redis, BullMQ, Solr, Aetheris, SanteMPI, Audit Outbox) |
| `/cds-services` | CDS Hooks 2.0.1 discovery and feedback |
| `/.well-known/jwks.json` | SMART Backend Services public signing keys |

Versioned `/api/v1/*` modules include: `auth`, `cockpit`, `abby`, `supernote`, `patients`, `dashboard`, `measures`, `bundles`, `care-gaps`, `alerts`, `cds`, `insights`, `search`, `fhir`, `admin`, `orders`, `rules`, `value-sets`, `problem-list`, `population-finder`, `close-the-loop`, `risk-models`, `auto-orders`, `amp`, `mtm`, `surveillance`, `glucometrics`, `data-quality`, `cohorts`, `coding`, and `ehr`.

### 18 Background BullMQ Workers
`rules-engine`, `ai-insights`, `measure-calculator`, `population-finder`, `close-the-loop`, `risk-model`, `auto-orders`, `amp`, `mtm`, `surveillance`, `data-quality`, `cohort-flags`, `etl-pipeline`, `ehr-bulk-import`, `ehr-patient-context-refresh`, `mpi-feed`, `audit-outbox`, and `nightly-scheduler`.

---

## Quick Start

**Prerequisites:** Node.js >= 20, npm >= 10, Docker (for Postgres / Redis / Solr / SanteMPI).

```bash
npm install
cp .env.example .env
npm run demo:infra
npm run demo:setup
npm run dev
```

Open **http://localhost:5175**.

### Seeded Local Demo Accounts (Development Only)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@medgnosis.app` | `password` |
| Provider | `dr.chen@medgnosis.app` | `password` |
| Provider | `nurse.williams@medgnosis.app` | `password` |
| Analyst | `analyst@medgnosis.app` | `password` |
| Care Coordinator | `coordinator@medgnosis.app` | `password` |

---

## Validation & Standards Gates

```bash
# Full release gate (no Turbo cache)
env -u DATABASE_URL npm run verify:release
git diff --check

# Offline-by-default HL7 / CMS standards validators
./scripts/fhir-validate.sh    # 13/13 US Core 7.0.0 / QI-Core 7.0.2
./scripts/deqm-validate.sh    # 3/3 Da Vinci DEQM 5.0.0
./scripts/qrda-validate.sh    # Structured QDM QRDA Cat I / Cat III
./scripts/qpp-validate.sh     # QPP JSON structural validation

# Playwright E2E suite (52 tests)
npm run test:e2e:release --workspace=apps/web
```

---

## Interactive Mini-Website

Medgnosis includes a standalone Scroll Experience showcase site in [`website/`](website/index.html) featuring a parallax biometric cockpit reveal, an interactive **Dark Obsidian ↔ Daylight Ceramic Alabaster** split-curtain comparison slider, a pinned 2-tier walkthrough, and the 4-layer neuro-symbolic verification architecture. Preview locally:

```bash
python3 -m http.server 8096 --directory website
# Open http://localhost:8096
```

---

## Documentation Map

| Resource | Path |
|---|---|
| **Global Completion Checklist (42/42 GC)** | [docs/superpowers/plans/2026-12-22-global-completion-checklist.md](docs/superpowers/plans/2026-12-22-global-completion-checklist.md) |
| **Owner Go-Live Action Guide (`EB-01`–`EB-14`)** | [docs/OWNER-GOLIVE-ACTION-GUIDE.md](docs/OWNER-GOLIVE-ACTION-GUIDE.md) |
| **Master Knowledge Base** | [docs/KNOWLEDGE_BASE.md](docs/KNOWLEDGE_BASE.md) |
| **Comprehensive Introduction Guide** | [docs/MEDGNOSIS-INTRODUCTION-GUIDE.md](docs/MEDGNOSIS-INTRODUCTION-GUIDE.md) |
| **AI-Augmented CDS & SuperNote Whitepaper** | [docs/CDS-CLINICAL-RECORD-AUGMENTATION-SUPERNOTE-2026.md](docs/CDS-CLINICAL-RECORD-AUGMENTATION-SUPERNOTE-2026.md) |
| **Known Limitations** | [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md) |
| **Admin Operator Guide** | [docs/ADMIN-OPERATOR-GUIDE.md](docs/ADMIN-OPERATOR-GUIDE.md) |
| **SQL Measure Governance** | [docs/SQL-MEASURE-GOVERNANCE.md](docs/SQL-MEASURE-GOVERNANCE.md) |
| **Validation Gates Runbook** | [docs/superpowers/runbooks/validation-gates.md](docs/superpowers/runbooks/validation-gates.md) |
| **Deployment Runbooks** | [docs/superpowers/runbooks/deployment-runbooks.md](docs/superpowers/runbooks/deployment-runbooks.md) |

---

## License

Apache License 2.0
