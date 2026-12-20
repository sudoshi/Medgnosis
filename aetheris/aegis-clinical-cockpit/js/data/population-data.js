/**
 * AETHERIS // Population Command Data Model
 * Primary Care Value-Based Panel: Dr. Elena Rostova, MD + RN Care Manager + Clinical Pharmacist
 * 1,648 Active Empaneled Adult Patients
 */

export const PANEL_METADATA = {
  providerName: 'Dr. Elena Rostova, MD',
  careTeam: 'PCP · RN Care Manager · Embedded PharmD',
  clinicName: 'Vanguard Primary & Preventive Care · Value-Based ACO',
  panelSize: 1648,
  todayScheduledTotal: 18,
  todayHighLeverage: 7,
  asyncDeteriorators: 142,
  baselineEventsAverted10Yr: 41.8,
  baselineChartAccuracyPct: 58.4,
  baselineQualityStars: 3.9,
  baselineRafPotentialDelta: 0.14
};

/**
 * ACTIVE IATROGENIC SAFETY & RED-FLAG CLUSTERS (Zero-Click Hover Filter)
 */
export const HARM_CLUSTERS = [
  {
    id: 'harm-triple-whammy',
    title: 'Triple Whammy (NSAID + RAAS + Diuretic)',
    count: 14,
    severity: 'critical',
    owner: 'PharmD + PCP',
    impact: 'Active acute-on-chronic eGFR decline & K⁺ surge',
    linkedConditionKey: 'deob-ckd',
    protocolId: 'proto-deprescribe'
  },
  {
    id: 'harm-renal-cap',
    title: 'Renal-Dosing Overdose (eGFR <45 Cap Breach)',
    count: 9,
    severity: 'critical',
    owner: 'PharmD Urgent',
    impact: 'Metformin >1000 mg/d or unadjusted DOACs at eGFR <45',
    linkedConditionKey: 'deob-ckd',
    protocolId: 'proto-deprescribe'
  },
  {
    id: 'harm-gi-anemia',
    title: 'Microcytic Drift + Overdue Colonoscopy',
    count: 6,
    severity: 'critical',
    owner: 'PCP → Fast-Track GI',
    impact: 'Falling Hgb/MCV + NSAID/Age >50 requiring diagnostic colonoscopy',
    linkedConditionKey: 'deob-anemia',
    protocolId: 'proto-gi-fasttrack'
  },
  {
    id: 'harm-afib-nodoc',
    title: 'Unanticoagulated AFib (CHA₂DS₂-VASc ≥2)',
    count: 8,
    severity: 'critical',
    owner: 'PCP Urgent',
    impact: 'Stroke-eligible AFib on Aspirin only or zero anticoagulation',
    linkedConditionKey: 'deob-afib',
    protocolId: 'proto-ckm-pillars'
  }
];

/**
 * PANEL DE-OBFUSCATION REGISTRY (Chart Truth vs. Clinical Reality — 57% EHR Gap at Scale)
 */
export const PANEL_DEOBFUSCATION = [
  {
    id: 'deob-ckd',
    condition: 'CKD Stage 3–5 (G3a–G5)',
    documented: 112,
    evidenced: 158,
    unlisted: 46,
    severity: 'critical',
    hccImpact: 'HCC 329/328',
    signal: '≥2 eGFR <60 or persistent uACR ≥30',
    linkedHarm: 'harm-triple-whammy'
  },
  {
    id: 'deob-t2dm',
    condition: 'Type 2 Diabetes Mellitus',
    documented: 198,
    evidenced: 239,
    unlisted: 41,
    severity: 'critical',
    hccImpact: 'HCC 38/37',
    signal: 'Dual A1c ≥6.5% or FPG ≥126 untreated',
    linkedHarm: 'harm-renal-cap'
  },
  {
    id: 'deob-masld',
    condition: 'MASLD w/ FIB-4 ≥ 1.30',
    documented: 34,
    evidenced: 88,
    unlisted: 54,
    severity: 'caution',
    hccImpact: 'Fibrosis Risk',
    signal: 'Cross-panel ALT/AST + CBC Platelets',
    linkedHarm: null
  },
  {
    id: 'deob-anemia',
    condition: 'Microcytic / Occult GI Anemia',
    documented: 42,
    evidenced: 61,
    unlisted: 19,
    severity: 'critical',
    hccImpact: 'Cancer Catch',
    signal: 'Hgb↓ + MCV velocity + RDW↑',
    linkedHarm: 'harm-gi-anemia'
  },
  {
    id: 'deob-afib',
    condition: 'Paroxysmal AFib / Early HFpEF',
    documented: 64,
    evidenced: 78,
    unlisted: 14,
    severity: 'critical',
    hccImpact: 'HCC 238/226',
    signal: 'External ECG/wearable + NT-proBNP',
    linkedHarm: 'harm-afib-nodoc'
  },
  {
    id: 'deob-thyroid',
    condition: 'Overt Hypothyroid (Lipid Trap)',
    documented: 94,
    evidenced: 104,
    unlisted: 10,
    severity: 'caution',
    hccImpact: 'Statin Safety',
    signal: 'TSH >10 driving secondary LDL ≥160',
    linkedHarm: null
  }
];

/**
 * ROLLED-UP DUAL-RING PANEL COVERAGE RADAR
 * Outer Ring: General Prevention (USPSTF / ACIP)
 * Inner Ring: Disease-Modifying Chronic Care Pillars
 */
export const PANEL_COVERAGE_SECTORS = [
  // OUTER RING: GENERAL PREVENTION
  { id: 'cov-crc', ring: 'general', label: 'Colorectal Screen', short: 'CRC', authority: 'USPSTF A', pct: 68, eligible: 912, openGaps: 292, target: 80, boostProto: 'proto-prev-outreach', detail: '292 overdue (6 upgraded to urgent diagnostic colonoscopy due to microcytic drift).' },
  { id: 'cov-ldct', ring: 'general', label: 'LDCT Lung Screen', short: 'LDCT', authority: 'USPSTF B', pct: 34, eligible: 124, openGaps: 82, target: 70, boostProto: 'proto-prev-outreach', detail: 'Lowest general metric: pack-year/quit-date trapped in free text; 82 eligible smokers unscreened.' },
  { id: 'cov-mammo', ring: 'general', label: 'Breast Mammogram', short: 'Mammo', authority: 'USPSTF B', pct: 74, eligible: 520, openGaps: 135, target: 82, boostProto: 'proto-prev-outreach', detail: '135 eligible women aged 40–74 overdue (includes Elena Morales & Priya Nair).' },
  { id: 'cov-cerv', ring: 'general', label: 'Cervical Co-Test', short: 'Cerv', authority: 'USPSTF A', pct: 79, eligible: 580, openGaps: 122, target: 85, boostProto: 'proto-prev-outreach', detail: '122 overdue for 5-year hrHPV/Pap co-testing.' },
  { id: 'cov-hcv', ring: 'general', label: 'HCV / HIV 1-Time', short: 'HCV/HIV', authority: 'USPSTF A/B', pct: 61, eligible: 1410, openGaps: 550, target: 80, boostProto: 'proto-prev-outreach', detail: 'Auto-bundle with next routine CMP/CBC draw (zero extra venipuncture).' },
  { id: 'cov-vax', ring: 'general', label: 'PCV21 & Shingrix', short: 'Vax 50+', authority: 'ACIP 2025', pct: 56, eligible: 860, openGaps: 378, target: 75, boostProto: 'proto-prev-outreach', detail: '378 adults ≥50 eligible for RN standing-order immunization outreach.' },
  { id: 'cov-aaa', ring: 'general', label: 'AAA US (Men 65–75)', short: 'AAA', authority: 'USPSTF B', pct: 71, eligible: 118, openGaps: 34, target: 85, boostProto: 'proto-prev-outreach', detail: '34 male ever-smokers aged 65–75 missing one-time abdominal aortic ultrasound.' },

  // INNER RING: SPECIFIC CHRONIC DISEASE-MODIFYING PILLARS
  { id: 'cov-sglt2', ring: 'specific', label: 'CKD/T2DM on SGLT2i', short: 'SGLT2i', authority: 'KDIGO 1A', pct: 44, eligible: 186, openGaps: 104, target: 75, boostProto: 'proto-ckm-pillars', detail: 'Highest morbidity leverage: 104 eligible CKD/T2DM/HFpEF patients still missing Class 1A SGLT2i.' },
  { id: 'cov-ldl', ring: 'specific', label: 'High-Risk LDL <70', short: 'LDL<70', authority: 'AHA/ADA', pct: 52, eligible: 342, openGaps: 164, target: 75, boostProto: 'proto-ckm-pillars', detail: '164 high-risk CKM patients on moderate/legacy statin or untreated.' },
  { id: 'cov-bp', ring: 'specific', label: 'HTN Control <130/80', short: 'BP<130', authority: 'AHA/KDIGO', pct: 61, eligible: 584, openGaps: 228, target: 75, boostProto: 'proto-ckm-pillars', detail: '228 hypertensive adults above 130/80; home BP protocol + ARB/CCB titration.' },
  { id: 'cov-fib4', ring: 'specific', label: 'FIB-4 ≥1.3 FibroScan', short: 'FIB-4', authority: 'AASLD/AGA', pct: 29, eligible: 88, openGaps: 62, target: 70, boostProto: 'proto-chart-truth', detail: '62 MASLD patients with auto-computed FIB-4 ≥1.30 lacking secondary elastography.' },
  { id: 'cov-doac', ring: 'specific', label: 'AFib Guideline DOAC', short: 'DOAC', authority: 'ACC/AHA 1A', pct: 78, eligible: 78, openGaps: 17, target: 92, boostProto: 'proto-ckm-pillars', detail: '8 unanticoagulated high-stroke-risk AFib patients (plus 9 under-dosed/suboptimal).' }
];

/**
 * ACTIONABLE LEVERAGE MATRIX NODES & PRIORITY PATIENT QUEUE
 * Coordinates:
 *   x = Modifiable Risk Leverage (0..100)
 *   y = Physiological Deterioration & Safety Velocity (0..100)
 */
export const PANEL_PATIENTS = [
  // 4 FULL INTERACTIVE DRILL-DOWN ARCHETYPES
  {
    id: 'marcus-vance',
    drilldownId: 'marcus-vance',
    name: 'Marcus Vance',
    ageSex: '62M',
    cadence: 'today',
    visitLabel: 'Today · 09:30',
    x: 92, y: 89,
    leverage: 96,
    eventsAverted: 1.4,
    unlistedCount: 4,
    harmIds: ['harm-triple-whammy', 'harm-gi-anemia'],
    deobIds: ['deob-ckd', 'deob-t2dm', 'deob-masld', 'deob-anemia'],
    covIds: ['cov-crc', 'cov-ldct', 'cov-sglt2', 'cov-ldl', 'cov-bp', 'cov-fib4', 'cov-vax', 'cov-hcv'],
    owner: 'PCP Today + PharmD',
    headline: '4 Unlisted Dx (CKD G3aA2, T2DM, MASLD FIB-4 2.12, GI Anemia) + Triple Whammy',
    nextAction: 'Stop Ibuprofen · Start Empagliflozin · Upgrade Colonoscopy & LDCT',
    velocityTag: 'eGFR -10/yr · Hgb -1.5',
    tier: 'urgent'
  },
  {
    id: 'elena-morales',
    drilldownId: 'elena-morales',
    name: 'Elena Morales',
    ageSex: '58F',
    cadence: 'async',
    visitLabel: 'Async · Lost 14m',
    x: 95, y: 94,
    leverage: 94,
    eventsAverted: 2.1,
    unlistedCount: 3,
    harmIds: ['harm-triple-whammy', 'harm-renal-cap'],
    deobIds: ['deob-ckd', 'deob-t2dm'],
    covIds: ['cov-sglt2', 'cov-ldl', 'cov-bp', 'cov-mammo', 'cov-crc', 'cov-vax'],
    owner: 'Urgent RN/PharmD Callback',
    headline: 'K⁺ 5.4 Toxicity + CKD G3bA3 (eGFR 38, uACR 410) + Metformin 2000 mg Overdose',
    nextAction: '48h Callback · Hold Spiro/NSAID · Cap Metformin 1000/d · Start SGLT2i',
    velocityTag: 'eGFR 64→38 · K⁺ 5.4↑',
    tier: 'urgent'
  },
  {
    id: 'david-okafor',
    drilldownId: 'david-okafor',
    name: 'David Okafor',
    ageSex: '71M',
    cadence: 'today',
    visitLabel: 'Today · 10:15',
    x: 88, y: 84,
    leverage: 91,
    eventsAverted: 1.8,
    unlistedCount: 2,
    harmIds: ['harm-afib-nodoc'],
    deobIds: ['deob-afib', 'deob-ckd'],
    covIds: ['cov-doac', 'cov-sglt2', 'cov-aaa', 'cov-ldct', 'cov-ldl', 'cov-bp', 'cov-vax'],
    owner: 'PCP Today',
    headline: 'Unlisted Paroxysmal AFib (CHA₂DS₂-VASc 4 · Aspirin Only!) + BNP 740 HFpEF + AAA Overdue',
    nextAction: 'Switch Aspirin → Apixaban 5 BID · Start Empagliflozin · Order Echo & AAA US',
    velocityTag: 'BNP 140→740 · Wt +4.8kg',
    tier: 'urgent'
  },
  {
    id: 'priya-nair',
    drilldownId: 'priya-nair',
    name: 'Priya Nair',
    ageSex: '51F',
    cadence: 'today',
    visitLabel: 'Today · 11:00',
    x: 83, y: 68,
    leverage: 84,
    eventsAverted: 0.9,
    unlistedCount: 2,
    harmIds: [],
    deobIds: ['deob-thyroid'],
    covIds: ['cov-mammo', 'cov-cerv', 'cov-crc', 'cov-vax', 'cov-ldl'],
    owner: 'PCP Today',
    headline: 'Cross-Panel Trap: Unlisted Hypothyroidism (TSH 11.4) Driving LDL 184 — Avoid Premature Statin',
    nextAction: 'Start Levothyroxine 75 mcg · Recheck Lipids 8wk · Baseline Mammogram & Pap',
    velocityTag: 'TSH 3.8→11.4 · LDL +56',
    tier: 'urgent'
  },

  // ADDITIONAL HIGH-PRIORITY NAMED QUEUE PATIENTS (Hover preview + 1-click outreach staging)
  {
    id: 'pt-kowalski',
    drilldownId: null,
    name: 'Robert Kowalski',
    ageSex: '67M',
    cadence: 'async',
    visitLabel: 'Async · 8m Gap',
    x: 84, y: 80,
    leverage: 88,
    eventsAverted: 1.5,
    unlistedCount: 2,
    harmIds: ['harm-triple-whammy'],
    deobIds: ['deob-ckd', 'deob-masld'],
    covIds: ['cov-sglt2', 'cov-bp', 'cov-fib4', 'cov-aaa', 'cov-vax'],
    owner: 'PharmD + RN Recall',
    headline: 'Silent CKD Deteriorator (eGFR 64→48, uACR 185) · Zero RAAS/SGLT2i · BP 158/92',
    nextAction: 'RN Recall Visit · Start Losartan + Empagliflozin · FibroScan (FIB-4 1.88)',
    velocityTag: 'eGFR -12/yr · BP 158/92',
    tier: 'urgent'
  },
  {
    id: 'pt-alvarez',
    drilldownId: null,
    name: 'Sandra Alvarez',
    ageSex: '64F',
    cadence: 'today',
    visitLabel: 'Today · 13:30',
    x: 78, y: 58,
    leverage: 82,
    eventsAverted: 1.1,
    unlistedCount: 1,
    harmIds: ['harm-gi-anemia'],
    deobIds: ['deob-anemia'],
    covIds: ['cov-ldct', 'cov-crc', 'cov-mammo', 'cov-ldl', 'cov-vax'],
    owner: 'PCP Today',
    headline: '28 pk-yr Current Smoker (LDCT Overdue) + Falling MCV 89→81 + Overdue Colonoscopy',
    nextAction: 'Order LDCT + Diagnostic Colonoscopy + Tobacco Cessation + High-Intensity Statin',
    velocityTag: 'MCV -8 fL · LDCT Due',
    tier: 'urgent'
  },
  {
    id: 'pt-chen-w',
    drilldownId: null,
    name: 'Walter Chen',
    ageSex: '74M',
    cadence: 'async',
    visitLabel: 'Async · Lab Alert',
    x: 86, y: 76,
    leverage: 87,
    eventsAverted: 1.6,
    unlistedCount: 2,
    harmIds: ['harm-renal-cap', 'harm-afib-nodoc'],
    deobIds: ['deob-afib', 'deob-ckd'],
    covIds: ['cov-doac', 'cov-aaa', 'cov-vax'],
    owner: 'PharmD Urgent',
    headline: 'Rivaroxaban 20 mg Full Dose Despite CrCl 41 + Unlisted CKD G3b + Missed AAA US',
    nextAction: 'Renal-Adjust Rivaroxaban → 15 mg w/ dinner · Order AAA Ultrasound',
    velocityTag: 'CrCl 54→41 · DOAC Cap',
    tier: 'urgent'
  },
  {
    id: 'pt-washington',
    drilldownId: null,
    name: 'Denise Washington',
    ageSex: '60F',
    cadence: 'today',
    visitLabel: 'Today · 14:15',
    x: 74, y: 64,
    leverage: 79,
    eventsAverted: 1.0,
    unlistedCount: 2,
    harmIds: [],
    deobIds: ['deob-t2dm', 'deob-masld'],
    covIds: ['cov-sglt2', 'cov-fib4', 'cov-mammo', 'cov-hcv'],
    owner: 'PCP Today',
    headline: 'Unlisted T2DM (A1c 6.9% ×2) + MASLD FIB-4 2.41 + Never Screened HCV',
    nextAction: 'Stage E11.9 + K76.0 · Order FibroScan & HCV Ab · Start GLP-1/SGLT2i',
    velocityTag: 'A1c 6.1→6.9 · FIB-4 2.41',
    tier: 'urgent'
  },

  // BACKGROUND EMPANELED COHORT DOTS ACROSS ALL 4 QUADRANTS (Gives True Panel Density)
  { id: 'bg-01', name: 'A. Patel (66M)', ageSex: '66M', cadence: 'async', visitLabel: 'Async Queue', x: 76, y: 72, leverage: 77, eventsAverted: 0.9, unlistedCount: 1, harmIds: ['harm-triple-whammy'], deobIds: ['deob-ckd'], covIds: ['cov-sglt2', 'cov-bp'], owner: 'PharmD', headline: 'Triple Whammy (Meloxicam + Lisinopril + Chlorthalidone) · eGFR 57', nextAction: 'PharmD NSAID Deprescribing Outreach', velocityTag: 'eGFR -6/yr', tier: 'urgent' },
  { id: 'bg-02', name: 'M. Lindqvist (59F)', ageSex: '59F', cadence: 'today', visitLabel: 'Today · 15:00', x: 71, y: 46, leverage: 72, eventsAverted: 0.7, unlistedCount: 1, harmIds: [], deobIds: ['deob-t2dm'], covIds: ['cov-ldl', 'cov-mammo', 'cov-vax'], owner: 'PCP Today', headline: 'Newly crossed A1c 6.6% + LDL 134 on no statin + Shingrix due', nextAction: 'Initiate Metformin + Statin + Mammo', velocityTag: 'A1c 6.2→6.6', tier: 'batch' },
  { id: 'bg-03', name: 'H. Brooks (73M)', ageSex: '73M', cadence: 'async', visitLabel: 'Async Queue', x: 81, y: 42, leverage: 74, eventsAverted: 0.8, unlistedCount: 1, harmIds: ['harm-afib-nodoc'], deobIds: ['deob-afib'], covIds: ['cov-doac', 'cov-aaa', 'cov-vax'], owner: 'RN Care Mgr', headline: 'AFib CHA₂DS₂-VASc 3 missing DOAC + overdue AAA US', nextAction: 'Schedule Anticoagulation Consult', velocityTag: 'Stable labs', tier: 'batch' },
  { id: 'bg-04', name: 'J. Delgado (54M)', ageSex: '54M', cadence: 'async', visitLabel: 'Batch Standing', x: 68, y: 34, leverage: 66, eventsAverted: 0.5, unlistedCount: 1, harmIds: [], deobIds: ['deob-masld'], covIds: ['cov-fib4', 'cov-crc', 'cov-hcv'], owner: 'RN Standing', headline: 'MASLD FIB-4 1.54 + overdue CRC FIT + 1-time HCV screen', nextAction: 'Batch FIT Kit + HCV + Elastography Order', velocityTag: 'ALT 54 steady', tier: 'batch' },
  { id: 'bg-05', name: 'C. Novak (68F)', ageSex: '68F', cadence: 'async', visitLabel: 'Batch Standing', x: 74, y: 28, leverage: 65, eventsAverted: 0.6, unlistedCount: 0, harmIds: [], deobIds: [], covIds: ['cov-ldct', 'cov-mammo', 'cov-vax'], owner: 'RN Standing', headline: '24 pk-yr former smoker (LDCT due) + Mammogram + PCV21/Shingrix', nextAction: 'Batch Preventive Outreach Bundle', velocityTag: 'Nominal labs', tier: 'batch' },
  { id: 'bg-06', name: 'T. Nguyen (63M)', ageSex: '63M', cadence: 'today', visitLabel: 'Today · 15:45', x: 64, y: 38, leverage: 63, eventsAverted: 0.6, unlistedCount: 1, harmIds: [], deobIds: ['deob-ckd'], covIds: ['cov-sglt2', 'cov-bp', 'cov-crc'], owner: 'PCP Today', headline: 'CKD G3aA1 unlisted + BP 138/84 + overdue FIT', nextAction: 'Add N18.31 + Up-titrate ARB + FIT', velocityTag: 'eGFR 58 stable', tier: 'batch' },
  { id: 'bg-07', name: 'L. Simmons (79F)', ageSex: '79F', cadence: 'async', visitLabel: 'Palliative Co-Mgt', x: 26, y: 78, leverage: 44, eventsAverted: 0.2, unlistedCount: 0, harmIds: [], deobIds: [], covIds: [], owner: 'Palliative/PCP', headline: 'Stage 4 CKD + Advanced Frailty — already on maximized comfort-aligned regimen', nextAction: 'Maintain Goals-of-Care Check-In', velocityTag: 'Frailty drift', tier: 'complex' },
  { id: 'bg-08', name: 'G. Miller (82M)', ageSex: '82M', cadence: 'async', visitLabel: 'Cardiology Co-Mgt', x: 34, y: 72, leverage: 46, eventsAverted: 0.3, unlistedCount: 0, harmIds: [], deobIds: [], covIds: ['cov-vax'], owner: 'Cardiology/PCP', headline: 'HFrEF EF 25% maximally titrated on GDMT by Cardiology; RSV/Flu recall only', nextAction: 'RN Seasonal Vaccine Outreach', velocityTag: 'BNP fluctuating', tier: 'complex' },
  { id: 'bg-09', name: 'R. Foster (56M)', ageSex: '56M', cadence: 'async', visitLabel: 'Batch Standing', x: 62, y: 24, leverage: 58, eventsAverted: 0.4, unlistedCount: 0, harmIds: [], deobIds: [], covIds: ['cov-crc', 'cov-hcv', 'cov-vax'], owner: 'RN Standing', headline: 'Healthy 56M overdue for FIT, HCV, PCV21 & Shingrix', nextAction: 'Automated Portal Standing Orders', velocityTag: 'All labs normal', tier: 'batch' },
  { id: 'bg-10', name: 'S. Kim (48F)', ageSex: '48F', cadence: 'async', visitLabel: 'Batch Standing', x: 58, y: 20, leverage: 54, eventsAverted: 0.4, unlistedCount: 0, harmIds: [], deobIds: [], covIds: ['cov-mammo', 'cov-cerv', 'cov-crc'], owner: 'RN Standing', headline: 'Overdue Mammogram, Cervical Co-test & Age-45+ CRC screen', nextAction: 'Batch Women Preventive Bundle', velocityTag: 'All labs normal', tier: 'batch' },
  { id: 'bg-11', name: 'P. Ramirez (52M)', ageSex: '52M', cadence: 'async', visitLabel: 'Batch Standing', x: 70, y: 22, leverage: 61, eventsAverted: 0.5, unlistedCount: 1, harmIds: [], deobIds: ['deob-thyroid'], covIds: ['cov-ldl', 'cov-vax'], owner: 'PharmD', headline: 'TSH 10.6 + LDL 172 awaiting Levothyroxine outreach', nextAction: 'Confirm Repeat TSH/FT4 & Start T4', velocityTag: 'TSH rising', tier: 'batch' },
  { id: 'bg-12', name: 'K. Osei (45M)', ageSex: '45M', cadence: 'today', visitLabel: 'Today · 16:15', x: 24, y: 18, leverage: 22, eventsAverted: 0.1, unlistedCount: 0, harmIds: [], deobIds: [], covIds: ['cov-crc'], owner: 'Routine', headline: 'Healthy baseline; newly age-45 eligible for FIT kit', nextAction: 'Hand FIT Kit at Checkout', velocityTag: 'Nominal', tier: 'stable' },
  { id: 'bg-13', name: 'E. Bennett (39F)', ageSex: '39F', cadence: 'async', visitLabel: 'Routine Recall', x: 18, y: 14, leverage: 16, eventsAverted: 0.0, unlistedCount: 0, harmIds: [], deobIds: [], covIds: [], owner: 'Routine', headline: 'All USPSTF & labs nominal; annual wellness due in 7 mo', nextAction: 'Automated Recall', velocityTag: 'Nominal', tier: 'stable' },
  { id: 'bg-14', name: 'D. Rossi (61M)', ageSex: '61M', cadence: 'async', visitLabel: 'Routine Recall', x: 32, y: 24, leverage: 28, eventsAverted: 0.1, unlistedCount: 0, harmIds: [], deobIds: [], covIds: ['cov-vax'], owner: 'Routine', headline: 'HTN controlled 122/76 on Losartan; Shingrix dose 2 due next month', nextAction: 'Automated Portal Reminder', velocityTag: 'Nominal', tier: 'stable' },
  { id: 'bg-15', name: 'N. Ibrahim (55F)', ageSex: '55F', cadence: 'async', visitLabel: 'Routine Recall', x: 28, y: 32, leverage: 30, eventsAverted: 0.1, unlistedCount: 0, harmIds: [], deobIds: [], covIds: ['cov-hcv'], owner: 'Routine', headline: 'T2DM controlled (A1c 6.4%, on SGLT2i); 1-time HCV due at next draw', nextAction: 'Auto-Append HCV to Next Lab', velocityTag: 'Stable', tier: 'stable' },
  { id: 'bg-16', name: 'B. Gallagher (70M)', ageSex: '70M', cadence: 'async', visitLabel: 'Async Queue', x: 42, y: 66, leverage: 54, eventsAverted: 0.4, unlistedCount: 1, harmIds: ['harm-renal-cap'], deobIds: ['deob-ckd'], covIds: ['cov-bp'], owner: 'PharmD', headline: 'eGFR 42 + Gabapentin & Metformin dose check required', nextAction: 'PharmD Renal Dose Audit', velocityTag: 'eGFR -5/yr', tier: 'complex' },
  { id: 'bg-17', name: 'M. Sato (47F)', ageSex: '47F', cadence: 'async', visitLabel: 'Routine Recall', x: 21, y: 26, leverage: 24, eventsAverted: 0.1, unlistedCount: 0, harmIds: [], deobIds: [], covIds: [], owner: 'Routine', headline: 'Controlled hypothyroidism + up-to-date screening', nextAction: 'Annual Recall', velocityTag: 'Nominal', tier: 'stable' },
  { id: 'bg-18', name: 'F. Morales (65M)', ageSex: '65M', cadence: 'today', visitLabel: 'Today · 11:45', x: 66, y: 54, leverage: 69, eventsAverted: 0.8, unlistedCount: 1, harmIds: ['harm-gi-anemia'], deobIds: ['deob-anemia'], covIds: ['cov-crc', 'cov-aaa', 'cov-vax'], owner: 'PCP Today', headline: 'Newly Age 65 (AAA US Trigger) + MCV 83 drift + Overdue Colonoscopy', nextAction: 'Order AAA US + Iron Studies + Colonoscopy', velocityTag: 'Hgb 13.4↓', tier: 'urgent' }
];

/**
 * CARE-TEAM BATCH DELEGATION PROTOCOLS (Population-Scale What-If + FHIR Task Dispatch)
 */
export const BATCH_PROTOCOLS = [
  {
    id: 'proto-deprescribe',
    title: 'PharmD Triple-Whammy & Renal-Cap Deprescribing Sprint',
    owner: 'Embedded Clinical Pharmacist',
    cohortSize: 23,
    fhirKind: 'Task + MedicationRequest (23 pts)',
    summary: 'Discontinues OTC NSAIDs in Triple Whammy (14 pts) & caps Metformin/DOACs in eGFR <45 (9 pts) via collaborative practice agreement.',
    clearsHarms: ['harm-triple-whammy', 'harm-renal-cap'],
    impacts: {
      eventsAverted: 5.4,
      starsDelta: 0.14,
      accuracyDelta: 4.2,
      rafDelta: 0.02,
      pillarBoosts: { 'cov-bp': 4 }
    },
    tags: [
      { label: '23 Safety Hazards Cleared', tone: 'optimal' },
      { label: '5.4 Events Averted', tone: 'optimal' },
      { label: 'PharmD Delegable', tone: 'info' }
    ]
  },
  {
    id: 'proto-gi-fasttrack',
    title: 'Fast-Track GI Navigation: Microcytic Drift → Colonoscopy',
    owner: 'PCP Sign-Off → RN GI Navigator',
    cohortSize: 6,
    fhirKind: 'ServiceRequest + CarePlan (6 pts)',
    summary: 'Upgrades 6 overdue CRC patients with falling Hgb/MCV directly to expedited diagnostic colonoscopy + iron panel.',
    clearsHarms: ['harm-gi-anemia'],
    impacts: {
      eventsAverted: 2.8,
      starsDelta: 0.06,
      accuracyDelta: 2.6,
      rafDelta: 0.01,
      pillarBoosts: { 'cov-crc': 3 }
    },
    tags: [
      { label: '6 Cancer Red Flags Closed', tone: 'optimal' },
      { label: '2.8 Late-CRC Averted', tone: 'optimal' }
    ]
  },
  {
    id: 'proto-ckm-pillars',
    title: 'Cardiorenal & Stroke Pillar Closure (SGLT2i + DOAC + High-Statin)',
    owner: 'PCP + PharmD Titration Protocol',
    cohortSize: 112,
    fhirKind: 'CarePlan + MedicationRequest (112 pts)',
    summary: 'Closes Class 1A SGLT2i gap in CKD/T2DM/HFpEF, upgrades legacy statins to LDL <70, and anticoagulates 8 stroke-eligible AFib patients.',
    clearsHarms: ['harm-afib-nodoc'],
    impacts: {
      eventsAverted: 14.2,
      starsDelta: 0.28,
      accuracyDelta: 6.4,
      rafDelta: 0.04,
      pillarBoosts: { 'cov-sglt2': 28, 'cov-ldl': 22, 'cov-bp': 14, 'cov-doac': 14 }
    },
    tags: [
      { label: '14.2 CVD/CKD Events Averted', tone: 'optimal' },
      { label: '+0.28★ Quality Stars', tone: 'optimal' },
      { label: 'SGLT2i 44%→72%', tone: 'optimal' }
    ]
  },
  {
    id: 'proto-chart-truth',
    title: 'Chart-Truth Problem List Reconciliation & FIB-4 Elastography',
    owner: 'Pre-Visit MD 1-Click Confirm + Coding QA',
    cohortSize: 184,
    fhirKind: 'Condition + ServiceRequest (184 dx)',
    summary: 'Pushes evidence-verified unlisted CKD, T2DM, MASLD, AFib & Hypothyroidism directly into pre-visit review + auto-orders FibroScan for FIB-4 ≥1.3.',
    clearsHarms: [],
    impacts: {
      eventsAverted: 3.1,
      starsDelta: 0.12,
      accuracyDelta: 26.8,
      rafDelta: 0.07,
      pillarBoosts: { 'cov-fib4': 36 }
    },
    tags: [
      { label: 'Accuracy 58%→85%+', tone: 'optimal' },
      { label: '+0.07 RAF Capture', tone: 'info' },
      { label: 'FIB-4 Scan +36%', tone: 'optimal' }
    ]
  },
  {
    id: 'proto-prev-outreach',
    title: 'RN Standing-Order Preventive Campaign (LDCT, FIT, Mammo, Vax)',
    owner: 'RN Care Manager + Automated Portal Outreach',
    cohortSize: 214,
    fhirKind: 'CommunicationRequest + Immunization (214 pts)',
    summary: 'Dispatches home FIT kits, LDCT shared-decision invites, Mammogram/AAA scheduling links, and nurse-clinic PCV21/Shingrix standing orders.',
    clearsHarms: [],
    impacts: {
      eventsAverted: 5.8,
      starsDelta: 0.34,
      accuracyDelta: 0,
      rafDelta: 0,
      pillarBoosts: { 'cov-crc': 14, 'cov-ldct': 32, 'cov-mammo': 10, 'cov-cerv': 8, 'cov-hcv': 20, 'cov-vax': 22, 'cov-aaa': 16 }
    },
    tags: [
      { label: '214 Gaps Queued (Zero MD Clicks)', tone: 'optimal' },
      { label: '+0.34★ Quality Stars', tone: 'optimal' },
      { label: 'LDCT 34%→66%', tone: 'optimal' }
    ]
  }
];
