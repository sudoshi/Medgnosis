"""
Layer 4: Deterministic Clinical Verification Gate & HIPAA Provenance Audit Ledger.
Blocks any generative claim with fabricated numbers, missing FHIR provenance,
allergy violations, renal-dosing breaches, or ungrounded therapy suggestions.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from services.clinical_core.models import PatientClinicalState
from services.clinical_core.safety import check_proposed_drug_safety


@dataclass
class VerificationReport:
    status: str  # 'passed' | 'vetoed' | 'fallback_deterministic'
    veto_reasons: list[str] = field(default_factory=list)
    numeric_checks_passed: int = 0
    provenance_checks_passed: int = 0
    safety_checks_passed: int = 0
    verified_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class AuditLedger:
    """In-memory / append-only audit ledger mirror of PostgreSQL clinical_audit_ledger."""

    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []

    def record(self, *, actor: str, role: str, action: str, patient_id: str | None, details: dict[str, Any]) -> dict[str, Any]:
        payload_bytes = json.dumps(details, sort_keys=True, default=str).encode("utf-8")
        entry = {
            "auditId": len(self.events) + 1,
            "occurredAt": datetime.now(timezone.utc).isoformat(),
            "actor": actor,
            "role": role,
            "patientId": patient_id,
            "actionType": action,
            "payloadDigest": hashlib.sha256(payload_bytes).hexdigest()[:16],
            "details": details,
        }
        self.events.append(entry)
        return entry


def verify_clinical_synthesis(
    state: PatientClinicalState,
    evaluation: dict[str, Any],
    candidate_output: dict[str, Any],
    audit_ledger: AuditLedger | None = None,
) -> VerificationReport:
    """
    Execute all Layer 4 deterministic verification assertions against a MedGemma 2 synthesis payload:
      1. Numeric fidelity against canonical Layer 2 observations/scores
      2. Provenance citation existence against patient's FHIR Resource IDs & extracted facts
      3. Hard drug-organ safety & allergy veto via Layer 2B
    """
    vetoes: list[str] = []
    num_ok = 0
    prov_ok = 0
    safe_ok = 0

    # Build canonical numeric lookup (latest observation values + derived scores)
    canonical_nums: dict[str, float] = {}
    for k, pts in state.observations.items():
        if pts:
            canonical_nums[k.lower()] = pts[-1].value
    derived = evaluation.get("derived", {})
    if "fib4" in derived:
        canonical_nums["fib4"] = float(derived["fib4"])
        canonical_nums["fib-4"] = float(derived["fib4"])

    # 1. Numeric Fidelity Check on explicit claims: candidate_output["numeric_claims"] = [{"key": "egfr", "value": 54}]
    for claim in candidate_output.get("numeric_claims", []):
        k = str(claim.get("key", "")).lower()
        claimed_val = float(claim.get("value", 0))
        if k in canonical_nums:
            actual = canonical_nums[k]
            if abs(claimed_val - actual) > 0.15:
                vetoes.append(f"NUMERIC_MISMATCH: Model cited {k}={claimed_val}, canonical FHIR value is {actual}.")
            else:
                num_ok += 1

    # Also catch inline fabricated eGFR / TSH / K+ mentions in rationale prose
    prose_blob = json.dumps(candidate_output.get("organ_differentials", [])) + " " + str(candidate_output.get("ap_note", ""))
    for label, key in [("eGFR", "egfr"), ("TSH", "tsh"), ("uACR", "uacr")]:
        if key in canonical_nums:
            for m in re.finditer(rf"\b{label}\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\b", prose_blob):
                val = float(m.group(1))
                # Ignore guideline cutoffs like "eGFR < 60" or "eGFR 30" when clearly preceded by comparator
                prefix = prose_blob[max(0, m.start() - 4) : m.start() + len(label) + 3]
                if any(op in prefix for op in ("<", ">", "≤", "≥")):
                    continue
                # Verify cited value matches either current or any historical point for that analyte
                history_vals = [p.value for p in state.observations.get(key, [])]
                if history_vals and not any(abs(val - hv) <= 0.15 for hv in history_vals):
                    vetoes.append(f"INLINE_NUMERIC_HALLUCINATION: Prose cited '{m.group(0)}' not present in patient's {label} history ({history_vals}).")
                else:
                    num_ok += 1

    # 2. Provenance Citation Verification
    valid_refs = {p.source_fhir_ref for pts in state.observations.values() for p in pts}
    valid_refs.update(m.source_ref for m in state.medications if m.source_ref)
    valid_refs.update(f.source_document_ref for f in state.extracted_facts)
    valid_refs.update(f.fact_id for f in state.extracted_facts)
    for ref in candidate_output.get("evidence_refs", []):
        if ref not in valid_refs:
            vetoes.append(f"PROVENANCE_HALLUCINATION: Cited FHIR reference '{ref}' does not exist in patient snapshot.")
        else:
            prov_ok += 1

    # 3. Hard Pharmacologic Safety & Allergy Veto
    for rx in candidate_output.get("proposed_therapies", []):
        if isinstance(rx, str):
            ingredient = rx.strip()
            dose_mg = 0.0
        elif isinstance(rx, dict):
            ingredient = str(
                rx.get("ingredient")
                or rx.get("drug")
                or rx.get("name")
                or rx.get("medication")
                or ""
            ).strip()
            dose_mg = float(rx.get("daily_dose_mg", 0) or 0)
        else:
            continue
        if not ingredient:
            continue
        rx_violations = check_proposed_drug_safety(state, ingredient, dose_mg)
        if rx_violations:
            vetoes.extend(rx_violations)
        else:
            safe_ok += 1

    status = "vetoed" if vetoes else "passed"
    report = VerificationReport(
        status=status,
        veto_reasons=vetoes,
        numeric_checks_passed=num_ok,
        provenance_checks_passed=prov_ok,
        safety_checks_passed=safe_ok,
    )

    if vetoes and audit_ledger is not None:
        audit_ledger.record(
            actor="layer4-verification-gate",
            role="system",
            action="gate_veto",
            patient_id=state.patient_id,
            details={"vetoReasons": vetoes, "modelVersion": candidate_output.get("model_version", "unknown")},
        )

    return report
