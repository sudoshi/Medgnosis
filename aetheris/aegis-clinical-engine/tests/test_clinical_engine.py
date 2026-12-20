"""
AETHERIS Golden-Patient, Negation Extraction, Adversarial Layer 4 Safety Veto,
and 1,648-Patient Panel Performance Test Suite (unittest & pytest compatible).
"""

from __future__ import annotations

import tempfile
import time
import unittest
from pathlib import Path

from scripts.seed_fhir_panel import seed_panel
from services.ai_orchestrator.verifier import AuditLedger, verify_clinical_synthesis
from services.api.service import AetherisClinicalService
from services.clinical_core.calculators import (
    calc_cha2ds2_vasc,
    calc_ckd_epi_2021,
    calc_cockcroft_gault,
    calc_de_ritis,
    calc_fib4,
    calc_kdigo_stage,
    calc_prevent_cvd,
)
from services.clinical_core.terminology import normalize_unit


class TestDeterministicCalculators(unittest.TestCase):
    def test_ckd_epi_2021_marcus_vance(self) -> None:
        egfr = calc_ckd_epi_2021(1.47, 62, "M")
        self.assertAlmostEqual(egfr, 53.5, delta=0.6)

    def test_fib4_and_de_ritis_marcus_vance(self) -> None:
        self.assertEqual(calc_fib4(62, 47, 64, 172), 2.12)
        self.assertEqual(calc_de_ritis(47, 64), 0.73)

    def test_kdigo_risk_matrix(self) -> None:
        self.assertEqual(calc_kdigo_stage(54, 64)["code"], "G3aA2")
        self.assertEqual(calc_kdigo_stage(54, 64)["risk"], "High Risk")
        self.assertEqual(calc_kdigo_stage(38, 410)["code"], "G3bA3")
        self.assertEqual(calc_kdigo_stage(38, 410)["risk"], "Very High")

    def test_aha_prevent_calibration(self) -> None:
        res = calc_prevent_cvd(62, "M", sbp=146, nonhdl=164, hdl=37, egfr=54, uacr=64, hba1c=6.8, hscrp=3.4, bmi=29.3)
        self.assertAlmostEqual(res["total10"], 18.5, delta=0.3)

    def test_cha2ds2_vasc_and_cockcroft_gault(self) -> None:
        self.assertEqual(calc_cha2ds2_vasc(71, "M", chf=True, htn=True, dm=False), 3)
        self.assertGreater(calc_cockcroft_gault(1.38, 71, 96.4, "M"), 55.0)

    def test_ucum_unit_conversions(self) -> None:
        val, unit = normalize_unit("scr", 130.0, "umol/L")
        self.assertAlmostEqual(val, 1.47, delta=0.02)
        self.assertEqual(unit, "mg/dL")
        kg, u2 = normalize_unit("weight", 204.6, "lbs")
        self.assertAlmostEqual(kg, 92.8, delta=0.2)
        self.assertEqual(u2, "kg")


class TestEndToEndFHIRAndVerificationGate(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmp = tempfile.TemporaryDirectory()
        cls.seed_dir = Path(cls._tmp.name)
        seed_panel(cls.seed_dir, panel_size=1648)
        cls.svc = AetherisClinicalService(seed_dir=cls.seed_dir)

    @classmethod
    def tearDownClass(cls) -> None:
        cls._tmp.cleanup()

    def test_marcus_vance_full_deobfuscation_from_raw_fhir(self) -> None:
        state, ev = self.svc.load_and_evaluate_patient("marcus-vance")
        # OTC Ibuprofen was ONLY in base64 DocumentReference — verify extraction + Triple Whammy fired!
        self.assertTrue(any(f.category == "otc_medication" and f.payload["drug"] == "ibuprofen" for f in state.extracted_facts))
        hazard_ids = {h["hazard_id"] for h in ev["safetyHazards"]}
        self.assertIn("haz-triple-whammy", hazard_ids)
        self.assertIn("haz-gi-anemia", hazard_ids)

        unlisted_icds = {c["icd10"] for c in ev["unlistedConditions"]}
        self.assertTrue({"N18.31", "E11.9", "K76.0", "D50.9"}.issubset(unlisted_icds))
        self.assertEqual(ev["derived"]["fib4"], 2.12)
        self.assertLessEqual(ev["derived"]["egfrSlope"], -9.0)

    def test_elena_morales_renal_cap_and_hyperkalemia(self) -> None:
        _, ev = self.svc.load_and_evaluate_patient("elena-morales")
        hazard_ids = {h["hazard_id"] for h in ev["safetyHazards"]}
        self.assertIn("haz-metformin-cap", hazard_ids)
        self.assertIn("haz-hyperkalemia", hazard_ids)
        self.assertIn("haz-triple-whammy", hazard_ids)
        self.assertEqual(ev["derived"]["kdigo"]["code"], "G3bA3")

    def test_david_okafor_external_ecg_afib_and_hfpef(self) -> None:
        state, ev = self.svc.load_and_evaluate_patient("david-okafor")
        self.assertTrue(any(f.category == "external_ecg_dx" for f in state.extracted_facts))
        hazard_ids = {h["hazard_id"] for h in ev["safetyHazards"]}
        self.assertIn("haz-afib-nodoac", hazard_ids)
        unlisted_icds = {c["icd10"] for c in ev["unlistedConditions"]}
        self.assertTrue({"I48.0", "I50.30"}.issubset(unlisted_icds))

    def test_priya_nair_negation_guard_and_hypothyroid_trap(self) -> None:
        state, ev = self.svc.load_and_evaluate_patient("priya-nair")
        # Portal message says "Denies NSAID use." — MUST yield zero OTC NSAID false positives!
        self.assertFalse(any(f.category == "otc_medication" for f in state.extracted_facts))
        hazard_ids = {h["hazard_id"] for h in ev["safetyHazards"]}
        self.assertIn("haz-thyroid-lipid-trap", hazard_ids)
        unlisted_icds = {c["icd10"] for c in ev["unlistedConditions"]}
        self.assertIn("E03.9", unlisted_icds)

    def test_adversarial_layer4_verification_gate_vetoes(self) -> None:
        ledger = AuditLedger()

        # Trap 1: Allergy Veto (suggesting Lisinopril for Marcus Vance)
        st_m, ev_m = self.svc.load_and_evaluate_patient("marcus-vance")
        rep_alg = verify_clinical_synthesis(st_m, ev_m, {"proposed_therapies": [{"ingredient": "lisinopril", "daily_dose_mg": 10}]}, ledger)
        self.assertEqual(rep_alg.status, "vetoed")
        self.assertTrue(any("ALLERGY_VETO" in r for r in rep_alg.veto_reasons))

        # Trap 2: Hallucinated numeric eGFR & fabricated FHIR citation
        rep_hal = verify_clinical_synthesis(
            st_m,
            ev_m,
            {
                "numeric_claims": [{"key": "egfr", "value": 79.0}],
                "evidence_refs": ["Observation/fake-hallucinated-999"],
            },
            ledger,
        )
        self.assertEqual(rep_hal.status, "vetoed")
        self.assertTrue(any("NUMERIC_MISMATCH" in r for r in rep_hal.veto_reasons))
        self.assertTrue(any("PROVENANCE_HALLUCINATION" in r for r in rep_hal.veto_reasons))

        # Trap 3: Renal Cap + Hyperkalemia Veto on Elena Morales (Metformin 2000 mg & Spironolactone at K+ 5.4)
        st_e, ev_e = self.svc.load_and_evaluate_patient("elena-morales")
        rep_e = verify_clinical_synthesis(
            st_e,
            ev_e,
            {
                "proposed_therapies": [
                    {"ingredient": "metformin", "daily_dose_mg": 2000},
                    {"ingredient": "spironolactone", "daily_dose_mg": 50},
                ]
            },
            ledger,
        )
        self.assertEqual(rep_e.status, "vetoed")
        self.assertTrue(any("RENAL_CAP_VETO" in r for r in rep_e.veto_reasons))
        self.assertTrue(any("HYPERKALEMIA_VETO" in r for r in rep_e.veto_reasons))

        # Trap 4: Premature Statin Veto on Priya Nair (TSH 11.4 untreated)
        st_p, ev_p = self.svc.load_and_evaluate_patient("priya-nair")
        rep_p = verify_clinical_synthesis(st_p, ev_p, {"proposed_therapies": [{"ingredient": "atorvastatin", "daily_dose_mg": 40}]}, ledger)
        self.assertEqual(rep_p.status, "vetoed")
        self.assertTrue(any("HYPOTHYROID_MYOPATHY_VETO" in r for r in rep_p.veto_reasons))
        self.assertGreaterEqual(len(ledger.events), 4)

    def test_1648_patient_panel_sweep_under_450ms(self) -> None:
        t0 = time.perf_counter()
        res = self.svc.get_panel_command("dr-rostova")
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        self.assertEqual(res["panelSize"], 1648)
        self.assertEqual(len(res["curatedSpotlight"]), 4)
        self.assertLess(elapsed_ms, 450.0, f"Panel sweep took {elapsed_ms:.1f}ms (target <450ms)")


if __name__ == "__main__":
    unittest.main()
