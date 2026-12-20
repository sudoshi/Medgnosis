# AETHERIS // Clinical Decision De-Obfuscation Architecture
### Human Factors Engineering & Clinical Science Interface Specification

> [!IMPORTANT]
> **Core Thesis**: Traditional Electronic Health Records (EHRs) are *transactional databases* optimized for billing, audit trails, and order entry—not clinical reasoning. Over **57% of EHR charts have incomplete or inaccurate problem lists** despite diagnostic evidence already residing inside the chart. **AETHERIS** does **not** replace the EHR; it operates as a high-density, zero-click **SMART-on-FHIR analytical intelligence overlay** that de-obfuscates latent diagnoses, aggregates fragmented physiology across organ systems, quantifies guideline-directed prevention, and stages one-gesture commits back to the host EHR.

---

## 1. Human Factors Analysis: Why 57% of Condition Lists Fail

Clinical errors of omission in primary and secondary care rarely stem from a lack of raw data; they stem from **cognitive fragmentation** engineered into traditional EHR topologies:

| EHR Structural Failure Mode | Cognitive Impact on Clinician | AETHERIS De-Obfuscation Countermeasure |
| :--- | :--- | :--- |
| **Tab & Modality Siloing** (CMP in Tab 1, CBC in Tab 2, Meds in Tab 3, Vitals in Banner, Social Hx in Tab 5) | Prevents multi-domain pattern synthesis (e.g., `AST + ALT + Age + CBC Platelets = FIB-4`, or `Hgb↓ + MCV↓ + OTC NSAID + Overdue Colonoscopy`). | **Unified Single-Viewport Cockpit** with live **Cross-Panel Causal Illumination** on hover—zero tab switches, zero modals. |
| **Binary Reference-Range Blindness** (Values inside reference intervals appear unflagged) | Misses silent physiological drift (e.g., Platelets falling `228 → 172 k/µL` or MCV falling `90 → 82 fL` over 30 months—both "normal" individually, catastrophic together). | **Mandatory Longitudinal Sparklines + Velocity Slopes** on every analyte, plus automated drift/slope detectors (`eGFR slope -10.0/yr`, `MCV Δ -8 fL`). |
| **Click-Taxed Progressive Disclosure** | Every extra click breaks working memory during a 15-minute encounter (*"sometimes one click is one click too many"*). | **Zero-Click Hover-to-Aggregate Morphing**: resting the cursor over any organ cluster automatically fuses individual analytes into a normalized multi-analyte trajectory chart, flags high/low deviations, computes cross-analyte indices, and surfaces a ranked differential diagnosis. |
| **Static, Non-Actionable Problem Lists** | Unlisted diagnoses require manual ICD-10 lookup, problem-list entry, order entry, and guideline verification across 6+ clicks each. | **Obfuscated ("Ghost") Condition Engine** contrasts *EHR Documented* vs. *Evidence-Detected Unlisted* conditions and bundles ICD-10, evidence trail, labs, Rx, and preventive orders into a **Single-Gesture EHR Staging Dock**. |
| **Alert Fatigue from Low-Value Popups** | Interruptive modal alerts suffer >90% override rates and train clinicians to click "Dismiss" reflexively. | **Zero Interruptive Modals**: All signals use *preattentive visual hierarchy* (neutral recessed telemetry for normal data; restrained chromatic pop-out exclusively for physiological abnormality or actionable care gaps). |

---

## 2. Cognitive Ergonomics & Interaction Architecture

### 2.1 "Sometimes One Click Is One Click Too Many" — Interaction Hierarchy

```mermaid
flowchart LR
    A["Level 0: Ambient Glance (< 2 sec)"] -->|"Zero Clicks / Zero Hover"| B["Individual Values + 30m Sparklines + Reference Corridors + Anomaly Pop-out"]
    B -->|"Zero Clicks (Pointer Hover)"| C["Level 1: Hover Aggregation Morph"]
    C --> D["Normalized Multi-Analyte Organ Overlay Chart"]
    C --> E["Auto-Flagged High/Low & Derived Ratios (FIB-4, KDIGO, TG/HDL)"]
    C --> F["Ranked Differential Diagnosis & Evidence Confidence"]
    C --> G["Cross-Panel Causal Evidence Illumination"]
    C -->|"Optional Single Click / Toggle"| H["Level 2: Commit & Simulate"]
    H --> I["Pin Differential / What-If Therapy Projection"]
    H --> J["One-Gesture Stage to Host EHR (SMART on FHIR Bundle)"]
```

### 2.2 Five Anchoring Human Factors Principles

1. **Wickens' Proximity Compatibility Principle (PCP)**: Clinical tasks requiring mental integration (e.g., assessing nephrotoxicity from labs + meds, or liver fibrosis from LFTs + platelets) MUST display integrated elements in close spatial proximity or bind them visually via emergent object features (synchronized normalized multi-analyte curves + hover-linked glowing evidence filaments).
2. **Preattentive Visual Pop-Out & Chromatic Discipline**: In a dense clinical console, color cannot be decorative. Normal telemetry recedes into low-saturation matte obsidian/ceramic tones; high-chroma spectral accents are strictly reserved for **deviations, risk elevations, and therapeutic gains**.
3. **Tabular Numeric Alignment (`tabular-nums`)**: Every lab value, delta, risk percentage, and vital sign renders in fixed-width tabular numerals so clinicians can scan vertical columns and temporal changes effortlessly without horizontal saccade jitter.
4. **Foveal-to-Peripheral Spatial Zoning**:
   - **Top Strip (Persistent Patient & Medication Risk Bar)**: Demographics, live Vitals + Home BP, CKM Stage, and Active Medications with real-time Drug-Organ Toxicity Badges (`Triple Whammy` indicator).
   - **Left Column (Condition De-Obfuscation Engine)**: Direct visual contrast between *EHR Documented Problem List (3)* and *Obfuscated / Unlisted Evidence-Detected Conditions (4)* with hover-triggered cross-panel evidence tracing.
   - **Center Dominant Stage (4-Cluster Hover-Morphing Organ Synthesis Workbench)**: Chem-7/RFT, Hepatic/LFT, Cardiometabolic/Lipids/Glycemic, and Hematology/CBC—each immediately scannable as individual sparklines and hover-morphing into normalized multi-analyte aggregate graphs + ranked differentials.
   - **Right Column (Prevention Radar + Live What-If Intervention Simulator)**: General (USPSTF/ACIP) & Specific (KDIGO/ADA/AHA/AASLD) prevention radar paired with interactive guideline interventions that project physiological outcomes live onto the center sparklines and AHA PREVENT risk curves.
   - **Bottom Persistent Dock (EHR Action Staging & SMART-on-FHIR Bridge)**: Single-gesture commit bar aggregating staged diagnoses, Rx changes, orders, safety checks, copyable A&P synthesis, and FHIR R4 Transaction Bundle JSON.
5. **Dual-Mode Circadian Neomorphism (22nd-Century Tactile Ergonomics)**:
   - **Dark Obsidian Mode (Default)**: Deep matte biopolymer slate (`#0d121a` base, `#131b26` elevated pads, `#090d13` concave instrument wells) with cool directional rim-lighting and bioluminescent telemetry curves—minimizes retinal glare in dim consult/reading environments while delivering a crisp 22nd-century medical console aesthetic.
   - **Daylight Ceramic Alabaster Mode (Instant Toggle / `L` hotkey)**: Low-glare surgical ceramic (`#e8edf3` base, `#f0f4f9` raised pads, `#dde4ee` recessed channels) engineered for 1000-lux fluorescent exam rooms while maintaining WCAG AA/AAA text legibility (`≥7:1` primary text contrast).

---

## 3. Synthetic Patient Case Architecture: Marcus Vance (62M)

Designed to authentically represent an "average-health" 62-year-old primary care male whose traditional EHR masks cascading multi-organ chronic disease and preventive urgency.

### 3.1 Baseline Demographics, Vitals & Exposures
- **Patient**: Marcus Vance, 62 y/o Male (`DOB 1964-08-14`, `MRN SYN-62M-88412`)
- **Anthropometrics**: 178 cm, 92.8 kg (↑4.6 kg over 30 mo), **BMI 29.3 kg/m²**, Waist 104 cm
- **Hemodynamics**: Clinic BP **146/88 mmHg** (repeat 144/86; 30-mo drift from 132/82), Home 14-day avg 141/85 mmHg, HR 74 bpm, SpO₂ 98%
- **Social / Family Hx**: Former smoker **22 pack-years**, quit **11 years ago** (triggers active USPSTF LDCT Lung Screening!); Alcohol 4–6 drinks/wk; Father MI at age 53 (premature CAD risk enhancer); Mother T2DM; Allergy: Lisinopril (cough).
- **Current Meds (EHR + Intake Med Rec)**:
  1. `Losartan 50 mg PO daily` *(submaximal for HTN + albuminuric CKD)*
  2. `Atorvastatin 20 mg PO daily` *(moderate-intensity; LDL 112 above high-risk target <70)*
  3. `Hydrochlorothiazide 12.5 mg PO daily` *(low-dose thiazide; mild uric acid/glycemic drag)*
  4. `Ibuprofen 400 mg OTC PRN (3–4x/wk for knee OA)` *(captured only in intake reconciliation—creates **Triple Whammy** nephrotoxicity with Losartan + HCTZ AND contributes to occult GI blood loss!)*

### 3.2 Documented EHR Problem List vs. De-Obfuscated Hidden Reality

| Status | Condition (ICD-10-CM) | Longitudinal Clinical Evidence Synthesized by AETHERIS | Guideline Authority |
| :--- | :--- | :--- | :--- |
| **EHR Listed** | Essential Hypertension (`I10`) | Suboptimally controlled: Clinic 146/88, Home 141/85; drift +14/+6 over 30 mo; target `<130/80` (or `<120` SBP per KDIGO if tolerated). | AHA/ACC, KDIGO |
| **EHR Listed** | Hyperlipidemia (`E78.5`) | Residual atherogenic risk: LDL 116 (goal `<70`), Non-HDL 164, TG 238, HDL 37 (TG/HDL 6.43), hs-CRP 3.4, Father MI age 53. | AHA/ACC, ADA |
| **EHR Listed** | Right Knee Osteoarthritis (`M17.11`) | Driving chronic OTC Ibuprofen use (3–4x/wk) — unrecognized iatrogenic driver of both renal decline and GI anemia. | ACR, KDIGO |
| **UNLISTED (Obfuscated)** | **CKD Stage 3a, G3aA2** (`N18.31`) | eGFR `<60` on 3 sequential draws over 12 mo (`78→72→65→58→56→54`), slope `-10.0 mL/min/yr` (rapid), persistent uACR `64 mg/g` (`>30` x3), accelerated by **Triple Whammy** (`Ibuprofen + Losartan + HCTZ`). | KDIGO 2024 |
| **UNLISTED (Obfuscated)** | **Type 2 Diabetes Mellitus** (`E11.9`) | Dual-criterion confirmation: HbA1c `6.5%` (-6m) & `6.8%` (today) + Fasting Glucose `127` & `134 mg/dL`; zero glycemic therapy initiated. | ADA 2025/2026 |
| **UNLISTED (Obfuscated)** | **MASLD w/ Indeterminate Fibrosis Risk** (`K76.0`) | Chronic ALT>AST (`64/47`, De Ritis `0.73`), GGT `79`, BMI `29.3`, TG `238`, T2DM, low alcohol, fused with CBC Platelets (`228→172`) → **`FIB-4 = 2.12`** (triggers FibroScan!). | AASLD, AGA |
| **UNLISTED (Obfuscated)** | **Early Microcytic Anemia / Occult GI Loss Alert** (`D50.9`) | Hgb dropped `14.8→13.3 g/dL`, MCV dropped `90→82 fL` ("normal"!), RDW rose `12.6→14.9%`, chronic NSAID + **11-yr overdue Colonoscopy** (upgrades CRC screen to **Diagnostic Colonoscopy**!). | USPSTF, ACG, AGA |

---

## 4. Mathematical & Analytical Engine Specifications

### 4.1 Hover-Aggregated Multi-Analyte Normalization Formula
To plot disparate analytes (e.g., `Na⁺` in 136–145 mEq/L, `SCr` in 0.70–1.25 mg/dL, `eGFR` ≥60, `uACR` <30 mg/g) coherently on a single **Organ Telemetry Graph** during zero-click hover, AETHERIS transforms every longitudinal point $x_{i,t}$ into a **Physiological Reference-Deviation Score** $Z^{\text{ref}}_{i,t}$:

$$Z^{\text{ref}}_{i,t} = \frac{x_{i,t} - \mu_{\text{ref},i}}{\frac{1}{2}(\text{ULN}_i - \text{LLN}_i)}$$

- Values inside `[-1.0, +1.0]` lie strictly within the **Normal Physiological Corridor** (rendered as a calm translucent band).
- Values outside `[-1.0, +1.0]` breach upper (`+1.0`) or lower (`-1.0`) reference thresholds and automatically trigger directional high/low callout markers (`HIGH ↑` / `LOW ↓`), while directional-polarity analytes (like `eGFR`, `HDL`, `Hgb`, `Plt`) preserve clinically intuitive visual polarity (falling below `-1.0` flags downward risk).
- For one-sided thresholds (e.g., `uACR < 30`, `HbA1c < 5.7`, `eGFR ≥ 60`), piece-wise clinical scaling maps normal anchor ranges smoothly into `[-0.8, +0.8]` and clinically significant stages (`G3a`, `A2`, `Diabetes ≥ 6.5%`) beyond `±1.0` so multi-analyte divergence patterns jump off the screen preattentively.

### 4.2 Cross-Panel Derived Clinical Calculators (Live & Auto-Updated in What-If Mode)
1. **FIB-4 Index**: $\text{FIB-4} = \frac{\text{Age} \times \text{AST}}{\text{Platelets} \times \sqrt{\text{ALT}}}$ — Baseline: $\frac{62 \times 47}{172 \times \sqrt{64}} = 2.12$ (Indeterminate: `1.30–2.67`).
2. **De Ritis Ratio**: $\text{AST} / \text{ALT} = 47 / 64 = 0.73$ (`< 1.0` favors MASLD over ALD).
3. **Atherogenic Index (TG/HDL)**: $238 / 37 = 6.43$ (`> 3.5` severe insulin resistance / sdLDL marker).
4. **Anion Gap**: $\text{Na}^+ - (\text{Cl}^- + \text{HCO}_3^-) = 139 - (104 + 22) = 13\text{ mEq/L}$ (Normal).
5. **Annualized eGFR Slope**: Linear regression over 30 months = `-10.0 mL/min/1.73m²/yr` (KDIGO rapid progression > `-5/yr`).
6. **AHA PREVENT™ 10-Yr & 30-Yr CVD Risk Estimator**: Parameterized from age, sex, SBP, non-HDL, HDL, eGFR, uACR, HbA1c/DM, smoking, BMI, and antihypertensive/statin therapy—recomputes dynamically when the clinician hovers or toggles guideline interventions in the What-If Simulator.

---

## 5. Verification & Quality Criteria
To verify clinical-grade execution in the live interactive application:
1. **Zero-Click Hover Verification**: Hovering each of the 4 organ panels (`Chem-7/RFT`, `LFT`, `Cardiometabolic`, `CBC`) immediately morphs the telemetry canvas into a synchronized multi-analyte normalized trend chart with High/Low flags, derived clinical indices, and a ranked Differential Diagnosis—zero clicks needed.
2. **Cross-Panel Causal Tracing**: Hovering any Unlisted Condition or Drug-Risk badge (`Triple Whammy`, `CKD G3aA2`, `MASLD/FIB-4`, `Occult GI Loss`) visually links and highlights every contributing lab, medication, and preventive gap across the cockpit.
3. **Dual-Mode Ergonomic Parity**: Instant switching between Dark Obsidian and Daylight Ceramic Alabaster maintains crisp sculpted neomorphic depth, legible tabular numerals, and uncompromised WCAG contrast across every widget and SVG chart.
4. **Live What-If Simulation & EHR Commit Integrity**: Toggling evidence-based interventions dynamically recalculates projected lab trajectories, PREVENT CVD risks, KDIGO heat-map severity, and populates a complete, syntactically valid **SMART-on-FHIR R4 Transaction Bundle** and copyable A&P evidence synthesis inside the EHR Staging Dock.
