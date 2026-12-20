// =============================================================================
// Medgnosis — Epic / Cerner Clinical Flowsheet Catalog & Normalizer
// Maps standard + Synthea LOINC variants onto canonical clinical rows,
// organizes into Cerner iView / Epic Flowsheet bands, combines SBP/DBP into
// a unified Blood Pressure + MAP row, formats numeric precision, computes
// ONC/NIST redundant severity flags (H / L / HH / LL), and filters SDOH noise.
// =============================================================================

export type FlowsheetBandId =
  | 'vitals'
  | 'renal'
  | 'hepatic'
  | 'hematology'
  | 'cardiometabolic'
  | 'urinalysis'
  | 'nursing'
  | 'other';

export type CellSeverity =
  | 'normal'
  | 'high'
  | 'low'
  | 'critical_high'
  | 'critical_low';

export interface FlowsheetBandMeta {
  id: FlowsheetBandId;
  label: string;
  shortLabel: string;
  order: number;
}

export const FLOWSHEET_BANDS: readonly FlowsheetBandMeta[] = [
  { id: 'vitals', label: 'Vital Signs & Hemodynamics', shortLabel: 'Vital Signs', order: 1 },
  { id: 'renal', label: 'Renal & Electrolytes (BMP/CMP)', shortLabel: 'Renal / BMP', order: 2 },
  { id: 'hepatic', label: 'Hepatic Panel (LFTs)', shortLabel: 'Hepatic', order: 3 },
  { id: 'hematology', label: 'Hematology (CBC)', shortLabel: 'CBC', order: 4 },
  { id: 'cardiometabolic', label: 'Cardiometabolic & Endocrine', shortLabel: 'Cardiometabolic', order: 5 },
  { id: 'urinalysis', label: 'Urinalysis (UA)', shortLabel: 'Urinalysis', order: 6 },
  { id: 'nursing', label: 'Nursing Assessments & Scales', shortLabel: 'Nursing Scales', order: 7 },
  { id: 'other', label: 'Other Observations & SDOH', shortLabel: 'Other / SDOH', order: 8 },
] as const;

export interface CanonicalRowDef {
  rowKey: string;
  label: string;
  band: FlowsheetBandId;
  order: number;
  unit: string;
  refText: string;
  low?: number;
  high?: number;
  critLow?: number;
  critHigh?: number;
  decimals: number;
  primaryLoinc: string;
}

const CANONICAL_ROWS: Record<string, CanonicalRowDef> = {
  // ── Vital Signs & Hemodynamics ────────────────────────────────────────────
  'bp-combined': {
    rowKey: 'bp-combined',
    label: 'Blood Pressure',
    band: 'vitals',
    order: 10,
    unit: 'mmHg',
    refText: '<130/80',
    decimals: 0,
    primaryLoinc: '8480-6',
  },
  'bp-map': {
    rowKey: 'bp-map',
    label: 'MAP (Mean Arterial)',
    band: 'vitals',
    order: 12,
    unit: 'mmHg',
    refText: '70–100',
    low: 70,
    high: 100,
    critLow: 65,
    critHigh: 120,
    decimals: 0,
    primaryLoinc: '8478-0',
  },
  hr: {
    rowKey: 'hr',
    label: 'Heart Rate',
    band: 'vitals',
    order: 14,
    unit: 'bpm',
    refText: '60–100',
    low: 60,
    high: 100,
    critLow: 45,
    critHigh: 130,
    decimals: 0,
    primaryLoinc: '8867-4',
  },
  rr: {
    rowKey: 'rr',
    label: 'Respiratory Rate',
    band: 'vitals',
    order: 16,
    unit: '/min',
    refText: '12–20',
    low: 12,
    high: 20,
    critLow: 8,
    critHigh: 28,
    decimals: 0,
    primaryLoinc: '9279-1',
  },
  spo2: {
    rowKey: 'spo2',
    label: 'SpO₂ (Pulse Ox)',
    band: 'vitals',
    order: 18,
    unit: '%',
    refText: '95–100',
    low: 95,
    critLow: 90,
    decimals: 0,
    primaryLoinc: '59408-5',
  },
  temp: {
    rowKey: 'temp',
    label: 'Temperature',
    band: 'vitals',
    order: 20,
    unit: '°C',
    refText: '36.1–37.5',
    low: 36.1,
    high: 37.5,
    critLow: 35.0,
    critHigh: 39.0,
    decimals: 1,
    primaryLoinc: '8310-5',
  },
  weight: {
    rowKey: 'weight',
    label: 'Body Weight',
    band: 'vitals',
    order: 22,
    unit: 'kg',
    refText: '—',
    decimals: 1,
    primaryLoinc: '29463-7',
  },
  bmi: {
    rowKey: 'bmi',
    label: 'BMI',
    band: 'vitals',
    order: 24,
    unit: 'kg/m²',
    refText: '18.5–24.9',
    low: 18.5,
    high: 29.9,
    critHigh: 40,
    decimals: 1,
    primaryLoinc: '39156-5',
  },
  height: {
    rowKey: 'height',
    label: 'Height',
    band: 'vitals',
    order: 26,
    unit: 'cm',
    refText: '—',
    decimals: 1,
    primaryLoinc: '8302-2',
  },
  'dialysis-wt': {
    rowKey: 'dialysis-wt',
    label: 'Dialysis Weight Δ',
    band: 'vitals',
    order: 28,
    unit: 'kg',
    refText: '—',
    decimals: 1,
    primaryLoinc: '74006-8',
  },

  // ── Renal & Electrolytes (BMP/CMP) ────────────────────────────────────────
  na: {
    rowKey: 'na',
    label: 'Sodium (Na⁺)',
    band: 'renal',
    order: 10,
    unit: 'mEq/L',
    refText: '136–145',
    low: 136,
    high: 145,
    critLow: 125,
    critHigh: 155,
    decimals: 0,
    primaryLoinc: '2951-2',
  },
  k: {
    rowKey: 'k',
    label: 'Potassium (K⁺)',
    band: 'renal',
    order: 12,
    unit: 'mEq/L',
    refText: '3.5–5.0',
    low: 3.5,
    high: 5.0,
    critLow: 3.0,
    critHigh: 5.4,
    decimals: 1,
    primaryLoinc: '2823-3',
  },
  cl: {
    rowKey: 'cl',
    label: 'Chloride (Cl⁻)',
    band: 'renal',
    order: 14,
    unit: 'mEq/L',
    refText: '98–107',
    low: 98,
    high: 107,
    critLow: 85,
    critHigh: 118,
    decimals: 0,
    primaryLoinc: '2075-0',
  },
  co2: {
    rowKey: 'co2',
    label: 'CO₂ / Bicarbonate',
    band: 'renal',
    order: 16,
    unit: 'mEq/L',
    refText: '22–29',
    low: 22,
    high: 29,
    critLow: 15,
    critHigh: 38,
    decimals: 0,
    primaryLoinc: '2028-9',
  },
  bun: {
    rowKey: 'bun',
    label: 'BUN',
    band: 'renal',
    order: 18,
    unit: 'mg/dL',
    refText: '7–20',
    low: 7,
    high: 20,
    critHigh: 60,
    decimals: 0,
    primaryLoinc: '3094-0',
  },
  scr: {
    rowKey: 'scr',
    label: 'Serum Creatinine',
    band: 'renal',
    order: 20,
    unit: 'mg/dL',
    refText: '0.7–1.3',
    low: 0.6,
    high: 1.3,
    critHigh: 3.0,
    decimals: 2,
    primaryLoinc: '2160-0',
  },
  egfr: {
    rowKey: 'egfr',
    label: 'eGFR (CKD-EPI)',
    band: 'renal',
    order: 22,
    unit: 'mL/min',
    refText: '≥60',
    low: 60,
    critLow: 30,
    decimals: 0,
    primaryLoinc: '33914-3',
  },
  ca: {
    rowKey: 'ca',
    label: 'Calcium',
    band: 'renal',
    order: 24,
    unit: 'mg/dL',
    refText: '8.5–10.5',
    low: 8.5,
    high: 10.5,
    critLow: 7.0,
    critHigh: 12.0,
    decimals: 1,
    primaryLoinc: '17861-6',
  },
  glucose: {
    rowKey: 'glucose',
    label: 'Glucose',
    band: 'renal',
    order: 26,
    unit: 'mg/dL',
    refText: '70–99',
    low: 70,
    high: 125,
    critLow: 54,
    critHigh: 250,
    decimals: 0,
    primaryLoinc: '2345-7',
  },
  uacr: {
    rowKey: 'uacr',
    label: 'Urine ACR',
    band: 'renal',
    order: 28,
    unit: 'mg/g',
    refText: '<30',
    high: 30,
    critHigh: 300,
    decimals: 0,
    primaryLoinc: '14959-1',
  },

  // ── Hepatic Panel (LFTs) ──────────────────────────────────────────────────
  ast: {
    rowKey: 'ast',
    label: 'AST (SGOT)',
    band: 'hepatic',
    order: 10,
    unit: 'U/L',
    refText: '10–40',
    high: 40,
    critHigh: 120,
    decimals: 0,
    primaryLoinc: '1920-8',
  },
  alt: {
    rowKey: 'alt',
    label: 'ALT (SGPT)',
    band: 'hepatic',
    order: 12,
    unit: 'U/L',
    refText: '7–40',
    high: 40,
    critHigh: 120,
    decimals: 0,
    primaryLoinc: '1742-6',
  },
  alp: {
    rowKey: 'alp',
    label: 'Alkaline Phosphatase',
    band: 'hepatic',
    order: 14,
    unit: 'U/L',
    refText: '44–147',
    low: 44,
    high: 147,
    critHigh: 300,
    decimals: 0,
    primaryLoinc: '6768-6',
  },
  ggt: {
    rowKey: 'ggt',
    label: 'GGT',
    band: 'hepatic',
    order: 16,
    unit: 'U/L',
    refText: '8–61',
    high: 61,
    critHigh: 180,
    decimals: 0,
    primaryLoinc: '2324-2',
  },
  tbili: {
    rowKey: 'tbili',
    label: 'Total Bilirubin',
    band: 'hepatic',
    order: 18,
    unit: 'mg/dL',
    refText: '0.1–1.2',
    high: 1.2,
    critHigh: 3.0,
    decimals: 1,
    primaryLoinc: '1975-2',
  },
  alb: {
    rowKey: 'alb',
    label: 'Albumin',
    band: 'hepatic',
    order: 20,
    unit: 'g/dL',
    refText: '3.5–5.0',
    low: 3.5,
    high: 5.0,
    critLow: 2.5,
    decimals: 1,
    primaryLoinc: '1751-7',
  },
  tprot: {
    rowKey: 'tprot',
    label: 'Total Protein',
    band: 'hepatic',
    order: 22,
    unit: 'g/dL',
    refText: '6.0–8.3',
    low: 6.0,
    high: 8.3,
    decimals: 1,
    primaryLoinc: '2885-2',
  },

  // ── Hematology (CBC) ──────────────────────────────────────────────────────
  wbc: {
    rowKey: 'wbc',
    label: 'WBC',
    band: 'hematology',
    order: 10,
    unit: 'K/µL',
    refText: '4.5–11.0',
    low: 4.5,
    high: 11.0,
    critLow: 2.0,
    critHigh: 20.0,
    decimals: 1,
    primaryLoinc: '6690-2',
  },
  hgb: {
    rowKey: 'hgb',
    label: 'Hemoglobin',
    band: 'hematology',
    order: 12,
    unit: 'g/dL',
    refText: '12.5–17.0',
    low: 12.5,
    high: 17.5,
    critLow: 8.0,
    critHigh: 19.5,
    decimals: 1,
    primaryLoinc: '718-7',
  },
  hct: {
    rowKey: 'hct',
    label: 'Hematocrit',
    band: 'hematology',
    order: 14,
    unit: '%',
    refText: '37–50',
    low: 37,
    high: 50,
    critLow: 24,
    decimals: 1,
    primaryLoinc: '4544-3',
  },
  mcv: {
    rowKey: 'mcv',
    label: 'MCV',
    band: 'hematology',
    order: 16,
    unit: 'fL',
    refText: '80–100',
    low: 80,
    high: 100,
    critLow: 72,
    decimals: 1,
    primaryLoinc: '787-2',
  },
  rdw: {
    rowKey: 'rdw',
    label: 'RDW',
    band: 'hematology',
    order: 18,
    unit: '%',
    refText: '11.5–14.5',
    high: 14.5,
    critHigh: 18.0,
    decimals: 1,
    primaryLoinc: '788-0',
  },
  plt: {
    rowKey: 'plt',
    label: 'Platelets',
    band: 'hematology',
    order: 20,
    unit: 'K/µL',
    refText: '150–400',
    low: 150,
    high: 400,
    critLow: 50,
    critHigh: 750,
    decimals: 0,
    primaryLoinc: '777-3',
  },
  rbc: {
    rowKey: 'rbc',
    label: 'RBC',
    band: 'hematology',
    order: 22,
    unit: 'M/µL',
    refText: '4.2–5.9',
    low: 4.2,
    high: 5.9,
    decimals: 2,
    primaryLoinc: '789-8',
  },

  // ── Cardiometabolic & Endocrine ───────────────────────────────────────────
  hba1c: {
    rowKey: 'hba1c',
    label: 'Hemoglobin A1c',
    band: 'cardiometabolic',
    order: 10,
    unit: '%',
    refText: '<5.7',
    high: 6.4,
    critHigh: 9.0,
    decimals: 1,
    primaryLoinc: '4548-4',
  },
  tchol: {
    rowKey: 'tchol',
    label: 'Total Cholesterol',
    band: 'cardiometabolic',
    order: 12,
    unit: 'mg/dL',
    refText: '<200',
    high: 200,
    critHigh: 280,
    decimals: 0,
    primaryLoinc: '2093-3',
  },
  ldl: {
    rowKey: 'ldl',
    label: 'LDL Cholesterol',
    band: 'cardiometabolic',
    order: 14,
    unit: 'mg/dL',
    refText: '<100',
    high: 100,
    critHigh: 190,
    decimals: 0,
    primaryLoinc: '13457-7',
  },
  hdl: {
    rowKey: 'hdl',
    label: 'HDL Cholesterol',
    band: 'cardiometabolic',
    order: 16,
    unit: 'mg/dL',
    refText: '≥40',
    low: 40,
    critLow: 25,
    decimals: 0,
    primaryLoinc: '2085-9',
  },
  tg: {
    rowKey: 'tg',
    label: 'Triglycerides',
    band: 'cardiometabolic',
    order: 18,
    unit: 'mg/dL',
    refText: '<150',
    high: 150,
    critHigh: 500,
    decimals: 0,
    primaryLoinc: '2571-8',
  },
  nonhdl: {
    rowKey: 'nonhdl',
    label: 'Non-HDL Cholesterol',
    band: 'cardiometabolic',
    order: 20,
    unit: 'mg/dL',
    refText: '<130',
    high: 130,
    critHigh: 220,
    decimals: 0,
    primaryLoinc: '43396-1',
  },
  tsh: {
    rowKey: 'tsh',
    label: 'TSH',
    band: 'cardiometabolic',
    order: 22,
    unit: 'mIU/L',
    refText: '0.4–4.5',
    low: 0.4,
    high: 4.5,
    critLow: 0.1,
    critHigh: 10.0,
    decimals: 2,
    primaryLoinc: '3016-3',
  },
  ft4: {
    rowKey: 'ft4',
    label: 'Free T4',
    band: 'cardiometabolic',
    order: 24,
    unit: 'ng/dL',
    refText: '0.8–1.8',
    low: 0.8,
    high: 1.8,
    critLow: 0.5,
    critHigh: 2.8,
    decimals: 2,
    primaryLoinc: '3024-7',
  },
  bnp: {
    rowKey: 'bnp',
    label: 'NT-proBNP',
    band: 'cardiometabolic',
    order: 26,
    unit: 'pg/mL',
    refText: '<125',
    high: 125,
    critHigh: 450,
    decimals: 0,
    primaryLoinc: '33762-6',
  },
  hscrp: {
    rowKey: 'hscrp',
    label: 'hs-CRP',
    band: 'cardiometabolic',
    order: 28,
    unit: 'mg/L',
    refText: '<1.0',
    high: 3.0,
    critHigh: 10.0,
    decimals: 1,
    primaryLoinc: '30522-7',
  },
  uric: {
    rowKey: 'uric',
    label: 'Uric Acid',
    band: 'cardiometabolic',
    order: 30,
    unit: 'mg/dL',
    refText: '3.5–7.2',
    low: 3.5,
    high: 7.2,
    decimals: 1,
    primaryLoinc: '3084-1',
  },

  // ── Urinalysis (UA) ───────────────────────────────────────────────────────
  'ua-sg': {
    rowKey: 'ua-sg',
    label: 'Urine Specific Gravity',
    band: 'urinalysis',
    order: 10,
    unit: '',
    refText: '1.005–1.030',
    low: 1.005,
    high: 1.03,
    decimals: 3,
    primaryLoinc: '5811-5',
  },
  'ua-ph': {
    rowKey: 'ua-ph',
    label: 'Urine pH',
    band: 'urinalysis',
    order: 12,
    unit: 'pH',
    refText: '5.0–8.0',
    low: 5.0,
    high: 8.0,
    decimals: 1,
    primaryLoinc: '5803-2',
  },
  'ua-prot': {
    rowKey: 'ua-prot',
    label: 'Urine Protein',
    band: 'urinalysis',
    order: 14,
    unit: 'mg/dL',
    refText: 'Neg',
    high: 15,
    critHigh: 100,
    decimals: 0,
    primaryLoinc: '5804-0',
  },
  'ua-glu': {
    rowKey: 'ua-glu',
    label: 'Urine Glucose',
    band: 'urinalysis',
    order: 16,
    unit: 'mg/dL',
    refText: 'Neg',
    high: 15,
    decimals: 0,
    primaryLoinc: '5792-7',
  },
  'ua-ket': {
    rowKey: 'ua-ket',
    label: 'Urine Ketones',
    band: 'urinalysis',
    order: 18,
    unit: 'mg/dL',
    refText: 'Neg',
    high: 5,
    decimals: 0,
    primaryLoinc: '5797-6',
  },
  'ua-leuk': {
    rowKey: 'ua-leuk',
    label: 'Leukocyte Esterase',
    band: 'urinalysis',
    order: 20,
    unit: '',
    refText: 'Neg',
    decimals: 0,
    primaryLoinc: '5799-2',
  },
  'ua-nit': {
    rowKey: 'ua-nit',
    label: 'Urine Nitrite',
    band: 'urinalysis',
    order: 22,
    unit: '',
    refText: 'Neg',
    decimals: 0,
    primaryLoinc: '5802-4',
  },
  'ua-hgb': {
    rowKey: 'ua-hgb',
    label: 'Urine Blood / Hgb',
    band: 'urinalysis',
    order: 24,
    unit: '',
    refText: 'Neg',
    decimals: 0,
    primaryLoinc: '5794-3',
  },

  // ── Nursing Assessments & Risk Scales ─────────────────────────────────────
  pain: {
    rowKey: 'pain',
    label: 'Pain Score (0–10)',
    band: 'nursing',
    order: 10,
    unit: '/10',
    refText: '0–3',
    high: 4,
    critHigh: 7,
    decimals: 0,
    primaryLoinc: '72514-3',
  },
  'morse-score': {
    rowKey: 'morse-score',
    label: 'Morse Fall Scale',
    band: 'nursing',
    order: 12,
    unit: 'pts',
    refText: '<25',
    high: 25,
    critHigh: 45,
    decimals: 0,
    primaryLoinc: '59460-6',
  },
  'morse-level': {
    rowKey: 'morse-level',
    label: 'Fall Risk Level',
    band: 'nursing',
    order: 14,
    unit: '',
    refText: 'Low',
    decimals: 0,
    primaryLoinc: '59461-4',
  },
  phq2: {
    rowKey: 'phq2',
    label: 'PHQ-2 Depression',
    band: 'nursing',
    order: 16,
    unit: 'pts',
    refText: '0–2',
    high: 3,
    decimals: 0,
    primaryLoinc: '55758-7',
  },
  phq9: {
    rowKey: 'phq9',
    label: 'PHQ-9 Depression',
    band: 'nursing',
    order: 18,
    unit: 'pts',
    refText: '0–4',
    high: 10,
    critHigh: 20,
    decimals: 0,
    primaryLoinc: '44261-6',
  },
  gad7: {
    rowKey: 'gad7',
    label: 'GAD-7 Anxiety',
    band: 'nursing',
    order: 20,
    unit: 'pts',
    refText: '0–4',
    high: 10,
    critHigh: 15,
    decimals: 0,
    primaryLoinc: '70274-6',
  },
  dast10: {
    rowKey: 'dast10',
    label: 'DAST-10 Substance',
    band: 'nursing',
    order: 22,
    unit: 'pts',
    refText: '0–2',
    high: 3,
    critHigh: 6,
    decimals: 0,
    primaryLoinc: '82667-7',
  },
  smoking: {
    rowKey: 'smoking',
    label: 'Tobacco Status',
    band: 'nursing',
    order: 24,
    unit: '',
    refText: 'Never',
    decimals: 0,
    primaryLoinc: '72166-2',
  },
};

// Map EVERY standard + Synthea LOINC variant to its canonical row key
const LOINC_TO_CANONICAL: Record<string, string> = {
  // Vitals
  '8478-0': 'bp-map',
  '8867-4': 'hr',
  '9279-1': 'rr',
  '59408-5': 'spo2',
  '2708-6': 'spo2',
  '8310-5': 'temp',
  '29463-7': 'weight',
  '39156-5': 'bmi',
  '8302-2': 'height',
  '74006-8': 'dialysis-wt',

  // Renal / BMP / CMP (standard + Synthea)
  '2951-2': 'na',
  '2947-0': 'na',
  '2823-3': 'k',
  '6298-4': 'k',
  '2075-0': 'cl',
  '2069-3': 'cl',
  '2028-9': 'co2',
  '20565-8': 'co2',
  '3094-0': 'bun',
  '6299-2': 'bun',
  '2160-0': 'scr',
  '38483-4': 'scr',
  '33914-3': 'egfr',
  '98979-8': 'egfr',
  '62238-1': 'egfr',
  '48642-3': 'egfr',
  '17861-6': 'ca',
  '49765-1': 'ca',
  '2345-7': 'glucose',
  '2339-0': 'glucose',
  '1558-6': 'glucose',
  '14959-1': 'uacr',
  '9318-7': 'uacr',

  // Hepatic
  '1920-8': 'ast',
  '1742-6': 'alt',
  '6768-6': 'alp',
  '2324-2': 'ggt',
  '1975-2': 'tbili',
  '1751-7': 'alb',
  '2885-2': 'tprot',

  // CBC
  '6690-2': 'wbc',
  '718-7': 'hgb',
  '4544-3': 'hct',
  '787-2': 'mcv',
  '788-0': 'rdw',
  '777-3': 'plt',
  '32623-1': 'plt',
  '789-8': 'rbc',

  // Cardiometabolic & Endocrine
  '4548-4': 'hba1c',
  '2093-3': 'tchol',
  '13457-7': 'ldl',
  '18262-6': 'ldl',
  '2085-9': 'hdl',
  '2571-8': 'tg',
  '43396-1': 'nonhdl',
  '3016-3': 'tsh',
  '3024-7': 'ft4',
  '33762-6': 'bnp',
  '30522-7': 'hscrp',
  '3084-1': 'uric',

  // Urinalysis
  '5811-5': 'ua-sg',
  '5803-2': 'ua-ph',
  '5804-0': 'ua-prot',
  '20454-5': 'ua-prot',
  '5792-7': 'ua-glu',
  '25428-4': 'ua-glu',
  '5797-6': 'ua-ket',
  '2514-8': 'ua-ket',
  '5799-2': 'ua-leuk',
  '5802-4': 'ua-nit',
  '5794-3': 'ua-hgb',

  // Nursing Scales
  '72514-3': 'pain',
  '59460-6': 'morse-score',
  '59461-4': 'morse-level',
  '55758-7': 'phq2',
  '44261-6': 'phq9',
  '70274-6': 'gad7',
  '82667-7': 'dast10',
  '72166-2': 'smoking',
};

// SDOH / PRAPARE / demographic survey LOINCs (hidden by default; toggleable via "Show SDOH")
const SDOH_LOINCS = new Set([
  '93026-3', '93027-1', '93028-9', '93029-7', '93030-5', '93031-3',
  '93033-9', '93034-7', '93035-4', '93038-8', '82589-3', '76501-6',
  '76437-3', '56051-6', '54899-0', '67875-5', '71802-3', '63586-2',
  '56799-0', '32624-9', '63512-8', '5767-9', '32167-9', '5778-6',
  '34533-0', '5770-3', '20505-4',
]);

export interface RawFlowsheetPoint {
  code: string;
  name: string;
  unit: string | null;
  reference_range: string | null;
  date: string;
  value_numeric: number | string | null;
  value_text: string | null;
  abnormal_flag: string | null;
}

export interface FlowsheetCell {
  display: string;
  numeric: number | null;
  secondaryNote?: string; // e.g., "MAP 107" on BP cells
  severity: CellSeverity;
  flagLabel: '' | 'H' | 'L' | 'HH' | 'LL';
  rawDate: string;
  loinc: string;
  deltaFromPrior?: number | null;
}

export interface FlowsheetRow {
  rowKey: string;
  label: string;
  band: FlowsheetBandId;
  order: number;
  unit: string;
  refText: string;
  primaryLoinc: string;
  low?: number;
  high?: number;
  cells: Map<string, FlowsheetCell>; // colKey -> cell
  abnormalCount: number;
  hasCritical: boolean;
  sparkPoints: Array<{ colKey: string; value: number; severity: CellSeverity }>;
}

export interface FlowsheetColumn {
  colKey: string; // YYYY-MM-DDTHH:MM (rounded to 10-min visit slot or exact minute)
  dateKey: string; // YYYY-MM-DD
  dateLabel: string; // e.g., "Dec 20, 2026"
  shortDate: string; // e.g., "Dec 20"
  yearLabel: string; // e.g., "2026"
  timeLabel: string; // e.g., "09:00"
  epochMs: number;
}

function toNumber(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function formatPrecision(val: number, decimals: number): string {
  if (decimals === 0) return String(Math.round(val));
  const fixed = val.toFixed(decimals);
  // Keep meaningful trailing zero for 2-decimal labs like 1.30, trim ugly .0000
  return fixed;
}

function classifyNumeric(
  val: number,
  def: CanonicalRowDef | undefined,
  rawFlag: string | null,
): { severity: CellSeverity; flagLabel: '' | 'H' | 'L' | 'HH' | 'LL' } {
  if (def) {
    if (def.critHigh !== undefined && val >= def.critHigh) {
      return { severity: 'critical_high', flagLabel: 'HH' };
    }
    if (def.critLow !== undefined && val <= def.critLow) {
      return { severity: 'critical_low', flagLabel: 'LL' };
    }
    if (def.high !== undefined && val > def.high) {
      return { severity: 'high', flagLabel: 'H' };
    }
    if (def.low !== undefined && val < def.low) {
      return { severity: 'low', flagLabel: 'L' };
    }
    return { severity: 'normal', flagLabel: '' };
  }
  const f = (rawFlag ?? '').toUpperCase();
  if (f === 'HH' || f === 'CRITICAL_HIGH') return { severity: 'critical_high', flagLabel: 'HH' };
  if (f === 'LL' || f === 'CRITICAL_LOW') return { severity: 'critical_low', flagLabel: 'LL' };
  if (f === 'H' || f === 'HIGH' || f === 'Y') return { severity: 'high', flagLabel: 'H' };
  if (f === 'L' || f === 'LOW') return { severity: 'low', flagLabel: 'L' };
  return { severity: 'normal', flagLabel: '' };
}

function classifyBp(sbp: number, dbp: number): { severity: CellSeverity; flagLabel: '' | 'H' | 'L' | 'HH' | 'LL' } {
  if (sbp >= 180 || dbp >= 120) return { severity: 'critical_high', flagLabel: 'HH' };
  if (sbp < 90 || dbp < 55) return { severity: 'critical_low', flagLabel: 'LL' };
  if (sbp >= 130 || dbp >= 80) return { severity: 'high', flagLabel: 'H' };
  return { severity: 'normal', flagLabel: '' };
}

function classifyText(
  text: string,
  rowKey: string,
  rawFlag: string | null,
): { severity: CellSeverity; flagLabel: '' | 'H' | 'L' | 'HH' | 'LL' } {
  const lower = text.toLowerCase();
  if (rowKey === 'morse-level') {
    if (lower.includes('high')) return { severity: 'critical_high', flagLabel: 'HH' };
    if (lower.includes('moderate') || lower.includes('medium')) return { severity: 'high', flagLabel: 'H' };
  }
  if (rowKey.startsWith('ua-') && /positive|trace|small|moderate|large|\+/.test(lower)) {
    return { severity: 'high', flagLabel: 'H' };
  }
  if (rawFlag === 'Y') return { severity: 'high', flagLabel: 'H' };
  return { severity: 'normal', flagLabel: '' };
}

function cleanUnit(u: string | null): string {
  if (!u) return '';
  const trimmed = u.trim();
  if (!trimmed || trimmed === '\\N' || trimmed === '\\\\N' || trimmed === '{nominal}' || trimmed === '{#}') {
    return '';
  }
  if (trimmed === 'mm[Hg]') return 'mmHg';
  if (trimmed === '{score}') return 'pts';
  return trimmed;
}

export type FlowsheetGranularity = 'day' | 'time';

/**
 * Bucket timestamps either by calendar day ('day' — outpatient/longitudinal default
 * so same-day vitals + labs align in one dense column) or 15-minute slot ('time' —
 * inpatient/ICU/dialysis Q15m nursing review).
 */
function buildColumnKey(dateStr: string, granularity: FlowsheetGranularity): FlowsheetColumn {
  const dt = new Date(dateStr);
  const valid = !Number.isNaN(dt.getTime());
  const d = valid ? dt : new Date(0);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(Math.floor(d.getUTCMinutes() / 15) * 15).padStart(2, '0');
  const dateKey = `${y}-${m}-${day}`;
  const colKey = granularity === 'day' ? dateKey : `${dateKey}T${hh}:${mm}`;

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const shortDate = `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;

  return {
    colKey,
    dateKey,
    dateLabel: `${shortDate}, ${y}`,
    shortDate,
    yearLabel: String(y),
    timeLabel: `${hh}:${mm}`,
    epochMs: d.getTime(),
  };
}

export interface BuiltFlowsheetModel {
  columns: FlowsheetColumn[]; // sorted newest-first by default
  rows: FlowsheetRow[];
  bandCounts: Record<FlowsheetBandId, { rows: number; abnormals: number; criticals: number }>;
  hiddenSdohCount: number;
}

export function buildClinicalFlowsheet(
  rawPoints: RawFlowsheetPoint[],
  opts: { includeSdoh: boolean; timeframeDays: number | null; granularity?: FlowsheetGranularity },
): BuiltFlowsheetModel {
  const granularity = opts.granularity ?? 'day';
  const colMap = new Map<string, FlowsheetColumn>();
  const rowMap = new Map<string, FlowsheetRow>();

  // Pair SBP & DBP by column key so we synthesize one clean Epic/Cerner Blood Pressure + MAP row
  const bpPairs = new Map<string, { sbp?: number; dbp?: number; date: string }>();
  let hiddenSdohCount = 0;

  // Compute reference cutoff relative to the patient's latest observation (not wall clock,
  // so historical Synthea/2026 charts still filter meaningfully with 30d / 90d / 1Y!)
  let latestEpoch = 0;
  for (const pt of rawPoints) {
    if (pt.code === 'AETHERIS-PROFILE') continue;
    const t = new Date(pt.date).getTime();
    if (Number.isFinite(t) && t > latestEpoch) latestEpoch = t;
  }
  const cutoffMs =
    opts.timeframeDays != null && latestEpoch > 0
      ? latestEpoch - opts.timeframeDays * 86_400_000
      : null;

  for (const pt of rawPoints) {
    if (!pt.code || pt.code === 'AETHERIS-PROFILE') continue;
    const epoch = new Date(pt.date).getTime();
    if (cutoffMs != null && Number.isFinite(epoch) && epoch < cutoffMs) continue;

    const isSdoh = SDOH_LOINCS.has(pt.code) || (pt.name && pt.name.length > 72 && !LOINC_TO_CANONICAL[pt.code]);
    if (isSdoh && !opts.includeSdoh) {
      hiddenSdohCount += 1;
      continue;
    }

    const col = buildColumnKey(pt.date, granularity);
    const existingCol = colMap.get(col.colKey);
    if (!existingCol || col.epochMs > existingCol.epochMs) {
      colMap.set(col.colKey, col);
    }

    const num = toNumber(pt.value_numeric);

    // Capture SBP (8480-6) and DBP (8462-4) for combined Blood Pressure + MAP rows
    if (pt.code === '8480-6' || pt.code === '8462-4') {
      if (num != null) {
        const pair = bpPairs.get(col.colKey) ?? { date: pt.date };
        if (pt.code === '8480-6') pair.sbp = num;
        if (pt.code === '8462-4') pair.dbp = num;
        bpPairs.set(col.colKey, pair);
      }
      continue;
    }

    const canonicalKey = LOINC_TO_CANONICAL[pt.code];
    const def = canonicalKey ? CANONICAL_ROWS[canonicalKey] : undefined;
    const rowKey = def ? def.rowKey : `loinc-${pt.code}`;

    if (!rowMap.has(rowKey)) {
      rowMap.set(rowKey, {
        rowKey,
        label: def ? def.label : pt.name || pt.code,
        band: def ? def.band : isSdoh ? 'other' : 'other',
        order: def ? def.order : 90,
        unit: def ? def.unit : cleanUnit(pt.unit),
        refText: def ? def.refText : pt.reference_range || '—',
        primaryLoinc: pt.code,
        low: def?.low,
        high: def?.high,
        cells: new Map(),
        abnormalCount: 0,
        hasCritical: false,
        sparkPoints: [],
      });
    }

    const row = rowMap.get(rowKey)!;
    const existing = row.cells.get(col.colKey);
    if (existing && new Date(existing.rawDate).getTime() >= epoch) continue;

    let display = '—';
    let severity: CellSeverity = 'normal';
    let flagLabel: '' | 'H' | 'L' | 'HH' | 'LL' = '';

    if (num != null) {
      display = formatPrecision(num, def ? def.decimals : Number.isInteger(num) ? 0 : 1);
      const cls = classifyNumeric(num, def, pt.abnormal_flag);
      severity = cls.severity;
      flagLabel = cls.flagLabel;
    } else if (pt.value_text) {
      display = pt.value_text
        .trim()
        .replace(/\s*\((finding|qualifier value|observable entity|disorder)\)\s*$/i, '');
      const cls = classifyText(display, rowKey, pt.abnormal_flag);
      severity = cls.severity;
      flagLabel = cls.flagLabel;
    }

    row.cells.set(col.colKey, {
      display,
      numeric: num,
      severity,
      flagLabel,
      rawDate: pt.date,
      loinc: pt.code,
    });
  }

  // Synthesize Combined Blood Pressure (Sys/Dia) + MAP rows
  if (bpPairs.size > 0) {
    const bpDef = CANONICAL_ROWS['bp-combined'];
    const bpRow: FlowsheetRow = {
      rowKey: bpDef.rowKey,
      label: bpDef.label,
      band: bpDef.band,
      order: bpDef.order,
      unit: bpDef.unit,
      refText: bpDef.refText,
      primaryLoinc: bpDef.primaryLoinc,
      cells: new Map(),
      abnormalCount: 0,
      hasCritical: false,
      sparkPoints: [],
    };
    const mapDef = CANONICAL_ROWS['bp-map'];
    const mapRow: FlowsheetRow = {
      rowKey: mapDef.rowKey,
      label: mapDef.label,
      band: mapDef.band,
      order: mapDef.order,
      unit: mapDef.unit,
      refText: mapDef.refText,
      primaryLoinc: '8480-6',
      low: mapDef.low,
      high: mapDef.high,
      cells: new Map(),
      abnormalCount: 0,
      hasCritical: false,
      sparkPoints: [],
    };

    for (const [colKey, pair] of bpPairs.entries()) {
      if (pair.sbp != null && pair.dbp != null) {
        const sbp = Math.round(pair.sbp);
        const dbp = Math.round(pair.dbp);
        const mapVal = Math.round((sbp + 2 * dbp) / 3);
        const bpCls = classifyBp(sbp, dbp);
        bpRow.cells.set(colKey, {
          display: `${sbp}/${dbp}`,
          numeric: sbp,
          secondaryNote: `MAP ${mapVal} mmHg`,
          severity: bpCls.severity,
          flagLabel: bpCls.flagLabel,
          rawDate: pair.date,
          loinc: '85354-9',
        });
        const mapCls = classifyNumeric(mapVal, mapDef, null);
        mapRow.cells.set(colKey, {
          display: String(mapVal),
          numeric: mapVal,
          severity: mapCls.severity,
          flagLabel: mapCls.flagLabel,
          rawDate: pair.date,
          loinc: '8478-0',
        });
      }
    }
    if (bpRow.cells.size > 0) {
      rowMap.set(bpRow.rowKey, bpRow);
      rowMap.set(mapRow.rowKey, mapRow);
    }
  }

  // Sort columns newest-first (capped to 28 most recent visit slots for crisp performance)
  const columns = [...colMap.values()]
    .sort((a, b) => b.epochMs - a.epochMs)
    .slice(0, 28);
  const validColKeys = new Set(columns.map((c) => c.colKey));
  const chronoColKeys = [...columns].reverse().map((c) => c.colKey);

  // Finalize per-row stats, deltas vs prior reading, and sparkline series
  const bandCounts: BuiltFlowsheetModel['bandCounts'] = {
    vitals: { rows: 0, abnormals: 0, criticals: 0 },
    renal: { rows: 0, abnormals: 0, criticals: 0 },
    hepatic: { rows: 0, abnormals: 0, criticals: 0 },
    hematology: { rows: 0, abnormals: 0, criticals: 0 },
    cardiometabolic: { rows: 0, abnormals: 0, criticals: 0 },
    urinalysis: { rows: 0, abnormals: 0, criticals: 0 },
    nursing: { rows: 0, abnormals: 0, criticals: 0 },
    other: { rows: 0, abnormals: 0, criticals: 0 },
  };

  const rows: FlowsheetRow[] = [];
  for (const row of rowMap.values()) {
    let hasVisibleCell = false;
    let prevNumeric: number | null = null;
    for (const ck of chronoColKeys) {
      const cell = row.cells.get(ck);
      if (!cell || !validColKeys.has(ck)) continue;
      hasVisibleCell = true;
      if (cell.numeric != null) {
        cell.deltaFromPrior = prevNumeric != null ? +(cell.numeric - prevNumeric).toFixed(2) : null;
        prevNumeric = cell.numeric;
        row.sparkPoints.push({ colKey: ck, value: cell.numeric, severity: cell.severity });
      }
      if (cell.severity !== 'normal') {
        row.abnormalCount += 1;
        if (cell.severity === 'critical_high' || cell.severity === 'critical_low') {
          row.hasCritical = true;
        }
      }
    }
    if (!hasVisibleCell) continue;
    rows.push(row);

    const bc = bandCounts[row.band];
    bc.rows += 1;
    if (row.abnormalCount > 0) bc.abnormals += 1;
    if (row.hasCritical) bc.criticals += 1;
  }

  const bandOrderMap = new Map(FLOWSHEET_BANDS.map((b) => [b.id, b.order]));
  rows.sort((a, b) => {
    const bo = (bandOrderMap.get(a.band) ?? 99) - (bandOrderMap.get(b.band) ?? 99);
    if (bo !== 0) return bo;
    if (a.order !== b.order) return a.order - b.order;
    return a.label.localeCompare(b.label);
  });

  return { columns, rows, bandCounts, hiddenSdohCount };
}
