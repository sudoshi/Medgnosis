"""
Layer 2B: Deterministic Hard Drug-Organ Safety & Allergy Guardrail Engine.
NEVER delegated to an LLM — enforces zero-override clinical safety rules.
"""

from __future__ import annotations

from .calculators import calc_cha2ds2_vasc, calc_cockcroft_gault
from .models import MedicationRecord, PatientClinicalState, SafetyHazard
from .terminology import classify_drug


def _latest(state: PatientClinicalState, key: str) -> float | None:
    pts = state.observations.get(key)
    return pts[-1].value if pts else None


def _all_meds_including_extracted(state: PatientClinicalState) -> list[MedicationRecord]:
    meds = list(state.medications)
    existing_ingredients = {m.ingredient.lower() for m in meds}
    for f in state.extracted_facts:
        if f.category == "otc_medication" and f.verified_span:
            drug = str(f.payload.get("drug", "")).lower()
            if drug and drug not in existing_ingredients:
                meds.append(
                    MedicationRecord(
                        med_id=f"ext-{f.fact_id}",
                        name=f"{drug.title()} {f.payload.get('mg', '')} mg OTC".strip(),
                        rxnorm_code=str(f.payload.get("rxnorm", "")),
                        ingredient=drug,
                        drug_class=classify_drug(drug),
                        daily_dose_mg=float(f.payload.get("mg", 0) or 0),
                        dose_text=str(f.payload.get("freq", "OTC PRN")),
                        source="medgemma_extracted",
                        source_ref=f.source_document_ref,
                        quote_span=f.quote_span,
                    )
                )
    return meds


def evaluate_safety_hazards(state: PatientClinicalState) -> list[SafetyHazard]:
    """Run all deterministic drug-organ, renal-cap, GI-bleed, and stroke safety checks."""
    hazards: list[SafetyHazard] = []
    meds = _all_meds_including_extracted(state)
    classes = {m.drug_class for m in meds}
    egfr = _latest(state, "egfr")
    scr = _latest(state, "scr")
    k_val = _latest(state, "k")
    weight = _latest(state, "weight") or 80.0
    hgb = _latest(state, "hgb")
    mcv_pts = state.observations.get("mcv", [])
    tsh = _latest(state, "tsh")
    ldl = _latest(state, "ldl")

    # 1. Triple Whammy Nephrotoxic Triad (NSAID + ACEi/ARB + Diuretic)
    has_nsaid = "NSAID" in classes
    has_raas = bool(classes & {"ARB", "ACEI"})
    has_diuretic = bool(classes & {"THIAZIDE", "LOOP_DIURETIC", "MRA"})
    if has_nsaid and has_raas and has_diuretic:
        triad = [m for m in meds if m.drug_class in {"NSAID", "ARB", "ACEI", "THIAZIDE", "LOOP_DIURETIC", "MRA"}]
        hazards.append(
            SafetyHazard(
                hazard_id="haz-triple-whammy",
                cluster_id="harm-triple-whammy",
                title='Active "Triple Whammy" Nephrotoxicity (NSAID + RAAS + Diuretic)',
                severity="critical",
                detail=(
                    f"Concurrent {', '.join(m.name for m in triad)} impairs both afferent and efferent glomerular autoregulation"
                    + (f" (eGFR {egfr}, K+ {k_val})." if egfr is not None else ".")
                ),
                owner="PharmD + PCP",
                trigger_meds=[m.med_id for m in triad],
                trigger_analytes=["egfr", "scr", "bun", "k"],
                evidence_refs=[m.source_ref for m in triad if m.source_ref],
            )
        )

    # 2. FDA Renal-Dosing Cap Breaches (Metformin & DOACs)
    for m in meds:
        if m.ingredient.lower() == "metformin" and egfr is not None:
            if egfr < 30:
                hazards.append(
                    SafetyHazard(
                        hazard_id="haz-metformin-contra",
                        cluster_id="harm-renal-cap",
                        title=f"CRITICAL: Metformin Contraindicated at eGFR {egfr}",
                        severity="critical",
                        detail="FDA boxed contraindication: discontinue Metformin immediately when eGFR < 30 mL/min.",
                        owner="PharmD Urgent",
                        trigger_meds=[m.med_id],
                        trigger_analytes=["egfr", "scr", "co2"],
                    )
                )
            elif egfr < 45 and m.daily_dose_mg > 1000:
                hazards.append(
                    SafetyHazard(
                        hazard_id="haz-metformin-cap",
                        cluster_id="harm-renal-cap",
                        title=f"Metformin Renal Overdose ({int(m.daily_dose_mg)} mg/d at eGFR {egfr})",
                        severity="critical",
                        detail="FDA/KDIGO ceiling is <= 1000 mg/day when eGFR is 30-44 mL/min. Reduce dose by 50% immediately.",
                        owner="PharmD Urgent",
                        trigger_meds=[m.med_id],
                        trigger_analytes=["egfr", "scr", "co2"],
                    )
                )
        if m.ingredient.lower() == "rivaroxaban" and scr is not None:
            crcl = calc_cockcroft_gault(scr, state.age, weight, state.sex)
            if crcl <= 50 and m.daily_dose_mg >= 20:
                hazards.append(
                    SafetyHazard(
                        hazard_id="haz-doac-cap",
                        cluster_id="harm-renal-cap",
                        title=f"Rivaroxaban Unadjusted for CrCl {crcl} mL/min",
                        severity="critical",
                        detail="AFib dosing requires reduction from 20 mg to 15 mg daily with dinner when CrCl <= 50.",
                        owner="PharmD Urgent",
                        trigger_meds=[m.med_id],
                        trigger_analytes=["egfr", "scr"],
                    )
                )

    # 3. Acute Hyperkalemia Toxicity (K+ >= 5.2)
    if k_val is not None and k_val >= 5.2:
        k_drivers = [m for m in meds if m.drug_class in {"MRA", "ARB", "ACEI", "NSAID"}]
        hazards.append(
            SafetyHazard(
                hazard_id="haz-hyperkalemia",
                cluster_id="harm-renal-cap",
                title=f"Iatrogenic Hyperkalemia Alert (K+ {k_val} mEq/L)",
                severity="critical",
                detail=f"Elevated potassium {k_val} mEq/L with {', '.join(m.name for m in k_drivers) or 'CKD'}. Urgent callback, ECG & hold MRA/NSAID.",
                owner="Urgent RN/PharmD Callback",
                trigger_meds=[m.med_id for m in k_drivers],
                trigger_analytes=["k", "egfr"],
            )
        )

    # 4. Microcytic Anemia / Occult GI Loss + Overdue Colorectal Screen
    mcv_drop = (mcv_pts[-1].value - mcv_pts[0].value) if len(mcv_pts) >= 2 else 0.0
    hgb_thresh = 13.5 if state.sex.upper() == "M" else 12.0
    crc_overdue = state.age >= 45 and (state.last_colonoscopy_years is None or state.last_colonoscopy_years > 10)
    if hgb is not None and hgb < hgb_thresh and mcv_drop <= -5.0 and crc_overdue:
        hazards.append(
            SafetyHazard(
                hazard_id="haz-gi-anemia",
                cluster_id="harm-gi-anemia",
                title="Occult GI Blood Loss Alert + Overdue Colonoscopy",
                severity="critical",
                detail=f"Falling Hgb ({hgb}) + MCV drop ({mcv_drop:+.0f} fL) + overdue CRC screen upgrades screening to Diagnostic Colonoscopy.",
                owner="PCP -> Fast-Track GI",
                trigger_meds=[m.med_id for m in meds if m.drug_class == "NSAID"],
                trigger_analytes=["hgb", "mcv", "rdw"],
            )
        )

    # 5. Unanticoagulated AFib Stroke Gap
    has_afib = any(f.category == "external_ecg_dx" and "afib" in str(f.payload).lower() for f in state.extracted_facts) or any(
        c.icd10.startswith("I48") for c in state.listed_conditions
    )
    if has_afib and "DOAC" not in classes:
        has_htn = any(c.icd10 == "I10" for c in state.listed_conditions) or (_latest(state, "sbp") or 0) >= 140
        has_hf = (_latest(state, "bnp") or 0) >= 300
        score = calc_cha2ds2_vasc(state.age, state.sex, chf=has_hf, htn=has_htn)
        if score >= 2:
            hazards.append(
                SafetyHazard(
                    hazard_id="haz-afib-nodoac",
                    cluster_id="harm-afib-nodoc",
                    title=f"Unanticoagulated AFib Stroke Gap (CHA2DS2-VASc = {score})",
                    severity="critical",
                    detail="AFib detected with high stroke risk and NO DOAC active (Aspirin monotherapy is Class 3 HARM).",
                    owner="PCP Urgent",
                    trigger_meds=[m.med_id for m in meds if m.drug_class == "ANTIPLATELET"],
                    trigger_analytes=["bnp", "egfr"],
                )
            )

    # 6. Endocrine-Lipid Trap (Overt Hypothyroidism Driving Secondary LDL >= 160)
    if tsh is not None and tsh >= 10.0 and ldl is not None and ldl >= 160.0:
        hazards.append(
            SafetyHazard(
                hazard_id="haz-thyroid-lipid-trap",
                cluster_id="harm-endocrine-lipid",
                title=f"Overt Hypothyroidism (TSH {tsh}) Driving Secondary LDL {int(ldl)}",
                severity="critical",
                detail="AHA/ACC mandates treating overt hypothyroidism with Levothyroxine BEFORE initiating/escalating statin (avoids myopathy).",
                owner="PCP Today",
                trigger_analytes=["tsh", "ft4", "ldl", "tg"],
            )
        )

    return hazards


def check_proposed_drug_safety(state: PatientClinicalState, proposed_ingredient: str, daily_dose_mg: float = 0.0) -> list[str]:
    """Layer 4 Verification Gate hook: returns list of hard safety violations (empty = safe)."""
    violations: list[str] = []
    ing = proposed_ingredient.strip().lower()
    drug_class = classify_drug(ing)
    egfr = _latest(state, "egfr")
    k_val = _latest(state, "k")
    tsh = _latest(state, "tsh")

    # Allergy & Intolerance Veto
    if drug_class in set(state.allergy_classes) or any(ing in a.lower() for a in state.allergies):
        violations.append(f"ALLERGY_VETO: '{proposed_ingredient}' violates documented allergy/intolerance ({', '.join(state.allergies)}).")

    # Renal Cap Vetoes
    if ing == "metformin" and egfr is not None:
        if egfr < 30:
            violations.append(f"RENAL_CAP_VETO: Metformin contraindicated at eGFR {egfr} (<30).")
        elif egfr < 45 and daily_dose_mg > 1000:
            violations.append(f"RENAL_CAP_VETO: Metformin {daily_dose_mg} mg/d exceeds FDA 1000 mg/d ceiling at eGFR {egfr}.")

    if drug_class == "NSAID" and egfr is not None and egfr < 60:
        violations.append(f"NEPHROTOXIC_VETO: Oral NSAID '{proposed_ingredient}' contraindicated in CKD (eGFR {egfr}).")

    if drug_class in {"MRA", "ACEI", "ARB"} and k_val is not None and k_val >= 5.3:
        violations.append(f"HYPERKALEMIA_VETO: Do not initiate/escalate {drug_class} while K+ is {k_val} mEq/L (>=5.3).")

    if drug_class == "STATIN" and tsh is not None and tsh >= 10.0 and "THYROID_HORMONE" not in {m.drug_class for m in state.medications}:
        violations.append(f"HYPOTHYROID_MYOPATHY_VETO: Defer statin initiation until overt hypothyroidism (TSH {tsh}) is treated with Levothyroxine.")

    return violations
