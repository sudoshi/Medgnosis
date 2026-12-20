# AETHERIS // Clinical Intelligence Engine
## System Architecture & Phased Software Development Plan

> **Document Scope**: End-to-end backend architecture, clinical reasoning engine design, FHIR R4 / multi-source data pipeline, MedGemma 2 vs. deterministic rules governance, regulatory compliance (**FDA 21st Century Cures §3060 Non-Device CDS**), and a phase-by-phase software execution plan (Phases 0–6) engineered to power the **AETHERIS Two-Tier Clinical Decision De-Obfuscation Cockpit** (1,648-patient Population Command + Single-Patient Organ-Synthesis Drill-Down).
>
> **Deployment Parity Target**: Built **local-first on a single development workstation**, with strict hexagonal adapter parity for seamless promotion to **Google Cloud HIPAA VPC (Cloud Healthcare FHIR + Vertex AI MedGemma 2)** and **On-Premise / Air-Gapped Health System GPU Clusters (vLLM / Triton)**.

---

## Table of Contents

1. [The Core Architectural Decision: Rules Engine vs. MedGemma 2](#1-the-core-architectural-decision-rules-engine-vs-medgemma-2)
2. [4-Layer Neuro-Symbolic System Architecture](#2-4-layer-neuro-symbolic-system-architecture)
3. [Deployment Topology Parity: Workstation → Cloud HIPAA VPC → On-Prem Air-Gap](#3-deployment-topology-parity-workstation--cloud-hipaa-vpc--on-prem-air-gap)
4. [FHIR R4 & Multi-Source Transactional Data Acquisition](#4-fhir-r4--multi-source-transactional-data-acquisition)
5. [Canonical Clinical State Graph & Persistence Schemas](#5-canonical-clinical-state-graph--persistence-schemas)
6. [Solving the "Unmanageable Rules Engine" Problem: The Living Guideline Platform](#6-solving-the-unmanageable-rules-engine-problem-the-living-guideline-platform)
7. [MedGemma 2 Model Sizing, Tool-Calling & Deterministic Verification Gate](#7-medgemma-2-model-sizing-tool-calling--deterministic-verification-gate)
8. [Backend API Contract for the AETHERIS Two-Tier Frontend](#8-backend-api-contract-for-the-aetheris-two-tier-frontend)
9. [Regulatory Posture (FDA §3060 Non-Device CDS), Security & Clinical Safety](#9-regulatory-posture-fda-3060-non-device-cds-security--clinical-safety)
10. [Hardware Sizing, Latency SLAs & Unit Cost Model](#10-hardware-sizing-latency-slas--unit-cost-model)
11. [Phased Software Development Plan & Execution Checklists (Phases 0–6)](#11-phased-software-development-plan--execution-checklists-phases-06)

---

## 1. The Core Architectural Decision: Rules Engine vs. MedGemma 2

A primary care de-obfuscation engine that synthesizes **chronic disease guidelines** (KDIGO, ADA, AHA/ACC, AASLD, ACC/AHA AFib/HF, ATA), **general & specific prevention** (USPSTF, ACIP), **longitudinal physiological velocity**, and **multi-organ drug safety** faces a classic architectural trap:

### 1.1 Why Neither Pure Rules Nor Pure MedGemma 2 Works Alone

| Dimension | Pure Rules Engine (Drools / Hard-Coded IF-THEN) | Pure Generative LLM (MedGemma 2 for Everything) | **AETHERIS 4-Layer Neuro-Symbolic Engine (Recommended)** |
| :--- | :--- | :--- | :--- |
| **Biochemical Math** (`CKD-EPI 2021`, `FIB-4`, `PREVENT™`, `eGFR slope`) | 100% exact & deterministic. | Unacceptable risk of arithmetic drift or stale equation recall. | **100% Deterministic Layer 2** (invoked natively by MedGemma 2 as verified tools). |
| **Hard Drug Safety** (`Metformin eGFR <45`, `Triple Whammy`, `Allergy`) | 100% exact & auditable. | Probabilistic—even a 0.5% miss rate on renal dosing caps is clinically unsafe. | **100% Deterministic Layer 2** backed by RxNorm + OpenFDA/FDB structured drug knowledge. |
| **Unstructured EHR Reality** (OTC Ibuprofen in intake note, pack-years in prose, outside ECG AFib PDF) | **Blind.** Fails silently on >40% of real-world de-obfuscation triggers. | **Superpower.** Excels at extracting clinical facts across messy prose & PDFs. | **Async MedGemma 2 E4B Extractor** outputs provenance-pinned structured facts (`doc_id + char_span`). |
| **Multi-Morbidity Differential & Nuance** (e.g., *Hypothyroidism causing LDL 184* vs. *Iron-Deficiency Anemia vs. CKD Anemia*) | Combinatorial explosion; rules tree becomes unmanageable (>15,000 brittle branches). | **Superpower.** Synthesizes cross-organ patterns & trade-offs natively. | **Grounded MedGemma 2 26B MoE (A4B)** constrained to verified facts + guideline RAG + Verification Gate. |
| **Guideline Maintenance Burden** (Annual ADA/ACIP/USPSTF/KDIGO updates) | Painful manual re-coding across monolithic rule trees. | Weights go stale; cannot guarantee exact guideline version date. | **Atomic Declarative CQL/YAML Modules + MedGemma 2 Authoring Co-Pilot** + Golden-Patient CI regression tests. |
| **Population-Scale Sweep** (`1,648` to `500,000` patients) | Sub-second CPU execution (`<450 ms` per PCP panel). | Prohibitive GPU latency & cost if run per-patient synchronously. | **Deterministic Layer 2 sweeps 1,648 pts in <450 ms**; MedGemma 2 runs selectively on changed notes, pre-visit huddle visits & high-velocity escalations. |
| **FDA §3060 Non-Device CDS Auditability** | High transparency & reproducibility. | Opaque "black-box" reasoning fails Criterion 4 unless grounded & verifiable. | **100% Provenance-Locked**: every recommendation links to FHIR Resource IDs, exact lab/note spans, deterministic calculations, and cited society clauses. |

### 1.2 Explicit Responsibility Boundary Matrix

| Clinical Capability in AETHERIS | Owner Layer | Primary Technology | Verification Mechanism |
| :--- | :--- | :--- | :--- |
| Lab/Vital normalization (`Z_ref`, LOINC mapping, units) | **Layer 1 + 2** | Deterministic ETL + Terminology Service | UCUM unit check + range bounds test |
| Unstructured extraction (OTC NSAID, pack-years, FHx, outside ECG) | **Layer 1B (AI)** | **MedGemma 2 E4B** (async) | Exact `DocumentReference` span + confidence threshold + clinician confirmation badge |
| Longitudinal velocity (`eGFR slope`, `Hgb/MCV/RDW drift`, silent `Plt -25%`) | **Layer 2A (Det.)** | Pure Python/NumPy OLS & threshold library | Golden-patient mathematical unit tests (`±0.01` tolerance) |
| Clinical risk scores (`CKD-EPI 2021`, `FIB-4`, `PREVENT™`, `KDIGO`, `CHA₂DS₂-VASc`) | **Layer 2A (Det.)** | Pure versioned calculator library | Cross-verified against published AHA/KDIGO reference test vectors |
| Active harm detection (`Triple Whammy`, `Metformin eGFR <45`, `DOAC CrCl`, `K⁺ ≥5.2`) | **Layer 2B (Det.)** | RxNorm class graph + FDA renal dosing table | Zero-override deterministic safety gate |
| Preventive & Chronic Guideline Eligibility (USPSTF, ACIP, KDIGO, ADA, AASLD) | **Layer 2C (Det.)** | Atomic HL7 **CQL** / FHIR `PlanDefinition` modules | Automated CI regression suite across synthetic patient fixtures |
| Population Command Roll-Up (1,648-pt Leverage Score, Chart-Truth Ghost Bars, Coverage Radar) | **Layer 2D (Det.)** | TimescaleDB / DuckDB / SQL materialized views | Deterministic, sub-second refresh on FHIR/event delta |
| What-If Therapy Numerical Projections (`LDL -43%`, `uACR -36%`, `PREVENT ARR`) | **Layer 2A (Det.)** | Parameterized evidence effect-size engine (RCT meta-analysis table) | Physiological clamping + K⁺/renal safety check |
| Ranked Cross-Organ Differential Diagnosis & Etiologic Synthesis | **Layer 3 (AI)** | **MedGemma 2 26B MoE (A4B)** w/ tool calling + Guideline RAG | **Layer 4 Verification Gate** (numeric & provenance match check) |
| Multi-Morbidity Conflict & Trade-Off Counseling (e.g., defer statin until TSH treated) | **Layer 3 (AI)** | **MedGemma 2 26B MoE (A4B)** | Layer 4 safety check + explicit guideline citation check |
| Clinician-Ready Encounter A&P Note & Plain-Language Patient AVS | **Layer 3 (AI)** | **MedGemma 2 26B MoE (A4B)** (or E4B on low-VRAM workstation) | Grounded strictly to staged actions; zero unmentioned meds/labs allowed |
| Guideline Maintenance Acceleration (Drafting CQL updates from new society PDFs) | **Offline Tooling** | **MedGemma 2 26B** Co-Pilot → Human SME PR | Dual Physician/PharmD sign-off + 100% golden-test pass required |

---

## 2. 4-Layer Neuro-Symbolic System Architecture

```mermaid
flowchart TD
    subgraph SOURCES["EXTERNAL TRANSACTIONAL SYSTEMS (EHR & HIE)"]
        EHR["Host EHRs: Epic · Oracle Health · Athenahealth\n(SMART on FHIR R4 · Bulk FHIR $export · CDS Hooks)"]
        PBM["Pharmacy / PBM\n(Surescripts Med History · OTC Intake)"]
        HIE["HIE / Outside Records\n(TEFCA · Carequality · ADT · LabCorp/Quest)"]
    end

    subgraph L1["LAYER 1 · INGESTION, TERMINOLOGY & ASYNC EXTRACTION"]
        ING["FHIR Acquisition Gateway\n(On-Demand Launch + Bulk Delta Poller + Event Bus)"]
        TERM["Canonical Terminology Normalizer\n(LOINC · RxNorm · SNOMED CT · ICD-10 · CVX · UCUM)"]
        EXT["Async Unstructured Extractor\n(MedGemma 2 E4B · Note Span Provenance)"]
        STORE[("Clinical State Store\nPostgreSQL + TimescaleDB + pgvector\n+ Local/Managed FHIR Cache")]
    end

    subgraph L2["LAYER 2 · DETERMINISTIC CLINICAL SCIENCE & CQL CORE"]
        CALC["Physiological Math & Velocity Engine\n(CKD-EPI · FIB-4 · PREVENT · KDIGO · Z_ref · Slopes)"]
        SAFE["Hard Drug-Organ Safety Engine\n(RxNorm Class Graph · Renal Caps · Triple Whammy · Allergies)"]
        CQL["Atomic Declarative Guideline Runtime\n(Versioned HL7 CQL / PlanDefinition Modules)"]
        POP["Population Leverage & De-Obfuscation Aggregator\n(1,648+ Panel Roll-Up in <450 ms)"]
    end

    subgraph L3["LAYER 3 · GROUNDED MEDGEMMA 2 CLINICAL COGNITION"]
        RAG["Versioned Evidence Knowledge Base\n(USPSTF · KDIGO · ADA · AHA · AASLD · ACIP)"]
        MG2["MedGemma 2 26B MoE (A4B) Orchestrator\n(Native Tool Calling · 256K Context · DDx · A&P · AVS)"]
    end

    subgraph L4["LAYER 4 · VERIFICATION GATE, AUDIT & EHR WRITE-BACK"]
        GATE["Deterministic Clinical Verification Gate\n(Numeric Match · Citation Check · Drug/Allergy Veto)"]
        AUDIT[("Immutable Provenance & HIPAA Audit Ledger")]
        API["AETHERIS Clinical API (FastAPI · REST + SSE)"]
        WRITE["Host EHR Staging & Write-Back Adapter\n(SMART FHIR R4 Staging · CDS Hooks · Pended Orders)"]
    end

    UI["AETHERIS Two-Tier Frontend\n(Panel Command 1,648 ↔ 4-Archetype Organ Cockpit)"]

    EHR & PBM & HIE --> ING
    ING --> TERM --> STORE
    ING -->|"Unstructured Notes & PDFs"| EXT -->|"Candidate Facts + Spans"| STORE
    STORE --> CALC & SAFE & CQL
    CALC & SAFE & CQL --> POP
    CALC & SAFE & CQL -->|"Verified Clinical State Graph"| MG2
    RAG --> MG2
    MG2 <-->|"Native Tool Calls"| CALC & SAFE
    MG2 --> GATE
    CALC & SAFE & POP --> GATE
    GATE --> AUDIT
    GATE --> API
    API <--> UI
    UI -->|"1-Gesture To-Do Commit"| WRITE --> EHR
```

### 2.1 Why This Solves Every Frontend Requirement Seamlessly
- **Sub-200 ms Hover-Aggregation**: All 30-month analyte arrays, $Z_{\text{ref}}$ scores, derived indices (`FIB-4`, `eGFR slope`, `KDIGO`, `PREVENT`), and pre-computed ranked differentials are cached per patient snapshot inside the Clinical State Graph and served in a single payload on chart open—so hovering an organ panel in the UI is **0 ms network latency**.
- **Sub-Second Population Roll-Up**: Layer 2 continuously materializes every empaneled patient's **Clinical Leverage Score**, **Unlisted Condition Flags**, **Active Harm Cluster Membership**, and **Dual-Ring Coverage Status** into indexed PostgreSQL/TimescaleDB tables whenever a lab (`Observation`), med (`MedicationRequest`), or note arrives—so opening **Panel Command (1,648 patients)** returns in **< 120 ms**.
- **Zero-Wait Pre-Visit Intelligence**: A nightly **Pre-Visit Hydrator Job** runs MedGemma 2 26B synthesis for tomorrow's 18 scheduled visits (plus any newly triggered async safety escalations like Elena Morales's `K⁺ 5.4`), warming the verified cache hours before the 8:00 AM clinic huddle!

---

## 3. Deployment Topology Parity: Workstation → Cloud HIPAA VPC → On-Prem Air-Gap

Because development begins on a **single developer workstation** while production must support **both Cloud-Native HIPAA VPC and On-Premise Air-Gapped Health System clusters**, every external dependency is strictly isolated behind a Python Hexagonal Port (`interfaces/`). Switching environments changes **zero clinical reasoning code**—only environment variables and infrastructure manifests.

| Hexagonal Port | Stage 0: Single Dev Workstation (Day 1) | Stage 1: Cloud-Native HIPAA VPC (GCP) | Stage 2: On-Premise / Air-Gapped Hospital |
| :--- | :--- | :--- | :--- |
| **FHIR R4 Repository** | Local **HAPI FHIR R4** container (Synthea + 4 curated archetypes + 1,648 synthetic panel) | **Google Cloud Healthcare API (FHIR R4 Store)** w/ BAA & CMEK | Hospital **HAPI FHIR / Smile CDR / InterSystems IRIS** inside DMZ |
| **Clinical State + Time-Series + Vector DB** | Single **PostgreSQL 17** container w/ `timescaledb` + `pgvector` extensions | **Cloud SQL / AlloyDB for PostgreSQL** (HA, Private Service Connect, CMEK) | On-Prem **PostgreSQL 17 HA Cluster** (Patroni + `timescaledb` + `pgvector`) |
| **Event Bus & Async Queue** | **Redis 7 Streams** (or **NATS JetStream**) single container | **Cloud Pub/Sub** + Memorystore Redis | On-Prem **NATS JetStream** or **Kafka** + Redis Sentinel |
| **MedGemma 2 Inference Gateway** *(OpenAI-compatible `/v1/chat/completions` + tool calling)* | **Local MLX / Ollama / llama.cpp / vLLM**: `MedGemma 2 E4B` (4–5 GB Q4/Q8) + optional `MedGemma 2 26B MoE` (Q4 ~16 GB on ≥32 GB Mac / 24 GB GPU) | **Vertex AI Private Endpoint (Model Garden)** serving `MedGemma 2 E4B` (g2-L4) & `MedGemma 2 26B MoE` (a3-H100 / a2-A100), zero data retention | **Self-Hosted vLLM / NVIDIA Triton TensorRT-LLM** on local GPU nodes (1× L4/RTX 4090 for E4B; 1× A100/H100 80GB for 26B MoE bf16), 100% air-gapped |
| **Terminology Server** | Local **Ontoserver / HAPI Terminology** seeded w/ LOINC, RxNorm, SNOMED, ICD-10, CVX | Managed Terminology Microservice (Cloud Run / GKE Private) | Air-gapped local **Ontoserver / Snowstorm** container (quarterly offline bundle refresh) |
| **Secrets & Identity** | `.env.local` + local SMART Auth Mock Server | **Cloud KMS / Secret Manager** + SMART OAuth2 / OIDC | **HashiCorp Vault** + Hospital Active Directory / Okta SMART OAuth2 |
| **Observability** | Local OpenTelemetry + Grafana/Loki Docker profile | Cloud Logging / Trace + PHI-redacted OpenTelemetry | Self-hosted OpenTelemetry + Prometheus + Splunk/ELK (HIPAA-scrubbed) |

> **Workstation Ergonomics Guarantee**: A developer runs `docker compose --profile dev up` on a single MacBook Pro (32–64 GB Apple Silicon) or Linux workstation (24 GB+ NVIDIA GPU) and immediately gets the **entire live production pipeline**—HAPI FHIR R4, PostgreSQL/TimescaleDB/pgvector, Redis Streams, CQL Engine, local MedGemma 2 inference, FastAPI backend, and the AETHERIS frontend—with **zero cloud accounts and zero real PHI**.

---

## 4. FHIR R4 & Multi-Source Transactional Data Acquisition

### 4.1 Dual Acquisition Modes: Point-of-Care SMART Launch vs. Population Bulk Sync

```mermaid
sequenceDiagram
    autonumber
    participant Clinician as Clinician (Host EHR)
    participant Aetheris as AETHERIS Cockpit + API
    participant Cache as Clinical State Store
    participant FHIR as Host EHR FHIR R4 / HIE
    participant Det as Layer 2 Deterministic Engine
    participant MG2 as MedGemma 2 + Verifier

    Note over Clinician,MG2: PATH A · POINT-OF-CARE SMART ON FHIR LAUNCH (< 2.0s Target)
    Clinician->>Aetheris: Launch AETHERIS inside EHR Chart (OAuth2 PKCE + Patient Context)
    Aetheris->>Cache: Check Clinical State Snapshot (ETag / last_updated)
    alt Cache Warm (Pre-Hydrated Overnight or < 15 min old)
        Cache-->>Aetheris: Return Verified State Graph + Differentials (~80 ms)
        Aetheris-->>Clinician: Render Complete Organ Cockpit Immediately
        Aetheris->>FHIR: Background Delta Fetch (_lastUpdated > watermark)
    else Cache Cold (First Encounter / Unscheduled Walk-In)
        Aetheris->>FHIR: Parallel Async FHIR R4 Fetch (Patient, Obs[labs+vitals], Condition, MedReq, Imm, DocRef)
        FHIR-->>Aetheris: Raw FHIR R4 Bundles (~650 ms)
        Aetheris->>Det: Normalize LOINC/RxNorm + Compute Math/Slopes/Safety/CQL (~90 ms)
        Det-->>Aetheris: Deterministic Labs, Sparklines, Unlisted Dx & Alerts Ready (~850 ms)
        Aetheris-->>Clinician: Stream Immediate Deterministic View (SSE Frame 1)
        Aetheris->>MG2: Grounded Differential + A&P Synthesis w/ Tool Calling (~1.2s)
        MG2-->>Aetheris: Verified DDx + AVS -> Stream SSE Frame 2
    end

    Note over Clinician,MG2: PATH B · ASYNCHRONOUS POPULATION BULK SYNC (Nightly + Incremental Events)
    Aetheris->>FHIR: Group/{panelId}/$export (Bulk FHIR NDJSON · _since=last_sync)
    FHIR-->>Aetheris: Bulk NDJSON + ADT/ORU Lab Feeds + Surescripts PBM Fills
    Aetheris->>Det: Incremental Panel Re-Evaluation (1,648 pts in < 450 ms)
    Aetheris->>MG2: Async MedGemma 2 E4B Extraction on New Notes ONLY + Pre-Hydrate Tomorrow's 18 Visits
```

### 4.2 Exact FHIR R4 Resource Acquisition Matrix (USCDI v4 / US Core 6.1+)

| Clinical Domain | FHIR R4 Resource & Query Pattern | Canonical Coding System | Normalization & De-Obfuscation Handling |
| :--- | :--- | :--- | :--- |
| **Demographics & Panel** | `Patient/{id}`, `Group/{panelId}` | HL7 Admin Gender, OMB | Computes exact age, sex-specific lab ULNs (e.g., Hgb 13.5M vs 12.0F; HDL 40M vs 50F), and age-horizon triggers (AAA at 65, PCV21/Shingrix at 50). |
| **Longitudinal Labs (36 mo)** | `Observation?category=laboratory&date=ge{T-36m}` | **LOINC** + **UCUM** | Converts units deterministically (`µmol/L → mg/dL`, `mmol/L → mg/dL`); deduplicates outside HIE vs. local duplicates by timestamp + value hash; maps to 4 organ clusters. |
| **Longitudinal Vitals (36 mo)** | `Observation?category=vital-signs&date=ge{T-36m}` | **LOINC** (`85354-9` BP, `29463-7` Wt, `39156-5` BMI, `8280-0` Waist) | Separates Clinic BP vs. Home Self-Measured BP (`85354-9` + provenance/device); computes 14-day home mean & 30-month BP/weight slopes. |
| **Active & Historical Conditions** | `Condition?clinical-status=active,recurrence` | **ICD-10-CM** & **SNOMED CT** | Forms the **"Documented in Host EHR"** baseline against which Layer 2 detects **Unlisted / Obfuscated Conditions**. |
| **Medications & PBM Fills** | `MedicationRequest`, `MedicationStatement`, `MedicationDispense` (+ Surescripts PBM) | **RxNorm** (`SCD`/`SBD` → Ingredient `IN` + ATC/EPC Class) | Normalizes brand/generic to active ingredient + daily dose mg; calculates **PDC adherence** from dispenses; merges **MedGemma 2 E4B extracted OTC meds** (`Ibuprofen`, `Naproxen`) tagged `source=unstructured_note`. |
| **Allergies & Intolerances** | `AllergyIntolerance?clinical-status=active` | **RxNorm** / **SNOMED CT** | Differentiates true IgE anaphylaxis vs. class intolerance (e.g., `Lisinopril dry cough` → blocks ACEi, permits ARB `Losartan`). |
| **Immunizations & Screenings** | `Immunization`, `Procedure`, `DiagnosticReport` (Colonoscopy, Mammogram, LDCT, Pap, Echo, FibroScan) | **CVX**, **CPT**, **LOINC** | Checks completion intervals (`Colonoscopy ≤10 yrs`, `FIT ≤1 yr`, `Mammogram ≤2 yrs`, `Tdap ≤10 yrs`); flags **red-flag upgrades** (routine FIT → diagnostic colonoscopy). |
| **Unstructured Notes & Outside PDFs** | `DocumentReference` (Progress, Intake RN, Discharge, Urgent Care ECG, Pathology, Radiology) | LOINC Document Ontology | Content-hashed (`sha256`); only **new/changed documents** enter the **MedGemma 2 E4B Extraction Queue**—preventing redundant GPU work! |

### 4.3 Multi-EHR Interoperability Adapter Strategy
Because Epic, Oracle Health (Cerner), and Athenahealth expose subtle real-world differences beyond base US Core R4, all vendor quirks live exclusively inside `adapters/ehr/{epic,oracle,athena}.py`:
- **Epic**: SMART Backend Services JWT for Bulk `$export`; `DiagnosticReport` + `DocumentReference` pagination handling; write-back via FHIR R4 `Condition`/`MedicationRequest`/`ServiceRequest` draft staging or Epic **Pended Orders / Order Composer** APIs; CDS Hooks `patient-view` & `order-select`.
- **Oracle Health (Cerner)**: Strict R4 search parameter guards (mandatory `patient` + `category` combos); `MedicationRequest` intent/status mapping; Millennium staging write-back + Open Developer Experience SMART launch.
- **Athenahealth**: Delta-sync webhook/subscription optimization; ambulatory chart-section mapping for intake social history & OTC meds; draft order / clinical encounter A&P write-back endpoints.
- **External Data Aggregators (TEFCA / Carequality / Surescripts)**: Normalized through a unified `ExternalClinicalRecordAdapter` that tags every outside resource with `origin_network` and runs deterministic temporal deduplication before merging into the Clinical State Store.

---

## 5. Canonical Clinical State Graph & Persistence Schemas

Rather than querying raw FHIR JSON repeatedly at UI render time, Layer 1+2 continuously maintains a clean, indexed **Canonical Clinical State Store** in PostgreSQL 17 (`timescaledb` + `pgvector`) that mirrors our frontend's exact conceptual model.

### 5.1 Core Relational & Time-Series Schema (PostgreSQL 17 + TimescaleDB)

```sql
-- 1. Empaneled Patient Registry & Panel Roll-Up Materialized Telemetry
CREATE TABLE patients (
    patient_id            UUID PRIMARY KEY,
    external_fhir_id      TEXT NOT NULL,
    ehr_source            TEXT NOT NULL,              -- 'epic' | 'oracle' | 'athena' | 'hapi_local'
    panel_provider_id     UUID NOT NULL,
    mrn                   TEXT NOT NULL,
    birth_date            DATE NOT NULL,
    sex_at_birth          CHAR(1) NOT NULL,           -- 'M' | 'F'
    next_visit_at         TIMESTAMPTZ,
    last_visit_at         TIMESTAMPTZ,
    fhir_watermark        TIMESTAMPTZ NOT NULL,
    state_hash            TEXT NOT NULL,              -- SHA-256 of canonical inputs for cache invalidation
    updated_at            TIMESTAMPTZ DEFAULT now()
);

-- 2. Normalized Longitudinal Observations (TimescaleDB Hypertable for Ultra-Fast Slopes & Sparklines)
CREATE TABLE clinical_observations (
    observed_at           TIMESTAMPTZ NOT NULL,
    patient_id            UUID NOT NULL REFERENCES patients(patient_id),
    canonical_code        TEXT NOT NULL,              -- Canonical LOINC (e.g., '98979-8' eGFR CKD-EPI 2021)
    analyte_key           TEXT NOT NULL,              -- 'egfr' | 'scr' | 'uacr' | 'hba1c' | 'sbp' | 'tsh' ...
    organ_panel           TEXT NOT NULL,              -- 'renal' | 'hepatic' | 'cardiometabolic' | 'hematology' | 'vitals'
    numeric_value         DOUBLE PRECISION NOT NULL,
    unit_ucum             TEXT NOT NULL,
    ref_low               DOUBLE PRECISION,
    ref_high              DOUBLE PRECISION,
    z_ref_score           DOUBLE PRECISION,           -- Pre-computed Z_ref for instant 0ms hover-aggregation
    source_fhir_ref       TEXT NOT NULL,              -- Provenance: 'Observation/obs-88412-egfr-6'
    provenance_origin     TEXT NOT NULL,              -- 'ehr_structured' | 'hie_external' | 'medgemma_extracted'
    PRIMARY KEY (patient_id, analyte_key, observed_at, source_fhir_ref)
);
SELECT create_hypertable('clinical_observations', 'observed_at');

-- 3. Unstructured Extracted Facts (MedGemma 2 E4B Output w/ Exact Span Provenance)
CREATE TABLE extracted_clinical_facts (
    fact_id               UUID PRIMARY KEY,
    patient_id            UUID NOT NULL REFERENCES patients(patient_id),
    fact_category         TEXT NOT NULL,              -- 'otc_medication' | 'smoking_pack_years' | 'family_hx' | 'external_ecg_dx'
    normalized_code       TEXT,                       -- RxNorm / SNOMED / LOINC
    structured_payload    JSONB NOT NULL,             -- e.g. {"drug":"ibuprofen","mg":400,"freq_per_wk":3.5}
    confidence            DOUBLE PRECISION NOT NULL,
    source_document_ref   TEXT NOT NULL,              -- 'DocumentReference/doc-intake-2026-12'
    quote_span            TEXT NOT NULL,              -- Verbatim excerpt from note for clinician verification
    char_start            INTEGER NOT NULL,
    char_end              INTEGER NOT NULL,
    model_version         TEXT NOT NULL,              -- 'medgemma-2-e4b-it@sha256:...'
    clinician_status      TEXT DEFAULT 'unreviewed',  -- 'unreviewed' | 'confirmed' | 'rejected'
    extracted_at          TIMESTAMPTZ DEFAULT now()
);

-- 4. Deterministic Evaluation Snapshot (Conditions, Safety Harms, Prevention Gaps & Panel Leverage)
CREATE TABLE clinical_evaluations (
    evaluation_id         UUID PRIMARY KEY,
    patient_id            UUID NOT NULL REFERENCES patients(patient_id),
    state_hash            TEXT NOT NULL,
    guideline_bundle_ver  TEXT NOT NULL,              -- Git commit / semver of CQL Knowledge Catalog
    leverage_score        SMALLINT NOT NULL,          -- 0..100 (Velocity x Modifiable Risk x Harm)
    velocity_score        SMALLINT NOT NULL,          -- Y-axis on Actionable Leverage Matrix
    modifiable_score      SMALLINT NOT NULL,          -- X-axis on Actionable Leverage Matrix
    prevent_10yr_cvd      DOUBLE PRECISION,
    prevent_30yr_cvd      DOUBLE PRECISION,
    kdigo_stage           TEXT,                       -- 'G3aA2', 'G3bA3', etc.
    fib4_score            DOUBLE PRECISION,
    egfr_annual_slope     DOUBLE PRECISION,
    unlisted_conditions   JSONB NOT NULL,             -- Evidence-verified missing diagnoses + provenance IDs
    active_harm_clusters  JSONB NOT NULL,             -- ['harm-triple-whammy', 'harm-gi-anemia']
    prevention_gaps       JSONB NOT NULL,             -- General + Specific gaps + Horizon triggers
    derived_indices       JSONB NOT NULL,
    evaluated_at          TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_eval_panel_leverage ON clinical_evaluations (leverage_score DESC);

-- 5. Verified MedGemma 2 Clinical Synthesis Cache (Differentials, A&P, AVS)
CREATE TABLE verified_syntheses (
    synthesis_id          UUID PRIMARY KEY,
    patient_id            UUID NOT NULL REFERENCES patients(patient_id),
    evaluation_id         UUID NOT NULL REFERENCES clinical_evaluations(evaluation_id),
    model_version         TEXT NOT NULL,              -- 'medgemma-2-26b-moe-it@...'
    guideline_rag_ver     TEXT NOT NULL,
    organ_differentials   JSONB NOT NULL,             -- Ranked DDx per organ panel w/ FHIR citations
    tradeoff_notes        JSONB NOT NULL,
    ap_synthesis_struct   JSONB NOT NULL,
    patient_avs_text      TEXT NOT NULL,
    verification_status   TEXT NOT NULL,              -- 'passed' | 'repaired' | 'fallback_deterministic'
    verification_report   JSONB NOT NULL,             -- Exact checks run by Layer 4 Gate
    created_at            TIMESTAMPTZ DEFAULT now()
);

-- 6. Immutable HIPAA & Clinical Provenance Audit Ledger (Append-Only)
CREATE TABLE clinical_audit_ledger (
    audit_id              BIGSERIAL PRIMARY KEY,
    occurred_at           TIMESTAMPTZ DEFAULT now(),
    actor_user_id         TEXT NOT NULL,
    actor_role            TEXT NOT NULL,              -- 'PCP' | 'PharmD' | 'RN_CareMgr' | 'system'
    patient_id            UUID,
    action_type           TEXT NOT NULL,              -- 'view_drilldown' | 'stage_action' | 'commit_ehr' | 'delegate_batch' | 'gate_veto'
    payload_digest        TEXT NOT NULL,
    fhir_transaction_id   TEXT,
    details               JSONB NOT NULL
);
```

---

## 6. Solving the "Unmanageable Rules Engine" Problem: The Living Guideline Platform

The user asked the exact right question: *"Will this be a rules based system, in which case the rules engine will likely be vast and unmanageable to keep up to date?"*

Traditional EHR rules engines collapse under maintenance debt for **three avoidable reasons**:
1. They mix **data normalization**, **drug safety**, **screening eligibility**, and **free-text differential diagnosis** into one giant procedural spaghetti script.
2. They encode rules in proprietary, untestable UI click-trees instead of version-controlled code with automated test suites.
3. They lack automated tooling to translate newly published society PDFs into structured updates.

### 6.1 AETHERIS's Three-Part Solution to Guideline Maintainability

1. **Aggressive Scope Discipline (Keep the Deterministic Core Small & Atomic)**:
   - **Never write rules for differential diagnosis nuance or narrative prose**—that belongs to MedGemma 2!
   - **Never hand-code drug-drug or renal-dosing tables**—consume structured, professionally maintained pharmacologic knowledge bases (**RxNorm + OpenFDA SPL / First Databank / Medispan**) via automated monthly ingestion!
   - Limit declarative rules strictly to **~35–50 atomic, self-contained Guideline Artifacts** covering high-impact primary/secondary care (USPSTF Grade A/B screenings, ACIP adult immunizations, KDIGO CKD staging/SGLT2i/RAAS, ADA T2DM diagnosis/pillars, AHA/ACC BP/statin/AFib/HF, AASLD MASLD/FIB-4, AGA anemia/GI red flags).
2. **Standards-Based Atomic Modules (HL7 CQL + YAML Metadata)**:
   - Each guideline lives in its own isolated Git folder (`knowledge/guidelines/kdigo/ckd_sglt2i_v2024/`), containing:
     - `rule.cql` (or declarative AST evaluated by a fast Python/JVM CQL evaluator)
     - `evidence.yaml` (exact society citation, Grade/Class, publication date, URL, effect sizes for What-If simulation, expiration review date)
     - `golden_patients.json` (minimum 10 positive, negative, borderline, and contraindication synthetic fixtures—e.g., *Marcus Vance positive*, *Elena Morales eGFR 38 positive*, *eGFR 15 contraindication*, *Type 1 DM exclusion*).
3. **MedGemma 2 "Living Guideline Maintenance Co-Pilot" (Human-in-the-Loop CI/CD)**:
   ```mermaid
   flowchart LR
       W["Society Feed Watcher\n(USPSTF · ACIP · KDIGO · ADA · AHA · AASLD)"] -->|"New PDF / Update Detected"| C["MedGemma 2 26B\nGuideline Diff Co-Pilot"]
       C -->|"Drafts PR: Updated CQL + Evidence YAML + New Edge-Case Tests"| CI["Automated CI Regression Suite\n(500+ Golden Patients + Impact Diff on Synthetic 1,648 Panel)"]
       CI --> SME["Dual Clinical SME Sign-Off\n(Board-Certified MD + Clinical PharmD)"]
       SME -->|"Signed Git Tag (v2026.12.1)"| DEP["Zero-Downtime Knowledge Registry Deploy\n+ RAG Evidence Index Refresh"]
   ```
   - **Result**: Updating ACIP's Pneumococcal age threshold (`65 → 50`) or an ADA A1c/SGLT2i recommendation takes **hours instead of months**, with 100% deterministic regression verification before a single clinician ever sees the change!

---

## 7. MedGemma 2 Model Sizing, Tool-Calling & Deterministic Verification Gate

### 7.1 Dual-Model MedGemma 2 Architecture (Right Model for Each Workload)

Leveraging the **MedGemma 2** family (Gemma 4 architecture with native medical tool calling, 128K–256K context, and citation grounding):

| Role | Model Variant | Footprint (Workstation vs. Enterprise) | Latency Target | Exact Clinical Tasks |
| :--- | :--- | :--- | :--- | :--- |
| **Tier-A Worker: High-Throughput Unstructured Extractor** | **MedGemma 2 E4B** (~4.5B dense, 128K ctx, text/vision/audio) | **Workstation**: ~4–5 GB RAM (Q4/Q8 via Ollama/MLX/llama.cpp) or 24 GB VRAM (bf16). **Enterprise**: 1× NVIDIA L4 (24 GB). | `300–700 ms` per note (async background) | Parses nurse intake notes, discharge summaries, outside ECG/radiology PDFs to extract OTC meds, smoking pack-years/quit year, FHx, and outside diagnoses with verbatim quote spans. |
| **Tier-B Reasoner: Deep Clinical Synthesis & Differential Engine** | **MedGemma 2 26B MoE (A4B)** (~26B total, **only ~4B active/token!**, 256K ctx, native medical tool-calling) | **Workstation**: ~16–20 GB unified RAM (Q4_K_M on 32–64 GB Apple Silicon via MLX/llama.cpp; falls back gracefully to E4B on 16 GB laptops!). **Enterprise**: 1× A100/H100 80 GB (bf16 via vLLM / Vertex AI). | `1.1–2.4 s` per patient synthesis (pre-warmed overnight or streamed via SSE) | Cross-organ ranked differential diagnosis, multi-morbidity conflict resolution, structured A&P note generation, plain-language Patient AVS, and offline Guideline Maintenance Co-Pilot. |

> **Why MedGemma 2 26B MoE (A4B) is a Game-Changer Here**: Because it uses a **Mixture-of-Experts architecture with only ~4B active parameters per generated token**, it delivers near-4B generation latency with 26B-class clinical reasoning depth—making **real-time interactive synthesis on both local developer workstations and hospital GPUs** genuinely practical!

### 7.2 Native Medical Tool-Calling Contract (Zero Mental Arithmetic)

MedGemma 2 26B is invoked with a strict system prompt and registered deterministic tools from Layer 2:

```json
{
  "tools": [
    { "name": "get_organ_telemetry", "description": "Fetch normalized 30m labs, Z_ref scores, slopes & flagged deviations for an organ panel" },
    { "name": "compute_clinical_score", "description": "Run exact validated calculator: ckd_epi_2021 | fib4 | de_ritis | prevent_cvd | kdigo | cha2ds2_vasc | has_bled" },
    { "name": "check_drug_organ_safety", "description": "Run deterministic RxNorm/FDA allergy, renal-cap, K+, and class-interaction safety check for proposed med changes" },
    { "name": "simulate_intervention_bundle", "description": "Compute deterministic +6m lab/vital/PREVENT/KDIGO projections for a proposed guideline regimen" },
    { "name": "retrieve_guideline_clause", "description": "Fetch exact versioned USPSTF/KDIGO/ADA/AHA/AASLD/ACIP recommendation text & evidence grade" }
  ]
}
```

### 7.3 Layer 4: Deterministic Clinical Verification Gate (Zero Unverified Output)

Every structured JSON payload emitted by MedGemma 2 MUST pass **5 deterministic assertions** before reaching the AETHERIS frontend:

1. **Numeric Fidelity Check**: Every lab/vital number referenced in a differential rationale or A&P sentence (`eGFR 54`, `uACR 64`, `TSH 11.4`, `K+ 5.4`) is regex/AST-parsed and verified within `±0.05` against `clinical_observations` / `clinical_evaluations`. Any mismatch fails verification!
2. **Provenance Citation Check**: Every `evidence_refs[]` FHIR Resource ID or `fact_id` must exist in the patient's canonical state snapshot; fabricated references are stripped or trigger a single deterministic repair pass.
3. **Hard Pharmacologic Safety Veto**: Every suggested therapy or dose change is cross-checked against Layer 2B (`AllergyIntolerance` + FDA renal ceiling + `K+ ≥ 5.2` + pregnancy/age contraindications). **If MedGemma ever suggests Lisinopril for Marcus Vance or Metformin 2000 mg for Elena Morales, Layer 4 deterministically vetoes it and logs a `gate_veto` event to the HIPAA Audit Ledger.**
4. **Guideline Version Lock**: Every cited authority tag (`KDIGO 2024`, `USPSTF Grade A`) must resolve to an active artifact in the Knowledge Registry.
5. **Graceful Deterministic Fallback**: If MedGemma 2 times out (`> 4.0s` synchronous ceiling) or fails verification after 1 repair retry, AETHERIS **never blocks or breaks**—it seamlessly serves 100% verified Layer 2 deterministic cards, sparklines, unlisted diagnosis criteria, safety alerts, and templated guideline rationale while flagging `"AI narrative synthesis paused—deterministic evidence active"`.

---

## 8. Backend API Contract for the AETHERIS Two-Tier Frontend

The existing AETHERIS frontend ([app.js](file:///Users/sudoshi/Github/waynes-world/aegis-clinical-cockpit/js/app.js), [population-view.js](file:///Users/sudoshi/Github/waynes-world/aegis-clinical-cockpit/js/population-view.js)) can transition from synthetic ES modules to live backend execution by wiring just **7 clean REST/SSE endpoints** (FastAPI + Pydantic v2):

| Endpoint | Consumer Tier | SLA (p95) | Purpose & Response Contract |
| :--- | :--- | :---: | :--- |
| `GET /api/v1/panel/{providerId}/command` | Tier 1 (Panel) | `< 150 ms` | Returns executive KPIs, 4 Active Harm Clusters, Chart-Truth Ghost Bar counts, 12-sector Dual-Ring Coverage, Actionable Leverage Matrix nodes, and ranked priority queue (supports `?cadence=today|async&lens=...`). |
| `POST /api/v1/panel/{providerId}/simulate-batch` | Tier 1 (Panel) | `< 80 ms` | Deterministic recalculation of Events Averted, Stars, Chart Truth %, Harm clearance, and Coverage boost when hovering/toggling Care-Team Batch Protocols. |
| `POST /api/v1/panel/{providerId}/delegate` | Tier 1 (Dock) | `< 600 ms` | Dispatches approved standing-order batch protocols to Host EHR / Care-Team workqueues (`FHIR Task` / `CommunicationRequest` under the hood) + returns Huddle Brief & audit receipt. |
| `GET /api/v1/patients/{patientId}/cockpit` | Tier 2 (Patient) | `< 250 ms` warm / `< 1.8 s` cold SSE | Returns full Patient Clinical State Graph: demographics, 30-month vitals (`TIMEPOINTS_FULL`), medications + toxicity tags, documented vs. unlisted conditions w/ provenance spans, 4 organ clusters w/ pre-computed `Z_ref` arrays, KDIGO, PREVENT, Prevention Radar, and verified differentials. |
| `GET /api/v1/patients/{patientId}/synthesis/stream` | Tier 2 (SSE) | `< 2.2 s` total | Streams verified MedGemma 2 ranked differentials, multi-morbidity trade-offs, and encounter A&P updates when a cold patient chart opens. |
| `POST /api/v1/patients/{patientId}/simulate` | Tier 2 (What-If) | `< 50 ms` | Pure Layer 2 deterministic What-If simulator: accepts `intervention_ids[]`, returns projected +6m labs, vitals, PREVENT 10Y/30Y, KDIGO migration, and dynamic safety guardrails (e.g., hyperkalemia watch). |
| `POST /api/v1/patients/{patientId}/commit-todo` | Tier 2 (Dock) | `< 900 ms` | Re-runs Layer 4 pre-commit safety verification, composes final clinician-approved Encounter A&P + Patient AVS, stages orders/conditions into Host EHR via SMART FHIR R4 / EHR Pended Order adapter, and writes immutable audit receipt. |

---

## 9. Regulatory Posture (FDA §3060 Non-Device CDS), Security & Clinical Safety

### 9.1 Architecting for FDA Non-Device CDS (21st Century Cures Act §3060 & 2022 Final Guidance)

To qualify cleanly as **Non-Device Clinical Decision Support** (avoiding premature Class II SaMD delays while keeping patient safety uncompromising), **all four statutory criteria** are enforced at the code and UI level:

| FDA §3060 Criterion | Statutory Requirement | Concrete AETHERIS Engineering Enforcement |
| :--- | :--- | :--- |
| **Criterion 1** | Not intended to acquire, process, or analyze a medical image or signal from an IVD/signal acquisition system. | AETHERIS ingests **already-resulted EHR lab/vital values and clinician-interpreted diagnostic reports** via FHIR—never raw DICOM pixels or raw ECG waveforms. *(Note: Multimodal image analysis via MedGemma 2 vision is explicitly gated behind an optional future SaMD module flag, disabled by default!)* |
| **Criterion 2** | Intended for displaying, analyzing, or printing medical information about a patient (e.g., peer-reviewed clinical studies, clinical practice guidelines). | All displays synthesize structured patient records against named, published medical guidelines (USPSTF, KDIGO, ADA, AHA/ACC, AASLD, ACIP). |
| **Criterion 3** | Intended for supporting or providing recommendations to a healthcare professional (HCP) about prevention, diagnosis, or treatment—**not** time-critical autonomous intervention. | Designed strictly for ambulatory primary/secondary chronic & preventive care; **zero autonomous order execution**; every problem-list update, prescription, or order requires explicit clinician review & sign-off in the To-Do Drawer / Host EHR. |
| **Criterion 4** | Enables the HCP to **independently review the basis** for every recommendation so they do not rely primarily on the software alone. | **Every single output** exposes: (a) raw longitudinal values & verbatim note quote spans, (b) exact mathematical inputs (`FIB-4 = 62×47 / (172×√64)`), (c) cited guideline authority, grade, and publication year, and (d) alternative ranked differentials—**never a single opaque "directive" score**. |

### 9.2 Upgrade Path to FDA Class II SaMD (If Future Expansion Requires It)
Should AETHERIS later enable **raw medical imaging/ECG waveform analysis** (MedGemma 2 vision) or **autonomous closed-loop triage/ordering**, the repository is structured from Day 1 to support seamless transition to a **510(k) / De Novo Class II SaMD**:
- Full **IEC 62304** software lifecycle traceability (requirements → CQL/code commit → golden-patient verification tests).
- **ISO 14971** Clinical Hazard Analysis & Risk Management Matrix (explicitly documenting failure modes: false-negative cancer screening, stale EHR sync, renal dosing miss, LLM hallucination).
- **FDA Predetermined Change Control Plan (PCCP)** framework for controlled MedGemma 2 weight updates and guideline catalog versions.

### 9.3 HIPAA Security & Zero-Leakage PHI Architecture
- **Encryption**: TLS 1.3 in transit (mTLS between internal microservices); AES-256-GCM at rest with Customer-Managed Encryption Keys (CMEK) in Cloud VPC / Vault HSM on-prem.
- **Zero External LLM Leakage**: MedGemma 2 runs **exclusively inside the local workstation, private HIPAA VPC (Vertex AI Private Endpoint w/ BAA & zero data retention), or hospital air-gapped GPU cluster**—PHI NEVER crosses a public LLM API.
- **PHI-Safe Observability**: Automated PII/PHI scrubber middleware strips MRNs, names, DOBs, and note text from all logs, OpenTelemetry traces, and error reports.
- **RBAC + Break-Glass Audit**: SMART on FHIR OAuth2 scopes (`user/*.read`, `patient/*.write`) mapped to least-privilege roles (`PCP`, `PharmD`, `RN_CareMgr`, `Admin`) with every chart view and commit hashed into `clinical_audit_ledger`.

---

## 10. Hardware Sizing, Latency SLAs & Unit Cost Model

### 10.1 Single Development Workstation Sizing (Stage 0)

| Workstation Tier | Hardware Profile | Local MedGemma 2 Configuration | Expected Performance |
| :--- | :--- | :--- | :--- |
| **Tier W1 (Standard Dev Laptop)** | Apple Silicon M2/M3/M4 Pro (24–32 GB Unified RAM) **or** Linux + 16–24 GB GPU (RTX 4080/4090) | `MedGemma 2 E4B` (Q8/bf16 ~5–9 GB) for **both** extraction & local synthesis testing; optional `26B MoE` Q4 (~16 GB on 32 GB Mac via MLX) | E4B: ~45–80 tok/s (`<0.9s` extraction); 26B MoE Q4 on 32 GB Mac: ~18–30 tok/s (`~2.5s` synthesis). |
| **Tier W2 (Dedicated AI Workstation — Ideal Single Dev Box)** | Mac Studio M2/M3/M4 Max/Ultra (64–128 GB Unified RAM) **or** Linux Workstation (RTX 4090/5090 + 64 GB RAM, or 1× A6000 48 GB / A100 80 GB) | **Simultaneous dual-model**: `MedGemma 2 E4B` + `MedGemma 2 26B MoE (A4B)` (Q8 or bf16) + HAPI FHIR + TimescaleDB + full 1,648-pt panel | E4B: `~350 ms`/note; 26B MoE: `~45–75 tok/s` (`~1.2s` deep patient synthesis); Full 1,648-pt Layer 2 sweep: `<400 ms`. |

### 10.2 Enterprise Production Economics (Per 10 PCPs · ~16,500 Empaneled Adults)
- **Deterministic Compute (Layer 1 + Layer 2 + Postgres/TimescaleDB + FastAPI)**: 2× HA API nodes (8 vCPU / 16 GB) + Managed Postgres/TimescaleDB (`db-custom-8-32`) → **~USD 1,400–1,900/mo** in Cloud HIPAA VPC.
- **MedGemma 2 GPU Compute (Smart Selective Invocation)**:
  - Nightly pre-visit hydration (`180` visits/day across 10 PCPs) + ~`350` new unstructured notes/day + ~`100` live walk-in chart syntheses/day = **~630 MedGemma 2 calls/day** (~`19,000` calls/month).
  - Easily served by **1× NVIDIA L4** (E4B extraction) + **1× A100/H100 80 GB** (26B MoE synthesis, scale-to-zero off-hours or shared across 50+ PCPs!) → **~USD 0.18–0.35 per empaneled patient per month (PMPM)** in Cloud VPC, dropping below **USD 0.08 PMPM** on amortized on-prem hospital GPU hardware!

---

## 11. Phased Software Development Plan & Execution Checklists (Phases 0–6)

Each phase is designed to deliver a **working, testable vertical slice** on your **single development workstation first**, progressively replacing the synthetic JS data inside `aegis-clinical-cockpit/` with live, verified backend intelligence while maintaining 100% Cloud VPC & On-Premise deployment parity.

---

### Phase 0: Single-Workstation Foundation, Local FHIR Sandbox & MedGemma 2 Runtime (Weeks 1–2)
**Goal**: Stand up a zero-cloud, reproducible local development environment containing a real FHIR R4 server, TimescaleDB/pgvector, Redis Streams, local MedGemma 2 runtime, and our golden synthetic dataset (Synthea 1,648-patient cohort + our 4 curated archetypes).

**Target Repository Layout (`aegis-clinical-engine/`)**:
- `docker-compose.yml` (profiles: `core`, `llm-ollama`, `llm-vllm`, `observability`)
- `services/api/` (FastAPI + Pydantic v2 + SQLAlchemy 2 async)
- `services/clinical_core/` (Pure deterministic math, velocities, safety & CQL runtime)
- `services/ai_orchestrator/` (Hexagonal MedGemma 2 gateway, extractor, tool-caller & Layer 4 Verifier)
- `knowledge/guidelines/` (Versioned atomic CQL/YAML guideline modules + golden test fixtures)
- `infra/terraform/` (GCP HIPAA VPC + On-Prem Kubernetes Helm charts)

#### Phase 0 Checklist
- [ ] Initialize monorepo scaffolding (`pyproject.toml`, Poetry/uv workspace, Ruff, Mypy strict, Pytest, pre-commit hooks, PHI-secret-scan hook).
- [ ] Author `docker-compose.yml` launching local **HAPI FHIR R4** (`:8080`), **PostgreSQL 17 + TimescaleDB + pgvector** (`:5432`), **Redis 7** (`:6379`), and **FastAPI gateway** (`:8000`).
- [ ] Build synthetic FHIR seed generator (`scripts/seed_fhir_panel.py`) that converts our 4 curated archetypes (**Marcus Vance 62M**, **Elena Morales 58F**, **David Okafor 71M**, **Priya Nair 51F**) — including their 30-month `Observation` series AND realistic free-text `DocumentReference` intake/ECG notes — into valid US Core R4 FHIR Bundles and loads them into HAPI FHIR.
- [ ] Generate & load a realistic **1,648-patient adult primary care cohort** via **Synthea** (seeded deterministically with controlled prevalences of unlisted CKD, T2DM, MASLD, AFib, and preventive gaps) into HAPI FHIR + create `Group/dr-rostova-panel`.
- [ ] Stand up local **MedGemma 2 inference adapter** behind an OpenAI-compatible interface (`LLMGatewayPort`) supporting MLX / Ollama / llama.cpp on Mac Silicon and vLLM on Linux GPU; verify structured JSON + native tool-calling smoke test with `MedGemma 2 E4B` (and `26B MoE` if ≥32 GB RAM).
- [ ] Implement local **SMART on FHIR OAuth2 Mock Launch Server** so the frontend can authenticate with realistic JWT patient/provider contexts locally.
- [ ] **Phase 0 Exit Gate**: One command (`make dev-up && make seed-panel`) boots the complete workstation stack, loads 1,648 FHIR patients + 4 archetypes, and passes `/healthz` across FHIR, DB, Redis, and local MedGemma 2.

---

### Phase 1: FHIR R4 Acquisition, Canonical Terminology & Longitudinal Feature Store (Weeks 3–5)
**Goal**: Build the vendor-agnostic FHIR ingestion pipeline, terminology normalizer, and TimescaleDB longitudinal observation store.

#### Phase 1 Checklist
- [ ] Implement hexagonal `FHIRClientPort` with `HapiLocalAdapter` plus vendor-profile configs for `EpicR4Adapter`, `OracleHealthR4Adapter`, and `AthenaR4Adapter` (handling pagination, rate limits, retry backoff, and OAuth2 token refresh).
- [ ] Implement **Path A (On-Demand Point-of-Care Fetcher)**: parallel `asyncio.gather()` fetching `Patient`, `Observation` (36m labs + vitals), `Condition`, `MedicationRequest`/`Statement`/`Dispense`, `AllergyIntolerance`, `Immunization`, `Procedure`, `DiagnosticReport`, and `DocumentReference` with `_lastUpdated` watermark caching.
- [ ] Implement **Path B (Bulk FHIR `$export` Poller)**: async kickoff (`Group/{id}/$export`), status polling, NDJSON streaming ingestion, and incremental `_since` delta updates into Redis Streams.
- [ ] Stand up **Terminology Normalization Service** (`services/clinical_core/terminology.py`) seeded with canonical **LOINC**, **RxNorm** (ingredient + pharmacological class roll-up), **SNOMED CT**, **ICD-10-CM**, **CVX**, and **UCUM** unit-conversion tables (e.g., creatinine `µmol/L → mg/dL`, cholesterol `mmol/L → mg/dL`, lbs → kg, in → cm).
- [ ] Build **Deduplication & Provenance Merger** to cleanly reconcile duplicate labs/meds arriving from Host EHR + HIE (`TEFCA`/`Carequality`) + PBM (`Surescripts`) without double-counting draws in slope regressions.
- [ ] Implement Alembic DB migrations for `patients`, `clinical_observations` (TimescaleDB hypertable), `extracted_clinical_facts`, `clinical_evaluations`, `verified_syntheses`, and append-only `clinical_audit_ledger`.
- [ ] **Phase 1 Exit Gate**: Cold point-of-care FHIR ingest + canonical normalization for Marcus Vance completes in **`< 700 ms` p95** locally; Bulk ingest of all 1,648 synthetic patients completes cleanly with 100% LOINC/RxNorm mapping coverage on target analytes and zero duplicate observations.

---

### Phase 2: Deterministic Clinical Science Engine, Safety Guardrails & Atomic CQL Core (Weeks 6–9)
**Goal**: Implement the 100% deterministic, zero-hallucination Layer 2 engine covering biochemical calculators, longitudinal velocity detection, hard drug-organ safety, and declarative CQL guideline artifacts.

#### Phase 2 Checklist
- [ ] **2A. Validated Clinical Calculators (`services/clinical_core/calculators.py`)**:
  - [ ] `CKD-EPI 2021` (creatinine & cystatin-C equations), `KDIGO G/A` matrix staging.
  - [ ] `FIB-4` (cross-panel AST/ALT + CBC Platelets + Age), `De Ritis (AST/ALT)`, `R-Factor`.
  - [ ] `AHA PREVENT™ 2024` 10-Yr & 30-Yr Total CVD / ASCVD / Heart Failure equations (base + uACR + HbA1c enhanced models).
  - [ ] `CHA₂DS₂-VASc`, `HAS-BLED`, `Cockcroft-Gault CrCl` (for DOAC dosing!), `Anion Gap`, `BUN/Cr`, `Non-HDL-C`, `TG/HDL`, `Friedewald / Martin-Hopkins LDL`.
  - [ ] Verify every calculator against ≥20 published reference test vectors (`pytest` exact tolerance checks).
- [ ] **2B. Longitudinal Velocity & Silent Drift Detector (`services/clinical_core/velocity.py`)**:
  - [ ] Ordinary Least Squares (OLS) annualized `eGFR slope` (flags rapid progression `≤ -5 mL/min/yr`).
  - [ ] Intra-reference silent drift detectors: `MCV Δ ≤ -5 fL` + rising `RDW` + falling `Hgb`; silent `Platelets` decline `≥ 20%` inside normal range; upward `K⁺` drift (`+0.5 mEq/L`); progressive `BP` and `Weight/BMI` velocity.
  - [ ] Physiological Reference-Deviation score ($Z_{\text{ref}}$) computation for zero-latency multi-analyte organ overlay graphs.
- [ ] **2C. Hard Drug-Organ Safety Engine (`services/clinical_core/safety.py`)**:
  - [ ] Load structured **RxNorm class graph** (`NSAID`, `ACEi`, `ARB`, `Thiazide/Loop Diuretic`, `MRA`, `Biguanide`, `SGLT2i`, `DOAC`, `Statin`).
  - [ ] Implement deterministic detectors for: **Triple Whammy triad** (including MedGemma-extracted OTC NSAIDs!), **FDA Renal-Cap Breaches** (`Metformin >1000 mg/d at eGFR 30–44`, `Metformin contraindicated <30`, `Rivaroxaban/Apixaban/Dabigatran` CrCl dose-reduction rules), **Hyperkalemia risk (`K⁺ ≥ 5.0`)**, **CYP3A4 Statin-CCB myopathy traps** (Simvastatin + Amlodipine), and **Allergy/Intolerance cross-reactivity** (distinguishing ACEi cough vs. angioedema).
- [ ] **2D. Atomic Declarative Guideline Runtime (`knowledge/guidelines/`)**:
  - [ ] Implement declarative CQL/YAML evaluator executing versioned atomic guideline packs:
    - **Unlisted Diagnosis Detectors**: CKD Stage 3–5 (`≥2 eGFR <60` or `uACR ≥30` >90d), T2DM (`≥2 A1c ≥6.5%` or `FPG ≥126`), MASLD (`ALT/AST` + metabolic criteria + `FIB-4 ≥1.30`), Microcytic/GI Anemia (`Hgb↓ + MCV↓ + RDW↑`), Paroxysmal AFib / HFpEF (`NT-proBNP` + ECG fact), Overt Hypothyroidism (`TSH >10` / low `FT4` linked to secondary LDL).
    - **General Prevention (USPSTF Grade A/B + ACIP)**: Colorectal (with automatic **red-flag diagnostic colonoscopy upgrade**!), LDCT Lung (`age 50–80`, `≥20 pk-yr`, `quit ≤15 yr`), Breast Mammogram, Cervical, HCV 1-time, HIV 1-time, AAA Ultrasound (`male 65–75 ever-smoker` + automated horizon trigger before 65), PCV21/PCV20, Shingrix, Tdap, RSV, Influenza.
    - **Specific Chronic Care Pillars**: KDIGO SGLT2i + max RAAS, ADA glycemic/eye/foot, AHA/ACC high-intensity statin & BP `<130/80`, AASLD FibroScan, ACC/AHA AFib DOAC, KDIGO 2–4 wk post-Rx BMP/K⁺ safety lab.
- [ ] **2E. Deterministic What-If Regimen Simulator (`services/clinical_core/simulator.py`)**:
  - [ ] Build evidence-referenced effect-size registry (RCT/meta-analysis deltas for SGLT2i, ARB titration, high-intensity statins, GLP-1 RA, NSAID washout, Levothyroxine, DOAC stroke ARR) with physiological bounds and live K⁺/renal safety re-evaluation.
- [ ] **Phase 2 Exit Gate**: **100% pass rate** on a 100+ case Golden-Patient Test Suite (explicitly asserting exact expected diagnoses, harms, PREVENT scores, KDIGO stages, and safety vetoes for Marcus Vance, Elena Morales, David Okafor, Priya Nair, and 96 edge-case patients); single-patient Layer 2 runtime `< 45 ms`.

---

### Phase 3: MedGemma 2 E4B Unstructured Extraction Pipeline & Provenance Ledger (Weeks 10–12)
**Goal**: Eliminate EHR "free-text blindness" by asynchronously extracting OTC medications, smoking pack-years, family history, and external diagnoses from unstructured notes with verbatim quote provenance.

#### Phase 3 Checklist
- [ ] Build **Document Change Detector & Chunking Worker** (`services/ai_orchestrator/note_worker.py`) subscribed to Redis Streams (`document.ingested`); hashes `DocumentReference` content (`sha256`) so unchanged notes are never re-processed.
- [ ] Author strict **Pydantic Structured Extraction Schemas** + constrained decoding / JSON schema enforcement for **MedGemma 2 E4B** targeting:
  - OTC / patient-reported medications (drug, dose, weekly frequency, indication).
  - Structured tobacco exposure (status, pack-years, quit age / quit year).
  - Alcohol quantification (std drinks/wk — critical for MASLD vs. MetALD vs. ALD).
  - Premature family cardiovascular / diabetes history.
  - External diagnostic mentions (urgent-care AFib ECG, outside colonoscopy date/findings, outside mammogram/FibroScan dates).
- [ ] Implement **Exact Span Verifier**: validates that every extracted `quote_span` actually exists verbatim inside the source `DocumentReference` (`char_start..char_end`); rejects or flags any ungrounded extraction.
- [ ] Wire extracted facts cleanly into Layer 2 re-evaluation (e.g., extracting `"takes Ibuprofen 400 mg 3–4x/wk"` from Marcus Vance's intake note automatically fires the Layer 2B **Triple Whammy** and **GI Red Flag** detectors!).
- [ ] Create **50-Note Synthetic Clinical Extraction Benchmark** (including negation traps like *"denies NSAID use"*, *"former smoker quit 22 years ago — ineligible for LDCT"*, *"father MI at age 78 — NOT premature"*); measure precision, recall, and false-positive rate.
- [ ] **Phase 3 Exit Gate**: `≥ 95%` precision and `≥ 92%` recall on the 50-note negation & extraction benchmark using local **MedGemma 2 E4B**; zero false positives on negated statements; 100% verbatim span verification.

---

### Phase 4: Grounded MedGemma 2 26B Synthesis, Guideline RAG & Layer 4 Verification Gate (Weeks 13–16)
**Goal**: Enable grounded differential diagnosis synthesis, multi-morbidity conflict reasoning, clinician-ready Encounter A&P composition, and plain-language Patient AVS—protected by a hard deterministic Verification Gate and wired live to the **AETHERIS Tier-2 Patient Cockpit**.

#### Phase 4 Checklist
- [ ] **4A. Versioned Guideline Evidence RAG Store (`knowledge/rag/`)**:
  - [ ] Ingest official published USPSTF, KDIGO, ADA, AHA/ACC, AASLD, ACC/AHA AFib/HF, ATA, and ACIP guideline tables & recommendation summaries into `pgvector` with strict metadata (`authority`, `grade_class`, `published_year`, `effective_version`, `url`).
  - [ ] Implement hybrid retrieval (BM25 + dense embedding) pinned to the active `guideline_bundle_ver`.
- [ ] **4B. Grounded MedGemma 2 26B MoE (A4B) Tool-Calling Orchestrator (`services/ai_orchestrator/synthesizer.py`)**:
  - [ ] Serialize the verified Layer 2 Patient Clinical State Graph into a compact canonical prompt (`~4K–10K` tokens).
  - [ ] Register Layer 2 deterministic calculators & safety checkers as native MedGemma 2 tools.
  - [ ] Generate structured JSON output: per-organ ranked differentials (`rank`, `name`, `confidence`, `badge`, `rationale`, `evidence_refs[]`, `guideline_refs[]`), multi-morbidity trade-offs, structured Encounter A&P note, and plain-language Patient AVS.
  - [ ] Implement workstation fallback configuration (`MEDGEMMA_SYNTH_MODEL=medgemma-2-e4b` vs `medgemma-2-26b-moe`) so 16–24 GB dev laptops and 64+ GB workstations / H100 servers run identical orchestration code.
- [ ] **4C. Deterministic Layer 4 Verification Gate (`services/ai_orchestrator/verifier.py`)**:
  - [ ] Enforce **Numeric Fidelity Assertion** (every cited lab/vital/score matches Layer 2 within `±0.05`).
  - [ ] Enforce **Provenance Reference Assertion** (every cited FHIR ID or note span exists in patient snapshot).
  - [ ] Enforce **Hard Drug-Safety & Allergy Veto** (re-runs Layer 2B on any therapy mentioned in A&P/DDx; blocks unsafe output & logs `gate_veto`).
  - [ ] Implement single-shot deterministic repair prompt + graceful fallback to verified Layer 2 deterministic templates on timeout (`> 4.0s`) or double verification failure.
- [ ] **4D. Connect Live API to AETHERIS Tier-2 Frontend**:
  - [ ] Build `GET /api/v1/patients/{id}/cockpit`, `GET /api/v1/patients/{id}/synthesis/stream` (SSE), and `POST /api/v1/patients/{id}/simulate`.
  - [ ] Add a clean `API_MODE` adapter in `aegis-clinical-cockpit/js/` so the frontend talks directly to FastAPI (`http://127.0.0.1:8000/api/v1/...`) while retaining static offline demo fallback.
- [ ] **Phase 4 Exit Gate**: Adversarial safety red-team suite (25 planted traps: allergy violation, Metformin at eGFR 28, statin before overt TSH 11.4, fabricated lab value, outdated guideline) achieves **100% Layer 4 catch/veto rate**; warm patient cockpit loads in `< 250 ms` p95.

---

### Phase 5: Population Command Engine, Leverage Scoring & Care-Team Delegation (Weeks 17–19)
**Goal**: Wire the **AETHERIS Tier-1 Panel Command Surface (1,648+ patients)** to live materialized population intelligence, overnight pre-visit hydration, and care-team batch delegation.

#### Phase 5 Checklist
- [ ] Implement **Composite Clinical Leverage Scorer** ($L_p = 100 \times (0.40 V + 0.35 M + 0.25 H)$) in `services/clinical_core/population.py` with transparent component decomposition for UI hover inspection.
- [ ] Build **Incremental Panel Re-Evaluator**: listens to `observation.upserted`, `medication.upserted`, and `fact.extracted` events on Redis Streams, updating only affected patients' `clinical_evaluations` rows in `< 50 ms` and refreshing panel-level KPIs, Harm Clusters, Chart-Truth Ghost Bars, and Dual-Ring Coverage counts.
- [ ] Implement **Nightly Pre-Visit Hydrator Job** (`services/workers/previsit_hydrator.py`): identifies next-day scheduled visits (`next_visit_at` within 24h) + any new urgent async deteriorators (`leverage_score ≥ 85`) and pre-runs MedGemma 2 26B synthesis overnight so every morning huddle opens with `< 120 ms` warm caches.
- [ ] Build `GET /api/v1/panel/{providerId}/command`, `POST /api/v1/panel/{providerId}/simulate-batch`, and `POST /api/v1/panel/{providerId}/delegate`.
- [ ] Implement **Care-Team Delegation Router** mapping approved standing-order batch protocols to role-based queues (`PharmD`, `RN_CareMgr`, `PCP_PreVisit`) with clinical guardrails (e.g., mandatory MD cosign for renal-cap edits and diagnostic colonoscopy upgrades).
- [ ] **Phase 5 Exit Gate**: Full 1,648-patient panel deterministic sweep executes in **`< 450 ms`** on the single workstation; `GET /api/v1/panel/{id}/command` returns in **`< 150 ms` p95**; live Tier-1 ↔ Tier-2 drill-down works end-to-end against HAPI FHIR + PostgreSQL!

---

### Phase 6: Multi-EHR Write-Back, Living Guideline CI/CD, Clinical Validation & Hybrid Deployment (Weeks 20–24)
**Goal**: Harden transactional EHR write-back, automate guideline maintenance, run shadow-mode clinical validation, and package reproducible deployments for both **Cloud HIPAA VPC (GCP)** and **On-Premise Hospital Air-Gap**.

#### Phase 6 Checklist
- [ ] **6A. Multi-EHR Staging & Write-Back Bridges**:
  - [ ] Implement `POST /api/v1/patients/{id}/commit-todo` dispatching clinician-approved Problem List additions (`Condition`), Medication drafts (`MedicationRequest`), Preventive/Lab orders (`ServiceRequest`), and Encounter A&P (`DocumentReference` / clinical note copy) via SMART on FHIR R4 Transaction Bundles + EHR-specific pended-order adapters (Epic Sandbox, Oracle Health Sandbox, Athenahealth Preview).
  - [ ] Implement **CDS Hooks 2.0** service endpoints (`patient-view`, `order-select`) surfacing AETHERIS launch cards directly inside host EHR charts for high-leverage patients.
  - [ ] Verify end-to-end **idempotency keys** so double-clicking "Commit To-Do" never creates duplicate EHR orders or duplicate problem-list entries!
- [ ] **6B. Living Guideline Maintenance Co-Pilot**:
  - [ ] Build CLI/CI pipeline (`tools/guideline_copilot.py`) that ingests an updated society guideline document, prompts **MedGemma 2 26B** to propose atomic CQL/YAML diffs + new test fixtures, runs the full Golden-Patient Regression Suite + 1,648-patient panel impact diff report, and requires dual clinical SME Git approval before tagging a release.
- [ ] **6C. Security, HIPAA & FDA §3060 Compliance Audit**:
  - [ ] Complete **FDA §3060 Non-Device CDS Traceability Matrix** verifying all 4 statutory criteria across every UI card and API field.
  - [ ] Complete **ISO 14971 Clinical Risk & Failure Mode Analysis (FMEA)** + penetration test + automated PHI log-redaction audit.
  - [ ] Run **4-Week Silent Shadow-Mode Clinical Validation** on retrospective de-identified charts with blinded PCP + PharmD adjudicators measuring: Unlisted Diagnosis PPV (`target ≥ 92%`), Safety Harm Detection Sensitivity (`target ≥ 98%`), Differential Clinical Agreement (`target ≥ 88%`), and Zero Unsafe Gate Leaks (`target = 0`).
- [ ] **6D. Dual-Target Production Packaging (GCP HIPAA VPC + On-Prem Air-Gap)**:
  - [ ] Author **Terraform modules** (`infra/terraform/gcp-hipaa/`) provisioning VPC-SC, Cloud Healthcare FHIR API, AlloyDB/Cloud SQL (CMEK), GKE Autopilot private cluster, and Vertex AI Private Endpoint (`MedGemma 2 E4B` + `26B MoE`).
  - [ ] Author **Air-Gapped Helm Chart + Offline Artifact Bundle** (`infra/helm/aetheris-onprem/`) packaging signed container images, vLLM/Triton serving config, local Ontoserver terminology bundle, and zero-egress Kubernetes `NetworkPolicy` manifests for hospital data centers.
- [ ] **Phase 6 Exit Gate**: Clean shadow-mode clinical sign-off, zero critical/high security findings, passing Epic/Oracle/Athena sandbox SMART launch + write-back tests, and validated one-command deployment to both **GCP HIPAA VPC** and **Air-Gapped Kubernetes**.

---

## Appendix: Key Architectural Guardrails (Never Violate)

1. **Never let an LLM do deterministic clinical math or renal dosing cutoffs.** MedGemma 2 calls verified Layer 2 tools; Layer 4 checks the numbers again before rendering.
2. **Never dump raw FHIR JSON onto a clinician's screen.** FHIR R4 is the silent interoperable plumbing underneath; clinicians see structured To-Do checklists, verified A&P prose, safety checks, and plain-language AVS.
3. **Never write a clinical rule without at least 10 golden-patient unit tests** (including negation, contraindication, and cross-organ edge cases).
4. **Never display an AI-extracted or AI-synthesized conclusion without clickable source provenance** (FHIR Resource ID, timestamp, verbatim note excerpt, and exact guideline citation) to uphold both clinical trust and **FDA §3060 Criterion 4**.
5. **Never require a cloud GPU just to develop.** Everything in Phases 0–5 runs cleanly on a single developer workstation via hexagonal adapters, then promotes without code changes to GCP HIPAA VPC or an air-gapped hospital GPU cluster.
