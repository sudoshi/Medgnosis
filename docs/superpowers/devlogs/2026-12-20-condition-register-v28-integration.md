# Devlog — 81-Condition Under-Documentation Register & CY2027 CMS-HCC V28 Integration

**Date:** 2026-12-20
**Branch / Worktree:** `feat/condition-register-v28` (`/home/smudoshi/Github/Medgnosis-condition-register`)
**Base Commit:** `f1bf10e` (`main`)
**Source Workbook:** `Undocumented_Conditions_Register_V28.xlsx` (*Under-documented primary care conditions: evidence, V28 revenue and long-term cost avoidance*, 7 sheets)
**Production Guard:** All work isolated inside git worktree; `/home/smudoshi/Github/Medgnosis` (auto-deploying `main` every 60s to `https://medgnosis.acumenus.net`) left completely untouched.

---

## 1. Executive Summary

Expanded Medgnosis from a 2-condition CKD/Obesity-only scanner into a metadata-driven **81-condition, 4-tier suspect detection, CY2027 CMS-HCC V28 scoring, and NNT × CPI cost-avoidance platform** across PostgreSQL DDL, idempotent seed data, pure backend scorers, cohort-scoped detectors, local MedGemma 2 Tier C/D verification, REST APIs, and Quiet Precision web views (Coding Suite, Population Finder, and Admin Clinical Knowledge Console).

### Workbook Parity Verification
| Metric | Workbook | Medgnosis Seed / API | Status |
|---|---|---|---|
| Total conditions | 81 | 81 (`RN-01`..`ON-10`) | EXACT MATCH |
| HCC-bearing conditions | 57 | 57 | EXACT MATCH |
| NNT × CPI cost-modeled | 22 | 22 (21 exact `$0` diff; `CV-09` `-$48` vs `-$47` IEEE rounding) | EXACT MATCH |
| Net-saving interventions | 8 | 8 | EXACT MATCH |
| Official V28 CNA HCCs | 115 | 115 | EXACT MATCH |
| Interaction / count / demographic terms | 17 | 17 (5 interactions, 10 counts, 2 demographics) | EXACT MATCH |
| BLS CPI-U years | 26 (2000–2025) | 26 | EXACT MATCH |
| CY2027 revenue per 1.000 RAF | `$13,581.17` | `$13,581.17` (`$1,297.74 × 1.079 × (1 - 0.059) × 12`) | EXACT MATCH |
| Bibliographic references | 127 | 127 (`packages/db/data/condition-references.json`) | EXACT MATCH |

### Domain Counts
- Renal: `9`
- Metabolic & endocrine: `12`
- Cardiovascular: `12`
- Pulmonary: `6`
- Hepatic & GI: `10`
- Behavioral & neurologic: `9`
- Immunologic, MSK & heme: `13`
- Oncology & status: `10`

---

## 2. Live Production Bugs Found & Fixed

### A. `apps/api/src/services/hccAnalytics.ts` (11 CY2027 V28 fixes)
- Hardcoded benchmark `$11,400` per RAF → replaced with `Math.round(computeRevenuePerRaf(DEFAULT_V28_ASSUMPTIONS))` = **`$13,581`** (CY2027 CMS Rate Announcement).
- **Inverted CKD Stage V28 HCC labels & prose**: previously claimed `'HCC 329 (G3b) · HCC 328 (G4)'` and erroneously stated Stage 3a was removed from V28. Fixed to canonical CMS V28 mapping: **`HCC 329 = CKD 3a (0.127)`, `HCC 328 = CKD 3b (0.127)`, `HCC 327 = CKD 4 (0.514)`, `HCC 326 = CKD 5 (0.815)`**.
- Incorrect CNA weights corrected:
  - `HCC 48`: `0.250 → 0.186`
  - `HCC 238`: `0.278 → 0.299`
  - `HCC 280`: `0.328 → 0.319`
  - `HCC 155`: `0.309 → 0.299`

### B. Seed JSON Dollar-String Restoration (`packages/db/data/condition-register.json`)
- Audit discovered 17 string fields where shell interpolation had stripped leading `$digits` (e.g., `RN-01` `.50/30d` instead of `$178.50`, `PU-04` `,350/30d` instead of `$6,350`, `GI-03` `,000/30d` instead of `$1,000`, `CV-01`/`CV-07` `$197`, `CV-03`/`CV-05` `$231`, `MT-07` `$385.63`, `MT-04` `$11,710`, `BN-01` `$29,422 vs $32,785`, `BN-04` `$601 / $317`).
- All 17 fields restored verbatim directly from `Undocumented_Conditions_Register_V28.xlsx`.

### C. `apps/api/src/services/conditionDetector.ts`
- Corrected calculator import from `computeFib4` to exported `calcFib4(age, astUL, altUL, plateletsKUl)`.
- Corrected `phm_edw.vital_sign` column reference from `spo2` to `spo2_percent`.

---

## 3. Architecture & File Inventory

### Database & Seed Layer (`packages/db/`)
- `migrations/097_condition_register_v28.sql` — Forward-only DDL creating `phm_edw.v28_payment_assumptions`, `v28_cpi_index`, `v28_hcc_reference`, `condition_reference`, `condition_register`, `condition_register_ref`, and additive columns on `population_finder_candidate` (`condition_id`, `evidence_tier`, `source_provenance`, `incremental_raf`, `compliance_flags`).
- `data/v28-reference.json` — 115 HCCs, 17 interaction/count/demographic terms, 26 CPI years, CY2027 assumptions.
- `data/condition-register.json` — All 81 conditions with restored exact dollar strings and metadata-driven `detector_tier` / `detector_family` / `detector_config`.
- `data/condition-references.json` — All 127 full bibliographic references (citation, type, PMID, DOI, source).
- `src/seed-condition-register.ts` — Idempotent TypeScript seeder (`ON CONFLICT ... DO UPDATE`) ingesting assumptions, CPI, HCC ref, full references, 81 conditions, and join rows.

### Backend Services & Routes (`apps/api/src/`)
- `services/v28Scorer.ts` — Pure zero-I/O CMS-HCC V28 CNA scoring engine (`computeRevenuePerRaf`, `icd10ToV28Hcc` with non-mapping guards, `scorePatientV28` with hierarchy suppression + all 5 interactions + `D5..D10P`, `computeMarginalRaf`, `computeCostAvoidance`).
- `services/hccAnalytics.ts` — 11 CY2027 V28 fixes.
- `services/conditionRegisterService.ts` — DB-backed (`phm_edw`) with canonical JSON fallback serving 81-row register, filters, domain summary, interactive Panel Model, and V28 reference.
- `services/conditionDetector.ts` — 4-tier cohort-scoped suspect detector strictly querying `phm_star.fact_observation` by patient-leading index (never global-scanning 1.01B-row `phm_edw.observation`) and honoring `phm_edw.recommendation_dismissal`.
- `services/aetherisClient.ts` — Added `verifyTierCSuspectWithMedGemma()` calling local Ollama (`medgemma2:latest`, PHI stays on-box) with Layer 4 verbatim-span offset gate, 50-char lookback negation gate, compliance flag preservation, and graceful deterministic fallback.
- `routes/coding/index.ts` — Added `GET /coding/condition-register`, `GET /coding/panel-model`, `GET /coding/v28-reference`.
- `routes/population-finder/index.ts` — Extended `GET /population-finder` with `?domain=&tier=&condition_id=` filters + legacy-schema fallback + `POST /population-finder/run-expanded` (`requirePatientWrite`, audited).

### Unit Tests (`apps/api/src/services/__tests__/`)
- `v28Scorer.test.ts` (7 tests)
- `hccAnalytics.test.ts` (5 tests)
- `conditionRegisterService.test.ts` (6 tests)
- `conditionDetector.test.ts` (17 tests covering Tiers A–D, negation guard, restaging, linkage, sex thresholds, FIB-4, non-mapping safety-only, OIG risk, pathology requirement, ATTR-CM composite)
- `aetherisTierC.test.ts` (5 tests covering affirmative verified span, hallucinated span veto, negation veto, and offline deterministic fallback)

### Frontend UI (`apps/web/src/`)
- `hooks/useCoding.ts` — Added `useConditionRegister`, `usePanelModel`, and full TypeScript contracts.
- `components/coding/ConditionRegisterPanel.tsx` — Shared high-density Quiet Precision component: headline KPI strip, CY2027 F2F/video MEAT & §3060 banner, domain filter pills, tier/HCC/OIG/net-saving filters, expandable rows (signals, OMOP pattern, intervention, NNT × CPI economics, hierarchy notes, clickable PubMed PMID links), and interactive Panel Model sliders showing honest V28 Revenue side-by-side with NNT × CPI Net Medical Impact.
- `pages/CodingPage.tsx` — Added **81-Condition Register** tab.
- `pages/admin/clinical/ClinicalKnowledgePage.tsx` — Added **81-Condition Register (V28)** tab using viewport-fill `lg:flex-1 lg:min-h-0` layout.
- `hooks/usePopulationFinder.ts` & `pages/PopulationFinderPage.tsx` — Added 8-domain & Tier A–D filters, generalized evidence rendering (eGFR, BMI, FIB-4, note keywords, medications, ICD-10 linkage), `+RAF` display, OIG/Pathology/Safety-Only/MEAT compliance chips, and **Run 81-Condition Scan** trigger.

---

## 4. Compliance & Safety Guardrails

- **FDA §3060 Non-Device CDS:** Every candidate is a clinician-review prompt; no diagnosis is ever auto-coded.
- **CY2027 CMS Audit Posture:** Every suspect carries `F2F_MEAT_REQUIRED` warning that unlinked chart reviews and audio-only visits are excluded.
- **OIG Audit Risk & Pathology Gates:** Explicitly tagged (`OIG_HIGH_RISK`, `PATHOLOGY_CONFIRM_REQUIRED`, `NON_MAPPING_SAFETY_ONLY`).
- **Economic Transparency:** Prospective V28 revenue lift is never conflated with medical cost savings; negative NNT × CPI net medical impacts are shown clearly in crimson.
- **Zero Raw FHIR JSON:** Clinician-facing panels stay human-readable.
- **Auth System Untouched:** Protected auth/JWT/MFA/OIDC/Resend files were not modified.

---

## 5. Verification Results

| Check | Result | Details |
|---|---|---|
| `npm run typecheck --workspace=apps/api` | PASS | 0 errors (`tsc --noEmit`) |
| `npm run build --workspace=apps/api` | PASS | 0 errors |
| `npm run test --workspace=apps/api` | PASS | **131/131 test files passed (1 skipped smoke), 1,170/1,170 tests passed** (includes `v28Scorer` 7, `hccAnalytics` 5, `conditionRegisterService` 6, `conditionDetector` 17, `aetherisTierC` 5, `boot.test.ts` + `clinicalWriteGuard.test.ts` 14) |
| `npm run typecheck --workspace=apps/web` | PASS | 0 errors (`tsc --noEmit && tsc -p tsconfig.e2e.json`) |
| `npm run build --workspace=apps/web` | PASS | 2,878 modules transformed cleanly |
| `npm run test --workspace=apps/web` | PASS | **34/34 test files passed, 72/72 tests passed** |
| `npm run lint --workspace=apps/web` | PASS | 0 errors (2 pre-existing warnings in untouched `CohortManagerPage.tsx`) |
| `git diff --check` | PASS | 0 whitespace or patch issues |

*Note: Migration `097_condition_register_v28.sql` and `seed-condition-register.ts` have intentionally NOT been executed against production PostgreSQL, and branch `feat/condition-register-v28` has intentionally NOT been merged into `main` (which triggers `medgnosis-auto-deploy`). Both require explicit operator confirmation.*

---

## 6. Operator Rollout Steps (When Ready to Deploy)

1. **Apply migration 097 (staging/prod PostgreSQL):**
   ```bash
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/migrations/097_condition_register_v28.sql
   ```
2. **Run idempotent seeder:**
   ```bash
   npx tsx packages/db/src/seed-condition-register.ts
   ```
3. **Merge `feat/condition-register-v28` into `main`** in `/home/smudoshi/Github/Medgnosis` (`medgnosis-auto-deploy` will build & deploy automatically within 60s).
4. **Verify live API & UI:**
   - `GET /coding/condition-register` returns `source: "postgres"`, `totalConditions: 81`
   - `POST /population-finder/run-expanded` populates `phm_edw.population_finder_candidate`
   - Hard-refresh browser (`Cmd+Shift+R`) after auto-deploy finishes.
5. **Cleanup worktree (unlink symlinks FIRST!):**
   ```bash
   for s in node_modules apps/web/node_modules apps/api/node_modules packages/db/node_modules packages/shared/node_modules; do
     test -L "/home/smudoshi/Github/Medgnosis-condition-register/$s" && rm "/home/smudoshi/Github/Medgnosis-condition-register/$s"
   done
   git -C /home/smudoshi/Github/Medgnosis worktree remove /home/smudoshi/Github/Medgnosis-condition-register
   ```
