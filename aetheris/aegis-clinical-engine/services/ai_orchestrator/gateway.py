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

    def chat_completion(
        self,
        *,
        tier: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.0,
    ) -> dict[str, Any]:
        """Invoke MedGemma 2 E4B (tier='extractor') or 26B MoE (tier='synthesizer')."""
        base_url = self.extractor_url if tier == "extractor" else self.synth_url
        model = self.extractor_model if tier == "extractor" else self.synth_model
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "response_format": {"type": "json_object"},
        }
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
        with urllib.request.urlopen(req, timeout=self.timeout_sec) as resp:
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
