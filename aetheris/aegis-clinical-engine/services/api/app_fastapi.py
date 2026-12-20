"""
Production FastAPI Application Entrypoint (uvicorn services.api.app_fastapi:app --port 8000).
Uses the exact same AetherisClinicalService as dev_server.py.
"""

from __future__ import annotations

import json
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from services.ai_orchestrator.gateway import build_deterministic_snapshot_synthesis
from services.api.service import AetherisClinicalService

# Load local .env if present (skip during unit tests so offline deterministic CI stays fast)
if not os.getenv("PYTEST_CURRENT_TEST") and os.getenv("AETHERIS_SKIP_DOTENV") != "1":
    load_dotenv(Path(__file__).resolve().parent.parent.parent / ".env", override=False)

app = FastAPI(
    title="AETHERIS Clinical Intelligence API",
    version="0.1.0",
    description="4-Layer Neuro-Symbolic Clinical Decision De-Obfuscation Engine (FDA §3060 Non-Device CDS)",
)

origins = [o.strip() for o in os.getenv("AETHERIS_CORS_ORIGINS", "http://127.0.0.1:8765,http://localhost:8765").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=("*" not in origins),
    allow_methods=["*"],
    allow_headers=["*"],
)

service = AetherisClinicalService()


class CommitTodoPayload(BaseModel):
    actor: str = "Dr. Elena Rostova, MD"
    conditions: list[str] = Field(default_factory=list)
    interventions: list[str] = Field(default_factory=list)
    prevention: list[str] = Field(default_factory=list)
    proposedTherapies: list[dict[str, Any]] = Field(default_factory=list)


class DelegatePayload(BaseModel):
    actor: str = "Dr. Elena Rostova, MD"
    protocols: list[str] = Field(default_factory=list)


class SnapshotSynthesisPayload(BaseModel):
    snapshot: dict[str, Any]


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    return service.health()


@app.get("/api/v1/panel/{provider_id}/command")
def get_panel_command(provider_id: str) -> dict[str, Any]:
    return service.get_panel_command(provider_id)


@app.post("/api/v1/panel/{provider_id}/delegate")
def delegate_panel(provider_id: str, body: DelegatePayload) -> dict[str, Any]:
    return service.delegate_panel_batch(provider_id, body.model_dump())


@app.get("/api/v1/patients/{patient_id}/cockpit")
def get_patient_cockpit(patient_id: str) -> dict[str, Any]:
    try:
        return service.get_patient_cockpit(patient_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/v1/patients/{patient_id}/commit-todo")
def commit_patient_todo(patient_id: str, body: CommitTodoPayload) -> dict[str, Any]:
    try:
        return service.commit_patient_todo(patient_id, body.model_dump())
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/v1/synthesis/snapshot")
def synthesize_snapshot(body: SnapshotSynthesisPayload) -> dict[str, Any]:
    return service.synthesize_from_snapshot(body.snapshot)


@app.post("/api/v1/synthesis/stream")
def synthesize_snapshot_stream(body: SnapshotSynthesisPayload) -> StreamingResponse:
    def event_stream() -> Iterator[str]:
        deterministic = build_deterministic_snapshot_synthesis(body.snapshot)
        frame1 = {
            "stage": "deterministic",
            "status": "deterministic_ready",
            "model": "deterministic-core-v1",
            "synthesis": {
                "executiveSummary": deterministic["executiveSummary"],
                "tradeoffs": deterministic["tradeoffs"],
                "apNote": deterministic["apNote"],
                "patientAvs": deterministic["patientAvs"],
            },
        }
        yield f"event: deterministic\ndata: {json.dumps(frame1)}\n\n"

        verified = service.synthesize_from_snapshot(body.snapshot)
        yield f"event: synthesis\ndata: {json.dumps(verified)}\n\n"
        yield "event: done\ndata: {}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
