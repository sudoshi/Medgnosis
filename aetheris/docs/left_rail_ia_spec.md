# AETHERIS // Left-Rail Information Architecture & Clinician To-Do Redesign
### Rational Priority Ordering (Critical Top → Nice-to-Know Bottom)

> [!IMPORTANT]
> **Human Factors Principle — Visual Hierarchy by Clinical Acuity**: When every widget competes simultaneously inside a dense 3-column canvas, peripheral noise degrades foveal speed. Organizing views along a persistent **Left-Side Clinical Navigation Rail**—strictly ranked from **Immediate Patient Safety (Top)** to **Contextual / Operational Nice-to-Know (Bottom)**—gives the clinician instant acuity awareness via live severity badges while letting each focused view breathe with clinical clarity.

---

## 1. Priority-Ordered Left Navigation Rail Hierarchy

```mermaid
flowchart TD
    subgraph T1["TIER 1 · POPULATION COMMAND (1,648 ADULTS)"]
        P1["BAND I · IMMEDIATE SAFETY & ACTION\n1. Actionable Command (Executive Overview)\n2. Active Safety Hazards (37 pts)\n3. Today's Pre-Visit Huddle (18 visits · 7 urgent)"]
        P2["BAND II · DE-OBFUSCATION & CARE GAPS\n4. Chart Truth & Unlisted Dx (184 hidden)\n5. Prevention & Care Pillars (3.9★)"]
        P3["BAND III · DELEGATION & CONTEXT (NICE TO KNOW)\n6. Async Outreach & Delegation (142 pts)\n7. Value-Based Stars & RAF (+0.14 RAF)"]
        P1 --> P2 --> P3
    end

    subgraph T2["TIER 2 · PATIENT DRILL-DOWN (4 ARCHETYPES)"]
        C1["BAND I · IMMEDIATE RISKS & SYNTHESIS\n1. Clinical Synthesis Overview\n2. Safety & Unlisted Conditions (4 hidden)\n3. Organ Lab Workbench (Hover-Morph 2×2)"]
        C2["BAND II · PROGNOSIS & PREVENTION\n4. What-If Therapy Simulator (PREVENT/KDIGO)\n5. Prevention & Screening Radar (General + Specific)"]
        C3["BAND III · BACKGROUND RECORD (NICE TO KNOW)\n6. Medications & Interactions\n7. Patient Context & History (Vitals/Social/FHx)"]
        C1 --> C2 --> C3
    end
```

---

## 2. Eliminating Cognitive Waste in the Bottom EHR "To-Do" Drawer

Clinicians value **seamless Host-EHR execution via SMART on FHIR**, but displaying raw JSON payloads wastes a third of the clinician's attention and screen real estate. FHIR R4 synchronization now operates transparently behind a compact `Host EHR Connected · FHIR R4 Auto-Mapped` telemetry pill, freeing the 3-column To-Do Drawer exclusively for clinical value:

| Drawer Column | Patient Drill-Down ("Clinical To-Do & EHR Commit") | Population Command ("Care-Team Delegation To-Do") |
| :--- | :--- | :--- |
| **Col 1 — Action Checklist** | Grouped clinical To-Do list: **Problem List Additions**, **Medication & Safety Changes**, and **Orders / Prevention** with instant 1-click remove. | Grouped **Care-Team Delegation Queue** by role (**PharmD**, **RN Care Manager**, **Pre-Visit MD**) with cohort counts & standing protocol tags. |
| **Col 2 — Clinical Narrative** | Cleanly formatted, human-readable **Assessment & Plan Synthesis** (structured clinical typography, zero raw code blocks) + 1-click **Copy to Chart**. | Cleanly formatted **Morning Huddle Clinical Action Brief** spotlighting today's urgent visits and async safety callbacks. |
| **Col 3 — Safety & Human Impact** *(Replaces Raw JSON)* | **Pre-Commit Safety Verification** (allergy, renal dosing, K⁺ monitoring, benign SGLT2i dip guidance) + **Plain-Language Patient After-Visit Takeaway (AVS)**. | **Care-Team Workload Estimate** (PharmD / RN / MD effort), **Standing-Order Safety Guardrails**, and **Projected Clinical Yield** (events averted, Stars, harms cleared). |
