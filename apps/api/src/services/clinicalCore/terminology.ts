// =============================================================================
// Medgnosis × Aetheris — Layer 2 Canonical Terminology & Reference Registry
// Maps LOINC codes (Aetheris + Synthea/US Core aliases), UCUM units,
// sex-specific reference corridors, and RxNorm/ingredient drug classes.
// =============================================================================

import type { OrganPanelKey } from '@medgnosis/shared';

export interface AnalyteSpec {
  key: string;
  loinc: string;
  name: string;
  shortName: string;
  organPanel: OrganPanelKey | 'vitals';
  unit: string;
  refLowM: number;
  refHighM: number;
  refLowF: number;
  refHighF: number;
  polarity: 'high_bad' | 'low_bad' | 'both';
}

export const ANALYTE_SPECS: Record<string, AnalyteSpec> = {
  // ── Renal / Chem-7 + Endocrine ───────────────────────────────────────────
  egfr: { key: 'egfr', loinc: '98979-8', name: 'eGFR (CKD-EPI)', shortName: 'eGFR', organPanel: 'renal', unit: 'mL/min', refLowM: 60, refHighM: 120, refLowF: 60, refHighF: 120, polarity: 'low_bad' },
  scr:  { key: 'scr',  loinc: '2160-0',  name: 'Creatinine',     shortName: 'SCr',  organPanel: 'renal', unit: 'mg/dL',  refLowM: 0.7, refHighM: 1.25, refLowF: 0.55, refHighF: 1.05, polarity: 'high_bad' },
  uacr: { key: 'uacr', loinc: '14959-1', name: 'Urine ACR',      shortName: 'uACR', organPanel: 'renal', unit: 'mg/g',   refLowM: 0, refHighM: 30, refLowF: 0, refHighF: 30, polarity: 'high_bad' },
  bun:  { key: 'bun',  loinc: '3094-0',  name: 'BUN',            shortName: 'BUN',  organPanel: 'renal', unit: 'mg/dL',  refLowM: 7, refHighM: 20, refLowF: 7, refHighF: 20, polarity: 'high_bad' },
  k:    { key: 'k',    loinc: '2823-3',  name: 'Potassium (K+)', shortName: 'K+',   organPanel: 'renal', unit: 'mEq/L',  refLowM: 3.5, refHighM: 5.0, refLowF: 3.5, refHighF: 5.0, polarity: 'both' },
  co2:  { key: 'co2',  loinc: '2028-9',  name: 'Bicarbonate',    shortName: 'CO2',  organPanel: 'renal', unit: 'mEq/L',  refLowM: 22, refHighM: 29, refLowF: 22, refHighF: 29, polarity: 'both' },
  na:   { key: 'na',   loinc: '2951-2',  name: 'Sodium (Na+)',   shortName: 'Na+',  organPanel: 'renal', unit: 'mEq/L',  refLowM: 136, refHighM: 145, refLowF: 136, refHighF: 145, polarity: 'both' },
  cl:   { key: 'cl',   loinc: '2075-0',  name: 'Chloride (Cl-)', shortName: 'Cl-',  organPanel: 'renal', unit: 'mEq/L',  refLowM: 98, refHighM: 107, refLowF: 98, refHighF: 107, polarity: 'both' },
  ca:   { key: 'ca',   loinc: '17861-6', name: 'Calcium',        shortName: 'Ca2+', organPanel: 'renal', unit: 'mg/dL',  refLowM: 8.6, refHighM: 10.2, refLowF: 8.6, refHighF: 10.2, polarity: 'both' },
  tsh:  { key: 'tsh',  loinc: '3016-3',  name: 'TSH',            shortName: 'TSH',  organPanel: 'renal', unit: 'mIU/L',  refLowM: 0.4, refHighM: 4.5, refLowF: 0.4, refHighF: 4.5, polarity: 'both' },
  ft4:  { key: 'ft4',  loinc: '3024-7',  name: 'Free T4',        shortName: 'FT4',  organPanel: 'renal', unit: 'ng/dL',  refLowM: 0.8, refHighM: 1.8, refLowF: 0.8, refHighF: 1.8, polarity: 'low_bad' },

  // ── Hepatic / LFT + Cardiorenal Congestion ───────────────────────────────
  alt:   { key: 'alt',   loinc: '1742-6',  name: 'ALT (SGPT)',      shortName: 'ALT',      organPanel: 'hepatic', unit: 'U/L',   refLowM: 7, refHighM: 40, refLowF: 7, refHighF: 32, polarity: 'high_bad' },
  ast:   { key: 'ast',   loinc: '1920-8',  name: 'AST (SGOT)',      shortName: 'AST',      organPanel: 'hepatic', unit: 'U/L',   refLowM: 10, refHighM: 38, refLowF: 10, refHighF: 32, polarity: 'high_bad' },
  ggt:   { key: 'ggt',   loinc: '2324-2',  name: 'GGT',             shortName: 'GGT',      organPanel: 'hepatic', unit: 'U/L',   refLowM: 8, refHighM: 55, refLowF: 5, refHighF: 38, polarity: 'high_bad' },
  alp:   { key: 'alp',   loinc: '6768-6',  name: 'Alk Phos',        shortName: 'ALP',      organPanel: 'hepatic', unit: 'U/L',   refLowM: 40, refHighM: 129, refLowF: 35, refHighF: 104, polarity: 'high_bad' },
  tbili: { key: 'tbili', loinc: '1975-2',  name: 'Total Bilirubin', shortName: 'TBili',    organPanel: 'hepatic', unit: 'mg/dL', refLowM: 0.2, refHighM: 1.2, refLowF: 0.2, refHighF: 1.2, polarity: 'high_bad' },
  alb:   { key: 'alb',   loinc: '1751-7',  name: 'Albumin',         shortName: 'Alb',      organPanel: 'hepatic', unit: 'g/dL',  refLowM: 3.5, refHighM: 5.0, refLowF: 3.5, refHighF: 5.0, polarity: 'low_bad' },
  tprot: { key: 'tprot', loinc: '2885-2',  name: 'Total Protein',   shortName: 'TProt',    organPanel: 'hepatic', unit: 'g/dL',  refLowM: 6.2, refHighM: 8.2, refLowF: 6.2, refHighF: 8.2, polarity: 'both' },
  bnp:   { key: 'bnp',   loinc: '33762-6', name: 'NT-proBNP',       shortName: 'NT-proBNP',organPanel: 'hepatic', unit: 'pg/mL', refLowM: 0, refHighM: 125, refLowF: 0, refHighF: 125, polarity: 'high_bad' },

  // ── Cardiometabolic / Lipids & Glycemic ──────────────────────────────────
  hba1c:  { key: 'hba1c',  loinc: '4548-4',  name: 'HbA1c',           shortName: 'HbA1c',  organPanel: 'cardiometabolic', unit: '%',     refLowM: 4.5, refHighM: 5.6, refLowF: 4.5, refHighF: 5.6, polarity: 'high_bad' },
  fpg:    { key: 'fpg',    loinc: '1558-6',  name: 'Fasting Glucose', shortName: 'FPG',    organPanel: 'cardiometabolic', unit: 'mg/dL', refLowM: 70, refHighM: 99, refLowF: 70, refHighF: 99, polarity: 'high_bad' },
  ldl:    { key: 'ldl',    loinc: '13457-7', name: 'LDL-C',           shortName: 'LDL',    organPanel: 'cardiometabolic', unit: 'mg/dL', refLowM: 40, refHighM: 100, refLowF: 40, refHighF: 100, polarity: 'high_bad' },
  tg:     { key: 'tg',     loinc: '2571-8',  name: 'Triglycerides',   shortName: 'TG',     organPanel: 'cardiometabolic', unit: 'mg/dL', refLowM: 40, refHighM: 150, refLowF: 40, refHighF: 150, polarity: 'high_bad' },
  hdl:    { key: 'hdl',    loinc: '2085-9',  name: 'HDL-C',           shortName: 'HDL',    organPanel: 'cardiometabolic', unit: 'mg/dL', refLowM: 40, refHighM: 80, refLowF: 50, refHighF: 90, polarity: 'low_bad' },
  nonhdl: { key: 'nonhdl', loinc: '43396-1', name: 'Non-HDL-C',       shortName: 'Non-HDL',organPanel: 'cardiometabolic', unit: 'mg/dL', refLowM: 60, refHighM: 130, refLowF: 60, refHighF: 130, polarity: 'high_bad' },
  hscrp:  { key: 'hscrp',  loinc: '30522-7', name: 'hs-CRP',          shortName: 'hs-CRP', organPanel: 'cardiometabolic', unit: 'mg/L',  refLowM: 0, refHighM: 2.0, refLowF: 0, refHighF: 2.0, polarity: 'high_bad' },
  uric:   { key: 'uric',   loinc: '3084-1',  name: 'Uric Acid',       shortName: 'Uric',   organPanel: 'cardiometabolic', unit: 'mg/dL', refLowM: 3.5, refHighM: 7.2, refLowF: 2.6, refHighF: 6.0, polarity: 'high_bad' },

  // ── Hematology / CBC ─────────────────────────────────────────────────────
  hgb: { key: 'hgb', loinc: '718-7',  name: 'Hemoglobin', shortName: 'Hgb', organPanel: 'hematology', unit: 'g/dL',     refLowM: 13.5, refHighM: 17.5, refLowF: 12.0, refHighF: 15.5, polarity: 'low_bad' },
  hct: { key: 'hct', loinc: '4544-3', name: 'Hematocrit', shortName: 'Hct', organPanel: 'hematology', unit: '%',        refLowM: 40, refHighM: 52, refLowF: 36, refHighF: 46, polarity: 'low_bad' },
  mcv: { key: 'mcv', loinc: '787-2',  name: 'MCV',        shortName: 'MCV', organPanel: 'hematology', unit: 'fL',       refLowM: 80, refHighM: 100, refLowF: 80, refHighF: 100, polarity: 'both' },
  rdw: { key: 'rdw', loinc: '788-0',  name: 'RDW',        shortName: 'RDW', organPanel: 'hematology', unit: '%',        refLowM: 11.5, refHighM: 14.5, refLowF: 11.5, refHighF: 14.5, polarity: 'high_bad' },
  plt: { key: 'plt', loinc: '777-3',  name: 'Platelets',  shortName: 'Plt', organPanel: 'hematology', unit: 'x10^3/uL', refLowM: 150, refHighM: 400, refLowF: 150, refHighF: 400, polarity: 'low_bad' },
  wbc: { key: 'wbc', loinc: '6690-2', name: 'WBC',        shortName: 'WBC', organPanel: 'hematology', unit: 'x10^3/uL', refLowM: 4.0, refHighM: 10.5, refLowF: 4.0, refHighF: 10.5, polarity: 'both' },

  // ── Vitals ───────────────────────────────────────────────────────────────
  sbp:    { key: 'sbp',    loinc: '8480-6',  name: 'Systolic BP',  shortName: 'SBP', organPanel: 'vitals', unit: 'mmHg',  refLowM: 90, refHighM: 129, refLowF: 90, refHighF: 129, polarity: 'high_bad' },
  dbp:    { key: 'dbp',    loinc: '8462-4',  name: 'Diastolic BP', shortName: 'DBP', organPanel: 'vitals', unit: 'mmHg',  refLowM: 60, refHighM: 79, refLowF: 60, refHighF: 79, polarity: 'high_bad' },
  weight: { key: 'weight', loinc: '29463-7', name: 'Body Weight',  shortName: 'Wt',  organPanel: 'vitals', unit: 'kg',    refLowM: 55, refHighM: 90, refLowF: 45, refHighF: 78, polarity: 'high_bad' },
  bmi:    { key: 'bmi',    loinc: '39156-5', name: 'BMI',          shortName: 'BMI', organPanel: 'vitals', unit: 'kg/m2', refLowM: 18.5, refHighM: 24.9, refLowF: 18.5, refHighF: 24.9, polarity: 'high_bad' },
  hr:     { key: 'hr',     loinc: '8867-4',  name: 'Heart Rate',   shortName: 'HR',  organPanel: 'vitals', unit: 'bpm',   refLowM: 55, refHighM: 95, refLowF: 55, refHighF: 95, polarity: 'both' },
};

// Map canonical LOINC + common Synthea/US Core aliases -> analyte key
export const LOINC_TO_KEY: Record<string, string> = {
  // Canonical Aetheris LOINCs
  '98979-8': 'egfr',
  '2160-0':  'scr',
  '14959-1': 'uacr',
  '3094-0':  'bun',
  '2823-3':  'k',
  '2028-9':  'co2',
  '2951-2':  'na',
  '2075-0':  'cl',
  '17861-6': 'ca',
  '3016-3':  'tsh',
  '3024-7':  'ft4',
  '1742-6':  'alt',
  '1920-8':  'ast',
  '2324-2':  'ggt',
  '6768-6':  'alp',
  '1975-2':  'tbili',
  '1751-7':  'alb',
  '2885-2':  'tprot',
  '33762-6': 'bnp',
  '4548-4':  'hba1c',
  '1558-6':  'fpg',
  '13457-7': 'ldl',
  '2571-8':  'tg',
  '2085-9':  'hdl',
  '43396-1': 'nonhdl',
  '30522-7': 'hscrp',
  '3084-1':  'uric',
  '718-7':   'hgb',
  '4544-3':  'hct',
  '787-2':   'mcv',
  '788-0':   'rdw',
  '777-3':   'plt',
  '6690-2':  'wbc',
  '8480-6':  'sbp',
  '8462-4':  'dbp',
  '29463-7': 'weight',
  '39156-5': 'bmi',
  '8867-4':  'hr',

  // Common Synthea & EHR LOINC aliases so real ~1M phm_edw patients also map seamlessly
  '62238-1': 'egfr',
  '33914-3': 'egfr',
  '48642-3': 'egfr',
  '48643-1': 'egfr',
  '38483-4': 'scr',
  '9318-7':  'uacr',
  '14958-3': 'uacr',
  '6299-2':  'bun',
  '6298-4':  'k',
  '20565-8': 'co2',
  '2947-0':  'na',
  '2069-3':  'cl',
  '49765-1': 'ca',
  '2339-0':  'fpg',
  '2345-7':  'fpg',
  '18262-6': 'ldl',
  '2089-1':  'ldl',
  '30934-4': 'bnp',
  '26515-7': 'plt',
  '21000-5': 'rdw',
  '30428-7': 'mcv',
  '20570-8': 'hct',
};

const INGREDIENT_TO_CLASS: Record<string, string> = {
  ibuprofen: 'NSAID',
  naproxen: 'NSAID',
  meloxicam: 'NSAID',
  celecoxib: 'NSAID',
  diclofenac: 'NSAID',
  ketorolac: 'NSAID',
  losartan: 'ARB',
  valsartan: 'ARB',
  irbesartan: 'ARB',
  olmesartan: 'ARB',
  telmisartan: 'ARB',
  lisinopril: 'ACEI',
  enalapril: 'ACEI',
  ramipril: 'ACEI',
  benazepril: 'ACEI',
  hydrochlorothiazide: 'THIAZIDE',
  hctz: 'THIAZIDE',
  chlorthalidone: 'THIAZIDE',
  furosemide: 'LOOP_DIURETIC',
  torsemide: 'LOOP_DIURETIC',
  bumetanide: 'LOOP_DIURETIC',
  spironolactone: 'MRA',
  eplerenone: 'MRA',
  finerenone: 'MRA',
  metformin: 'BIGUANIDE',
  empagliflozin: 'SGLT2I',
  dapagliflozin: 'SGLT2I',
  canagliflozin: 'SGLT2I',
  semaglutide: 'GLP1RA',
  tirzepatide: 'GLP1RA',
  liraglutide: 'GLP1RA',
  atorvastatin: 'STATIN',
  rosuvastatin: 'STATIN',
  simvastatin: 'STATIN',
  pravastatin: 'STATIN',
  amlodipine: 'CCB',
  nifedipine: 'CCB',
  metoprolol: 'BETA_BLOCKER',
  carvedilol: 'BETA_BLOCKER',
  bisoprolol: 'BETA_BLOCKER',
  aspirin: 'ANTIPLATELET',
  clopidogrel: 'ANTIPLATELET',
  apixaban: 'DOAC',
  rivaroxaban: 'DOAC',
  dabigatran: 'DOAC',
  edoxaban: 'DOAC',
  levothyroxine: 'THYROID_HORMONE',
};

export function normalizeUnit(
  analyteKey: string,
  value: number,
  unit: string,
): { value: number; unit: string } {
  const u = (unit || '').trim().toLowerCase();
  if (analyteKey === 'scr' && (u === 'umol/l' || u === 'µmol/l')) {
    return { value: Math.round((value / 88.4) * 100) / 100, unit: 'mg/dL' };
  }
  if ((analyteKey === 'fpg' || analyteKey === 'glucose') && u === 'mmol/l') {
    return { value: Math.round(value * 18.018 * 10) / 10, unit: 'mg/dL' };
  }
  if ((analyteKey === 'ldl' || analyteKey === 'hdl' || analyteKey === 'nonhdl') && u === 'mmol/l') {
    return { value: Math.round(value * 38.67 * 10) / 10, unit: 'mg/dL' };
  }
  if (analyteKey === 'tg' && u === 'mmol/l') {
    return { value: Math.round(value * 88.57 * 10) / 10, unit: 'mg/dL' };
  }
  if (analyteKey === 'weight' && (u === 'lb' || u === 'lbs' || u === '[lb_av]')) {
    return { value: Math.round(value * 0.453592 * 10) / 10, unit: 'kg' };
  }
  return { value, unit };
}

export function extractIngredient(medName: string): string {
  const cleaned = medName
    .toLowerCase()
    .replace(/\b(otc|oral|tablet|capsule|po|er|xr|sr|mg|mcg|daily|bid|prn)\b/g, ' ')
    .trim();
  const knownKeys = Object.keys(INGREDIENT_TO_CLASS);
  for (const key of knownKeys) {
    if (cleaned.includes(key)) return key;
  }
  return cleaned.split(/\s+/)[0] || medName.toLowerCase();
}

export function classifyDrug(ingredientOrName: string): string {
  const lower = ingredientOrName.trim().toLowerCase();
  if (INGREDIENT_TO_CLASS[lower]) return INGREDIENT_TO_CLASS[lower];
  for (const [k, cls] of Object.entries(INGREDIENT_TO_CLASS)) {
    if (lower.includes(k)) return cls;
  }
  return 'OTHER';
}

export function parseDailyDoseMg(text: string | null | undefined, comments?: string | null): number {
  if (comments) {
    const m = /daily_dose_mg=([0-9]+(?:\.[0-9]+)?)/.exec(comments);
    if (m) return Number(m[1]);
  }
  if (!text) return 0;
  const mgMatch = /([0-9]+(?:\.[0-9]+)?)\s*mg/i.exec(text);
  if (!mgMatch) return 0;
  const base = Number(mgMatch[1]);
  if (/\b(bid|twice|2x)\b/i.test(text)) return base * 2;
  if (/\b(tid|three times|3x)\b/i.test(text)) return base * 3;
  return base;
}

export function refBoundsForSex(
  spec: AnalyteSpec,
  sex: 'M' | 'F',
): { refLow: number; refHigh: number } {
  return sex === 'F'
    ? { refLow: spec.refLowF, refHigh: spec.refHighF }
    : { refLow: spec.refLowM, refHigh: spec.refHighM };
}
