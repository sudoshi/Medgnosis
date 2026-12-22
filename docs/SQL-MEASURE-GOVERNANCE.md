# Medgnosis — SQL Quality Measure Governance Guide

*Last updated: 2026-12-22*

## 1. Authoritative Evaluation Architecture

**PostgreSQL (`apps/api/src/services/measureCalculatorV2.ts`) is the sole quality-measure evaluator in Medgnosis.**

- The legacy HAPI CQL engine, QDM bridge, semantic-drift review pipeline, and CMS122 CQL promotion toggles were formally retired (see `CLAUDE.md` and `docs/superpowers/plans/2026-12-22-global-completion-checklist.md`).
- All 45 clinical condition bundles and measure results are computed deterministically via SQL into `phm_star.fact_measure_result` (`source = 'sql_bundle'`, `evaluation_scope = 'full_population'`).
- Nightly patient open-gap counts are snapshotted into `phm_star.fact_patient_gap_snapshot` (`migration 100`) so Care Lists trend sparklines and Measures period deltas reflect real longitudinal history rather than synthetic values.

## 2. Standards-Compliant Outputs (SQL-Derived)

Even without a CQL runtime, Medgnosis generates standards-validated interoperability and reporting outputs directly from SQL measure results and EDW clinical tables:

| Standard | Implementation | Validator Command | Latest Verified Result |
| :--- | :--- | :--- | :--- |
| **US Core 7.0.0 & QI-Core 7.0.2** | FHIR R4 mappers + SuperNote FHIR builder + MeasureReport fixtures | `VALIDATOR_JAR=validator_cli.jar ./scripts/fhir-validate.sh` | 13/13 fixtures, **0 errors, 0 warnings** |
| **Da Vinci DEQM 5.0.0** | `apps/api/src/services/deqm/careGaps.ts` (`open-gap`, `closed-gap`, `prospective-gap`) | `VALIDATOR_JAR=validator_cli.jar ./scripts/deqm-validate.sh` | 3/3 bundles, **0 errors, 0 warnings** |
| **QRDA Cat I & Cat III** | `apps/api/src/services/qrda/qrdaCat1.ts` (with clinical data-element entries) & `qrdaCat3.ts` | `./scripts/qrda-validate.sh` | Local XML OK (`QRDA_CVU_*` opt-in for CMS CVU+) |
| **CMS QPP JSON** | `apps/api/src/services/qrda/qppJson.ts` | `./scripts/qpp-validate.sh` | Local JSON OK (`QPP_VALIDATE_CMD` opt-in for CMS sandbox) |

Validator scripts automatically record their latest pass/fail summary and fixture counts to `apps/api/test-fixtures/fhir/validator-results.json`, which is surfaced in **Admin → Conformance & Data Quality**.

## 3. Clinical Math & Safety Governance

- **AHA PREVENT 2024 CVD Risk:** Implemented via exact published Khan et al. (*Circulation* 2024 + 2026-10-14 Erratum) base, uACR, HbA1c, SDI, and full 10- and 30-year coefficients (`preventCoefficients.ts`), verified to 0.0% parity against 8 independent R `preventr` golden vectors (`preventAndEgfr.test.ts`).
- **Authoritative eGFR Rule:** Prefers lab-reported eGFR when dated ≤365 days; otherwise computes CKD-EPI 2021 from latest serum creatinine. Display, KDIGO staging, CKD ghost de-obfuscation, and renal safety vetoes all consume this single authoritative value, flagging >30% lab-vs-equation discordance explicitly (`resolveAuthoritativeEgfr`).
- **Deterministic Layer 2 / Layer 4 Separation:** LLMs (local MedGemma 2 / Abby) never compute clinical risk math, quality measure compliance, or override Layer 4 hard safety vetoes.

## 4. Related Documentation
- [Known Limitations](KNOWN-LIMITATIONS.md)
- [Admin Operator Guide](ADMIN-OPERATOR-GUIDE.md)
- [CMS Measure Bundles Runbook](superpowers/runbooks/cms-measure-bundles.md)
- [QRDA/QPP Validation Runbook](superpowers/runbooks/qrda-qpp-validation.md)
