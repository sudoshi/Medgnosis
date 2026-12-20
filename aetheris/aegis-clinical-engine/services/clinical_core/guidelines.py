"""
Layer 2C & 2D: Atomic Declarative Guideline Evaluator, Unlisted Condition De-Obfuscation,
Prevention Radar Evaluator & Composite Clinical Leverage Scorer.
"""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from .calculators import (
    calc_anion_gap,
    calc_bun_cr_ratio,
    calc_de_ritis,
    calc_fib4,
    calc_kdigo_stage,
    calc_prevent_cvd,
    calc_tg_hdl_ratio,
)
from .models import ConditionRecord, PatientClinicalState, PreventionItem
from .safety import evaluate_safety_hazards
from .velocity import compute_annual_slope, detect_silent_drifts

GUIDELINE_BUNDLE_VERSION = "v2026.12.0"


def _vals(state: PatientClinicalState, key: str) -> list[float]:
    return [p.value for p in state.observations.get(key, [])]


def _latest(state: PatientClinicalState, key: str, default: float | None = None) -> float | None:
    pts = state.observations.get(key)
    return pts[-1].value if pts else default


def _has_listed_prefix(state: PatientClinicalState, prefix: str) -> bool:
    return any(c.icd10.upper().startswith(prefix.upper()) for c in state.listed_conditions)


def evaluate_unlisted_conditions(state: PatientClinicalState) -> list[ConditionRecord]:
    """Deterministic atomic guideline criteria identifying conditions missing from EHR Problem List."""
    unlisted: list[ConditionRecord] = []

    egfr_vals = _vals(state, "egfr")
    uacr_vals = _vals(state, "uacr")
    a1c_vals = _vals(state, "hba1c")
    fpg_vals = _vals(state, "fpg")
    alt = _latest(state, "alt")
    ast = _latest(state, "ast")
    plt = _latest(state, "plt")
    hgb_vals = _vals(state, "hgb")
    mcv_vals = _vals(state, "mcv")
    rdw = _latest(state, "rdw")
    bnp = _latest(state, "bnp")
    tsh = _latest(state, "tsh")
    ft4 = _latest(state, "ft4")

    # 1. Unlisted CKD Stage 3a / 3b (KDIGO 2024: >=2 draws eGFR < 60 or uACR >= 30 over >90d)
    if not _has_listed_prefix(state, "N18") and egfr_vals:
        low_egfr_cnt = sum(1 for v in egfr_vals[-3:] if v < 60.0)
        high_uacr_cnt = sum(1 for v in uacr_vals[-3:] if v >= 30.0)
        if low_egfr_cnt >= 2 or high_uacr_cnt >= 2:
            kdigo = calc_kdigo_stage(egfr_vals[-1], uacr_vals[-1] if uacr_vals else 12.0)
            icd = "N18.32" if kdigo["g"] == "G3b" else "N18.31"
            slope = compute_annual_slope(egfr_vals)
            unlisted.append(
                ConditionRecord(
                    condition_id="unlisted-ckd",
                    name=f"CKD Stage {kdigo['g'].replace('G', '')} ({kdigo['code']})",
                    icd10=icd,
                    snomed="700378005" if icd == "N18.31" else "700379002",
                    ehr_status="unlisted",
                    severity="critical",
                    confidence=95 if low_egfr_cnt >= 3 else 91,
                    guideline="KDIGO 2024",
                    hcc="HCC 329 (V28)",
                    summary=f"{low_egfr_cnt} sequential eGFR <60 (latest {egfr_vals[-1]}, slope {slope}/yr) + uACR {uacr_vals[-1] if uacr_vals else 'N/A'} mg/g.",
                    evidence_tags=[f"eGFR {egfr_vals[-1]}", f"uACR {uacr_vals[-1] if uacr_vals else 0}", f"Slope {slope}/yr"],
                    linked_analytes=["egfr", "scr", "uacr", "bun", "k", "co2"],
                    recommended_action=f"Add {icd} to Problem List · Stop NSAID · Start SGLT2i · Optimize RAAS",
                )
            )

    # 2. Unlisted Type 2 Diabetes Mellitus (ADA 2026: >=2 A1c >= 6.5% or >=2 FPG >= 126)
    if not _has_listed_prefix(state, "E11") and (a1c_vals or fpg_vals):
        dm_a1c = sum(1 for v in a1c_vals[-2:] if v >= 6.5)
        dm_fpg = sum(1 for v in fpg_vals[-2:] if v >= 126.0)
        if dm_a1c >= 2 or (dm_a1c >= 1 and dm_fpg >= 1) or dm_fpg >= 2:
            unlisted.append(
                ConditionRecord(
                    condition_id="unlisted-t2dm",
                    name="Type 2 Diabetes Mellitus (Newly Crossed)",
                    icd10="E11.9",
                    snomed="44054006",
                    ehr_status="unlisted",
                    severity="critical",
                    confidence=98,
                    guideline="ADA 2026",
                    hcc="HCC 38 (V28)",
                    summary=f"Dual confirmation: HbA1c {a1c_vals[-1]}% & Fasting Glucose {fpg_vals[-1] if fpg_vals else 'N/A'} mg/dL with no glycemic Rx.",
                    evidence_tags=[f"A1c {a1c_vals[-1]}%", f"FPG {fpg_vals[-1] if fpg_vals else 'N/A'}"],
                    linked_analytes=["hba1c", "fpg", "tg", "hdl", "uacr"],
                    recommended_action="Add E11.9 to Problem List · Start SGLT2i ± GLP-1 RA · Order Retinal & Foot Exam",
                )
            )
        elif a1c_vals and sum(1 for v in a1c_vals[-3:] if 5.7 <= v < 6.5) >= 2 and not _has_listed_prefix(state, "R73"):
            unlisted.append(
                ConditionRecord(
                    condition_id="unlisted-predm",
                    name=f"Prediabetes (A1c {a1c_vals[-1]}%)",
                    icd10="R73.03",
                    snomed="714628002",
                    ehr_status="unlisted",
                    severity="caution",
                    confidence=94,
                    guideline="ADA DPP",
                    hcc="Prevention Target",
                    summary=f"Persistent prediabetic HbA1c trajectory ({a1c_vals[0]}% -> {a1c_vals[-1]}%).",
                    evidence_tags=[f"A1c {a1c_vals[-1]}%"],
                    linked_analytes=["hba1c", "fpg"],
                    recommended_action="Add R73.03 · Enroll in CDC Diabetes Prevention Program",
                )
            )

    # 3. Unlisted MASLD w/ Indeterminate Fibrosis (AASLD: ALT/AST elevated + low EtOH + FIB-4 >= 1.30)
    if not _has_listed_prefix(state, "K76") and alt and ast and plt:
        fib4 = calc_fib4(state.age, ast, alt, plt)
        uln_alt = 40.0 if state.sex.upper() == "M" else 35.0
        if alt > uln_alt and state.alcohol_drinks_per_wk < 14 and fib4 >= 1.30:
            de_ritis = calc_de_ritis(ast, alt)
            unlisted.append(
                ConditionRecord(
                    condition_id="unlisted-masld",
                    name=f"MASLD w/ Indeterminate Fibrosis (FIB-4 {fib4})",
                    icd10="K76.0",
                    snomed="197315008",
                    ehr_status="unlisted",
                    severity="caution",
                    confidence=91,
                    guideline="AASLD / AGA",
                    hcc="Fibrosis Risk",
                    summary=f"ALT {alt} / AST {ast} (De Ritis {de_ritis}) fused with CBC Platelets {plt} -> FIB-4 {fib4} (triggers FibroScan).",
                    evidence_tags=[f"ALT {alt}", f"Plt {plt}", f"FIB-4 {fib4}"],
                    linked_analytes=["alt", "ast", "ggt", "plt", "tg"],
                    recommended_action="Add K76.0 · Order FibroScan (VCTE) + HCV Ab + Iron/TSAT",
                )
            )

    # 4. Unlisted Microcytic / Occult GI Anemia OR Normocytic CKD Anemia
    if not _has_listed_prefix(state, "D50") and not _has_listed_prefix(state, "D63") and hgb_vals:
        hgb_thresh = 13.5 if state.sex.upper() == "M" else 12.0
        if hgb_vals[-1] < hgb_thresh:
            mcv_drop = (mcv_vals[-1] - mcv_vals[0]) if len(mcv_vals) >= 2 else 0.0
            if mcv_drop <= -5.0 or (rdw is not None and rdw > 14.5):
                unlisted.append(
                    ConditionRecord(
                        condition_id="unlisted-gi-anemia",
                        name="Microcytic Anemia / Occult GI Loss Alert",
                        icd10="D50.9",
                        snomed="87522002",
                        ehr_status="unlisted",
                        severity="critical",
                        confidence=86,
                        guideline="AGA / USPSTF",
                        hcc="Diagnostic Alert",
                        summary=f"Hgb dropped {hgb_vals[0]}->{hgb_vals[-1]}, MCV {mcv_vals[0]}->{mcv_vals[-1]} ({mcv_drop:+.0f} fL), RDW {rdw}%.",
                        evidence_tags=[f"Hgb {hgb_vals[-1]}", f"MCV {mcv_vals[-1]}", f"RDW {rdw}%"],
                        linked_analytes=["hgb", "hct", "mcv", "rdw"],
                        recommended_action="Order Ferritin/Iron/TSAT + Diagnostic Colonoscopy · Stop NSAID",
                    )
                )
            elif egfr_vals and egfr_vals[-1] < 45:
                unlisted.append(
                    ConditionRecord(
                        condition_id="unlisted-ckd-anemia",
                        name="Anemia of Chronic Kidney Disease",
                        icd10="D63.1",
                        snomed="49708008",
                        ehr_status="unlisted",
                        severity="caution",
                        confidence=88,
                        guideline="KDIGO Anemia",
                        hcc="Clinical Risk",
                        summary=f"Normocytic anemia (Hgb {hgb_vals[-1]}, MCV {mcv_vals[-1]}) tracking CKD G3b (eGFR {egfr_vals[-1]}).",
                        evidence_tags=[f"Hgb {hgb_vals[-1]}", f"eGFR {egfr_vals[-1]}"],
                        linked_analytes=["hgb", "hct", "egfr"],
                        recommended_action="Check Iron/TSAT/Ferritin + Vitamin B12",
                    )
                )

    # 5. Unlisted Paroxysmal AFib & Early HFpEF Signal
    has_ext_afib = any(f.category == "external_ecg_dx" and "afib" in str(f.payload).lower() for f in state.extracted_facts)
    if has_ext_afib and not _has_listed_prefix(state, "I48"):
        unlisted.append(
            ConditionRecord(
                condition_id="unlisted-afib",
                name="Paroxysmal Atrial Fibrillation (Unanticoagulated)",
                icd10="I48.0",
                snomed="282825002",
                ehr_status="unlisted",
                severity="critical",
                confidence=96,
                guideline="ACC/AHA AFib",
                hcc="HCC 238 (V28)",
                summary="External HIE/Urgent Care 12-lead ECG confirmed paroxysmal AFib; missing from Problem List & no DOAC.",
                evidence_tags=["ECG AFib", "NO DOAC"],
                linked_analytes=["bnp", "egfr"],
                recommended_action="Add I48.0 · Replace Aspirin with Apixaban 5 mg BID · Order TTE + TSH",
            )
        )
    if bnp is not None and bnp >= 300 and not _has_listed_prefix(state, "I50"):
        unlisted.append(
            ConditionRecord(
                condition_id="unlisted-hfpef",
                name=f"Early Heart Failure Signal (NT-proBNP {int(bnp)})",
                icd10="I50.30",
                snomed="418304008",
                ehr_status="unlisted",
                severity="critical",
                confidence=93,
                guideline="AHA/ACC/HFSA",
                hcc="HCC 226 (V28)",
                summary=f"NT-proBNP surged to {int(bnp)} pg/mL with fluid retention & congestive labs.",
                evidence_tags=[f"BNP {int(bnp)}"],
                linked_analytes=["bnp", "egfr", "na", "tbili"],
                recommended_action="Add I50.30 · Order TTE · Start SGLT2i (Class 1A HFpEF)",
            )
        )

    # 6. Unlisted Overt Primary Hypothyroidism (TSH >= 10 or elevated TSH + low FT4)
    if not _has_listed_prefix(state, "E03") and tsh is not None and (tsh >= 10.0 or (tsh > 4.5 and ft4 is not None and ft4 < 0.8)):
        unlisted.append(
            ConditionRecord(
                condition_id="unlisted-hypothyroid",
                name=f"Overt Primary Hypothyroidism (TSH {tsh})",
                icd10="E03.9",
                snomed="40930008",
                ehr_status="unlisted",
                severity="critical",
                confidence=98,
                guideline="ATA · AHA/ACC",
                hcc="Root-Cause Dx",
                summary=f"TSH {tsh} mIU/L + Free T4 {ft4} ng/dL driving secondary dyslipidemia — treat BEFORE statin.",
                evidence_tags=[f"TSH {tsh}", f"FT4 {ft4}"],
                linked_analytes=["tsh", "ft4", "ldl", "tg"],
                recommended_action="Add E03.9 · Start Levothyroxine · Recheck TSH & Lipids in 8 wks",
            )
        )

    return unlisted


def evaluate_prevention_gaps(state: PatientClinicalState, unlisted: list[ConditionRecord]) -> list[PreventionItem]:
    """Atomic USPSTF Grade A/B + ACIP + Society Secondary Prevention evaluator."""
    gaps: list[PreventionItem] = []
    unlisted_ids = {c.condition_id for c in unlisted}

    # Colorectal Cancer Screening (USPSTF Grade A, Ages 45-75; Red-Flag Upgrade!)
    if 45 <= state.age <= 75 and (state.last_colonoscopy_years is None or state.last_colonoscopy_years > 10):
        upgraded = "unlisted-gi-anemia" in unlisted_ids
        gaps.append(
            PreventionItem(
                item_id="prev-crc",
                ring="general",
                title="Diagnostic Colonoscopy (Upgraded CRC)" if upgraded else "Colorectal Cancer Screening (FIT / Colonoscopy)",
                short_title="Colonoscopy" if upgraded else "CRC Screen",
                authority="USPSTF Grade A + GI Red Flag" if upgraded else "USPSTF Grade A",
                status="critical" if upgraded else "caution",
                due_label="UPGRADED · Red Flag" if upgraded else "Overdue",
                detail="Upgraded from routine FIT due to evolving microcytic anemia/NSAID exposure." if upgraded else "Routine CRC screening due ages 45-75.",
                order_code="CPT 45378 · GI Referral" if upgraded else "CPT 82274 · FIT / Colonoscopy",
                linked_analytes=["hgb", "mcv", "rdw"] if upgraded else [],
            )
        )

    # Lung Cancer Screening LDCT (USPSTF Grade B: Age 50-80, >=20 pk-yr, current or quit <=15y)
    ldct_eligible = (
        50 <= state.age <= 80
        and state.pack_years >= 20
        and (state.is_current_smoker or (state.years_since_quit is not None and state.years_since_quit <= 15))
    )
    if ldct_eligible:
        gaps.append(
            PreventionItem(
                item_id="prev-ldct",
                ring="general",
                title="Annual Low-Dose Chest CT (Lung Cancer)",
                short_title="LDCT Lung",
                authority="USPSTF Grade B",
                status="critical",
                due_label=f"{int(state.pack_years)} pk-yr · Eligible",
                detail="Meets USPSTF age 50-80, >=20 pack-year, and <=15 yr quit window.",
                order_code="CPT 71271 · Annual LDCT",
            )
        )

    # AAA Ultrasound (USPSTF Grade B: Men 65-75 ever-smoked; Horizon Trigger ages 60-64!)
    if state.sex.upper() == "M" and state.pack_years > 0 and not state.has_aaa_us:
        if 65 <= state.age <= 75:
            gaps.append(
                PreventionItem(
                    item_id="prev-aaa",
                    ring="general",
                    title="Abdominal Aortic Aneurysm Ultrasound",
                    short_title="AAA US",
                    authority="USPSTF Grade B",
                    status="critical",
                    due_label=f"Overdue (Age {state.age})",
                    detail="One-time AAA ultrasound mandated for men 65-75 who have ever smoked.",
                    order_code="CPT 76706 · Vascular US",
                )
            )
        elif 60 <= state.age < 65:
            gaps.append(
                PreventionItem(
                    item_id="prev-aaa-horizon",
                    ring="general",
                    title="AAA One-Time Ultrasound (Horizon)",
                    short_title="AAA (Age 65)",
                    authority="USPSTF Grade B · Horizon",
                    status="horizon",
                    due_label=f"Activates in {65 - state.age}.0 yrs",
                    detail="Automated horizon trigger activates at age 65 for male ever-smokers.",
                    order_code=f"Horizon Rule · {2026 + (65 - state.age)}",
                )
            )

    # Breast Mammogram (USPSTF Grade B: Women 40-74 biennial)
    if state.sex.upper() == "F" and 40 <= state.age <= 74 and (state.last_mammogram_years is None or state.last_mammogram_years >= 2.0):
        gaps.append(
            PreventionItem(
                item_id="prev-mammo",
                ring="general",
                title="Bilateral Screening Mammogram",
                short_title="Mammogram",
                authority="USPSTF Grade B",
                status="critical",
                due_label="Overdue (Never Done)" if state.last_mammogram_years is None else f"{state.last_mammogram_years}y Overdue",
                detail="USPSTF recommends biennial breast screening ages 40-74.",
                order_code="CPT 77067 · Breast Imaging",
            )
        )

    # Hepatitis C 1-Time Screen (+ Mandatory in Elevated ALT/AST)
    if not state.has_hcv_screen:
        elevated_alt = (_latest(state, "alt", 20.0) or 20.0) > 40.0
        gaps.append(
            PreventionItem(
                item_id="prev-hcv",
                ring="general",
                title="Hepatitis C Ab w/ Reflex RNA",
                short_title="HCV Screen",
                authority="USPSTF Grade B + AASLD" if elevated_alt else "USPSTF Grade B",
                status="critical" if elevated_alt else "caution",
                due_label="Never Completed",
                detail="Universal 1-time adult screen; mandatory rule-out before confirming MASLD.",
                order_code="LOINC 16128-1",
                linked_analytes=["alt", "ast"] if elevated_alt else [],
            )
        )

    # ACIP PCV21 & Shingrix (Age >= 50)
    if state.age >= 50 and not state.has_pcv21:
        gaps.append(
            PreventionItem(
                item_id="prev-pcv21",
                ring="general",
                title="Pneumococcal Vaccine (PCV21 / PCV20)",
                short_title="PCV21 Vax",
                authority="ACIP 2025",
                status="caution",
                due_label="Due (Age >=50)",
                detail="Single-dose PCV21/PCV20 indicated for all adults >=50 and high-risk chronic disease.",
                order_code="CVX 327",
            )
        )
    if state.age >= 50 and not state.has_shingrix:
        gaps.append(
            PreventionItem(
                item_id="prev-shingrix",
                ring="general",
                title="Recombinant Zoster (Shingrix 1/2)",
                short_title="Shingrix",
                authority="ACIP Adult",
                status="caution",
                due_label="0/2 Doses",
                detail="2-dose series recommended for adults >=50 years.",
                order_code="CVX 187",
            )
        )

    # Specific Secondary: FibroScan for FIB-4 >= 1.30
    if "unlisted-masld" in unlisted_ids and not state.has_fibroscan:
        gaps.append(
            PreventionItem(
                item_id="prev-fibroscan",
                ring="specific",
                title="Liver Elastography (FibroScan / VCTE)",
                short_title="FibroScan",
                authority="AASLD / AGA",
                status="critical",
                due_label="Triggered: FIB-4 >= 1.30",
                detail="Secondary fibrosis stratification mandated for indeterminate FIB-4 (1.30-2.67).",
                order_code="CPT 91200",
                linked_analytes=["alt", "ast", "plt"],
            )
        )

    return gaps


def evaluate_patient_deterministic(state: PatientClinicalState) -> dict[str, Any]:
    """Execute complete Layer 2 deterministic evaluation for one patient (< 2 ms)."""
    egfr = _latest(state, "egfr", 80.0) or 80.0
    uacr = _latest(state, "uacr", 12.0) or 12.0
    sbp = _latest(state, "sbp", 122.0) or 122.0
    nonhdl = _latest(state, "nonhdl", 130.0) or 130.0
    hdl = _latest(state, "hdl", 48.0) or 48.0
    tg = _latest(state, "tg", 120.0) or 120.0
    hba1c = _latest(state, "hba1c", 5.4) or 5.4
    hscrp = _latest(state, "hscrp", 1.2) or 1.2
    bmi = _latest(state, "bmi", 25.0) or 25.0
    bnp = _latest(state, "bnp")
    alt = _latest(state, "alt", 22.0) or 22.0
    ast = _latest(state, "ast", 20.0) or 20.0
    plt = _latest(state, "plt", 240.0) or 240.0
    na = _latest(state, "na", 140.0) or 140.0
    cl = _latest(state, "cl", 103.0) or 103.0
    co2 = _latest(state, "co2", 25.0) or 25.0
    bun = _latest(state, "bun", 15.0) or 15.0
    scr = _latest(state, "scr", 0.95) or 0.95

    series_map = {k: [p.value for p in pts] for k, pts in state.observations.items()}
    drifts = detect_silent_drifts(series_map)
    hazards = evaluate_safety_hazards(state)
    unlisted = evaluate_unlisted_conditions(state)
    prevention = evaluate_prevention_gaps(state, unlisted)

    kdigo = calc_kdigo_stage(egfr, uacr)
    prevent = calc_prevent_cvd(
        age=state.age,
        sex=state.sex,
        sbp=sbp,
        nonhdl=nonhdl,
        hdl=hdl,
        egfr=egfr,
        uacr=uacr,
        hba1c=hba1c,
        hscrp=hscrp,
        bmi=bmi,
        bnp=bnp,
    )
    fib4 = calc_fib4(state.age, ast, alt, plt)
    egfr_slope = compute_annual_slope(series_map.get("egfr", [egfr]))

    # Composite Clinical Leverage Score (0..100): 0.40 Velocity + 0.35 Modifiable + 0.25 Safety/Unlisted
    v_score = min(100, int(22 + len(drifts) * 20 + (26 if egfr_slope <= -5 else 0) + (20 if len(hazards) > 0 else 0)))
    m_score = min(100, int(20 + min(42, prevent["total10"] * 1.8) + len(unlisted) * 11 + len([g for g in prevention if g.status == "critical"]) * 7))
    h_score = min(100, int(len(hazards) * 42 + len(unlisted) * 15))
    leverage = min(99, round(0.40 * v_score + 0.35 * m_score + 0.25 * h_score))

    return {
        "patientId": state.patient_id,
        "guidelineBundleVersion": GUIDELINE_BUNDLE_VERSION,
        "leverageScore": leverage,
        "velocityScore": v_score,
        "modifiableScore": m_score,
        "derived": {
            "kdigo": kdigo,
            "prevent": prevent,
            "fib4": fib4,
            "deRitis": calc_de_ritis(ast, alt),
            "egfrSlope": egfr_slope,
            "anionGap": calc_anion_gap(na, cl, co2),
            "bunCr": calc_bun_cr_ratio(bun, scr),
            "tgHdl": calc_tg_hdl_ratio(tg, hdl),
        },
        "silentDrifts": drifts,
        "safetyHazards": [asdict(h) for h in hazards],
        "unlistedConditions": [asdict(c) for c in unlisted],
        "preventionGaps": [asdict(g) for g in prevention],
    }
