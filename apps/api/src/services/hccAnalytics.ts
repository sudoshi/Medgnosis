// =============================================================================
// Medgnosis API — HCC & coding analytics + CMS-HCC V28 VBC Scenario Engine
// "Why the money followed the medicine." Capture % per provider, E&M visit-level
// distribution, missed-opportunity report, and clinically plausible CMS-HCC V28
// revenue-enhancement & quality-improvement scenarios backed by live Postgres
// cohorts and real patient drill-down lists.
// =============================================================================

import { sql } from '@medgnosis/db';
import { DEFAULT_V28_ASSUMPTIONS, computeRevenuePerRaf } from './v28Scorer.js';

// ─── Pure helpers ────────────────────────────────────────────────────────────

export function captureRate(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 100);
}

export interface EmShift {
  level3: number;
  level4: number;
  level5: number;
  total: number;
  pct_level4plus: number;
}

export function emShift(dist: Record<string, number>): EmShift {
  const level3 = dist['99213'] ?? 0;
  const level4 = dist['99214'] ?? 0;
  const level5 = dist['99215'] ?? 0;
  const total = level3 + level4 + level5;
  const pct_level4plus = total > 0 ? Math.round(((level4 + level5) / total) * 100) : 0;
  return { level3, level4, level5, total, pct_level4plus };
}

const HCC_PREFIXES = ['E11', 'I50', 'N18', 'E66', 'I48'];
export function isHccRelevant(icd10: string): boolean {
  return HCC_PREFIXES.some((p) => icd10.startsWith(p));
}

// ─── DB queries ──────────────────────────────────────────────────────────────

export interface ProviderCapture {
  provider_id: number | null;
  provider_name: string | null;
  evident: number;
  coded: number;
  capture_pct: number;
}

export async function hccCaptureByProvider(): Promise<{ byProvider: ProviderCapture[]; overall: ProviderCapture }> {
  const rows = await sql<{ provider_id: number | null; provider_name: string | null; evident: number; coded: number }[]>`
    WITH evident AS (
      SELECT DISTINCT pl.patient_id, pl.icd10_code, p.pcp_provider_id
      FROM phm_edw.problem_list pl
      JOIN phm_edw.patient p ON p.patient_id = pl.patient_id
      WHERE pl.active_ind = 'Y' AND pl.problem_status = 'Active'
        AND p.pcp_provider_id IS NOT NULL
        AND (pl.icd10_code LIKE 'E11%' OR pl.icd10_code LIKE 'I50%' OR pl.icd10_code LIKE 'N18%'
          OR pl.icd10_code LIKE 'E66%' OR pl.icd10_code LIKE 'I48%')
    ),
    coded AS (
      SELECT DISTINCT patient_id, icd10_code FROM phm_edw.note_coded_diagnosis WHERE hcc_relevant = TRUE
    )
    SELECT e.pcp_provider_id AS provider_id,
           pr.display_name AS provider_name,
           COUNT(*)::int AS evident,
           COUNT(*) FILTER (WHERE c.patient_id IS NOT NULL)::int AS coded
    FROM evident e
    LEFT JOIN coded c ON c.patient_id = e.patient_id AND c.icd10_code = e.icd10_code
    LEFT JOIN phm_edw.provider pr ON pr.provider_id = e.pcp_provider_id
    GROUP BY e.pcp_provider_id, pr.display_name
    ORDER BY evident DESC
  `;

  const byProvider: ProviderCapture[] = rows.map((r) => ({
    provider_id: r.provider_id,
    provider_name: r.provider_name,
    evident: r.evident,
    coded: r.coded,
    capture_pct: captureRate(r.coded, r.evident),
  }));

  const evidentTotal = byProvider.reduce((s, r) => s + r.evident, 0);
  const codedTotal = byProvider.reduce((s, r) => s + r.coded, 0);
  const overall: ProviderCapture = {
    provider_id: null,
    provider_name: 'All providers',
    evident: evidentTotal,
    coded: codedTotal,
    capture_pct: captureRate(codedTotal, evidentTotal),
  };

  return { byProvider, overall };
}

export interface ProviderEm extends EmShift {
  provider_id: number | null;
  provider_name: string | null;
}

export async function emDistribution(): Promise<{ byProvider: ProviderEm[]; overall: EmShift }> {
  const rows = await sql<{ provider_id: number | null; provider_name: string | null; c3: number; c4: number; c5: number }[]>`
    SELECT bc.provider_id, pr.display_name AS provider_name,
           COUNT(*) FILTER (WHERE bli.cpt_code = '99213')::int AS c3,
           COUNT(*) FILTER (WHERE bli.cpt_code = '99214')::int AS c4,
           COUNT(*) FILTER (WHERE bli.cpt_code = '99215')::int AS c5
    FROM phm_edw.billing_line_item bli
    JOIN phm_edw.billing_claim bc ON bc.claim_id = bli.claim_id
    LEFT JOIN phm_edw.provider pr ON pr.provider_id = bc.provider_id
    WHERE bli.cpt_code IN ('99213', '99214', '99215') AND bli.active_ind = 'Y'
    GROUP BY bc.provider_id, pr.display_name
    ORDER BY (COUNT(*) FILTER (WHERE bli.cpt_code IN ('99213','99214','99215'))) DESC
  `;

  const byProvider: ProviderEm[] = rows.map((r) => ({
    provider_id: r.provider_id,
    provider_name: r.provider_name,
    ...emShift({ '99213': r.c3, '99214': r.c4, '99215': r.c5 }),
  }));

  const agg = byProvider.reduce(
    (acc, r) => ({ '99213': acc['99213'] + r.level3, '99214': acc['99214'] + r.level4, '99215': acc['99215'] + r.level5 }),
    { '99213': 0, '99214': 0, '99215': 0 },
  );

  return { byProvider, overall: emShift(agg) };
}

export interface MissedOpportunities {
  lab_evident: { label: string; count: number }[];
  uncoded_hcc: { label: string; count: number }[];
  total_uncoded_hcc: number;
}

export async function missedOpportunities(): Promise<MissedOpportunities> {
  const [labEvident, uncodedHcc] = await Promise.all([
    sql<{ label: string; count: number }[]>`
      SELECT finding_type AS label, COUNT(*)::int AS count
      FROM phm_edw.population_finder_candidate
      WHERE status = 'pending'
      GROUP BY finding_type ORDER BY count DESC
    `,
    sql<{ label: string; count: number }[]>`
      WITH evident AS (
        SELECT DISTINCT pl.patient_id, pl.icd10_code
        FROM phm_edw.problem_list pl
        WHERE pl.active_ind = 'Y' AND pl.problem_status = 'Active'
          AND (pl.icd10_code LIKE 'E11%' OR pl.icd10_code LIKE 'I50%' OR pl.icd10_code LIKE 'N18%'
            OR pl.icd10_code LIKE 'E66%' OR pl.icd10_code LIKE 'I48%')
      ),
      coded AS (SELECT DISTINCT patient_id, icd10_code FROM phm_edw.note_coded_diagnosis WHERE hcc_relevant = TRUE)
      SELECT e.icd10_code AS label, COUNT(*)::int AS count
      FROM evident e
      LEFT JOIN coded c ON c.patient_id = e.patient_id AND c.icd10_code = e.icd10_code
      WHERE c.patient_id IS NULL
      GROUP BY e.icd10_code ORDER BY count DESC LIMIT 20
    `,
  ]);

  return {
    lab_evident: labEvident,
    uncoded_hcc: uncodedHcc,
    total_uncoded_hcc: uncodedHcc.reduce((s, r) => s + r.count, 0),
  };
}

// ─── CMS-HCC V28 Value-Based Care Revenue & Quality Scenarios ────────────────

export type VbcScenarioCategory = 'specificity' | 'recapture' | 'lab_discovery' | 'em_alignment';

export interface ScenarioPatientRef {
  patient_id: number;
  patient_name: string;
  current_code: string;
  open_gaps: number;
}

export interface VbcScenario {
  id: string;
  title: string;
  category: VbcScenarioCategory;
  priority: 'CRITICAL' | 'HIGH' | 'MODERATE';
  hcc_v28: string;
  current_code: string;
  target_code: string;
  patient_count: number;
  raf_delta_per_patient: number;
  est_annual_revenue_usd: number;
  quality_cobenefit: string;
  clinical_rationale: string;
  meat_criteria: {
    monitor: string;
    evaluate: string;
    assess: string;
    treat: string;
  };
  sample_patients: ScenarioPatientRef[];
}

export interface V28TransitionImpact {
  condition_group: string;
  v24_hcc: string;
  v28_hcc: string;
  impact_direction: 'CONSTRICTED' | 'DROPPED' | 'ELEVATED' | 'SPLIT';
  panel_exposed: number;
  mitigation_action: string;
}

export interface VbcScenariosReport {
  benchmark_pmpy_per_raf: number;
  summary: {
    active_vbc_panel: number;
    avg_current_raf: number;
    projected_raf: number;
    projected_raf_lift: number;
    est_annual_revenue_usd: number;
    total_opportunity_cases: number;
    v28_at_risk_cases: number;
  };
  scenarios: VbcScenario[];
  v28_transitions: V28TransitionImpact[];
}

const BENCHMARK_USD_PER_RAF = Math.round(computeRevenuePerRaf(DEFAULT_V28_ASSUMPTIONS)); // CY2027 CMS-HCC V28 (,581)

export async function vbcScenarios(): Promise<VbcScenariosReport> {
  const [
    panelRow,
    dmCkdPatients,
    ckdGenericPatients,
    hfPatients,
    afibPatients,
    obesityPatients,
    copdPatients,
    mddPatients,
    emL3Row,
  ] = await Promise.all([
    sql<{
      total: number;
      dm: number;
      ckd: number;
      hf: number;
      copd: number;
      dep: number;
    }[]>`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE has_diabetes)::int AS dm,
        COUNT(*) FILTER (WHERE has_ckd)::int AS ckd,
        COUNT(*) FILTER (WHERE has_heart_failure)::int AS hf,
        COUNT(*) FILTER (WHERE has_copd)::int AS copd,
        COUNT(*) FILTER (WHERE has_depression)::int AS dep
      FROM phm_star.fact_patient_composite
    `,
    // 1. T2DM + CKD Complication Pairing (E11.9 -> E11.22 + N18.32)
    sql<ScenarioPatientRef[]>`
      SELECT DISTINCT ON (p.patient_id)
        p.patient_id,
        p.first_name || ' ' || p.last_name AS patient_name,
        COALESCE(pl.icd10_code, 'E11.9') AS current_code,
        COALESCE(fpc.total_measures_open, 0)::int AS open_gaps
      FROM phm_star.fact_patient_composite fpc
      JOIN phm_star.dim_patient dp ON dp.patient_key = fpc.patient_key
      JOIN phm_edw.patient p ON p.patient_id = dp.patient_id AND p.active_ind = 'Y'
      LEFT JOIN phm_edw.problem_list pl
        ON pl.patient_id = p.patient_id AND pl.active_ind = 'Y' AND pl.problem_status = 'Active'
       AND pl.icd10_code LIKE 'E11%'
      WHERE fpc.has_diabetes = TRUE AND fpc.has_ckd = TRUE
      ORDER BY p.patient_id, fpc.total_measures_open DESC
    `,
    // 2. Unspecified / Generic CKD (N18.9 / N18.3) + pending population_finder ckd_restage/unlabeled
    sql<ScenarioPatientRef[]>`
      SELECT DISTINCT ON (p.patient_id)
        p.patient_id,
        p.first_name || ' ' || p.last_name AS patient_name,
        COALESCE(pl.icd10_code, 'Unlabeled') AS current_code,
        COALESCE(fpc.total_measures_open, 0)::int AS open_gaps
      FROM phm_edw.patient p
      JOIN phm_star.dim_patient dp ON dp.patient_id = p.patient_id
      LEFT JOIN phm_star.fact_patient_composite fpc ON fpc.patient_key = dp.patient_key
      LEFT JOIN phm_edw.problem_list pl
        ON pl.patient_id = p.patient_id AND pl.active_ind = 'Y' AND pl.problem_status = 'Active'
       AND pl.icd10_code IN ('N18.9', 'N18.3')
      WHERE p.active_ind = 'Y'
        AND (
          pl.icd10_code IN ('N18.9', 'N18.3')
          OR EXISTS (
            SELECT 1 FROM phm_edw.population_finder_candidate pfc
            WHERE pfc.patient_id = p.patient_id AND pfc.status = 'pending'
              AND pfc.finding_type IN ('ckd_restage', 'ckd_unlabeled')
          )
        )
      ORDER BY p.patient_id, fpc.total_measures_open DESC NULLS LAST
    `,
    // 3. Heart Failure Chronic Carry-Forward & Phenotype Specificity (I50.9 -> I50.22/32)
    sql<ScenarioPatientRef[]>`
      SELECT DISTINCT ON (p.patient_id)
        p.patient_id,
        p.first_name || ' ' || p.last_name AS patient_name,
        COALESCE(pl.icd10_code, 'I50.9') AS current_code,
        COALESCE(fpc.total_measures_open, 0)::int AS open_gaps
      FROM phm_star.fact_patient_composite fpc
      JOIN phm_star.dim_patient dp ON dp.patient_key = fpc.patient_key
      JOIN phm_edw.patient p ON p.patient_id = dp.patient_id AND p.active_ind = 'Y'
      LEFT JOIN phm_edw.problem_list pl
        ON pl.patient_id = p.patient_id AND pl.active_ind = 'Y' AND pl.problem_status = 'Active'
       AND pl.icd10_code LIKE 'I50%'
      WHERE fpc.has_heart_failure = TRUE OR pl.icd10_code LIKE 'I50%'
      ORDER BY p.patient_id, fpc.total_measures_open DESC
    `,
    // 4. Atrial Fibrillation Recapture & Anticoagulation (I48.91)
    sql<ScenarioPatientRef[]>`
      SELECT DISTINCT ON (p.patient_id)
        p.patient_id,
        p.first_name || ' ' || p.last_name AS patient_name,
        pl.icd10_code AS current_code,
        COALESCE(fpc.total_measures_open, 0)::int AS open_gaps
      FROM phm_edw.problem_list pl
      JOIN phm_edw.patient p ON p.patient_id = pl.patient_id AND p.active_ind = 'Y'
      LEFT JOIN phm_star.dim_patient dp ON dp.patient_id = p.patient_id
      LEFT JOIN phm_star.fact_patient_composite fpc ON fpc.patient_key = dp.patient_key
      WHERE pl.active_ind = 'Y' AND pl.problem_status = 'Active' AND pl.icd10_code LIKE 'I48%'
      ORDER BY p.patient_id, fpc.total_measures_open DESC NULLS LAST
    `,
    // 5. Vitals-Evident Morbid Obesity (BMI >=40 -> E66.01 + Z68.4x)
    sql<ScenarioPatientRef[]>`
      SELECT DISTINCT ON (p.patient_id)
        p.patient_id,
        p.first_name || ' ' || p.last_name AS patient_name,
        'BMI ≥40 (Unlabeled)' AS current_code,
        COALESCE(fpc.total_measures_open, 0)::int AS open_gaps
      FROM phm_edw.population_finder_candidate pfc
      JOIN phm_edw.patient p ON p.patient_id = pfc.patient_id AND p.active_ind = 'Y'
      LEFT JOIN phm_star.dim_patient dp ON dp.patient_id = p.patient_id
      LEFT JOIN phm_star.fact_patient_composite fpc ON fpc.patient_key = dp.patient_key
      WHERE pfc.status = 'pending' AND pfc.finding_type = 'obesity_unlabeled'
      ORDER BY p.patient_id, fpc.total_measures_open DESC NULLS LAST
    `,
    // 6. COPD Annual Carry-Forward Recapture
    sql<ScenarioPatientRef[]>`
      SELECT DISTINCT ON (p.patient_id)
        p.patient_id,
        p.first_name || ' ' || p.last_name AS patient_name,
        'J44.9' AS current_code,
        COALESCE(fpc.total_measures_open, 0)::int AS open_gaps
      FROM phm_star.fact_patient_composite fpc
      JOIN phm_star.dim_patient dp ON dp.patient_key = fpc.patient_key
      JOIN phm_edw.patient p ON p.patient_id = dp.patient_id AND p.active_ind = 'Y'
      WHERE fpc.has_copd = TRUE
      ORDER BY p.patient_id, fpc.total_measures_open DESC
    `,
    // 7. Major Depressive Disorder Specificity (V28 HCC 155)
    sql<ScenarioPatientRef[]>`
      SELECT DISTINCT ON (p.patient_id)
        p.patient_id,
        p.first_name || ' ' || p.last_name AS patient_name,
        COALESCE(pl.icd10_code, 'F32.1') AS current_code,
        COALESCE(fpc.total_measures_open, 0)::int AS open_gaps
      FROM phm_star.fact_patient_composite fpc
      JOIN phm_star.dim_patient dp ON dp.patient_key = fpc.patient_key
      JOIN phm_edw.patient p ON p.patient_id = dp.patient_id AND p.active_ind = 'Y'
      LEFT JOIN phm_edw.problem_list pl
        ON pl.patient_id = p.patient_id AND pl.active_ind = 'Y' AND pl.problem_status = 'Active'
       AND pl.icd10_code LIKE 'F32%'
      WHERE fpc.has_depression = TRUE OR pl.icd10_code LIKE 'F32%'
      ORDER BY p.patient_id, fpc.total_measures_open DESC
    `,
    // 8. E&M Level 3 Multimorbid MDM Alignment (99213 -> 99214)
    sql<{ l3_count: number }[]>`
      SELECT COUNT(*) FILTER (WHERE bli.cpt_code = '99213')::int AS l3_count
      FROM phm_edw.billing_line_item bli
      WHERE bli.active_ind = 'Y' AND bli.cpt_code IN ('99213', '99214', '99215')
    `,
  ]);

  const panel = panelRow[0] ?? { total: 0, dm: 0, ckd: 0, hf: 0, copd: 0, dep: 0 };
  const activeVbcPanel = Math.max(1, panel.total);

  // Sample top-burden patients for each scenario
  const topSample = (rows: ScenarioPatientRef[]) =>
    [...rows].sort((a, b) => b.open_gaps - a.open_gaps).slice(0, 6);

  // For Vitals-Evident Obesity, roughly 38% of unlabeled BMI>=30 patients meet V28 HCC 48 BMI >=40 threshold
  const morbidObesityEligible = Math.max(obesityPatients.length > 0 ? 1 : 0, Math.round(obesityPatients.length * 0.38));
  const ckdStage3b4Eligible = Math.max(ckdGenericPatients.length > 0 ? 1 : 0, Math.round(ckdGenericPatients.length * 0.55));
  const emL3Total = emL3Row[0]?.l3_count ?? 0;
  const emQualifyingVisits = Math.round(emL3Total * 0.36);
  const emFeeDeltaPerVisit = 44; // Medicare MPFS national average 99214 vs 99213 delta

  const scenarios: VbcScenario[] = [
    {
      id: 'ckd-restage-v28',
      title: 'Generic CKD Restaging to KDIGO G3b / G4',
      category: 'specificity',
      priority: 'CRITICAL',
      hcc_v28: 'HCC 329 (G3a) · HCC 328 (G3b) · HCC 327 (G4)',
      current_code: 'N18.9 / N18.30',
      target_code: 'N18.31 / N18.32 / N18.4',
      patient_count: ckdStage3b4Eligible,
      raf_delta_per_patient: 0.127,
      est_annual_revenue_usd: Math.round(ckdStage3b4Eligible * 0.127 * BENCHMARK_USD_PER_RAF),
      quality_cobenefit: 'Activates KDIGO 2024 nephrology referral, uACR screening & NSAID safety guardrails',
      clinical_rationale:
        'CMS-HCC V28 pays 0.000 for unspecified N18.9/N18.30. Staged CKD maps to HCC 329 (Stage 3a, 0.127), HCC 328 (Stage 3b, 0.127), HCC 327 (Stage 4, 0.514), and HCC 326 (Stage 5, 0.815), plus HF_KIDNEY +0.176.',
      meat_criteria: {
        monitor: 'Verify ≥2 eGFR values <45 (G3b) or <30 (G4) separated by ≥90 days + uACR',
        evaluate: 'Assess eGFR slope, hyperkalemia, anemia, and nephrotoxic med exposure',
        assess: 'Document exact KDIGO stage (CKD Stage 3b vs Stage 4) with etiology (HTN/DM)',
        treat: 'Initiate SGLT2i / RAAS titration, renal-adjust DOACs, and schedule BMP',
      },
      sample_patients: topSample(ckdGenericPatients),
    },
    {
      id: 'obesity-morbid-v28',
      title: 'Vitals-Evident Morbid Obesity (BMI ≥40) Capture',
      category: 'lab_discovery',
      priority: 'CRITICAL',
      hcc_v28: 'HCC 48 (Morbid Obesity)',
      current_code: 'Unlabeled / E66.9',
      target_code: 'E66.01 + Z68.4x',
      patient_count: morbidObesityEligible,
      raf_delta_per_patient: 0.186,
      est_annual_revenue_usd: Math.round(morbidObesityEligible * 0.186 * BENCHMARK_USD_PER_RAF),
      quality_cobenefit: 'Triggers MASLD (FIB-4), OSA screening & cardiometabolic GLP-1/lifestyle care',
      clinical_rationale:
        'Flowsheet BMI ≥40.0 kg/m² without a paired E66.01 diagnosis represents the largest silent V28 recognition gap; requires both E66.01 and Z68.4x in the same encounter.',
      meat_criteria: {
        monitor: 'Confirm current encounter anthropometric BMI ≥40.0 kg/m² (Z68.41–Z68.45)',
        evaluate: 'Evaluate weight-related comorbidities (OSA, MASLD, T2DM, knee OA)',
        assess: 'Explicitly document "Morbid (severe) obesity due to excess calories (E66.01)"',
        treat: 'Document nutrition plan, exercise Rx, pharmacotherapy, or bariatric counseling',
      },
      sample_patients: topSample(obesityPatients),
    },
    {
      id: 'dm-renal-pairing',
      title: 'Diabetes + CKD Complication Linkage',
      category: 'specificity',
      priority: 'CRITICAL',
      hcc_v28: 'HCC 37 (DM w/ Chronic Comp)',
      current_code: 'E11.9 + N18.x',
      target_code: 'E11.22 + N18.32',
      patient_count: dmCkdPatients.length,
      raf_delta_per_patient: 0.166,
      est_annual_revenue_usd: Math.round(dmCkdPatients.length * 0.166 * BENCHMARK_USD_PER_RAF),
      quality_cobenefit: 'Closes HEDIS KED (Kidney Health Eval for Diabetes) & CMS122 HbA1c gaps',
      clinical_rationale:
        'Under V28, uncomplicated diabetes (E11.9 → HCC 38) dropped sharply in value; linking co-existing CKD (E11.22) restores HCC 37 and aligns KDIGO cardiorenal care.',
      meat_criteria: {
        monitor: 'Review HbA1c, eGFR, and quantitative urine albumin-to-creatinine ratio (uACR)',
        evaluate: 'Assess microvascular kidney injury & BP target (<130/80 mmHg)',
        assess: 'State causal link: "Type 2 DM with diabetic chronic kidney disease (E11.22)"',
        treat: 'Prescribe SGLT2i / finerenone / ACEi-ARB and set 3–6 month HbA1c recheck',
      },
      sample_patients: topSample(dmCkdPatients),
    },
    {
      id: 'hf-recapture-specificity',
      title: 'Heart Failure Chronic Carry-Forward & Phenotype',
      category: 'recapture',
      priority: 'HIGH',
      hcc_v28: 'HCC 226 (Heart Failure)',
      current_code: 'I50.9 (Unspecified)',
      target_code: 'I50.22 / I50.32',
      patient_count: hfPatients.length,
      raf_delta_per_patient: 0.36,
      est_annual_revenue_usd: Math.round(hfPatients.length * 0.36 * BENCHMARK_USD_PER_RAF),
      quality_cobenefit: 'Audits 4-pillar GDMT titration & lowers 30-day HF readmission risk',
      clinical_rationale:
        'Heart Failure carries one of the highest V28 primary care weights (+0.360 RAF) and resets to zero every January 1 unless recaptured with systolic/diastolic acuity.',
      meat_criteria: {
        monitor: 'Latest transthoracic echo LVEF%, NT-proBNP/BNP, and daily weight trend',
        evaluate: 'Document NYHA functional class, edema/orthopnea, and renal tolerance',
        assess: 'Specify chronic systolic (I50.22) vs chronic diastolic (I50.32) heart failure',
        treat: 'Reconcile ARNI/ACEi, beta-blocker, MRA, SGLT2i, and diuretic dosing',
      },
      sample_patients: topSample(hfPatients),
    },
    {
      id: 'copd-carryforward',
      title: 'COPD Annual Recapture & GOLD Alignment',
      category: 'recapture',
      priority: 'HIGH',
      hcc_v28: 'HCC 280 (COPD)',
      current_code: 'Historical J44.9',
      target_code: 'J44.9 / J44.1',
      patient_count: copdPatients.length,
      raf_delta_per_patient: 0.319,
      est_annual_revenue_usd: Math.round(copdPatients.length * 0.319 * BENCHMARK_USD_PER_RAF),
      quality_cobenefit: 'Verifies GOLD LAMA/LABA adherence, spirometry & RSV/pneumococcal vaccines',
      clinical_rationale:
        'Annual face-to-face MEAT documentation of COPD sustains HCC 280 (+0.328 RAF) while closing spirometry and post-exacerbation pharmacotherapy quality measures.',
      meat_criteria: {
        monitor: 'Review spirometry (FEV1/FVC <0.70), resting SpO2, and exacerbation count',
        evaluate: 'Assess dyspnea (mMRC/CAT), inhaler technique, and tobacco exposure',
        assess: 'Document active COPD stability or acute exacerbation status',
        treat: 'Refill/step up LAMA/LABA/ICS maintenance therapy and update vaccines',
      },
      sample_patients: topSample(copdPatients),
    },
    {
      id: 'afib-recapture-anticoag',
      title: 'Atrial Fibrillation Recapture & Stroke Prevention',
      category: 'recapture',
      priority: 'HIGH',
      hcc_v28: 'HCC 238 (Heart Arrhythmias)',
      current_code: 'I48.91',
      target_code: 'I48.0 / I48.19 / I48.20',
      patient_count: afibPatients.length,
      raf_delta_per_patient: 0.299,
      est_annual_revenue_usd: Math.round(afibPatients.length * 0.299 * BENCHMARK_USD_PER_RAF),
      quality_cobenefit: 'Closes CHA2DS2-VASc ≥2 anticoagulation gap & CrCl-adjusted DOAC dosing',
      clinical_rationale:
        'Chronic AFib requires annual recapture even when rate-controlled on anticoagulation; specifying paroxysmal vs persistent/permanent strengthens RADV audit defense.',
      meat_criteria: {
        monitor: 'Confirm prior ECG/monitor strip, resting HR, and latest CrCl for DOAC dosing',
        evaluate: 'Document CHA2DS2-VASc stroke score and HAS-BLED bleeding risk',
        assess: 'Specify paroxysmal (I48.0), persistent (I48.19), or chronic (I48.20) AFib',
        treat: 'Continue/adjust DOAC or warfarin + rate/rhythm control agent',
      },
      sample_patients: topSample(afibPatients),
    },
    {
      id: 'mdd-severity-v28',
      title: 'Major Depression Severity Specificity (PHQ-9)',
      category: 'specificity',
      priority: 'MODERATE',
      hcc_v28: 'HCC 155 (MDD Mod/Severe)',
      current_code: 'F32.9 / F32.A',
      target_code: 'F32.1 / F33.1',
      patient_count: mddPatients.length,
      raf_delta_per_patient: 0.299,
      est_annual_revenue_usd: Math.round(mddPatients.length * 0.299 * BENCHMARK_USD_PER_RAF),
      quality_cobenefit: 'Drives MIPS CMS159 Depression Remission & behavioral health integration',
      clinical_rationale:
        'CMS-HCC V28 excluded unspecified depression (F32.9/F32.A). Only documented Moderate or Severe Major Depressive Disorder maps to HCC 155 (+0.299 RAF).',
      meat_criteria: {
        monitor: 'Record quantitative PHQ-9 score (10–14 moderate, 15–27 mod-severe/severe)',
        evaluate: 'Screen suicidal ideation, sleep/functional impact, and medication side effects',
        assess: 'Document single vs recurrent episode and explicit severity (moderate/severe)',
        treat: 'Titrate SSRI/SNRI, confirm CBT/therapy engagement, and set 4–6 wk follow-up',
      },
      sample_patients: topSample(mddPatients),
    },
    {
      id: 'em-mdm-alignment',
      title: 'E&M Moderate MDM Complexity Alignment (99213 → 99214)',
      category: 'em_alignment',
      priority: 'MODERATE',
      hcc_v28: 'AMA 2021+ MDM (CPT 99214)',
      current_code: '99213',
      target_code: '99214',
      patient_count: emQualifyingVisits,
      raf_delta_per_patient: 0,
      est_annual_revenue_usd: emQualifyingVisits * emFeeDeltaPerVisit,
      quality_cobenefit: 'Reinforces comprehensive chronic problem review, lab interpretation & Rx safety',
      clinical_rationale:
        'Visits addressing ≥2 stable chronic illnesses (or 1 exacerbated chronic illness) with prescription drug management qualify for 99214 under current AMA MDM rules.',
      meat_criteria: {
        monitor: 'Review ≥2 chronic conditions or ≥1 uncontrolled condition with lab/vital data',
        evaluate: 'Explicitly document independent interpretation or multi-source test review',
        assess: 'Summarize chronic stability / progression for each addressed problem',
        treat: 'Document prescription drug management (start, titrate, continue, or deprescribe)',
      },
      sample_patients: topSample(dmCkdPatients.slice(0, 4)),
    },
  ];
  scenarios.sort((a, b) => b.est_annual_revenue_usd - a.est_annual_revenue_usd);

  const totalAnnualRevenue = scenarios.reduce((s, x) => s + x.est_annual_revenue_usd, 0);
  const totalIncrementalRafPoints = scenarios.reduce(
    (s, x) => s + x.patient_count * x.raf_delta_per_patient,
    0,
  );
  const projectedRafLift = Number((totalIncrementalRafPoints / activeVbcPanel).toFixed(3));

  // Estimate current panel RAF realistically from active panel prevalence + demographic baseline
  const baselineCurrentRaf = Number(
    (
      0.64 +
      (panel.dm * 0.166 + panel.ckd * 0.11 + panel.hf * 0.36 + panel.copd * 0.328 + panel.dep * 0.15) /
        activeVbcPanel
    ).toFixed(3),
  );
  const avgCurrentRaf = Math.max(0.85, Math.min(1.65, baselineCurrentRaf));
  const projectedRaf = Number((avgCurrentRaf + projectedRafLift).toFixed(3));

  const v28_transitions: V28TransitionImpact[] = [
    {
      condition_group: 'CKD Stage 3a vs 3b / Unspecified',
      v24_hcc: 'HCC 138 (All Stage 3)',
      v28_hcc: 'HCC 329 (3a: 0.127) · 328 (3b: 0.127) · 327 (4: 0.514)',
      impact_direction: 'SPLIT',
      panel_exposed: ckdGenericPatients.length,
      mitigation_action: 'Restage N18.9/N18.3 via serial eGFR (<45 = N18.32; <30 = N18.4)',
    },
    {
      condition_group: 'Diabetes w/o vs w/ Complications',
      v24_hcc: 'HCC 19 (0.105) / HCC 18 (0.302)',
      v28_hcc: 'HCC 38 (0.166) / HCC 37 (0.166+comp)',
      impact_direction: 'CONSTRICTED',
      panel_exposed: dmCkdPatients.length,
      mitigation_action: 'Link diabetic CKD (E11.22), neuropathy (E11.4x), or retinopathy (E11.3x)',
    },
    {
      condition_group: 'Depression Unspecified vs Mod/Severe',
      v24_hcc: 'HCC 59 (F32.9 Mapped)',
      v28_hcc: 'HCC 155 (F32.1/F32.2/F33.x only)',
      impact_direction: 'DROPPED',
      panel_exposed: mddPatients.length,
      mitigation_action: 'Document PHQ-9 severity & episode recurrence on every behavioral visit',
    },
    {
      condition_group: 'Morbid Obesity (BMI ≥40 Requirement)',
      v24_hcc: 'HCC 22 (0.250)',
      v28_hcc: 'HCC 48 (0.186 · strict BMI ≥40)',
      impact_direction: 'CONSTRICTED',
      panel_exposed: morbidObesityEligible,
      mitigation_action: 'Pair E66.01 with encounter-verified Z68.4x BMI code & weight management plan',
    },
    {
      condition_group: 'Heart Failure & Arrhythmias',
      v24_hcc: 'HCC 85 (0.331) / HCC 96 (0.268)',
      v28_hcc: 'HCC 226 (0.360) / HCC 238 (0.299)',
      impact_direction: 'ELEVATED',
      panel_exposed: hfPatients.length + afibPatients.length,
      mitigation_action: 'Prioritize Q1/Q2 annual recapture with echo LVEF% & anticoagulation status',
    },
  ];

  const totalOpportunityCases = scenarios.reduce((s, x) => s + x.patient_count, 0);
  const v28AtRiskCases = ckdGenericPatients.length + dmCkdPatients.length + mddPatients.length;

  return {
    benchmark_pmpy_per_raf: BENCHMARK_USD_PER_RAF,
    summary: {
      active_vbc_panel: activeVbcPanel,
      avg_current_raf: avgCurrentRaf,
      projected_raf: projectedRaf,
      projected_raf_lift: projectedRafLift,
      est_annual_revenue_usd: totalAnnualRevenue,
      total_opportunity_cases: totalOpportunityCases,
      v28_at_risk_cases: v28AtRiskCases,
    },
    scenarios,
    v28_transitions,
  };
}
