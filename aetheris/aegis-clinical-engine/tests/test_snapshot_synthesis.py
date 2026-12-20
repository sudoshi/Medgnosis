"""Tests for Medgnosis canonical snapshot synthesis, Layer 4 vetoing, and FastAPI SSE endpoints."""

from __future__ import annotations

import os

os.environ.setdefault("AETHERIS_SKIP_DOTENV", "1")
os.environ.setdefault("LLM_MODE", "offline_deterministic")

from fastapi.testclient import TestClient

from services.api.app_fastapi import app
from services.api.service import AetherisClinicalService

SAMPLE_SNAPSHOT = {
    "patient": {
        "id": "1005799",
        "mrn": "SYN-AETH-62M-88412",
        "name": "Marcus Vance",
        "firstName": "Marcus",
        "lastName": "Vance",
        "sex": "M",
        "age": 62,
        "dob": "1964-08-14",
        "cadence": "today",
        "visitLabel": "Today · 09:30",
        "ckmStage": "CKM Stage 3",
    },
    "organPanels": [
        {
            "key": "renal",
            "analytes": [
                {
                    "key": "egfr",
                    "loinc": "98979-8",
                    "shortName": "eGFR",
                    "unit": "mL/min",
                    "latestValue": 54,
                    "latestDate": "2026-12-15",
                    "status": "critical_low",
                    "points": [
                        {"date": "2024-06-15", "value": 78},
                        {"date": "2026-12-15", "value": 54},
                    ],
                },
                {
                    "key": "k",
                    "loinc": "2823-3",
                    "shortName": "K+",
                    "unit": "mEq/L",
                    "latestValue": 4.9,
                    "latestDate": "2026-12-15",
                    "status": "normal",
                    "points": [{"date": "2026-12-15", "value": 4.9}],
                },
            ],
        }
    ],
    "medications": [
        {
            "medId": "m1",
            "name": "Losartan 50 mg",
            "ingredient": "losartan",
            "drugClass": "ARB",
            "dailyDoseMg": 50,
            "source": "ehr_structured",
        }
    ],
    "allergies": [
        {"substance": "Lisinopril (cough)", "drugClass": "ACEI", "reaction": "cough"}
    ],
    "listedConditions": [
        {"name": "Essential Hypertension", "icd10": "I10", "status": "active"}
    ],
    "unlistedConditions": [
        {
            "conditionId": "unlisted-ckd",
            "name": "CKD Stage 3a (G3aA2)",
            "icd10": "N18.31",
            "summary": "Sequential eGFR < 60 (latest 54) + uACR 64 mg/g.",
            "recommendedAction": "Add N18.31 · Stop NSAID · Start SGLT2i",
        }
    ],
    "safetyHazards": [
        {
            "hazardId": "haz-tw",
            "title": 'Active "Triple Whammy" Nephrotoxicity',
            "detail": "Concurrent Ibuprofen + Losartan + HCTZ",
            "owner": "PharmD + PCP",
        }
    ],
    "derived": {
        "prevent": {"total10": 18.5, "total30": 42.1},
        "kdigo": {"g": "G3a", "a": "A2", "code": "G3aA2", "risk": "High"},
    },
    "extractedFacts": [],
}


def test_snapshot_deterministic_synthesis_passes_layer4() -> None:
    svc = AetherisClinicalService()
    svc.llm.mode = "offline_deterministic"
    result = svc.synthesize_from_snapshot(SAMPLE_SNAPSHOT)
    assert result["status"] == "fallback_deterministic"
    assert result["verification"]["status"] == "passed"
    assert "Marcus Vance" in result["synthesis"]["executiveSummary"]
    assert "Triple Whammy" in result["synthesis"]["apNote"]


def test_snapshot_layer4_vetoes_hallucinated_egfr_and_allergy() -> None:
    svc = AetherisClinicalService()
    bad_candidate = {
        "executiveSummary": "Patient has eGFR 82 and looks fine.",
        "tradeoffs": ["Start lisinopril"],
        "apNote": "Patient eGFR is 82 mL/min. Start lisinopril 20 mg.",
        "patientAvs": "Start lisinopril.",
        "numericClaims": [{"key": "egfr", "value": 82}],
        "proposedTherapies": [{"ingredient": "lisinopril", "daily_dose_mg": 20}],
        "modelVersion": "adversarial-test-model",
    }
    result = svc.synthesize_from_snapshot(SAMPLE_SNAPSHOT, candidate_override=bad_candidate)
    assert result["status"] == "vetoed_fallback"
    assert result["verification"]["status"] == "vetoed"
    reasons = " ".join(result["verification"]["veto_reasons"])
    assert "NUMERIC_MISMATCH" in reasons
    assert "ALLERGY_VETO" in reasons
    # Safe deterministic fallback returned instead of hallucinated text
    assert "lisinopril" not in result["synthesis"]["apNote"].lower()
    assert len(svc.audit.events) >= 1
    assert svc.audit.events[-1]["actionType"] == "gate_veto"


def test_fastapi_snapshot_and_sse_stream_endpoints() -> None:
    from services.api import app_fastapi

    app_fastapi.service.llm.mode = "offline_deterministic"
    client = TestClient(app)

    health = client.get("/healthz")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    snap = client.post("/api/v1/synthesis/snapshot", json={"snapshot": SAMPLE_SNAPSHOT})
    assert snap.status_code == 200
    body = snap.json()
    assert body["verification"]["status"] == "passed"

    stream = client.post("/api/v1/synthesis/stream", json={"snapshot": SAMPLE_SNAPSHOT})
    assert stream.status_code == 200
    assert "text/event-stream" in stream.headers["content-type"]
    text = stream.text
    assert "event: deterministic" in text
    assert "event: synthesis" in text
    assert "event: done" in text
