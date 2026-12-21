# Medgnosis — Comprehensive Clinical, Administrative & Technical Introduction Guide

> **Platform:** **Medgnosis** (*Clinical Decision Support Platform*) powered by **Aetheris** (*Multi-Technology Evidence-Based Medicine Engine*) and orchestrated through **Abby 2.0** (*Strictly Clinician-Only Multimodal Agentic Harness*)  
> **Edition:** December 2026 Unified Architecture Baseline  
> **Codebase Ground Truth:** `main` (`f1bf10e`, Deployed Production at `https://medgnosis.acumenus.net`) reconciled with `feat/ai-augmented-supernote` (`fc5f5ae`, Verified Feature Branch, Pending Merge)  
> **Companion Research & Reference:** [CDSS-RESEARCH-COMPENDIUM-2026.md](./CDSS-RESEARCH-COMPENDIUM-2026.md) · [KNOWLEDGE_BASE.md](./KNOWLEDGE_BASE.md) · [current-state.md](./superpowers/current-state.md) · [2026-12-20 Functional Completion Plan](./superpowers/plans/2026-12-20-medgnosis-functional-completion-plan.md)

---

## Status Badge Key & Truthfulness Convention

Medgnosis enforces an engineering-wide commitment to **clinical and operational honesty** (Phase A hardening, 2026-12-20): no capability, calculation, or integration is presented as active unless backed by live data and verified code. Every capability in this guide carries one of three explicit status markers when helpful for operational clarity:

| Badge | Meaning |
| :--- | :--- |
| **`[LIVE ON MAIN]`** | Shipped, tested, and deployed on `main` (`f1bf10e`). Active in production today. |
| **`[SUPERNOTE BRANCH · PENDING MERGE]`** | Built and verified on `feat/ai-augmented-supernote` (`fc5f5ae`: 1,457 automated tests, 35/35 Playwright E2E, `0 errors / 0 warnings` on official HL7 Validator `v6.9.10`, live GPU MedGemma 2 execution) and awaiting rebase/merge onto `main` (see Appendix D merge checklist). |
| **`[ROADMAP / OPEN]`** | Tracked open engineering work (Phases D–G, A10, A11, B8, B10, C7) or externally blocked enterprise milestones (`EXTERNAL-BLOCKED-ITEMS.md`). |

---

## How to Use This Guide (Fast-Track Reading Paths)

This manual is structured so **clinicians**, **health-system administrators & compliance officers**, and **software/interoperability/platform engineers** can either read end-to-end or jump directly to the sections tailored to their responsibilities:

| Reader Role | Recommended Path | Persona HOWTO |
| :--- | :--- | :--- |
| **CMIO / Chief Medical Officer / Clinical Executive** | Part I (Sec 1–2) → Sec 3–8 → Part III (Sec 10–12) → Appendix D | [HOWTO 6](#howto-6--cmio--clinical-informaticist--empi--knowledge-steward-rbac-admin--lens-clinical) |
| **Primary Care / Outpatient Clinician (MD/DO/NP/PA)** | Sec 1–2 → Part II (Sec 3–8) → Appendix B (Shortcuts) | [HOWTO 1](#howto-1--primary-care--outpatient-clinician-md--do--np--pa--rbac-provider) |
| **Specialist & Acute / Inpatient Clinician** | Sec 2 → Sec 3, 5, 6, 9.5–9.6 | [HOWTO 2](#howto-2--specialist--acute--inpatient-clinician-rbac-provider) |
| **Care Coordinator / RN Care Manager** | Sec 1–2 → Sec 4, 9.2–9.4 | [HOWTO 3](#howto-3--care-coordinator--rn-care-manager-rbac-care_coordinator) |
| **Clinical Pharmacist (PharmD)** | Sec 2, 5.4, 6.3, 9.4–9.5 | [HOWTO 4](#howto-4--clinical-pharmacist-pharmd--rbac-provider-or-care_coordinator) |
| **Quality / Population Health Analyst & CDI/HCC Coder** | Sec 1, 4, 9.1, 9.3, 9.6, 10.1 | [HOWTO 5](#howto-5--quality--population-health-analyst--cdi--hcc-coder-rbac-analyst) |
| **EHR Integration & Interoperability Engineer** | Sec 1–2 → Sec 8, 11.3, 14, 16 | [HOWTO 7](#howto-7--ehr-integration--interoperability-engineer-rbac-admin--lens-platform) |
| **Platform / DevOps / SRE Administrator** | Sec 1–2 → Sec 11.3–11.4 → Part IV (Sec 13–17) | [HOWTO 8](#howto-8--platform--devops--sre-administrator-rbac-admin--lens-platform) |
| **Security Officer / HIPAA Privacy / Super Admin** | Sec 2 → Part III (Sec 10–12) → Sec 17.1–17.2 → Appendix C | [HOWTO 9](#howto-9--security-officer--super-admin-rbac-super_admin--lens-security) |

---

## Platform Snapshot Telemetry (Verified Dec 2026 Baseline)

| Dimension | Verified Metric / State |
| :--- | :--- |
| **Warehouse Scale (`phm_edw` / `phm_star`)** | ~1,005,791 active patients · 28.7M encounters · 42.4M conditions · 195M procedures · 17 hydrated FHIR R4 resource families |
| **Clinical Knowledge & Quality** | 399 SQL-authoritative quality measures · 45 disease care-gap bundles · 30 deduplication rules · 1,545 VSAC value sets · 25 population cohorts · CMS-HCC V28 coding |
| **Deterministic Clinical Core (Aetheris Layer 2/4)** | 13 deterministic clinical math/velocity/drift functions · server-derived Layer 4 safety gate (`HTTP 422` hard veto) · `~193 ms` cold / `<1 ms` warm queries |
| **Clinical & Operational UI** | 2-Tier Clinical Cockpit (14 priority views) · 12 Analytics & Clinical Ops workspaces · 3-Pillar 15-Page HFE Admin Console · Dark Obsidian & Daylight Ceramic Alabaster (`L`) |
| **Abby 2.0 Harness** | 5 allowlisted tool families (25 clinical & admin sub-actions) · 17 slash commands · SSE streaming · local GPU `medgemma2` default (`phiMode: full`) · Cloud-AI BAA PHI gate |
| **Backend & Background Services** | Fastify 5 API (35 route modules) · 17 BullMQ workers · 95 SQL migrations (`001`–`096`) · Apache Solr (`search` & `clinical` cores, 6 entity indexers, PG CDC) · SanteMPI EMPI + ATNA ARR · Python GPU sidecar (`:8010`) |
| **Standards & Automated Verification** | HL7 Validator `v6.9.10` (`US Core 7.0.0`, `QI-Core 7.0.2`, `DEQM 5.0.0`): **`0 errors, 0 warnings`** · QRDA Cat I/III & QPP JSON CI gates · 128 API / 34 Web / 13 E2E test suites (`main`); 1,457 tests + 35/35 E2E (`feat/ai-augmented-supernote`) |

---

## Table of Contents

- **PART I — Executive Vision, Clinical Philosophy & Safety Foundations**
  - [1. What Is Medgnosis? Platform, Engine & Harness Architecture](#1-what-is-medgnosis-platform-engine--harness-architecture)
  - [2. Foundational Clinical AI Ethos, Human Factors Engineering & Regulatory Safety-by-Design](#2-foundational-clinical-ai-ethos-human-factors-engineering--regulatory-safety-by-design)
- **PART II — Clinical Understanding & Bedside Intelligence**
  - [3. Navigating the Unified App Shell & Two-Tier Spatial Continuity](#3-navigating-the-unified-app-shell--two-tier-spatial-continuity)
  - [4. Tier 1 — Panel Command Cockpit (`/dashboard`)](#4-tier-1--panel-command-cockpit-dashboard)
  - [5. Tier 2 — Single-Patient Organ-Synthesis Cockpit (`/patients/:patientId`)](#5-tier-2--single-patient-organ-synthesis-cockpit-patientspatientid)
  - [6. Deterministic Clinical Math, Safety Verification & Clinical Truthfulness (Aetheris Core)](#6-deterministic-clinical-math-safety-verification--clinical-truthfulness-aetheris-core)
  - [7. Abby 2.0 — The Clinician-Only Multimodal Agentic Harness (`G`)](#7-abby-20--the-clinician-only-multimodal-agentic-harness-g)
  - [8. The AI-Augmented EBM SuperNote & Dual-Channel FHIR R4 Write-Back](#8-the-ai-augmented-ebm-supernote--dual-channel-fhir-r4-write-back)
  - [9. Population Health, Value-Based Care & Acute Clinical Operations Suite](#9-population-health-value-based-care--acute-clinical-operations-suite)
- **PART III — Administrative, Governance & Compliance Mastery**
  - [10. Identity, RBAC & Protected Authentication Architecture](#10-identity-rbac--protected-authentication-architecture)
  - [11. The 3-Pillar 15-Page HFE Admin Console (`/admin`)](#11-the-3-pillar-15-page-hfe-admin-console-admin)
  - [12. HIPAA Privacy, Audit Forensics & Clinical Quality Governance](#12-hipaa-privacy-audit-forensics--clinical-quality-governance)
- **PART IV — Technical, Data, Interoperability & SRE Deep Dive**
  - [13. Monorepo Structure & Production Systems Topology](#13-monorepo-structure--production-systems-topology)
  - [14. Hybrid Data Architecture, Search CDC & Migration Discipline](#14-hybrid-data-architecture-search-cdc--migration-discipline)
  - [15. API Surface, 17 BullMQ Workers & Real-Time Streaming](#15-api-surface-17-bullmq-workers--real-time-streaming)
  - [16. Interoperability Engineering — FHIR R4, SMART, Bulk Data, CDS Hooks, DEQM & QRDA](#16-interoperability-engineering--fhir-r4-smart-bulk-data-cds-hooks-deqm--qrda)
  - [17. Engineering Workflow, Auto-Deploy Safety, Testing & Release Gates](#17-engineering-workflow-auto-deploy-safety-testing--release-gates)
- **PART V — Role-Based Step-by-Step HOWTO Playbooks (9-Persona Matrix)**
  - [HOWTO 1 — Primary Care / Outpatient Clinician](#howto-1--primary-care--outpatient-clinician-md--do--np--pa--rbac-provider)
  - [HOWTO 2 — Specialist & Acute / Inpatient Clinician](#howto-2--specialist--acute--inpatient-clinician-rbac-provider)
  - [HOWTO 3 — Care Coordinator / RN Care Manager](#howto-3--care-coordinator--rn-care-manager-rbac-care_coordinator)
  - [HOWTO 4 — Clinical Pharmacist (PharmD)](#howto-4--clinical-pharmacist-pharmd--rbac-provider-or-care_coordinator)
  - [HOWTO 5 — Quality / Population Health Analyst & CDI / HCC Coder](#howto-5--quality--population-health-analyst--cdi--hcc-coder-rbac-analyst)
  - [HOWTO 6 — CMIO / Clinical Informaticist / EMPI & Knowledge Steward](#howto-6--cmio--clinical-informaticist--empi--knowledge-steward-rbac-admin--lens-clinical)
  - [HOWTO 7 — EHR Integration & Interoperability Engineer](#howto-7--ehr-integration--interoperability-engineer-rbac-admin--lens-platform)
  - [HOWTO 8 — Platform / DevOps / SRE Administrator](#howto-8--platform--devops--sre-administrator-rbac-admin--lens-platform)
  - [HOWTO 9 — Security Officer & Super Admin](#howto-9--security-officer--super-admin-rbac-super_admin--lens-security)
- **PART VI — Reference Appendices & Operational Quick-Cards**
  - [Appendix A — Comprehensive Clinical, Interoperability & Regulatory Glossary](#appendix-a--comprehensive-clinical-interoperability--regulatory-glossary)
  - [Appendix B — Master Route, API Endpoint & Keyboard Shortcut Cheat Sheet](#appendix-b--master-route-api-endpoint--keyboard-shortcut-cheat-sheet)
  - [Appendix C — Configuration, Feature Gates & Security Environment Reference](#appendix-c--configuration-feature-gates--security-environment-reference)
  - [Appendix D — Known Limitations, Active Roadmap (Phases D–G) & SuperNote Merge Checklist](#appendix-d--known-limitations-active-roadmap-phases-dg--supernote-merge-checklist)
  - [Appendix E — Companion Documentation & Operational Runbook Directory](#appendix-e--companion-documentation--operational-runbook-directory)

---

# PART I — Executive Vision, Clinical Philosophy & Safety Foundations

## 1. What Is Medgnosis? Platform, Engine & Harness Architecture

### 1.1 The Four Structural Failures in Contemporary Clinical IT

Modern health systems spend billions operating Electronic Health Records (EHRs), registries, and point-of-care alerting suites, yet clinicians still lose over half their cognitive energy hunting across fragmented screens to answer basic bedside questions. Four documented failure modes explain why legacy tools underperform:

1. **Chart Obfuscation & Longitudinal Blindness:** High-velocity multimorbid patients simultaneously span Cardiovascular-Kidney-Metabolic (CKM) syndrome, progressive chronic kidney disease (CKD), hepatic steatosis/fibrosis (MASLD), polypharmacy, and overlapping preventive schedules. Critical signals — an eGFR falling `-4.2 mL/min/yr`, slowly falling hemoglobin and MCV, or an over-the-counter NSAID mentioned only in a free-text note — sit hidden across disconnected tabs and >4,000-character progress notes (>54% copy-forward redundancy).
2. **Interruptive Alert Fatigue:** Across peer-reviewed CPOE studies (van der Sijs et al., *JAMIA* 2006; AHRQ PSNet; Poly et al., *JMIR Med Inform* 2020), clinicians override **49–96%** of interruptive medication alerts (~90% even for high-severity drug-drug interactions), with only **~26%** of overrides judged clinically appropriate. Pop-up modals train clinicians to click past real hazards.
3. **External-Validity Collapse of Black-Box Predictive AI:** External validation of the proprietary Epic Sepsis Model across 38,455 hospitalizations at Michigan Medicine (Wong et al., *JAMA Intern Med* 2021) found real-world AUROC **0.63** vs. vendor-marketed 0.76–0.83, sensitivity **33%**, and positive predictive value **12%** — generating alerts on 18% of all inpatients (~109 alerts per additional true sepsis case). Opaque scores without exposed patient evidence destroy clinical trust.
4. **The Ephemeral CDS & Uncomputable SOAP Divide:** Lawrence Weed's 1968 **SOAP** (*Subjective, Objective, Assessment, Plan*) note buries clinical decisions at the bottom of prose, while first-generation ambient AI scribes accelerate narrative transcription without connecting prose to deterministic clinical mathematics, pharmacologic safety verification, GRADE evidence provenance, or computable FHIR write-back. Even standards-based CDS Hooks cards vanish the moment the chart closes.

### 1.2 Generational Evolution: From Static Rules to Neuro-Symbolic Applied EBM

| Generation | Era & Archetype | Dominant Pattern | Structural Failure Mode |
| :--- | :--- | :--- | :--- |
| **Gen 1 · Static Rules** | 1990s–2000s (Arden Syntax / MLMs) | Institution-locked rule scripts, hard-stop CPOE pop-ups | "Curly-braces" site-binding trap, non-portable logic, zero feedback telemetry |
| **Gen 2 · EHR Workflow** | 2010s (BPAs, Order Sets, Registries) | Retrospective eCQMs, Best Practice Advisories, copy-forward SOAP | 49–96% alert override fatigue, chart obfuscation, vendor lock-in |
| **Gen 3 · Interop & Static AI** | 2020–2025 (CDS Hooks, Locked ML, Ambient Scribes) | Standards cards + opaque ML scores + narrative AI scribes | Ephemeral cards (no LHR record), dataset shift, LLM arithmetic/hallucination risk |
| **Nth-Gen · Medgnosis** | **2026+ (Medgnosis + Aetheris + Abby 2.0)** | **Deterministic Layer 2/4 EBM Engine + Clinician-Only Harness + Dual-Channel FHIR R4 Augmentation** | **Solves opacity, alert fatigue & uncomputable prose via verified neuro-symbolic Applied EBM** |

### 1.3 Canonical Three-Layer Product Architecture (Platform · Engine · Harness)

Understanding Medgnosis begins with one crisp architectural distinction that governs every clinical workflow, administrative policy, and engineering boundary in the codebase:

```mermaid
flowchart TB
    subgraph H["ABBY 2.0 — THE CLINICIAN-ONLY HARNESS"]
        ABBY["Multimodal Agentic & Orchestration Harness (Strictly Back-of-House · Invisible to Patients)<br/>Live RBAC Context Hydration · 5 Allowlisted Tool Families (25 Actions) · 17 Slash Commands<br/>Voice STT/TTS · Vision/PDF · Cloud-AI BAA PHI Gate · Deterministic Fallback · Staging Handoffs"]
    end

    subgraph E["AETHERIS — THE MULTI-TECHNOLOGY EBM ENGINE"]
        L2["Layer 2 Deterministic Core<br/>13 Calculators · 4-Yr Velocity<br/>Silent Drift · Chart De-Obfuscation<br/>5-Domain EBM Synthesis"]
        L3["Layer 3 Grounded AI Tier<br/>Local GPU MedGemma 2 (RTX 3080)<br/>Ollama Zero-Egress · BAA Cloud LLMs"]
        L4["Layer 4 Hard Safety Gate<br/>Allergy · Renal eGFR Cap · K+ · NSAID<br/>Server-Derived HTTP 422 Veto<br/>Prose Contradiction Blocking"]
        HFE["Adaptive HFE Synthesis Surfaces<br/>Two-Tier Cockpit · Evidence Dossier<br/>AI-Augmented EBM SuperNote"]
        L2 --> L3 --> L4 --> HFE
    end

    subgraph P["MEDGNOSIS — THE ENTERPRISE CDS PLATFORM"]
        WH["Hybrid Clinical Warehouse<br/>phm_edw (3NF ~1M pts) · phm_star (399 SQL Measures, 45 Bundles) · phm_rt · public"]
        OPS["Clinical & VBC Ops Suite (12 Workspaces) + 3-Pillar 15-Page HFE Admin Console"]
        INTEROP["Interoperability & Identity Backbone<br/>FHIR R4 (US Core 7.0 / QI-Core 7.0.2) · DEQM 5.0 · SMART 2.2 · Bulk $export<br/>CDS Hooks 2.0.1 · QRDA/QPP · SanteMPI EMPI · Apache Solr CDC · 17 BullMQ Workers"]
        SEC["Protected Auth, RBAC (5 Roles / patients:write), TOTP MFA, OIDC & PHI-Safe HIPAA Audit"]
    end

    ABBY <--> E
    ABBY <--> P
    E <--> P
```

1. **Medgnosis is the CDS Platform:** Medgnosis is the overarching Clinical Decision Support, Population Health Management (PHM), Value-Based Care (VBC), Quality Analytics, Interoperability, Identity, and Governance platform. It owns the ~1.0M-patient hybrid PostgreSQL warehouse (`phm_edw`, `phm_star`, `phm_rt`, `public`), the 399 SQL-authoritative quality measures and 45 disease bundles, the 12 operational workspaces (`Measures`, `Bundles`, `Care Lists`, `Population Finder`, `Close the Loop`, `Anticipatory Care`, `Surveillance`, `Cohorts`, `Data Quality`, `Coding & HCC`, `Alerts`, `Patients`), the 3-Pillar 15-Page HFE Admin Console, the 17 BullMQ workers, Apache Solr search/CDC, SanteMPI EMPI, protected authentication/RBAC/HIPAA audit, and all standards interoperability endpoints (FHIR R4, SMART 2.2, Bulk Data `$export`, CDS Hooks 2.0.1, DEQM 5.0.0, QRDA/QPP).
2. **Aetheris is the Multi-Technology EBM Engine:** Embedded directly inside the Medgnosis CDS Platform, Aetheris is the **Evidence-Based Medicine (EBM) engine** that synthesizes heterogeneous technologies into coherent, verifiable clinical truth at the point of care. Aetheris unifies:
   - *Deterministic clinical mathematics* (13 validated formulas, 4-year organ velocity slopes, Z-ref normalization, silent-drift detection);
   - *Unstructured text span extraction* (surfacing occult OTC nephrotoxins and evidence quotes with verbatim provenance);
   - *Guideline & de-obfuscation logic* (unlisted chronic diagnosis detection, GRADE-cited EBM action synthesis, interactive What-If therapy simulation);
   - *Local GPU neuro-symbolic inference* (Python FastAPI sidecar + RTX 3080 **MedGemma 2** for zero-egress synthesis);
   - *Non-bypassable Layer 4 deterministic verification* (hard drug-safety and narrative-contradiction vetoes); and
   - *Human Factors Engineering (HFE) clinical synthesis surfaces* (Two-Tier Spatial Continuity Cockpit, L→R 3-part Proof Drawer, and the AI-Augmented EBM SuperNote).
3. **Abby (Abby 2.0) is the Clinician-Only Harness:** Abby is the multimodal agentic and orchestration **harness** that binds together Medgnosis platform capabilities and Aetheris EBM intelligence for authenticated clinicians and administrators. Abby handles live RBAC-scoped context hydration (reading active patient cockpit state, panel telemetry, or admin health), model routing behind the Cloud-AI BAA PHI gate, instant deterministic fallback when external models are offline, 5 allowlisted function-calling tool families (25 actions), 17 slash commands, multimodal vision/PDF/voice I/O, non-PHI workflow memory, and staging handoffs into the EHR To-Do Drawer and SuperNote — while enforcing hard safety and authority boundaries.

### 1.4 Clinical & Operational Truthfulness Pledge (Dec 2026 Owner Decisions)

Medgnosis enforces two major 2026-12-20 architectural decisions that distinguish it from marketing-driven health IT:

> [!IMPORTANT]
> **Owner Architectural Decision — SQL Is the Sole Quality-Measure Evaluator (`[LIVE ON MAIN]`, Phase B1 `734840d`):**
> On December 20, 2026, after running a mid-2026 shadow experiment with a CQL sidecar and QDM dimensional bridge, the platform owner formally **retired CQL execution, the QDM bridge, semantic-drift review, and CQL promotion** (rationale: SQL-vs-CQL semantic drift is a regulator concern, not a clinician concern). **SQL (`phm_star.fact_measure_result.source = 'sql_bundle'`) is now the only measure evaluator.** FHIR `MeasureReport` exports (`$evaluate-measure`) and Da Vinci DEQM 5.0.0 `$care-gaps` bundles are constructed directly from SQL results (`summaryMeasureReport.ts`). Retired database tables remain read-only until an explicitly approved drop migration; do not reintroduce a second measure evaluator without owner sign-off.

- **Zero Fabricated Clinical Numbers (Phase A, `6580f99`):** Every Panel Command KPI is computed from real warehouse queries or explicitly badged **`Modeled estimate`** / **`No measure data`**. Missing labs strictly render as **`No result on file`** (`null`), and calculators report **`insufficient data`** (*missing ≠ normal*).
- **Honest Integration & Surveillance Status:** Until live SMART user-context write tokens are bound to an external EHR tenant, local commits honestly display **`Saved to Medgnosis (not sent to EHR)`** (Phase A4). Inpatient Surveillance displays **`SIMULATED DATA`** whenever running on synthetic vital streams rather than a live HL7v2/FHIR feed (Phase A7).
- **Transparent Open Clinical Items:** `calcPreventCvd` is transparently labeled a **`PREVENT-inspired heuristic`** pending open item **A10** (porting published Khan et al. *Circulation* 2024 coefficients with golden vectors), and **A11** tracks clinical sign-off on eGFR authority harmonization when computed CKD-EPI 2021 diverges from lab-reported eGFR by >30%.

---

## 2. Foundational Clinical AI Ethos, Human Factors Engineering & Regulatory Safety-by-Design

### 2.1 Foundational Clinical AI Ethos — Strictly Clinician-Only Abby 2.0

> [!CAUTION]
> **Non-Negotiable Platform Invariant (`fc5f5ae`, `9923093`):**
> **AI augments; it never replaces the human element.** Medicine remains a fundamentally human clinician–patient covenant. **Abby 2.0 is strictly a back-of-house, clinician-only ambient harness:** she must **never** interact with, speak to, message, chat with, or expose UI to patients. Only authenticated clinicians and authorized care-team or operations staff know Abby exists. All bedside dialogue, clinical attestation, and patient handouts (including After-Visit Summaries drafted behind the scenes) flow exclusively through a licensed human clinician.

This ethos simultaneously protects patient trust, eliminates autonomous clinical liability, and structurally satisfies FDA 21st Century Cures Act §3060's requirement that exempt Non-Device CDS be intended exclusively for **Healthcare Professionals (HCPs)**.

### 2.2 The 4-Layer Neuro-Symbolic Safety Contract (Aetheris EBM Engine)

| Layer | Codebase Implementation | Authoritative Responsibility | Hard Safety & Regulatory Invariant |
| :--- | :--- | :--- | :--- |
| **Layer 1 · Data & Verbatim Span Ingest** | `phm_edw`, `edwHydration.ts`, `clinicalCore/extractor.ts`, SanteMPI | Normalizes structured labs, vitals, meds, allergies, encounters across 17 FHIR families and extracts unstructured note mentions (e.g., OTC NSAIDs) with verbatim quote spans | US Core 7.0.0 / QI-Core 7.0.2 conformance; `active_ind` filtering; strict org/PCP RBAC isolation |
| **Layer 2 · Deterministic Clinical Core** | `apps/api/src/services/clinicalCore/` (`calculators.ts`, `patientCockpit.ts`, `panelCommand.ts`), `superNote.ts` | Computes all 13 clinical formulas, 4-year organ velocity slopes, Z-ref normalization, silent-drift detection, unlisted ghost conditions, and 5-domain EBM actions | **LLMs never perform deterministic clinical math.** Missing analytes return `null` (`insufficient data`) — never fabricated normal defaults |
| **Layer 3 · Grounded AI Synthesis** | `aetheris/aegis-clinical-engine/` (`:8010`), local GPU Ollama (`medgemma2`), `abby/gemini.ts` | Generates concise APSO narrative synthesis, cross-organ trade-offs, clinician-reviewed 6th-grade AVS drafts, and multimodal harness reasoning | Receives strictly Layer 2 verified facts; local GPU default (`phiMode: full`, zero cloud egress); cloud models BAA-gated (`phiGate.ts`); tagged HL7 **`AIAST`** only when accepted |
| **Layer 4 · Non-Bypassable Safety Gate** | `clinicalCore/safety.ts`, `interventionTherapies.ts`, `verifyAiSuperNoteSynthesis()` | Enforces hard pharmacologic vetoes (allergies, renal eGFR dosing caps, hyperkalemia K⁺, route-aware NSAID/Triple-Whammy) and blocks AI prose contradicting active safety hazards or claiming autonomous ordering | **Non-bypassable server-side execution (`HTTP 422`).** Client transmits intervention IDs only; server resolves canonical RxNorm ingredients so doses cannot be spoofed. Contradicted AI prose automatically falls back to deterministic output |

### 2.3 Aetheris Human Factors Engineering (HFE) Specification

Designed to ONC SAFER 2025, NISTIR 7804, and IEC 62366-1 medical-device usability discipline:

- **Dual-Mode Adaptive Neomorphism:** **Dark Obsidian** (`#0c1118` canvas / `#121923` raised / `#0a0f16` recessed wells) reduces eye strain in dim reading rooms and call rooms; **Daylight Ceramic Alabaster** (`#e5ebf2` canvas / `#ecf1f7` raised / `#dfe6ef` recessed wells, instant toggle via **`L`**) delivers high-legibility contrast in 1,000-lux exam rooms.
- **Preattentive Chromatic Discipline:** Chromatic saturation is strictly reserved for clinical signal meaning — never decorative UI chrome:
  - `--sig-info` (`#38bdf8` cyan-blue): Informational / live telemetry / clinical navigation focus
  - `--sig-optimal` (`#2ee6a6` emerald): Optimal target / safety-verified / staged action ready
  - `--sig-caution` (`#f5b041` amber): Moderate risk / overdue preventive gap / simulated/modeled notice
  - `--sig-critical` (`#ff5a72` crimson): Critical safety hazard / hard Layer 4 veto / unlisted high-risk pathology
  - `--sig-violet` (`#a78bfa` violet): AI-assisted provenance / grounded MedGemma synthesis indicator
- **Tabular Numerals (`tabular-nums`):** Enforced across all lab grids, velocity slopes, risk percentages, measure denominators, and timestamps so digits align vertically for rapid scanning.
- **Priority-Ordered Left Navigation Rail (`198px` expanded / `56px` collapsed via `[`):** Consistently ordered **Band I Critical Safety Top → Band II De-Obfuscation & Guidelines Mid → Band III Outreach & Background Context Bottom**, with cockpit actions docked cleanly at the rail footer.
- **Zero Interruptive Clinical Modals & Zero Raw FHIR JSON:** Clinicians never battle pop-up alert cascades and never see raw JSON payloads in clinical or admin triage drawers; FHIR R4 runs silently underneath behind semantic manifests and delivery receipts (raw `.json` export is available on demand for engineers/HIM auditors).

### 2.4 Regulatory & Compliance Architecture Matrix

| Regulatory / Standards Pillar | Core Legal or Technical Mandate | Structural Engineering Control in Medgnosis |
| :--- | :--- | :--- |
| **FDA 21st Century Cures Act §3060 Non-Device CDS** *(2022 & Jan 6, 2026 Revised Guidance)* | Exempt from SaMD only if: (1) no raw signal/image acquisition, (2) displays HCP clinical data, (3) recommends options, (4) **Criterion 4:** HCP can independently review the clinical basis; zero autonomous execution | Abby 2.0 is strictly clinician-only; every Cockpit Evidence Dossier & SuperNote card exposes raw longitudinal labs/dates, verbatim note quote spans, deterministic math, and GRADE citations; FHIR resources emit strictly `intent: "proposal"` |
| **ONC / ASTP HTI-1 DSI** *(45 CFR 170.315(b)(11))* | Surface 13 Evidence-Based / 31 Predictive DSI "source attributes" (**FAVES:** Fair, Appropriate, Valid, Effective, Safe) + Intervention Risk Management (IRM) | Admin Pillar I (`AI, DSI & CDS Burden`) and SuperNote Governance Rail expose DSI classification, verification counts, honest heuristic disclosures (A10), and CDS override burden |
| **HL7 AI Transparency on FHIR (STU 1)** `[SUPERNOTE BRANCH]` | Tag AI-asserted clinical artifacts with `meta.security = AIAST` (`v3-ObservationValue`) and record Device/Clinician lineage in `AI-Provenance` | `AIAST` and the AI Device agent are attached **if and only if** Layer 4-verified LLM prose is accepted; purely deterministic notes omit `AIAST` and set `ai_generated: false` |
| **AHIMA Legal Health Record (LHR)** | AI-drafted content is a working draft until reviewed, verified, and legally attested by a licensed clinician | `assertExplicitFinalization()` + Zod `attested: z.literal(true)` make auto-signing impossible; immutable payload persisted in `supernote_fhir_submission`; PHI-safe audit trail logged |
| **HIPAA Security & Privacy / Cloud-AI BAA** | Zero unauthorized PHI egress to cloud AI vendors; PHI-free operational logging; RBAC least privilege | `phiGate.ts` enforces `ANTHROPIC_BAA_SIGNED` / `GEMINI_BAA_SIGNED` / `OPENAI_BAA_SIGNED` (de-identified fallback + HTTP 412 on cloud STT/TTS without BAA); local GPU `medgemma2` default; Pino/Sentry/WebSocket/`audit_log` PHI redaction |
| **Bates' Ten Commandments & GUIDES Governance** | Fit workflow, avoid hard-stop fatigue, monitor impact, capture override rationales, maintain knowledge base | Zero-modal Decision Ledger + CDS Hooks 2.0.1 `/feedback` + SuperNote structured override reasons (`clinical_contraindication`, `patient_declined`, etc.) feeding `/api/v1/cds/burden` |

---

# PART II — Clinical Understanding & Bedside Intelligence

## 3. Navigating the Unified App Shell & Two-Tier Spatial Continuity

### 3.1 Anatomy of the Unified Shell (`AppShell.tsx` & `ClinicalNavRail.tsx`) `[LIVE ON MAIN]`

Every authenticated user enters one unified, high-density workspace shell (`h-screen`, zero wasted chrome) consisting of four coordinated regions:

1. **Persistent Top Two-Tier Command Bar (`44px` height):**
   - **Left:** Medgnosis radial emblem → **Two-Tier Spatial Switcher** (`Panel Command [P]` ↔ `Patient Cockpit [P]`, displaying the active patient's name) → **Workspace Mode Switcher** (`Analytics & Ops` dropdown/nav) → subtle **`Current Cases`** popover (for rapid switching across seeded verification archetypes or active panel cases).
   - **Center/Right:** Live wall-clock pill (`Date · HH:MM:SS`) → **Real-Time WebSocket Beacon** (pulsing emerald dot when live alert stream is connected, amber when reconnecting) → **Theme Toggle (`L`)** (Dark Obsidian ↔ Daylight Ceramic Alabaster) → **Global Search trigger (`Cmd+K` / `/`)** → **Global Alert Bell** (unread count badge opening the non-interruptive `AlertSlideOver`) → single global **`Ask Abby` (`G`)** button → role-gated **`Admin`** link (visible only to `admin` and `super_admin`).
2. **Priority-Ordered Collapsible Left Rail (`198px` / `56px` via `[`):** Dynamically adapts its bands across four shell modes — `panel` (*PANEL PRIORITY*), `patient` (*PATIENT PRIORITY*), `analytics` (*ANALYTICS & OPS*), and `admin` (*ADMIN CONSOLE*). Docked at the bottom of the rail are mode-specific quick controls (`Hover-Agg [A]`, `Compare All`, `To-Do [S]` in Patient mode; `Delegation [S]` in Panel mode) and the user profile/Settings/Sign-Out footer.
3. **Main Clinical Canvas (`#main-content`):** Viewport-fitted, full-height analytical and clinical surfaces wrapped in `ErrorBoundary`, `DataBoundary`, and `QueryError` (ensuring API failures are **never** misread as empty clinical data).
4. **Viewport-Locked Bottom Staging Dock (`58px` clearance in Panel & Patient modes) & Global Slide-Overs:** Hosts the clinician-first **EHR To-Do Drawer (`S`)** / **Panel Delegation Drawer (`S`)**, the **Alert Slide-Over**, the **Global Command Palette (`Cmd+K`)**, and the **Abby 2.0 Harness Panel (`G`, dockable or slide-over)**.

### 3.2 Complete Global Keyboard Ergonomics Reference (`useKeyboardShortcuts.ts`)

| Shortcut | Action | Context Scope |
| :--- | :--- | :--- |
| **`Cmd+K`** / **`Ctrl+K`** | Open Global Command Palette (patient search, navigation, quick actions) | Everywhere (including inside text inputs) |
| **`/`** | Open Global Command Palette | Everywhere outside text inputs |
| **`P`** | **Two-Tier Spatial Switch:** Toggle `Panel Command` ↔ active `Patient Cockpit` (or `/patients` if none selected) | Everywhere outside inputs |
| **`S`** | Toggle bottom **EHR To-Do Drawer** (in Patient Cockpit) or **Care-Team Delegation Drawer** (in Panel Command) | Panel Command & Patient Cockpit |
| **`G`** | Toggle **Abby 2.0** Clinician-Only Harness Panel | Everywhere outside inputs |
| **`L`** | Toggle **Dark Obsidian** ↔ **Daylight Ceramic Alabaster** (1,000-lux exam room mode) | Everywhere outside inputs |
| **`[`** | Collapse / Expand Priority Left Navigation Rail (`198px` ↔ `56px`) | Everywhere outside inputs |
| **`A`** | Toggle Zero-Click **Hover-Agg** (inside Patient Cockpit) · Navigate to **`/alerts`** (elsewhere) | Context-aware |
| **`D`** | Jump directly to **Panel Command** (`/dashboard`) | Everywhere outside inputs |
| **`Alt+1` … `Alt+5`** | Quick-jump: `Alt+1` Panel Command · `Alt+2` Patients · `Alt+3` Measures · `Alt+4` Care Lists · `Alt+5` Alerts | Everywhere outside inputs |
| **`Escape`** | Close all open drawers, slide-overs, and popovers | Everywhere |

### 3.3 Curated Golden Patient Archetypes vs. Production ~1.0M-Patient Panels

To support deterministic verification, training, and clinical demonstrations without fabricating fake telemetry on real patients, Medgnosis seeds **four curated US Core R4 patient archetypes** into `phm_edw` under the dedicated MRN namespace **`SYN-AETH-*`** (`packages/db/src/seed-aetheris-archetypes.ts`):

| Archetype | MRN Namespace | Clinical Archetype Focus |
| :--- | :--- | :--- |
| **Marcus Vance (62M)** | `SYN-AETH-62M-88412` | **CKM Stage 3 · Leverage 89:** Fragmented chart listing only Hypertension (`I10`); occult OTC Ibuprofen Triple-Whammy driving `-4.2 mL/min/yr` eGFR drop (`KDIGO G3aA2`), unlisted CKD 3a (`N18.31`/HCC 329), T2DM (`E11.9`), MASLD (`K76.0`), and falling Hgb/MCV escalating CRC screen to diagnostic colonoscopy |
| **Elena Morales (58F)** | `SYN-AETH-*` | Complex cardiometabolic & preventive screening reconciliation archetype |
| **David Okafor (71M)** | `SYN-AETH-*` | High-risk multimorbid senior with polypharmacy, anticoagulation/renal safety constraints, and HCC V28 capture gaps |
| **Priya Nair (51F)** | `SYN-AETH-*` | Early metabolic/hepatic silent-drift (FIB-4/MASLD) and preventive care-pillar optimization archetype |

> [!IMPORTANT]
> **Production Posture (`AETHERIS_DEMO_ARCHETYPES`):** Every Patient Cockpit view works live for **all ~1,005,791 real patients** in `phm_edw` (verified on production patient `5001` in `597 ms`). Archetype injection into Panel Command is gated by `AETHERIS_DEMO_ARCHETYPES` (defaults `true` for staging/demo continuity; **set `AETHERIS_DEMO_ARCHETYPES=false` in any live clinical deployment**).

---

## 4. Tier 1 — Panel Command Cockpit (`/dashboard`)

> **Status:** `[LIVE ON MAIN]`

Panel Command replaces traditional static executive dashboards with an **actionable clinical triage surface** organized into three urgency bands on the left rail (`PanelCommandPage.tsx` & `PanelSections.tsx`):

### 4.1 Band I · Immediate Action
- **`Command` (`pop-command`):** Displays real provider-panel KPIs (panel size, scheduled encounters, open loops, AMP/MTM/alert counts filtered by provider — with any modeled values transparently badged `Modeled estimate`), **Active Harm Clusters**, the interactive **`LeverageMatrixSVG`** (plotting patient clinical risk vs. modifiable intervention leverage), and the **Ranked Actionable Queue** ordered deterministically via SQL `ORDER BY` on risk and care-gap burden. Clicking any node or row transitions straight into Tier 2 (`Patient Cockpit`).
- **`Safety Hazards` (`pop-safety`):** Consolidates cross-panel active iatrogenic drug-organ risks (Triple-Whammy NSAIDs, renal dosing violations, hyperkalemia), open abnormal diagnostic loops (`Close-the-Loop`), and critical real-time alerts into a single priority queue.
- **`Today's Huddle` (`pop-huddle`):** Combines the morning clinical briefing (`useMorningBriefing`), today's scheduled encounters ranked by clinical leverage, and AMP T-14 pre-visit preparation status so primary care teams can run a focused 2-minute morning huddle.

### 4.2 Band II · De-Obfuscation
- **`Chart Truth` (`pop-deob`):** Renders **`ChartTruthGhostBars`** contrasting documented EHR problem-list prevalence against Aetheris-detected objective clinical reality (unlisted CKD, under-staged CKD, unlisted T2DM, MASLD, obesity), linked directly to `Population Finder` bulk review and individual patient proof drawers.
- **`Care Pillars` (`pop-prevention`):** Renders the **`PanelCoverageRadarSVG`** Dual-Ring coverage radar separating **General Preventive Screening** (USPSTF/ACIP) from **Chronic Disease-Modifying Pillars** (GDMT, glycemic/BP/lipid control). Sectors without an underlying computed measure explicitly display **`No measure data`** (Phase A5 truthfulness).

### 4.3 Band III · Outreach & Context
- **`Team Delegation` (`pop-outreach`):** Surfaces async physiological deteriorators (patients worsening between visits), the interactive **AMP Capture-Rate ROI Slider**, the **Auto-Orders Co-Sign Queue**, and the **MTM PharmD Auto-Referral Roster** for structured delegation to RNs, MAs, and clinical pharmacists.
- **`Stars & RAF` (`pop-vbc`):** Summarizes projected CMS Medicare Advantage Star Ratings, CMS-HCC V28 capture gaps, and E&M coding distribution, with direct drill-down to `/coding` and `/measures`.

### 4.4 Care-Team Delegation Staging Drawer (`S`)
Pressing **`S`** (or clicking **`Delegation (N)`** at the bottom of the left rail) opens the 3-column Care-Team Delegation Drawer (`PanelDelegationDrawer.tsx`). Clinicians and care coordinators can batch-simulate outreach impact (`POST /api/v1/cockpit/panel/simulate-batch`) and stage team delegations (`POST /api/v1/cockpit/panel/delegate`, gated by `patients:write`), receiving honest **`Saved to Medgnosis (not sent to EHR)`** confirmation.

---

## 5. Tier 2 — Single-Patient Organ-Synthesis Cockpit (`/patients/:patientId`)

> **Status:** `[LIVE ON MAIN]`

Pressing **`P`** from Panel Command (or clicking any patient across the platform) opens Aetheris's **Patient Organ-Synthesis Cockpit** (`PatientCockpitPage.tsx` & `PatientSections.tsx`), backed by `GET /api/v1/cockpit/patients/:id`.

### 5.1 Persistent Patient Telemetry Strip
Pinned above all seven sub-views, the ultra-slim 44px telemetry strip displays patient identity, MRN, CKM stage, Leverage score, real-time **Medication Toxicity Badges** (e.g., nephrotoxin warning), and **Always-On Hover Longitudinal Vitals** (`LongitudinalVitalsChartSVG` showing multi-year BP, HR, BMI, and SpO₂ with full 4-digit years).

### 5.2 Band I · Immediate Risks
1. **`Synthesis` (`pt-overview` · `360°`):** Delivers an integrated cross-organ executive summary, the **Transparent Evidence Dossier**, key risk/staging indicators, and an on-demand **`MedGemma Synth`** trigger (`POST /api/v1/cockpit/patients/:id/synthesis` / SSE stream) that invokes the local GPU Aetheris Python sidecar (`:8010`) with Layer 4 verification and an explicit AI-output disclaimer.
2. **`Unlisted & Safety` (`pt-deob` · Unified Decision Ledger):** Replaces scattered alerts with a calm, non-interruptive **Unified Decision Ledger** separating active safety hazards from unlisted/under-staged chronic conditions. Selecting any item opens the **L→R 3-Part Proof Drawer** (Part 1: *Claim & Severity* → Part 2: *Raw Objective Lab/Vital Values & Verbatim Note Spans* → Part 3: *Guideline Authority & Action*). Inline chips allow `Stage to Problem List`, `Snooze 90d`, `Does Not Have`, or structured CDS override capture *(note: full DB persistence for Snooze/Dismiss dispositions is tracked under Phase D1)*.
3. **`Organ Labs` (`pt-labs` · `2×2`):** Aetheris's flagship **Zero-Click Hover-Morphing 2×2 Organ Lab Workbench** covering Renal/Electrolytes, Hepatic/GI, Cardiometabolic/Lipids, and Hematologic/Endocrine clusters:
   - Hovering over any organ panel with **`Hover-Agg: ON [A]`** morphs the cluster into an **`AggregatedOrganChartSVG`** plotting multiple analytes on a unified **Z-ref (`computeZRef`)** normalized scale alongside 4-year annual velocity slopes, silent-drift banners, and auto-generated differential diagnoses.
   - Clicking **`Compare All`** locks all four organ clusters simultaneously to reveal cross-organ physiological coupling (e.g., NSAID-driven rising creatinine alongside falling hemoglobin/MCV).
   - Clicking **`Flowsheet Table View`** toggles seamlessly into the dense **Epic/Cerner-style Nursing Flowsheet Matrix** (`All / Vitals / BMP / CBC / Lipids`) paired with `ObservationTrendChart`.

### 5.3 Band II · Prognosis & Care
4. **`What-If Sim` (`pt-simulator`):** Lets clinicians toggle evidence-based interventions (e.g., *Discontinue OTC Ibuprofen*, *Initiate SGLT2i*, *Optimize Statin*, *Intensify BP Control*) or click **`Apply Optimal Bundle`**. Every toggle calls `POST /api/v1/cockpit/patients/:id/simulate`, deterministically recalculating **`KdigoMatrixSVG`** risk transitions, **`PreventGaugeSVG`** (honestly badged as a *PREVENT-inspired heuristic* pending A10), and **FIB-4** trajectories — while immediately flagging any Layer 4 pharmacologic contraindications.
5. **`Prevention` (`pt-prevention`):** Displays the dual-ring **`PreventionRadarSVG`** (outer ring: USPSTF/ACIP general preventive screenings; inner ring: chronic disease-modifying pillars) integrated with Medgnosis's 45-bundle care-gap list. Items lacking historical procedure/immunization lookup indexes transparently report **`needs_history`** (Phase A6) rather than assuming overdue or normal.

### 5.4 Band III · Background Record
6. **`Meds & Safety` (`pt-meds`):** Lists active structured prescriptions, PBM dispenses, unstructured OTC note extractions (with source note snippets), severity-bordered allergies (`AllergyIntolerance`), and drug-organ toxicity markers.
7. **`Context & Notes` (`pt-context`):** Surfaces the full longitudinal vitals trend, **Progress Notes Summary**, external EHR **`DiagnosticReport` & `DocumentReference`** viewers (`DocumentsReportsTab`), and encounter history (`EncountersTab`), providing jump targets for Layer 1B verbatim note spans.

### 5.5 Clinician-First EHR To-Do & Staging Drawer (`S`)
Locked cleanly to the bottom of the viewport across every Tier 2 sub-view (`PatientTodoDrawer.tsx`), the 3-column drawer keeps clinical staging non-interruptive and **100% free of raw FHIR JSON**:
- **Column 1 — Grouped To-Do Checklist:** Staged interventions, unlisted diagnoses, and preventive actions queued from What-If Sim, Unlisted & Safety, or Abby 2.0.
- **Column 2 — Clinical A&P Synthesis & Documentation Handoff:** Structured A&P summary with direct launch into **SuperNote** (`/patients/:patientId/supernote`).
- **Column 3 — Pre-Commit Layer 4 Safety Guardrails & Commit Action:** Clicking **Commit** sends `POST /api/v1/cockpit/patients/:id/commit-todo` (requiring `patients:write`). The server maps staged intervention IDs to canonical RxNorm ingredients (`interventionTherapies.ts`), enforces the **Layer 4 Hard Drug-Safety Veto (`HTTP 422` if violated)**, derives problem-list writes strictly from server-verified `unlistedConditions` with provenance (`source = 'aetheris_cockpit'`, migration `095`), writes a PHI-safe audit row, and returns an honest **`Saved to Medgnosis (not sent to EHR)`** receipt.

---

## 6. Deterministic Clinical Math, Safety Verification & Clinical Truthfulness (Aetheris Core)

### 6.1 Complete Catalog of Deterministic Calculators & Detectors (`apps/api/src/services/clinicalCore/calculators.ts`)

LLMs are **strictly forbidden** from performing clinical arithmetic inside Medgnosis. All physiological calculations execute deterministically in TypeScript (`apps/api/src/services/clinicalCore/`) with full parity in the Aetheris Python engine (`aetheris/aegis-clinical-engine/`):

| Function | Clinical Standard / Purpose | Key Inputs | Clinical Output & Truthfulness Posture |
| :--- | :--- | :--- | :--- |
| **`calcCkdEpi2021`** | Race-free CKD-EPI 2021 eGFR equation | Serum creatinine (mg/dL), age, sex | `mL/min/1.73m²` *(see A11 below for discordance tracking vs. lab-reported eGFR)* |
| **`calcCockcroftGault`** | Estimated creatinine clearance for renal drug dosing | Age, weight (kg), SCr, sex | `mL/min` CrCl used by Layer 4 renal dosing ceilings |
| **`calcKdigoStage`** | KDIGO 2024 CKD Heat-Map Staging | eGFR + UACR (mg/g) | Stage (`G1`–`G5`, `A1`–`A3`), risk tier (`low` / `moderate` / `high` / `very_high`) |
| **`calcFib4`** | Non-invasive hepatic fibrosis index (MASLD/NAFLD) | Age, AST, ALT, platelets | Numeric score (`<1.30` low, `1.30–2.67` indeterminate, `>2.67` high risk) |
| **`calcDeRitis`** | AST/ALT ratio | AST, ALT | Hepatocellular vs. alcoholic/cirrhotic pattern indicator |
| **`calcPreventCvd`** | 10-year CVD / ASCVD / HF risk estimate | Age, sex, SBP, BMI, TC, HDL, eGFR, diabetes, smoking, meds | **Honestly badged `"PREVENT-inspired heuristic"`** until open item **A10** ports published Khan et al. (*Circulation* 2024) coefficients with golden-vector tests |
| **`calcCha2ds2Vasc`** | Stroke risk in non-valvular atrial fibrillation | CHF, HTN, Age ≥75/65, DM, Stroke/TIA, Vascular disease, Sex | Integer score `0–9` driving anticoagulation gap detection in `Close-the-Loop` |
| **`calcAnionGap`** | Metabolic acid-base screen | Na⁺, Cl⁻, HCO₃⁻ (CO₂) | `mEq/L` |
| **`calcBunCrRatio`** | Prerenal vs. intrinsic renal azotemia screen | BUN, SCr | Ratio (`>20:1` prerenal / dehydration / GI bleed signal) |
| **`calcTgHdlRatio`** | Atherogenic dyslipidemia / insulin resistance marker | Triglycerides, HDL-C | Ratio (`>3.5` cardiometabolic insulin-resistance flag) |
| **`computeAnnualSlope`** | Longitudinal organ trajectory velocity | Timestamped analyte series | Linear regression slope per year (e.g., eGFR `-4.2 mL/min/yr` rapid progression) |
| **`computeZRef`** | Cross-analyte reference-band normalization | Value, reference low/high | Dimensionless `Z-ref` score enabling multi-lab overlay in `Organ Labs 2×2` |
| **`detectSilentDrifts`** | Sub-threshold progressive deterioration detection | Multi-analyte historical series | Flags dangerous directional trends (e.g., falling Hgb + MCV or declining eGFR) **before** single-point lab alerts turn red |

### 6.2 Missing Data Semantics (*Missing ≠ Normal*) & eGFR Discordance (A11)

- **No Synthetic Normal Defaults (Phase A6, `6580f99`):** Prior to Phase A, missing analytes defaulted to benign placeholders (e.g., SBP 128, eGFR 80, HbA1c 5.5). Today, any missing lab or vital returns **`null`** and renders **`No result on file`**; any calculator requiring a missing input explicitly reports **`insufficient data`**, and optional CKM inputs are surfaced transparently (`assumed_optional`).
- **eGFR Source Discordance Transparency (`[ROADMAP / OPEN]` Item A11):** In real and Synthea datasets, a lab-reported eGFR can diverge significantly from a CKD-EPI 2021 eGFR recomputed from serum creatinine (e.g., production patient `5001`: computed `16.9` vs. lab-reported G2). Open item **A11** tracks formal clinical governance sign-off on a single authoritative eGFR selection rule plus an explicit discordance flag whenever computed and reported values differ by >30%, ensuring staging and display always use the exact same source.

### 6.3 The Layer 4 Hard Drug-Safety Gate (`safety.ts` & `interventionTherapies.ts`)

Every proposed clinical commit (`POST /api/v1/cockpit/patients/:id/commit-todo`) passes through four server-side safety invariants:

1. **Zero Client Dose Spoofing:** The browser submits only intervention IDs. The server maps each ID to canonical RxNorm ingredients and daily doses via `therapiesForInterventions()`, rejecting (`HTTP 422`) any therapy intervention lacking a resolvable ingredient.
2. **Allergy Cross-Reactivity Veto:** Blocks any proposed therapy matching a documented active patient allergy (`AllergyIntolerance`).
3. **Renal eGFR / CrCl Ceiling Veto:** Blocks therapies contraindicated below patient renal thresholds (e.g., metformin below eGFR 30, unsafe full-dose renally cleared agents).
4. **Hyperkalemia (K⁺) & Route-Aware NSAID / Triple-Whammy Veto:** Blocks RAAS/MRA/potassium-sparing escalation during elevated serum potassium and enforces a route-aware systemic NSAID veto in patients with CKD or concurrent RAAS + diuretic therapy (*Triple Whammy*). Every block returns **`HTTP 422`** with explicit clinical rationale and logs a PHI-safe **`cockpit_gate_veto`** audit entry.

---

## 7. Abby 2.0 — The Clinician-Only Multimodal Agentic Harness (`G`)

> **Status:** `[LIVE ON MAIN]`

**Abby 2.0** (`apps/api/src/services/abby/` & `apps/web/src/components/abby/AbbyPanel.tsx`) is Medgnosis's **multimodal agentic harness** — connecting the clinician or administrator to live Medgnosis platform telemetry and Aetheris EBM intelligence via streaming chat, voice, vision/PDF analysis, and allowlisted UI/staging actions.

### 7.1 Authority Boundary & Strictly Clinician-Only Invariant

- **Invisible to Patients:** Abby is exclusively a back-of-house clinician and operations harness. She never interacts with patients, never sends patient portal messages, and never exposes UI inside any patient-facing flow.
- **Read + Stage Only (Zero Autonomous EHR Mutation):** Abby can navigate views, run Layer 2 What-If simulations, stage clinical bundles into the To-Do Drawer, open Admin tabs (for authorized admins), create follow-up tasks, and generate draft text cards (A&P, clinician-delivered AVS drafts, referrals, admin reports) — **she can never sign orders, commit problem-list writes, or bypass Layer 4 safety gates and clinician legal attestation**.

### 7.2 Live RBAC-Scoped Context Hydration & Zero-Downtime Fallback

On every conversational turn (`POST /api/v1/abby/chat` or `POST /api/v1/abby/chat/stream`), `contextBuilder.ts` automatically hydrates live, RBAC-scoped truth matching the user's current route and role:
- **In Patient Cockpit:** Hydrates active Layer 2/4 clinical state (CKM stage, leverage score, calculators, active safety hazards, unlisted ghost conditions, abnormal labs, extracted OTC note spans, open prevention gaps) — strictly enforcing `requirePatientAccess()`.
- **In Panel Command:** Hydrates provider-panel leverage queue, safety clusters, huddle readiness, and care pillars.
- **In Admin Console (`admin` / `super_admin` only):** Hydrates live `getSystemHealth()`, 17 BullMQ worker queue states, EHR tenant readiness, active/pending invites, and 24-hour PHI-safe audit volume. Non-admin sessions have all admin tool declarations stripped at the schema level.
- **Deterministic Fallback (`runDeterministicAbbyFallback`):** Even if local Ollama and all cloud LLM providers are offline or disabled, Abby responds instantaneously from live deterministic Aetheris Layer 2/4 and Medgnosis platform state — the harness never fails closed into a blank screen.

### 7.3 Cloud-AI BAA PHI Gate (`phiGate.ts`) & Model Routing

Medgnosis enforces strict HIPAA data-egress governance across every Abby turn (both streaming and non-streaming routes share `executeAbbyTurn`):

| Configured Provider | BAA Flag Required | Effective `phiMode` | Egress & Multimodal Policy |
| :--- | :--- | :--- | :--- |
| **`ollama` (`medgemma2` default)** | None (on-host RTX 3080) | **`full`** | Zero off-host PHI egress (production default) |
| **`offline` (deterministic fallback)** | None (in-process) | **`full`** | Zero network egress |
| **`gemini` / `openai` / `anthropic`** *(with `*_BAA_SIGNED=true`)* | `GEMINI_BAA_SIGNED`, `OPENAI_BAA_SIGNED`, or `ANTHROPIC_BAA_SIGNED` | **`full`** | BAA-covered cloud inference; Google Search grounding defaults **OFF** (`ABBY_GEMINI_SEARCH_GROUNDING=false`) |
| **`gemini` / `openai` / `anthropic`** *(without signed BAA)* | Flag `false` (default) | **`deidentified`** | Identifiers stripped from context; UI warns clinician not to type identifiers; **Cloud STT & TTS return `HTTP 412`** |

Runtime provider overrides are managed by `super_admin` via `ai_provider_settings` (migration `094`) and read live by Abby on every request.

### 7.4 Tool Families, 17 Slash Commands & Multimodal Features

- **5 Allowlisted Function-Calling Tool Families (25 Sub-Actions):** `control_medgnosis` (route navigation, cockpit section switching, panel filters, theme toggle, admin-only `open_admin_tab` across all 15 canonical admin pages), `stage_clinical_action` (toggle What-If interventions, stage optimal bundle, reconcile unlisted conditions, hand off to SuperNote), `manage_task` (add/complete/delete follow-up tasks), `manage_memory_fact` (save/forget strictly **non-PHI** workflow preferences), and `create_draft` (`ap_note`, `patient_avs`, `referral`, `outreach_message`, `admin_report`, `email`, `note`).
- **Four Abby Panel Views:** `Chat` (SSE token streaming + XSS-safe `AbbyMarkdown` tables/code + `<followups>` chips), `Threads` (searchable multi-thread history), `Tools` (Tasks + non-PHI Preferences), and `Setup` (local Ollama / provider status).
- **Multimodal I/O:** Attach images, PDFs, CSVs, or text files up to **6.5 MB** for vision/document analysis; optional HD Text-to-Speech (8 voices: Kore, Charon, Aoede, Orus, etc.) and Speech-to-Text audio transcription (subject to the BAA PHI gate).
- **All 17 Built-In Slash Commands (`AbbyPanel.tsx`):**

| Command | Purpose | Scope |
| :--- | :--- | :--- |
| **`/brief`** | Executive patient or panel clinical briefing | All authenticated users |
| **`/deep <prompt>`** | Deep clinical or operational reasoning mode | All authenticated users |
| **`/search <query>`** | Explicit per-turn live clinical literature search grounding | All authenticated users |
| **`/hazards`** | Inspect active safety hazards & unlisted chronic conditions | Clinical workspaces |
| **`/stage`** | Stage optimal clinical bundle into the EHR To-Do Drawer | Patient Cockpit |
| **`/draft <type>`** | Draft A&P note, clinician-delivered AVS, referral, or report | All authenticated users |
| **`/health` · `/users` · `/ehr` · `/etl` · `/audit`** | Live admin telemetry check or jump to corresponding Admin Console page | **`admin` / `super_admin` only** |
| **`/task <title>`** · **`/remember <pref>`** | Add follow-up task or save non-PHI workflow preference | All authenticated users |
| **`/dark` · `/light` · `/new` · `/export`** | Switch Obsidian/Ceramic theme, start new thread, or export chat as Markdown | All authenticated users |

---

## 8. The AI-Augmented EBM SuperNote & Dual-Channel FHIR R4 Write-Back

> **Branch Status Callout:** On deployed **`main` (`f1bf10e`)**, both `/patients/:id/supernote` (deterministic SuperNote v1) and `/patients/:id/encounter-note` (legacy TipTap SOAP editor) remain routed. On verified feature branch **`feat/ai-augmented-supernote` (`fc5f5ae`, `[SUPERNOTE BRANCH · PENDING MERGE]`)**, legacy SOAP documentation (`EncounterNotePage.tsx`, `SOAPSectionEditor.tsx`, and all `"New Note"` buttons) is **retired and deleted**, establishing the **AI-Augmented EBM SuperNote** as the singular clinical documentation and FHIR R4 EHR augmentation surface.

### 8.1 Moving Beyond Weed's 1968 SOAP Note & 1st-Gen Ambient Scribes

| Dimension | Legacy SOAP Note (1968) | 1st-Gen Ambient AI Scribe | Medgnosis AI-Augmented EBM SuperNote |
| :--- | :--- | :--- | :--- |
| **Reading Hierarchy** | Subjective → Objective → Assessment → Plan | Transcribed S→O→A→P prose | **APSO+EBM First:** Organ Risk & Safety → Reconciled Dx → Curated EBM Actions → Objective Proof → Patient AVS |
| **Clinical Math** | Manual mental math | Probabilistic LLM prose | **Aetheris Layer 2 Deterministic Core** (zero LLM arithmetic) |
| **Drug-Organ Safety** | Separate CPOE pop-ups (49–96% override) | Detached from longitudinal labs/OTC notes | **Aetheris Layer 4 Hard Safety Gate** inline (`allergy`, `eGFR`, `K+`, `NSAID`) |
| **Evidence Traceability** | Implicit / uncited | Absent or post-hoc text | Explicit **Guideline Authority + GRADE/Class-LOE + Year + Raw Patient Basis** (FDA §3060 Criterion 4) |
| **Clinician Disposition** | Free-text edits only | Edit narrative & copy-paste | Per-action **`Accept` / `Defer` / `Decline`** + structured Bates override reasons |
| **Coding & EHR Write-Back** | Post-visit coding queries / plain RTF | Plain-text `DocumentReference` | **Write-Once-Code-Everywhere** + **Dual-Channel FHIR R4** (US Core 7.0.0 `DocumentReference` + 8-Resource CPG Bundle + HL7 `AIAST`) |

### 8.2 Five-Domain Deterministic EBM Action Synthesis (`assembleSuperNote()`)

Opening `/patients/:patientId/supernote` (`GET /api/v1/supernote/:patientId`) assembles a **strictly unsigned, purely deterministic** (`deterministic: true`, `ai_generated: false`) synthesis prioritized across five clinical domains (`SuperNoteEbmDomain`):

1. **Medication & Organ Safety Reconciliation (`safety_reconciliation` → FHIR `DetectedIssue`):** Active iatrogenic drug-organ hazards (Triple-Whammy NSAID nephrotoxicity, renal dosing violations, hyperkalemia) linked to structured meds and verbatim note spans.
2. **Diagnosis De-Obfuscation & HCC Reconciliation (`diagnosis_deobfuscation` → FHIR `Condition`):** Lab/vital-proven unlisted chronic diagnoses (`N18.31` CKD 3a / HCC 329, `E11.9` T2DM, `K76.0` MASLD) mapped to ICD-10-CM and SNOMED CT.
3. **Guideline-Directed Medical Therapy (`gdmt_therapy` → FHIR `MedicationRequest` / `CarePlan` proposal):** SGLT2i, GLP-1 RA, RAAS, and statin optimization linked to KDIGO and cardiometabolic risk deltas.
4. **Preventive & Quality Care Gaps (`preventive_care_gap` → FHIR `ServiceRequest` proposal):** Deduplicated USPSTF, ADA, and CMS/HEDIS care gaps — automatically escalating routine screenings when longitudinal drift dictates (e.g., overdue CRC FIT upgraded to **Diagnostic Colonoscopy** when falling Hgb/MCV signals occult GI blood loss).
5. **Chronic Condition Surveillance (`chronic_management` → FHIR `CarePlan`):** Guarantees every patient across the ~1M-patient warehouse receives a problem-oriented EBM baseline even without acute hazards.

### 8.3 Three-Tier Grounded AI Cascade & Layer 4 Narrative Veto

Clicking **`Augment with AI`** (`POST /api/v1/supernote/:patientId/augment`) executes a resilient 3-tier cascade:
1. **Tier 1 — Aetheris Python Sidecar (`:8010`):** Local MedGemma 2 + independent Python Layer 4 Gate.
2. **Tier 2 — Local GPU Ollama (`medgemma2:latest`, 7.5B Q4_K_M, 131K ctx):** Calls native `/api/chat` with `think: false` and `format: "json"`, delivering zero-PHI-egress grounded executive narrative, clinical trade-offs, and 6th-grade patient AVS drafts in **2.57–7.7 seconds**.
3. **Tier 3 — Deterministic Core Safe Fallback:** Seamless clinical continuity if GPU inference is offline.

Every generated response passes **`verifyAiSuperNoteSynthesis()` (Layer 4)**: any LLM prose contradicting an active hard drug-safety veto or asserting autonomous order execution is automatically vetoed and replaced by deterministic output.

### 8.4 Human-in-the-Loop Curation, Explicit Attestation & Dual-Channel FHIR R4 Output

```mermaid
flowchart LR
    L2["Aetheris Layer 2<br/>5-Domain Deterministic EBM"] --> L3["Optional Layer 3 AI<br/>MedGemma 2 Cascade"]
    L3 --> L4["Layer 4 Safety Gate<br/>Drug & Prose Veto"]
    L4 --> UI["SuperNote Workbench<br/>Accept / Defer / Decline<br/>+ Bates Override Reason<br/>+ Explicit Attestation"]
    UI --> CH1["Channel 1: Universal EHR Write<br/>US Core 7.0.0 DocumentReference<br/>LOINC 51847-2 · Epic text/plain<br/>Oracle docStatus=final"]
    UI --> CH2["Channel 2: Computable Bundle<br/>8-Resource FHIR R4 Transaction Bundle<br/>Composition · GuidanceResponse · RequestGroup<br/>CarePlan · Condition · DetectedIssue · Provenance"]
    UI --> LHR["Immutable Medgnosis LHR<br/>supernote_fhir_submission<br/>+ PHI-Safe audit_log"]
```

- **Curated Dispositions & Override Telemetry:** Clinicians mark each action `Accept`, `Defer`, or `Decline`. Declining or deferring captures a structured Bates override reason (`clinical_contraindication`, `patient_declined`, `addressed_externally`, `inaccurate_chart_data`, `benefit_outweighs_risk`, `deferred_next_visit`).
- **Write-Once-Code-Everywhere:** Accepted items simultaneously persist ICD-10 diagnoses (`note_coded_diagnosis`), update problem lists (`condition_diagnosis`), close gaps, and build the FHIR `CarePlan`.
- **Mandatory Legal Attestation & Conditional `AIAST`:** Submission (`POST /api/v1/supernote/:patientId/submit-fhir`) structurally requires `attested: z.literal(true)` and zero unmitigated Layer 4 vetoes. Accepted AI-augmented prose attaches HL7 AI Transparency **`meta.security = AIAST`** (`v3-ObservationValue`) and a 3-agent `Provenance` (*Deterministic Core `assembler`*, *AI Model `author`*, *Licensed Clinician `verifier`*); deterministic-only notes omit `AIAST`.
- **Zero Raw FHIR JSON in Clinical UI:** Clinicians view a crisp **Semantic FHIR Augmentation Manifest** and **Delivery Receipt** (resource counts, LOINC `51847-2` / `11506-3` / `11488-4` / `18776-5`, vendor policy pill, delivery status `submitted_live` vs. `staged_local_fhir`), with an explicit **`Export FHIR (.json)`** button for engineers and HIM auditors.

### 8.5 End-to-End Clinical Case Walkthrough — *Marcus Vance (62M, CKM Stage 3, LEV 89)*

1. **Fragmented EHR Baseline:** Active problem list contains only Essential Hypertension (`I10`); Losartan 50 mg + HCTZ 25 mg are structured; OTC Ibuprofen 400 mg TID is buried in an old free-text note; eGFR dropped `68 → 64 → 60 → 54 mL/min` (`-4.2/yr`), UACR is `112 mg/g` (`KDIGO G3aA2`), and Hgb/MCV are quietly falling alongside an overdue CRC screen.
2. **Aetheris De-Obfuscation & 5-Domain Assembly:** Surfaces Leverage `89/100`, CKM Stage 3, 2 critical safety hazards (Triple-Whammy NSAID nephrotoxicity; occult GI blood loss upgrading CRC FIT → Diagnostic Colonoscopy), 3 unlisted chronic diagnoses (`N18.31`/HCC 329, `E11.9`, `K76.0`), and 16 prioritized EBM actions across 4 domains.
3. **Live Local GPU MedGemma 2 & Layer 4 Proof:** `augmentSuperNoteWithAi(1005799)` completed in `7.7s` on RTX 3080 (`verified_llm`, `8/8` Layer 4 checks passed, `HL7 AIAST` tagged), producing grounded narrative, explicit Ibuprofen+Losartan nephrotoxicity and lipid trade-offs, and a 6th-grade clinician-delivered Patient AVS draft.
4. **Clinician Attestation & FHIR Receipt:** Clinician reviews FDA §3060 proof spans, accepts NSAID cessation + SGLT2i + diagnostic colonoscopy + HCC 329 reconciliation, attests, and commits the 8-resource FHIR R4 Transaction Bundle (`0 errors, 0 warnings` on HL7 Validator `v6.9.10`).

---

## 9. Population Health, Value-Based Care & Acute Clinical Operations Suite

> **Status:** `[LIVE ON MAIN]`

Harmonized in Aetheris tokens (`SuitePageHeader`, Phansalkar CDS tables, dark/light neomorphic depth), Medgnosis preserves all 12 power-user operational workspaces accessible from the **`Analytics & Ops`** mode of the Left Navigation Rail:

| Workspace & Route | Primary Clinical / Operational Capability |
| :--- | :--- |
| **Quality Measures (`/measures`)** | 399 SQL-authoritative measures (`dim_measure`), numerator/denominator/exclusion counts, Wilson 95% CIs, strata, and measure burden drill-down |
| **Disease Bundles (`/bundles`)** | 45 evidence-based disease care-gap bundles with risk distribution and 30 cross-bundle deduplication rules |
| **Care Lists (`/care-lists`)** | Bundle-grouped care-gap worklists with **`BatchOrderModal`** for CDS Hooks FHIR batch order staging |
| **Population Finder (`/population-finder`)** | Lab/vital-evident unlabeled or under-staged chronic conditions (`ckd_restage`, `ckd_unlabeled`, `obesity_unlabeled`) with audited bulk accept, `"Does not have"`, and `"Snooze"` dispositions |
| **Close the Loop (`/close-the-loop`)** | Open abnormal-result worklist, denominator census, **CHA₂DS₂-VASc anticoagulation gap panel**, windowed pagination, and audited closure dispositions |
| **Anticipatory Care (`/anticipatory`)** | **AMP T-14** pre-visit outreach worklist, interactive **Capture-Rate ROI Slider**, **Auto-Orders Co-Sign Queue**, and **MTM PharmD Auto-Referral Roster** |
| **Acute Surveillance (`/surveillance`)** | Inpatient **MEWS & NEWS2** unit census with bedside drill-down plus pharmacy-led **Glucometrics** (hypo/hyperglycemia tracking). Displays prominent **`SIMULATED DATA`** banner whenever running on simulated vitals (simulator tick restricted to admin + non-prod `SURVEILLANCE_ALLOW_SIMULATOR_TICK`, refused with `HTTP 409` on live HL7/FHIR feeds) |
| **Cohort Manager (`/cohorts`)** | 25 longitudinal clinical cohorts plus **Specialist-to-PCP closed-loop messaging** requiring explicit disposition closure |
| **Data Quality (`/data-quality`)** | **"The Five Tests, Per Feed"** operational board and **"Rogues' Gallery"** anomaly triage |
| **Coding & HCC (`/coding`)** | **CMS-HCC V28** scenario modeling, provider HCC capture percentage, missed-opportunity recognition gaps, and **E&M visit-level shift** analytics |
| **Alerts (`/alerts`)** | Real-time WebSocket clinical alert feed with severity filtering, acknowledgement (`POST /alerts/:id/acknowledge`), and auto-resolved audit trail |
| **Patient Directory (`/patients`)** | Sub-second Apache Solr-backed search across all ~1,005,791 active patients with risk, measure, and cohort filters |

---

# PART III — Administrative, Governance & Compliance Mastery

## 10. Identity, RBAC & Protected Authentication Architecture

> **Status:** `[LIVE ON MAIN]`

### 10.1 Canonical 5-Role Backend Permission Matrix (`apps/api/src/services/auth/permissions.ts`)

Frontend navigation adapts to the user's role, but **backend Fastify middleware (`authenticate`, `requireRole`, `requirePermission`, `requirePatientAccess`, `requireSuperAdmin`) is always the sole authority**:

| Role | Backend Permissions | Clinical Write Access | Admin Console Access | Scope & Hard Boundaries |
| :--- | :--- | :---: | :---: | :--- |
| **`provider`** | `patients:read`, `patients:write` | **Yes** | Blocked (redirected) | Provider-scoped clinical cockpit, SuperNote, orders, problem-list commits, care-gap/loop dispositions |
| **`care_coordinator`** | `patients:read`, `patients:write` | **Yes** | Blocked (redirected) | Care lists, AMP outreach, Close-the-Loop, MTM, delegation & clinical workflow mutations |
| **`analyst`** | `patients:read` | **No** *(HTTP 403)* | Blocked (redirected) | Strictly read-only across measures, bundles, coding, population finder, cohorts, DQ, patient search (Phase A3) |
| **`admin`** | `admin:access`, `admin:users`, `admin:audit`, `admin:system-health`, `admin:etl`, `admin:ehr`, `patients:read`, `patients:write` | **Yes** | **Org-Scoped** *(14 pages; no Auth Providers)* | Scoped strictly to numeric `org_id` for user/invite management & actor-user audit logs; **cannot create, invite, mutate, or grant `super_admin`** |
| **`super_admin`** | All `admin` permissions **+** `admin:roles`, `admin:auth-providers`, `admin:ai-providers` | **Yes** | **Global (All 15 pages)** | Inherits all `admin` routes; global cross-org user/audit visibility (including system/worker audit rows); exclusive owner of OIDC Auth Providers & AI Provider governance |

### 10.2 Authentication, TOTP MFA, Invites & Authentik OIDC Federation

Medgnosis operates a **protected authentication subsystem** (`.claude/rules/auth-system.md` — never weaken without explicit authorization):
- **Local Credentials & Password Hygiene:** bcrypt (12 rounds, minimum 8 characters), email-enumeration prevention, route-level auth rate limiting, short-lived JWT access tokens + rotating refresh tokens (with replay/expiry/MFA-gate detection and server-side session revocation), and non-dismissable **`must_change_password`** enforcement via `ChangePasswordModal` in `AuthGuard`.
- **App-Level TOTP MFA:** Supported for both local and OIDC logins — QR code + manual secret setup, TOTP challenge verification, hashed one-time recovery codes, refresh-token MFA gating, and audited disable flow.
- **Tokenized Invites & Password Reset:** Admin-created accounts onboard through expiring tokenized invite links (`/accept-invite`, with resend/revoke status UX via Resend `Medgnosis <noreply@acumenus.net>`). Password resets (`/reset-password`) use one-time tokens and revoke all prior refresh tokens upon completion.
- **Authentik OIDC Federation:** Discovery, redirect, callback, token exchange, and Just-In-Time (JIT) group reconciliation (handling denied groups, active analyst/admin JIT creation, inactive mapped account denial, additive admin promotion, `super_admin` preservation, and email alias linking), with audited last-test connectivity health surfaced in System Health.

### 10.3 Production Security Exposure Policies
- **Public Registration Dual Lock:** Production public registration requires **both** `PUBLIC_REGISTRATION_ENABLED=true` **and** `PUBLIC_REGISTRATION_ALLOW_PRODUCTION=true` (both default `false`).
- **Demo Quick-Fill Suppression:** `/api/v1/auth/providers` suppresses demo login quick-fill in production; the UI hides blocked surfaces automatically.
- **HTTP Hardening:** Helmet enforces an explicit production Content Security Policy (named script/connect/img/font/form directives) and production-only HSTS; Swagger UI registration is unconditionally blocked in production even if `SWAGGER_ENABLED=true`.

---

## 11. The 3-Pillar 15-Page HFE Admin Console (`/admin`)

> **Status:** `[LIVE ON MAIN]`

Rebuilt to ONC SAFER 2025 / NISTIR 7804 / IEC 62366-1 Human Factors Engineering standards (`44bb485`, hardened in Phase B), the Admin Console replaces legacy flat tabs with a dedicated **`mode='admin'`** left rail, four **Persona Lenses** (`All`, `Clinical`, `Platform`, `Security` via `AdminSafetyHeader`), live exception badges from `useAdminCommandSummary`, and Tier-1 confirmation guards (`AdminActionGuard`) requiring documented rationales before high-impact mutations.

```mermaid
flowchart TB
    CMD["Command Triage (/admin)<br/>Exception-First Overview & Live Safety Badges"]
    subgraph P1["Pillar I · Core Clinical Administration"]
        C1["Terminologies & VSAC<br/>/admin/clinical/terminologies"]
        C2["Measures Library (399 SQL)<br/>/admin/clinical/measures"]
        C3["Rules, Bundles & Models<br/>/admin/clinical/knowledge"]
        C4["EMPI Stewardship (SanteMPI)<br/>/admin/clinical/identity"]
        C5["AI, DSI & CDS Burden<br/>/admin/clinical/ai-cds"]
    end
    subgraph P2["Pillar II · Technical & Data Platform"]
        T1["Warehouse & Pipelines<br/>/admin/platform/warehouse"]
        T2["Clinical Interop (SMART/Bulk/HL7)<br/>/admin/platform/interop"]
        T3["Search & OMOP CDM<br/>/admin/platform/search-omop"]
        T4["Users, RBAC & Auth (OIDC/MFA)<br/>/admin/platform/access"]
    end
    subgraph P3["Pillar III · Monitoring, Security & Ops"]
        O1["Runtime & Workers (17 Queues)<br/>/admin/ops/runtime"]
        O2["Standards & Data Quality<br/>/admin/ops/conformance"]
        O3["Alerting & Runbooks<br/>/admin/ops/alerts"]
        O4["HIPAA Audit Explorer<br/>/admin/ops/audit"]
        O5["Platform & Release Info<br/>/admin/ops/release"]
    end
    CMD --> P1
    CMD --> P2
    CMD --> P3
```

### 11.1 Complete 15-Page Admin Console Directory (`navRegistry.ts`)

| Pillar | Page & Route | Persona Lenses | Operational Scope |
| :--- | :--- | :--- | :--- |
| **Command** | **Command Center** (`/admin`) | All | Exception-first operational triage aggregating live counts across Clinical, Platform, and Ops pillars |
| **Pillar I · Clinical** | **Terminologies & VSAC** (`/admin/clinical/terminologies`) | All, Clinical | 1,545 VSAC value sets, SNOMED/LOINC/RxNorm/ICD-10/CPT vocabulary coverage & crosswalk drift |
| **Pillar I · Clinical** | **Measures Library** (`/admin/clinical/measures`) | All, Clinical | 399 normalized SQL-authoritative CMS eCQMs & bundle measures, criteria, strata, and MeasureReport exports |
| **Pillar I · Clinical** | **Rules, Bundles & Models** (`/admin/clinical/knowledge`) | All, Clinical | Temporal `as_of` clinical rules engine (`phm_edw.clinical_rule`), 45 disease bundles, risk models, protocols & cohorts |
| **Pillar I · Clinical** | **EMPI Stewardship** (`/admin/clinical/identity`) | All, Clinical, Security | SanteMPI candidate match queue, side-by-side field diff, audited merge, and reversible un-merge |
| **Pillar I · Clinical** | **AI, DSI & CDS Burden** (`/admin/clinical/ai-cds`) | All, Clinical, Security | Aetheris Layer 4 safety vetoes, HTI-1 FAVES cards, Cloud-AI BAA gate & provider overrides, CDS Hooks `/feedback` override analytics |
| **Pillar II · Platform** | **Warehouse & Pipelines** (`/admin/platform/warehouse`) | All, Platform | `phm_edw`, `phm_star` materialized views, `phm_rt` surveillance mode, migration ledger, async BullMQ ETL runner |
| **Pillar II · Platform** | **Clinical Interop** (`/admin/platform/interop`) | All, Platform | EHR **`TenantRegistrationDrawer`** + **`Fill recommended settings`** (`onboarding-profile`), SMART `POST /discover`, Bulk export/cancel (Tier-1 guard), PHI-light **`IngestRunSummary`** (zero raw metadata blobs), LIS/RIS/HL7v2 (`{ message }`) |
| **Pillar II · Platform** | **Search & OMOP CDM** (`/admin/platform/search-omop`) | All, Platform, Clinical | Apache Solr `search`/`clinical` cores, `medgnosis-cdc` parity, bounded de-identified OMOP v5.4 cohort extracts |
| **Pillar II · Platform** | **Users, RBAC & Auth** (`/admin/platform/access`) | All, Security, Platform | Org-scoped users/invites/MFA/sessions, RBAC matrix, and **`super_admin`-only** Authentik OIDC provider governance |
| **Pillar III · Ops** | **Runtime & Workers** (`/admin/ops/runtime`) | All, Platform | Host services, Aetheris (`:8010`) & SanteMPI (`:8099`) sidecars, Redis pub/sub, 17 BullMQ workers & repeatable scheduler timestamps |
| **Pillar III · Ops** | **Standards & Data Quality** (`/admin/ops/conformance`) | All, Clinical, Platform | US Core 7.0.0 / QI-Core 7.0.2 / DEQM 5.0.0 / QRDA / QPP validator readiness + 5-Test Data Quality board |
| **Pillar III · Ops** | **Alerting & Runbooks** (`/admin/ops/alerts`) | All, Platform, Security | Signed PHI-safe System & EHR Sync webhook dispatch (`EHR_SYNC_ALERT_WEBHOOK_URL`), 24h FHIR 401/403/429 spike rollups, incident runbooks |
| **Pillar III · Ops** | **HIPAA Audit Explorer** (`/admin/ops/audit`) | All, Security | Multi-facet forensic audit search (org-scoped for `admin`, global incl. system rows for `super_admin`), inspector drawer, PHI-safe CSV/JSON export |
| **Pillar III · Ops** | **Platform & Release Info** (`/admin/ops/release`) | All, Platform | `RoadmapLedger`, environment metadata, and release verification checklists |

---

## 12. HIPAA Privacy, Audit Forensics & Clinical Quality Governance

### 12.1 Zero-PHI-Leak Logging & Audit Redaction Contract

Medgnosis treats telemetry leakage as a P0 clinical-security defect (hardened across `0e82fb3`, `737dfde`, `8d6ee91`, and Phase A9 `0de1e06`):
- **Structured Logs & Error Telemetry:** Production Pino serializers and Sentry `beforeSend` hooks sanitize authorization headers, secrets, patient identifiers, query parameters (including masking **`/ws?token=`** WebSocket access tokens), and raw error payloads before emission.
- **PHI-Safe `public.audit_log`:** Every authentication, clinical, EHR, SuperNote, and admin mutation writes structured audit metadata containing **only aggregate counts, entity types, action flags, and internal boolean markers** (e.g., `patient_bound: true`, `loinc_code`, `ai_augmented`, `layer4_status`, `accepted_count`, `attested: true`) — **never** clinical note text, diagnosis names, medication names, raw FHIR/NDJSON payloads, client secrets, webhook hostnames, or patient MRNs/emails. Automated negative-assertion regression tests verify this invariant on every CI run.

### 12.2 Cloud-AI Privacy & BAA Policy Governance
Administrators control institutional AI privacy posture through two layers:
1. **Environment-Level Legal BAA Flags:** `ANTHROPIC_BAA_SIGNED`, `GEMINI_BAA_SIGNED`, and `OPENAI_BAA_SIGNED` default to `false`, ensuring no cloud model receives identifiable PHI by accident.
2. **Runtime Provider Settings (`ai_provider_settings`, migration `094`):** Managed exclusively by `super_admin` in Pillar I (`AI, DSI & CDS Burden`), allowing organizations to pin Abby 2.0 and Aetheris synthesis to local GPU **`ollama` (`medgemma2`)** for strict zero-egress compliance or switch providers without redeploying code.

### 12.3 Quality Measure Governance Under the SQL-Only Policy & EMPI Stewardship
- **SQL-Only Measure Governance (2026-12-20):** Measures are maintained as versioned SQL definitions producing `phm_star.fact_measure_result` (`source = 'sql_bundle'`) and `phm_star.fact_measure_strata`. Legacy CQL/QDM tables remain read-only for historical auditability, while FHIR `MeasureReport` and DEQM `$care-gaps` outputs derive directly from authoritative SQL counts.
- **SanteMPI EMPI & ATNA Audit Stewardship:** Probabilistic patient identity resolution runs via the SanteMPI sidecar (`MPI_AUTO_THRESHOLD = 0.9`, `MPI_REVIEW_THRESHOLD = 0.6`), paired with an ATNA Audit Record Repository (`medgnosis-santedb-arr`) and a 15-minute systemd watchdog (`santempi-audit-watchdog.timer`). Ambiguous candidates (scores `0.6–0.9`) route to `EMPI Stewardship` for human clinical-steward side-by-side adjudication with reversible un-merge protection.

---

# PART IV — Technical, Data, Interoperability & SRE Deep Dive

## 13. Monorepo Structure & Production Systems Topology

> **Status:** `[LIVE ON MAIN]`

### 13.1 End-to-End Runtime Topology

```mermaid
flowchart LR
    subgraph Client["Clinician & Admin Browser"]
        SPA["React 19 + Vite 8 SPA<br/>Medgnosis Cockpit · Suite · 3-Pillar Admin<br/>Abby 2.0 Harness Panel · TanStack Query · Zustand"]
    end

    subgraph Edge["Reverse Proxy & TLS"]
        NGX["Nginx Reverse Proxy (:3081)<br/>https://medgnosis.acumenus.net"]
    end

    subgraph App["Application & Orchestration Tier"]
        API["Fastify 5 API (:3002)<br/>35 Route Modules · Layer 2/4 Core<br/>Abby 2.0 Harness · FHIR R4 · CDS Hooks"]
        WRK["17 BullMQ Workers<br/>medgnosis-worker (systemd)<br/>Nightly 02:00 · 5m Surveillance · Bulk · ETL"]
        CDC["PostgreSQL CDC Sync<br/>medgnosis-cdc (systemd)"]
    end

    subgraph Engines["Local AI & Identity Sidecars"]
        AETH["Aetheris Python EBM Sidecar (:8010)<br/>FastAPI · Parity Layer 4 Gate"]
        GPU["Local GPU Ollama (:11434)<br/>RTX 3080 10GB + 128GB DDR4<br/>medgemma2:latest (Zero Egress)"]
        MPI["SanteMPI EMPI (:8099)<br/>+ ATNA ARR + 15m Watchdog"]
    end

    subgraph Data["Data & Index Substrate"]
        PG[("PostgreSQL Warehouse<br/>phm_edw · phm_star · phm_rt · public<br/>95 Migrations (001–096)")]
        RED[("Redis<br/>BullMQ Queues · WS Alert Pub/Sub")]
        SOLR[("Apache Solr (:8984)<br/>search & clinical cores · 6 indexers")]
    end

    SPA <--> NGX <--> API
    API <--> PG
    API <--> RED
    API <--> SOLR
    API <--> AETH <--> GPU
    API <--> GPU
    API <--> MPI
    WRK <--> PG
    WRK <--> RED
    WRK <--> MPI
    PG --> CDC --> SOLR
```

### 13.2 Five-Package TypeScript Monorepo + Sidecar Layout

| Path | Stack & Responsibility |
| :--- | :--- |
| **`apps/api/`** | Fastify 5 API server, 35 route modules, ~110+ domain services (including Aetheris native Layer 2/4 `clinicalCore/`, Abby 2.0 harness `services/abby/`, FHIR R4/DEQM/QRDA/QPP/SMART/Bulk), 17 BullMQ workers (`worker.ts`), 128+ test files |
| **`apps/web/`** | React 19 + Vite 8 + TypeScript SPA, TanStack Query, Zustand, Radix primitives, Recharts/custom SVGs, Aetheris dual-mode neomorphic CSS tokens, 14 Cockpit views, 12 Analytics Ops pages, 15 Admin Console pages, 34 unit test files + Playwright E2E suite |
| **`packages/db/`** | PostgreSQL `postgres` client, checksum-tracked advisory-locked migration runner, **95 migrations (`001`–`096`)**, demo/sandbox seeders, `seed-aetheris-archetypes.ts`, EMPI backfill script (`db:backfill-empi`), VSAC loader |
| **`packages/shared/`** | Shared TypeScript domain contracts, Zod validation schemas, RBAC permission types, API constants (43 unit tests) |
| **`packages/solr/`** | Apache Solr HTTP client, 6 entity indexers (`patients`, `conditions`, `observations`, `medications`, `encounters`, `care-gaps`), query builders, `medgnosis-cdc` PostgreSQL CDC listener (18 unit tests) |
| **`aetheris/`** | Aetheris EBM Engine Python sidecar (`aegis-clinical-engine/`, FastAPI on `:8010`, `uv.lock` pinned, 15/15 `pytest`), HFE design specifications, RTX 3080 GPU deployment scripts |
| **`scripts/` & `docker/`** | Production deploy/auto-deploy scripts, systemd units, offline-by-default HL7 FHIR/DEQM/QRDA/QPP validators, EHR onboarding helpers, Authentik provisioner, Docker Compose stack (`solr`, `santempi`, `santedb-arr`, `santedb-db`, `redis`, `mailpit`, `nginx`) |
| **`archive/`** | Legacy Laravel/PHP + Next.js prototype (>2 years old; historical reference only — never imported into live code) |

### 13.3 Host Runtime & Dual-MedGemma GPU Placement (`kylo-ren`)
- **Host Systemd Services:** `medgnosis-api` (`:3002`), `medgnosis-worker`, `medgnosis-auto-deploy`, `medgnosis-cdc`, `santempi-audit-watchdog.timer` (15-min cadence).
- **Docker Infrastructure Services (`restart: "no"` policy):** `medgnosis-solr` (`:8984`), `medgnosis-santempi` (`:8099`), `medgnosis-santedb-arr`, `medgnosis-santedb-db`.
- **Local GPU Inference (`RTX 3080 10 GB VRAM + 128 GB DDR4`):** Production runs local Ollama (`medgemma2:latest`, 7.5B Q4_K_M, 131K context) with `think: false` and JSON formatting for `2.57–7.7s` zero-PHI-egress synthesis. The Aetheris `rtx3080-llm` Docker profile also supports simultaneous dual-tier placement (~8.0 GB VRAM total): **Tier-A Fast Extractor** (`medgemma-2-e4b-it-Q4_K_M`, ~3.2 GB VRAM on `:8081`) + **Tier-B Deep Reasoner** (`medgemma-2-26b-moe-it-Q4_K_M`, ~4.2 GB attention/KV on GPU + routed FFN experts in 128 GB DDR4 on `:8082`).

---

## 14. Hybrid Data Architecture, Search CDC & Migration Discipline

### 14.1 Four-Schema PostgreSQL Clinical Warehouse

| Schema | Modeling Paradigm | Core Tables & Scale |
| :--- | :--- | :--- |
| **`phm_edw`** | 3NF Enterprise Data Warehouse | ~1,005,791 active patients, `encounter` (28.7M), `condition_diagnosis` (42.4M), `procedure_performed` (195M), `observation`, `medication_order`/`dispense`/`administration`, `immunization` (14.7M), `allergy`, `clinical_note`, `care_gap`, `clinical_rule`, `vsac_value_set` (1,545 sets), `ehr_tenant` / `ehr_bulk_*` / `ehr_resource_crosswalk` (`090` soft-delete), `empi_*`, and (`[SUPERNOTE BRANCH]`) `supernote_fhir_submission` |
| **`phm_star`** | Kimball Dimensional Star Schema | `dim_measure` (399 normalized measures), `dim_bundle` (45 bundles), `fact_measure_result` (pinned `source = 'sql_bundle'`), `fact_measure_strata`, `fact_patient_bundle`, `fact_patient_bundle_detail`, `mv_dashboard_stats` |
| **`phm_rt`** | Real-Time / Surveillance Telemetry | Live HL7v2/FHIR or simulator unit vital streams (`MEWS`/`NEWS2`) and inpatient `Glucometrics` series |
| **`public`** | Security, Auth, Audit & Metadata | `app_users`, `auth_providers`, `user_sessions`, `user_invites`, `mfa_recovery_codes`, `audit_log` (PHI-safe), `ai_provider_settings` (`094`), `_migrations` |

### 14.2 Performance Engineering & Scale Safeguards
- **Sub-Second Cockpit Queries Over ~1M Patients:** Native TypeScript Layer 2 queries (`apps/api/src/services/clinicalCore/patientCockpit.ts`) are crafted to hit partial indexes (`WHERE active_ind = 'Y'`), delivering **`~193 ms` cold / `<1 ms` warm** response times across ~1M active patients.
- **Known Large-Table Index Plan (Phase A6):** `phm_edw.procedure_performed` (195M rows) and `phm_edw.immunization` (14.7M rows) intentionally await a dedicated maintenance window to create patient-scoped partial indexes (`procedure_performed(patient_id, procedure_id) WHERE active_ind = 'Y'`); until built, screening-history lookups gracefully return **`needs_history`** instead of blocking the database with full table scans.

### 14.3 Checksum-Tracked Migrations & Data Preservation Policy
- **Runner Safety:** Every migration in `packages/db/migrations/` is checksum-verified inside `public._migrations` under a PostgreSQL advisory lock. Always validate production migration state via the safe env-parser command (never shell-sourcing `.env.production`):
  ```bash
  npm run release:migrations -- --env-file .env.production
  ```
- **Current Ledger (`main`):** 95 migrations numbered `001` through `096` (including `094_ai_provider_settings.sql`, `095_cockpit_problem_list_provenance.sql`, `096_drop_legacy_fhir_endpoint.sql`).
- **Retiring Code Never Deletes Data (`CLAUDE.md` Rule 5):** When the CQL/QDM engine was retired in Phase B1, all dead code was removed while `measure_promotion_config`, `measure_report`, `qdm_event`, and `078`/`093` drift tables were retained read-only until an explicitly approved drop migration.
- **SuperNote Merge Note:** When merging `feat/ai-augmented-supernote`, renumber `095_supernote_fhir_submissions.sql` → **`097_supernote_fhir_submissions.sql`** to avoid colliding with `main`'s `095_cockpit_problem_list_provenance.sql`.

### 14.4 Apache Solr Search Acceleration & PostgreSQL CDC (`packages/solr/`)
- Two Solr cores — **`search`** (`SOLR_SEARCH_CORE`) and **`clinical`** (`SOLR_CLINICAL_CORE`) — hosted at `http://localhost:8984/solr` with **6 entity indexers**: `patients`, `conditions`, `observations`, `medications`, `encounters`, and `care-gaps`.
- The **`medgnosis-cdc`** systemd listener streams PostgreSQL `NOTIFY` / change events into Solr in near real time, honoring `active_ind = 'Y'` soft-delete filtering (`1f608f2`) so inactive records are cleanly deleted from search indexes.

---

## 15. API Surface, 17 BullMQ Workers & Real-Time Streaming

> **Status:** `[LIVE ON MAIN]`

### 15.1 Unprefixed Standards Routes & 35 Versioned `/api/v1/*` Modules (`apps/api/src/routes/index.ts`)

**Unprefixed Public & Standards-Required Endpoints:**
- `GET /health` — Lightweight liveness check *(cheap probe; Phase E2 adds `/health/deps`)*
- `GET /cds-services` — HL7 CDS Hooks 2.0.1 discovery document
- `POST /cds-services/medgnosis-problem-list` (`patient-view`), `/medgnosis-order-select` (`order-select`), `/medgnosis-care-gaps` (`order-sign`) — Workflow-triggered CDS Hooks services
- `POST /cds-services/:id/feedback` — CDS Hooks 2.0.1 override/acceptance feedback telemetry (authenticated/authorized)
- `GET /.well-known/jwks.json` — SMART Backend Services public asymmetric signing keys

**Versioned `/api/v1/*` Route Families (35 Modules):**

| Domain Group | Mounted Prefixes |
| :--- | :--- |
| **Auth & Security** | `/auth` (login, MFA, refresh, sessions, OIDC, register, invite, reset, password change) |
| **Aetheris Cockpit & Abby Harness** | `/cockpit` (`/archetypes`, `/panel/command`, `/panel/simulate-batch`, `/panel/delegate`, `/patients/:id`, `/patients/:id/simulate`, `/patients/:id/commit-todo`, `/patients/:id/synthesis`, `/patients/:id/synthesis/stream`) · `/abby` (`/status`, `/config/local`, `/chat`, `/chat/stream`, `/tts`, `/transcribe`) |
| **Clinical Documentation & Orders** | `/supernote` (`/:patientId`, `/augment` & `/submit-fhir` `[SUPERNOTE BRANCH]`, `/finalize`) · `/clinical-notes` · `/orders` · `/problem-list` · `/insights` |
| **Population Health & Quality** | `/patients` · `/dashboard` · `/measures` · `/bundles` · `/care-gaps` · `/population-finder` · `/close-the-loop` · `/risk-models` · `/auto-orders` · `/amp` · `/mtm` · `/cohorts` · `/coding` · `/data-quality` · `/rules` · `/value-sets` · `/search` |
| **Acute Surveillance & Alerts** | `/alerts` · `/surveillance` (`POST /hl7` expects `{ message }`) · `/glucometrics` · `/cds` (`/burden`) · WebSocket `/ws` |
| **Interoperability & Administration** | `/fhir` (`/metadata`, `/ValueSet/$expand`, `/ValueSet/$validate-code`, `/Patient`, `/Patient/:id/$everything`, `/Condition`, `/Observation`, `/MedicationRequest`, `/Measure/:id/$evaluate-measure`, `/Measure/$care-gaps`, plus `/DocumentReference` `[SUPERNOTE BRANCH]`) · `/ehr` (SMART launch, callback, tenant admin, Bulk `$export`, onboarding profiles) · `/admin` (command, clinical governance, data governance, identity review, queues, users, audit, auth providers, AI governance) |

### 15.2 All 17 BullMQ Background Workers (`apps/api/src/worker.ts`)

Loaded via an import-safe lazy `WORKER_REGISTRY` with graceful shutdown and Redis pub/sub live alert emission:

| Category | Workers (`WORKER_REGISTRY`) | Operational Role |
| :--- | :--- | :--- |
| **Clinical Rules & Risk (4)** | `rules-engine`, `risk-model`, `population-finder`, `close-the-loop` | Temporal rule sweeps, 7-factor heuristic scoring, unlabeled CKD/obesity detection, abnormal-result loop detection |
| **Quality & Care Operations (5)** | `measure-calculator`, `auto-orders`, `amp`, `mtm`, `cohort-flags` | SQL star measure aggregation, monthly standing-order drafts, AMP T-14 outreach, MTM PharmD referrals, cohort flag evaluation |
| **Acute, DQ & AI (3)** | `surveillance`, `data-quality`, `ai-insights` | 5-minute MEWS/NEWS2 & Glucometrics tick/ingest, 5-Test feed DQ scans, consented background insights |
| **EHR, Identity & Warehouse (4)** | `ehr-bulk-import`, `ehr-patient-context-refresh`, `mpi-feed`, `etl-pipeline` | Bulk FHIR NDJSON polling/streaming/tombstone import, SMART backend-services patient refresh, SanteMPI EMPI feed sync, async warehouse ETL |
| **Orchestration (1)** | `nightly-scheduler` | 02:00 nightly pipeline: rules → risk → exclusions → measures → population-finder → close-the-loop/risk-model → monthly auto-orders → AMP/MTM → DQ/cohorts → due tenant Bulk exports |

---

## 16. Interoperability Engineering — FHIR R4, SMART, Bulk Data, CDS Hooks, DEQM & QRDA

### 16.1 US Core 7.0.0, QI-Core 7.0.2 & Da Vinci DEQM 5.0.0 (`[LIVE ON MAIN]`)
- **FHIR R4 Read & Operations Facade (`apps/api/src/routes/fhir/`):** Exposes `CapabilityStatement` (`/metadata`), local VSAC `$expand` & `$validate-code`, core US Core 7.0.0 / QI-Core 7.0.2 resources, `GET /Measure/:id/$evaluate-measure` (building summary `MeasureReport` directly from SQL star facts via `summaryMeasureReport.ts`), and `GET /Measure/$care-gaps` (emitting Da Vinci DEQM 5.0.0 Gaps-in-Care Bundles).
- **Offline-by-Default CI Validators:** Both `./scripts/fhir-validate.sh` and `./scripts/deqm-validate.sh` run official HL7 Java Validator `validator_cli.jar` (`v6.9.10`) with offline terminology defaults (`0 errors, 0 warnings`), preventing CI flakiness from transient `tx.fhir.org` timeouts while preserving live-terminology override flags.

### 16.2 SMART App Launch v2.2.0, Backend Services & Bulk FHIR `$export` (`[LIVE ON MAIN]`)
- **Tenant Lifecycle (`apps/api/src/routes/ehr/admin.ts`):** Supports nested SMART launch & Backend Services client configuration (`TenantRegistrationDrawer`), **`GET /onboarding-profile`** auto-fill for Epic/Oracle defaults (preserving existing client IDs & stored secret/key refs on edit), **`POST /tenants/:id/discover`** (`CapabilityStatement` drift tracking), audited backend token checks, and readiness evidence aggregation.
- **SMART Launch & 17-Family EDW Hydration:** Validates EHR issuer, OIDC ID-token claims, nonce, and short-lived handoff binding; imports the launch `Patient` crosswalk; stages granted launch-context resources; hydrates 17 FHIR families (`DocumentReference`, `DiagnosticReport`, `MedicationDispense`, `MedicationAdministration`, `Immunization`, `CarePlan`, `Goal`, `CareTeam`, `ServiceRequest`, etc.) via `edwHydration.ts`; and queues backend-services continuation refreshes.
- **Bulk Data `$export` Pipeline (Epic Sandbox Tenant 2 Proven):** Supports manual & recurring schedules, vendor-safe worker polling, manifest checksum/size validation, NDJSON streaming download, crosswalk tombstone soft-deletes (`090`), failed-file-only resume (`/bulk-imports` with `resumeFailedOnly`), and audited active-job cancellation behind a Tier-1 confirmation guard (`ehr_bulk_cancel`).

### 16.3 Vendor-Specific FHIR R4 Write-Back (`resolveVendorWritePolicy`) `[SUPERNOTE BRANCH · PENDING MERGE]`
- **Epic (`POST /DocumentReference` + optional `POST /Condition`):** Forces base64 `text/plain` (rejects HTML/RTF), strict LOINC-only coding (`51847-2` default), attaches crosswalked `Encounter` reference to avoid orphan notes, supports `preliminary` or `final`, and extracts EHR document IDs from `201 Created` `Location` headers.
- **Oracle Health / Cerner (`POST /DocumentReference` + optional `POST /Condition`):** Enforces **`docStatus = "final"`** in user context (`preliminary` is rejected by Millennium), guarantees strict mutual exclusivity between LOINC and Code Set 72, and populates `context.period.start` & `context.period.end` with full ISO-8601 timezone offsets.
- **HAPI / Open FHIR R4 (`POST /` Transaction `Bundle`):** Transmits all 8 mutually linked resources (`DocumentReference`, `Composition`, `GuidanceResponse`, `RequestGroup` with `rqg-1`-compliant leaf `action.resource` bindings, `CarePlan`, `Condition`, `DetectedIssue`, `Provenance` with conditional `AIAST`), verified at **`0 errors, 0 warnings`** on HL7 Validator `v6.9.10`.

### 16.4 CDS Hooks 2.0.1, HL7v2 Surveillance & QRDA / QPP Conformance
- **CDS Hooks 2.0.1:** Live discovery at `/cds-services` serving `patient-view`, `order-select`, and `order-sign` plus `POST /cds-services/:id/feedback` feeding `/api/v1/cds/burden`.
- **HL7v2 Ingest:** `POST /api/v1/surveillance/hl7` accepts `{ message }` payloads to hydrate real-time vitals into `phm_rt` (automatically switching Surveillance out of simulator mode).
- **QRDA Cat I / Cat III & QPP JSON:** Structural serializers validated continuously in CI via `./scripts/qrda-validate.sh` and `./scripts/qpp-validate.sh`; official Cypress CVU+ Calculation Check and CMS QPP Sandbox API submission remain opt-in external milestones pending credentials.

---

## 17. Engineering Workflow, Auto-Deploy Safety, Testing & Release Gates

### 17.1 CRITICAL Operational Guardrail — `medgnosis-auto-deploy` & Mandatory Worktree Isolation

> [!CAUTION]
> **NEVER edit application source files (`.ts/.tsx/.css/.html` under `apps/*/src` or `packages/*/src`) or switch git branches directly inside `/home/smudoshi/Github/Medgnosis`!**
> The live systemd daemon `medgnosis-auto-deploy` (`scripts/auto-deploy.sh`) polls `/home/smudoshi/Github/Medgnosis` every **60 seconds** for source-file changes **regardless of git branch** and automatically rebuilds and restarts production (`https://medgnosis.acumenus.net`). Documentation-only edits under `docs/` do not trigger auto-deploy, but **all code development must happen in an isolated git worktree**:
> ```bash
> git worktree add ../Medgnosis-<feature> -b feat/<feature>
> ```
> Run staging servers on non-production ports (`VITE_PORT=5180 VITE_API_TARGET=http://127.0.0.1:3012`), pass every validation gate, and merge to `main` only when intentionally deploying to production.

### 17.2 Core Engineering Practices (`CLAUDE.md`)
- **Replace, Then Remove (Rule 5 — Zero Dead Code):** Whenever a screen, route, service, or feature is superseded or retired, delete the old implementation in the same change set (component, route, handler, service, tests, E2E mocks, nav/Abby targets, types). **Prove capability parity first** by diffing old vs. new API calls and controls. Retiring code never deletes DB tables; list deletions (`git diff --stat main...HEAD --diff-filter=D`) and run both `tsc --noEmit` and `vite build` before merging.
- **Protected Auth System (Rule 2):** Never modify or weaken `/api/v1/auth/*`, `must_change_password`, TOTP MFA, OIDC JIT flows, or Resend sender without explicit owner authorization.
- **Aetheris HFE & FDA §3060 Rules (Rule 4):** Never show raw FHIR JSON in clinical drawers, never let LLMs compute clinical math or override Layer 2/4 safety vetoes, and never reintroduce a second measure evaluator alongside SQL without owner authorization.

### 17.3 Local Development Quick-Start & Demo Credentials (Non-Production Only)

```bash
npm install
cp .env.example .env
npm run demo:infra          # Starts local Postgres, Redis, Solr containers
npm run demo:setup          # Applies migrations & seeds demo data
npm run db:seed-aetheris    # Seeds the 4 golden archetypes (SYN-AETH-*)
npm run dev                 # Starts API (:3002) and Vite SPA (:5175)
```

*Local/Development Seeded Accounts (suppressed in production):*
- `admin@medgnosis.app` / `password` (`admin`) · `dr.chen@medgnosis.app` / `password` (`provider`) · `nurse.williams@medgnosis.app` / `password` (`provider`) · `analyst@medgnosis.app` / `password` (`analyst`) · `coordinator@medgnosis.app` / `password` (`care_coordinator`).

### 17.4 Release Verification & Conformance Gate Commands

```bash
# 1. Full no-cache monorepo verification (typecheck, lint, unit tests, production builds)
npm run verify:release

# 2. Production migration parity dry-run (safe env parser — never shell-sources .env.production)
npm run release:migrations -- --env-file .env.production

# 3. Offline-by-default standards validators (must return 0 errors, 0 warnings)
./scripts/fhir-validate.sh
./scripts/deqm-validate.sh
./scripts/qrda-validate.sh
./scripts/qpp-validate.sh

# 4. Playwright role/admin release smoke + full web E2E suite
npm run test:e2e:release --workspace=apps/web
npm run test:e2e --workspace=apps/web

# 5. Aetheris Python neuro-symbolic engine & Layer 4 safety gate suite
cd aetheris/aegis-clinical-engine && pytest
```

---

# PART V — Role-Based Step-by-Step HOWTO Playbooks (9-Persona Matrix)

> Each playbook below maps directly to real routes, permissions, hotkeys, slash commands, and safety gates in Medgnosis.

---

## HOWTO 1 — Primary Care / Outpatient Clinician (MD / DO / NP / PA · RBAC: `provider`)

- **Backend Permissions:** `patients:read`, `patients:write`
- **Primary Workspaces:** Panel Command (`/dashboard`), Patient Cockpit (`/patients/:id`), SuperNote (`/patients/:id/supernote`), Abby 2.0 Harness (`G`), Alerts Slide-Over (`A` outside cockpit)
- **Essential Hotkeys:** `D` (Panel) · `P` (Panel ↔ Patient) · `S` (To-Do / Delegation Drawer) · `G` (Abby 2.0) · `L` (Obsidian ↔ Daylight Ceramic) · `A` (Hover-Agg in Patient) · `[` (Collapse Rail) · `Cmd+K` / `/` (Search)

### Step-by-Step Workflows

1. **Run a 2-Minute Morning Panel Triage & Huddle**
   1. Sign in (completing TOTP MFA if enabled) — you land directly on **Panel Command (`/dashboard`)**.
   2. Check **Band I → `Safety Hazards`** on the left rail to review cross-panel iatrogenic drug-organ risks (e.g., Triple-Whammy NSAIDs) and critical open abnormal loops.
   3. Switch to **`Today's Huddle`** to see today's scheduled patients ranked by Aetheris Clinical Leverage alongside AMP T-14 pre-visit readiness.
   4. Return to **`Command`**, scan the **`LeverageMatrixSVG`** (upper-right quadrant = highest risk + highest modifiable leverage), and click your first high-leverage patient to jump seamlessly into **Tier 2 (`Patient Cockpit`)**.
2. **De-Obfuscate a Complex Multimorbid Patient in 90 Seconds**
   1. Inside `/patients/:patientId`, glance at the **44px Persistent Telemetry Strip** (hover over vitals to view the always-on multi-year `LongitudinalVitalsChartSVG` and check active medication toxicity badges).
   2. Open **Band I → `Unlisted & Safety`** (Unified Decision Ledger). Click any safety hazard or unlisted ghost condition (e.g., `CKD Stage 3a · N18.31`) to inspect the **L→R 3-Part Proof Drawer** showing raw longitudinal lab values, verbatim progress-note spans (e.g., OTC ibuprofen mention), and guideline citations.
   3. Click **`Stage to Problem List`** on verified diagnoses, or select an inline disposition chip (`Snooze 90d`, `Does Not Have`, or CDS override reason) if clinically inappropriate.
   4. Switch to **`Organ Labs` (`2×2`)**. Confirm **`Hover-Agg: ON`** (`A`) is lit at the bottom of the left rail, then glide your cursor over each organ quadrant to view Z-ref multi-analyte velocity trajectories, silent-drift alerts, and auto-differentials — or click **`Flowsheet Table View`** for the nursing lab matrix.
3. **Simulate Therapy Trade-Offs & Commit Through the Layer 4 Safety Gate**
   1. Open **Band II → `What-If Sim`**. Toggle candidate interventions (e.g., stop OTC NSAID, initiate SGLT2i, optimize statin) or click **`Apply Optimal Bundle`**. Watch **`KdigoMatrixSVG`**, **FIB-4**, and the cardiometabolic risk gauge *(note: transparently badged as a PREVENT-inspired heuristic pending A10)* update deterministically.
   2. Press **`S`** to open the bottom **EHR To-Do Drawer**. Review Column 1 (staged checklist), Column 2 (A&P synthesis), and Column 3 (pre-commit safety guardrails — zero raw JSON).
   3. Click **Commit**. If a staged medication violates a patient allergy, renal eGFR ceiling, serum K⁺ limit, or systemic NSAID rule, the server returns **`HTTP 422`** with the exact Layer 4 clinical veto rationale and blocks unsafe persistence. Resolve the hazard and re-commit; verify the honest **`Saved to Medgnosis (not sent to EHR)`** confirmation.
4. **Use the Abby 2.0 Harness Privately Before Entering the Exam Room**
   1. Press **`G`** at your workstation **before** seeing the patient (never expose Abby's screen or voice to patients).
   2. Type **`/brief`** for a 30-second Layer 2/4 executive summary, **`/hazards`** to double-check drug-organ safety, or **`/stage`** to queue the optimal bundle into your To-Do Drawer.
   3. Type **`/draft patient_avs`** if you want Abby to prepare a 6th-grade written After-Visit Summary draft behind the scenes for **you** to inspect, edit, and hand directly to the patient.
   4. Close Abby (`Escape`) before entering the exam room so the encounter stays 100% human-to-human.
5. **Curate, Optionally AI-Augment & Legally Attest an AI-Augmented EBM SuperNote `[SUPERNOTE BRANCH · PENDING MERGE]`**
   1. From Column 2 of the EHR To-Do Drawer (or Abby handoff), open **`/patients/:patientId/supernote`**. *(On current `main` prior to branch merge, `/supernote` provides deterministic assembly and `/encounter-note` remains routed; post-merge, SuperNote is the sole documentation workspace.)*
   2. Review the 5-domain EBM action cards ordered by urgency. Expand any card's **FDA §3060 Criterion 4 Patient Basis** to verify raw dates, lab values, note quotes, and GRADE citations.
   3. Set each card to **`Accept`**, **`Defer`**, or **`Decline`** (selecting a structured Bates override reason when deferring/declining).
   4. *(Optional)* Click **`Augment with AI`** to invoke local GPU **MedGemma 2** (`2.57–7.7s`, zero cloud PHI egress). Confirm the **`LAYER 4 VERIFIED`** and **`HL7 AIAST`** provenance badges and edit any prose freely.
   5. Select the target LOINC note type (`51847-2` *Evaluation + Plan note* default) and target EHR/LHR channel, check the mandatory **Clinician Legal Attestation** box (`attested: true`), and click **Submit to FHIR / EHR**. Review the human-readable **Semantic FHIR Delivery Receipt** (zero raw JSON).
6. **Adapt to Bright Exam Rooms:** Press **`L`** anytime to switch from Dark Obsidian to **Daylight Ceramic Alabaster**, and press **`[`** to collapse the left rail for maximum chart width.

- **Boundaries & Escalation:** Providers cannot access `/admin/*` or modify tenant/RBAC/AI provider settings. If you spot a suspected duplicate patient chart, escalate to your Clinical Admin (`EMPI Stewardship`); if a lab value shows `No result on file` or eGFR discordance, verify raw EHR records before ordering renally cleared therapies.

---

## HOWTO 2 — Specialist & Acute / Inpatient Clinician (RBAC: `provider`)

- **Backend Permissions:** `patients:read`, `patients:write`
- **Primary Workspaces:** Acute Surveillance (`/surveillance`), Patient Cockpit (`/patients/:id`), Cohort Manager (`/cohorts`), Close the Loop (`/close-the-loop`), Alerts (`/alerts`)

### Step-by-Step Workflows

1. **Monitor Unit-Level Acute Deterioration (`MEWS` & `NEWS2`)**
   1. Switch to **`Analytics & Ops`** → **`Surveillance` (`/surveillance`)**.
   2. **First verify the data-source badge at the top of the page:** if the unit is running on synthetic feeds, a prominent **`SIMULATED DATA`** banner appears instead of a live dot — never make clinical decisions from simulated vitals. When connected to live HL7v2/FHIR telemetry, review the unit census ranked by **MEWS** and **NEWS2** score.
   3. Click any escalating inpatient row to inspect bedside vital trajectories and drill straight into `/patients/:patientId` for full organ synthesis.
2. **Execute Rapid Multi-Organ Trend & Outside-Document Review**
   1. Open `/patients/:patientId` and go to **`Organ Labs` (`2×2`)**.
   2. Click **`Compare All`** in the lower left rail to lock all four organ clusters simultaneously, comparing multi-year slopes (`computeAnnualSlope`) across renal, hepatic, cardiometabolic, and hematologic systems.
   3. Switch to **`Context & Notes`** to inspect outside EHR **`DiagnosticReport`** and **`DocumentReference`** records hydrated via SMART/Bulk FHIR.
3. **Close Specialist-to-PCP Co-Management Loops (`/cohorts`)**
   1. Navigate to **`Analytics & Ops` → `Cohorts` (`/cohorts`)**.
   2. Open your specialty cohort (e.g., high-risk CKD G3b–G5, heart failure, elevated FIB-4).
   3. Post a structured **Specialist-to-PCP closed-loop message** specifying target actions and required disposition so primary care handoffs are tracked to closure.
4. **Triage Real-Time Alerts & Abnormal Diagnostic Loops**
   1. Click the top-bar **Alert Bell** (or press **`A`** outside the patient cockpit) to open `AlertSlideOver`. Acknowledge resolved alerts (`POST /alerts/:id/acknowledge`).
   2. Open **`Close the Loop` (`/close-the-loop`)** to review abnormal lab/imaging results pending follow-up and record explicit clinical closure dispositions.

- **Boundaries & Escalation:** Simulator advancement (`Advance stream`) is strictly blocked for providers (admin-only + non-prod gated) and returns `HTTP 409` on live feeds. Escalate missing outside hospital feeds to the EHR Integration Engineer (HOWTO 7).

---

## HOWTO 3 — Care Coordinator / RN Care Manager (RBAC: `care_coordinator`)

- **Backend Permissions:** `patients:read`, `patients:write`
- **Primary Workspaces:** Anticipatory Care (`/anticipatory`), Close the Loop (`/close-the-loop`), Care Lists (`/care-lists`), Panel Command → `Team Delegation` & `Care Pillars`

### Step-by-Step Workflows

1. **Run T-14 Anticipatory Pre-Visit Outreach & Model Capture ROI (`/anticipatory`)**
   1. Navigate to **`Analytics & Ops` → `Anticipatory` (`/anticipatory`)**.
   2. Open the **AMP T-14** worklist showing patients with appointments 14 days out who have open preventive or chronic disease-modifying gaps.
   3. Adjust the interactive **Capture-Rate ROI Slider** to prioritize high-value outreach cohorts with clinic leadership.
   4. Complete pre-visit outreach calls, schedule overdue labs/imaging ahead of the visit, and document outreach status.
2. **Close Open Abnormal Results & Anticoagulation Gaps (`/close-the-loop`)**
   1. Open **`Close the Loop` (`/close-the-loop`)**.
   2. Filter the **Open Abnormal-Result Worklist** by urgency and days open; contact patients or route follow-up orders, then log an explicit audited closure disposition.
   3. Switch to the **CHA₂DS₂-VASc Anticoagulation Gap Panel** to identify atrial fibrillation patients with elevated stroke risk lacking documented anticoagulation, and escalate eligible patients to the PCP or PharmD.
3. **Work Bundle-Grouped Care Lists & Stage Batch Standing Orders (`/care-lists`)**
   1. Open **`Care Lists` (`/care-lists`)** and filter by any of the 45 disease bundles (e.g., Diabetes, Hypertension, CKD, Preventive Cancer Screening).
   2. Select eligible patients and launch **`BatchOrderModal`** to stage CDS Hooks-validated FHIR standing orders for provider co-sign.
4. **Coordinate Cross-Panel Delegations (`Panel Command → Team Delegation`)**
   1. Open **`/dashboard` → `Team Delegation`** (`pop-outreach`) to spot async physiological deteriorators worsening between visits.
   2. Press **`S`** to review staged delegation protocols in `PanelDelegationDrawer`, coordinate RN/MA/PharmD outreach assignments, and note that delegations commit locally to Medgnosis (`Saved to Medgnosis (not sent to EHR)`).

- **Boundaries & Escalation:** Care coordinators can execute clinical outreach and staging mutations (`patients:write`), but independent prescribing/order signing and SuperNote legal attestation remain licensed-prescriber actions; `/admin/*` routes are inaccessible.

---

## HOWTO 4 — Clinical Pharmacist (PharmD · RBAC: `provider` or `care_coordinator`)

- **Backend Permissions:** `patients:read`, `patients:write`
- **Primary Workspaces:** Anticipatory Care (`/anticipatory` — MTM & Auto-Orders), Surveillance (`/surveillance` — Glucometrics), Patient Cockpit → `Meds & Safety` & `Unlisted & Safety`

### Step-by-Step Workflows

1. **Work the MTM PharmD Auto-Referral Roster (`/anticipatory`)**
   1. Open **`Analytics & Ops` → `Anticipatory` (`/anticipatory`)** and select the **MTM PharmD Auto-Referral Roster**.
   2. Prioritize multimorbid polypharmacy patients with high CKM stage or adverse drug-organ flags.
   3. Click into each patient's **Patient Cockpit (`/patients/:patientId`)** to verify labs and active prescriptions, then advance MTM referral status with PHI-safe audit logging.
2. **Lead Inpatient Glycemic Safety Oversight (`Glucometrics`)**
   1. Navigate to **`Surveillance` (`/surveillance`)** and open the **Pharmacy-Led Glucometrics** view.
   2. Confirm the feed-source banner (live vs. `SIMULATED DATA`), then monitor unit-level severe hypoglycemia (`CMS0816v5`) and severe hyperglycemia (`CMS0871v5`) events to intervene on insulin/steroid regimens early.
3. **Audit Polypharmacy, Renal Dosing & Occult OTC Nephrotoxins (`Meds & Safety`)**
   1. In **`Patient Cockpit` → `Meds & Safety`** (`pt-meds`), inspect active prescriptions alongside PBM dispenses, severity-bordered allergies, and Aetheris Layer 1B extracted OTC mentions (e.g., undocumented OTC ibuprofen).
   2. Cross-check **Cockcroft-Gault CrCl**, **CKD-EPI 2021 eGFR**, and serum **K⁺** in **`Organ Labs`** (watching for any eGFR discordance per A11).
   3. Test candidate dose adjustments or deprescribing (e.g., NSAID cessation, SGLT2i initiation, RAAS titration) in **`What-If Sim`** and verify **Layer 4** safety clearance before staging recommendations for PCP co-sign.
4. **Review the Auto-Orders Co-Sign Queue (`/anticipatory`)**
   1. Open the **Auto-Orders Co-Sign Queue**, screen standing lab/medication protocol drafts for renal or allergy contraindications, and disenroll ineligible patients with explicit rationale (`auto_order_disenroll` audited).

- **Boundaries & Escalation:** All therapeutic recommendations remain strictly proposals (`intent: "proposal"`) until executed under collaborative practice agreement or physician co-sign. Escalate any suspected drug-safety rule gap to the CMIO in Pillar I (`AI, DSI & CDS Burden`).

---

## HOWTO 5 — Quality / Population Health Analyst & CDI / HCC Coder (RBAC: `analyst`)

- **Backend Permissions:** `patients:read` ONLY *(Phase A3 enforces `patients:write` on all clinical mutations — analysts are strictly read-only at the API layer and cannot access `/admin/*`)*
- **Primary Workspaces:** Measures (`/measures`), Bundles (`/bundles`), Coding & HCC (`/coding`), Population Finder (`/population-finder`), Cohorts (`/cohorts`), Data Quality (`/data-quality`), Patient Directory (`/patients`)

### Step-by-Step Workflows

1. **Analyze SQL-Authoritative Quality Measures & Care-Gap Burden (`/measures` & `/bundles`)**
   1. Open **`Analytics & Ops` → `Measures` (`/measures`)** to explore the normalized **399-measure catalog** (`phm_star.fact_measure_result.source = 'sql_bundle'`).
   2. Use the master-detail view and `ArcGauge` indicators to inspect numerator/denominator/exclusion counts, Wilson 95% confidence intervals, age/sex strata, and **measure burden drill-downs**.
   3. Switch to **`Bundles` (`/bundles`)** to inspect all **45 disease care-gap bundles**, risk-band distributions, and the 30 cross-bundle deduplication rules that prevent double-counting gaps across comorbid conditions.
2. **Conduct CMS-HCC V28 Risk-Adjustment & E&M Coding Analytics (`/coding`)**
   1. Navigate to **`Coding & HCC` (`/coding`)**.
   2. Compare provider **HCC V28 capture percentage** against missed-opportunity recognition gaps and run **CMS-HCC V28 scenario** comparisons (aligned to 100% V28 PY2026 weighting).
   3. Inspect the **E&M visit-level shift** breakdown to identify systematic under-coding or documentation-specificity opportunities across clinics.
3. **Audit Suspected Unlabeled Conditions & Longitudinal Cohorts (`/population-finder` & `/cohorts`)**
   1. Open **`Population Finder` (`/population-finder`)** to review lab/vitals-evident suspected unlabeled CKD (`ckd_unlabeled`), under-staged CKD (`ckd_restage`), and unlabeled obesity (`obesity_unlabeled`). Export findings or prepare provider review briefs *(remember: clinical disposition buttons require `patients:write` and are reserved for clinicians)*.
   2. Open **`Cohorts` (`/cohorts`)** to explore all 25 clinical cohorts and monitor specialist-to-PCP loop status.
4. **Triage Feed Quality Anomalies & Query the ~1.0M-Patient Directory (`/data-quality` & `/patients`)**
   1. Open **`Data Quality` (`/data-quality`)** to review **"The Five Tests, Per Feed"** board and the **"Rogues' Gallery"** anomaly queue *(noting Phase F8 will transition the 5-row seed scorecard to live DQ-worker metrics)*.
   2. Open **`Patients` (`/patients`)** (or press `Alt+2`) for sub-second Apache Solr search across ~1,005,791 active patients filtered by risk band, measure gap, or cohort.
   3. Always check for honest **`Modeled estimate`** and **`No measure data`** badges in Panel Command and note that Care Lists sparklines / Measures month-over-month deltas await nightly history persistence (Phase D9) before quoting externally.

- **Boundaries & Escalation:** Attempts to invoke clinical write endpoints (`commit-todo`, problem-list updates, orders, notes, dispositions) cleanly return `HTTP 403`. Request de-identified OMOP v5.4 research cohort extracts through a Platform or Security Admin (`/admin/platform/search-omop`).

---

## HOWTO 6 — CMIO / Clinical Informaticist / EMPI & Knowledge Steward (RBAC: `admin` · Lens: `clinical`)

- **Backend Permissions:** `admin:access`, `admin:users`, `admin:audit`, `admin:system-health`, `admin:etl`, `admin:ehr`, `patients:read`, `patients:write` (org-scoped)
- **Primary Workspaces:** Admin Console (`/admin`) with **`Clinical`** Persona Lens → Pillar I (`/admin/clinical/*`) + Pillar III Conformance (`/admin/ops/conformance`)

### Step-by-Step Workflows

1. **Run Daily Clinical Governance Triage (`/admin`)**
   1. Click **`Admin`** in the top bar (or open Abby `G` and run **`/health`**).
   2. In the top-left `AdminSafetyHeader`, select the **`Clinical`** Persona Lens — the left rail immediately filters to high-signal clinical governance modules with live numeric exception badges.
   3. Review **`Command Center`** exception cards for terminology drift, pending knowledge reviews, open SanteMPI duplicate candidates, and Layer 4 AI safety vetoes.
2. **Govern VSAC Terminologies & the 399 SQL-Authoritative Measures (`/admin/clinical/terminologies`, `/measures`)**
   1. Open **`Terminologies & VSAC`** to monitor Medgnosis's 1,545 staged VSAC value sets, SNOMED/LOINC/RxNorm/ICD-10/CPT code coverage, and crosswalk drift.
   2. Open **`Measures Library`** to audit the 399 SQL-authoritative measure definitions, population criteria, and FHIR `MeasureReport` / DEQM `$care-gaps` outputs. *(Remember: CQL/QDM drift review was retired 2026-12-20; SQL is the sole measure evaluator.)*
3. **Curate Temporal Rules, Bundles & Clinical Models (`/admin/clinical/knowledge`)**
   1. Open **`Rules, Bundles & Models`** to inspect versioned `as_of` logic-as-data rules (`phm_edw.clinical_rule`), 45 disease bundles, and risk models.
   2. Before toggling any clinical rule status, verify rule impact and complete the **`AdminActionGuard`** rationale prompt (logged PHI-safely to `audit_log`).
4. **Adjudicate Patient Identity Duplicates Safely (`/admin/clinical/identity`)**
   1. Open **`EMPI Stewardship`** to work the SanteMPI probabilistic match queue (scores between `MPI_REVIEW_THRESHOLD=0.6` and `MPI_AUTO_THRESHOLD=0.9`).
   2. Compare candidate patient demographics, MRNs, and clinical timelines side-by-side.
   3. Execute an audited **Merge** when confirmed identical — or execute a **reversible Un-Merge** if an erroneous link is ever reported, knowing all identity actions are recorded in both `audit_log` and the SanteMPI ATNA ARR.
5. **Oversee Clinical AI Safety, HTI-1 FAVES Transparency & Alert Burden (`/admin/clinical/ai-cds`)**
   1. Open **`AI, DSI & CDS Burden`**.
   2. Audit **Aetheris Layer 4 safety veto telemetry** (`cockpit_gate_veto`), verify **HTI-1 FAVES source attributes** (including confirming `calcPreventCvd` remains honestly labeled a *PREVENT-inspired heuristic* until A10 golden-vector sign-off), and review **CDS Hooks `/feedback` override rates** (`/api/v1/cds/burden`) to tune or retire noisy rules.
   3. Lead clinical sign-off on open clinical policies — specifically **A10** (published AHA PREVENT equations) and **A11** (authoritative eGFR selection rule when computed CKD-EPI 2021 vs. lab-reported eGFR diverges >30%).

- **Boundaries & Escalation:** Normal `admin` users are org-scoped and cannot view or mutate `super_admin` accounts, global cross-org audit logs, OIDC Auth Providers, or AI Provider BAA routing (`super_admin`-only — coordinate with HOWTO 9).

---

## HOWTO 7 — EHR Integration & Interoperability Engineer (RBAC: `admin` · Lens: `platform`)

- **Backend Permissions:** `admin:ehr`, `admin:system-health`, `admin:etl`
- **Primary Workspaces:** Clinical Interop (`/admin/platform/interop`), Standards & Data Quality (`/admin/ops/conformance`), Alerting & Runbooks (`/admin/ops/alerts`), CLI Validator Scripts (`./scripts/*-validate.sh`)

### Step-by-Step Workflows

1. **Register or Edit an Epic / Oracle Health EHR Tenant (`/admin/platform/interop`)**
   1. Navigate to **`Admin` → `Platform` Lens → `Clinical Interop`** (or Abby **`/ehr`**).
   2. Click **Register Tenant** (or edit an existing tenant) to open **`TenantRegistrationDrawer`**.
   3. Select the vendor (`epic`, `oracle_cerner`, `hapi`, `smart_generic`) and click **`Fill recommended settings`** — this invokes `GET /api/v1/ehr/admin/onboarding-profile` to auto-populate SMART configuration URLs, redirect/launch URLs, JWKS URL, recommended scopes, and auth methods **without** overwriting existing client IDs or stored key/secret references.
   4. Complete SMART App Launch v2.2 client fields (`clientId`, `authMethod`, `scopes`, `redirectUris`, `launchUrl`, `enabled`) and Backend Services fields (`clientId`, `jwksUrl`, key/secret references, `enabled`), then save (`POST /api/v1/ehr/admin/tenants`). Omitted fields preserve existing stored secrets safely (Phase B2).
2. **Validate SMART Discovery, JWKS & Backend Services Readiness**
   1. Verify Medgnosis's public asymmetric signing keyset at `GET /.well-known/jwks.json` is registered in the vendor's app portal (e.g., Epic App Orchard / Oracle Code Console).
   2. Click **SMART Discovery** (`POST /api/v1/ehr/admin/tenants/:id/discover`) to capture the live `CapabilityStatement` and detect capability drift against prior snapshots.
   3. Run the audited **Backend Token Check** (`POST /tenants/:id/backend-token-check`) and review aggregate readiness evidence (`disabled` / `degraded` / `blocked` / `healthy`, required Bulk resource coverage, and 24h FHIR 401/403/429 failure counts).
3. **Operate Bulk FHIR `$export` Jobs & Triage Ingest Runs Without PHI Exposure**
   1. Trigger a manual system export (`POST /tenants/:id/bulk-exports`) or verify recurring schedules.
   2. Select any ingest run to inspect **`IngestRunSummary`** — displays run timing, context/EDW/error counts, linked Bulk job IDs, and recommended next actions with **zero raw metadata or FHIR payload blobs** (Phase B7).
   3. To abort a stalled `accepted` or `in_progress` Bulk job, click **Cancel** and supply a mandatory rationale inside the Tier-1 **`AdminActionGuard`** (logged as `ehr_bulk_cancel`).
   4. For failed NDJSON files, invoke API replay (`POST /tenants/:id/bulk-imports` with `resumeFailedOnly: true`) per `docs/superpowers/runbooks/ehr-bulk-replay-dead-letter.md`.
4. **Ingest HL7v2 Surveillance Feeds & Run Offline Conformance Validators (`/admin/ops/conformance`)**
   1. To test live inpatient vitals ingestion, submit an HL7v2 message via the **Clinical Interop** HL7v2 tool (posts `{ message }` to `POST /api/v1/surveillance/hl7`).
   2. Run all four offline-by-default conformance gates from the CLI and confirm `0 errors, 0 warnings`:
      ```bash
      ./scripts/fhir-validate.sh
      ./scripts/deqm-validate.sh
      ./scripts/qrda-validate.sh
      ./scripts/qpp-validate.sh
      ```
5. **Verify Vendor-Specific SuperNote FHIR Write-Back `[SUPERNOTE BRANCH · PENDING MERGE]`**
   1. Confirm SMART v2 clinician user-context write scopes (`patient/DocumentReference.crus`, `patient/Condition.crus`) are provisioned for the target tenant.
   2. Validate vendor adapter behavior: **Epic** receives base64 `text/plain` + crosswalked `Encounter`; **Oracle Health** receives `docStatus: "final"` + strict LOINC-only coding + full ISO-8601 TZ `context.period.end`; **HAPI** receives the full 8-resource `POST /` Transaction Bundle (`rqg-1` compliant).

- **Boundaries & Escalation:** Never store raw EHR client secrets, private keys, or live patient tokens in git or `audit_log`; store secrets via environment/secret-reference strategy (`environment-separation.md`). Escalate OIDC/user-permission changes to `super_admin` (HOWTO 9).

---

## HOWTO 8 — Platform / DevOps / SRE Administrator (RBAC: `admin` · Lens: `platform`)

- **Backend Permissions:** `admin:system-health`, `admin:etl`, `admin:ehr` + Linux host / systemd / Docker access
- **Primary Workspaces:** Runtime & Workers (`/admin/ops/runtime`), Warehouse & Pipelines (`/admin/platform/warehouse`), Search & OMOP (`/admin/platform/search-omop`), Alerting & Runbooks (`/admin/ops/alerts`), Platform & Release Info (`/admin/ops/release`)

### Step-by-Step Workflows

1. **Monitor Core Services, Sidecars & All 17 BullMQ Workers (`/admin/ops/runtime`)**
   1. Open **`Admin` → `Platform` Lens → `Runtime & Workers`** (or Abby **`/health`**).
   2. Verify status of host systemd units (`medgnosis-api`, `medgnosis-worker`, `medgnosis-cdc`, `medgnosis-auto-deploy`), Docker containers (`medgnosis-solr`, `medgnosis-santempi`, `medgnosis-santedb-arr`, `medgnosis-santedb-db`), and the Aetheris Python sidecar (`:8010`).
   3. Inspect Redis alert pub/sub counts, all **17 BullMQ worker queues**, failed-job counts, and repeatable `nightly-scheduler` next-run / latest-completed timestamps.
2. **Operate Warehouse ETL, Migrations & Solr CDC Parity (`/admin/platform/warehouse`, `/search-omop`)**
   1. In **`Warehouse & Pipelines`** (or Abby **`/etl`**), check `phm_edw`, `phm_star` materialized views, and `phm_rt` status; click **Run ETL** to trigger an async BullMQ warehouse refresh (`etl-pipeline`).
   2. Verify production migration parity from the host shell using the safe env parser (never shell-source `.env.production`):
      ```bash
      npm run release:migrations -- --env-file .env.production
      ```
   3. Open **`Search & OMOP CDM`** to verify Apache Solr `search` and `clinical` core health and confirm `medgnosis-cdc` is synced with zero dead-letter backlog.
3. **Operate Local GPU MedGemma 2 / Ollama & Aetheris Python Sidecar**
   1. Verify GPU VRAM allocation (`nvidia-smi`), confirm `medgemma2:latest` is loaded in Ollama (`http://127.0.0.1:11434`), and confirm the Aetheris FastAPI sidecar responds on `http://127.0.0.1:8010`.
   2. Run the Aetheris Python Layer 4 regression suite (`cd aetheris/aegis-clinical-engine && pytest` — must pass `15/15`).
4. **Execute Safe Worktree Development, Full Release Gates & Deployments**
   1. **NEVER edit `.ts/.tsx/.css/.html` files inside `/home/smudoshi/Github/Medgnosis`** — `medgnosis-auto-deploy` rebuilds and restarts production within 60 seconds regardless of branch. Create an isolated worktree (`git worktree add ../Medgnosis-<task> -b feat/<task>`).
   2. Before any merge to `main`, execute the full non-cached release gate inside the worktree:
      ```bash
      npm run verify:release
      npm run test:e2e:release --workspace=apps/web
      git diff --check
      ```
   3. Merge cleanly into `main`, verify `/health` (`200`), verify all systemd units (`systemctl status medgnosis-api medgnosis-worker medgnosis-cdc`), and follow `docs/superpowers/runbooks/deployment-runbooks.md` if rollback is ever required.
5. **Operate PHI-Safe Alert Webhooks & Watchdog Timers (`/admin/ops/alerts`)**
   1. Configure `EHR_SYNC_ALERTING_ENABLED=true`, `EHR_SYNC_ALERT_WEBHOOK_URL`, and `EHR_SYNC_ALERT_WEBHOOK_SECRET` (for HMAC payload signing), then click **Dispatch Snapshot** to test PHI-safe aggregate alert delivery.
   2. Verify the SanteMPI audit watchdog timer runs every 15 minutes (`systemctl status santempi-audit-watchdog.timer`).

- **Boundaries & Escalation:** Never delete Redis keys (such as stale repeat keys or shared-host queues, open item C7) or run drop migrations without explicit owner approval. Never modify protected auth code without explicit authorization.

---

## HOWTO 9 — Security Officer & Super Admin (RBAC: `super_admin` · Lens: `security`)

- **Backend Permissions:** Full global super-set (`admin:*`, `admin:roles`, `admin:auth-providers`, `admin:ai-providers`, `patients:read`, `patients:write`)
- **Primary Workspaces:** Users, RBAC & Auth (`/admin/platform/access`), AI, DSI & CDS Burden (`/admin/clinical/ai-cds`), HIPAA Audit Explorer (`/admin/ops/audit`), Search & OMOP (`/admin/platform/search-omop`), Platform & Release Info (`/admin/ops/release`)

### Step-by-Step Workflows

1. **Govern Enterprise Users, Invites, Roles & Active Sessions (`/admin/platform/access`)**
   1. Open **`Admin` → `Security` Lens → `Users, RBAC & Auth`** (or Abby **`/users`**).
   2. Create new accounts exclusively via **tokenized invites** (selecting target `org_id` and role: `provider`, `care_coordinator`, `analyst`, `admin`, or `super_admin`), and resend or revoke pending invites cleanly.
   3. Audit role assignments against the 5-role backend matrix (`permissions.ts`) — verifying analysts lack `patients:write` and normal admins remain strictly org-scoped and blocked from creating or mutating `super_admin` users.
   4. Monitor TOTP MFA enrollment and immediately **Revoke Sessions** for departed or compromised accounts.
2. **Manage Authentik OIDC Federation & Production Auth Exposure (`super_admin`-Only)**
   1. In **`Users, RBAC & Auth` → Auth Providers**, configure Authentik OIDC issuer URLs, client credentials, and JIT group-to-role reconciliation mappings (confirming denied groups and inactive mapped accounts are rejected).
   2. Click **Test Provider** to generate PHI-free last-test connectivity evidence (surfaced in Runtime Health).
   3. Confirm production environment locks: `PUBLIC_REGISTRATION_ENABLED=false`, `PUBLIC_REGISTRATION_ALLOW_PRODUCTION=false`, demo quick-fill suppressed, Helmet CSP/HSTS active, and Swagger unconditionally disabled.
3. **Enforce Clinical AI Privacy & Cloud-AI BAA Governance (`/admin/clinical/ai-cds`)**
   1. Open **`AI, DSI & CDS Burden`** to manage runtime AI provider overrides (`ai_provider_settings`, migration `094`).
   2. Verify production inference defaults to local GPU **`ollama` (`medgemma2`)** for zero cloud PHI egress.
   3. Before enabling any cloud provider (`gemini`, `openai`, `anthropic`) in full PHI mode, confirm a legally executed HIPAA Business Associate Agreement is on file and flip the exact corresponding env flag (`GEMINI_BAA_SIGNED`, `OPENAI_BAA_SIGNED`, or `ANTHROPIC_BAA_SIGNED`). Verify that without a signed BAA, cloud providers strictly enforce `phiMode = 'deidentified'`, keep Google Search grounding OFF, and return **`HTTP 412`** on cloud STT/TTS.
4. **Conduct Global Forensic HIPAA Auditing & Govern De-Identified OMOP Extracts (`/admin/ops/audit`, `/search-omop`)**
   1. Open **`HIPAA Audit Explorer`** (or Abby **`/audit`**). As `super_admin`, you hold global cross-org visibility including system/worker audit events (such as `ehr_bulk_cancel`, `cockpit_gate_veto`, `supernote_fhir_submit`, and OIDC/MFA failures).
   2. Filter by actor, org, action category, or time window; inspect detail records to confirm **zero PHI leakage** (aggregate flags/counts only); export compliance reports.
   3. Supervise bounded, de-identified **OMOP v5.4 research cohort extracts** in **`Search & OMOP CDM`** (verifying audit rows record only criterion counts and row totals, never raw condition codes).
5. **Track Enterprise Security & Compliance Blockers (`/admin/ops/release`)**
   1. Review **`Platform & Release Info`** alongside `docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md` to track HIPAA/BAA legal package sign-off, provider-identity binding policy (`app_users.provider_id`), `AETHERIS_DEMO_ARCHETYPES=false` clinical cutover, 345 GB warehouse backup/restore drills, and remaining major-version `npm audit` upgrade windows.

- **Boundaries & Escalation:** Preserve the protected authentication contract (`.claude/rules/auth-system.md`), never share `super_admin` credentials (`admin@acumenus.net`), and enforce dual-person review on any production auth-provider or BAA flag change.

---

# PART VI — Reference Appendices & Operational Quick-Cards

## Appendix A — Comprehensive Clinical, Interoperability & Regulatory Glossary

| Term / Acronym | Definition in Medgnosis Context |
| :--- | :--- |
| **Abby 2.0** | Medgnosis's strictly clinician-only, back-of-house multimodal agentic **Harness** (context hydration, 5 tool families / 25 actions, 17 slash commands, BAA PHI gate, deterministic fallback) — invisible to patients |
| **Aetheris** | Medgnosis's multi-technology **EBM Engine** combining 13 deterministic calculators, velocity/silent-drift detection, de-obfuscation, local GPU MedGemma 2 synthesis, Layer 4 hard drug-safety vetoes, and adaptive HFE surfaces |
| **AHIMA LHR** | American Health Information Management Association **Legal Health Record** governance — mandates licensed clinician review and explicit attestation before AI-assisted prose enters the permanent chart |
| **`AIAST`** | HL7 AI Transparency on FHIR `meta.security` code (`v3-ObservationValue`) conditionally tagging documents containing Layer 4-verified AI prose |
| **AMP T-14** | Anticipatory Management Program — proactive care-gap outreach initiated 14 days prior to a scheduled clinic appointment |
| **APSO** | *Assessment, Plan, Subjective, Objective* — decision-first note hierarchy preferred by 84% of clinicians over legacy 1968 SOAP |
| **ATNA ARR** | IHE Audit Trail and Node Authentication Audit Record Repository (`medgnosis-santedb-arr`) logging SanteMPI identity operations |
| **BAA** | HIPAA Business Associate Agreement — legally required before transmitting identifiable PHI to cloud AI vendors (`*_BAA_SIGNED`) |
| **CDS Hooks 2.0.1** | HL7 standard for EHR workflow-triggered decision support (`patient-view`, `order-select`, `order-sign`, `/feedback`) |
| **CHA₂DS₂-VASc** | Deterministic stroke-risk score (0–9) in atrial fibrillation driving anticoagulation gap surveillance in `Close-the-Loop` |
| **CKD-EPI 2021** | Race-free creatinine-based equation for estimated glomerular filtration rate (`calcCkdEpi2021`) |
| **CKM Syndrome** | AHA Cardiovascular-Kidney-Metabolic Syndrome staging (Stages 0–4) unifying cardiac, renal, and metabolic risk |
| **CMS-0057-F** | CMS Interoperability and Prior Authorization Final Rule mandating four FHIR APIs by January 1, 2027 (CRD/DTR/PAS) |
| **CMS-HCC V28** | CMS Hierarchical Condition Categories Model V28 (100% phased in PY2026) governing Medicare Advantage / ACO RAF risk adjustment |
| **CPG-on-FHIR 2.0.0** | HL7 Clinical Practice Guidelines on FHIR IG defining computable `GuidanceResponse`, `RequestGroup`, and GRADE provenance |
| **Da Vinci DEQM 5.0.0** | HL7 Data Exchange for Quality Measures STU5 defining FHIR `MeasureReport` and `$care-gaps` Gaps-in-Care Bundles |
| **DSI / HTI-1 / FAVES** | ONC/ASTP `45 CFR 170.315(b)(11)` Decision Support Interventions rule mandating 13 Evidence-Based / 31 Predictive source attributes (**Fair, Appropriate, Valid, Effective, Safe**) |
| **EMPI / SanteMPI** | Enterprise Master Patient Index — probabilistic cross-source patient matching sidecar (`:8099`) governed via `EMPI Stewardship` |
| **FDA §3060** | 21st Century Cures Act four-criterion statutory exemption defining Non-Device CDS (Criterion 4: independent HCP review of clinical basis) |
| **FIB-4** | Fibrosis-4 non-invasive hepatic fibrosis index (`calcFib4`: Age, AST, ALT, platelets) for MASLD/NAFLD staging |
| **HFE** | Human Factors Engineering (ONC SAFER 2025 / NISTIR 7804 / IEC 62366-1) — cognitive ergonomics, adaptive neomorphism, zero raw JSON |
| **KDIGO 2024** | Kidney Disease: Improving Global Outcomes heat-map staging (`G1–G5` × `A1–A3`) for CKD progression and therapy selection |
| **Layer 4 Safety Gate** | Aetheris's non-bypassable server-side verification gate (`HTTP 422`) enforcing allergy, renal eGFR, K⁺, NSAID, and prose-contradiction vetoes |
| **MASLD** | Metabolic Dysfunction-Associated Steatotic Liver Disease (ICD-10 `K76.0`) |
| **MedGemma 2** | Open medical foundation model running locally on GPU Ollama / Aetheris sidecar for zero-PHI-egress grounded clinical synthesis |
| **MEWS / NEWS2** | Modified Early Warning Score / National Early Warning Score 2 for inpatient acute deterioration surveillance |
| **MTM** | Medication Therapy Management — pharmacist-led polypharmacy optimization (`Anticipatory Care`) |
| **OMOP CDM v5.4** | Observational Medical Outcomes Partnership Common Data Model used for bounded, de-identified research cohort exports |
| **PREVENT** | AHA Predicting Risk of cardiovascular disease EVENTs equations (Khan et al., *Circulation* 2024; Medgnosis currently labels its heuristic transparently pending A10) |
| **QI-Core 7.0.2 / US Core 7.0.0** | HL7 US-Realm FHIR R4 clinical and quality implementation profiles validated at `0 errors / 0 warnings` in Medgnosis CI |
| **QRDA Cat I / III & QPP JSON** | CMS legacy CDA XML / JSON eCQM reporting formats validated structurally via `./scripts/qrda-validate.sh` and `qpp-validate.sh` |
| **SMART App Launch 2.2** | OAuth2/OIDC standard for EHR app launching and asymmetric `private_key_jwt` SMART Backend Services (`/.well-known/jwks.json`) |
| **SuperNote** | Medgnosis's decision-first APSO+EBM clinical synthesis workbench and Dual-Channel FHIR R4 write-back engine (`[SUPERNOTE BRANCH]`) |
| **Triple Whammy** | High-risk nephrotoxic medication triad of **NSAID + RAAS inhibitor (ACEi/ARB) + Diuretic**, flagged deterministically by Aetheris |
| **VSAC** | NLM Value Set Authority Center — authoritative source for Medgnosis's 1,545 staged clinical value sets (`$expand`/`$validate-code`) |
| **Z-ref (`computeZRef`)** | Dimensionless reference-band normalization allowing heterogeneous lab analytes to be overlaid on one multi-year organ chart |

---

## Appendix B — Master Route, API Endpoint & Keyboard Shortcut Cheat Sheet

| Surface | Key Routes / Endpoints | Shortcut / Access |
| :--- | :--- | :--- |
| **Tier 1 · Panel Command** | `/dashboard` → `GET /api/v1/cockpit/panel/command`, `POST /panel/delegate` | `D` or `P` · Drawer `S` |
| **Tier 2 · Patient Cockpit** | `/patients/:patientId` → `GET /api/v1/cockpit/patients/:id`, `POST /simulate`, `POST /commit-todo`, `POST /synthesis` | `P` · Hover-Agg `A` · Drawer `S` |
| **AI-Augmented SuperNote** | `/patients/:patientId/supernote` → `GET /api/v1/supernote/:id`, `POST /augment`, `POST /submit-fhir` `[SUPERNOTE BRANCH]` | From To-Do Drawer / Abby |
| **Abby 2.0 Harness** | Global Panel → `/api/v1/abby/{status,config/local,chat,chat/stream,tts,transcribe}` | `G` · 17 `/` slash commands |
| **Analytics & Clinical Ops** | `/measures`, `/bundles`, `/care-lists`, `/population-finder`, `/close-the-loop`, `/anticipatory`, `/surveillance`, `/cohorts`, `/data-quality`, `/coding`, `/alerts`, `/patients` | `Alt+1..5` · `Cmd+K` / `/` |
| **3-Pillar Admin Console** | `/admin` · `/admin/clinical/{terminologies,measures,knowledge,identity,ai-cds}` · `/admin/platform/{warehouse,interop,search-omop,access}` · `/admin/ops/{runtime,conformance,alerts,audit,release}` | Role-gated (`admin`, `super_admin`) |
| **Interoperability & Standards** | `/health`, `/cds-services`, `/cds-services/:id/feedback`, `/.well-known/jwks.json`, `/api/v1/fhir/*`, `/api/v1/ehr/*` | EHR / SMART / Bulk clients |
| **Display & Ergonomics** | Dark Obsidian ↔ Daylight Ceramic Alabaster · Collapse Left Rail · Close Drawers | `L` · `[` · `Escape` |

---

## Appendix C — Configuration, Feature Gates & Security Environment Reference

> **Source:** `apps/api/src/config.ts`

| Environment Variable | Default | Operational / Clinical Meaning |
| :--- | :--- | :--- |
| **`AETHERIS_DEMO_ARCHETYPES`** | `true` | Injects the 4 `SYN-AETH-*` archetypes into Panel Command. **Set `false` for clinical production deployments.** |
| **`AETHERIS_ENGINE_URL`** / **`_TIMEOUT_MS`** | `""` / `30000` | URL & timeout for local Python Aetheris GPU sidecar (`http://127.0.0.1:8010`) |
| **`OLLAMA_BASE_URL`** / **`OLLAMA_MODEL`** / **`ABBY_OLLAMA_MODEL`** | `http://localhost:11434` / `medgemma2` | Local GPU inference endpoint & default model (zero off-host PHI egress, `phiMode='full'`) |
| **`ANTHROPIC_BAA_SIGNED`** · **`GEMINI_BAA_SIGNED`** · **`OPENAI_BAA_SIGNED`** | `false` | Legal HIPAA BAA gate (`phiGate.ts`). When `false`, cloud providers drop to `deidentified` mode & cloud STT/TTS return `HTTP 412` |
| **`ABBY_GEMINI_SEARCH_GROUNDING`** | `false` | Controls default live Google Search grounding in Abby (kept OFF by default to prevent accidental PHI query egress) |
| **`SURVEILLANCE_ALLOW_SIMULATOR_TICK`** | `false` | Gates admin-only manual simulator advancement (`Advance stream`); always `409` on live HL7/FHIR feeds |
| **`PUBLIC_REGISTRATION_ENABLED`** · **`PUBLIC_REGISTRATION_ALLOW_PRODUCTION`** | `false` / `false` | Dual safety lock preventing accidental public self-registration in production |
| **`MPI_ENABLED`** · **`MPI_BASE_URL`** · **`MPI_AUTO_THRESHOLD`** · **`MPI_REVIEW_THRESHOLD`** | `false` / `0.9` / `0.6` | SanteMPI EMPI probabilistic matching sidecar and auto-link vs. steward-review score thresholds |
| **`SOLR_ENABLED`** · **`SOLR_URL`** · **`SOLR_SEARCH_CORE`** · **`SOLR_CLINICAL_CORE`** | `false` / `:8984` / `search` / `clinical` | Apache Solr query acceleration & `medgnosis-cdc` target cores |
| **`EHR_SYNC_ALERTING_ENABLED`** · **`EHR_SYNC_ALERT_WEBHOOK_URL`** · **`_SECRET`** · **`_NIGHTLY_ENABLED`** | `false` / `""` | PHI-safe aggregate EHR/system webhook alert routing and HMAC signing |

---

## Appendix D — Known Limitations, Active Roadmap (Phases D–G) & SuperNote Merge Checklist

### D.1 Open In-Code Engineering Items (`2026-12-20-medgnosis-functional-completion-plan.md`)
- **Clinical Math & Data Integrity:** **A10** (port published Khan et al. *Circulation* 2024 AHA PREVENT equations with golden-vector validation to replace current heuristic); **A11** (clinical sign-off on authoritative eGFR selection when computed CKD-EPI 2021 vs. lab-reported differs >30%); **A6 Indexes** (maintenance-window patient indexes on 195M-row `procedure_performed` & 14.7M-row `immunization` so screening history replaces `needs_history`).
- **Admin & Chart Parity:** **B8** (remaining Admin E2E contract tests across Warehouse, Access, EMPI merge, Alerting, Knowledge, AI-CDS); **B10** (classic `/patients/:id/classic` chart parity audit prior to deletion); **C7** (Redis hygiene — stale repeat keys, failed surveillance jobs, shared-host `mindlog-*` queues pending owner confirmation).
- **Phase D (Clinical Workflow Persistence):** **D1** persist cockpit dispositions (`app.cockpit_disposition`); **D2** care-gap close/defer UI actions; **D3** persistent care-team delegation worklist (`app.care_task`); **D4** surface all hydrated EHR resources (`Immunization`, `CarePlan`, `Goal`, `CareTeam`, `MedicationDispense`/`Administration`, `ServiceRequest`) in Patient Cockpit; **D5** Close-the-Loop outcome metrics UI; **D6** Cohort create/preview UI; **D7** finalized note amend/soft-delete; **D8** additional rule families (referral leakage, no-show, unresolved critical alert escalation); **D9** real nightly trend snapshots for Care Lists & Measures; **D10** Settings notification wiring & self-service password change.
- **Phases E–G (Ops, Conformance & Evidence Ledger):** `/health/deps` + fail-loud auto-deploy gates (E2–E3), per-route latency/error telemetry (E4), durable Redis audit outbox (E5), data retention policies (E7), expanded FHIR/QI-Core/DEQM/QRDA Cat I data-element fixtures & SMART Health IT CI regression (F1–F8), and typed evidence-backed `RoadmapLedger` replacing the static checklist (G1–G5).

### D.2 Required Merge Reconciliation Checklist (`feat/ai-augmented-supernote` → `main`)
1. **Renumber Migration `095` → `097`:** Move `095_supernote_fhir_submissions.sql` to **`097_supernote_fhir_submissions.sql`** (`main` already occupies `095_cockpit_problem_list_provenance.sql` and `096_drop_legacy_fhir_endpoint.sql`).
2. **Enforce Phase A Gates on SuperNote Routes:** Ensure `/api/v1/supernote/:patientId/{augment,submit-fhir,finalize}` enforce `requirePermission('patients:write')` (A3) and route any cloud LLM calls through `phiGate.ts` (A8).
3. **Align Docs with SQL-Only Measure Evaluator:** Update any SuperNote whitepaper / governance-rail text that references the retired CQL sidecar or QDM drift dossiers to reflect `main`'s 2026-12-20 SQL-only evaluator decision (B1).
4. **Preserve Phase A4 Honest EHR Delivery Labels:** Display `"Saved to Medgnosis LHR (not relayed to external EHR)"` when `deliveryStatus = 'staged_local_fhir'`, and `"Relayed to <Vendor> EHR"` only upon confirmed HTTP `201`/`200` delivery via `fhirClient.ts`.

### D.3 External-Blocked Enterprise Milestones (`docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md`)
- Production **Epic** & **Oracle Health** app credentials and interactive SMART user-context write-back certification.
- Official **Cypress v7.4.x CVU+** and **CMS QPP Sandbox** accounts for external regulatory submission validation.
- Executed cloud-AI **HIPAA BAAs** (if cloud PHI inference is desired beyond zero-egress local MedGemma 2) and enterprise HIPAA legal package.
- Provider identity binding policy (`app_users.provider_id`), `AETHERIS_DEMO_ARCHETYPES=false` clinical cutover, 345 GB warehouse backup/restore drill, live attribution/claims/ADT/HIE feeds, and remaining major-version `npm audit` upgrades.

---

## Appendix E — Companion Documentation & Operational Runbook Directory

| Document | Path | Role |
| :--- | :--- | :--- |
| **Deep Research Compendium (2026)** | [CDSS-RESEARCH-COMPENDIUM-2026.md](./CDSS-RESEARCH-COMPENDIUM-2026.md) | 10-section research foundation & Dec 2026 Medgnosis/Aetheris/Abby architectural baseline |
| **Master Knowledge Base** | [KNOWLEDGE_BASE.md](./KNOWLEDGE_BASE.md) | Architecture summary, auto-deploy rules, zero-loss preservation matrix, validation commands |
| **Functional Completion Plan (Active)** | [2026-12-20-medgnosis-functional-completion-plan.md](./superpowers/plans/2026-12-20-medgnosis-functional-completion-plan.md) | Active post-Aetheris engineering task ledger (Phases A–G) |
| **Current-State Index** | [current-state.md](./superpowers/current-state.md) | Active checkpoints, authority model, and links to all operational runbooks |
| **SuperNote Augmentation Monograph** | `docs/CDS-CLINICAL-RECORD-AUGMENTATION-SUPERNOTE-2026.md` *(on `feat/ai-augmented-supernote`)* | 4-pattern augmentation taxonomy, 8-resource FHIR R4 spec, Epic/Oracle vendor write matrix |
| **Role & Permission Matrix** | [role-permission-matrix.md](./superpowers/runbooks/role-permission-matrix.md) | Backend RBAC gates, permission matrix, and regression tests |
| **Deployment & Release Runbooks** | [deployment-runbooks.md](./superpowers/runbooks/deployment-runbooks.md) · [release-checklist.md](./superpowers/runbooks/release-checklist.md) · [validation-gates.md](./superpowers/runbooks/validation-gates.md) | Production deploy, rollback, migration recovery, Solr rebuild, worker restart, and release gates |
| **EHR Bulk, Sync Alerts & QRDA Runbooks** | [ehr-bulk-replay-dead-letter.md](./superpowers/runbooks/ehr-bulk-replay-dead-letter.md) · [ehr-sync-alerts-stale-data.md](./superpowers/runbooks/ehr-sync-alerts-stale-data.md) · [qrda-qpp-validation.md](./superpowers/runbooks/qrda-qpp-validation.md) | Bulk replay/tombstone ops, PHI-safe webhook incidents, and QRDA/QPP validator procedures |
| **Environment Separation & EMPI Guides** | [environment-separation.md](./superpowers/runbooks/environment-separation.md) · [EMPI-SANTEMPI-SETUP.md](./EMPI-SANTEMPI-SETUP.md) | Production secret-reference hygiene and SanteMPI / UDAP enrollment setup |
