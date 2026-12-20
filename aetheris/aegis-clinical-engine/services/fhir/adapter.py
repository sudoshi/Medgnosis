"""
Layer 1: Hexagonal FHIR R4 Acquisition Adapter & Canonical Parser.
Parses real US Core FHIR R4 Bundles into PatientClinicalState with LOINC/RxNorm/UCUM normalization.
Supports both LocalSeedFHIRAdapter (zero-Docker workstation) and HapiRestFHIRAdapter (HAPI / GCP / Epic / Oracle).
"""

from __future__ import annotations

import base64
import json
import urllib.request
from pathlib import Path
from typing import Any, Protocol

from services.clinical_core.models import (
    ConditionRecord,
    MedicationRecord,
    ObservationPoint,
    PatientClinicalState,
)
from services.clinical_core.terminology import (
    LOINC_TO_ANALYTE,
    classify_drug,
    normalize_unit,
)


class FHIRClientPort(Protocol):
    def list_curated_patient_ids(self) -> list[str]: ...
    def fetch_patient_bundle(self, patient_id: str) -> dict[str, Any]: ...
    def post_transaction_bundle(self, bundle: dict[str, Any]) -> dict[str, Any]: ...


class LocalSeedFHIRAdapter:
    """Reads US Core FHIR R4 Bundles generated in data/fhir_seed/ for zero-Docker workstation R&D."""

    def __init__(self, seed_dir: str | Path) -> None:
        self.seed_dir = Path(seed_dir)
        self.committed_transactions: list[dict[str, Any]] = []

    def list_curated_patient_ids(self) -> list[str]:
        patients_dir = self.seed_dir / "patients"
        if not patients_dir.exists():
            return []
        return sorted(p.stem for p in patients_dir.glob("*.json"))

    def fetch_patient_bundle(self, patient_id: str) -> dict[str, Any]:
        path = self.seed_dir / "patients" / f"{patient_id}.json"
        if not path.exists():
            raise FileNotFoundError(f"FHIR bundle not found for patient '{patient_id}' at {path}")
        return json.loads(path.read_text(encoding="utf-8"))

    def post_transaction_bundle(self, bundle: dict[str, Any]) -> dict[str, Any]:
        tx_id = f"tx-local-{len(self.committed_transactions) + 1:04d}"
        record = {"transactionId": tx_id, "status": "200 OK (Simulated Local FHIR Staging)", "entryCount": len(bundle.get("entry", []))}
        self.committed_transactions.append(record)
        return record


class HapiRestFHIRAdapter:
    """Live HTTP FHIR R4 adapter targeting HAPI FHIR (:8080/fhir), GCP Healthcare API, or Host EHRs."""

    def __init__(self, base_url: str, bearer_token: str | None = None) -> None:
        self.base_url = base_url.rstrip("/")
        self.bearer_token = bearer_token

    def _request(self, method: str, path: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        headers = {"Accept": "application/fhir+json", "Content-Type": "application/fhir+json"}
        if self.bearer_token:
            headers["Authorization"] = f"Bearer {self.bearer_token}"
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(f"{self.base_url}/{path.lstrip('/')}", data=data, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def list_curated_patient_ids(self) -> list[str]:
        bundle = self._request("GET", "Patient?_count=50")
        return [e["resource"]["id"] for e in bundle.get("entry", []) if e.get("resource", {}).get("id")]

    def fetch_patient_bundle(self, patient_id: str) -> dict[str, Any]:
        return self._request("GET", f"Patient/{patient_id}/$everything")

    def post_transaction_bundle(self, bundle: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", "", body=bundle)


def parse_fhir_bundle_to_state(bundle: dict[str, Any]) -> PatientClinicalState:
    """Parse a raw US Core FHIR R4 Bundle into a normalized canonical PatientClinicalState."""
    patient_res: dict[str, Any] | None = None
    observations: dict[str, list[ObservationPoint]] = {}
    meds: list[MedicationRecord] = []
    listed_conds: list[ConditionRecord] = []
    allergies: list[str] = []
    allergy_classes: list[str] = []
    docs: list[dict[str, Any]] = []
    ext_meta: dict[str, Any] = {}

    for entry in bundle.get("entry", []):
        res = entry.get("resource", {})
        rtype = res.get("resourceType")

        if rtype == "Patient":
            patient_res = res
            for ext in res.get("extension", []):
                if ext.get("url") == "https://aetheris.clinical/ext/clinical-profile":
                    ext_meta = json.loads(ext.get("valueString", "{}"))

        elif rtype == "Observation":
            codings = res.get("code", {}).get("coding", [])
            loinc = next((c.get("code") for c in codings if "loinc" in c.get("system", "").lower()), None)
            if not loinc or loinc not in LOINC_TO_ANALYTE:
                continue
            analyte_key, _, _, _ = LOINC_TO_ANALYTE[loinc]
            vq = res.get("valueQuantity", {})
            if "value" not in vq:
                continue
            norm_val, norm_unit = normalize_unit(analyte_key, float(vq["value"]), str(vq.get("unit", "")))
            observations.setdefault(analyte_key, []).append(
                ObservationPoint(
                    observed_at=str(res.get("effectiveDateTime", "")),
                    value=norm_val,
                    unit=norm_unit,
                    source_fhir_ref=f"Observation/{res.get('id', 'unknown')}",
                    origin=str(res.get("meta", {}).get("source", "ehr_structured")),
                )
            )

        elif rtype == "Condition":
            codings = res.get("code", {}).get("coding", [])
            icd = next((c.get("code") for c in codings if "icd-10" in c.get("system", "").lower()), "UNK")
            snomed = next((c.get("code") for c in codings if "snomed" in c.get("system", "").lower()), "")
            display = res.get("code", {}).get("text") or (codings[0].get("display") if codings else icd)
            listed_conds.append(
                ConditionRecord(
                    condition_id=str(res.get("id", f"cond-{icd}")),
                    name=display,
                    icd10=icd,
                    snomed=snomed,
                    ehr_status="listed",
                    severity="caution",
                    confidence=100,
                    guideline="Host EHR",
                    summary=str((res.get("note") or [{}])[0].get("text", "")),
                )
            )

        elif rtype == "MedicationRequest":
            med_cc = res.get("medicationCodeableConcept", {})
            rx_coding = (med_cc.get("coding") or [{}])[0]
            med_name = med_cc.get("text") or rx_coding.get("display", "Unknown Med")
            ingredient = med_name.split()[0].lower()
            dose_text = str((res.get("dosageInstruction") or [{}])[0].get("text", ""))
            dose_mg = float(res.get("extension", [{}])[0].get("valueDecimal", 0) or 0)
            meds.append(
                MedicationRecord(
                    med_id=str(res.get("id", f"med-{ingredient}")),
                    name=med_name,
                    rxnorm_code=str(rx_coding.get("code", "")),
                    ingredient=ingredient,
                    drug_class=classify_drug(ingredient),
                    daily_dose_mg=dose_mg,
                    dose_text=dose_text,
                    source="ehr_structured",
                    source_ref=f"MedicationRequest/{res.get('id', '')}",
                )
            )

        elif rtype == "AllergyIntolerance":
            text = res.get("code", {}).get("text", "")
            if text:
                allergies.append(text)
                first_word = text.split()[0].lower()
                cls = classify_drug(first_word)
                if cls != "OTHER":
                    allergy_classes.append(cls)

        elif rtype == "DocumentReference":
            content_list = res.get("content", [])
            raw_text = ""
            if content_list:
                b64 = content_list[0].get("attachment", {}).get("data", "")
                if b64:
                    raw_text = base64.b64decode(b64).decode("utf-8", errors="ignore")
            docs.append(
                {
                    "id": f"DocumentReference/{res.get('id', '')}",
                    "date": str(res.get("date", "")),
                    "type": str(res.get("type", {}).get("text", "Clinical Note")),
                    "author": str((res.get("author") or [{}])[0].get("display", "Clinician")),
                    "text": raw_text,
                }
            )

    if not patient_res:
        raise ValueError("FHIR Bundle missing Patient resource")

    # Sort every longitudinal series chronologically
    for pts in observations.values():
        pts.sort(key=lambda p: p.observed_at)

    name_obj = (patient_res.get("name") or [{}])[0]
    full_name = " ".join(name_obj.get("given", []) + ([name_obj["family"]] if "family" in name_obj else []))
    mrn = next((i.get("value") for i in patient_res.get("identifier", []) if i.get("value")), patient_res.get("id", ""))
    sex = "M" if patient_res.get("gender", "male").lower().startswith("m") else "F"
    birth_date = str(patient_res.get("birthDate", "1964-01-01"))
    age = max(18, 2026 - int(birth_date[:4]))

    return PatientClinicalState(
        patient_id=str(patient_res.get("id")),
        mrn=mrn,
        name=full_name,
        sex=sex,
        age=age,
        dob=birth_date,
        cadence=str(ext_meta.get("cadence", "today")),
        visit_label=str(ext_meta.get("visitLabel", "Scheduled")),
        allergies=allergies,
        allergy_classes=allergy_classes,
        pack_years=float(ext_meta.get("packYears", 0)),
        years_since_quit=ext_meta.get("yearsSinceQuit"),
        is_current_smoker=bool(ext_meta.get("isCurrentSmoker", False)),
        alcohol_drinks_per_wk=float(ext_meta.get("alcoholDrinksPerWk", 0)),
        premature_cad_fhx=bool(ext_meta.get("prematureCadFhx", False)),
        last_colonoscopy_years=ext_meta.get("lastColonoscopyYears"),
        last_mammogram_years=ext_meta.get("lastMammogramYears"),
        last_cervical_years=ext_meta.get("lastCervicalYears"),
        has_hcv_screen=bool(ext_meta.get("hasHcvScreen", False)),
        has_hiv_screen=bool(ext_meta.get("hasHivScreen", False)),
        has_pcv21=bool(ext_meta.get("hasPcv21", False)),
        has_shingrix=bool(ext_meta.get("hasShingrix", False)),
        last_tdap_years=ext_meta.get("lastTdapYears"),
        has_aaa_us=bool(ext_meta.get("hasAaaUs", False)),
        has_fibroscan=bool(ext_meta.get("hasFibroscan", False)),
        observations=observations,
        medications=meds,
        listed_conditions=listed_conds,
        documents=docs,
        home_sbp=ext_meta.get("homeSbp"),
        home_dbp=ext_meta.get("homeDbp"),
        waist_cm=ext_meta.get("waistCm"),
        height_cm=float(ext_meta.get("heightCm", 175)),
        hr_bpm=int(ext_meta.get("hrBpm", 72)),
        spo2_pct=int(ext_meta.get("spo2Pct", 98)),
    )
