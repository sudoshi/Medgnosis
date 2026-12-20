// =============================================================================
// Medgnosis API — Cohort high-risk flags, 25 standard primary care cohorts,
// and urgency-triaged cohort matching.
// Specialist & primary care population tools: clinician-specified flags computed
// continuously over the bounded cohort, plus fast indexed matching over
// fact_patient_composite + problem_list + patient_flag (zero observation scans).
// =============================================================================

import { sql } from '@medgnosis/db';

// ─── Pure flag helpers ───────────────────────────────────────────────────────

export function flagHyperkalemia(k: number | null): boolean {
  return k != null && k >= 5.5;
}
export function flagGfrLow(gfr: number | null): boolean {
  return gfr != null && gfr < 30;
}
export function flagNewAceArbNoBmp(p: { onAceArb: boolean; hasRecentBmp: boolean }): boolean {
  return p.onAceArb && !p.hasRecentBmp;
}

export type CohortCategory = 'cardiometabolic' | 'chronic' | 'prevention' | 'complex';

export type CompositeFlagKey =
  | 'has_diabetes'
  | 'has_hypertension'
  | 'has_cad'
  | 'has_heart_failure'
  | 'has_copd'
  | 'has_ckd'
  | 'has_depression';

export interface CohortCriteria {
  category?: CohortCategory;
  care_focus?: string;
  conditions?: string[]; // ICD-10 prefixes
  flags?: string[]; // all required flags
  any_flag?: string[]; // at least one flag
  composite_flag?: CompositeFlagKey;
  worst_bundle?: string[];
  open_gaps_min?: number;
  chronic_min?: number;
  days_unseen_min?: number;
  age_min?: number;
  age_max?: number;
  gender?: 'F' | 'M';
  compliance_max?: number;
  risk_tiers?: string[];
}

export interface CohortCandidate {
  conditions: string[];
  flags: string[];
  age?: number | null;
  gender?: string | null;
  open_gaps?: number;
  chronic_count?: number;
  compliance_pct?: number | null;
  days_since_visit?: number | null;
  worst_bundle_code?: string | null;
  risk_tier?: string | null;
  has_diabetes?: boolean;
  has_hypertension?: boolean;
  has_cad?: boolean;
  has_heart_failure?: boolean;
  has_copd?: boolean;
  has_ckd?: boolean;
  has_depression?: boolean;
}

/** A patient matches when every specified criterion predicate passes. */
export function matchesCohort(p: CohortCandidate, criteria: CohortCriteria): boolean {
  const condReq = criteria.conditions ?? [];
  if (condReq.length > 0 && !p.conditions.some((c) => condReq.some((pre) => c.startsWith(pre)))) {
    return false;
  }

  const flagReq = criteria.flags ?? [];
  if (flagReq.length > 0 && !flagReq.every((f) => p.flags.includes(f))) {
    return false;
  }

  const anyFlagReq = criteria.any_flag ?? [];
  if (anyFlagReq.length > 0 && !anyFlagReq.some((f) => p.flags.includes(f))) {
    return false;
  }

  if (criteria.composite_flag && !p[criteria.composite_flag]) {
    return false;
  }

  const bundleReq = criteria.worst_bundle ?? [];
  if (bundleReq.length > 0 && (!p.worst_bundle_code || !bundleReq.includes(p.worst_bundle_code))) {
    return false;
  }

  if (criteria.open_gaps_min != null && (p.open_gaps ?? 0) < criteria.open_gaps_min) {
    return false;
  }

  if (criteria.chronic_min != null && (p.chronic_count ?? 0) < criteria.chronic_min) {
    return false;
  }

  if (criteria.days_unseen_min != null && (p.days_since_visit ?? 0) < criteria.days_unseen_min) {
    return false;
  }

  if (criteria.age_min != null && (p.age == null || p.age < criteria.age_min)) {
    return false;
  }

  if (criteria.age_max != null && (p.age == null || p.age > criteria.age_max)) {
    return false;
  }

  if (criteria.gender) {
    const g = (p.gender ?? '').trim().toUpperCase();
    if (!g.startsWith(criteria.gender)) return false;
  }

  if (criteria.compliance_max != null) {
    if (p.compliance_pct == null || p.compliance_pct > criteria.compliance_max) return false;
  }

  const tierReq = criteria.risk_tiers ?? [];
  if (tierReq.length > 0 && (!p.risk_tier || !tierReq.includes(p.risk_tier))) {
    return false;
  }

  return true;
}

export type UrgencyTier = 'IMMEDIATE' | 'HIGH' | 'MODERATE' | 'ROUTINE';

export interface UrgencyAssessment {
  urgency_score: number;
  urgency_tier: UrgencyTier;
  urgency_reason: string;
}

/** Deterministic clinical urgency triage score (0-100) for immediate-attention ordering. */
export function computeCohortUrgency(p: {
  flags: string[];
  open_gaps: number;
  compliance_pct: number | null;
  chronic_count: number;
  days_since_visit: number | null;
  risk_tier: string | null;
  abigail_priority_score: number | null;
}): UrgencyAssessment {
  let score = 0;
  const reasons: string[] = [];

  if (p.flags.includes('HYPERKALEMIA')) {
    score += 36;
    reasons.push('Hyperkalemia K ≥5.5');
  }
  if (p.flags.includes('GFR_LOW')) {
    score += 32;
    reasons.push('eGFR <30');
  }
  if (p.flags.includes('NEW_ACEARB_NO_BMP')) {
    score += 20;
    reasons.push('ACE/ARB missing BMP');
  }

  const tier = (p.risk_tier ?? '').toLowerCase();
  if (tier === 'critical') {
    score += 22;
    reasons.push('Critical risk tier');
  } else if (tier === 'high') {
    score += 15;
    reasons.push('High risk tier');
  } else if (tier === 'medium') {
    score += 7;
  }

  if (p.abigail_priority_score != null && p.abigail_priority_score > 0) {
    score += Math.min(18, Math.round(p.abigail_priority_score * 0.22));
  }

  if (p.open_gaps >= 25) {
    score += 22;
    reasons.push(`${p.open_gaps} open gaps`);
  } else if (p.open_gaps >= 12) {
    score += 15;
    reasons.push(`${p.open_gaps} open gaps`);
  } else if (p.open_gaps >= 5) {
    score += 9;
    reasons.push(`${p.open_gaps} open gaps`);
  } else if (p.open_gaps > 0) {
    score += 4;
  }

  if (p.compliance_pct != null && p.compliance_pct < 35) {
    score += 12;
    reasons.push(`${Math.round(p.compliance_pct)}% compliance`);
  } else if (p.compliance_pct != null && p.compliance_pct < 55) {
    score += 6;
  }

  if (p.days_since_visit != null && p.days_since_visit >= 365) {
    score += 12;
    reasons.push(`${p.days_since_visit}d unseen`);
  } else if (p.days_since_visit != null && p.days_since_visit >= 180) {
    score += 6;
    reasons.push(`${p.days_since_visit}d since visit`);
  }

  if (p.chronic_count >= 30) {
    score += 8;
  } else if (p.chronic_count >= 18) {
    score += 4;
  }

  const urgency_score = Math.min(100, Math.max(5, Math.round(score)));
  const urgency_tier: UrgencyTier =
    urgency_score >= 68
      ? 'IMMEDIATE'
      : urgency_score >= 48
        ? 'HIGH'
        : urgency_score >= 30
          ? 'MODERATE'
          : 'ROUTINE';

  const urgency_reason =
    reasons.length > 0
      ? reasons.slice(0, 3).join(' · ')
      : `${p.chronic_count} active Dx · routine surveillance`;

  return { urgency_score, urgency_tier, urgency_reason };
}

// ─── 25 Standard Primary Care / Chronic Disease / Prevention Cohorts ─────────

export interface StandardCohortSpec {
  name: string;
  description: string;
  criteria: CohortCriteria;
}

export const STANDARD_PRIMARY_CARE_COHORTS: StandardCohortSpec[] = [
  // Cardiometabolic & Renal (8)
  {
    name: 'CKD Stage 3-4, GFR-flagged',
    description: 'Patients with Stage 3–4 CKD (N18.3–N18.4) and active eGFR <30 safety flag requiring nephrology / SGLT2i review.',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Verify eGFR trend, hold nephrotoxins, stage KDIGO G/A & initiate SGLT2i',
      conditions: ['N18.3', 'N18.31', 'N18.32', 'N18.4'],
      flags: ['GFR_LOW'],
    },
  },
  {
    name: 'Type 2 Diabetes — Uncontrolled & Open Gaps',
    description: 'Active diabetes population with ≥5 open care gaps (HbA1c, uACR, retinal exam, statin, foot screen).',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Prioritize HbA1c >9%, uACR screening, and GLP-1 RA / SGLT2i cardiorenal protection',
      composite_flag: 'has_diabetes',
      open_gaps_min: 5,
    },
  },
  {
    name: 'Hypertension — Control & Follow-Up Gaps',
    description: 'Essential hypertension patients below 65% care-bundle compliance needing BP titration or home cuff follow-up.',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Confirm home BP log, optimize RAAS/CCB/thiazide regimen, and recheck BMP',
      composite_flag: 'has_hypertension',
      compliance_max: 65,
    },
  },
  {
    name: 'Heart Failure (HFrEF/HFpEF) GDMT Watch',
    description: 'Heart failure registry for 4-pillar GDMT titration, loop diuretic surveillance, and readmission prevention.',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Audit ARNI/BB/MRA/SGLT2i target doses, weight drift, and 30-day decompensation signs',
      composite_flag: 'has_heart_failure',
    },
  },
  {
    name: 'Atrial Fibrillation — Anticoagulation & Stroke Safety',
    description: 'Active AFib patients tracked for CHA2DS2-VASc anticoagulation coverage, renal DOAC dosing, and rate control.',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Verify CHA2DS2-VASc ≥2 anticoagulation and CrCl-adjusted DOAC dosing',
      conditions: ['I48'],
    },
  },
  {
    name: 'Coronary Artery Disease — Secondary Prevention',
    description: 'Established CAD cohort for high-intensity statin, antiplatelet therapy, and BP/LDL secondary prevention.',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Ensure high-intensity statin adherence, LDL <70 mg/dL, and antiplatelet reconciliation',
      composite_flag: 'has_cad',
    },
  },
  {
    name: 'Hyperlipidemia & Statin Optimization',
    description: 'Dyslipidemia patients tracked for lipid panel surveillance, ASCVD risk scoring, and statin intolerance follow-up.',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Review PREVENT/ASCVD 10-year risk and titrate statin or add ezetimibe',
      conditions: ['E78'],
    },
  },
  {
    name: 'High-Risk Obesity & Metabolic Syndrome',
    description: 'Patients whose highest-priority gap bundle is Obesity / Metabolic Syndrome (BMI ≥30, cardiometabolic risk).',
    criteria: {
      category: 'cardiometabolic',
      care_focus: 'Stage BMI & obesity class, screen HbA1c/MASLD, and evaluate lifestyle or incretin therapy',
      worst_bundle: ['OB'],
    },
  },

  // Chronic Specialty & Behavioral (7)
  {
    name: 'COPD — Exacerbation & Spirometry Monitoring',
    description: 'Chronic obstructive pulmonary disease patients for GOLD inhaler step-up, pulmonary rehab, and vaccination.',
    criteria: {
      category: 'chronic',
      care_focus: 'Confirm LAMA/LABA adherence, smoking cessation, and pneumococcal/RSV immunization',
      composite_flag: 'has_copd',
    },
  },
  {
    name: 'Persistent Asthma — Controller Therapy Gaps',
    description: 'Moderate-to-severe persistent asthma cohort monitored for ICS controller adherence and SABA overuse.',
    criteria: {
      category: 'chronic',
      care_focus: 'Verify ICS/ICS-formoterol MART action plan and assess exacerbation triggers',
      conditions: ['J45'],
    },
  },
  {
    name: 'Major Depression — PHQ-9 & Remission Tracking',
    description: 'Major depressive disorder patients requiring serial PHQ-9 follow-up, antidepressant titration, and safety checks.',
    criteria: {
      category: 'chronic',
      care_focus: 'Track 6-month PHQ-9 remission (<5) and behavioral health warm handoff',
      composite_flag: 'has_depression',
    },
  },
  {
    name: 'Generalized Anxiety & Behavioral Health',
    description: 'Patients whose primary open care bundle is GAD / Behavioral Health needing GAD-7 screening and treatment review.',
    criteria: {
      category: 'chronic',
      care_focus: 'Repeat GAD-7 score, review SSRI/SNRI/CBT response, and avoid chronic benzodiazepines',
      worst_bundle: ['GAD'],
    },
  },
  {
    name: 'Osteoporosis & Fragility Fracture Prevention',
    description: 'Osteoporosis patients tracked for DEXA surveillance, bisphosphonate persistence, and fall-risk mitigation.',
    criteria: {
      category: 'chronic',
      care_focus: 'Confirm DEXA T-score, calcium/vitamin D sufficiency, and antiresorptive therapy',
      conditions: ['M81'],
    },
  },
  {
    name: 'Osteoarthritis & Chronic Pain Safety',
    description: 'Symptomatic osteoarthritis cohort requiring NSAID nephrotoxicity surveillance and multimodal non-opioid plans.',
    criteria: {
      category: 'chronic',
      care_focus: 'Audit chronic NSAID vs eGFR/BP risk; favor topical agents and physical therapy',
      conditions: ['M17'],
    },
  },
  {
    name: 'Hypothyroidism — Annual TSH Surveillance',
    description: 'Hypothyroid patients monitored for levothyroxine adherence and annual TSH / free T4 titration.',
    criteria: {
      category: 'chronic',
      care_focus: 'Check annual TSH within age-appropriate target and assess medication interactions',
      conditions: ['E03'],
    },
  },

  // Preventive Screening & Early Detection (5)
  {
    name: 'Colorectal Cancer Screening (Ages 45–75)',
    description: 'USPSTF Grade A screening age cohort (45–75) with ≥4 open preventive/chronic care gaps.',
    criteria: {
      category: 'prevention',
      care_focus: 'Order FIT, mt-sDNA, or colonoscopy; upgrade to diagnostic if anemia/bleeding present',
      age_min: 45,
      age_max: 75,
      open_gaps_min: 4,
    },
  },
  {
    name: 'Breast Cancer Screening (Female 50–74)',
    description: 'Screening-eligible women ages 50–74 with active open care gaps requiring biennial mammography outreach.',
    criteria: {
      category: 'prevention',
      care_focus: 'Verify biennial screening mammogram completion and close outreach loop',
      age_min: 50,
      age_max: 74,
      gender: 'F',
      open_gaps_min: 3,
    },
  },
  {
    name: 'Cervical Cancer Screening (Female 21–64)',
    description: 'Screening-eligible women ages 21–64 with open preventive care gaps for Pap / hrHPV surveillance.',
    criteria: {
      category: 'prevention',
      care_focus: 'Verify cytology (3-yr) or hrHPV co-testing (5-yr) and close abnormal follow-up',
      age_min: 21,
      age_max: 64,
      gender: 'F',
      open_gaps_min: 3,
    },
  },
  {
    name: 'Anemia & Occult GI Blood Loss Workup',
    description: 'Patients flagged with Anemia as primary open bundle requiring ferritin/iron studies and occult GI loss evaluation.',
    criteria: {
      category: 'prevention',
      care_focus: 'Order CBC/ferritin/TSAT; evaluate microcytic anemia for GI colonoscopy workup',
      worst_bundle: ['ANEM'],
    },
  },
  {
    name: 'Older Adult Preventive Care & Immunizations (65+)',
    description: 'Medicare-age adults (65+) with ≥5 open gaps covering Annual Wellness, pneumococcal, zoster, and fall screens.',
    criteria: {
      category: 'prevention',
      care_focus: 'Schedule Annual Wellness Visit, reconcile Beers Criteria meds, and update immunizations',
      age_min: 65,
      open_gaps_min: 5,
    },
  },

  // Complex Care, Safety & Access (5)
  {
    name: 'ACE/ARB Therapy Without BMP (<12 mo)',
    description: 'Active RAAS-inhibitor patients lacking a Basic Metabolic Panel (SCr/K+) within the past 12 months.',
    criteria: {
      category: 'complex',
      care_focus: 'Place standing BMP order immediately to detect silent AKI or hyperkalemia',
      flags: ['NEW_ACEARB_NO_BMP'],
    },
  },
  {
    name: 'Annual Wellness Overdue (>12 Months Unseen)',
    description: 'Attributed patients with ≥365 days since last primary care encounter at risk of silent deterioration and RAF drop-off.',
    criteria: {
      category: 'complex',
      care_focus: 'Trigger care-navigator outreach for AWV, chronic condition recapture, and lab refresh',
      days_unseen_min: 365,
    },
  },
  {
    name: 'Poly-Chronic Multimorbidity (Top 10% Burden)',
    description: 'Highest-complexity multimorbid patients (≥32 active diagnoses) suited for Complex Care Management & PharmD review.',
    criteria: {
      category: 'complex',
      care_focus: 'Enroll in CCM, conduct comprehensive medication reconciliation, and align care goals',
      chronic_min: 32,
    },
  },
  {
    name: 'Rising-Risk Open Care-Gap Burden (≥22 Gaps)',
    description: 'Patients in the top quartile of open quality & preventive care gaps requiring coordinated batch closure.',
    criteria: {
      category: 'complex',
      care_focus: 'Batch overdue labs/screenings into a single consolidated visit order set',
      open_gaps_min: 22,
    },
  },
  {
    name: 'Alcohol Use, Sleep Apnea & Neuro-Cognitive Care',
    description: 'Targeted primary care vulnerability cohort spanning AUD, OSA, and Alzheimer/dementia bundle gaps.',
    criteria: {
      category: 'complex',
      care_focus: 'Screen AUDIT-C / STOP-BANG / Mini-Cog, verify CPAP adherence & caregiver support',
      worst_bundle: ['AUD', 'OSA', 'ALZ'],
    },
  },
];

let ensuredStandardCohorts = false;

/** Idempotently ensures all 25 standard Primary Care / Chronic / Prevention cohorts exist. */
export async function ensureStandardCohorts(): Promise<void> {
  if (ensuredStandardCohorts) return;
  const existing = await sql<{ cohort_id: number; name: string }[]>`
    SELECT cohort_id, name FROM phm_edw.cohort_definition WHERE active_ind = 'Y'
  `;
  const byName = new Map(existing.map((r) => [r.name, r.cohort_id]));

  for (const spec of STANDARD_PRIMARY_CARE_COHORTS) {
    const existingId = byName.get(spec.name);
    if (existingId != null) {
      // Preserve cohort_id while ensuring metadata/category is populated
      await sql`
        UPDATE phm_edw.cohort_definition
        SET description = COALESCE(NULLIF(description, ''), ${spec.description}),
            criteria = criteria || ${sql.json({
              category: spec.criteria.category,
              care_focus: spec.criteria.care_focus,
            })}
        WHERE cohort_id = ${existingId}
          AND (criteria->>'category' IS NULL OR description IS NULL OR description = '')
      `;
    } else {
      await sql`
        INSERT INTO phm_edw.cohort_definition (name, description, criteria, created_by)
        VALUES (${spec.name}, ${spec.description}, ${sql.json(spec.criteria as unknown as Parameters<typeof sql.json>[0])}, 'system-clinical-registry')
      `;
    }
  }
  ensuredStandardCohorts = true;
}

// ─── DB orchestration ────────────────────────────────────────────────────────

export interface CohortFlagResult {
  cohort: number;
  byFlag: Record<string, number>;
}

interface FlagCohortRow {
  patient_id: number;
  latest_k: string | null;
  latest_gfr: string | null;
  on_acearb: boolean;
  has_recent_bmp: boolean;
}

async function setFlag(patientId: number, key: string, on: boolean, valueText: string | null): Promise<void> {
  if (on) {
    await sql`
      INSERT INTO phm_edw.patient_flag (patient_id, flag_key, value_text, computed_date)
      VALUES (${patientId}, ${key}, ${valueText}, NOW())
      ON CONFLICT (patient_id, flag_key) DO UPDATE SET value_text = EXCLUDED.value_text, computed_date = NOW()
    `;
  } else {
    await sql`DELETE FROM phm_edw.patient_flag WHERE patient_id = ${patientId} AND flag_key = ${key}`;
  }
}

export async function runCohortFlags(): Promise<CohortFlagResult> {
  const acearbOidRows = await sql<{ value_text: string }[]>`
    SELECT value_text FROM phm_edw.clinical_rule
    WHERE entity = 'COHORT_FLAGS' AND attribute = 'ACEARB_RXNORM_VALUE_SET_OID'
      AND active_ind = 'Y' AND expiration_date IS NULL LIMIT 1
  `;
  const suppressOidRows = await sql<{ value_text: string }[]>`
    SELECT value_text FROM phm_edw.clinical_rule
    WHERE entity = 'COHORT_FLAGS' AND attribute = 'ACEARB_SUPPRESS_VALUE_SET_OID'
      AND active_ind = 'Y' AND expiration_date IS NULL
  `;
  const acearbOid = acearbOidRows[0]?.value_text;
  if (!acearbOid) {
    throw new Error('COHORT_FLAGS/ACEARB_RXNORM_VALUE_SET_OID missing — run migration 053');
  }
  const suppressOids = suppressOidRows.map((r) => r.value_text);

  const cohort = await sql<FlagCohortRow[]>`
    WITH c AS (
      SELECT DISTINCT pl.patient_id, dp.patient_key
      FROM phm_edw.problem_list pl
      JOIN phm_star.dim_patient dp ON dp.patient_id = pl.patient_id
      WHERE pl.active_ind = 'Y' AND pl.problem_status = 'Active'
    )
    SELECT c.patient_id,
      (SELECT fo.value_numeric FROM phm_star.fact_observation fo
       WHERE fo.patient_key = c.patient_key AND fo.observation_code = '6298-4' AND fo.value_numeric IS NOT NULL
       ORDER BY fo.date_key_obs DESC LIMIT 1) AS latest_k,
      (SELECT fo.value_numeric FROM phm_star.fact_observation fo
       WHERE fo.patient_key = c.patient_key AND fo.observation_code = '33914-3' AND fo.value_numeric IS NOT NULL
       ORDER BY fo.date_key_obs DESC LIMIT 1) AS latest_gfr,
      EXISTS (
        SELECT 1 FROM phm_edw.medication_order mo
        JOIN phm_edw.medication m ON m.medication_id = mo.medication_id
        JOIN phm_edw.vsac_value_set_code vc
          ON vc.code = m.medication_code AND vc.code_system = 'RXNORM'
         AND vc.value_set_oid = ${acearbOid}
        WHERE mo.patient_id = c.patient_id AND mo.active_ind = 'Y'
        ${suppressOids.length > 0 ? sql`AND NOT EXISTS (
          SELECT 1 FROM phm_edw.condition_diagnosis cd
          JOIN phm_edw.condition con ON con.condition_id = cd.condition_id
          JOIN phm_edw.vsac_value_set_code svc
            ON svc.code = con.condition_code AND svc.code_system = 'SNOMEDCT'
           AND svc.value_set_oid = ANY(${suppressOids})
          WHERE cd.patient_id = c.patient_id AND cd.active_ind = 'Y'
        )` : sql``}
      ) AS on_acearb,
      EXISTS (SELECT 1 FROM phm_edw.clinical_order co
              WHERE co.patient_id = c.patient_id AND co.loinc_code = '51990-0'
                AND co.order_datetime > NOW() - INTERVAL '12 months') AS has_recent_bmp
    FROM c
  `;

  const byFlag: Record<string, number> = { HYPERKALEMIA: 0, GFR_LOW: 0, NEW_ACEARB_NO_BMP: 0 };

  for (const r of cohort) {
    const k = r.latest_k != null ? Number(r.latest_k) : null;
    const gfr = r.latest_gfr != null ? Number(r.latest_gfr) : null;

    const hyperK = flagHyperkalemia(k);
    const gfrLow = flagGfrLow(gfr);
    const aceNoBmp = flagNewAceArbNoBmp({ onAceArb: r.on_acearb, hasRecentBmp: r.has_recent_bmp });

    await setFlag(r.patient_id, 'HYPERKALEMIA', hyperK, k != null ? `K ${k}` : null);
    await setFlag(r.patient_id, 'GFR_LOW', gfrLow, gfr != null ? `GFR ${gfr}` : null);
    await setFlag(r.patient_id, 'NEW_ACEARB_NO_BMP', aceNoBmp, aceNoBmp ? 'ACE/ARB, no BMP <12mo' : null);

    if (hyperK) byFlag.HYPERKALEMIA! += 1;
    if (gfrLow) byFlag.GFR_LOW! += 1;
    if (aceNoBmp) byFlag.NEW_ACEARB_NO_BMP! += 1;
  }

  return { cohort: cohort.length, byFlag };
}

export interface CohortMember {
  patient_id: number;
  patient_name: string;
  mrn: string | null;
  age: number | null;
  gender: string | null;
  conditions: string[];
  flags: string[];
  open_gaps: number;
  compliance_pct: number | null;
  chronic_count: number;
  days_since_visit: number | null;
  worst_bundle_code: string | null;
  risk_tier: string | null;
  urgency_score: number;
  urgency_tier: UrgencyTier;
  urgency_reason: string;
}

interface UniverseRow {
  patient_id: number;
  patient_name: string;
  mrn: string | null;
  age: number | null;
  gender: string | null;
  conditions: string[];
  flags: string[];
  open_gaps: number;
  compliance_pct: string | null;
  chronic_count: number;
  days_since_visit: number | null;
  worst_bundle_code: string | null;
  risk_tier: string | null;
  abigail_priority_score: string | null;
  has_diabetes: boolean;
  has_hypertension: boolean;
  has_cad: boolean;
  has_heart_failure: boolean;
  has_copd: boolean;
  has_ckd: boolean;
  has_depression: boolean;
}

/** Single indexed snapshot across ~1.3K active panel patients (<20ms). */
export async function loadCohortUniverse(): Promise<UniverseRow[]> {
  return sql<UniverseRow[]>`
    WITH pl_agg AS (
      SELECT patient_id,
             COALESCE(array_agg(DISTINCT icd10_code) FILTER (WHERE icd10_code IS NOT NULL), '{}') AS conditions
      FROM phm_edw.problem_list
      WHERE active_ind = 'Y' AND problem_status = 'Active'
      GROUP BY patient_id
    ),
    pf_agg AS (
      SELECT patient_id,
             COALESCE(array_agg(DISTINCT flag_key), '{}') AS flags
      FROM phm_edw.patient_flag
      GROUP BY patient_id
    )
    SELECT
      p.patient_id,
      p.first_name || ' ' || p.last_name AS patient_name,
      p.mrn,
      fpc.age,
      COALESCE(fpc.gender, p.gender) AS gender,
      COALESCE(pl.conditions, '{}') AS conditions,
      COALESCE(pf.flags, '{}') AS flags,
      COALESCE(fpc.total_measures_open, 0)::int AS open_gaps,
      fpc.overall_compliance_pct::text AS compliance_pct,
      COALESCE(fpc.chronic_condition_count, 0)::int AS chronic_count,
      fpc.days_since_last_visit::int AS days_since_visit,
      fpc.worst_bundle_code,
      fpc.risk_tier,
      fpc.abigail_priority_score::text AS abigail_priority_score,
      COALESCE(fpc.has_diabetes, FALSE) AS has_diabetes,
      COALESCE(fpc.has_hypertension, FALSE) AS has_hypertension,
      COALESCE(fpc.has_cad, FALSE) AS has_cad,
      COALESCE(fpc.has_heart_failure, FALSE) AS has_heart_failure,
      COALESCE(fpc.has_copd, FALSE) AS has_copd,
      COALESCE(fpc.has_ckd, FALSE) AS has_ckd,
      COALESCE(fpc.has_depression, FALSE) AS has_depression
    FROM phm_star.fact_patient_composite fpc
    JOIN phm_star.dim_patient dp ON dp.patient_key = fpc.patient_key
    JOIN phm_edw.patient p ON p.patient_id = dp.patient_id AND p.active_ind = 'Y'
    LEFT JOIN pl_agg pl ON pl.patient_id = p.patient_id
    LEFT JOIN pf_agg pf ON pf.patient_id = p.patient_id
  `;
}

function rowToCandidate(r: UniverseRow): CohortCandidate {
  return {
    conditions: r.conditions ?? [],
    flags: r.flags ?? [],
    age: r.age,
    gender: r.gender,
    open_gaps: r.open_gaps,
    chronic_count: r.chronic_count,
    compliance_pct: r.compliance_pct != null ? Number(r.compliance_pct) : null,
    days_since_visit: r.days_since_visit,
    worst_bundle_code: r.worst_bundle_code,
    risk_tier: r.risk_tier,
    has_diabetes: r.has_diabetes,
    has_hypertension: r.has_hypertension,
    has_cad: r.has_cad,
    has_heart_failure: r.has_heart_failure,
    has_copd: r.has_copd,
    has_ckd: r.has_ckd,
    has_depression: r.has_depression,
  };
}

/** Preview a cohort's members sorted strictly by most immediate attention needed first. */
export async function previewCohort(criteria: CohortCriteria): Promise<CohortMember[]> {
  const universe = await loadCohortUniverse();
  const matched: CohortMember[] = [];

  for (const r of universe) {
    const cand = rowToCandidate(r);
    if (!matchesCohort(cand, criteria)) continue;

    const compliancePct = r.compliance_pct != null ? Math.round(Number(r.compliance_pct)) : null;
    const abigailScore = r.abigail_priority_score != null ? Number(r.abigail_priority_score) : null;
    const urgency = computeCohortUrgency({
      flags: r.flags ?? [],
      open_gaps: r.open_gaps,
      compliance_pct: compliancePct,
      chronic_count: r.chronic_count,
      days_since_visit: r.days_since_visit,
      risk_tier: r.risk_tier,
      abigail_priority_score: abigailScore,
    });

    matched.push({
      patient_id: r.patient_id,
      patient_name: r.patient_name,
      mrn: r.mrn,
      age: r.age,
      gender: r.gender,
      conditions: r.conditions ?? [],
      flags: r.flags ?? [],
      open_gaps: r.open_gaps,
      compliance_pct: compliancePct,
      chronic_count: r.chronic_count,
      days_since_visit: r.days_since_visit,
      worst_bundle_code: r.worst_bundle_code,
      risk_tier: r.risk_tier,
      ...urgency,
    });
  }

  matched.sort(
    (a, b) =>
      b.urgency_score - a.urgency_score ||
      b.open_gaps - a.open_gaps ||
      b.chronic_count - a.chronic_count ||
      a.patient_id - b.patient_id,
  );

  return matched.slice(0, 200);
}

/** Count members and immediate-attention count across all cohorts in a single universe scan. */
export async function summarizeCohortCounts(
  definitions: Array<{ cohort_id: number; criteria: CohortCriteria }>,
): Promise<Map<number, { member_count: number; immediate_count: number; high_count: number }>> {
  const universe = await loadCohortUniverse();
  const prepared = universe.map((r) => {
    const compliancePct = r.compliance_pct != null ? Math.round(Number(r.compliance_pct)) : null;
    const abigailScore = r.abigail_priority_score != null ? Number(r.abigail_priority_score) : null;
    const urgency = computeCohortUrgency({
      flags: r.flags ?? [],
      open_gaps: r.open_gaps,
      compliance_pct: compliancePct,
      chronic_count: r.chronic_count,
      days_since_visit: r.days_since_visit,
      risk_tier: r.risk_tier,
      abigail_priority_score: abigailScore,
    });
    return { cand: rowToCandidate(r), tier: urgency.urgency_tier };
  });

  const out = new Map<number, { member_count: number; immediate_count: number; high_count: number }>();
  for (const def of definitions) {
    let member_count = 0;
    let immediate_count = 0;
    let high_count = 0;
    for (const item of prepared) {
      if (matchesCohort(item.cand, def.criteria ?? {})) {
        member_count += 1;
        if (item.tier === 'IMMEDIATE') immediate_count += 1;
        else if (item.tier === 'HIGH') high_count += 1;
      }
    }
    out.set(def.cohort_id, { member_count, immediate_count, high_count });
  }
  return out;
}
