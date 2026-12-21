// =============================================================================
// Medgnosis × Aetheris — Layer 2A Pure Deterministic Clinical Calculators,
// Longitudinal Velocity Slopes, Silent Drift Detectors & Z_ref Normalization.
// Zero LLM involvement — 100% mathematically reproducible (±0.01 parity).
// =============================================================================

import type { CockpitSilentDrift, CockpitTone } from '@medgnosis/shared';

const DEFAULT_TIMEPOINT_YEARS = [-2.5, -2.0, -1.5, -1.0, -0.5, 0.0];

function roundTo(val: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

/** 2021 CKD-EPI Creatinine race-free eGFR equation (NEJM 2021; 385:1737-1749). */
export function calcCkdEpi2021(scrMgDl: number, age: number, sex: 'M' | 'F'): number {
  if (scrMgDl <= 0) throw new Error('Serum creatinine must be > 0');
  const isFemale = sex === 'F';
  const kappa = isFemale ? 0.7 : 0.9;
  const alpha = isFemale ? -0.241 : -0.302;
  const sexFactor = isFemale ? 1.012 : 1.0;

  const ratio = scrMgDl / kappa;
  const egfr =
    142.0 *
    Math.min(ratio, 1.0) ** alpha *
    Math.max(ratio, 1.0) ** -1.2 *
    0.9938 ** age *
    sexFactor;
  return roundTo(egfr, 1);
}

/** Cockcroft-Gault Creatinine Clearance (mL/min) for FDA DOAC renal dosing. */
export function calcCockcroftGault(
  scrMgDl: number,
  age: number,
  weightKg: number,
  sex: 'M' | 'F',
): number {
  if (scrMgDl <= 0) throw new Error('Serum creatinine must be > 0');
  let crcl = ((140.0 - age) * weightKg) / (72.0 * scrMgDl);
  if (sex === 'F') crcl *= 0.85;
  return roundTo(crcl, 1);
}

/** FIB-4 Hepatic Fibrosis Index: (Age * AST) / (Platelets * sqrt(ALT)). */
export function calcFib4(age: number, astUL: number, altUL: number, plateletsKUl: number): number {
  if (altUL <= 0 || plateletsKUl <= 0) throw new Error('ALT and Platelets must be > 0');
  return roundTo((age * astUL) / (plateletsKUl * Math.sqrt(altUL)), 2);
}

/** De Ritis Ratio (AST / ALT). <1.0 favors MASLD; >2.0 favors alcoholic injury. */
export function calcDeRitis(astUL: number, altUL: number): number {
  if (altUL <= 0) throw new Error('ALT must be > 0');
  return roundTo(astUL / altUL, 2);
}

/** KDIGO 2024 Chronic Kidney Disease G/A Risk Matrix classification. */
export function calcKdigoStage(
  egfr: number,
  uacr: number | null,
): { g: string; a: string; code: string; risk: string; tone: CockpitTone } {
  const g =
    egfr >= 90 ? 'G1' : egfr >= 60 ? 'G2' : egfr >= 45 ? 'G3a' : egfr >= 30 ? 'G3b' : egfr >= 15 ? 'G4' : 'G5';
  if (uacr == null) {
    // No albuminuria result: never assume A1. Stage on G alone (the A1 column is the floor).
    const gOnly =
      g === 'G4' || g === 'G5'
        ? { risk: 'Very High', tone: 'critical' as const }
        : g === 'G3b'
          ? { risk: 'High Risk', tone: 'critical' as const }
          : g === 'G3a'
            ? { risk: 'Moderate Risk', tone: 'caution' as const }
            : { risk: 'uACR not measured', tone: 'info' as const };
    return { g, a: 'A?', code: `${g}A?`, ...gOnly };
  }
  const a = uacr < 30 ? 'A1' : uacr <= 300 ? 'A2' : 'A3';

  let risk: string;
  let tone: CockpitTone;
  if (g === 'G4' || g === 'G5' || a === 'A3' || (g === 'G3b' && a === 'A2')) {
    risk = 'Very High';
    tone = 'critical';
  } else if ((g === 'G3a' && a === 'A2') || g === 'G3b') {
    risk = 'High Risk';
    tone = 'critical';
  } else if ((g === 'G1' || g === 'G2') && a === 'A1') {
    risk = 'Low Risk';
    tone = 'optimal';
  } else {
    risk = 'Moderate Risk';
    tone = 'caution';
  }

  return { g, a, code: `${g}${a}`, risk, tone };
}

export interface PreventInput {
  age: number;
  sex: 'M' | 'F';
  sbp: number;
  nonhdl?: number;
  hdl?: number;
  egfr?: number;
  uacr?: number;
  hba1c?: number;
  hscrp?: number;
  bmi?: number;
  bnp?: number | null;
  hfMult?: number;
}

/**
 * CKM 10-/30-yr CVD, ASCVD and HF risk APPROXIMATION. This is not the published AHA
 * PREVENT equations (Khan et al., Circulation 2024): the coefficients are heuristic and
 * ASCVD/HF/30-yr are fixed multiples of the total. Replace before any clinical claim (plan A10).
 */
export function calcPreventCvd(input: PreventInput): {
  total10: number;
  ascvd10: number;
  hf10: number;
  total30: number;
} {
  const {
    age,
    sex,
    sbp,
    nonhdl = 130,
    hdl = 45,
    egfr = 75,
    uacr = 12,
    hba1c = 5.5,
    hscrp = 1.5,
    bmi = 25,
    bnp = null,
    hfMult = 1.0,
  } = input;

  const ageOffset = (age - 62) * 0.055;
  const sexOffset = sex === 'F' ? -0.28 : 0.0;
  const sbpTerm = (sbp - 120.0) * 0.0145;
  const nonhdlTerm = (nonhdl - 100.0) * 0.0044;
  const hdlTerm = (45.0 - hdl) * 0.01;
  const egfrTerm = Math.max(0.0, 75.0 - egfr) * 0.0105;
  const uacrTerm = Math.log10(Math.max(10.0, uacr) / 10.0) * 0.19;
  const a1cTerm = Math.max(0.0, hba1c - 5.7) * 0.16;
  const crpTerm = Math.max(0.0, hscrp - 1.5) * 0.045;
  const bmiTerm = Math.max(0.0, bmi - 25.0) * 0.014;
  const bnpTerm = bnp != null && bnp > 250.0 ? 0.36 : 0.0;

  const linear =
    -2.92 +
    ageOffset +
    sexOffset +
    sbpTerm +
    nonhdlTerm +
    hdlTerm +
    egfrTerm +
    uacrTerm +
    a1cTerm +
    crpTerm +
    bmiTerm +
    bnpTerm;

  const total10 = roundTo(100.0 / (1.0 + Math.exp(-linear)), 1);
  const ascvd10 = roundTo(total10 * 0.68, 1);
  const hf10 = roundTo(total10 * 0.43 * hfMult, 1);
  const total30 = roundTo(Math.min(68.0, total10 * 2.48), 1);
  return { total10, ascvd10, hf10, total30 };
}

/** CHA2DS2-VASc Stroke Risk Score for Atrial Fibrillation. */
export function calcCha2ds2Vasc(params: {
  age: number;
  sex: 'M' | 'F';
  chf?: boolean;
  htn?: boolean;
  dm?: boolean;
  strokeTia?: boolean;
  vascular?: boolean;
}): number {
  let score = 0;
  if (params.chf) score += 1;
  if (params.htn) score += 1;
  if (params.age >= 75) score += 2;
  else if (params.age >= 65) score += 1;
  if (params.dm) score += 1;
  if (params.strokeTia) score += 2;
  if (params.vascular) score += 1;
  if (params.sex === 'F') score += 1;
  return score;
}

export function calcAnionGap(na: number, cl: number, co2: number): number {
  return roundTo(na - (cl + co2), 1);
}

export function calcBunCrRatio(bun: number, scr: number): number {
  if (scr <= 0) throw new Error('SCr must be > 0');
  return roundTo(bun / scr, 1);
}

export function calcTgHdlRatio(tg: number, hdl: number): number {
  if (hdl <= 0) throw new Error('HDL must be > 0');
  return roundTo(tg / hdl, 2);
}

/** Ordinary least squares annualized slope (units/year). */
export function computeAnnualSlope(values: number[], years?: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xs =
    years && years.length === n
      ? years
      : n <= DEFAULT_TIMEPOINT_YEARS.length
        ? DEFAULT_TIMEPOINT_YEARS.slice(-n)
        : values.map((_, i) => -((n - 1 - i) * 0.5));
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (values[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  return den > 0 ? roundTo(num / den, 2) : 0;
}

/** Physiological Reference-Deviation Score Z_ref mapping [refLow, refHigh] -> [-1.0, +1.0]. */
export function computeZRef(
  analyteKey: string,
  value: number,
  refLow: number,
  refHigh: number,
): number {
  if (analyteKey === 'uacr') {
    if (value <= 30) return roundTo(-0.8 + (value / 30) * 1.7, 3);
    return roundTo(Math.min(2.55, 1.0 + Math.log10(value / 30) * 1.4), 3);
  }
  if (analyteKey === 'egfr') {
    if (value >= 60) return roundTo(-0.95 + Math.min(1.0, (value - 60) / 45) * 1.8, 3);
    return roundTo(Math.max(-2.55, -1.0 - ((60 - value) / 14) * 1.0), 3);
  }
  if (analyteKey === 'hba1c') {
    if (value <= 5.6) return roundTo(-0.8 + ((value - 4.5) / 1.1) * 1.7, 3);
    return roundTo(Math.min(2.55, 1.0 + (value - 5.6) * 0.72), 3);
  }
  if (analyteKey === 'bnp') {
    if (value <= 125) return roundTo(-0.8 + (value / 125) * 1.7, 3);
    return roundTo(Math.min(2.5, 1.0 + Math.log10(value / 125) * 1.6), 3);
  }
  if (analyteKey === 'tsh') {
    if (value >= 0.4 && value <= 4.5) return roundTo(-0.9 + ((value - 0.4) / 4.1) * 1.8, 3);
    if (value > 4.5) return roundTo(Math.min(2.5, 1.0 + (value - 4.5) * 0.22), 3);
    return -1.5;
  }

  const mid = (refLow + refHigh) / 2;
  const halfSpan = Math.max(0.001, (refHigh - refLow) / 2);
  const raw = (value - mid) / halfSpan;
  return roundTo(Math.max(-2.55, Math.min(2.55, raw)), 3);
}

/** Detect clinically critical intra-reference drifts ignored by static EHR flags. */
export function detectSilentDrifts(seriesMap: Record<string, number[]>): CockpitSilentDrift[] {
  const drifts: CockpitSilentDrift[] = [];

  const mcv = seriesMap['mcv'];
  if (mcv && mcv.length >= 2) {
    const delta = roundTo(mcv[mcv.length - 1] - mcv[0], 1);
    if (delta <= -5.0) {
      drifts.push({
        analyte: 'mcv',
        code: 'SILENT_MICROCYTIC_DRIFT',
        delta,
        detail: `MCV fell ${delta} fL (${mcv[0]} -> ${mcv[mcv.length - 1]}) inside normal reference corridor.`,
      });
    }
  }

  const plt = seriesMap['plt'];
  if (plt && plt.length >= 2 && plt[0] > 0) {
    const pctDrop = roundTo(((plt[plt.length - 1] - plt[0]) / plt[0]) * 100, 1);
    if (pctDrop <= -20.0) {
      drifts.push({
        analyte: 'plt',
        code: 'SILENT_PLATELET_DECLINE',
        delta: pctDrop,
        detail: `Platelets fell ${pctDrop}% (${plt[0]} -> ${plt[plt.length - 1]}) driving FIB-4 fibrosis risk.`,
      });
    }
  }

  const k = seriesMap['k'];
  if (k && k.length >= 2) {
    const delta = roundTo(k[k.length - 1] - k[0], 2);
    if (delta >= 0.5 && k[k.length - 1] >= 4.7) {
      drifts.push({
        analyte: 'k',
        code: 'HYPERKALEMIA_UPWARD_DRIFT',
        delta,
        detail: `Potassium drifted +${delta} mEq/L (${k[0]} -> ${k[k.length - 1]}).`,
      });
    }
  }

  const egfr = seriesMap['egfr'];
  if (egfr && egfr.length >= 2) {
    const slope = computeAnnualSlope(egfr);
    if (slope <= -5.0) {
      drifts.push({
        analyte: 'egfr',
        code: 'RAPID_CKD_PROGRESSION',
        delta: slope,
        detail: `Annualized eGFR slope ${slope} mL/min/yr exceeds KDIGO rapid-progression threshold (<= -5/yr).`,
      });
    }
  }

  return drifts;
}
