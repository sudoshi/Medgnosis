/**
 * AETHERIS // Multi-Patient Clinical Archetype Registry
 * Powers seamless 1-click drill-down from Population Command into 4 distinct,
 * clinically authentic synthetic patient cockpits:
 *   1. marcus-vance  (62M) — Multi-organ CKM + Triple Whammy + Occult GI Loss
 *   2. elena-morales (58F) — Async Deteriorator: CKD G3bA3 + Metformin Renal Overdose + K+ 5.4
 *   3. david-okafor  (71M) — Unlisted AFib (NO DOAC!) + Early HFpEF + Overdue AAA
 *   4. priya-nair    (51F) — Overt Hypothyroidism Masquerading as Statin-Refractory HLD
 */

import {
  PATIENT as MARCUS_PATIENT,
  MEDICATIONS as MARCUS_MEDS,
  ORGAN_PANELS as MARCUS_PANELS,
  CONDITIONS as MARCUS_CONDITIONS,
  PREVENTION_ITEMS as MARCUS_PREVENTION,
  INTERVENTIONS as MARCUS_INTERVENTIONS
} from './patient-data.js';

const MARCUS_RECORD = {
  id: 'marcus-vance',
  archetypeLabel: 'CKM Multi-Morbidity · Triple Whammy · GI Red Flag',
  cadence: 'today',
  visitSlot: 'Today · 09:30 AM',
  leverageScore: 96,
  safetyBanner: {
    activeTitle: 'Active "Triple Whammy" + Occult GI Risk',
    activeDetail: 'Intake OTC Ibuprofen + Losartan + HCTZ driving rapid eGFR drop (-10.0/yr), K⁺ drift (4.8), & falling Hgb/MCV.',
    resolvedTitle: 'Triple Whammy Neutralized (Topical Alt Staged)',
    resolvedDetail: 'OTC Ibuprofen discontinued; projected eGFR recovery +5 mL/min, K⁺ -0.3 mEq/L, and gastric bleed risk halted.',
    resolveInterventionId: 'int-stop-nsaid',
    traceLabel: 'Triple Whammy + GI Erosion Nexus: OTC Ibuprofen + Losartan + HCTZ → Renal decline + Microcytic Anemia + Diagnostic Colonoscopy',
    traceAnalytes: ['egfr', 'scr', 'bun', 'k', 'hgb', 'mcv', 'rdw'],
    traceConditions: ['cond-ckd', 'cond-anemia', 'cond-oa'],
    traceMeds: ['med-ibuprofen', 'med-losartan', 'med-hctz'],
    tracePrevention: ['prev-colonoscopy', 'prev-iron-panel', 'prev-renal-bmp']
  },
  patient: {
    ...MARCUS_PATIENT,
    ckmStage: '2→3',
    ckmSub: 'T2DM + CKD + HTN',
    subflags: [
      { tone: 'critical', text: 'Allergy: Lisinopril (Cough)' },
      { tone: 'caution', text: 'Former Smoker · 22 pk-yr (Quit 11y)' },
      { tone: 'info', text: 'FHx: Father MI (Age 53)' }
    ],
    progressNotes: [
      {
        date: 'Dec 20, 2026',
        type: 'Intake RN Note',
        author: 'S. Holloway, RN',
        badge: 'OTC NSAID',
        badgeTone: 'critical',
        summary: 'Patient here for routine BP/lipids check. Reports R knee morning stiffness — takes OTC Ibuprofen 400 mg 3–4×/week for past 9 months. Home BP log averages 141/85. Mild fatigue walking stairs.',
        extractedFact: 'Extracted → OTC Ibuprofen 400 mg 3–4×/wk (Triple Whammy & GI erosion driver)'
      },
      {
        date: 'Jun 14, 2026',
        type: 'PCP Follow-Up',
        author: 'Dr. Elena Rostova, MD',
        badge: 'A1c 6.5%',
        badgeTone: 'caution',
        summary: 'BP 144/88 on Losartan 50 + HCTZ 12.5. Encouraged DASH diet and walking. Noted A1c 6.5% and eGFR 56; planned repeat labs in 6 months before adding glycemic agent. Colonoscopy discussion deferred due to visit time.',
        extractedFact: 'Prior eGFR 56 + A1c 6.5% documented in prose; not yet added to Problem List'
      },
      {
        date: 'Dec 11, 2025',
        type: 'PCP Annual Exam',
        author: 'Dr. Elena Rostova, MD',
        badge: 'Tobacco / CRC',
        badgeTone: 'info',
        summary: 'Social Hx verified: former 1 ppd smoker ages 29–51 (22 pack-years), quit 11 years ago. Drinks 4–6 beers/wk. Last colonoscopy completed at age 51 (2015, normal). Father had MI at age 53.',
        extractedFact: 'Extracted → 22 pk-yr quit 11y (USPSTF LDCT eligible) · Colonoscopy 11y overdue'
      },
      {
        date: 'Jun 08, 2025',
        type: 'Orthopedics Consult',
        author: 'Dr. M. Alvarez, MD',
        badge: 'R Knee OA',
        badgeTone: 'nominal',
        summary: 'Mild medial compartment right knee osteoarthritis on weight-bearing XR. Recommended quad strengthening PT, weight reduction, and PRN anti-inflammatory therapy.',
        extractedFact: 'Origin of chronic OTC NSAID exposure; candidate for topical Diclofenac 1% gel'
      }
    ]
  },
  medications: MARCUS_MEDS,
  organPanels: MARCUS_PANELS,
  conditions: MARCUS_CONDITIONS,
  preventionItems: MARCUS_PREVENTION,
  interventions: MARCUS_INTERVENTIONS,
  optimalBundleIds: ['int-stop-nsaid', 'int-sglt2i', 'int-losartan-100', 'int-rosuvastatin', 'int-semaglutide']
};

/* ===== ARCHETYPE 2: ELENA MORALES, 58F (ASYNC LAB ALERT · LOST 14 MO) ===== */
const ELENA_RECORD = {
  id: 'elena-morales',
  archetypeLabel: 'Async Deteriorator · Renal Overdose (Metformin) · K⁺ 5.4',
  cadence: 'async',
  visitSlot: 'Unscheduled · Lost 14 mo (Lab Alert)',
  leverageScore: 94,
  safetyBanner: {
    activeTitle: 'CRITICAL: Metformin Renal Overdose + K⁺ 5.4 Toxicity',
    activeDetail: 'eGFR plunged to 38 (G3bA3) while still on Metformin 1000 mg BID (max 1000/d when eGFR 30–44!) + Spironolactone + OTC Naproxen.',
    resolvedTitle: 'Renal & Potassium Toxicity Mitigated',
    resolvedDetail: 'Naproxen stopped, Metformin dose-capped to 500 mg BID, Spironolactone held; projected K⁺ drops to 4.6 & eGFR rebounds to 44.',
    resolveInterventionId: 'elena-stop-toxicity',
    traceLabel: 'Renal-Dosing & Hyperkalemia Crisis: eGFR 38 + Metformin 2000 mg + Spironolactone + Naproxen → K⁺ 5.4 & Acidosis drift',
    traceAnalytes: ['egfr', 'scr', 'uacr', 'k', 'co2'],
    traceConditions: ['elena-ckd', 'elena-hyperk'],
    traceMeds: ['elena-metformin', 'elena-spiro', 'elena-naproxen'],
    tracePrevention: ['elena-stat-bmp', 'elena-nephro']
  },
  patient: {
    id: 'SYN-58F-44109',
    name: 'Elena Morales',
    sex: 'F',
    age: 58,
    dob: '1968-03-22',
    mrn: 'SYN-58F-44109',
    encounter: 'Urgent Async Lab Surveillance & Outreach Escalation',
    allergies: ['Sulfa antibiotics (rash)'],
    ckmStage: '3',
    ckmSub: 'CKD G3bA3 + Unctrl DM',
    subflags: [
      { tone: 'critical', text: 'Lost to Follow-Up · 14 mo' },
      { tone: 'critical', text: 'K⁺ 5.4 mEq/L · Urgent Callback' },
      { tone: 'caution', text: 'Mammogram 3.5 yrs Overdue' }
    ],
    progressNotes: [
      {
        date: 'Dec 18, 2026',
        type: 'Lab Outreach / PharmD',
        author: 'K. Patel, PharmD',
        badge: 'K⁺ 5.4 · Cap Breach',
        badgeTone: 'critical',
        summary: 'Standing lab draw returned eGFR 38 (down from 48), uACR 410, K⁺ 5.4, A1c 8.9%. Surescripts fill history shows active Metformin 1000 mg BID, Spironolactone 25, Valsartan 160, plus frequent OTC Naproxen 500 mg fills.',
        extractedFact: 'Urgent safety escalation: hold Naproxen/Spiro, cap Metformin ≤1000 mg/d'
      },
      {
        date: 'Oct 10, 2025',
        type: 'Last PCP Visit (14m ago)',
        author: 'Dr. Elena Rostova, MD',
        badge: 'Missed F/U',
        badgeTone: 'caution',
        summary: 'A1c 7.8%, BP 146/88, eGFR 54. Added Spironolactone 25 mg for resistant BP. Patient missed 3-month and 6-month follow-ups due to caregiver responsibilities; mammogram order expired unfilled.',
        extractedFact: '14-month care gap drove unmonitored DKD progression (G3a → G3bA3)'
      }
    ],
    vitals: {
      sbp: { current: 156, history: [138, 142, 146, 150, 152, 156], homeAvg: 152, target: '<130', unit: 'mmHg' },
      dbp: { current: 92, history: [84, 86, 88, 90, 90, 92], homeAvg: 89, target: '<80', unit: 'mmHg' },
      hr: { current: 82, unit: 'bpm' },
      spo2: { current: 97, unit: '%' },
      weight: { current: 84.5, history: [81.0, 81.8, 82.4, 83.2, 83.9, 84.5], unit: 'kg' },
      heightCm: 162,
      bmi: { current: 32.2, history: [30.9, 31.2, 31.4, 31.7, 32.0, 32.2], unit: 'kg/m²' },
      waistCm: 102
    }
  },
  medications: [
    {
      id: 'elena-metformin', name: 'Metformin', dose: '1000 mg PO BID (2000/d)',
      class: 'Biguanide · RENAL CAP EXCEEDED', status: 'hazard',
      note: 'FDA/KDIGO max dose is 1000 mg/day when eGFR 30–44; lactic acidosis risk elevated at eGFR 38 + CO₂ 19.',
      linkedAnalytes: ['egfr', 'scr', 'co2', 'hba1c'], linkedConditions: ['elena-ckd', 'elena-dm'], tripleWhammyMember: true
    },
    {
      id: 'elena-spiro', name: 'Spironolactone', dose: '25 mg PO daily',
      class: 'MRA · HYPERKALEMIA DRIVER', status: 'hazard',
      note: 'Driving K⁺ to 5.4 mEq/L in setting of eGFR 38 + Valsartan + OTC Naproxen.',
      linkedAnalytes: ['k', 'egfr', 'scr'], linkedConditions: ['elena-hyperk', 'elena-ckd'], tripleWhammyMember: true
    },
    {
      id: 'elena-naproxen', name: 'Naproxen 500 mg OTC', dose: 'BID PRN (Pharmacy Fill)',
      class: 'NSAID · NEPHROTOXIN', status: 'hazard',
      note: 'Precipitating acute-on-chronic CKD plunge (56 → 38) and worsening K⁺ retention.',
      linkedAnalytes: ['egfr', 'scr', 'bun', 'k'], linkedConditions: ['elena-ckd', 'elena-hyperk'], tripleWhammyMember: true
    },
    {
      id: 'elena-valsartan', name: 'Valsartan', dose: '160 mg PO daily',
      class: 'ARB', status: 'suboptimal',
      note: 'Beneficial for A3 albuminuria (410), but hold dose escalation until K⁺ <5.0 & Naproxen cleared.',
      linkedAnalytes: ['uacr', 'k', 'egfr'], linkedConditions: ['elena-ckd']
    }
  ],
  organPanels: [
    {
      id: 'renal', shortCode: 'CHEM-7 // RFT', title: 'Renal Crisis & Hyperkalemia',
      subtitle: 'KDIGO G3bA3 (Very High Risk) · Non-Gap Acidosis · Metformin Cap', accentKey: 'critical',
      analytes: [
        { id: 'egfr', name: 'eGFR (CKD-EPI)', short: 'eGFR', unit: 'mL/min', refLabel: '≥60', low: 60, high: 120, polarity: 'low-bad', values: [64, 59, 54, 48, 43, 38], color: '#ff5a72' },
        { id: 'scr', name: 'Creatinine', short: 'SCr', unit: 'mg/dL', refLabel: '0.60–1.10', low: 0.60, high: 1.10, polarity: 'high-bad', values: [0.98, 1.06, 1.15, 1.28, 1.40, 1.56], color: '#ff7b89' },
        { id: 'uacr', name: 'Urine ACR', short: 'uACR', unit: 'mg/g', refLabel: '<30', low: 0, high: 30, polarity: 'high-bad', values: [88, 134, 196, 265, 340, 410], color: '#f5b041' },
        { id: 'k', name: 'Potassium (K⁺)', short: 'K⁺', unit: 'mEq/L', refLabel: '3.5–5.1', low: 3.5, high: 5.1, polarity: 'both-bad', values: [4.3, 4.5, 4.7, 4.9, 5.1, 5.4], color: '#ff5a72' },
        { id: 'co2', name: 'Bicarbonate (CO₂)', short: 'CO₂', unit: 'mEq/L', refLabel: '22–29', low: 22, high: 29, polarity: 'low-bad', values: [24, 23, 22, 21, 20, 19], color: '#f5b041' },
        { id: 'bun', name: 'BUN', short: 'BUN', unit: 'mg/dL', refLabel: '7–20', low: 7, high: 20, polarity: 'high-bad', values: [18, 21, 24, 28, 32, 36], color: '#fb923c' },
        { id: 'na', name: 'Sodium (Na⁺)', short: 'Na⁺', unit: 'mEq/L', refLabel: '136–145', low: 136, high: 145, polarity: 'both-bad', values: [139, 139, 138, 138, 137, 138], color: '#7dd3fc' },
        { id: 'cl', name: 'Chloride (Cl⁻)', short: 'Cl⁻', unit: 'mEq/L', refLabel: '98–107', low: 98, high: 107, polarity: 'both-bad', values: [103, 104, 104, 105, 106, 107], color: '#94a3b8' },
        { id: 'ca', name: 'Calcium (Ca²⁺)', short: 'Ca²⁺', unit: 'mg/dL', refLabel: '8.6–10.2', low: 8.6, high: 10.2, polarity: 'both-bad', values: [9.2, 9.1, 9.0, 8.9, 8.8, 8.7], color: '#a5b4fc' }
      ],
      differentials: [
        { rank: 1, name: 'Diabetic Kidney Disease Stage G3bA3 (Very High Risk — Unlisted)', probability: 97, badge: 'UNLISTED', rationale: 'eGFR 38 + severe albuminuria (uACR 410 mg/g) + A1c 8.9%. Immediate SGLT2i + Nephrology co-management.' },
        { rank: 2, name: 'Iatrogenic Hyperkalemia (K⁺ 5.4) & Metformin Renal Overdose', probability: 95, badge: 'URGENT SAFETY', rationale: 'Spironolactone + Naproxen + Valsartan drove K⁺ to 5.4; Metformin 2000 mg/d breaches FDA eGFR <45 cap (cut to ≤1000 mg/d).' },
        { rank: 3, name: 'CKD Metabolic Acidosis (CO₂ 19, AG 12)', probability: 82, badge: 'MONITOR', rationale: 'Normal-gap acidosis from reduced renal ammoniagenesis; monitor closely after stopping NSAID.' }
      ]
    },
    {
      id: 'hepatic', shortCode: 'LFT // HEPATIC', title: 'Hepatic & Metabolic Steatosis',
      subtitle: 'Mild Steatotic Pattern · Auto-Fused FIB-4 = 1.24', accentKey: 'caution',
      crossPanelOverlay: { panelId: 'hematology', analyteId: 'plt', label: 'CBC Platelets' },
      analytes: [
        { id: 'alt', name: 'ALT (SGPT)', short: 'ALT', unit: 'U/L', refLabel: '10–35', low: 10, high: 35, polarity: 'high-bad', values: [28, 31, 34, 38, 42, 46], color: '#f5b041' },
        { id: 'ast', name: 'AST (SGOT)', short: 'AST', unit: 'U/L', refLabel: '10–35', low: 10, high: 35, polarity: 'high-bad', values: [22, 24, 26, 29, 32, 34], color: '#fb923c' },
        { id: 'ggt', name: 'GGT', short: 'GGT', unit: 'U/L', refLabel: '8–45', low: 8, high: 45, polarity: 'high-bad', values: [34, 39, 44, 49, 54, 58], color: '#f472b6' },
        { id: 'alp', name: 'Alk Phos (ALP)', short: 'ALP', unit: 'U/L', refLabel: '40–130', low: 40, high: 130, polarity: 'high-bad', values: [78, 80, 82, 84, 86, 88], color: '#38bdf8' },
        { id: 'tbili', name: 'Total Bilirubin', short: 'T.Bili', unit: 'mg/dL', refLabel: '0.2–1.2', low: 0.2, high: 1.2, polarity: 'high-bad', values: [0.6, 0.6, 0.7, 0.7, 0.7, 0.8], color: '#7dd3fc' },
        { id: 'alb', name: 'Albumin', short: 'Alb', unit: 'g/dL', refLabel: '3.5–5.0', low: 3.5, high: 5.0, polarity: 'low-bad', values: [4.1, 4.0, 3.9, 3.8, 3.7, 3.6], color: '#2ee6a6' },
        { id: 'tprot', name: 'Total Protein', short: 'T.Prot', unit: 'g/dL', refLabel: '6.3–8.2', low: 6.3, high: 8.2, polarity: 'both-bad', values: [7.0, 6.9, 6.9, 6.8, 6.7, 6.7], color: '#94a3b8' }
      ],
      differentials: [
        { rank: 1, name: 'Metabolic Steatosis (MASLD) — Low Fibrosis Risk (FIB-4 1.24)', probability: 86, badge: 'METABOLIC', rationale: 'Mild ALT>AST tracking A1c 8.9% and BMI 32.2; GLP-1 RA + SGLT2i improve both steatosis and DKD.' },
        { rank: 2, name: 'Albuminuria-Driven Hypoalbuminemia Drift (4.1→3.6)', probability: 78, badge: 'RENAL LINK', rationale: 'Downward serum albumin tracks surging uACR (410 mg/g).' },
        { rank: 3, name: 'Viral Hepatitis Rule-Out', probability: 14, badge: 'CHECK', rationale: 'Ensure 1-time HCV screen documented.' }
      ]
    },
    {
      id: 'cardiometabolic', shortCode: 'METABOLIC // LIPIDS', title: 'Uncontrolled Glycemia & Lipid Gap',
      subtitle: 'A1c Surge 7.2 → 8.9% · No Statin · Very High CKM Risk', accentKey: 'critical',
      analytes: [
        { id: 'hba1c', name: 'HbA1c', short: 'A1c', unit: '%', refLabel: '<7.0 Goal', low: 4.5, high: 5.6, polarity: 'high-bad', values: [7.2, 7.5, 7.8, 8.1, 8.5, 8.9], color: '#ff5a72' },
        { id: 'fpg', name: 'Fasting Glucose', short: 'FPG', unit: 'mg/dL', refLabel: '70–99', low: 70, high: 99, polarity: 'high-bad', values: [148, 158, 168, 182, 196, 212], color: '#fb7185' },
        { id: 'ldl', name: 'LDL-C', short: 'LDL', unit: 'mg/dL', refLabel: '<70 Goal', low: 40, high: 100, polarity: 'high-bad', values: [132, 134, 138, 141, 144, 148], color: '#f5b041' },
        { id: 'tg', name: 'Triglycerides', short: 'TG', unit: 'mg/dL', refLabel: '<150', low: 40, high: 150, polarity: 'high-bad', values: [210, 224, 240, 258, 276, 294], color: '#fb923c' },
        { id: 'hdl', name: 'HDL-C', short: 'HDL', unit: 'mg/dL', refLabel: '≥50', low: 50, high: 85, polarity: 'low-bad', values: [44, 43, 42, 41, 40, 39], color: '#c084fc' },
        { id: 'nonhdl', name: 'Non-HDL-C (Calc)', short: 'Non-HDL', unit: 'mg/dL', refLabel: '<100 Goal', low: 60, high: 130, polarity: 'high-bad', values: [174, 179, 186, 193, 199, 207], color: '#facc15' },
        { id: 'hscrp', name: 'hs-CRP', short: 'hs-CRP', unit: 'mg/L', refLabel: '<2.0', low: 0, high: 2.0, polarity: 'high-bad', values: [2.6, 2.9, 3.2, 3.6, 4.0, 4.4], color: '#f472b6' },
        { id: 'uric', name: 'Uric Acid', short: 'Uric', unit: 'mg/dL', refLabel: '2.6–6.0', low: 2.6, high: 6.0, polarity: 'high-bad', values: [5.9, 6.2, 6.5, 6.9, 7.3, 7.7], color: '#38bdf8' }
      ],
      differentials: [
        { rank: 1, name: 'Uncontrolled T2DM w/ Microvascular Progression (A1c 8.9%)', probability: 99, badge: 'URGENT RX', rationale: 'Missed follow-up 14 mo; needs GLP-1 RA + SGLT2i while capping Metformin to 1000 mg/d.' },
        { rank: 2, name: 'Untreated High-Risk Dyslipidemia (No Statin Active)', probability: 96, badge: 'STATIN GAP', rationale: 'T2DM + CKD G3bA3 mandates High-Intensity Statin (Atorvastatin 40 mg preferred in CKD — minimal renal clearance).' },
        { rank: 3, name: 'CKM Stage 3 High-Risk Cardiorenal Syndrome', probability: 94, badge: 'HIGH RISK', rationale: 'Combined BP 156/92 + uACR 410 + LDL 148 + A1c 8.9% drives extreme 10-yr CVD & ESKD risk.' }
      ]
    },
    {
      id: 'hematology', shortCode: 'CBC // HEME', title: 'Normocytic CKD Anemia Watch',
      subtitle: 'Early EPO-Deficiency Pattern · Normal MCV & Platelets', accentKey: 'caution',
      analytes: [
        { id: 'hgb', name: 'Hemoglobin', short: 'Hgb', unit: 'g/dL', refLabel: '12.0–15.5', low: 12.0, high: 15.5, polarity: 'low-bad', values: [12.8, 12.5, 12.2, 11.9, 11.5, 11.2], color: '#ff5a72' },
        { id: 'hct', name: 'Hematocrit', short: 'Hct', unit: '%', refLabel: '36.0–46.0', low: 36.0, high: 46.0, polarity: 'low-bad', values: [38.4, 37.6, 36.7, 35.8, 34.6, 33.8], color: '#fb7185' },
        { id: 'mcv', name: 'MCV', short: 'MCV', unit: 'fL', refLabel: '80–100', low: 80, high: 100, polarity: 'both-bad', values: [88, 88, 87, 87, 86, 86], color: '#38bdf8' },
        { id: 'rdw', name: 'RDW', short: 'RDW', unit: '%', refLabel: '11.5–14.5', low: 11.5, high: 14.5, polarity: 'high-bad', values: [13.2, 13.3, 13.4, 13.6, 13.8, 14.0], color: '#f5b041' },
        { id: 'plt', name: 'Platelets', short: 'Plt', unit: '×10³/µL', refLabel: '150–400', low: 150, high: 400, polarity: 'low-bad', values: [248, 244, 242, 239, 236, 234], color: '#a78bfa' },
        { id: 'wbc', name: 'WBC', short: 'WBC', unit: '×10³/µL', refLabel: '4.5–11.0', low: 4.5, high: 11.0, polarity: 'both-bad', values: [7.2, 7.4, 7.1, 7.6, 7.5, 7.3], color: '#7dd3fc' }
      ],
      differentials: [
        { rank: 1, name: 'Anemia of Chronic Kidney Disease (Stage G3b, Normocytic)', probability: 88, badge: 'UNLISTED', rationale: 'Hgb 11.2 with preserved MCV 86 tracks eGFR drop to 38; check Iron/TSAT/Ferritin + B12 (long-term Metformin!).' },
        { rank: 2, name: 'NSAID-Related Occult Iron Loss (Rule Out)', probability: 46, badge: 'CHECK IRON', rationale: 'Chronic Naproxen requires iron studies even with normocytic MCV.' },
        { rank: 3, name: 'Metformin-Associated B12 Deficiency', probability: 28, badge: 'CHECK B12', rationale: 'ADA recommends annual B12 monitoring on chronic high-dose Metformin.' }
      ]
    }
  ],
  conditions: [
    {
      id: 'elena-ckd', name: 'CKD Stage 3b w/ Severe Albuminuria (G3bA3)', icd10: 'N18.32', snomed: '700379002', hcc: 'HCC 329 (V28)',
      ehrStatus: 'unlisted', severity: 'critical', confidence: 97, guideline: 'KDIGO 2024',
      summary: 'eGFR plunged 64 → 38 + uACR 410 mg/g; Metformin 2000 mg/d breaches FDA renal cap. Urgent Nephrology co-manage.',
      evidenceTags: ['eGFR 38', 'uACR 410', 'Metformin Overdose'],
      linkedAnalytes: ['egfr', 'scr', 'uacr', 'co2'], linkedMeds: ['elena-metformin', 'elena-naproxen'], linkedPrevention: ['elena-nephro', 'elena-stat-bmp']
    },
    {
      id: 'elena-hyperk', name: 'Iatrogenic Hyperkalemia (K⁺ 5.4 mEq/L)', icd10: 'E87.5', snomed: '14140009', hcc: 'Urgent Safety',
      ehrStatus: 'unlisted', severity: 'critical', confidence: 96, guideline: 'KDIGO Safety',
      summary: 'Spironolactone + Valsartan + OTC Naproxen pushed K⁺ to 5.4. Immediate callback, ECG check & hold Spironolactone/NSAID.',
      evidenceTags: ['K⁺ 5.4 ↑', 'Spiro + NSAID'],
      linkedAnalytes: ['k', 'egfr', 'scr'], linkedMeds: ['elena-spiro', 'elena-naproxen', 'elena-valsartan'], linkedPrevention: ['elena-stat-bmp']
    },
    {
      id: 'elena-ckd-anemia', name: 'Anemia of Chronic Kidney Disease', icd10: 'D63.1', snomed: '49708008', hcc: 'Clinical Risk',
      ehrStatus: 'unlisted', severity: 'caution', confidence: 88, guideline: 'KDIGO Anemia',
      summary: 'Normocytic Hgb decline (12.8 → 11.2 g/dL) mirroring eGFR 38; check Iron/TSAT/Ferritin + B12.',
      evidenceTags: ['Hgb 11.2↓', 'MCV 86'],
      linkedAnalytes: ['hgb', 'hct'], linkedMeds: ['elena-metformin'], linkedPrevention: ['elena-iron-b12']
    },
    {
      id: 'elena-dm', name: 'Type 2 Diabetes Mellitus (Uncontrolled)', icd10: 'E11.65', snomed: '44054006',
      ehrStatus: 'listed', severity: 'critical', confidence: 100, guideline: 'ADA 2025/2026',
      summary: 'A1c climbed 7.2 → 8.9% during 14-month care gap; no GLP-1 RA or SGLT2i active.',
      evidenceTags: ['A1c 8.9%', 'FPG 212'], linkedAnalytes: ['hba1c', 'fpg'], linkedMeds: ['elena-metformin'], linkedPrevention: []
    },
    {
      id: 'elena-htn', name: 'Essential Hypertension', icd10: 'I10', snomed: '59621000',
      ehrStatus: 'listed', severity: 'caution', confidence: 100, guideline: 'AHA/ACC · KDIGO',
      summary: 'BP 156/92 uncontrolled; NSAID blunting antihypertensive efficacy.',
      evidenceTags: ['BP 156/92'], linkedAnalytes: ['egfr', 'uacr'], linkedMeds: ['elena-valsartan', 'elena-naproxen'], linkedPrevention: []
    }
  ],
  preventionItems: [
    { id: 'elena-stat-bmp', ring: 'specific', title: 'Urgent Repeat BMP + K⁺ & 12-Lead ECG', shortTitle: 'Stat K⁺/ECG', authority: 'KDIGO HyperK Safety', status: 'critical', dueLabel: 'IMMEDIATE (48h)', detail: 'K⁺ 5.4 mEq/L requires urgent nurse callback, ECG check, and 72-hour repeat BMP after holding Spironolactone & Naproxen.', orderCode: 'STAT BMP + ECG', linkedAnalytes: ['k', 'egfr'], linkedConditions: ['elena-hyperk'] },
    { id: 'elena-nephro', ring: 'specific', title: 'Expedited Nephrology Co-Management', shortTitle: 'Nephrology', authority: 'KDIGO G3bA3 Mandate', status: 'critical', dueLabel: 'uACR >300 + G3b', detail: 'KDIGO mandates Nephrology referral when uACR ≥300 mg/g or rapid eGFR loss >5/yr.', orderCode: 'Nephrology eConsult', linkedAnalytes: ['egfr', 'uacr'], linkedConditions: ['elena-ckd'] },
    { id: 'elena-mammogram', ring: 'general', title: 'Bilateral Screening Mammogram', shortTitle: 'Mammogram', authority: 'USPSTF Grade B', status: 'critical', dueLabel: '3.5 yrs Overdue', detail: 'Biennial mammography indicated ages 40–74; last completed 3.5 years ago.', orderCode: 'CPT 77067 · Breast Imaging', linkedAnalytes: [], linkedConditions: [] },
    { id: 'elena-iron-b12', ring: 'specific', title: 'CKD Anemia Panel (Ferritin, TSAT, B12)', shortTitle: 'Iron + B12', authority: 'KDIGO + ADA', status: 'caution', dueLabel: 'Hgb 11.2 + Metformin', detail: 'Evaluates iron stores in CKD G3b and excludes Metformin-induced B12 deficiency.', orderCode: 'LOINC Iron/B12 Panel', linkedAnalytes: ['hgb'], linkedConditions: ['elena-ckd-anemia'] },
    { id: 'elena-crc', ring: 'general', title: 'Colorectal Screening (Annual FIT Kit)', shortTitle: 'FIT Kit', authority: 'USPSTF Grade A', status: 'caution', dueLabel: 'Due (Last 18m ago)', detail: 'Mail home FIT kit via RN standing order during outreach call.', orderCode: 'CPT 82274 · Home FIT', linkedAnalytes: [], linkedConditions: [] },
    { id: 'elena-pcv21', ring: 'general', title: 'PCV21 + Shingrix + Retinal Exam', shortTitle: 'Vax + Eye', authority: 'ACIP + ADA', status: 'caution', dueLabel: 'High-Risk DKD Bundle', detail: 'Bundle adult immunizations with urgent in-person return visit.', orderCode: 'CVX 327 + 187', linkedAnalytes: ['hba1c'], linkedConditions: ['elena-dm'] }
  ],
  interventions: [
    {
      id: 'elena-stop-toxicity', title: 'Stop Naproxen · Hold Spiro · Cap Metformin 500 BID', category: 'Urgent Renal Safety', guideline: 'FDA · KDIGO 1A',
      summary: 'Immediately halts K⁺ 5.4 toxicity, removes lactic acidosis overdose risk, and recovers afferent renal perfusion.',
      tags: [{ label: 'K⁺ 5.4→4.6', tone: 'optimal' }, { label: 'eGFR +6', tone: 'optimal' }, { label: 'SBP -7', tone: 'optimal' }],
      deltas: { k: -0.8, egfr: +6, scr: -0.22, bun: -8, sbp: -7, dbp: -4, egfrSlopeBonus: +4.5 },
      linkedAnalytes: ['k', 'egfr', 'scr', 'bun'], resolvesTripleWhammy: true
    },
    {
      id: 'elena-sglt2i', title: 'Start Empagliflozin 10 mg daily (SGLT2i)', category: 'DKD Pillar (eGFR ≥20)', guideline: 'KDIGO 1A · EMPA-KIDNEY',
      summary: 'Safe and strongly indicated down to eGFR 20; reduces K⁺ risk, slashes uACR ~38%, protects kidney & heart.',
      tags: [{ label: 'uACR -38%', tone: 'optimal' }, { label: 'K⁺ -0.2', tone: 'optimal' }, { label: 'A1c -0.6%', tone: 'optimal' }],
      deltas: { uacrPct: -0.38, k: -0.2, hba1c: -0.6, fpg: -22, sbp: -4, egfrSlopeBonus: +4.2, hfRiskMultiplier: 0.70 },
      linkedAnalytes: ['uacr', 'k', 'hba1c', 'egfr']
    },
    {
      id: 'elena-glp1', title: 'Start Semaglutide 1.0 mg SC weekly (FLOW)', category: 'Glycemic + Kidney', guideline: 'ADA · FLOW Trial',
      summary: 'Dramatically lowers A1c (-1.6%), cuts uACR -28%, reduces MACE & kidney failure events by 24%.',
      tags: [{ label: 'A1c -1.6%', tone: 'optimal' }, { label: 'uACR -28%', tone: 'optimal' }, { label: 'Wt -8 kg', tone: 'optimal' }],
      deltas: { hba1c: -1.6, fpg: -54, uacrPct: -0.28, weight: -8.0, sbp: -5, alt: -12, tgPct: -0.24, egfrSlopeBonus: +1.5 },
      linkedAnalytes: ['hba1c', 'fpg', 'uacr', 'alt', 'tg']
    },
    {
      id: 'elena-statin', title: 'Start Atorvastatin 40 mg daily (Renal-Safe High)', category: 'ASCVD Prevention', guideline: 'KDIGO · AHA/ACC',
      summary: 'High-intensity statin with hepatobiliary elimination (no renal adjustment needed at eGFR 38); cuts LDL 148 → 74.',
      tags: [{ label: 'LDL -50%', tone: 'optimal' }, { label: 'Non-HDL -42%', tone: 'optimal' }],
      deltas: { ldlPct: -0.50, tgPct: -0.15, hscrpPct: -0.35 },
      linkedAnalytes: ['ldl', 'nonhdl', 'hscrp']
    }
  ],
  optimalBundleIds: ['elena-stop-toxicity', 'elena-sglt2i', 'elena-glp1', 'elena-statin']
};

/* ===== ARCHETYPE 3: DAVID OKAFOR, 71M (TODAY 10:15 · UNLISTED AFIB + HFpEF + AAA) ===== */
const DAVID_RECORD = {
  id: 'david-okafor',
  archetypeLabel: 'Unlisted AFib (NO DOAC!) · HFpEF Signal · AAA Overdue',
  cadence: 'today',
  visitSlot: 'Today · 10:15 AM',
  leverageScore: 91,
  safetyBanner: {
    activeTitle: 'STROKE GAP: Paroxysmal AFib on Aspirin Only (CHA₂DS₂-VASc 4)',
    activeDetail: 'Urgent care ECG + Apple Watch alerts showed AFib; EHR still lists Aspirin 81 mg only (NO DOAC!). Annual stroke risk ~4.8%/yr.',
    resolvedTitle: 'Guideline Anticoagulation & HFpEF Pillar Staged',
    resolvedDetail: 'Apixaban 5 mg BID replaces ineffective Aspirin (-68% ischemic stroke risk) + Empagliflozin unloads HFpEF congestion.',
    resolveInterventionId: 'david-apixaban',
    traceLabel: 'Cardio-Embolic & HFpEF Nexus: Unlisted AFib (CHA₂DS₂-VASc 4) + NT-proBNP 740 + eGFR 52 + Overdue AAA Ultrasound',
    traceAnalytes: ['bnp', 'egfr', 'scr', 'uacr', 'ldl'],
    traceConditions: ['david-afib', 'david-hfpef'],
    traceMeds: ['david-asa', 'david-amlodipine'],
    tracePrevention: ['david-aaa', 'david-echo']
  },
  patient: {
    id: 'SYN-71M-31880',
    name: 'David Okafor',
    sex: 'M',
    age: 71,
    dob: '1955-06-09',
    mrn: 'SYN-71M-31880',
    encounter: 'Primary Care Follow-Up (Post-Urgent Care Palpitations)',
    allergies: ['No Known Drug Allergies'],
    ckmStage: '3→4',
    ckmSub: 'AFib + Early HFpEF',
    subflags: [
      { tone: 'critical', text: 'CHA₂DS₂-VASc = 4 · NO DOAC' },
      { tone: 'critical', text: 'Former Smoker 30 pk-yr · AAA Overdue' },
      { tone: 'caution', text: 'Weight +4.8 kg in 6 mo (Edema)' }
    ],
    progressNotes: [
      {
        date: 'Dec 04, 2026',
        type: 'Urgent Care HIE Note',
        author: 'Mercy Urgent Care (TEFCA)',
        badge: 'AFib ECG',
        badgeTone: 'critical',
        summary: 'Presented with intermittent palpitations and mild exertional dyspnea; 12-lead ECG confirmed paroxysmal atrial fibrillation (VR 96 bpm), spontaneously converted. Discharged on existing Aspirin 81 mg with instruction to follow up with PCP.',
        extractedFact: 'External HIE ECG confirmed AFib (CHA₂DS₂-VASc 4) — not yet on Problem List or DOAC'
      },
      {
        date: 'Jun 22, 2026',
        type: 'PCP Follow-Up',
        author: 'Dr. Elena Rostova, MD',
        badge: 'Edema + Wt',
        badgeTone: 'caution',
        summary: 'Trace bilateral pedal edema attributed to Amlodipine 10 mg; weight 93.6 kg (+2 kg). Former 30 pack-year smoker quit 9 years ago. AAA ultrasound and LDCT lung screening never completed.',
        extractedFact: 'Progressive fluid retention (+4.8 kg by Dec 2026) + BNP 740 signals HFpEF'
      }
    ],
    vitals: {
      sbp: { current: 148, history: [136, 138, 140, 142, 145, 148], homeAvg: 144, target: '<130', unit: 'mmHg' },
      dbp: { current: 84, history: [78, 80, 80, 82, 82, 84], homeAvg: 81, target: '<80', unit: 'mmHg' },
      hr: { current: 88, unit: 'bpm (irreg)' },
      spo2: { current: 96, unit: '%' },
      weight: { current: 96.4, history: [90.8, 91.2, 91.6, 91.8, 93.6, 96.4], unit: 'kg' },
      heightCm: 180,
      bmi: { current: 29.8, history: [28.0, 28.1, 28.3, 28.3, 28.9, 29.8], unit: 'kg/m²' },
      waistCm: 106
    }
  },
  medications: [
    {
      id: 'david-asa', name: 'Aspirin 81 mg', dose: 'PO daily',
      class: 'Antiplatelet · INADEQUATE FOR AFIB', status: 'hazard',
      note: 'AHA/ACC Class 3 HARM: Aspirin does not prevent AFib cardioembolic stroke and adds GI bleed risk if combined with DOAC.',
      linkedAnalytes: ['bnp', 'hgb'], linkedConditions: ['david-afib'], tripleWhammyMember: true
    },
    {
      id: 'david-amlodipine', name: 'Amlodipine', dose: '10 mg PO daily',
      class: 'DHP-CCB', status: 'suboptimal',
      note: 'Contributing to ankle edema; consider pairing with ARB/SGLT2i rather than CCB monotherapy.',
      linkedAnalytes: ['bnp', 'egfr'], linkedConditions: ['david-hfpef', 'david-htn']
    },
    {
      id: 'david-metoprolol', name: 'Metoprolol Succinate', dose: '25 mg PO daily',
      class: 'Beta-Blocker', status: 'suboptimal',
      note: 'Subtherapeutic rate control (resting HR 88 irreg); titrate to 50 mg.',
      linkedAnalytes: ['bnp'], linkedConditions: ['david-afib', 'david-hfpef']
    },
    {
      id: 'david-simvastatin', name: 'Simvastatin', dose: '20 mg PO daily',
      class: 'Low/Mod Statin', status: 'suboptimal',
      note: 'Legacy statin; LDL 118 above age-71 high-risk vascular goal (<70).',
      linkedAnalytes: ['ldl', 'nonhdl'], linkedConditions: ['david-hld']
    }
  ],
  organPanels: [
    {
      id: 'renal', shortCode: 'CHEM-7 // RFT', title: 'Cardiorenal Congestion & DOAC Dosing',
      subtitle: 'CrCl 61 mL/min (Full Apixaban Safe) · Congestive eGFR Drift', accentKey: 'caution',
      analytes: [
        { id: 'egfr', name: 'eGFR (CKD-EPI)', short: 'eGFR', unit: 'mL/min', refLabel: '≥60', low: 60, high: 120, polarity: 'low-bad', values: [68, 65, 62, 58, 55, 52], color: '#ff5a72' },
        { id: 'scr', name: 'Creatinine', short: 'SCr', unit: 'mg/dL', refLabel: '0.70–1.25', low: 0.70, high: 1.25, polarity: 'high-bad', values: [1.10, 1.15, 1.20, 1.27, 1.33, 1.38], color: '#ff7b89' },
        { id: 'uacr', name: 'Urine ACR', short: 'uACR', unit: 'mg/g', refLabel: '<30', low: 0, high: 30, polarity: 'high-bad', values: [18, 22, 26, 32, 38, 44], color: '#f5b041' },
        { id: 'bun', name: 'BUN', short: 'BUN', unit: 'mg/dL', refLabel: '7–20', low: 7, high: 20, polarity: 'high-bad', values: [18, 20, 22, 24, 27, 29], color: '#fb923c' },
        { id: 'k', name: 'Potassium (K⁺)', short: 'K⁺', unit: 'mEq/L', refLabel: '3.5–5.1', low: 3.5, high: 5.1, polarity: 'both-bad', values: [4.2, 4.2, 4.3, 4.3, 4.4, 4.4], color: '#7dd3fc' },
        { id: 'co2', name: 'Bicarbonate (CO₂)', short: 'CO₂', unit: 'mEq/L', refLabel: '22–29', low: 22, high: 29, polarity: 'low-bad', values: [25, 25, 24, 24, 24, 23], color: '#38bdf8' },
        { id: 'na', name: 'Sodium (Na⁺)', short: 'Na⁺', unit: 'mEq/L', refLabel: '136–145', low: 136, high: 145, polarity: 'both-bad', values: [140, 139, 139, 138, 137, 136], color: '#f5b041', driftFlag: 'DRIFT ↓' },
        { id: 'cl', name: 'Chloride (Cl⁻)', short: 'Cl⁻', unit: 'mEq/L', refLabel: '98–107', low: 98, high: 107, polarity: 'both-bad', values: [102, 102, 101, 101, 100, 100], color: '#94a3b8' },
        { id: 'ca', name: 'Calcium (Ca²⁺)', short: 'Ca²⁺', unit: 'mg/dL', refLabel: '8.6–10.2', low: 8.6, high: 10.2, polarity: 'both-bad', values: [9.3, 9.3, 9.2, 9.2, 9.2, 9.1], color: '#a5b4fc' }
      ],
      differentials: [
        { rank: 1, name: 'Cardiorenal Syndrome / Venous Congestion (eGFR 52, Na⁺ 136)', probability: 86, badge: 'HFpEF LINK', rationale: 'BUN/Cr 21 + subtle hyponatremia drift (140→136) + weight +4.8 kg point to early HFpEF congestion.' },
        { rank: 2, name: 'Hypertensive Nephrosclerosis (CKD G3aA2)', probability: 78, badge: 'UNLISTED', rationale: 'Meets Apixaban 5 mg BID full-dose criteria (Age <80, Wt >60 kg, SCr <1.5).' },
        { rank: 3, name: 'DOAC Safety Baseline Confirmed', probability: 98, badge: 'SAFE TO START', rationale: 'Zero renal contraindication to Apixaban 5 mg BID.' }
      ]
    },
    {
      id: 'hepatic', shortCode: 'LFT // CARDIAC', title: 'Hepatic Congestion & Cardiac Strain',
      subtitle: 'NT-proBNP Surge (140 → 740) · Mild Congestive GGT/Bili', accentKey: 'critical',
      analytes: [
        { id: 'bnp', name: 'NT-proBNP', short: 'BNP', unit: 'pg/mL', refLabel: '<125', low: 0, high: 125, polarity: 'high-bad', values: [140, 195, 260, 380, 540, 740], color: '#ff5a72' },
        { id: 'alt', name: 'ALT (SGPT)', short: 'ALT', unit: 'U/L', refLabel: '10–40', low: 10, high: 40, polarity: 'high-bad', values: [24, 25, 27, 29, 31, 33], color: '#7dd3fc' },
        { id: 'ast', name: 'AST (SGOT)', short: 'AST', unit: 'U/L', refLabel: '10–40', low: 10, high: 40, polarity: 'high-bad', values: [22, 24, 26, 28, 30, 32], color: '#94a3b8' },
        { id: 'ggt', name: 'GGT', short: 'GGT', unit: 'U/L', refLabel: '10–60', low: 10, high: 60, polarity: 'high-bad', values: [36, 42, 48, 55, 62, 68], color: '#f5b041' },
        { id: 'alp', name: 'Alk Phos (ALP)', short: 'ALP', unit: 'U/L', refLabel: '40–130', low: 40, high: 130, polarity: 'high-bad', values: [74, 78, 84, 92, 98, 106], color: '#38bdf8' },
        { id: 'tbili', name: 'Total Bilirubin', short: 'T.Bili', unit: 'mg/dL', refLabel: '0.2–1.2', low: 0.2, high: 1.2, polarity: 'high-bad', values: [0.7, 0.8, 0.9, 1.0, 1.2, 1.4], color: '#fb923c' },
        { id: 'alb', name: 'Albumin', short: 'Alb', unit: 'g/dL', refLabel: '3.5–5.0', low: 3.5, high: 5.0, polarity: 'low-bad', values: [4.2, 4.1, 4.1, 4.0, 3.9, 3.9], color: '#2ee6a6' }
      ],
      differentials: [
        { rank: 1, name: 'Unlisted Heart Failure w/ Preserved EF (HFpEF) + AFib', probability: 93, badge: 'UNLISTED', rationale: 'NT-proBNP 740 + weight +4.8 kg + mild congestive T.Bili 1.4/GGT 68 + AFib. Order TTE + start Empagliflozin (DELIVER/EMPEROR-Preserved Class 1A).' },
        { rank: 2, name: 'Passive Hepatic Congestion (Right-Sided Pressure)', probability: 74, badge: 'SECONDARY', rationale: 'Mild cholestatic/bili bump with normal transaminases tracks BNP surge.' },
        { rank: 3, name: 'Hyperthyroidism Trigger for AFib (Rule Out)', probability: 25, badge: 'CHECK TSH', rationale: 'Mandatory TSH verification for newly recognized AFib.' }
      ]
    },
    {
      id: 'cardiometabolic', shortCode: 'METABOLIC // LIPIDS', title: 'Vascular Lipids & Prediabetes',
      subtitle: 'Legacy Simvastatin 20 · High Age-71 PREVENT Risk', accentKey: 'caution',
      analytes: [
        { id: 'hba1c', name: 'HbA1c', short: 'A1c', unit: '%', refLabel: '<5.7', low: 4.5, high: 5.6, polarity: 'high-bad', values: [5.6, 5.7, 5.8, 5.9, 6.0, 6.1], color: '#f5b041' },
        { id: 'fpg', name: 'Fasting Glucose', short: 'FPG', unit: 'mg/dL', refLabel: '70–99', low: 70, high: 99, polarity: 'high-bad', values: [98, 102, 106, 109, 112, 115], color: '#fb923c' },
        { id: 'ldl', name: 'LDL-C', short: 'LDL', unit: 'mg/dL', refLabel: '<70 Goal', low: 40, high: 100, polarity: 'high-bad', values: [122, 121, 120, 119, 118, 118], color: '#f5b041' },
        { id: 'tg', name: 'Triglycerides', short: 'TG', unit: 'mg/dL', refLabel: '<150', low: 40, high: 150, polarity: 'high-bad', values: [152, 158, 162, 168, 174, 178], color: '#fb923c' },
        { id: 'hdl', name: 'HDL-C', short: 'HDL', unit: 'mg/dL', refLabel: '≥40', low: 40, high: 80, polarity: 'low-bad', values: [46, 45, 44, 43, 42, 41], color: '#7dd3fc' },
        { id: 'nonhdl', name: 'Non-HDL-C (Calc)', short: 'Non-HDL', unit: 'mg/dL', refLabel: '<100 Goal', low: 60, high: 130, polarity: 'high-bad', values: [152, 153, 152, 153, 153, 154], color: '#facc15' },
        { id: 'hscrp', name: 'hs-CRP', short: 'hs-CRP', unit: 'mg/L', refLabel: '<2.0', low: 0, high: 2.0, polarity: 'high-bad', values: [2.0, 2.2, 2.4, 2.6, 2.8, 3.1], color: '#f472b6' },
        { id: 'uric', name: 'Uric Acid', short: 'Uric', unit: 'mg/dL', refLabel: '3.5–7.2', low: 3.5, high: 7.2, polarity: 'high-bad', values: [6.4, 6.6, 6.8, 7.0, 7.3, 7.6], color: '#38bdf8' }
      ],
      differentials: [
        { rank: 1, name: 'Suboptimal Statin Therapy in High-Risk Vascular Male', probability: 92, badge: 'UPGRADE', rationale: 'Simvastatin 20 mg leaves LDL at 118; upgrade to Rosuvastatin 20 mg lowers LDL <70 without CYP3A4/Amlodipine interaction!' },
        { rank: 2, name: 'Prediabetes / Insulin Resistance (A1c 6.1%)', probability: 88, badge: 'TRACK', rationale: 'Empagliflozin for HFpEF simultaneously protects against T2DM progression.' }
      ]
    },
    {
      id: 'hematology', shortCode: 'CBC // HEME', title: 'DOAC Bleeding Safety Baseline',
      subtitle: 'Normal Hgb 14.1 & Platelets 208 · Low HAS-BLED (2)', accentKey: 'optimal',
      analytes: [
        { id: 'hgb', name: 'Hemoglobin', short: 'Hgb', unit: 'g/dL', refLabel: '13.5–17.5', low: 13.5, high: 17.5, polarity: 'low-bad', values: [14.3, 14.2, 14.2, 14.1, 14.1, 14.1], color: '#2ee6a6' },
        { id: 'hct', name: 'Hematocrit', short: 'Hct', unit: '%', refLabel: '41.0–50.0', low: 41.0, high: 50.0, polarity: 'low-bad', values: [42.8, 42.6, 42.5, 42.4, 42.3, 42.2], color: '#7dd3fc' },
        { id: 'mcv', name: 'MCV', short: 'MCV', unit: 'fL', refLabel: '80–100', low: 80, high: 100, polarity: 'both-bad', values: [91, 91, 90, 90, 90, 90], color: '#94a3b8' },
        { id: 'rdw', name: 'RDW', short: 'RDW', unit: '%', refLabel: '11.5–14.5', low: 11.5, high: 14.5, polarity: 'high-bad', values: [12.9, 13.0, 12.9, 13.1, 13.0, 13.1], color: '#94a3b8' },
        { id: 'plt', name: 'Platelets', short: 'Plt', unit: '×10³/µL', refLabel: '150–400', low: 150, high: 400, polarity: 'low-bad', values: [216, 214, 212, 210, 209, 208], color: '#2ee6a6' },
        { id: 'wbc', name: 'WBC', short: 'WBC', unit: '×10³/µL', refLabel: '4.5–11.0', low: 4.5, high: 11.0, polarity: 'both-bad', values: [6.2, 6.4, 6.1, 6.3, 6.5, 6.3], color: '#7dd3fc' }
      ],
      differentials: [
        { rank: 1, name: 'Favorable Anticoagulation Safety Profile (HAS-BLED = 2)', probability: 96, badge: 'DOAC CLEAR', rationale: 'Stable Hgb 14.1 and Platelets 208 confirm safe initiation of Apixaban 5 mg BID once Aspirin 81 mg is stopped.' }
      ]
    }
  ],
  conditions: [
    { id: 'david-afib', name: 'Paroxysmal Atrial Fibrillation (Unanticoagulated)', icd10: 'I48.0', snomed: '282825002', hcc: 'HCC 238 (V28)', ehrStatus: 'unlisted', severity: 'critical', confidence: 96, guideline: 'ACC/AHA 2023 AFib', summary: 'Urgent care ECG + wearable alerts confirmed AFib; CHA₂DS₂-VASc = 4 yet patient takes Aspirin 81 mg only.', evidenceTags: ['CHA₂DS₂-VASc 4', 'NO DOAC', 'HR 88 Irreg'], linkedAnalytes: ['bnp', 'egfr'], linkedMeds: ['david-asa', 'david-metoprolol'], linkedPrevention: ['david-echo'] },
    { id: 'david-hfpef', name: 'Early Heart Failure (HFpEF Signal)', icd10: 'I50.30', snomed: '418304008', hcc: 'HCC 226 (V28)', ehrStatus: 'unlisted', severity: 'critical', confidence: 93, guideline: 'AHA/ACC/HFSA', summary: 'NT-proBNP surged 140 → 740 + weight +4.8 kg + mild congestive bili/GGT + AFib.', evidenceTags: ['BNP 740↑', 'Wt +4.8kg', 'Na⁺ 136↓'], linkedAnalytes: ['bnp', 'egfr', 'na', 'tbili'], linkedMeds: ['david-amlodipine'], linkedPrevention: ['david-echo'] },
    { id: 'david-htn', name: 'Essential Hypertension', icd10: 'I10', snomed: '59621000', ehrStatus: 'listed', severity: 'caution', confidence: 100, guideline: 'AHA/ACC', summary: 'BP 148/84 above target <130/80.', evidenceTags: ['BP 148/84'], linkedAnalytes: ['egfr'], linkedMeds: ['david-amlodipine'], linkedPrevention: [] },
    { id: 'david-hld', name: 'Hyperlipidemia', icd10: 'E78.5', snomed: '55822004', ehrStatus: 'listed', severity: 'caution', confidence: 100, guideline: 'AHA/ACC', summary: 'Legacy Simvastatin 20 mg; LDL 118 above target <70.', evidenceTags: ['LDL 118'], linkedAnalytes: ['ldl', 'nonhdl'], linkedMeds: ['david-simvastatin'], linkedPrevention: [] }
  ],
  preventionItems: [
    { id: 'david-aaa', ring: 'general', title: 'Abdominal Aortic Aneurysm Ultrasound', shortTitle: 'AAA US', authority: 'USPSTF Grade B', status: 'critical', dueLabel: 'Overdue (Age 71 + Smoker)', detail: 'One-time AAA ultrasound mandated for men aged 65–75 who have ever smoked (30 pack-years). Never completed.', orderCode: 'CPT 76706 · Vascular US', linkedAnalytes: [], linkedConditions: [] },
    { id: 'david-echo', ring: 'specific', title: 'Transthoracic Echocardiogram (TTE) + TSH', shortTitle: 'TTE + TSH', authority: 'ACC/AHA HF & AFib', status: 'critical', dueLabel: 'BNP 740 + New AFib', detail: 'Quantifies LVEF, diastolic filling pressures, LA enlargement, and excludes thyrotoxic AFib.', orderCode: 'CPT 93306 · Echo + TSH', linkedAnalytes: ['bnp'], linkedConditions: ['david-afib', 'david-hfpef'] },
    { id: 'david-ldct', ring: 'general', title: 'Annual Low-Dose Chest CT (Lung)', shortTitle: 'LDCT Lung', authority: 'USPSTF Grade B', status: 'critical', dueLabel: '30 pk-yr · Quit 9y ago', detail: 'Age 71 within 50–80 eligibility window; annual LDCT overdue.', orderCode: 'CPT 71271 · Annual LDCT', linkedAnalytes: [], linkedConditions: [] },
    { id: 'david-rsv', ring: 'general', title: 'RSV Vaccine + PCV21 + High-Dose Flu', shortTitle: 'RSV / PCV21', authority: 'ACIP Age 71 + HF', status: 'caution', dueLabel: 'Due (Heart Failure)', detail: 'Single-dose RSV vaccine & PCV21 strongly protective against HF decompensation.', orderCode: 'CVX 303 + 327', linkedAnalytes: ['bnp'], linkedConditions: ['david-hfpef'] }
  ],
  interventions: [
    { id: 'david-apixaban', title: 'Stop Aspirin 81 → Start Apixaban 5 mg BID (DOAC)', category: 'Stroke Prevention', guideline: 'ACC/AHA Class 1A', summary: 'Cuts annual AFib ischemic stroke risk by ~68% (4.8% → 1.5%/yr) while eliminating redundant Aspirin bleed hazard.', tags: [{ label: 'Stroke -68%', tone: 'optimal' }, { label: 'HAS-BLED Clear', tone: 'optimal' }], deltas: { hfRiskMultiplier: 0.90 }, linkedAnalytes: ['bnp'], resolvesTripleWhammy: true },
    { id: 'david-sglt2i', title: 'Start Empagliflozin 10 mg daily (HFpEF Pillar)', category: 'HFpEF & Cardiorenal', guideline: 'AHA/HFSA Class 1A', summary: 'Unloads congestion, lowers NT-proBNP & weight, reduces HF hospitalization ~28%, slows eGFR decline.', tags: [{ label: 'HF Hosp -28%', tone: 'optimal' }, { label: 'SBP -5', tone: 'optimal' }, { label: 'uACR -34%', tone: 'optimal' }], deltas: { sbp: -5, dbp: -3, weight: -2.8, uacrPct: -0.34, hba1c: -0.4, egfrSlopeBonus: +2.8, hfRiskMultiplier: 0.72 }, linkedAnalytes: ['bnp', 'uacr', 'egfr'] },
    { id: 'david-rosuvastatin', title: 'Switch Simvastatin 20 → Rosuvastatin 20 mg', category: 'High-Intensity Lipid', guideline: 'AHA/ACC', summary: 'Eliminates Amlodipine-Simvastatin CYP3A4 myopathy interaction and drops LDL 118 → 66.', tags: [{ label: 'LDL 118→66', tone: 'optimal' }, { label: 'No CYP3A4', tone: 'optimal' }], deltas: { ldlPct: -0.44, tgPct: -0.15, hscrpPct: -0.30 }, linkedAnalytes: ['ldl', 'nonhdl', 'hscrp'] }
  ],
  optimalBundleIds: ['david-apixaban', 'david-sglt2i', 'david-rosuvastatin']
};

/* ===== ARCHETYPE 4: PRIYA NAIR, 51F (TODAY 11:00 · HYPOTHYROIDISM MASQUERADING AS HLD) ===== */
const PRIYA_RECORD = {
  id: 'priya-nair',
  archetypeLabel: 'Endocrine-Lipid Trap · Overt Hypothyroidism Driving LDL 184',
  cadence: 'today',
  visitSlot: 'Today · 11:00 AM',
  leverageScore: 84,
  safetyBanner: {
    activeTitle: 'CROSS-PANEL TRAP: Overt Hypothyroidism Driving LDL 184!',
    activeDetail: 'TSH surged 3.8 → 11.4 (Free T4 0.72) in Endocrine tab while LDL jumped 128 → 184 in Lipids. DO NOT escalate statin before Levothyroxine!',
    resolvedTitle: 'Root-Cause Thyroid Therapy Staged (Statin Trap Avoided)',
    resolvedDetail: 'Levothyroxine 75 mcg normalizes TSH & restores hepatic LDL-receptor clearance (projected LDL 184 → 122 without statin myopathy risk).',
    resolveInterventionId: 'priya-levo',
    traceLabel: 'Endocrine-Lipid Coupling: Rising TSH 11.4 + Falling Free T4 0.72 → Secondary LDL 184 & TG 275 surge + Fatigue/Weight gain',
    traceAnalytes: ['tsh', 'ft4', 'ldl', 'nonhdl', 'tg'],
    traceConditions: ['priya-hypothyroid', 'priya-hld'],
    traceMeds: ['priya-vitd'],
    tracePrevention: ['priya-tsh-recheck', 'priya-mammo']
  },
  patient: {
    id: 'SYN-51F-77204',
    name: 'Priya Nair',
    sex: 'F',
    age: 51,
    dob: '1975-11-02',
    mrn: 'SYN-51F-77204',
    encounter: 'Annual Wellness & Lipid Follow-Up',
    allergies: ['Penicillin (hives)'],
    ckmStage: '1→2',
    ckmSub: 'Hypothyroid + PreDM',
    subflags: [
      { tone: 'critical', text: 'TSH 11.4 ↑ · Free T4 0.72 ↓ (Unlisted)' },
      { tone: 'caution', text: '1st Screening Mammogram Overdue' },
      { tone: 'info', text: 'Never Smoker · Shingrix Eligible (Age 51)' }
    ],
    progressNotes: [
      {
        date: 'Dec 15, 2026',
        type: 'Pre-Visit Portal Msg',
        author: 'Patient Portal',
        badge: 'Fatigue / Cold',
        badgeTone: 'caution',
        summary: 'Reports 8 months of progressive afternoon fatigue, cold intolerance, dry skin, and 6 kg unintentional weight gain despite regular walking. Concerned about high cholesterol result posted in portal (LDL 184).',
        extractedFact: 'Classic hypothyroid symptom triad aligns with TSH 11.4 & secondary LDL surge'
      },
      {
        date: 'Jun 19, 2026',
        type: 'PCP Wellness Check',
        author: 'Dr. Elena Rostova, MD',
        badge: 'TSH 9.5 Unacted',
        badgeTone: 'critical',
        summary: 'Borderline TSH 9.5 resulted 3 days post-visit; planned repeat with Free T4 at next draw. LDL 172 noted — discussed lifestyle before considering statin. Baseline screening mammogram and cervical co-test remained pending.',
        extractedFact: 'Follow-up TSH now 11.4 + FT4 0.72 confirms overt hypothyroidism; treat before statin'
      }
    ],
    vitals: {
      sbp: { current: 134, history: [122, 124, 126, 129, 132, 134], homeAvg: 130, target: '<130', unit: 'mmHg' },
      dbp: { current: 86, history: [76, 78, 80, 82, 84, 86], homeAvg: 83, target: '<80', unit: 'mmHg' },
      hr: { current: 58, unit: 'bpm (brady)' },
      spo2: { current: 99, unit: '%' },
      weight: { current: 74.2, history: [67.8, 69.0, 70.4, 71.8, 73.1, 74.2], unit: 'kg' },
      heightCm: 164,
      bmi: { current: 27.6, history: [25.2, 25.7, 26.2, 26.7, 27.2, 27.6], unit: 'kg/m²' },
      waistCm: 91
    }
  },
  medications: [
    {
      id: 'priya-vitd', name: 'Vitamin D3 2000 IU', dose: 'PO daily',
      class: 'Supplement', status: 'nominal',
      note: 'No thyroid replacement or lipid therapy initiated yet — avoid reflex statin before correcting TSH 11.4!',
      linkedAnalytes: ['tsh', 'ldl'], linkedConditions: ['priya-hypothyroid']
    }
  ],
  organPanels: [
    {
      id: 'renal', shortCode: 'ENDOCRINE // RFT', title: 'Thyroid Axis & Renal Function',
      subtitle: 'Overt Hypothyroidism (TSH 11.4 / FT4 0.72) · Mild Hypothyroid SCr Drift', accentKey: 'critical',
      analytes: [
        { id: 'tsh', name: 'TSH', short: 'TSH', unit: 'mIU/L', refLabel: '0.4–4.5', low: 0.4, high: 4.5, polarity: 'high-bad', values: [3.8, 4.9, 6.2, 7.8, 9.5, 11.4], color: '#ff5a72' },
        { id: 'ft4', name: 'Free T4', short: 'FT4', unit: 'ng/dL', refLabel: '0.80–1.80', low: 0.80, high: 1.80, polarity: 'low-bad', values: [1.18, 1.08, 0.98, 0.89, 0.81, 0.72], color: '#f5b041' },
        { id: 'egfr', name: 'eGFR (CKD-EPI)', short: 'eGFR', unit: 'mL/min', refLabel: '≥60', low: 60, high: 120, polarity: 'low-bad', values: [92, 89, 86, 82, 78, 74], color: '#38bdf8' },
        { id: 'scr', name: 'Creatinine', short: 'SCr', unit: 'mg/dL', refLabel: '0.60–1.10', low: 0.60, high: 1.10, polarity: 'high-bad', values: [0.76, 0.79, 0.82, 0.86, 0.90, 0.94], color: '#7dd3fc' },
        { id: 'uacr', name: 'Urine ACR', short: 'uACR', unit: 'mg/g', refLabel: '<30', low: 0, high: 30, polarity: 'high-bad', values: [9, 10, 10, 11, 12, 12], color: '#2ee6a6' },
        { id: 'bun', name: 'BUN', short: 'BUN', unit: 'mg/dL', refLabel: '7–20', low: 7, high: 20, polarity: 'high-bad', values: [12, 13, 13, 14, 14, 15], color: '#94a3b8' },
        { id: 'k', name: 'Potassium (K⁺)', short: 'K⁺', unit: 'mEq/L', refLabel: '3.5–5.1', low: 3.5, high: 5.1, polarity: 'both-bad', values: [4.1, 4.1, 4.2, 4.1, 4.2, 4.2], color: '#94a3b8' },
        { id: 'co2', name: 'Bicarbonate (CO₂)', short: 'CO₂', unit: 'mEq/L', refLabel: '22–29', low: 22, high: 29, polarity: 'low-bad', values: [25, 25, 24, 25, 24, 24], color: '#94a3b8' },
        { id: 'na', name: 'Sodium (Na⁺)', short: 'Na⁺', unit: 'mEq/L', refLabel: '136–145', low: 136, high: 145, polarity: 'both-bad', values: [140, 139, 139, 138, 138, 137], color: '#7dd3fc' },
        { id: 'cl', name: 'Chloride (Cl⁻)', short: 'Cl⁻', unit: 'mEq/L', refLabel: '98–107', low: 98, high: 107, polarity: 'both-bad', values: [103, 103, 102, 102, 102, 101], color: '#94a3b8' }
      ],
      differentials: [
        { rank: 1, name: 'Overt Primary Hypothyroidism (Hashimoto Thyroiditis — Unlisted)', probability: 98, badge: 'UNLISTED', rationale: 'Progressive TSH 3.8→11.4 + low Free T4 0.72 + HR 58 + weight +6.4 kg + diastolic HTN 86 + reversible SCr rise.' },
        { rank: 2, name: 'Reversible Hypothyroid Renal Hemodynamic Drift', probability: 76, badge: 'REVERSIBLE', rationale: 'Hypothyroidism lowers renal plasma flow; eGFR typically rebounds +10–15% on Levothyroxine.' }
      ]
    },
    {
      id: 'hepatic', shortCode: 'LFT // HEPATIC', title: 'Hepatic Panel & Statin Safety',
      subtitle: 'Preserved Synthetic Function · Mild Steatosis Signal', accentKey: 'optimal',
      analytes: [
        { id: 'alt', name: 'ALT (SGPT)', short: 'ALT', unit: 'U/L', refLabel: '10–35', low: 10, high: 35, polarity: 'high-bad', values: [22, 24, 26, 29, 32, 36], color: '#f5b041' },
        { id: 'ast', name: 'AST (SGOT)', short: 'AST', unit: 'U/L', refLabel: '10–35', low: 10, high: 35, polarity: 'high-bad', values: [20, 22, 24, 26, 29, 32], color: '#fb923c' },
        { id: 'ggt', name: 'GGT', short: 'GGT', unit: 'U/L', refLabel: '8–45', low: 8, high: 45, polarity: 'high-bad', values: [24, 26, 28, 30, 32, 35], color: '#7dd3fc' },
        { id: 'alp', name: 'Alk Phos (ALP)', short: 'ALP', unit: 'U/L', refLabel: '40–130', low: 40, high: 130, polarity: 'high-bad', values: [64, 65, 66, 67, 68, 70], color: '#94a3b8' },
        { id: 'tbili', name: 'Total Bilirubin', short: 'T.Bili', unit: 'mg/dL', refLabel: '0.2–1.2', low: 0.2, high: 1.2, polarity: 'high-bad', values: [0.5, 0.5, 0.6, 0.6, 0.6, 0.7], color: '#94a3b8' },
        { id: 'alb', name: 'Albumin', short: 'Alb', unit: 'g/dL', refLabel: '3.5–5.0', low: 3.5, high: 5.0, polarity: 'low-bad', values: [4.3, 4.3, 4.2, 4.2, 4.2, 4.1], color: '#2ee6a6' }
      ],
      differentials: [
        { rank: 1, name: 'Hypothyroidism-Associated Mild Transaminitis / CK Elevation', probability: 82, badge: 'THYROID LINK', rationale: 'Mild AST/ALT bump frequently normalizes after Levothyroxine; starting statin while TSH 11.4 carries elevated myopathy risk!' }
      ]
    },
    {
      id: 'cardiometabolic', shortCode: 'METABOLIC // LIPIDS', title: 'Secondary Hyperlipidemia & Prediabetes',
      subtitle: 'LDL 184 Surged Synchronously With TSH 11.4 · Treat Thyroid First', accentKey: 'critical',
      analytes: [
        { id: 'ldl', name: 'LDL-C', short: 'LDL', unit: 'mg/dL', refLabel: '<100', low: 40, high: 100, polarity: 'high-bad', values: [128, 138, 148, 160, 172, 184], color: '#ff5a72' },
        { id: 'tg', name: 'Triglycerides', short: 'TG', unit: 'mg/dL', refLabel: '<150', low: 40, high: 150, polarity: 'high-bad', values: [145, 168, 192, 220, 248, 275], color: '#f5b041' },
        { id: 'nonhdl', name: 'Non-HDL-C (Calc)', short: 'Non-HDL', unit: 'mg/dL', refLabel: '<130', low: 60, high: 130, polarity: 'high-bad', values: [157, 172, 186, 204, 222, 239], color: '#fb923c' },
        { id: 'hba1c', name: 'HbA1c', short: 'A1c', unit: '%', refLabel: '<5.7', low: 4.5, high: 5.6, polarity: 'high-bad', values: [5.5, 5.6, 5.8, 5.9, 6.1, 6.3], color: '#f5b041' },
        { id: 'fpg', name: 'Fasting Glucose', short: 'FPG', unit: 'mg/dL', refLabel: '70–99', low: 70, high: 99, polarity: 'high-bad', values: [94, 98, 104, 108, 113, 118], color: '#fb923c' },
        { id: 'hdl', name: 'HDL-C', short: 'HDL', unit: 'mg/dL', refLabel: '≥50', low: 50, high: 85, polarity: 'low-bad', values: [56, 54, 53, 52, 50, 48], color: '#c084fc' },
        { id: 'hscrp', name: 'hs-CRP', short: 'hs-CRP', unit: 'mg/L', refLabel: '<2.0', low: 0, high: 2.0, polarity: 'high-bad', values: [1.4, 1.6, 1.8, 2.0, 2.2, 2.4], color: '#f472b6' },
        { id: 'uric', name: 'Uric Acid', short: 'Uric', unit: 'mg/dL', refLabel: '2.6–6.0', low: 2.6, high: 6.0, polarity: 'high-bad', values: [4.8, 5.0, 5.2, 5.4, 5.6, 5.8], color: '#7dd3fc' }
      ],
      differentials: [
        { rank: 1, name: 'Secondary Dyslipidemia from Overt Hypothyroidism (TSH 11.4)', probability: 96, badge: 'ROOT CAUSE', rationale: 'AHA/ACC mandates excluding hypothyroidism before statin initiation for LDL ≥160. Treat with Levothyroxine & recheck lipids in 8–12 wks!' },
        { rank: 2, name: 'Prediabetes (A1c 6.3% — Unlisted)', probability: 94, badge: 'UNLISTED', rationale: 'Crossed 5.7–6.4% threshold across 4 draws; enroll in Diabetes Prevention Program.' }
      ]
    },
    {
      id: 'hematology', shortCode: 'CBC // HEME', title: 'Hematology (Normal Baseline)',
      subtitle: 'No Anemia · Normal MCV & Platelets', accentKey: 'optimal',
      analytes: [
        { id: 'hgb', name: 'Hemoglobin', short: 'Hgb', unit: 'g/dL', refLabel: '12.0–15.5', low: 12.0, high: 15.5, polarity: 'low-bad', values: [13.2, 13.1, 13.0, 12.9, 12.8, 12.7], color: '#2ee6a6' },
        { id: 'hct', name: 'Hematocrit', short: 'Hct', unit: '%', refLabel: '36.0–46.0', low: 36.0, high: 46.0, polarity: 'low-bad', values: [39.6, 39.4, 39.1, 38.8, 38.5, 38.2], color: '#7dd3fc' },
        { id: 'mcv', name: 'MCV', short: 'MCV', unit: 'fL', refLabel: '80–100', low: 80, high: 100, polarity: 'both-bad', values: [89, 90, 90, 91, 92, 93], color: '#38bdf8' },
        { id: 'rdw', name: 'RDW', short: 'RDW', unit: '%', refLabel: '11.5–14.5', low: 11.5, high: 14.5, polarity: 'high-bad', values: [12.8, 12.9, 12.8, 12.9, 13.0, 13.0], color: '#94a3b8' },
        { id: 'plt', name: 'Platelets', short: 'Plt', unit: '×10³/µL', refLabel: '150–400', low: 150, high: 400, polarity: 'low-bad', values: [262, 258, 260, 255, 254, 252], color: '#2ee6a6' },
        { id: 'wbc', name: 'WBC', short: 'WBC', unit: '×10³/µL', refLabel: '4.5–11.0', low: 4.5, high: 11.0, polarity: 'both-bad', values: [5.8, 5.9, 5.7, 6.0, 5.9, 5.8], color: '#7dd3fc' }
      ],
      differentials: [
        { rank: 1, name: 'Subtle Macrocytic Drift (MCV 89→93) Consistent w/ Hypothyroidism', probability: 74, badge: 'BENIGN LINK', rationale: 'Classic mild MCV rise seen in overt hypothyroidism; resolves with Levothyroxine.' }
      ]
    }
  ],
  conditions: [
    { id: 'priya-hypothyroid', name: 'Overt Primary Hypothyroidism (TSH 11.4)', icd10: 'E03.9', snomed: '40930008', hcc: 'Root-Cause Dx', ehrStatus: 'unlisted', severity: 'critical', confidence: 98, guideline: 'ATA · AHA/ACC', summary: 'TSH 11.4 + FT4 0.72 silently drove LDL 128→184, weight +6.4 kg & bradycardia (HR 58). Treat BEFORE statin!', evidenceTags: ['TSH 11.4↑', 'FT4 0.72↓', 'LDL 184 Link'], linkedAnalytes: ['tsh', 'ft4', 'ldl', 'tg'], linkedMeds: [], linkedPrevention: ['priya-tsh-recheck'] },
    { id: 'priya-predm', name: 'Prediabetes (A1c 6.3%)', icd10: 'R73.03', snomed: '714628002', hcc: 'Prevention Target', ehrStatus: 'unlisted', severity: 'caution', confidence: 94, guideline: 'ADA DPP', summary: '4 sequential A1c values in 5.8–6.3% range + BMI 27.6.', evidenceTags: ['A1c 6.3%', 'FPG 118'], linkedAnalytes: ['hba1c', 'fpg'], linkedMeds: [], linkedPrevention: [] },
    { id: 'priya-hld', name: 'Hyperlipidemia (Secondary — Re-Eval Post-T4)', icd10: 'E78.5', snomed: '55822004', ehrStatus: 'listed', severity: 'caution', confidence: 100, guideline: 'AHA/ACC', summary: 'LDL jumped 128→184 in lockstep with TSH; defer statin until 8–12 wk post-Levothyroxine lipid recheck.', evidenceTags: ['LDL 184', 'Hold Statin'], linkedAnalytes: ['ldl', 'tg', 'tsh'], linkedMeds: [], linkedPrevention: ['priya-tsh-recheck'] }
  ],
  preventionItems: [
    { id: 'priya-mammo', ring: 'general', title: 'Screening Mammogram (Baseline Overdue)', shortTitle: 'Mammogram', authority: 'USPSTF Grade B (40–74)', status: 'critical', dueLabel: 'Overdue (Never Done)', detail: 'USPSTF recommends biennial screening starting age 40; zero mammograms on record at age 51.', orderCode: 'CPT 77067 · Breast Imaging', linkedAnalytes: [], linkedConditions: [] },
    { id: 'priya-cervical', ring: 'general', title: 'Cervical Cancer Co-Test (HPV + Pap)', shortTitle: 'Cervical', authority: 'USPSTF Grade A', status: 'critical', dueLabel: 'Last 6 yrs ago', detail: 'Co-testing every 5 years ages 30–65 overdue by 1 year.', orderCode: 'CPT 87624 · hrHPV + Pap', linkedAnalytes: [], linkedConditions: [] },
    { id: 'priya-tsh-recheck', ring: 'specific', title: '8-Week Post-T4 TSH, FT4 & Fasting Lipids', shortTitle: '8wk TSH/Lipid', authority: 'ATA + AHA/ACC', status: 'caution', dueLabel: 'Post-Levo Verification', detail: 'Confirms euthyroidism and quantifies LDL resolution prior to deciding whether a statin is even needed.', orderCode: 'TSH + Lipid Panel (8 wk)', linkedAnalytes: ['tsh', 'ft4', 'ldl'], linkedConditions: ['priya-hypothyroid', 'priya-hld'] },
    { id: 'priya-shingrix', ring: 'general', title: 'Shingrix 1/2 + PCV21 (Age 50+ Milestone)', shortTitle: 'Shingrix/PCV21', authority: 'ACIP Age 50+', status: 'caution', dueLabel: 'Newly Eligible (Age 51)', detail: 'Adult milestone immunizations due at age ≥50.', orderCode: 'CVX 187 + 327', linkedAnalytes: [], linkedConditions: [] },
    { id: 'priya-crc', ring: 'general', title: 'Colorectal Cancer Screening (Age 45+)', shortTitle: 'CRC Screen', authority: 'USPSTF Grade A', status: 'caution', dueLabel: 'Baseline Due (Age 51)', detail: 'Offer FIT kit or screening colonoscopy (no red-flag anemia).', orderCode: 'FIT or Colonoscopy', linkedAnalytes: [], linkedConditions: [] }
  ],
  interventions: [
    { id: 'priya-levo', title: 'Start Levothyroxine 75 mcg PO daily (Empty Stomach)', category: 'Root-Cause Endocrine', guideline: 'ATA · AHA/ACC', summary: 'Restores euthyroidism (TSH 11.4→2.1), drops secondary LDL -32% (184→125), lowers diastolic BP & improves energy.', tags: [{ label: 'TSH 11.4→2.1', tone: 'optimal' }, { label: 'LDL 184→125', tone: 'optimal' }, { label: 'Wt -3.6 kg', tone: 'optimal' }], deltas: { tsh: -9.3, ft4: +0.52, ldlPct: -0.32, tgPct: -0.28, sbp: -6, dbp: -6, weight: -3.6, egfr: +9, alt: -10, ast: -8 }, linkedAnalytes: ['tsh', 'ft4', 'ldl', 'tg', 'egfr'], resolvesTripleWhammy: true },
    { id: 'priya-dpp', title: 'Enroll in CDC Diabetes Prevention Program (DPP)', category: 'Lifestyle Prevention', guideline: 'USPSTF Grade B · ADA', summary: 'Structured 5–7% weight loss lowers T2DM progression risk by 58% and improves TG/HDL.', tags: [{ label: 'A1c -0.5%', tone: 'optimal' }, { label: 'T2DM Risk -58%', tone: 'optimal' }], deltas: { hba1c: -0.5, fpg: -14, weight: -4.0, tgPct: -0.15, hdl: +5 }, linkedAnalytes: ['hba1c', 'fpg', 'tg', 'hdl'] }
  ],
  optimalBundleIds: ['priya-levo', 'priya-dpp']
};

export const PATIENT_RECORDS = {
  'marcus-vance': MARCUS_RECORD,
  'elena-morales': ELENA_RECORD,
  'david-okafor': DAVID_RECORD,
  'priya-nair': PRIYA_RECORD
};

export const PATIENT_RECORD_LIST = Object.values(PATIENT_RECORDS);
