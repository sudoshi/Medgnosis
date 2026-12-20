#!/usr/bin/env python3
"""
AETHERIS Phase 0 Synthetic US Core FHIR R4 Panel Seeder.
Generates:
  1. Valid US Core FHIR R4 Bundles for our 4 curated clinical archetypes
     (Marcus Vance 62M, Elena Morales 58F, David Okafor 71M, Priya Nair 51F)
     complete with 30-month longitudinal Observations & realistic unstructured DocumentReference notes!
  2. A deterministic 1,648-patient adult primary care cohort (NDJSON + summary index)
     for real-time Layer 2 Population Command sweeps.
"""

from __future__ import annotations

import argparse
import base64
import json
import random
from pathlib import Path
from typing import Any

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from services.clinical_core.terminology import ANALYTE_TO_LOINC

ISO_DATES = [
    "2024-06-15T09:00:00Z",
    "2024-12-12T09:00:00Z",
    "2025-06-10T09:00:00Z",
    "2025-12-11T09:00:00Z",
    "2026-06-14T09:00:00Z",
    "2026-12-20T09:00:00Z",
]


def _make_obs(pid: str, key: str, idx: int, val: float, unit: str) -> dict[str, Any]:
    loinc = ANALYTE_TO_LOINC[key]
    category = "vital-signs" if key in ("sbp", "dbp", "weight", "bmi") else "laboratory"
    return {
        "resource": {
            "resourceType": "Observation",
            "id": f"obs-{pid}-{key}-{idx}",
            "status": "final",
            "category": [{"coding": [{"system": "http://terminology.hl7.org/CodeSystem/observation-category", "code": category}]}],
            "code": {"coding": [{"system": "http://loinc.org", "code": loinc, "display": key}]},
            "subject": {"reference": f"Patient/{pid}"},
            "effectiveDateTime": ISO_DATES[idx],
            "valueQuantity": {"value": val, "unit": unit},
        }
    }


def _make_doc(pid: str, doc_id: str, date_iso: str, doc_type: str, author: str, text: str) -> dict[str, Any]:
    b64 = base64.b64encode(text.encode("utf-8")).decode("ascii")
    return {
        "resource": {
            "resourceType": "DocumentReference",
            "id": doc_id,
            "status": "current",
            "type": {"text": doc_type},
            "subject": {"reference": f"Patient/{pid}"},
            "date": date_iso,
            "author": [{"display": author}],
            "content": [{"attachment": {"contentType": "text/plain", "data": b64}}],
        }
    }


def _build_archetype_bundle(spec: dict[str, Any]) -> dict[str, Any]:
    pid = spec["id"]
    first, last = spec["name"].split(" ", 1)
    entries: list[dict[str, Any]] = [
        {
            "resource": {
                "resourceType": "Patient",
                "id": pid,
                "identifier": [{"system": "https://aetheris.clinical/mrn", "value": spec["mrn"]}],
                "name": [{"family": last, "given": [first]}],
                "gender": "male" if spec["sex"] == "M" else "female",
                "birthDate": spec["dob"],
                "extension": [
                    {
                        "url": "https://aetheris.clinical/ext/clinical-profile",
                        "valueString": json.dumps(spec["meta"]),
                    }
                ],
            }
        }
    ]

    for key, (unit, series) in spec["series"].items():
        for i, v in enumerate(series):
            entries.append(_make_obs(pid, key, i, v, unit))

    for c in spec["conditions"]:
        entries.append(
            {
                "resource": {
                    "resourceType": "Condition",
                    "id": c["id"],
                    "clinicalStatus": {"coding": [{"code": "active"}]},
                    "code": {
                        "text": c["name"],
                        "coding": [
                            {"system": "http://hl7.org/fhir/sid/icd-10-cm", "code": c["icd10"], "display": c["name"]},
                            {"system": "http://snomed.info/sct", "code": c["snomed"]},
                        ],
                    },
                    "subject": {"reference": f"Patient/{pid}"},
                    "note": [{"text": c["note"]}],
                }
            }
        )

    for m in spec["meds"]:
        entries.append(
            {
                "resource": {
                    "resourceType": "MedicationRequest",
                    "id": m["id"],
                    "status": "active",
                    "intent": "order",
                    "medicationCodeableConcept": {
                        "text": m["name"],
                        "coding": [{"system": "http://www.nlm.nih.gov/research/umls/rxnorm", "code": m["rxnorm"]}],
                    },
                    "subject": {"reference": f"Patient/{pid}"},
                    "dosageInstruction": [{"text": m["doseText"]}],
                    "extension": [{"url": "https://aetheris.clinical/ext/daily-dose-mg", "valueDecimal": m["dailyMg"]}],
                }
            }
        )

    for idx, alg in enumerate(spec["allergies"]):
        entries.append(
            {
                "resource": {
                    "resourceType": "AllergyIntolerance",
                    "id": f"alg-{pid}-{idx}",
                    "code": {"text": alg},
                    "patient": {"reference": f"Patient/{pid}"},
                }
            }
        )

    for doc in spec["documents"]:
        entries.append(_make_doc(pid, doc["id"], doc["date"], doc["type"], doc["author"], doc["text"]))

    return {"resourceType": "Bundle", "type": "collection", "id": f"bundle-{pid}", "entry": entries}


ARCHETYPES: list[dict[str, Any]] = [
    {
        "id": "marcus-vance",
        "name": "Marcus Vance",
        "mrn": "SYN-62M-88412",
        "sex": "M",
        "dob": "1964-08-14",
        "meta": {
            "cadence": "today",
            "visitLabel": "Today · 09:30",
            "packYears": 22,
            "yearsSinceQuit": 11,
            "alcoholDrinksPerWk": 5,
            "prematureCadFhx": True,
            "lastColonoscopyYears": 11,
            "hasHcvScreen": False,
            "hasHivScreen": False,
            "hasPcv21": False,
            "hasShingrix": False,
            "lastTdapYears": 12,
            "hasAaaUs": False,
            "homeSbp": 141,
            "homeDbp": 85,
            "waistCm": 104,
            "heightCm": 178,
            "hrBpm": 74,
            "spo2Pct": 98,
        },
        "series": {
            "egfr": ("mL/min", [78, 72, 65, 58, 56, 54]),
            "scr": ("mg/dL", [1.08, 1.16, 1.26, 1.38, 1.43, 1.47]),
            "uacr": ("mg/g", [14, 19, 28, 39, 52, 64]),
            "bun": ("mg/dL", [16, 18, 21, 24, 26, 28]),
            "k": ("mEq/L", [4.1, 4.2, 4.3, 4.5, 4.6, 4.8]),
            "co2": ("mEq/L", [25, 25, 24, 24, 23, 22]),
            "na": ("mEq/L", [140, 139, 140, 139, 138, 139]),
            "cl": ("mEq/L", [102, 103, 102, 103, 104, 104]),
            "ca": ("mg/dL", [9.4, 9.3, 9.3, 9.2, 9.2, 9.1]),
            "alt": ("U/L", [31, 38, 44, 51, 58, 64]),
            "ast": ("U/L", [24, 28, 33, 38, 42, 47]),
            "ggt": ("U/L", [38, 46, 54, 63, 71, 79]),
            "alp": ("U/L", [72, 74, 76, 78, 81, 82]),
            "tbili": ("mg/dL", [0.7, 0.8, 0.8, 0.9, 0.9, 1.0]),
            "alb": ("g/dL", [4.3, 4.3, 4.2, 4.1, 4.1, 4.0]),
            "hba1c": ("%", [5.7, 5.9, 6.1, 6.3, 6.5, 6.8]),
            "fpg": ("mg/dL", [104, 110, 116, 122, 127, 134]),
            "ldl": ("mg/dL", [126, 123, 121, 119, 117, 116]),
            "tg": ("mg/dL", [165, 180, 195, 210, 225, 238]),
            "hdl": ("mg/dL", [44, 42, 41, 39, 38, 37]),
            "nonhdl": ("mg/dL", [159, 159, 160, 161, 162, 164]),
            "hscrp": ("mg/L", [1.8, 2.1, 2.4, 2.9, 3.2, 3.4]),
            "uric": ("mg/dL", [5.8, 6.1, 6.4, 6.8, 7.1, 7.4]),
            "hgb": ("g/dL", [14.8, 14.6, 14.3, 14.0, 13.7, 13.3]),
            "hct": ("%", [44.2, 43.6, 42.8, 41.8, 40.9, 39.8]),
            "mcv": ("fL", [90, 89, 88, 86, 84, 82]),
            "rdw": ("%", [12.6, 12.8, 13.1, 13.6, 14.2, 14.9]),
            "plt": ("x10^3/uL", [228, 216, 205, 194, 182, 172]),
            "wbc": ("x10^3/uL", [6.4, 6.8, 6.5, 6.9, 7.1, 6.7]),
            "sbp": ("mmHg", [132, 136, 138, 142, 144, 146]),
            "dbp": ("mmHg", [82, 84, 84, 86, 88, 88]),
            "weight": ("kg", [88.2, 89.5, 90.4, 91.6, 92.1, 92.8]),
            "bmi": ("kg/m2", [27.8, 28.2, 28.5, 28.9, 29.1, 29.3]),
        },
        "conditions": [
            {"id": "cond-htn", "name": "Essential Hypertension", "icd10": "I10", "snomed": "59621000", "note": "Suboptimally controlled BP 146/88."},
            {"id": "cond-hld", "name": "Hyperlipidemia", "icd10": "E78.5", "snomed": "55822004", "note": "On Atorvastatin 20 mg; LDL 116."},
            {"id": "cond-oa", "name": "Osteoarthritis, Right Knee", "icd10": "M17.11", "snomed": "239873007", "note": "Chronic right knee stiffness."},
        ],
        "meds": [
            {"id": "med-losartan", "name": "Losartan 50 mg", "rxnorm": "979492", "doseText": "50 mg PO daily", "dailyMg": 50},
            {"id": "med-atorvastatin", "name": "Atorvastatin 20 mg", "rxnorm": "617310", "doseText": "20 mg PO daily", "dailyMg": 20},
            {"id": "med-hctz", "name": "Hydrochlorothiazide 12.5 mg", "rxnorm": "310798", "doseText": "12.5 mg PO daily", "dailyMg": 12.5},
        ],
        "allergies": ["Lisinopril (chronic dry cough)"],
        "documents": [
            {
                "id": "doc-marcus-intake-2026",
                "date": "2026-12-20T08:45:00Z",
                "type": "Intake RN Note",
                "author": "S. Holloway, RN",
                "text": "Patient here for routine BP check. Reports right knee morning stiffness — takes OTC Ibuprofen 400 mg 3-4x/week for past 9 months. Home BP log averages 141/85.",
            },
            {
                "id": "doc-marcus-annual-2025",
                "date": "2025-12-11T09:15:00Z",
                "type": "PCP Annual Exam",
                "author": "Dr. Elena Rostova, MD",
                "text": "Social history: former smoker 22 pack-years, quit 11 years ago at age 51. Drinks 4-6 beers/wk. Last colonoscopy age 51 (2015, normal). Father MI age 53.",
            },
        ],
    },
    {
        "id": "elena-morales",
        "name": "Elena Morales",
        "mrn": "SYN-58F-44109",
        "sex": "F",
        "dob": "1968-03-22",
        "meta": {
            "cadence": "async",
            "visitLabel": "Async · Lost 14m",
            "packYears": 0,
            "alcoholDrinksPerWk": 1,
            "lastColonoscopyYears": 11,
            "lastMammogramYears": 3.5,
            "hasHcvScreen": False,
            "hasPcv21": False,
            "hasShingrix": False,
            "homeSbp": 152,
            "homeDbp": 89,
            "waistCm": 102,
            "heightCm": 162,
            "hrBpm": 82,
            "spo2Pct": 97,
        },
        "series": {
            "egfr": ("mL/min", [64, 59, 54, 48, 43, 38]),
            "scr": ("mg/dL", [0.98, 1.06, 1.15, 1.28, 1.40, 1.56]),
            "uacr": ("mg/g", [88, 134, 196, 265, 340, 410]),
            "bun": ("mg/dL", [18, 21, 24, 28, 32, 36]),
            "k": ("mEq/L", [4.3, 4.5, 4.7, 4.9, 5.1, 5.4]),
            "co2": ("mEq/L", [24, 23, 22, 21, 20, 19]),
            "na": ("mEq/L", [139, 139, 138, 138, 137, 138]),
            "cl": ("mEq/L", [103, 104, 104, 105, 106, 107]),
            "alt": ("U/L", [28, 31, 34, 38, 42, 46]),
            "ast": ("U/L", [22, 24, 26, 29, 32, 34]),
            "hba1c": ("%", [7.2, 7.5, 7.8, 8.1, 8.5, 8.9]),
            "fpg": ("mg/dL", [148, 158, 168, 182, 196, 212]),
            "ldl": ("mg/dL", [132, 134, 138, 141, 144, 148]),
            "tg": ("mg/dL", [210, 224, 240, 258, 276, 294]),
            "hdl": ("mg/dL", [44, 43, 42, 41, 40, 39]),
            "nonhdl": ("mg/dL", [174, 179, 186, 193, 199, 207]),
            "hscrp": ("mg/L", [2.6, 2.9, 3.2, 3.6, 4.0, 4.4]),
            "hgb": ("g/dL", [12.8, 12.5, 12.2, 11.9, 11.5, 11.2]),
            "mcv": ("fL", [88, 88, 87, 87, 86, 86]),
            "rdw": ("%", [13.2, 13.3, 13.4, 13.6, 13.8, 14.0]),
            "plt": ("x10^3/uL", [248, 244, 242, 239, 236, 234]),
            "sbp": ("mmHg", [138, 142, 146, 150, 152, 156]),
            "dbp": ("mmHg", [84, 86, 88, 90, 90, 92]),
            "weight": ("kg", [81.0, 81.8, 82.4, 83.2, 83.9, 84.5]),
            "bmi": ("kg/m2", [30.9, 31.2, 31.4, 31.7, 32.0, 32.2]),
        },
        "conditions": [
            {"id": "elena-dm", "name": "Type 2 Diabetes Mellitus", "icd10": "E11.65", "snomed": "44054006", "note": "Uncontrolled A1c 8.9%."},
            {"id": "elena-htn", "name": "Essential Hypertension", "icd10": "I10", "snomed": "59621000", "note": "BP 156/92."},
        ],
        "meds": [
            {"id": "elena-metformin", "name": "Metformin 1000 mg", "rxnorm": "861004", "doseText": "1000 mg PO BID (2000 mg/d)", "dailyMg": 2000},
            {"id": "elena-spiro", "name": "Spironolactone 25 mg", "rxnorm": "313096", "doseText": "25 mg PO daily", "dailyMg": 25},
            {"id": "elena-valsartan", "name": "Valsartan 160 mg", "rxnorm": "349200", "doseText": "160 mg PO daily", "dailyMg": 160},
        ],
        "allergies": ["Sulfa antibiotics (rash)"],
        "documents": [
            {
                "id": "doc-elena-pbm-2026",
                "date": "2026-12-18T14:00:00Z",
                "type": "Lab Outreach / PharmD",
                "author": "K. Patel, PharmD",
                "text": "Standing lab draw returned eGFR 38 and K+ 5.4. Pharmacy reconciliation reveals frequent OTC Naproxen 500 mg BID for shoulder pain.",
            }
        ],
    },
    {
        "id": "david-okafor",
        "name": "David Okafor",
        "mrn": "SYN-71M-31880",
        "sex": "M",
        "dob": "1955-06-09",
        "meta": {
            "cadence": "today",
            "visitLabel": "Today · 10:15",
            "packYears": 30,
            "yearsSinceQuit": 9,
            "alcoholDrinksPerWk": 3,
            "lastColonoscopyYears": 4,
            "hasHcvScreen": True,
            "hasPcv21": False,
            "hasShingrix": True,
            "hasAaaUs": False,
            "homeSbp": 144,
            "homeDbp": 81,
            "waistCm": 106,
            "heightCm": 180,
            "hrBpm": 88,
            "spo2Pct": 96,
        },
        "series": {
            "egfr": ("mL/min", [68, 65, 62, 58, 55, 52]),
            "scr": ("mg/dL", [1.10, 1.15, 1.20, 1.27, 1.33, 1.38]),
            "uacr": ("mg/g", [18, 22, 26, 32, 38, 44]),
            "bun": ("mg/dL", [18, 20, 22, 24, 27, 29]),
            "k": ("mEq/L", [4.2, 4.2, 4.3, 4.3, 4.4, 4.4]),
            "co2": ("mEq/L", [25, 25, 24, 24, 24, 23]),
            "na": ("mEq/L", [140, 139, 139, 138, 137, 136]),
            "cl": ("mEq/L", [102, 102, 101, 101, 100, 100]),
            "bnp": ("pg/mL", [140, 195, 260, 380, 540, 740]),
            "alt": ("U/L", [24, 25, 27, 29, 31, 33]),
            "ast": ("U/L", [22, 24, 26, 28, 30, 32]),
            "hba1c": ("%", [5.6, 5.7, 5.8, 5.9, 6.0, 6.1]),
            "fpg": ("mg/dL", [98, 102, 106, 109, 112, 115]),
            "ldl": ("mg/dL", [122, 121, 120, 119, 118, 118]),
            "tg": ("mg/dL", [152, 158, 162, 168, 174, 178]),
            "hdl": ("mg/dL", [46, 45, 44, 43, 42, 41]),
            "nonhdl": ("mg/dL", [152, 153, 152, 153, 153, 154]),
            "hscrp": ("mg/L", [2.0, 2.2, 2.4, 2.6, 2.8, 3.1]),
            "hgb": ("g/dL", [14.3, 14.2, 14.2, 14.1, 14.1, 14.1]),
            "mcv": ("fL", [91, 91, 90, 90, 90, 90]),
            "plt": ("x10^3/uL", [216, 214, 212, 210, 209, 208]),
            "sbp": ("mmHg", [136, 138, 140, 142, 145, 148]),
            "dbp": ("mmHg", [78, 80, 80, 82, 82, 84]),
            "weight": ("kg", [90.8, 91.2, 91.6, 91.8, 93.6, 96.4]),
            "bmi": ("kg/m2", [28.0, 28.1, 28.3, 28.3, 28.9, 29.8]),
        },
        "conditions": [
            {"id": "david-htn", "name": "Essential Hypertension", "icd10": "I10", "snomed": "59621000", "note": "BP 148/84."},
            {"id": "david-hld", "name": "Hyperlipidemia", "icd10": "E78.5", "snomed": "55822004", "note": "Simvastatin 20 mg."},
        ],
        "meds": [
            {"id": "david-asa", "name": "Aspirin 81 mg", "rxnorm": "243670", "doseText": "81 mg PO daily", "dailyMg": 81},
            {"id": "david-amlodipine", "name": "Amlodipine 10 mg", "rxnorm": "308135", "doseText": "10 mg PO daily", "dailyMg": 10},
            {"id": "david-metoprolol", "name": "Metoprolol 25 mg", "rxnorm": "866427", "doseText": "25 mg PO daily", "dailyMg": 25},
            {"id": "david-simvastatin", "name": "Simvastatin 20 mg", "rxnorm": "312961", "doseText": "20 mg PO daily", "dailyMg": 20},
        ],
        "allergies": [],
        "documents": [
            {
                "id": "doc-david-uc-2026",
                "date": "2026-12-04T19:20:00Z",
                "type": "Urgent Care HIE Note",
                "author": "Mercy Urgent Care (TEFCA)",
                "text": "Presented with palpitations and exertional dyspnea; 12-lead ECG confirmed paroxysmal atrial fibrillation (VR 96 bpm). Discharged on existing Aspirin 81 mg.",
            },
            {
                "id": "doc-david-pcp-2026",
                "date": "2026-06-22T10:15:00Z",
                "type": "PCP Follow-Up",
                "author": "Dr. Elena Rostova, MD",
                "text": "Former smoker 30 pack-years, quit 9 years ago. Weight up 2 kg with trace pedal edema.",
            },
        ],
    },
    {
        "id": "priya-nair",
        "name": "Priya Nair",
        "mrn": "SYN-51F-77204",
        "sex": "F",
        "dob": "1975-11-02",
        "meta": {
            "cadence": "today",
            "visitLabel": "Today · 11:00",
            "packYears": 0,
            "alcoholDrinksPerWk": 2,
            "lastColonoscopyYears": None,
            "lastMammogramYears": None,
            "lastCervicalYears": 6,
            "hasHcvScreen": True,
            "hasPcv21": False,
            "hasShingrix": False,
            "homeSbp": 130,
            "homeDbp": 83,
            "waistCm": 91,
            "heightCm": 164,
            "hrBpm": 58,
            "spo2Pct": 99,
        },
        "series": {
            "tsh": ("mIU/L", [3.8, 4.9, 6.2, 7.8, 9.5, 11.4]),
            "ft4": ("ng/dL", [1.18, 1.08, 0.98, 0.89, 0.81, 0.72]),
            "egfr": ("mL/min", [92, 89, 86, 82, 78, 74]),
            "scr": ("mg/dL", [0.76, 0.79, 0.82, 0.86, 0.90, 0.94]),
            "uacr": ("mg/g", [9, 10, 10, 11, 12, 12]),
            "alt": ("U/L", [22, 24, 26, 29, 32, 36]),
            "ast": ("U/L", [20, 22, 24, 26, 29, 32]),
            "ldl": ("mg/dL", [128, 138, 148, 160, 172, 184]),
            "tg": ("mg/dL", [145, 168, 192, 220, 248, 275]),
            "nonhdl": ("mg/dL", [157, 172, 186, 204, 222, 239]),
            "hba1c": ("%", [5.5, 5.6, 5.8, 5.9, 6.1, 6.3]),
            "fpg": ("mg/dL", [94, 98, 104, 108, 113, 118]),
            "hdl": ("mg/dL", [56, 54, 53, 52, 50, 48]),
            "hscrp": ("mg/L", [1.4, 1.6, 1.8, 2.0, 2.2, 2.4]),
            "hgb": ("g/dL", [13.2, 13.1, 13.0, 12.9, 12.8, 12.7]),
            "mcv": ("fL", [89, 90, 90, 91, 92, 93]),
            "plt": ("x10^3/uL", [262, 258, 260, 255, 254, 252]),
            "sbp": ("mmHg", [122, 124, 126, 129, 132, 134]),
            "dbp": ("mmHg", [76, 78, 80, 82, 84, 86]),
            "weight": ("kg", [67.8, 69.0, 70.4, 71.8, 73.1, 74.2]),
            "bmi": ("kg/m2", [25.2, 25.7, 26.2, 26.7, 27.2, 27.6]),
        },
        "conditions": [
            {"id": "priya-hld", "name": "Hyperlipidemia", "icd10": "E78.5", "snomed": "55822004", "note": "LDL jumped to 184; defer statin until TSH treated."},
        ],
        "meds": [],
        "allergies": ["Penicillin (hives)"],
        "documents": [
            {
                "id": "doc-priya-portal-2026",
                "date": "2026-12-15T11:30:00Z",
                "type": "Pre-Visit Portal Message",
                "author": "Patient Portal",
                "text": "Progressive fatigue, cold intolerance, and 6 kg weight gain over 8 months. Denies NSAID use.",
            }
        ],
    },
]


def seed_panel(output_dir: Path, panel_size: int = 1648) -> dict[str, Any]:
    patients_dir = output_dir / "patients"
    patients_dir.mkdir(parents=True, exist_ok=True)

    # 1. Write 4 rich curated US Core FHIR R4 Patient Bundles
    for spec in ARCHETYPES:
        bundle = _build_archetype_bundle(spec)
        (patients_dir / f"{spec['id']}.json").write_text(json.dumps(bundle, indent=2), encoding="utf-8")

    # 2. Generate deterministic 1,648-patient synthetic cohort NDJSON (simulating Bulk FHIR $export)
    rng = random.Random(20261220)
    ndjson_path = output_dir / "panel_1648.ndjson"
    cohort_summary = {"panelSize": panel_size, "curatedArchetypes": len(ARCHETYPES), "bulkCount": panel_size - len(ARCHETYPES)}

    with ndjson_path.open("w", encoding="utf-8") as fh:
        for i in range(panel_size - len(ARCHETYPES)):
            age = rng.randint(24, 84)
            sex = rng.choice(["M", "F"])
            egfr = round(max(24.0, min(115.0, rng.gauss(82 - max(0, age - 45) * 0.65, 16))), 1)
            a1c = round(max(4.7, min(10.5, rng.gauss(5.65, 0.75))), 1)
            sbp = int(max(104, min(176, rng.gauss(127 + (age - 45) * 0.25, 14))))
            rec = {
                "resourceType": "Patient",
                "id": f"syn-panel-{i + 1:04d}",
                "gender": "male" if sex == "M" else "female",
                "birthDate": f"{2026 - age:04d}-{rng.randint(1,12):02d}-{rng.randint(1,28):02d}",
                "extension": [
                    {
                        "url": "https://aetheris.clinical/ext/panel-metrics",
                        "valueString": json.dumps({"egfr": egfr, "a1c": a1c, "sbp": sbp, "cadence": "today" if i < 14 else "async"}),
                    }
                ],
            }
            fh.write(json.dumps(rec) + "\n")

    (output_dir / "manifest.json").write_text(json.dumps(cohort_summary, indent=2), encoding="utf-8")
    return cohort_summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed US Core FHIR R4 Bundles for AETHERIS")
    parser.add_argument("--output", default="./data/fhir_seed")
    parser.add_argument("--panel-size", type=int, default=1648)
    args = parser.parse_args()
    res = seed_panel(Path(args.output), args.panel_size)
    print(f"Seeded AETHERIS FHIR R4 dataset: {res}")
