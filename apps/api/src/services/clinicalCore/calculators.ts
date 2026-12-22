// =============================================================================
// Medgnosis × Aetheris — Layer 2A Pure Deterministic Clinical Calculators,
// Longitudinal Velocity Slopes, Silent Drift Detectors & Z_ref Normalization.
// Zero LLM involvement — 100% mathematically reproducible (±0.01 parity).
// =============================================================================

import type { CockpitSilentDrift, CockpitTone } from '@medgnosis/shared';
import {
  PREVENT_COEFFICIENTS,
  type PreventModelVariant,
  type PreventOutcome,
} from './preventCoefficients.js';

const DEFAULT_TIMEPOINT_YEARS = [-2.5, -2.0, -1.5, -1.0, -0.5, 0.0];
const MG_DL_TO_MMOL_L_CHOL = 0.02586;

function roundTo(val: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

/** Half-up rounding matching preventr::round_half_up(). */
function roundHalfUp(val: number, digits: number): number {
  const sign = val < 0 ? -1 : 1;
  const factor = 10 ** digits;
  const scaled = Math.abs(val) * factor + 0.5 + Math.sqrt(Number.EPSILON);
  return (Math.trunc(scaled) / factor) * sign;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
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
  /** Total cholesterol in mg/dL (optional if `nonhdl` is supplied directly). */
  totalCholesterol?: number;
  /** Non-HDL cholesterol in mg/dL (`totalCholesterol - hdl`). */
  nonhdl?: number;
  /** HDL cholesterol in mg/dL. */
  hdl?: number;
  /** eGFR in mL/min/1.73m² (CKD-EPI 2021). */
  egfr?: number;
  /** BMI in kg/m². */
  bmi?: number;
  /** Diabetes mellitus indicator. */
  diabetes?: boolean;
  /** Current cigarette smoking indicator. */
  currentSmoker?: boolean;
  /** Antihypertensive medication use. */
  onBpMeds?: boolean;
  /** Statin use. */
  onStatin?: boolean;
  /** Urine albumin-to-creatinine ratio (mg/g). Optional enhanced PREVENT predictor. */
  uacr?: number | null;
  /** Hemoglobin A1c (%). Optional enhanced PREVENT predictor. */
  hba1c?: number | null;
  /** Social Deprivation Index decile (1–10). Optional enhanced PREVENT predictor. */
  sdiDecile?: number | null;
  /** Explicit PREVENT model variant; auto-selected per Khan et al. / preventr when omitted. */
  model?: PreventModelVariant;
  /** Legacy unused optional fields kept for caller compatibility. */
  hscrp?: number;
  bnp?: number | null;
  hfMult?: number;
}

export interface PreventResult {
  total10: number;
  ascvd10: number;
  hf10: number;
  total30: number;
  ascvd30: number;
  hf30: number;
  model: PreventModelVariant;
  thirtyYearValid: boolean;
}

function selectPreventModel(
  explicit: PreventModelVariant | undefined,
  hasUacr: boolean,
  hasHba1c: boolean,
  hasSdi: boolean,
): PreventModelVariant {
  if (explicit) return explicit;
  const count = (hasUacr ? 1 : 0) + (hasHba1c ? 1 : 0) + (hasSdi ? 1 : 0);
  if (count === 0) return 'base';
  if (count > 1) return 'full';
  if (hasUacr) return 'uacr';
  if (hasHba1c) return 'hba1c';
  return 'sdi';
}

function dot(a: readonly number[], b: readonly number[]): number {
  let acc = 0;
  for (let i = 0; i < a.length; i += 1) {
    acc += a[i] * b[i];
  }
  return acc;
}

/**
 * Published AHA PREVENT 2024 10-year and 30-year cardiovascular risk equations.
 * Reference: Khan SS, Matsushita K, Sang Y, et al. Circulation. 2024;149:430-449,
 * incorporating the 2026-10-14 Circulation erratum (doi:10.1161/CIRCULATIONAHA.123.067626).
 * Coefficients extracted mechanically from martingmayer/preventr R/sysdata.rda.
 */
export function calcPreventCvd(input: PreventInput): PreventResult {
  const ageRaw = clamp(input.age, 30, 79);
  const sbp = clamp(input.sbp, 90, 200);
  const hdlMgDl = clamp(input.hdl ?? 45, 20, 100);
  const nonhdlMgDl =
    input.nonhdl != null
      ? Math.max(30, input.nonhdl)
      : input.totalCholesterol != null
        ? Math.max(30, input.totalCholesterol - hdlMgDl)
        : 130;
  const egfr = clamp(input.egfr ?? 90, 15, 140);
  const bmi = clamp(input.bmi ?? 25, 18.5, 39.9);
  const dm = input.diabetes ? 1 : 0;
  const smoking = input.currentSmoker ? 1 : 0;
  const bpTx = input.onBpMeds ? 1 : 0;
  const statin = input.onStatin ? 1 : 0;

  const hasUacr = input.uacr != null && Number.isFinite(input.uacr) && input.uacr > 0;
  const hasHba1c = input.hba1c != null && Number.isFinite(input.hba1c) && input.hba1c > 0;
  const hasSdi =
    input.sdiDecile != null &&
    Number.isFinite(input.sdiDecile) &&
    input.sdiDecile >= 1 &&
    input.sdiDecile <= 10;

  const model = selectPreventModel(input.model, hasUacr, hasHba1c, hasSdi);

  const uacr = hasUacr ? clamp(input.uacr!, 0.1, 25000) : null;
  const hba1c = hasHba1c ? clamp(input.hba1c!, 4.5, 15.0) : null;
  const sdi = hasSdi ? input.sdiDecile! : null;

  // Exact Khan et al. / preventr centering & piecewise linear splines
  const age = (ageRaw - 55) / 10;
  const ageSquared = age * age;
  const nonHdlC = nonhdlMgDl * MG_DL_TO_MMOL_L_CHOL - 3.5;
  const hdlC = (hdlMgDl * MG_DL_TO_MMOL_L_CHOL - 1.3) / 0.3;
  const sbpLt110 = (Math.min(sbp, 110) - 110) / 20;
  const sbpGte110 = (Math.max(sbp, 110) - 130) / 20;
  const bmiLt30 = (Math.min(bmi, 30) - 25) / 5;
  const bmiGte30 = (Math.max(bmi, 30) - 30) / 5;
  const egfrLt60 = (Math.min(egfr, 60) - 60) / -15;
  const egfrGte60 = (Math.max(egfr, 60) - 90) / -15;

  const buildTerms = (horizon: '10yr' | '30yr'): number[] => {
    const terms: number[] = [age];
    if (horizon === '30yr') terms.push(ageSquared);
    terms.push(
      nonHdlC,
      hdlC,
      sbpLt110,
      sbpGte110,
      dm,
      smoking,
      bmiLt30,
      bmiGte30,
      egfrLt60,
      egfrGte60,
      bpTx,
      statin,
      bpTx * sbpGte110,
      statin * nonHdlC,
      age * nonHdlC,
      age * hdlC,
      age * sbpGte110,
      age * dm,
      age * smoking,
      age * bmiGte30,
      age * egfrLt60,
    );

    if (model === 'sdi' || model === 'full') {
      terms.push(
        sdi != null && sdi >= 4 && sdi <= 6 ? 1 : 0,
        sdi != null && sdi >= 7 && sdi <= 10 ? 1 : 0,
        sdi == null ? 1 : 0,
      );
    }
    if (model === 'uacr' || model === 'full') {
      terms.push(uacr != null ? Math.log(uacr) : 0, uacr == null ? 1 : 0);
    }
    if (model === 'hba1c' || model === 'full') {
      // Order reflects 2026-10-14 Circulation erratum (hba1c_no_dm before hba1c_dm)
      terms.push(
        hba1c != null && dm === 0 ? hba1c - 5.3 : 0,
        hba1c != null && dm === 1 ? hba1c - 5.3 : 0,
        hba1c == null ? 1 : 0,
      );
    }

    terms.push(1); // constant intercept
    return terms;
  };

  const terms10 = buildTerms('10yr');
  const terms30 = buildTerms('30yr');
  const sex = input.sex;

  const evalPct = (horizon: '10yr' | '30yr', outcome: PreventOutcome): number => {
    const coeffs = PREVENT_COEFFICIENTS[model][horizon][sex][outcome];
    const logOdds = dot(coeffs, horizon === '10yr' ? terms10 : terms30);
    const prob = Math.exp(logOdds) / (1 + Math.exp(logOdds));
    // Matches preventr::round_half_up(prob, 3) expressed as percentage (0.1% resolution)
    return roundHalfUp(roundHalfUp(prob, 3) * 100, 1);
  };

  return {
    total10: evalPct('10yr', 'total_cvd'),
    ascvd10: evalPct('10yr', 'ascvd'),
    hf10: evalPct('10yr', 'heart_failure'),
    total30: evalPct('30yr', 'total_cvd'),
    ascvd30: evalPct('30yr', 'ascvd'),
    hf30: evalPct('30yr', 'heart_failure'),
    model,
    thirtyYearValid: input.age >= 30 && input.age <= 59,
  };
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
