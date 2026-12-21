# Clinical Record Augmentation via Evidence-Based Medicine (EBM) CDS Synthesis & The Re-Imagined AI-Augmented SuperNote

> **Status:** Architectural & Clinical Informatics Reference (Implemented in Medgnosis × Aetheris)  
> **Date:** 2026-12-20  
> **Companion Documents:** [CDSS-RESEARCH-COMPENDIUM-2026.md](./CDSS-RESEARCH-COMPENDIUM-2026.md) · [KNOWLEDGE_BASE.md](./KNOWLEDGE_BASE.md) · [edw-to-qicore-projection.md](./edw-to-qicore-projection.md)

---

## Executive Summary

For nearly six decades, clinical documentation has revolved around Lawrence Weed's 1968 **SOAP** (*Subjective, Objective, Assessment, Plan*) paradigm, while Clinical Decision Support (CDS) has operated as an adversarial overlay of interruptive pop-up alerts (overridden in 49–96% of encounters). In modern multimorbidity primary and specialty care—where a single patient simultaneously spans CKM syndrome, CKD progression, polypharmacy drug-organ toxicity, unlabeled HCC diagnoses, and overdue USPSTF preventive screenings—this separation fails both the clinician and the longitudinal medical record:

1. **SOAP notes bury clinical decisions under narrative bloat.** Studies consistently show >50% of ambulatory progress notes consist of copy-forward text, while longitudinal physiological drift (e.g., eGFR falling −4.2 mL/min/yr, rising UACR, or an undocumented OTC NSAID driving nephrotoxicity) remains scattered across tabs.
2. **Interruptive CDS is ephemeral.** Even when a CDS Hooks card fires, its reasoning vanishes once dismissed or overridden; it leaves no structured, evidence-graded clinical synthesis in the Legal Health Record (LHR).
3. **Ambient AI scribes accelerate SOAP without fixing the underlying epistemology.** Generating a faster narrative SOAP transcript still disconnects prose from computable clinical guidelines, GRADE evidence levels, deterministic drug-safety verification, and structured FHIR write-back.

This monograph establishes the architecture for **Closed-Loop Clinical Record Augmentation**: replacing legacy free-text SOAP documentation in Medgnosis with an **AI-Augmented SuperNote**—a decision-first, neuro-symbolic **EBM Clinical Decision Synthesis** workbench that pairs deterministic Layer 2/4 clinical verification with optional grounded AI narrative synthesis (MedGemma 2 / Ollama / BAA-approved LLM), enforces mandatory human-in-the-loop curation and clinician attestation, and submits a standards-conformant **FHIR R4 clinical augmentation package** directly back into the EHR.

---

## 1. Beyond SOAP: Why Decision-First EBM Synthesis Replaces Legacy Progress Notes

| Dimension | Legacy SOAP Note (Weed, 1968) | Ambient AI SOAP Scribe (2024–2025) | AI-Augmented EBM SuperNote (Medgnosis × Aetheris) |
| :--- | :--- | :--- | :--- |
| **Primary Reading Order** | Subjective → Objective → Assessment → Plan | Subjective → Objective → Assessment → Plan | **APSO + EBM**: Organ Risk & Safety → Reconciled Diagnoses → Curated EBM Actions → Objective Proof → Patient AVS |
| **Source of Clinical Math** | Manual mental calculation or external calculator | LLM prose (hallucination & arithmetic risk) | **Deterministic Layer 2 Core** (CKD-EPI 2021, AHA PREVENT, KDIGO, FIB-4, CHA₂DS₂-VASc) — LLM never computes math |
| **Drug-Organ Safety** | Separate CPOE pop-ups (49–96% override rate) | Rarely checked against labs/OTC spans | **Layer 4 Hard Safety Gate** (allergy, renal dosing cap, K⁺/hyperkalemia, nephrotoxin vetoes) integrated inline |
| **Evidence Traceability** | Implicit / unstated | Uncited or post-hoc text | Explicit **Guideline Authority + GRADE / Class-LOE + Year + Raw Patient Basis** per action (FDA §3060 Criterion 4) |
| **Clinician Disposition** | Free-text narrative only | Edit prose and copy-paste | Per-action **`Accept` / `Defer` / `Decline`** with structured override reasons (Bates' Ten Commandments / CDS Feedback) |
| **Coding & Quality Loop** | Post-visit coding query / separate gap tracker | Suggested ICD-10 text | **Write-Once-Code-Everywhere**: accepting an action updates problem-list diagnoses, HCC capture, and care-gap closure |
| **EHR Interoperability** | Local text or proprietary RTF | Plain-text `DocumentReference` | **Dual-Channel FHIR R4**: Vendor-adapted US Core 7.0.0 `DocumentReference` + full CPG-on-FHIR / AI-Provenance Transaction `Bundle` |

---

## 2. Four-Pattern Taxonomy of CDS Clinical Record Augmentation

A CDS system can augment the EHR clinical record along four architectural maturity tiers:

```mermaid
flowchart LR
    subgraph Input["Clinical Context & Knowledge"]
        EHR["EHR / EDW Longitudinal Record<br/>(Labs, Vitals, Meds, Notes, Gaps)"]
        L2["Layer 2 Deterministic Core<br/>(Calculators, Velocity, Safety, CPG Rules)"]
        L3["Layer 3 Optional AI Synthesis<br/>(MedGemma 2 / Grounded Narrative)"]
        L4["Layer 4 Verification Gate<br/>(Numeric, Provenance & Drug-Safety Veto)"]
        EHR --> L2 --> L3 --> L4
    end

    subgraph Review["Human-in-the-Loop Workbench"]
        SN["AI-Augmented SuperNote<br/>Curate Actions: Accept / Defer / Decline<br/>Review Evidence Basis + Attest & Sign"]
        L4 --> SN
    end

    subgraph Output["Dual-Channel FHIR R4 EHR Augmentation"]
        CH1["Channel 1: Universal EHR Note Write-Back<br/>US Core 7.0.0 DocumentReference<br/>(LOINC 51847-2 / 11506-3 / 11488-4)<br/>Epic text/plain · Oracle docStatus=final"]
        CH2["Channel 2: Computable FHIR Transaction Bundle<br/>Composition + DocumentReference + GuidanceResponse<br/>+ RequestGroup + CarePlan(proposal) + Condition<br/>+ DetectedIssue + HL7 AI-Provenance (AIAST)"]
        SN --> CH1
        SN --> CH2
    end
```

### Pattern A — Ephemeral Point-of-Care Cards (CDS Hooks `patient-view` / `order-sign`)
- **Mechanism:** EHR invokes `{baseUrl}/cds-services/{id}` and renders non-persistent Cards (`summary`, `detail`, `suggestions`).
- **Strength:** Fits Bates' real-time workflow delivery without forcing a new tab.
- **Limitation:** Leaves **zero durable synthesis** in the longitudinal medical record once the chart closes. Downstream specialists, covering clinicians, and quality auditors cannot see *why* a therapy was initiated, deferred, or declined.

### Pattern B — Unstructured Narrative Push (Ambient Scribe `DocumentReference.Create`)
- **Mechanism:** External app posts a base64-encoded plain-text note to `POST /DocumentReference` (`docStatus: preliminary` or `final`).
- **Strength:** Universally supported across Epic and Oracle Health today; lands directly in the EHR chart viewer where clinicians read notes.
- **Limitation:** Narrative text is opaque to downstream CDS, quality engines (eCQM/dQM), and care coordination apps; guideline citations and declined-action rationales are trapped in prose.

### Pattern C — Pure Structured CPG-on-FHIR / MCC eCarePlan Write-Back
- **Mechanism:** System executes `PlanDefinition/$apply` and writes `GuidanceResponse`, `RequestGroup`, `CarePlan` (`intent="proposal"`), `Condition`, `ServiceRequest` (`intent="proposal"`), `DetectedIssue`, and `Provenance`.
- **Strength:** Fully computable, directly aligned with **HL7 CPG-on-FHIR v2.0.0** and the **NIDDK/AHRQ MCC eCarePlan FHIR IG**, enabling automated care-plan sharing across primary care, nephrology, cardiology, and pharmacy.
- **Limitation:** Real-world commercial EHR write-back support (as of 2025–2026) is uneven: Epic and Oracle Health restrict direct `POST /CarePlan`, `POST /Task`, and signed `POST /ServiceRequest` writes unless specifically provisioned per health system.

### Pattern D — Hybrid Dual-Channel Clinical Augmentation (**Adopted by Medgnosis**)
Combines the **universal deployability of Pattern B** with the **computable semantic rigor of Pattern C**:
1. **Channel 1 — Universal US Core 7.0.0 `DocumentReference`**: Always generated with clean, structured clinician-readable APSO+EBM narrative (vendor-adapted `text/plain` for Epic, `text/plain` or `text/html` for Oracle/HAPI), LOINC-coded (`51847-2` *Evaluation + Plan note* by default), encounter-linked when an encounter exists, carrying HL7 AI Transparency `meta.security` (`AIAST`) whenever AI narrative synthesis participated.
2. **Channel 2 — Complete FHIR R4 Augmentation Transaction `Bundle`**: Packaged simultaneously alongside the `DocumentReference`, persisted in Medgnosis's Legal Health Record submission store (`phm_edw.supernote_fhir_submission`), exposed via Medgnosis's FHIR R4 API (`/api/v1/fhir/DocumentReference`), and transmitted directly via `POST /` (Transaction Bundle) to HAPI / full-FHIR-R4 EHR endpoints or via `POST /DocumentReference` (+ optional `POST /Condition`) to Epic/Oracle Health endpoints.

---

## 3. Canonical FHIR R4 Resource Architecture for EBM Synthesis Submission

Every finalized AI-Augmented SuperNote compiles into up to **eight mutually linked FHIR R4 (4.0.1) resources** inside a cohesive `Bundle` (`type: "transaction"` for live submission, or `type: "document"` for immutable exchange):

| # | FHIR R4 Resource | Profile / Standard | Role in EBM Clinical Record Augmentation | Key Mandatory & Coded Elements |
|---|---|---|---|---|
| 1 | **`DocumentReference`** | US Core 7.0.0 `us-core-documentreference` | Primary EHR-visible clinical synthesis document | `status: "current"`, `docStatus: "final" \| "preliminary"`, `category: clinical-note`, `type: LOINC 51847-2` (or `11506-3`, `11488-4`, `18776-5`), `subject`, `date` (full ISO + TZ), `author`, `authenticator` (when `final`), `context.period.start/end`, `content.attachment` (base64), `meta.security: AIAST` (when AI-assisted) |
| 2 | **`Composition`** | FHIR R4 Clinical Document | Machine-structured table of contents for APSO+EBM synthesis | `status: "final" \| "preliminary"`, `type: LOINC 51847-2`, `subject`, `date`, `author`, `attester` (`mode: "legal"`), 6 LOINC-coded sections: Executive Synthesis (`51847-2`), Safety Hazards (`10160-0`), Reconciled Problems (`11450-4`), EBM Action Plan (`18776-5`), Objective Proof (`30954-2`), Patient AVS (`69730-0`) |
| 3 | **`GuidanceResponse`** | FHIR Clinical Reasoning / CPG-on-FHIR 2.0.0 | Envelope recording CDS evaluation run & Layer 4 verification status | `moduleUri: "urn:medgnosis:cpg:ebm-supernote-synthesis:v1"`, `status: "success"`, `subject`, `occurrenceDateTime`, `performer` (Medgnosis Clinical Core `Device`), `reasonCode`, `result` → `RequestGroup` |
| 4 | **`RequestGroup`** | CPG-on-FHIR 2.0.0 | Ordered, evidence-graded set of recommended EBM actions & clinician dispositions | `status: "active"`, `intent: "proposal"` (**never** autonomous `"order"`), `subject`, `action[]` carrying `prefix`, `title`, `description`, `priority` (`urgent` / `asap` / `routine`), `code`, `documentation[]` (GRADE / ACC-AHA / KDIGO / USPSTF citation) |
| 5 | **`CarePlan`** | US Core 7.0.0 `us-core-careplan` / MCC eCarePlan | Patient-centered longitudinal action plan for clinician-accepted EBM actions | `status: "active"`, `intent: "plan" \| "proposal"`, `category: assess-plan`, `subject`, `period.start`, `activity[].detail` (`status: "not-started" \| "scheduled"`, `description`, `code`, `reasonCode`) |
| 6 | **`Condition`** *(0..N)* | US Core 7.0.0 `us-core-condition-problems-health-concerns` | Clinician-accepted unlisted/reconciled chronic diagnoses (de-obfuscation & HCC) | `clinicalStatus: active`, `verificationStatus: confirmed`, `category: problem-list-item`, `code` (ICD-10-CM + SNOMED CT when mapped), `subject`, `recordedDate` |
| 7 | **`DetectedIssue`** *(0..N)* | FHIR R4 Clinical Safety | Active iatrogenic / drug-organ safety hazards + clinician mitigation or override rationale | `status: "final"`, `severity: "high" \| "moderate"`, `code`, `patient`, `detail`, `mitigation[]` (`action`, `date`, `author`) |
| 8 | **`Provenance`** | US Core 7.0.0 `us-core-provenance` + HL7 AI Transparency `AI-Provenance` | Legal & regulatory lineage separating deterministic facts, AI prose, and human sign-off | `target[]` (references all emitted resources), `recorded`, `activity`, `agent[]`: (1) Deterministic Core (`assembler` Device), (2) AI Model (`author` Device, ONLY when `aiAugmented: true`), (3) Clinician (`verifier` Practitioner with explicit attestation); `entity[]` (`role: "source"` / `"derivation"`) |

> **Critical Safety Invariant:** Every proposed order or therapy inside `RequestGroup` and `CarePlan` is strictly emitted with `intent: "proposal"` (or `plan` for accepted care-plan summaries), **never** `intent: "order"` directly from an autonomous algorithm. Actual order signing remains inside the clinician's CPOE/attestation workflow.

---

## 4. Real-World EHR Vendor Write-Back Matrix (2025–2026 Ground Truth)

Production EHR FHIR servers enforce strict, vendor-specific write constraints that Medgnosis's FHIR submission adapter explicitly respects:

| Capability / Constraint | **Epic** (`DocumentReference.Create` Clinical Notes) | **Oracle Health / Cerner** (Millennium R4) | **HAPI FHIR / Open FHIR R4** | **Medgnosis Internal FHIR R4 Repository** |
|---|---|---|---|---|
| **Primary Write Endpoint** | `POST /DocumentReference` (+ `POST /Condition` where scoped) | `POST /DocumentReference` (+ `POST /Condition`) | `POST /` (Transaction `Bundle`) or `POST /DocumentReference` | Persisted to `phm_edw.supernote_fhir_submission` + `phm_edw.clinical_note`, readable via `/api/v1/fhir/DocumentReference` |
| **Accepted `contentType`** | **`text/plain` required** for FHIR Create (`text/html`/`rtf` rejected or restricted to MDM HL7v2) | `text/plain`, `text/html`, `application/xhtml+xml` | `text/plain`, `text/html`, `application/fhir+json` | Both clean `text/plain` and structured FHIR Bundle stored |
| **Allowed `docStatus`** | `preliminary` (co-sign in Epic) or `final` (attested externally) | **`final` ONLY** in provider user-context (`preliminary` rejected!) | `preliminary`, `final`, `amended` | `preliminary`, `final`, `amended` |
| **Coding Mutual Exclusivity** | LOINC mapped to facility note-type dictionary (`51847-2`, `11506-3`, `11488-4`) | **Strict mutual exclusivity**: EITHER LOINC OR Code Set 72 in `type.coding`, never both | Standard LOINC `http://loinc.org` | Standard LOINC `http://loinc.org` |
| **Timestamp & Encounter Rules** | `context.encounter` strongly required to avoid orphan chart notes | **`context.period.end` required**; all dates MUST include full ISO time + timezone offset | Full ISO-8601 timestamps | Full ISO-8601 timestamps + encounter linkage when present |
| **SMART v2 Write Scopes** | `patient/DocumentReference.crus` or `user/DocumentReference.crus` (user context preferred over headless backend token) | `patient/DocumentReference.crus`, `patient/Condition.crus` (user context required for chart writes) | `system/*.crus` or open sandbox | Medgnosis JWT clinician identity + `requirePatientAccess` RBAC |
| **Medgnosis Adapter Behavior** | Forces `text/plain`, strict LOINC-only `type.coding`, attaches active `Encounter` reference when crosswalked | Forces `docStatus: "final"`, strict LOINC-only `type.coding`, populates `context.period.start` & `end` with full ISO-8601 + TZ | Submits full Transaction `Bundle` (`DocumentReference` + `Composition` + `GuidanceResponse` + `RequestGroup` + `CarePlan` + `Condition` + `DetectedIssue` + `Provenance`) | Always commits locally first as Legal Health Record audit record, then relays to external EHR when live OAuth credentials are active |

---

## 5. Regulatory, Safety & AI Transparency Governance Architecture

Submitting an AI-augmented CDS synthesis into the Legal Health Record intersects four binding and emerging regulatory pillars:

### 5.1 FDA 21st Century Cures Act §3060 Non-Device CDS (2022 & Jan 6, 2026 Revised Guidance)
To remain exempt **Non-Device CDS** (and avoid unapproved SaMD classification), Medgnosis enforces all four statutory criteria structurally:
1. **No raw signal/image acquisition** (operates on structured EHR/EDW data and clinical text).
2. **Displays/analyzes medical information** normally exchanged between healthcare professionals.
3. **Provides evidence-based recommendations/options** (with the Jan 6, 2026 guidance permitting single clinically appropriate options under enforcement discretion, while Medgnosis still exposes alternative dispositions `Accept` / `Defer` / `Decline`).
4. **Criterion 4 — Independent Review of the Basis (Load-Bearing Invariant):**
   - Every EBM action card in the AI-Augmented SuperNote displays: (a) **exact underlying patient labs/vitals/dates or verbatim note quote spans**, (b) **deterministic mathematical inputs & outputs** (never LLM arithmetic), (c) **guideline authority, GRADE/Class-LOE, and publication year**, and (d) **Layer 4 drug-safety verification status**.
   - Clinicians never face a black-box score or opaque AI directive.

### 5.2 ONC/ASTP HTI-1 Decision Support Interventions (`45 CFR 170.315(b)(11)`)
- Medgnosis embeds structured **HTI-1 DSI Source Attribute** metadata into the SuperNote provenance record:
  - Distinguishes **Evidence-Based DSI** (13 source attributes: bibliographic citation, developer, funding, clinical validity, release/review date) from **AI-Assisted / Predictive DSI** (31 source attributes / FAVES posture: *Fair, Appropriate, Valid, Effective, Safe*).
  - Surfacing DSI provenance directly in the SuperNote's Governance Rail equips delivery organizations to satisfy local Intervention Risk Management (IRM) audits.

### 5.3 HL7 AI Transparency on FHIR (STU 1) & AHIMA Legal Health Record Guidelines
- **Explicit AI Security Tagging:** Whenever AI narrative synthesis (`MedGemma 2`, Ollama, or BAA-approved LLM) is invoked and accepted into the SuperNote, the emitted `DocumentReference` and `Composition` carry the standardized HL7 security label:
  - `meta.security[].system = "http://terminology.hl7.org/CodeSystem/v3-ObservationValue"`
  - `meta.security[].code = "AIAST"` (*Artificial Intelligence asserted*)
- **Honest Non-AI Tagging:** When a clinician submits purely deterministic Layer 2/4 assembly without AI narrative augmentation, `AIAST` is **omitted** and `Provenance` honestly records `deterministic: true, ai_generated: false`.
- **AHIMA LHR Human-in-the-Loop Attestation:** An assembled or AI-augmented SuperNote is **always unsigned/draft** (`review_status: "unsigned"`, `signed: false`). Submission to FHIR/EHR is technically impossible without:
  1. Explicit clinician review and curation of EBM actions,
  2. Passing the **Layer 4 Hard Safety Verification Gate** (zero unmitigated hard allergy/renal/hyperkalemia vetoes), and
  3. An explicit clinician legal attestation (`attested: true`, practitioner ID, timestamp, attestation statement) recorded in both `DocumentReference.authenticator`, `Composition.attester`, `Provenance.agent(verifier)`, and `audit_log` (PHI-safe metadata only).

### 5.4 Bates' Ten Commandments & Alert-Fatigue Closed Loop
- Instead of interruptive modals, all safety hazards and care gaps converge into one non-interruptive, priority-ordered decision ledger inside the SuperNote.
- Declining a critical safety action captures a lightweight, structured override reason (`clinical_contraindication`, `patient_declined`, `addressed_externally`, `inaccurate_chart_data`, `benefit_outweighs_risk`)—creating a measurable override-rate governance loop analogous to CDS Hooks `/feedback`.

---

## 6. Human Factors Engineering (HFE) Guardrails & Clinical AI Ethos

Aligned with Aetheris HFE specifications ([UBUNTU_MIGRATION_HANDOFF.md](../aetheris/UBUNTU_MIGRATION_HANDOFF.md)) and Medgnosis's foundational clinical ethos:
1. **Core Ethos — AI Augments, It Never Replaces the Human Element (Strictly Clinician-Only Abby):** AI exists solely to elevate clinician situational awareness, safety verification, and documentation fidelity—never to replace or interpose itself into the human clinician–patient relationship. **Abby 2.0 is strictly a back-of-house, clinician-only ambient assistant:** she must **never** interact with, speak to, message, or expose UI to patients; only clinicians and authorized care-team/operations staff are aware Abby exists. All bedside dialogue, clinical attestation, and patient handouts (including After-Visit Summaries) flow exclusively through the licensed clinician.
2. **Zero Raw FHIR JSON in Clinician Surfaces:** Clinicians see a crisp, human-readable **Semantic FHIR Augmentation Manifest** (resource counts, LOINC note classification, vendor compatibility pill, and `AIAST` provenance badge) and a clean **FHIR Delivery Receipt**. Raw FHIR R4 JSON is available strictly via an explicit *"Download FHIR Bundle (.json)"* interop export button for integration engineers and HIM auditors.
3. **Adaptive Neomorphism (Dark Obsidian & Daylight Ceramic Alabaster):** Full dual-theme token fidelity (`neo-surface`, `neo-well`, `sig-chip`, `tabular-nums`, preattentive chromatic discipline).
4. **One Unified Clinical Documentation Surface:** The legacy TipTap SOAP note page (`EncounterNotePage.tsx`), `SOAPSectionEditor.tsx`, and all `"Note"` / `"New Note"` buttons are removed so clinicians transition seamlessly from Patient Cockpit staging → **AI-Augmented SuperNote** → **FHIR EHR Submission** in a single cognitive flow.

---

## 7. Selected References

1. Weed LL. *Medical Records That Guide and Teach.* N Engl J Med. 1968;278(11):593–600.
2. Lin CT, McKenzie M, Pell J, Caplan L. *Health care provider satisfaction with a new electronic progress note format: SOAP vs APSO format.* JAMA Intern Med. 2013;173(15):1469–1470.
3. Bates DW, Kuperman GJ, Wang S, et al. *Ten Commandments for Effective Clinical Decision Support.* JAMIA. 2003;10(6):523–530.
4. HL7 International. *Clinical Practice Guidelines (CPG) on FHIR Implementation Guide v2.0.0* (`hl7.fhir.uv.cpg#2.0.0`).
5. HL7 International. *US Core Implementation Guide v7.0.0* — US Core DocumentReference, CarePlan, Condition, Provenance (`hl7.fhir.us.core#7.0.0`).
6. HL7 International. *AI Transparency on FHIR Implementation Guide (STU 1)* — `AIAST` (`v3-ObservationValue`) & `http://hl7.org/fhir/uv/aitransparency/StructureDefinition/AI-Provenance`.
7. NIDDK / AHRQ / HL7. *Multiple Chronic Conditions (MCC) eCare Plan FHIR Implementation Guide*.
8. FDA CDRH. *Clinical Decision Support Software: Guidance for Industry and FDA Staff* (Sept 28, 2022; Revised Jan 6, 2026) — 21st Century Cures Act §3060.
9. ONC / ASTP. *Health Data, Technology, and Interoperability (HTI-1) Final Rule* — 45 CFR 170.315(b)(11) Decision Support Interventions (Jan 9, 2024).
10. AHIMA. *Fundamentals of the Legal Health Record and Designated Record Set* & *AI-Assisted Clinical Documentation Governance Practice Brief* (2025).
11. SMART Health IT / HL7. *SMART App Launch Implementation Guide v2.2.0* — Granular v2 Write Scopes (`.crus`, `.c`, `.u`).
