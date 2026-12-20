"""Canonical Clinical State Graph dataclasses (100% stdlib, zero external runtime dependencies)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class ObservationPoint:
    observed_at: str
    value: float
    unit: str
    source_fhir_ref: str
    origin: str = "ehr_structured"


@dataclass
class MedicationRecord:
    med_id: str
    name: str
    rxnorm_code: str
    ingredient: str
    drug_class: str
    daily_dose_mg: float
    dose_text: str
    source: str = "ehr_structured"  # 'ehr_structured' | 'pbm_surescripts' | 'medgemma_extracted'
    source_ref: str = ""
    quote_span: str = ""


@dataclass
class ConditionRecord:
    condition_id: str
    name: str
    icd10: str
    snomed: str
    ehr_status: str  # 'listed' | 'unlisted'
    severity: str    # 'critical' | 'caution' | 'nominal'
    confidence: int
    guideline: str
    hcc: str = ""
    summary: str = ""
    evidence_tags: list[str] = field(default_factory=list)
    evidence_refs: list[str] = field(default_factory=list)
    linked_analytes: list[str] = field(default_factory=list)
    linked_meds: list[str] = field(default_factory=list)
    recommended_action: str = ""


@dataclass
class ExtractedFact:
    fact_id: str
    category: str  # 'otc_medication' | 'smoking_pack_years' | 'family_hx' | 'external_ecg_dx' | 'alcohol'
    payload: dict[str, Any]
    confidence: float
    source_document_ref: str
    quote_span: str
    char_start: int
    char_end: int
    model_version: str
    verified_span: bool = True


@dataclass
class SafetyHazard:
    hazard_id: str
    cluster_id: str
    title: str
    severity: str  # 'critical' | 'caution' | 'info'
    detail: str
    owner: str
    trigger_meds: list[str] = field(default_factory=list)
    trigger_analytes: list[str] = field(default_factory=list)
    evidence_refs: list[str] = field(default_factory=list)


@dataclass
class PreventionItem:
    item_id: str
    ring: str        # 'general' | 'specific'
    title: str
    short_title: str
    authority: str
    status: str      # 'critical' | 'caution' | 'horizon' | 'current'
    due_label: str
    detail: str
    order_code: str
    linked_analytes: list[str] = field(default_factory=list)
    linked_conditions: list[str] = field(default_factory=list)


@dataclass
class PatientClinicalState:
    patient_id: str
    mrn: str
    name: str
    sex: str  # 'M' | 'F'
    age: int
    dob: str
    cadence: str  # 'today' | 'async'
    visit_label: str
    allergies: list[str] = field(default_factory=list)
    allergy_classes: list[str] = field(default_factory=list)
    pack_years: float = 0.0
    years_since_quit: float | None = None
    is_current_smoker: bool = False
    alcohol_drinks_per_wk: float = 0.0
    premature_cad_fhx: bool = False
    last_colonoscopy_years: float | None = None
    last_mammogram_years: float | None = None
    last_cervical_years: float | None = None
    has_hcv_screen: bool = False
    has_hiv_screen: bool = False
    has_pcv21: bool = False
    has_shingrix: bool = False
    last_tdap_years: float | None = None
    has_aaa_us: bool = False
    has_fibroscan: bool = False
    observations: dict[str, list[ObservationPoint]] = field(default_factory=dict)
    medications: list[MedicationRecord] = field(default_factory=list)
    listed_conditions: list[ConditionRecord] = field(default_factory=list)
    documents: list[dict[str, Any]] = field(default_factory=list)
    extracted_facts: list[ExtractedFact] = field(default_factory=list)
    home_sbp: float | None = None
    home_dbp: float | None = None
    waist_cm: float | None = None
    height_cm: float = 175.0
    hr_bpm: int = 72
    spo2_pct: int = 98
