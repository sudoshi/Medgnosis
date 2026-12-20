"""
Production FastAPI Application Entrypoint (uvicorn services.api.app_fastapi:app --port 8000).
Uses the exact same AetherisClinicalService as dev_server.py.
"""

from __future__ import annotations

import os
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from services.api.service import AetherisClinicalService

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
