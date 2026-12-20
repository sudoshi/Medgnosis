# AETHERIS // Population Command Architecture
### Human Factors Engineering & Primary Care Panel Intelligence Specification

> [!IMPORTANT]
> **Core Population Thesis**: Conventional population health registries overwhelm primary care teams with *static, retrospective compliance percentages* (HEDIS/MIPS) and *raw morbidity scores* (HCC/Charlson) that spotlight already-maximized patients while burying **silently deteriorating, high-leverage patients**. **AETHERIS Panel Command** rolls up our single-patient de-obfuscation engine across an entire Value-Based Primary Care panel (`1,648 empaneled adults`, MD + RN Care Manager + Clinical Pharmacist) to answer three clinical questions in under **5 seconds with zero clicks**:
> 1. *What is the true physiological & guideline state of my panel—including what my EHR problem list is hiding?*
> 2. *Which specific patients are actively crossing a harm threshold right now and offer the highest modifiable leverage?*
> 3. *Which gaps require physician judgment during today's visits vs. 1-gesture batch delegation to RN/PharmD standing protocols?*

---

## 1. Population KPI Taxonomy: Clinical Science + Value-Based Rigor

Every top-level Key Performance Indicator on the Population Command Surface pairs a **hard clinical outcome signal** with a **value-based operational metric**, avoiding vanity denominators:

| KPI Domain | Primary Indicator | Why Traditional Dashboards Fail | AETHERIS De-Obfuscation Metric |
| :--- | :--- | :--- | :--- |
| **Clinical Leverage & Outcomes** | **Modifiable 10-Yr CVD / Renal Events Averted** | Tracks process checkboxes rather than net morbidity/mortality reduction. | Live sum of estimated preventable major adverse events across open guideline gaps (e.g., `41.8 preventable CVD/CKD events / 10 yrs` across panel; updates live under batch protocol simulation). |
| **Chart Integrity (57% Gap)** | **Panel De-Obfuscation Index (Chart Truth vs. Reality)** | Reports only billed/coded chronic disease prevalence, hiding undiagnosed CKD, T2DM, MASLD, and occult GI blood loss. | Paired **Documented EHR % vs. Evidence-Inferred True %** across 6 anchor conditions (`58.4%` baseline accuracy → `184` unlisted chart-evidenced diagnoses + `+$0.14` RAF/HCC completeness delta). |
| **Active Patient Safety** | **Live Iatrogenic & Unacted Red-Flag Clusters** | Safety alerts fire only inside an open chart during order entry—never longitudinally across a panel. | Persistent **Zero-Click Harm Cluster Strip**: `14 Triple Whammy NSAID+RAAS+Diuretic`, `9 Renal Dosing Mismatches (eGFR/Metformin/DOAC)`, `6 Microcytic Anemia + Overdue CRC`, `8 Unanticoagulated AFib (CHA₂DS₂-VASc ≥2)`. |
| **Preventive & Pillar Coverage** | **Dual-Ring Panel Coverage Index** | Conflates routine screening (FIT/vaccines) with disease-modifying chronic pillars (SGLT2i, high-intensity statin, BP `<130/80`). | **Outer Ring (General USPSTF/ACIP: 67.4%)** + **Inner Ring (Chronic Disease-Modifying Pillars: 54.8%)**, mapped to **CMS Quality Stars (3.9★ → 4.6★ projected)**. |
| **Operational Velocity** | **Pre-Visit Readiness vs. Silent Deterioration Backlog** | Mixes patients walking in at 9:30 AM with unscheduled patients lost to follow-up for 14 months. | Hard ergonomic cadence toggle: **Today's Pre-Visit Huddle (18 visits · 7 high-leverage)** vs. **Async Care-Team Outreach (142 silent deteriorators / batchable gaps)**. |

---

## 2. The Composite "Clinical Leverage Score" (0–100)

Instead of ranking patients by static sickness (raw HCC), AETHERIS prioritizes who is **most immediately actionable** using a transparent, hover-decomposable **Clinical Leverage Score ($L_p$)**:

$$L_p = 100 \times \Big( 0.40 \cdot V_{\text{deterioration}} + 0.35 \cdot M_{\text{modifiable}} + 0.25 \cdot H_{\text{safety/unlisted}} \Big)$$

- **$V_{\text{deterioration}} \in [0,1]$ (Physiological Velocity)**: Steepness of longitudinal organ decline (`eGFR slope < -5/yr`, `Hgb/MCV drop`, `rapid A1c/BP rise`, `NT-proBNP surge`, or `>12 mo lost-to-follow-up with abnormal labs`).
- **$M_{\text{modifiable}} \in [0,1]$ (Modifiable Risk Leverage)**: Expected absolute risk reduction (`ARR` on AHA PREVENT, KDIGO progression arrest, stroke prevention via DOAC, or curative-stage cancer catch via upgraded colonoscopy/LDCT).
- **$H_{\text{safety/unlisted}} \in [0,1]$ (Active Harm & De-Obfuscation Multiplier)**: Presence of reversible iatrogenic toxicity (*Triple Whammy*, renal-dosing overdose) or high-confidence unlisted diagnoses (`≥90%` evidence match missing from EHR problem list).

### Two-Dimensional Visual Encoding: The Actionable Leverage Matrix
```mermaid
flowchart LR
    P["1,648 Empaneled Adults"] --> Q1["Q1: Immediate Action (High Velocity × High Leverage)\nMarcus Vance · Elena Morales · David Okafor · Robert Kowalski"]
    P --> Q4["Q4: High-Yield Batch Standing Orders (Stable Velocity × High Leverage)\nPriya Nair · Sandra Alvarez · 214 Vaccine/Screening Closures"]
    P --> Q2["Q2: Complex Co-Management (High Velocity × Maximized Rx)\nSpecialty / Palliative Coordination"]
    P --> Q3["Q3: Stable Routine Recall (Low Velocity × Low Open Gaps)\nAutomated Horizon Monitoring"]
    Q1 -->|"1-Click Drill-Down"| D1["AETHERIS Patient Organ-Synthesis Cockpit"]
    Q4 -->|"1-Gesture Delegation"| D2["RN / PharmD Batch Standing-Order FHIR Task Dock"]
```

---

## 3. Contrasting Full Drill-Down Patient Archetypes

To demonstrate seamless **Panel Command ↔ Patient Drill-Down** coherence across distinct clinical failure modes, the unified prototype supports live 1-click drill-down into **four complete, medically distinct patient cockpits**:

| Patient | Cadence | Leverage | Primary De-Obfuscation & Clinical Hook |
| :--- | :--- | :---: | :--- |
| **Marcus Vance, 62M** | Today 09:30 (Scheduled) | **96** | **4 Unlisted Dx** (CKD G3aA2, T2DM, MASLD FIB-4 2.12, Microcytic Anemia/Occult GI Loss) + **Triple Whammy OTC Ibuprofen** + 11-yr overdue upgraded Colonoscopy & LDCT. |
| **Elena Morales, 58F** | Async Alert (Lost 14 mo) | **94** | **Acute Renal-Dosing & K⁺ Toxicity**: Unlisted CKD **G3bA3** (`eGFR 38`, `uACR 410`) + rising `K⁺ 5.4` still on **Metformin 2000 mg/day** (exceeds eGFR 30–44 cap of 1000 mg!) + Spironolactone + OTC Naproxen; A1c `8.9%`, 3.5-yr overdue Mammogram. |
| **David Okafor, 71M** | Today 10:15 (Scheduled) | **91** | **Unlisted Paroxysmal AFib + HFpEF Gap**: Wearable/ED ECG AFib (`CHA₂DS₂-VASc 4`) treated with **Aspirin 81 mg only (NO DOAC!)** + `NT-proBNP 740` + weight `+4.8 kg` + **Overdue Age-65+ AAA Ultrasound** & LDCT Lung screen. |
| **Priya Nair, 51F** | Today 11:00 (Scheduled) | **84** | **Cross-Panel Diagnostic Trap**: Unlisted **Overt Hypothyroidism** (`TSH 11.4`, `Free T4 0.72`) silently driving severe **Secondary Hyperlipidemia** (`LDL 184`, `TG 275`) — prevents inappropriate statin escalation before Levothyroxine! Plus A1c `6.3%`, overdue Cervical/Mammogram & Shingrix. |

---

## 4. Human Factors Design for Zero-Click Panel Navigation

1. **Zero-Click Hover Cross-Filtering**: Hovering any **Active Harm Cluster**, **De-Obfuscation Ghost Bar** (e.g., *Unlisted CKD: 46 patients*), or **Coverage Radar Sector** immediately illuminates matching patient dots inside the **Actionable Leverage Matrix** and filters/highlights the **Actionable Patient Queue**—without clicking a single dropdown.
2. **Pre-Visit Huddle vs. Asynchronous Outreach Toggle**: Instant pill switch (`All Panel` · `Today's Schedule (18)` · `Async Deteriorators`) adapts both the matrix spotlight and the actionable queue to the clinician's live temporal mode.
3. **Care-Team Batch Delegation Dock**: Mirrors the single-patient EHR Staging Dock at population scale. Activating any standing protocol (e.g., *PharmD Triple-Whammy Deprescribing Sprint — 14 pts*, *RN Standing-Order PCV21/Shingrix Outreach — 214 pts*, *CKD SGLT2i Pillar Closure — 64 pts*, *Upgraded GI/CRC Safety Recall — 6 pts*) dynamically projects **Preventable Events Averted**, **Projected Quality Stars**, **Panel Chart Accuracy %**, and compiles a valid **SMART-on-FHIR R4 Batch `Task` / `CommunicationRequest` Bundle** ready for care-team dispatch!
4. **Two-Tier Spatial Continuity**: Pressing `P` or clicking **`← Panel Command`** toggles seamlessly between the **1,648-Patient Roll-Up** and any of the **4 Individual Organ-Synthesis Cockpits** while preserving theme polarity (**Dark Obsidian** / **Daylight Ceramic Alabaster**) and staged state.
