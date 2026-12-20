"""
Layer 1B & Layer 3: Hexagonal MedGemma 2 Inference Gateway & Unstructured Note Extractor.
Supports:
  - OpenAI-compatible HTTP endpoints (macOS Ollama, RTX 3080 llama.cpp, vLLM, GCP Vertex AI)
  - Offline deterministic clinical extractor (zero-GPU CI & instant workstation development)
Every unstructured extraction enforces strict verbatim character-span verification & negation awareness.
"""

from __future__ import annotations

import json
import os
import re
import urllib.request
from typing import Any

from services.clinical_core.models import ExtractedFact, PatientClinicalState

NEGATION_PREFIX = re.compile(r"\b(denies|no|not|without|stopped|discontinued|never)\b", re.IGNORECASE)


class MedGemmaGateway:
    """Hexagonal OpenAI-compatible MedGemma 2 client with automatic deterministic fallback."""

    def __init__(
        self,
        mode: str | None = None,
        extractor_url: str | None = None,
        extractor_model: str | None = None,
        synth_url: str | None = None,
        synth_model: str | None = None,
        api_key: str | None = None,
        timeout_sec: float = 4.0,
    ) -> None:
        self.mode = mode or os.getenv("LLM_MODE", "offline_deterministic")
        self.extractor_url = (extractor_url or os.getenv("LLM_EXTRACTOR_BASE_URL", "http://127.0.0.1:11434/v1")).rstrip("/")
        self.extractor_model = extractor_model or os.getenv("LLM_EXTRACTOR_MODEL", "medgemma2:e4b")
        self.synth_url = (synth_url or os.getenv("LLM_SYNTH_BASE_URL", "http://127.0.0.1:11434/v1")).rstrip("/")
        self.synth_model = synth_model or os.getenv("LLM_SYNTH_MODEL", "medgemma2:26b-moe")
        self.api_key = api_key or os.getenv("LLM_API_KEY", "local-dev-token")
        self.timeout_sec = timeout_sec
        self.extractor_timeout_sec = float(os.getenv("LLM_EXTRACTOR_TIMEOUT_SEC", str(timeout_sec)))
        self.synth_timeout_sec = float(os.getenv("LLM_SYNTH_TIMEOUT_SEC", "25.0"))

    def chat_completion(
        self,
        *,
        tier: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.0,
    ) -> dict[str, Any]:
        """Invoke MedGemma 2 E4B (tier='extractor') or Synthesizer (tier='synthesizer')."""
        base_url = self.extractor_url if tier == "extractor" else self.synth_url
        model = self.extractor_model if tier == "extractor" else self.synth_model
        timeout = self.extractor_timeout_sec if tier == "extractor" else self.synth_timeout_sec
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": int(os.getenv("LLM_MAX_TOKENS", "1800")),
            "response_format": {"type": "json_object"},
        }
        if os.getenv("LLM_DISABLE_THINKING", "true").lower() in ("1", "true", "yes"):
            payload["think"] = False
            payload["reasoning_effort"] = "none"
        if tools:
            payload["tools"] = tools

        req = urllib.request.Request(
            f"{base_url}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))


def verify_quote_span(document_text: str, quote_span: str) -> tuple[bool, int, int]:
    """Anti-hallucination span verifier: guarantees quote_span exists verbatim in source DocumentReference."""
    if not quote_span or not document_text:
        return False, -1, -1
    idx = document_text.find(quote_span)
    if idx == -1:
        return False, -1, -1
    return True, idx, idx + len(quote_span)


def _is_negated(text: str, match_start: int) -> bool:
    window = text[max(0, match_start - 36) : match_start]
    return bool(NEGATION_PREFIX.search(window))


def extract_unstructured_facts(
    state: PatientClinicalState,
    gateway: MedGemmaGateway | None = None,
) -> list[ExtractedFact]:
    """
    Extract provenance-locked clinical facts (OTC NSAIDs, pack-years, external AFib ECG, FHx)
    from raw FHIR DocumentReference notes. Uses MedGemma 2 E4B when LLM_MODE=openai_compatible,
    falling back seamlessly to our negation-aware deterministic extractor in offline/CI mode.
    """
    gw = gateway or MedGemmaGateway()
    facts: list[ExtractedFact] = []

    for doc_idx, doc in enumerate(state.documents):
        text = doc.get("text", "")
        doc_ref = doc.get("id", f"DocumentReference/doc-{doc_idx}")
        if not text:
            continue

        # Optional live MedGemma 2 E4B call when configured
        if gw.mode == "openai_compatible":
            try:
                resp = gw.chat_completion(
                    tier="extractor",
                    messages=[
                        {
                            "role": "system",
                            "content": (
                                "Extract ONLY explicitly affirmed (non-negated) OTC NSAIDs, tobacco pack-years, "
                                "external AFib ECG findings, or premature family MI (<55M/<65F). Return JSON "
                                '{"facts":[{"category":"otc_medication|smoking_pack_years|external_ecg_dx|family_hx",'
                                '"payload":{},"confidence":0.95,"quote_span":"exact verbatim substring"}]}'
                            ),
                        },
                        {"role": "user", "content": text},
                    ],
                )
                content = resp["choices"][0]["message"]["content"]
                parsed = json.loads(content)
                for j, item in enumerate(parsed.get("facts", [])):
                    ok, start, end = verify_quote_span(text, item.get("quote_span", ""))
                    if ok and not _is_negated(text, start):
                        facts.append(
                            ExtractedFact(
                                fact_id=f"mg2-{doc_idx}-{j}",
                                category=item["category"],
                                payload=item.get("payload", {}),
                                confidence=float(item.get("confidence", 0.9)),
                                source_document_ref=doc_ref,
                                quote_span=item["quote_span"],
                                char_start=start,
                                char_end=end,
                                model_version=gw.extractor_model,
                                verified_span=True,
                            )
                        )
                continue
            except Exception:
                # Graceful offline fallback if local Ollama/llama.cpp server is not running
                pass

        # Deterministic Negation-Aware Provenance Extractor (CI & Zero-GPU Workstation Fallback)
        for m in re.finditer(r"(?:OTC\s+)?(Ibuprofen|Naproxen|Meloxicam)\s+(\d{2,4})\s*mg([^.\n]*)", text, re.IGNORECASE):
            if _is_negated(text, m.start()):
                continue
            quote = m.group(0).strip()
            ok, start, end = verify_quote_span(text, quote)
            if ok:
                facts.append(
                    ExtractedFact(
                        fact_id=f"ext-nsaid-{doc_idx}-{start}",
                        category="otc_medication",
                        payload={"drug": m.group(1).lower(), "mg": int(m.group(2)), "freq": m.group(3).strip() or "PRN"},
                        confidence=0.96,
                        source_document_ref=doc_ref,
                        quote_span=quote,
                        char_start=start,
                        char_end=end,
                        model_version="deterministic-extractor-v1",
                        verified_span=True,
                    )
                )

        for m in re.finditer(r"(\d+)\s*pack-?years?[^.\n]*quit\s+(\d+)\s*years?\s*ago", text, re.IGNORECASE):
            if _is_negated(text, m.start()):
                continue
            quote = m.group(0).strip()
            ok, start, end = verify_quote_span(text, quote)
            if ok:
                facts.append(
                    ExtractedFact(
                        fact_id=f"ext-smoke-{doc_idx}-{start}",
                        category="smoking_pack_years",
                        payload={"pack_years": int(m.group(1)), "years_since_quit": int(m.group(2))},
                        confidence=0.97,
                        source_document_ref=doc_ref,
                        quote_span=quote,
                        char_start=start,
                        char_end=end,
                        model_version="deterministic-extractor-v1",
                        verified_span=True,
                    )
                )

        for m in re.finditer(r"(?:12-lead ECG|ECG)[^.\n]*(paroxysmal atrial fibrillation|atrial fibrillation|AFib)[^.\n]*", text, re.IGNORECASE):
            if _is_negated(text, m.start()):
                continue
            quote = m.group(0).strip()
            ok, start, end = verify_quote_span(text, quote)
            if ok:
                facts.append(
                    ExtractedFact(
                        fact_id=f"ext-afib-{doc_idx}-{start}",
                        category="external_ecg_dx",
                        payload={"finding": "paroxysmal_afib", "icd10_candidate": "I48.0"},
                        confidence=0.96,
                        source_document_ref=doc_ref,
                        quote_span=quote,
                        char_start=start,
                        char_end=end,
                        model_version="deterministic-extractor-v1",
                        verified_span=True,
                    )
                )

    return facts


def build_deterministic_snapshot_synthesis(snapshot: dict[str, Any]) -> dict[str, Any]:
    """Deterministic FDA §3060-compliant clinical synthesis fallback (zero LLM hallucination risk)."""
    pt = snapshot.get("patient", {})
    hazards = snapshot.get("safetyHazards", [])
    unlisted = snapshot.get("unlistedConditions", [])
    derived = snapshot.get("derived", {})
    prevent = derived.get("prevent", {})
    kdigo = derived.get("kdigo") or {}

    name = pt.get("name", "Patient")
    age_sex = f"{pt.get('age', '')}{pt.get('sex', '')}".strip()
    ckm = pt.get("ckmStage", "CKM Assessment")

    summary_parts = [
        f"{name} ({age_sex}, {ckm}) carries a 10-year AHA PREVENT CVD risk of {prevent.get('total10', '—')}%",
    ]
    if kdigo.get("code"):
        summary_parts.append(f"with KDIGO {kdigo['code']} ({kdigo.get('risk', 'monitored')} risk)")
    if hazards:
        summary_parts.append(f"and {len(hazards)} active iatrogenic safety signal(s) requiring immediate reconciliation.")
    elif unlisted:
        summary_parts.append(f"and {len(unlisted)} evidence-supported unlisted chronic condition(s).")
    else:
        summary_parts.append("with no immediate medication-organ contradictions detected.")

    tradeoffs: list[str] = []
    for h in hazards:
        tradeoffs.append(f"Safety priority ({h.get('owner', 'PCP')}): {h.get('title', '')} — {h.get('detail', '')}")
    for u in unlisted[:3]:
        tradeoffs.append(f"De-obfuscation ({u.get('icd10', '')}): {u.get('name', '')} — {u.get('recommendedAction', '')}")
    if not tradeoffs:
        tradeoffs.append("Continue guideline-directed longitudinal monitoring and preventive gap closure.")

    ap_lines = [f"ASSESSMENT & PLAN — {name} ({age_sex})"]
    if hazards:
        ap_lines.append("1. Safety Reconciliation:")
        for h in hazards:
            ap_lines.append(f"   - {h.get('title', '')}: {h.get('detail', '')}")
    if unlisted:
        ap_lines.append("2. Unlisted Conditions for Problem List Verification:")
        for u in unlisted:
            ap_lines.append(f"   - {u.get('name', '')} ({u.get('icd10', '')}): {u.get('recommendedAction', '')}")
    if not hazards and not unlisted:
        ap_lines.append("1. Chronic Disease Maintenance: Continue current evidence-based therapy and preventive surveillance.")

    avs = (
        f"Hello {pt.get('firstName') or name}, we reviewed your latest laboratory trends and medicines today. "
        + (f"Our first priority is protecting your organs by addressing {hazards[0].get('title', 'medication safety')}. " if hazards else "")
        + (f"We also identified {len(unlisted)} health condition(s) to track more closely on your chart. " if unlisted else "")
        + "Please contact the clinic if you notice dizziness, swelling, shortness of breath, or side effects."
    )

    return {
        "executiveSummary": " ".join(summary_parts),
        "tradeoffs": tradeoffs,
        "apNote": "\n".join(ap_lines),
        "patientAvs": avs,
        "numericClaims": [],
        "proposedTherapies": [],
    }


def synthesize_clinical_snapshot(
    snapshot: dict[str, Any],
    gateway: MedGemmaGateway | None = None,
) -> tuple[dict[str, Any], str, bool]:
    """
    Generate grounded clinical prose synthesis via MedGemma when LLM_MODE=openai_compatible,
    strictly constrained to canonical numeric observations provided in `snapshot`.
    Returns (candidate_payload, model_version, used_llm).
    """
    gw = gateway or MedGemmaGateway()
    fallback = build_deterministic_snapshot_synthesis(snapshot)
    if gw.mode != "openai_compatible":
        return fallback, "deterministic-core-v1", False

    # Build a compact, token-efficient canonical clinical summary for MedGemma
    pt = snapshot.get("patient", {})
    compact_labs = []
    for panel in snapshot.get("organPanels", []):
        for a in panel.get("analytes", []):
            if a.get("status") != "normal" or a.get("key") in ("egfr", "uacr", "hba1c", "tsh", "k", "ldl", "hgb", "alt", "ast"):
                compact_labs.append(
                    f"{a.get('shortName', a.get('key'))}={a.get('latestValue')} {a.get('unit', '')} ({a.get('status')})"
                )

    prompt_context = {
        "demographics": {
            "age": pt.get("age"),
            "sex": pt.get("sex"),
            "ckmStage": pt.get("ckmStage"),
        },
        "canonicalLabs": compact_labs[:18],
        "derived": snapshot.get("derived", {}),
        "activeMeds": [m.get("name") for m in snapshot.get("medications", [])],
        "allergies": [a.get("substance") for a in snapshot.get("allergies", [])],
        "safetyHazards": [h.get("title") for h in snapshot.get("safetyHazards", [])],
        "unlistedConditions": [
            {"name": u.get("name"), "icd10": u.get("icd10"), "summary": u.get("summary")}
            for u in snapshot.get("unlistedConditions", [])
        ],
    }

    try:
        resp = gw.chat_completion(
            tier="synthesizer",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an FDA §3060 Non-Device Clinical Decision Support synthesizer. "
                        "NEVER invent lab values or compute equations; ONLY cite exact numbers present in canonicalLabs or derived. "
                        "NEVER recommend drugs matching listed allergies or contradicting safetyHazards. "
                        "Return strict JSON with keys: "
                        '{"executiveSummary":"2-sentence clinician synthesis",'
                        '"tradeoffs":["bullet 1","bullet 2"],'
                        '"apNote":"concise numbered Assessment & Plan",'
                        '"patientAvs":"plain-language 3-sentence patient summary",'
                        '"numericClaims":[{"key":"egfr","value":54}],'
                        '"proposedTherapies":[]}'
                    ),
                },
                {"role": "user", "content": json.dumps(prompt_context)},
            ],
            temperature=0.0,
        )
        raw = resp["choices"][0]["message"]["content"]
        # Handle models that wrap JSON in markdown fences
        cleaned = raw.strip()
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.DOTALL).strip()
        parsed = json.loads(cleaned)
        if not isinstance(parsed, dict) or not parsed.get("executiveSummary"):
            return fallback, "deterministic-core-v1", False
        return {
            "executiveSummary": str(parsed.get("executiveSummary", fallback["executiveSummary"])),
            "tradeoffs": [str(x) for x in parsed.get("tradeoffs", fallback["tradeoffs"])][:5],
            "apNote": str(parsed.get("apNote", fallback["apNote"])),
            "patientAvs": str(parsed.get("patientAvs", fallback["patientAvs"])),
            "numericClaims": parsed.get("numericClaims", []),
            "proposedTherapies": parsed.get("proposedTherapies", []),
        }, gw.synth_model, True
    except Exception:
        return fallback, "deterministic-core-v1", False
