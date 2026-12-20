/**
 * AETHERIS // Clinical Decision De-Obfuscation Surface
 * Synthetic Patient Clinical Record & Evidence Knowledge Base
 * Patient: Marcus Vance, 62M (All equations CKD-EPI 2021, Friedewald, FIB-4 verified)
 */

export const TIMEPOINTS = ['Jun 24', 'Dec 24', 'Jun 25', 'Dec 25', 'Jun 26', 'Dec 26'];
export const TIMEPOINTS_FULL = ['Jun 2024', 'Dec 2024', 'Jun 2025', 'Dec 2025', 'Jun 2026', 'Dec 2026'];
export const TIMEPOINT_YEARS = [-2.5, -2.0, -1.5, -1.0, -0.5, 0.0];

export const PATIENT = {
  id: 'SYN-62M-88412',
  name: 'Marcus Vance',
  sex: 'M',
  age: 62,
  dob: '1964-08-14',
  mrn: 'SYN-62M-88412',
  encounter: 'Primary Care Chronic & Preventive Review',
  careTeam: 'PCP + Auto-Trigger: Nephrology / Hepatology / GI',
  allergies: ['Lisinopril (chronic dry cough — ACEi intolerant)'],
  social: {
    smokingStatus: 'Former smoker · 22 pack-years · Quit 11 yrs ago (Age 51)',
    packYears: 22,
    yearsSinceQuit: 11,
    alcohol: '4–6 std drinks/wk (low risk)',
    familyHx: 'Father MI at age 53 (premature CAD); Mother T2DM age 64'
  },
  vitals: {
    sbp:    { current: 146, history: [132, 136, 138, 142, 144, 146], homeAvg: 141, target: '<130', unit: 'mmHg' },
    dbp:    { current: 88,  history: [82, 84, 84, 86, 88, 88],       homeAvg: 85,  target: '<80',  unit: 'mmHg' },
    hr:     { current: 74,  unit: 'bpm' },
    spo2:   { current: 98,  unit: '%' },
    weight: { current: 92.8, history: [88.2, 89.5, 90.4, 91.6, 92.1, 92.8], unit: 'kg' },
    heightCm: 178,
    bmi:    { current: 29.3, history: [27.8, 28.2, 28.5, 28.9, 29.1, 29.3], unit: 'kg/m²' },
    waistCm: 104
  }
};

export const MEDICATIONS = [
  {
    id: 'med-losartan',
    name: 'Losartan',
    dose: '50 mg PO daily',
    class: 'ARB',
    status: 'suboptimal',
    note: 'Submaximal dose for HTN + albuminuric CKD (max 100 mg).',
    linkedAnalytes: ['egfr', 'scr', 'uacr', 'k'],
    linkedConditions: ['cond-htn', 'cond-ckd'],
    tripleWhammyMember: true
  },
  {
    id: 'med-atorvastatin',
    name: 'Atorvastatin',
    dose: '20 mg PO daily',
    class: 'Moderate-Intensity Statin',
    status: 'suboptimal',
    note: 'Moderate intensity — LDL 116 & Non-HDL 164 remain above high-risk T2DM/CKD target (<70 / <100).',
    linkedAnalytes: ['ldl', 'nonhdl', 'alt', 'ast'],
    linkedConditions: ['cond-hld', 'cond-t2dm']
  },
  {
    id: 'med-hctz',
    name: 'HCTZ',
    dose: '12.5 mg PO daily',
    class: 'Thiazide Diuretic',
    status: 'suboptimal',
    note: 'Triple Whammy co-factor with Losartan + OTC Ibuprofen; mild uric acid & glycemic drag.',
    linkedAnalytes: ['egfr', 'bun', 'uric', 'hba1c'],
    linkedConditions: ['cond-htn', 'cond-ckd'],
    tripleWhammyMember: true
  },
  {
    id: 'med-ibuprofen',
    name: 'Ibuprofen 400 mg OTC',
    dose: 'PRN 3–4×/wk (Intake Note)',
    class: 'NSAID · UNFLAGGED HAZARD',
    status: 'hazard',
    note: 'Dual-organ iatrogenic driver: completes nephrotoxic "Triple Whammy" (ARB+Diuretic+NSAID) AND drives occult GI blood loss (Hgb/MCV drop).',
    linkedAnalytes: ['egfr', 'scr', 'bun', 'k', 'hgb', 'mcv', 'rdw'],
    linkedConditions: ['cond-ckd', 'cond-anemia', 'cond-oa'],
    linkedPrevention: ['prev-colonoscopy'],
    tripleWhammyMember: true
  }
];

/**
 * 4 CORE ORGAN-SYSTEM LAB CLUSTERS
 * Each analyte carries:
 *  - values: 6 longitudinal points matching TIMEPOINTS
 *  - low / high: normal clinical reference corridor
 *  - polarity: 'high-bad' | 'low-bad' | 'both-bad'
 *  - crossPanel: optional tag when used in another organ's derived index (e.g. Platelets -> FIB-4)
 */
export const ORGAN_PANELS = [
  {
    id: 'renal',
    shortCode: 'CHEM-7 // RFT',
    title: 'Renal, Electrolytes & Albuminuria',
    subtitle: 'CKD-EPI 2021 · KDIGO G/A Staging · Hemodynamic Safety',
    accentKey: 'critical',
    analytes: [
      {
        id: 'egfr', name: 'eGFR (CKD-EPI)', short: 'eGFR', unit: 'mL/min',
        refLabel: '≥60', low: 60, high: 120, polarity: 'low-bad',
        values: [78, 72, 65, 58, 56, 54],
        color: '#ff5a72', linkedConditions: ['cond-ckd'],
        clinicalNote: '3 consecutive draws <60 over 12 mo; rapid slope accelerated by Triple Whammy.'
      },
      {
        id: 'scr', name: 'Creatinine', short: 'SCr', unit: 'mg/dL',
        refLabel: '0.70–1.25', low: 0.70, high: 1.25, polarity: 'high-bad',
        values: [1.08, 1.16, 1.26, 1.38, 1.43, 1.47],
        color: '#ff7b89', linkedConditions: ['cond-ckd'],
        clinicalNote: 'Steady 36% rise over 30 months.'
      },
      {
        id: 'uacr', name: 'Urine ACR', short: 'uACR', unit: 'mg/g',
        refLabel: '<30', low: 0, high: 30, polarity: 'high-bad',
        values: [14, 19, 28, 39, 52, 64],
        color: '#f5b041', linkedConditions: ['cond-ckd', 'cond-t2dm'],
        clinicalNote: 'Persistent A2 moderate albuminuria (>30 mg/g ×3) — Class 1A SGLT2i + max ARB trigger.'
      },
      {
        id: 'bun', name: 'BUN', short: 'BUN', unit: 'mg/dL',
        refLabel: '7–20', low: 7, high: 20, polarity: 'high-bad',
        values: [16, 18, 21, 24, 26, 28],
        color: '#fb923c', linkedConditions: ['cond-ckd'],
        clinicalNote: 'BUN/Cr 19.0 suggests superimposed hemodynamic/NSAID pre-renal drag.'
      },
      {
        id: 'k', name: 'Potassium (K⁺)', short: 'K⁺', unit: 'mEq/L',
        refLabel: '3.5–5.1', low: 3.5, high: 5.1, polarity: 'both-bad',
        values: [4.1, 4.2, 4.3, 4.5, 4.6, 4.8],
        color: '#facc15', driftFlag: 'DRIFT ↑', linkedConditions: ['cond-ckd'],
        clinicalNote: 'Silent upward drift inside normal range (4.1→4.8); NSAID impairs K⁺ excretion — recheck 2wk post-Losartan titration.'
      },
      {
        id: 'co2', name: 'Bicarbonate (CO₂)', short: 'CO₂', unit: 'mEq/L',
        refLabel: '22–29', low: 22, high: 29, polarity: 'low-bad',
        values: [25, 25, 24, 24, 23, 22],
        color: '#38bdf8', driftFlag: 'BORDER ↓', linkedConditions: ['cond-ckd'],
        clinicalNote: 'Lower-border drift; Anion Gap = 13 (normal).'
      },
      {
        id: 'na', name: 'Sodium (Na⁺)', short: 'Na⁺', unit: 'mEq/L',
        refLabel: '136–145', low: 136, high: 145, polarity: 'both-bad',
        values: [140, 139, 140, 139, 138, 139],
        color: '#7dd3fc', linkedConditions: []
      },
      {
        id: 'cl', name: 'Chloride (Cl⁻)', short: 'Cl⁻', unit: 'mEq/L',
        refLabel: '98–107', low: 98, high: 107, polarity: 'both-bad',
        values: [102, 103, 102, 103, 104, 104],
        color: '#94a3b8', linkedConditions: []
      },
      {
        id: 'ca', name: 'Calcium (Ca²⁺)', short: 'Ca²⁺', unit: 'mg/dL',
        refLabel: '8.6–10.2', low: 8.6, high: 10.2, polarity: 'both-bad',
        values: [9.4, 9.3, 9.3, 9.2, 9.2, 9.1],
        color: '#a5b4fc', linkedConditions: ['cond-ckd']
      }
    ],
    differentials: [
      {
        rank: 1,
        name: 'CKD Stage 3a (G3aA2) — Diabetic & Hypertensive Nephropathy',
        probability: 94,
        badge: 'UNLISTED',
        rationale: '3 sequential eGFR <60 over 12 mo + persistent uACR 64 mg/g + suboptimal BP 146/88 + newly crossed T2DM (A1c 6.8%).'
      },
      {
        rank: 2,
        name: '"Triple Whammy" Hemodynamic Nephrotoxicity (OTC Ibuprofen + ARB + HCTZ)',
        probability: 88,
        badge: 'REVERSIBLE',
        rationale: 'Explains rapid eGFR slope (-10.0 mL/min/yr), elevated BUN/Cr (19.0), and upward K⁺ drift (4.1→4.8). Stop NSAID immediately.'
      },
      {
        rank: 3,
        name: 'Atherosclerotic Renal Artery Stenosis',
        probability: 22,
        badge: 'MONITOR',
        rationale: 'Consider Doppler imaging only if SCr jumps >30% on Losartan 100 mg titration after NSAID washout.'
      }
    ]
  },

  {
    id: 'hepatic',
    shortCode: 'LFT // HEPATIC',
    title: 'Hepatic Injury & Cross-Panel Fibrosis',
    subtitle: 'Hepatocellular Pattern · Auto-Fused FIB-4 (w/ CBC Platelets)',
    accentKey: 'caution',
    crossPanelOverlay: {
      panelId: 'hematology',
      analyteId: 'plt',
      label: 'CBC Platelets (FIB-4 input)'
    },
    analytes: [
      {
        id: 'alt', name: 'ALT (SGPT)', short: 'ALT', unit: 'U/L',
        refLabel: '10–40', low: 10, high: 40, polarity: 'high-bad',
        values: [31, 38, 44, 51, 58, 64],
        color: '#f5b041', linkedConditions: ['cond-masld'],
        clinicalNote: 'Progressive mild hepatocellular elevation (>2× healthy male ULN 33).'
      },
      {
        id: 'ast', name: 'AST (SGOT)', short: 'AST', unit: 'U/L',
        refLabel: '10–40', low: 10, high: 40, polarity: 'high-bad',
        values: [24, 28, 33, 38, 42, 47],
        color: '#fb923c', linkedConditions: ['cond-masld'],
        clinicalNote: 'ALT > AST (De Ritis 0.73) strongly favors metabolic steatosis over ALD.'
      },
      {
        id: 'ggt', name: 'GGT', short: 'GGT', unit: 'U/L',
        refLabel: '10–60', low: 10, high: 60, polarity: 'high-bad',
        values: [38, 46, 54, 63, 71, 79],
        color: '#f472b6', linkedConditions: ['cond-masld'],
        clinicalNote: 'Confirms hepatic origin; tracks visceral adiposity & insulin resistance.'
      },
      {
        id: 'alp', name: 'Alk Phos (ALP)', short: 'ALP', unit: 'U/L',
        refLabel: '40–130', low: 40, high: 130, polarity: 'high-bad',
        values: [72, 74, 76, 78, 81, 82],
        color: '#38bdf8', linkedConditions: []
      },
      {
        id: 'tbili', name: 'Total Bilirubin', short: 'T.Bili', unit: 'mg/dL',
        refLabel: '0.2–1.2', low: 0.2, high: 1.2, polarity: 'high-bad',
        values: [0.7, 0.8, 0.8, 0.9, 0.9, 1.0],
        color: '#7dd3fc', linkedConditions: []
      },
      {
        id: 'alb', name: 'Albumin', short: 'Alb', unit: 'g/dL',
        refLabel: '3.5–5.0', low: 3.5, high: 5.0, polarity: 'low-bad',
        values: [4.3, 4.3, 4.2, 4.1, 4.1, 4.0],
        color: '#2ee6a6', linkedConditions: []
      },
      {
        id: 'tprot', name: 'Total Protein', short: 'T.Prot', unit: 'g/dL',
        refLabel: '6.3–8.2', low: 6.3, high: 8.2, polarity: 'both-bad',
        values: [7.1, 7.1, 7.0, 7.0, 6.9, 6.9],
        color: '#94a3b8', linkedConditions: []
      }
    ],
    differentials: [
      {
        rank: 1,
        name: 'MASLD (Steatotic Liver Disease) — Indeterminate Fibrosis (FIB-4 2.12)',
        probability: 91,
        badge: 'UNLISTED',
        rationale: 'ALT>AST (De Ritis 0.73) + GGT 79 + BMI 29.3 + TG 238 + T2DM + low alcohol + silent Plt decline (228→172). AASLD mandates FibroScan.'
      },
      {
        rank: 2,
        name: 'Chronic Hepatitis C Virus (HCV) Infection',
        probability: 21,
        badge: 'RULE OUT',
        rationale: '1-time USPSTF HCV Antibody screen NEVER completed. Must order alongside ferritin/TSAT before finalizing MASLD.'
      },
      {
        rank: 3,
        name: 'Statin-Associated Transaminitis (Atorvastatin 20 mg)',
        probability: 16,
        badge: 'SAFE TO CONT.',
        rationale: 'ALT <3× ULN & rising synchronously with weight/A1c/TG. AASLD confirms statins are SAFE and cardio-protective in MASLD.'
      }
    ]
  },

  {
    id: 'cardiometabolic',
    shortCode: 'METABOLIC // LIPIDS',
    title: 'Glycemic, Atherogenic & CKM Cluster',
    subtitle: 'ADA Diagnostic Thresholds · AHA PREVENT™ · Residual ASCVD Risk',
    accentKey: 'critical',
    analytes: [
      {
        id: 'hba1c', name: 'HbA1c', short: 'A1c', unit: '%',
        refLabel: '<5.7 (DM ≥6.5)', low: 4.5, high: 5.6, polarity: 'high-bad',
        values: [5.7, 5.9, 6.1, 6.3, 6.5, 6.8],
        color: '#ff5a72', linkedConditions: ['cond-t2dm'],
        clinicalNote: '2 sequential draws ≥6.5% (6.5%, 6.8%) — confirmed Type 2 Diabetes.'
      },
      {
        id: 'fpg', name: 'Fasting Glucose', short: 'FPG', unit: 'mg/dL',
        refLabel: '70–99 (DM ≥126)', low: 70, high: 99, polarity: 'high-bad',
        values: [104, 110, 116, 122, 127, 134],
        color: '#fb7185', linkedConditions: ['cond-t2dm'],
        clinicalNote: '2 sequential fasting draws ≥126 mg/dL corroborate A1c diagnosis.'
      },
      {
        id: 'ldl', name: 'LDL-C', short: 'LDL', unit: 'mg/dL',
        refLabel: '<100 (Goal <70)', low: 40, high: 100, polarity: 'high-bad',
        values: [126, 123, 121, 119, 117, 116],
        color: '#f5b041', linkedConditions: ['cond-hld', 'cond-t2dm'],
        clinicalNote: 'On Atorvastatin 20 mg; 46 mg/dL above high-risk T2DM+CKD target (<70).'
      },
      {
        id: 'tg', name: 'Triglycerides', short: 'TG', unit: 'mg/dL',
        refLabel: '<150', low: 40, high: 150, polarity: 'high-bad',
        values: [165, 180, 195, 210, 225, 238],
        color: '#fb923c', linkedConditions: ['cond-hld', 'cond-masld', 'cond-t2dm'],
        clinicalNote: 'TG/HDL ratio = 6.43 — strong hepatic insulin resistance & sdLDL signature.'
      },
      {
        id: 'hdl', name: 'HDL-C', short: 'HDL', unit: 'mg/dL',
        refLabel: '≥40', low: 40, high: 80, polarity: 'low-bad',
        values: [44, 42, 41, 39, 38, 37],
        color: '#c084fc', linkedConditions: ['cond-hld', 'cond-masld'],
        clinicalNote: 'Inverse drop tracks rising triglycerides and waist circumference (104 cm).'
      },
      {
        id: 'nonhdl', name: 'Non-HDL-C (Calc)', short: 'Non-HDL', unit: 'mg/dL',
        refLabel: '<130 (Goal <100)', low: 60, high: 130, polarity: 'high-bad',
        values: [159, 159, 160, 161, 162, 164],
        color: '#facc15', linkedConditions: ['cond-hld'],
        clinicalNote: 'Captures total atherogenic ApoB particle burden; 64 mg/dL above target.'
      },
      {
        id: 'hscrp', name: 'hs-CRP', short: 'hs-CRP', unit: 'mg/L',
        refLabel: '<2.0', low: 0, high: 2.0, polarity: 'high-bad',
        values: [1.8, 2.1, 2.4, 2.9, 3.2, 3.4],
        color: '#f472b6', linkedConditions: ['cond-hld', 'cond-t2dm'],
        clinicalNote: 'AHA/ACC ASCVD Risk-Enhancing Factor (≥2.0 mg/L).'
      },
      {
        id: 'uric', name: 'Uric Acid', short: 'Uric', unit: 'mg/dL',
        refLabel: '3.5–7.2', low: 3.5, high: 7.2, polarity: 'high-bad',
        values: [5.8, 6.1, 6.4, 6.8, 7.1, 7.4],
        color: '#38bdf8', linkedConditions: ['cond-ckd'],
        clinicalNote: 'Elevated by HCTZ + reduced eGFR + insulin resistance (SGLT2i lowers uric acid ~1 mg/dL).'
      }
    ],
    differentials: [
      {
        rank: 1,
        name: 'Newly Crossed Type 2 Diabetes Mellitus (Untreated)',
        probability: 98,
        badge: 'UNLISTED',
        rationale: 'Meets dual ADA confirmation (A1c 6.5% & 6.8%; FPG 127 & 134). Warrants immediate SGLT2i (cardiorenal protection) ± GLP-1 RA.'
      },
      {
        rank: 2,
        name: 'CKM Syndrome Stage 2→3 w/ High Residual ASCVD Risk',
        probability: 95,
        badge: 'HIGH RISK',
        rationale: 'AHA PREVENT 10-yr CVD 18.5% (30-yr 45.9%) amplified by T2DM + CKD G3aA2 + HTN + premature paternal MI (age 53) + hs-CRP 3.4.'
      },
      {
        rank: 3,
        name: 'Atherogenic Insulin-Resistance Dyslipidemia',
        probability: 92,
        badge: 'SUBOPTIMAL RX',
        rationale: 'TG/HDL 6.43 & Non-HDL 164 on Atorvastatin 20 mg; upgrade to Rosuvastatin 20 mg targets LDL <70 mg/dL.'
      }
    ]
  },

  {
    id: 'hematology',
    shortCode: 'CBC // HEME',
    title: 'Hematology & Silent Drift Surveillance',
    subtitle: 'Microcytic Trajectory · Occult GI Loss Flag · Portal Plt Drift',
    accentKey: 'critical',
    analytes: [
      {
        id: 'hgb', name: 'Hemoglobin', short: 'Hgb', unit: 'g/dL',
        refLabel: '13.5–17.5', low: 13.5, high: 17.5, polarity: 'low-bad',
        values: [14.8, 14.6, 14.3, 14.0, 13.7, 13.3],
        color: '#ff5a72', linkedConditions: ['cond-anemia'],
        clinicalNote: 'Dropped -1.5 g/dL over 30 mo; newly crosses below male anemia threshold (<13.5).'
      },
      {
        id: 'hct', name: 'Hematocrit', short: 'Hct', unit: '%',
        refLabel: '41.0–50.0', low: 41.0, high: 50.0, polarity: 'low-bad',
        values: [44.2, 43.6, 42.8, 41.8, 40.9, 39.8],
        color: '#fb7185', linkedConditions: ['cond-anemia']
      },
      {
        id: 'mcv', name: 'MCV', short: 'MCV', unit: 'fL',
        refLabel: '80–100', low: 80, high: 100, polarity: 'low-bad',
        values: [90, 89, 88, 86, 84, 82],
        color: '#f5b041', driftFlag: 'DRIFT ↓ -8', linkedConditions: ['cond-anemia'],
        clinicalNote: 'UNFLAGGED IN EHR ("normal" 82 fL), yet -8 fL drop with rising RDW is textbook evolving iron deficiency!'
      },
      {
        id: 'rdw', name: 'RDW', short: 'RDW', unit: '%',
        refLabel: '11.5–14.5', low: 11.5, high: 14.5, polarity: 'high-bad',
        values: [12.6, 12.8, 13.1, 13.6, 14.2, 14.9],
        color: '#fb923c', linkedConditions: ['cond-anemia'],
        clinicalNote: 'Anisocytosis widening (+2.3%) diverges inversely from falling MCV & Hgb.'
      },
      {
        id: 'plt', name: 'Platelets', short: 'Plt', unit: '×10³/µL',
        refLabel: '150–400', low: 150, high: 400, polarity: 'low-bad',
        values: [228, 216, 205, 194, 182, 172],
        color: '#a78bfa', driftFlag: 'DRIFT ↓ -25%', linkedConditions: ['cond-masld'],
        clinicalNote: 'UNFLAGGED IN EHR ("normal" 172), yet -25% decline pushes cross-panel FIB-4 to 2.12 (FibroScan trigger).'
      },
      {
        id: 'wbc', name: 'WBC', short: 'WBC', unit: '×10³/µL',
        refLabel: '4.5–11.0', low: 4.5, high: 11.0, polarity: 'both-bad',
        values: [6.4, 6.8, 6.5, 6.9, 7.1, 6.7],
        color: '#7dd3fc', linkedConditions: []
      }
    ],
    differentials: [
      {
        rank: 1,
        name: 'Early Iron-Deficiency Anemia — Occult GI Blood Loss Alert',
        probability: 84,
        badge: 'RED FLAG',
        rationale: 'Converging Hgb↓ (14.8→13.3) + MCV↓ (90→82) + RDW↑ (14.9%) + chronic OTC Ibuprofen + 11-yr overdue Colonoscopy. Order Iron/Ferritin + Diagnostic Colonoscopy (NOT FIT).'
      },
      {
        rank: 2,
        name: 'Early Hepatic Fibrosis / Splenic Sequestration Thrombocytopenia Drift',
        probability: 54,
        badge: 'CROSS-PANEL',
        rationale: 'Platelets fell -25% inside "normal" ref range (228→172), directly driving LFT FIB-4 = 2.12.'
      },
      {
        rank: 3,
        name: 'Early Anemia of CKD (Stage G3a)',
        probability: 32,
        badge: 'SECONDARY',
        rationale: 'CKD anemia is typically normocytic/normochromic; evolving microcytosis + elevated RDW demands GI iron-loss exclusion first.'
      }
    ]
  }
];

/**
 * CONDITION DE-OBFUSCATION REGISTRY
 * Explicitly contrasts EHR Documented List vs. Unlisted/Obfuscated Conditions
 */
export const CONDITIONS = [
  // UNLISTED / OBFUSCATED CONDITIONS (57% EHR GAP)
  {
    id: 'cond-ckd',
    name: 'CKD Stage 3a (G3aA2)',
    icd10: 'N18.31',
    snomed: '700378005',
    hcc: 'HCC 329 (V28)',
    ehrStatus: 'unlisted',
    severity: 'critical',
    confidence: 94,
    guideline: 'KDIGO 2024',
    summary: '3× eGFR <60 over 12 mo (slope -10.0/yr) + persistent uACR 64 mg/g; accelerated by OTC Ibuprofen Triple Whammy.',
    evidenceTags: ['eGFR 54', 'uACR 64', 'SCr 1.47', 'Triple Whammy'],
    linkedAnalytes: ['egfr', 'scr', 'uacr', 'bun', 'k', 'co2'],
    linkedPanels: ['renal'],
    linkedMeds: ['med-ibuprofen', 'med-losartan', 'med-hctz'],
    linkedPrevention: ['prev-renal-bmp'],
    recommendedAction: 'Add N18.31 to Problem List · Stop OTC NSAID · Start SGLT2i · Titrate Losartan 100 mg'
  },
  {
    id: 'cond-t2dm',
    name: 'Type 2 Diabetes Mellitus (Newly Crossed)',
    icd10: 'E11.9',
    snomed: '44054006',
    hcc: 'HCC 38 (V28)',
    ehrStatus: 'unlisted',
    severity: 'critical',
    confidence: 98,
    guideline: 'ADA 2025/2026',
    summary: 'Dual confirmation across 2 visits: HbA1c 6.5% → 6.8% and Fasting Glucose 127 → 134 mg/dL. Zero glycemic Rx active.',
    evidenceTags: ['A1c 6.8%', 'FPG 134', 'uACR 64', 'TG/HDL 6.4'],
    linkedAnalytes: ['hba1c', 'fpg', 'tg', 'hdl', 'uacr'],
    linkedPanels: ['cardiometabolic', 'renal'],
    linkedMeds: ['med-atorvastatin', 'med-hctz'],
    linkedPrevention: ['prev-retinal', 'prev-pcv21'],
    recommendedAction: 'Add E11.9 to Problem List · Initiate Empagliflozin 10 mg ± Semaglutide · Order Retinal & Foot Exam'
  },
  {
    id: 'cond-masld',
    name: 'MASLD w/ Indeterminate Fibrosis (FIB-4 2.12)',
    icd10: 'K76.0',
    snomed: '197315008',
    hcc: 'Clinical Risk',
    ehrStatus: 'unlisted',
    severity: 'caution',
    confidence: 91,
    guideline: 'AASLD / AGA',
    summary: 'Chronic ALT 64 / AST 47 (De Ritis 0.73), GGT 79, BMI 29.3, TG 238, fused with CBC Plt 172 → FIB-4 2.12.',
    evidenceTags: ['ALT 64', 'AST 47', 'Plt 172 (-25%)', 'FIB-4 2.12'],
    linkedAnalytes: ['alt', 'ast', 'ggt', 'plt', 'tg', 'hba1c'],
    linkedPanels: ['hepatic', 'hematology', 'cardiometabolic'],
    linkedMeds: ['med-atorvastatin'],
    linkedPrevention: ['prev-fibroscan', 'prev-hcv'],
    recommendedAction: 'Add K76.0 · Order FibroScan (VCTE) + HCV Ab + Iron/Ferritin · Continue/Intensify Statin'
  },
  {
    id: 'cond-anemia',
    name: 'Microcytic Anemia / Occult GI Loss Alert',
    icd10: 'D50.9',
    snomed: '87522002',
    hcc: 'Diagnostic Alert',
    ehrStatus: 'unlisted',
    severity: 'critical',
    confidence: 84,
    guideline: 'AGA / USPSTF',
    summary: 'Hgb fell 14.8→13.3 + MCV fell 90→82 + RDW rose 14.9% + OTC Ibuprofen + 11-yr overdue Colonoscopy.',
    evidenceTags: ['Hgb 13.3↓', 'MCV 82 (-8)', 'RDW 14.9↑', 'CRC 11y Overdue'],
    linkedAnalytes: ['hgb', 'hct', 'mcv', 'rdw'],
    linkedPanels: ['hematology'],
    linkedMeds: ['med-ibuprofen'],
    linkedPrevention: ['prev-colonoscopy', 'prev-iron-panel'],
    recommendedAction: 'Add D50.9 workup · Stop Ibuprofen · Order Ferritin/Iron/TSAT + Diagnostic Colonoscopy'
  },

  // CURRENTLY LISTED IN EHR PROBLEM LIST
  {
    id: 'cond-htn',
    name: 'Essential Hypertension (Suboptimal)',
    icd10: 'I10',
    snomed: '59621000',
    ehrStatus: 'listed',
    severity: 'caution',
    confidence: 100,
    guideline: 'AHA/ACC · KDIGO',
    summary: 'Clinic 146/88 (Home 141/85); +14 mmHg drift over 30 mo despite Losartan 50 + HCTZ 12.5. Goal <130/80.',
    evidenceTags: ['BP 146/88', 'Home 141/85', 'Goal <130/80'],
    linkedAnalytes: ['egfr', 'uacr'],
    linkedPanels: ['renal'],
    linkedMeds: ['med-losartan', 'med-hctz', 'med-ibuprofen'],
    linkedPrevention: []
  },
  {
    id: 'cond-hld',
    name: 'Hyperlipidemia (Above High-Risk Target)',
    icd10: 'E78.5',
    snomed: '55822004',
    ehrStatus: 'listed',
    severity: 'caution',
    confidence: 100,
    guideline: 'AHA/ACC · ADA',
    summary: 'On moderate Atorvastatin 20 mg; LDL 116 & Non-HDL 164 above T2DM+CKD target (<70 / <100). Father MI age 53.',
    evidenceTags: ['LDL 116', 'Non-HDL 164', 'hs-CRP 3.4'],
    linkedAnalytes: ['ldl', 'nonhdl', 'tg', 'hdl', 'hscrp'],
    linkedPanels: ['cardiometabolic'],
    linkedMeds: ['med-atorvastatin'],
    linkedPrevention: []
  },
  {
    id: 'cond-oa',
    name: 'Osteoarthritis, Right Knee',
    icd10: 'M17.11',
    snomed: '239873007',
    ehrStatus: 'listed',
    severity: 'nominal',
    confidence: 100,
    guideline: 'ACR',
    summary: 'Driving unmonitored OTC Ibuprofen 400 mg (3–4×/wk). Transition to Topical Diclofenac 1% gel + PT.',
    evidenceTags: ['OTC NSAID Driver'],
    linkedAnalytes: ['egfr', 'hgb'],
    linkedPanels: ['renal', 'hematology'],
    linkedMeds: ['med-ibuprofen'],
    linkedPrevention: []
  }
];

/**
 * GENERAL (USPSTF / ACIP) + SPECIFIC SECONDARY DISEASE PREVENTION ITEMS
 */
export const PREVENTION_ITEMS = [
  // GENERAL PREVENTION (Outer Ring of Prevention Radar)
  {
    id: 'prev-colonoscopy',
    ring: 'general',
    title: 'Diagnostic Colonoscopy (Upgraded CRC)',
    shortTitle: 'Colonoscopy',
    authority: 'USPSTF Grade A + GI Red Flag',
    status: 'critical',
    dueLabel: '1 yr overdue · UPGRADED',
    detail: 'Last colonoscopy 11 yrs ago (age 51). Upgraded from routine FIT to Diagnostic Colonoscopy due to Hgb↓/MCV↓/RDW↑ + NSAID exposure.',
    orderCode: 'CPT 45378 · GI Referral',
    linkedAnalytes: ['hgb', 'mcv', 'rdw'],
    linkedConditions: ['cond-anemia'],
    linkedMeds: ['med-ibuprofen']
  },
  {
    id: 'prev-ldct',
    ring: 'general',
    title: 'Low-Dose Chest CT (Lung Cancer)',
    shortTitle: 'LDCT Lung',
    authority: 'USPSTF Grade B',
    status: 'critical',
    dueLabel: 'Eligible · Never Ordered',
    detail: 'Age 62 (50–80) + 22 pack-yr smoking history + quit 11 yrs ago (≤15 yr window). Annual LDCT indicated immediately.',
    orderCode: 'CPT 71271 · Annual LDCT',
    linkedAnalytes: [],
    linkedConditions: []
  },
  {
    id: 'prev-hcv',
    ring: 'general',
    title: 'Hepatitis C Ab w/ Reflex RNA',
    shortTitle: 'HCV Screen',
    authority: 'USPSTF Grade B + AASLD',
    status: 'critical',
    dueLabel: 'Never Completed',
    detail: 'Universal 1-time adult screen AND mandatory rule-out in chronic ALT/AST elevation before confirming MASLD.',
    orderCode: 'LOINC 16128-1 · Lab Order',
    linkedAnalytes: ['alt', 'ast', 'ggt'],
    linkedConditions: ['cond-masld']
  },
  {
    id: 'prev-hiv',
    ring: 'general',
    title: 'HIV 1/2 Ag/Ab 4th-Gen Screen',
    shortTitle: 'HIV Screen',
    authority: 'USPSTF Grade A',
    status: 'caution',
    dueLabel: '1-Time Screen Due',
    detail: 'Recommended once for all adults ages 15–65 (not present in historical chart).',
    orderCode: 'LOINC 56888-1 · Lab Order',
    linkedAnalytes: [],
    linkedConditions: []
  },
  {
    id: 'prev-pcv21',
    ring: 'general',
    title: 'Pneumococcal Vaccine (PCV21 / PCV20)',
    shortTitle: 'PCV21 Vax',
    authority: 'ACIP 2024/2025',
    status: 'caution',
    dueLabel: 'Due (Age ≥50 + DM/CKD)',
    detail: 'Single dose PCV21 (or PCV20) indicated for all adults ≥50 and elevated risk with T2DM & CKD Stage 3a.',
    orderCode: 'CVX 327 · Immunization',
    linkedAnalytes: ['egfr', 'hba1c'],
    linkedConditions: ['cond-ckd', 'cond-t2dm']
  },
  {
    id: 'prev-shingrix',
    ring: 'general',
    title: 'Recombinant Zoster (Shingrix 1/2)',
    shortTitle: 'Shingrix',
    authority: 'ACIP Adult',
    status: 'caution',
    dueLabel: '0/2 Doses · Overdue',
    detail: '2-dose series (0 and 2–6 mo) recommended for all immunocompetent adults ≥50 years.',
    orderCode: 'CVX 187 · Immunization',
    linkedAnalytes: [],
    linkedConditions: []
  },
  {
    id: 'prev-tdap',
    ring: 'general',
    title: 'Tdap Booster & Seasonal Flu',
    shortTitle: 'Tdap / Flu',
    authority: 'ACIP Adult',
    status: 'caution',
    dueLabel: 'Last Tdap 12 yrs ago',
    detail: '10-year tetanus/diphtheria/pertussis booster overdue by 2 years; seasonal influenza due for winter.',
    orderCode: 'CVX 115 + Flu · Immunization',
    linkedAnalytes: [],
    linkedConditions: []
  },
  {
    id: 'prev-aaa',
    ring: 'general',
    title: 'AAA One-Time Ultrasound (Horizon)',
    shortTitle: 'AAA (Age 65)',
    authority: 'USPSTF Grade B · Horizon',
    status: 'horizon',
    dueLabel: 'Activates in 3.0 yrs',
    detail: 'Automated future trigger: Male aged 65–75 who has ever smoked qualifies for one-time abdominal aortic ultrasound.',
    orderCode: 'Scheduled Horizon Rule · 2029',
    linkedAnalytes: [],
    linkedConditions: []
  },

  // SPECIFIC SECONDARY PREVENTION (Inner Ring of Prevention Radar)
  {
    id: 'prev-fibroscan',
    ring: 'specific',
    title: 'Liver Elastography (FibroScan / VCTE)',
    shortTitle: 'FibroScan',
    authority: 'AASLD / AGA MASLD',
    status: 'critical',
    dueLabel: 'Triggered: FIB-4 = 2.12',
    detail: 'Secondary fibrosis risk stratification required for indeterminate FIB-4 (1.30–2.67) to exclude F2–F4 advanced fibrosis.',
    orderCode: 'CPT 91200 · Hepatology/US',
    linkedAnalytes: ['alt', 'ast', 'plt'],
    linkedConditions: ['cond-masld']
  },
  {
    id: 'prev-iron-panel',
    ring: 'specific',
    title: 'Iron Studies (Ferritin, Iron, TIBC, TSAT)',
    shortTitle: 'Iron / TSAT',
    authority: 'AGA Anemia + AASLD',
    status: 'critical',
    dueLabel: 'Triggered: Hgb↓ MCV↓',
    detail: 'Dual diagnostic utility: quantifies evolving iron deficiency AND screens for hereditary hemochromatosis (TSAT) in transaminitis.',
    orderCode: 'LOINC 2276-4 + Panel',
    linkedAnalytes: ['hgb', 'mcv', 'rdw', 'alt'],
    linkedConditions: ['cond-anemia', 'cond-masld']
  },
  {
    id: 'prev-retinal',
    ring: 'specific',
    title: 'Dilated Retinal & Foot Neuropathy Exam',
    shortTitle: 'DM Eye/Foot',
    authority: 'ADA Grade A',
    status: 'caution',
    dueLabel: 'Baseline at T2DM Dx',
    detail: 'Newly diagnosed Type 2 Diabetes requires baseline comprehensive dilated eye exam + monofilament/pedal pulse assessment.',
    orderCode: 'Ophthalmology + Podiatry',
    linkedAnalytes: ['hba1c', 'fpg'],
    linkedConditions: ['cond-t2dm']
  },
  {
    id: 'prev-renal-bmp',
    ring: 'specific',
    title: '2–4 Wk Renal Safety BMP + K⁺ + uACR',
    shortTitle: '2wk BMP/K⁺',
    authority: 'KDIGO 2024 Safety',
    status: 'caution',
    dueLabel: 'Post-Rx Safety Lab',
    detail: 'Mandatory 2–4 week SCr/eGFR & Potassium verification after NSAID stop, Losartan titration, and Empagliflozin start (expect ≤30% benign SGLT2i dip).',
    orderCode: 'CPT 80048 · 2–4 Wk Follow-up',
    linkedAnalytes: ['egfr', 'scr', 'k', 'uacr'],
    linkedConditions: ['cond-ckd']
  }
];

/**
 * WHAT-IF EVIDENCE-BASED INTERVENTION SIMULATOR CATALOG
 * Hover = Instant Ghost Projection on Sparklines & PREVENT Gauges (Zero Clicks!)
 * Click = Enable & Auto-Stage into EHR Action Dock
 */
export const INTERVENTIONS = [
  {
    id: 'int-stop-nsaid',
    title: 'Stop OTC Ibuprofen → Topical Diclofenac 1%',
    category: 'Medication Safety',
    guideline: 'KDIGO · ACR · AGA',
    fhirType: 'MedicationRequest (Stop + Alt)',
    summary: 'Breaks nephrotoxic Triple Whammy immediately and removes chronic gastric mucosal erosion risk.',
    tags: [
      { label: 'eGFR +5 mL/min', tone: 'optimal' },
      { label: 'K⁺ -0.3 mEq/L', tone: 'optimal' },
      { label: 'SBP -4 mmHg', tone: 'optimal' },
      { label: 'Hgb +0.6 g/dL', tone: 'optimal' }
    ],
    deltas: {
      egfr: +5.0,
      scr: -0.14,
      bun: -5.0,
      k: -0.3,
      sbp: -4,
      dbp: -2,
      hgb: +0.6,
      hct: +1.8,
      mcv: +3.0,
      rdw: -0.9,
      egfrSlopeBonus: +3.8
    },
    linkedAnalytes: ['egfr', 'scr', 'bun', 'k', 'hgb', 'mcv', 'rdw'],
    resolvesTripleWhammy: true,
    defaultEnabled: false
  },
  {
    id: 'int-sglt2i',
    title: 'Start Empagliflozin 10 mg PO daily (SGLT2i)',
    category: 'Cardiorenal Pillar',
    guideline: 'KDIGO 1A · ADA 1A',
    fhirType: 'MedicationRequest (New)',
    summary: 'First-line disease-modifying pillar for T2DM + CKD G3aA2: slows CKD progression ~40%, cuts HF hospitalization ~30%, reduces albuminuria & uric acid.',
    tags: [
      { label: 'uACR -36%', tone: 'optimal' },
      { label: 'A1c -0.7%', tone: 'optimal' },
      { label: 'SBP -4 mmHg', tone: 'optimal' },
      { label: 'Uric -1.1', tone: 'optimal' },
      { label: 'K⁺ -0.15', tone: 'optimal' }
    ],
    deltas: {
      hba1c: -0.7,
      fpg: -20,
      uacrPct: -0.36,
      sbp: -4,
      dbp: -2,
      weight: -2.6,
      uric: -1.1,
      k: -0.15,
      alt: -8,
      ast: -5,
      egfrSlopeBonus: +3.6,
      hfRiskMultiplier: 0.72
    },
    linkedAnalytes: ['uacr', 'hba1c', 'fpg', 'egfr', 'uric', 'alt'],
    defaultEnabled: false
  },
  {
    id: 'int-losartan-100',
    title: 'Titrate Losartan 50 → 100 mg PO daily',
    category: 'BP & Anti-Proteinuric',
    guideline: 'KDIGO 1B · AHA/ACC',
    fhirType: 'MedicationRequest (Modify)',
    summary: 'Maximizes RAAS blockade for albuminuric CKD & suboptimal HTN (146/88 → goal <130/80). Monitor K⁺ in 2–4 wks.',
    tags: [
      { label: 'SBP -7 mmHg', tone: 'optimal' },
      { label: 'uACR -24%', tone: 'optimal' },
      { label: 'Watch K⁺ +0.2', tone: 'watch' }
    ],
    deltas: {
      sbp: -7,
      dbp: -4,
      uacrPct: -0.24,
      k: +0.20,
      egfrSlopeBonus: +1.1
    },
    linkedAnalytes: ['uacr', 'k', 'egfr'],
    defaultEnabled: false
  },
  {
    id: 'int-rosuvastatin',
    title: 'Upgrade Atorvastatin 20 → Rosuvastatin 20 mg',
    category: 'High-Intensity Lipid',
    guideline: 'AHA/ACC · ADA',
    fhirType: 'MedicationRequest (Switch)',
    summary: 'High-intensity statin for T2DM + CKD + premature paternal MI; brings LDL 116 → ~66 mg/dL (<70 target) & cuts hs-CRP.',
    tags: [
      { label: 'LDL -43% (→66)', tone: 'optimal' },
      { label: 'Non-HDL -35%', tone: 'optimal' },
      { label: 'hs-CRP -32%', tone: 'optimal' }
    ],
    deltas: {
      ldlPct: -0.43,
      tgPct: -0.16,
      hdl: +3,
      hscrpPct: -0.32
    },
    linkedAnalytes: ['ldl', 'nonhdl', 'tg', 'hdl', 'hscrp'],
    defaultEnabled: false
  },
  {
    id: 'int-semaglutide',
    title: 'Add Semaglutide 0.25→1.0 mg SC weekly (GLP-1)',
    category: 'Metabolic & MASLD',
    guideline: 'ADA · AASLD · FLOW',
    fhirType: 'MedicationRequest (New)',
    summary: 'Targets CKM root cause: potent glycemic, weight (-8.2 kg), MASLD transaminitis/fibrosis, and proven kidney/CV event reduction.',
    tags: [
      { label: 'A1c -1.0%', tone: 'optimal' },
      { label: 'ALT -22 U/L', tone: 'optimal' },
      { label: 'Wt -8.2 kg', tone: 'optimal' },
      { label: 'uACR -22%', tone: 'optimal' }
    ],
    deltas: {
      hba1c: -1.0,
      fpg: -26,
      alt: -22,
      ast: -14,
      ggt: -24,
      tgPct: -0.22,
      weight: -8.2,
      sbp: -4,
      uacrPct: -0.22,
      hscrpPct: -0.28,
      egfrSlopeBonus: +1.2
    },
    linkedAnalytes: ['hba1c', 'fpg', 'alt', 'ast', 'ggt', 'tg', 'uacr', 'hscrp'],
    defaultEnabled: false
  },
  {
    id: 'int-amlodipine',
    title: 'Swap HCTZ 12.5 mg → Amlodipine 5 mg daily',
    category: 'BP Optimization',
    guideline: 'AHA/ACC · ACCOMPLISH',
    fhirType: 'MedicationRequest (Switch)',
    summary: 'Replaces thiazide (removes hyperuricemic/dysglycemic drag & Triple Whammy diuretic arm) with superior ARB+CCB synergy.',
    tags: [
      { label: 'SBP -6 mmHg', tone: 'optimal' },
      { label: 'Uric -0.8', tone: 'optimal' },
      { label: 'A1c -0.15%', tone: 'optimal' }
    ],
    deltas: {
      sbp: -6,
      dbp: -4,
      uric: -0.8,
      hba1c: -0.15,
      k: +0.05
    },
    linkedAnalytes: ['uric', 'hba1c', 'egfr'],
    defaultEnabled: false
  }
];
