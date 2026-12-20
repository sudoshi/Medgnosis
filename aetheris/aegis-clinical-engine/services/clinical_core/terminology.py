"""Canonical LOINC, UCUM & RxNorm Terminology Normalization Registry."""

from __future__ import annotations

# Canonical LOINC -> (analyte_key, organ_panel, display_name, standard_unit)
LOINC_TO_ANALYTE: dict[str, tuple[str, str, str, str]] = {
    "98979-8": ("egfr", "renal", "eGFR (CKD-EPI)", "mL/min"),
    "2160-0":  ("scr", "renal", "Creatinine", "mg/dL"),
    "14959-1": ("uacr", "renal", "Urine ACR", "mg/g"),
    "3094-0":  ("bun", "renal", "BUN", "mg/dL"),
    "2823-3":  ("k", "renal", "Potassium (K+)", "mEq/L"),
    "2028-9":  ("co2", "renal", "Bicarbonate (CO2)", "mEq/L"),
    "2951-2":  ("na", "renal", "Sodium (Na+)", "mEq/L"),
    "2075-0":  ("cl", "renal", "Chloride (Cl-)", "mEq/L"),
    "17861-6": ("ca", "renal", "Calcium (Ca2+)", "mg/dL"),
    "3016-3":  ("tsh", "renal", "TSH", "mIU/L"),
    "3024-7":  ("ft4", "renal", "Free T4", "ng/dL"),
    "1742-6":  ("alt", "hepatic", "ALT (SGPT)", "U/L"),
    "1920-8":  ("ast", "hepatic", "AST (SGOT)", "U/L"),
    "2324-2":  ("ggt", "hepatic", "GGT", "U/L"),
    "6768-6":  ("alp", "hepatic", "Alk Phos (ALP)", "U/L"),
    "1975-2":  ("tbili", "hepatic", "Total Bilirubin", "mg/dL"),
    "1751-7":  ("alb", "hepatic", "Albumin", "g/dL"),
    "2885-2":  ("tprot", "hepatic", "Total Protein", "g/dL"),
    "33762-6": ("bnp", "hepatic", "NT-proBNP", "pg/mL"),
    "4548-4":  ("hba1c", "cardiometabolic", "HbA1c", "%"),
    "1558-6":  ("fpg", "cardiometabolic", "Fasting Glucose", "mg/dL"),
    "13457-7": ("ldl", "cardiometabolic", "LDL-C", "mg/dL"),
    "2571-8":  ("tg", "cardiometabolic", "Triglycerides", "mg/dL"),
    "2085-9":  ("hdl", "cardiometabolic", "HDL-C", "mg/dL"),
    "43396-1": ("nonhdl", "cardiometabolic", "Non-HDL-C", "mg/dL"),
    "30522-7": ("hscrp", "cardiometabolic", "hs-CRP", "mg/L"),
    "3084-1":  ("uric", "cardiometabolic", "Uric Acid", "mg/dL"),
    "718-7":   ("hgb", "hematology", "Hemoglobin", "g/dL"),
    "4544-3":  ("hct", "hematology", "Hematocrit", "%"),
    "787-2":   ("mcv", "hematology", "MCV", "fL"),
    "788-0":   ("rdw", "hematology", "RDW", "%"),
    "777-3":   ("plt", "hematology", "Platelets", "x10^3/uL"),
    "6690-2":  ("wbc", "hematology", "WBC", "x10^3/uL"),
    # Vitals
    "8480-6":  ("sbp", "vitals", "Systolic BP", "mmHg"),
    "8462-4":  ("dbp", "vitals", "Diastolic BP", "mmHg"),
    "29463-7": ("weight", "vitals", "Body Weight", "kg"),
    "39156-5": ("bmi", "vitals", "BMI", "kg/m2"),
}

ANALYTE_TO_LOINC: dict[str, str] = {v[0]: k for k, v in LOINC_TO_ANALYTE.items()}

# RxNorm Ingredient -> Canonical Pharmacological Class
INGREDIENT_TO_CLASS: dict[str, str] = {
    "ibuprofen": "NSAID",
    "naproxen": "NSAID",
    "meloxicam": "NSAID",
    "celecoxib": "NSAID",
    "diclofenac_oral": "NSAID",
    "losartan": "ARB",
    "valsartan": "ARB",
    "irbesartan": "ARB",
    "lisinopril": "ACEI",
    "enalapril": "ACEI",
    "ramipril": "ACEI",
    "hydrochlorothiazide": "THIAZIDE",
    "hctz": "THIAZIDE",
    "chlorthalidone": "THIAZIDE",
    "furosemide": "LOOP_DIURETIC",
    "spironolactone": "MRA",
    "eplerenone": "MRA",
    "metformin": "BIGUANIDE",
    "empagliflozin": "SGLT2I",
    "dapagliflozin": "SGLT2I",
    "semaglutide": "GLP1RA",
    "atorvastatin": "STATIN",
    "rosuvastatin": "STATIN",
    "simvastatin": "STATIN",
    "amlodipine": "CCB",
    "metoprolol": "BETA_BLOCKER",
    "aspirin": "ANTIPLATELET",
    "apixaban": "DOAC",
    "rivaroxaban": "DOAC",
    "levothyroxine": "THYROID_HORMONE",
}


def normalize_unit(analyte_key: str, value: float, unit: str) -> tuple[float, str]:
    """Deterministic UCUM unit normalization to canonical US clinical units."""
    u = unit.strip().lower()
    if analyte_key == "scr" and u in ("umol/l", "µmol/l"):
        return round(value / 88.4, 2), "mg/dL"
    if analyte_key in ("fpg", "glucose") and u == "mmol/l":
        return round(value * 18.018, 1), "mg/dL"
    if analyte_key in ("ldl", "hdl", "nonhdl") and u == "mmol/l":
        return round(value * 38.67, 1), "mg/dL"
    if analyte_key == "tg" and u == "mmol/l":
        return round(value * 88.57, 1), "mg/dL"
    if analyte_key == "weight" and u in ("lb", "lbs", "[lb_av]"):
        return round(value * 0.453592, 1), "kg"
    return value, unit


def classify_drug(ingredient: str) -> str:
    key = ingredient.strip().lower().replace(" ", "_")
    return INGREDIENT_TO_CLASS.get(key, "OTHER")
