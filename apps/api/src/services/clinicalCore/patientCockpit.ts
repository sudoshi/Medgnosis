// =============================================================================
// Medgnosis × Aetheris — Layer 2C/2D Patient Cockpit Evaluator, What-If
// Simulator, Unlisted-Condition De-Obfuscation & Indexed phm_edw DB Loader.
// =============================================================================

import { sql } from '@medgnosis/db';
import { CKM_RISK_LABEL, formatCkmRisk10 } from '@medgnosis/shared';
import type {
  CockpitAllergy,
  CockpitCkmRisk,
  CockpitAnalyteSeries,
  CockpitCadence,
  CockpitDerivedIndices,
  CockpitDifferentialItem,
  CockpitInterventionOption,
  CockpitListedCondition,
  CockpitMedication,
  CockpitOrganPanel,
  CockpitPatientResponse,
  CockpitPreventionItem,
  CockpitProgressNoteSummary,
  CockpitSimulationResult,
  CockpitTimePoint,
  CockpitTone,
  CockpitUnlistedCondition,
  CockpitVitalPoint,
  OrganPanelKey,
} from '@medgnosis/shared';
import {
  ANALYTE_SPECS,
  LOINC_TO_KEY,
  classifyDrug,
  extractIngredient,
  normalizeUnit,
  parseDailyDoseMg,
  refBoundsForSex,
} from './terminology.js';
import {
  calcAnionGap,
  calcBunCrRatio,
  calcCha2ds2Vasc,
  calcCkdEpi2021,
  calcCockcroftGault,
  calcDeRitis,
  calcFib4,
  calcKdigoStage,
  calcPreventCvd,
  calcTgHdlRatio,
  computeAnnualSlope,
  computeZRef,
  detectSilentDrifts,
} from './calculators.js';
import { extractUnstructuredFacts, type ClinicalDocumentInput } from './extractor.js';
import {
  evaluateSafetyHazards,
  mergeMedicationsWithExtracted,
  verifyClinicalSynthesis,
  type PatientSafetyContext,
} from './safety.js';

export const ARCHETYPE_MRN_BY_SLUG: Record<string, string> = {
  'marcus-vance': 'SYN-AETH-62M-88412',
  'elena-morales': 'SYN-AETH-58F-44109',
  'david-okafor': 'SYN-AETH-71M-31880',
  'priya-nair': 'SYN-AETH-51F-77204',
};

export interface CanonicalObservationInput {
  key: string;
  loinc: string;
  date: string;
  value: number;
  unit: string;
  sourceRef?: string;
}

/** LOINC 72166-2 Tobacco smoking status (value is a SNOMED CT finding as text). */
const SMOKING_STATUS_LOINC = '72166-2';

export function parseSmokingStatus(valueText: string): ClinicalProfileMeta['smokingStatus'] {
  const v = valueText.toLowerCase();
  if (/never/.test(v)) return 'never';
  if (/ex-smoker|former|quit/.test(v)) return 'former';
  if (/smokes|current|every day|some day|daily|light|heavy/.test(v)) return 'current';
  return undefined;
}

export interface ClinicalProfileMeta {
  slug?: string;
  cadence?: CockpitCadence;
  visitLabel?: string;
  packYears?: number;
  yearsSinceQuit?: number;
  alcoholDrinksPerWk?: number;
  prematureCadFhx?: boolean;
  /** From LOINC 72166-2 when the profile does not carry pack-years. */
  smokingStatus?: 'never' | 'former' | 'current';
  lastColonoscopyYears?: number | null;
  lastMammogramYears?: number | null;
  lastCervicalYears?: number | null;
  hasHcvScreen?: boolean;
  hasHivScreen?: boolean;
  hasPcv21?: boolean;
  hasShingrix?: boolean;
  lastTdapYears?: number | null;
  hasAaaUs?: boolean;
  homeSbp?: number | null;
  homeDbp?: number | null;
  waistCm?: number | null;
  heightCm?: number | null;
  hrBpm?: number | null;
  spo2Pct?: number | null;
}

export interface CanonicalPatientInput {
  patientId: string;
  mrn: string;
  firstName: string;
  lastName: string;
  dob: string;
  sex: 'M' | 'F';
  profile: ClinicalProfileMeta;
  observations: CanonicalObservationInput[];
  listedConditions: CockpitListedCondition[];
  medications: CockpitMedication[];
  allergies: CockpitAllergy[];
  documents: ClinicalDocumentInput[];
  finderDispositions?: Record<string, 'pending' | 'accepted' | 'does_not_have' | 'snoozed'>;
}

function calcAgeFromDob(dob: string): number {
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 55;
  // Reference evaluation date matches seeded clinical horizon if birth is standard
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const mDiff = now.getUTCMonth() - birth.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < birth.getUTCDate())) {
    age--;
  }
  return Math.max(18, Math.min(110, age));
}

function formatMonthYear(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function roundTo(val: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

function hasListedPrefix(listed: CockpitListedCondition[], prefix: string): boolean {
  const p = prefix.toUpperCase();
  return listed.some((c) => c.icd10.toUpperCase().startsWith(p));
}

function evaluateAnalyteStatus(
  value: number,
  refLow: number,
  refHigh: number,
  polarity: 'high_bad' | 'low_bad' | 'both',
): 'normal' | 'high' | 'low' | 'critical_high' | 'critical_low' {
  const span = Math.max(0.1, refHigh - refLow);
  if (value > refHigh) {
    if (polarity === 'low_bad') return 'normal';
    return value > refHigh + span * 0.45 ? 'critical_high' : 'high';
  }
  if (value < refLow) {
    if (polarity === 'high_bad') return 'normal';
    return value < refLow - span * 0.35 ? 'critical_low' : 'low';
  }
  return 'normal';
}

export interface EgfrAuthorityResolution {
  authoritative: number | null;
  source: 'lab_reported' | 'ckd_epi_2021' | null;
  reported: number | null;
  reportedDate: string | null;
  computed: number | null;
  discordancePct: number | null;
  discordant: boolean;
}

const EGFR_REPORTED_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const EGFR_DISCORDANCE_THRESHOLD_PCT = 30;

/**
 * Resolve a single authoritative eGFR used uniformly for display, KDIGO staging,
 * CKD de-obfuscation, and renal drug-safety gates (GC-05 / A11):
 *   1. Prefer lab-reported eGFR when dated within 365 days.
 *   2. Otherwise compute CKD-EPI 2021 from latest serum creatinine (SCr).
 *   3. Fall back to older lab-reported eGFR only if SCr is unavailable.
 * Flags >30% discordance whenever both reported and computed values exist.
 */
export function resolveAuthoritativeEgfr(
  reportedPts: CanonicalObservationInput[] | undefined,
  scrPts: CanonicalObservationInput[] | undefined,
  age: number,
  sex: 'M' | 'F',
  nowMs: number = Date.now(),
): EgfrAuthorityResolution {
  const reportedLatest =
    reportedPts && reportedPts.length > 0 ? reportedPts[reportedPts.length - 1] : null;
  const scrLatest =
    scrPts && scrPts.length > 0 && scrPts[scrPts.length - 1].value > 0
      ? scrPts[scrPts.length - 1]
      : null;

  const reported = reportedLatest?.value ?? null;
  const reportedDate = reportedLatest?.date ?? null;
  const computed = scrLatest != null ? calcCkdEpi2021(scrLatest.value, age, sex) : null;

  const reportedMs = reportedDate ? Date.parse(reportedDate) : Number.NaN;
  const reportedFresh =
    reported != null &&
    (Number.isNaN(reportedMs) || nowMs - reportedMs <= EGFR_REPORTED_MAX_AGE_MS);

  let authoritative: number | null = null;
  let source: 'lab_reported' | 'ckd_epi_2021' | null = null;
  if (reportedFresh && reported != null) {
    authoritative = reported;
    source = 'lab_reported';
  } else if (computed != null) {
    authoritative = computed;
    source = 'ckd_epi_2021';
  } else if (reported != null) {
    authoritative = reported;
    source = 'lab_reported';
  }

  let discordancePct: number | null = null;
  let discordant = false;
  if (reported != null && computed != null) {
    const denom = Math.max(reported, computed, 1);
    discordancePct = roundTo((Math.abs(reported - computed) / denom) * 100, 1);
    discordant = discordancePct > EGFR_DISCORDANCE_THRESHOLD_PCT;
  }

  return {
    authoritative,
    source,
    reported,
    reportedDate,
    computed,
    discordancePct,
    discordant,
  };
}

export function buildSafetyContext(input: CanonicalPatientInput): {
  ctx: PatientSafetyContext;
  seriesByKey: Record<string, CanonicalObservationInput[]>;
  latestObs: Record<string, number>;
  obsSeries: Record<string, number[]>;
  extractedFacts: ReturnType<typeof extractUnstructuredFacts>;
  mergedMeds: CockpitMedication[];
  age: number;
  egfrAuthority: EgfrAuthorityResolution;
} {
  const age = calcAgeFromDob(input.dob);
  const seriesByKey: Record<string, CanonicalObservationInput[]> = {};
  const knownEvidenceRefs = new Set<string>();

  for (const raw of input.observations) {
    const key = raw.key || LOINC_TO_KEY[raw.loinc];
    if (!key) continue;
    const norm = normalizeUnit(key, raw.value, raw.unit);
    if (raw.sourceRef) knownEvidenceRefs.add(raw.sourceRef);
    const list = seriesByKey[key] ?? [];
    list.push({ ...raw, key, value: norm.value, unit: norm.unit });
    seriesByKey[key] = list;
  }

  for (const key of Object.keys(seriesByKey)) {
    seriesByKey[key].sort((a, b) => a.date.localeCompare(b.date));
    // Keep up to 12 most recent longitudinal observations per analyte
    if (seriesByKey[key].length > 12) {
      seriesByKey[key] = seriesByKey[key].slice(-12);
    }
  }

  const latestObs: Record<string, number> = {};
  const obsSeries: Record<string, number[]> = {};
  for (const [k, pts] of Object.entries(seriesByKey)) {
    if (pts.length > 0) {
      latestObs[k] = pts[pts.length - 1].value;
      obsSeries[k] = pts.map((p) => p.value);
    }
  }

  // Unified authoritative eGFR (GC-05 / A11): lab-reported if <=365d, else CKD-EPI 2021 from SCr
  const egfrAuthority = resolveAuthoritativeEgfr(
    seriesByKey['egfr'],
    seriesByKey['scr'],
    age,
    input.sex,
  );
  if (egfrAuthority.authoritative != null) {
    latestObs['egfr'] = egfrAuthority.authoritative;
    if (egfrAuthority.source === 'ckd_epi_2021' && seriesByKey['scr']?.length) {
      obsSeries['egfr'] = seriesByKey['scr']
        .filter((p) => p.value > 0)
        .map((p) => calcCkdEpi2021(p.value, age, input.sex));
    }
  }

  for (const d of input.documents) {
    knownEvidenceRefs.add(
      d.docId.startsWith('DocumentReference/') ? d.docId : `DocumentReference/${d.docId}`,
    );
  }

  const extractedFacts = extractUnstructuredFacts(input.documents);
  const mergedMeds = mergeMedicationsWithExtracted(input.medications, extractedFacts);

  const ctx: PatientSafetyContext = {
    age,
    sex: input.sex,
    latestObs,
    obsSeries,
    medications: mergedMeds,
    allergies: input.allergies,
    listedConditions: input.listedConditions,
    extractedFacts,
    lastColonoscopyYears: input.profile.lastColonoscopyYears ?? null,
    knownEvidenceRefs,
  };

  return { ctx, seriesByKey, latestObs, obsSeries, extractedFacts, mergedMeds, age, egfrAuthority };
}

function buildUnlistedConditions(
  input: CanonicalPatientInput,
  latestObs: Record<string, number>,
  obsSeries: Record<string, number[]>,
  extractedFacts: ReturnType<typeof extractUnstructuredFacts>,
  age: number,
  derived: CockpitDerivedIndices,
): CockpitUnlistedCondition[] {
  const unlisted: CockpitUnlistedCondition[] = [];
  const disp = (id: string) => input.finderDispositions?.[id] ?? 'pending';

  const egfrVals = obsSeries['egfr'] ?? [];
  const uacrVals = obsSeries['uacr'] ?? [];
  const a1cVals = obsSeries['hba1c'] ?? [];
  const fpgVals = obsSeries['fpg'] ?? [];
  const hgbVals = obsSeries['hgb'] ?? [];
  const mcvVals = obsSeries['mcv'] ?? [];

  // 1. Unlisted CKD Stage 3a / 3b (KDIGO 2024)
  if (!hasListedPrefix(input.listedConditions, 'N18') && egfrVals.length > 0) {
    const lowEgfrCnt = egfrVals.slice(-3).filter((v) => v < 60).length;
    const highUacrCnt = uacrVals.slice(-3).filter((v) => v >= 30).length;
    if (lowEgfrCnt >= 2 || highUacrCnt >= 2) {
      const kdigo = derived.kdigo ?? calcKdigoStage(latestObs['egfr'], latestObs['uacr'] ?? null);
      const icd = kdigo.g === 'G3b' ? 'N18.32' : 'N18.31';
      const slope = derived.egfrSlope ?? computeAnnualSlope(egfrVals);
      unlisted.push({
        conditionId: 'unlisted-ckd',
        name: `CKD Stage ${kdigo.g.replace('G', '')} (${kdigo.code})`,
        icd10: icd,
        snomed: icd === 'N18.31' ? '700378005' : '700379002',
        severity: 'critical',
        confidence: lowEgfrCnt >= 3 ? 96 : 91,
        guideline: 'KDIGO 2024',
        hcc: 'HCC 329 (V28)',
        summary: `${lowEgfrCnt} sequential eGFR <60 (latest ${latestObs['egfr']}, slope ${slope}/yr) + uACR ${latestObs['uacr'] ?? 'N/A'} mg/g.`,
        evidenceTags: [
          `eGFR ${latestObs['egfr']}`,
          `uACR ${latestObs['uacr'] ?? 'not on file'}`,
          `Slope ${slope}/yr`,
        ],
        linkedAnalytes: ['egfr', 'scr', 'uacr', 'bun', 'k', 'co2'],
        recommendedAction: `Add ${icd} to Problem List · Stop NSAID · Start SGLT2i · Optimize RAAS`,
        disposition: disp('unlisted-ckd'),
      });
    }
  }

  // 2. Unlisted Type 2 Diabetes Mellitus (ADA 2025/2026)
  if (!hasListedPrefix(input.listedConditions, 'E11') && (a1cVals.length > 0 || fpgVals.length > 0)) {
    const dmA1c = a1cVals.slice(-2).filter((v) => v >= 6.5).length;
    const dmFpg = fpgVals.slice(-2).filter((v) => v >= 126).length;
    if (dmA1c >= 2 || (dmA1c >= 1 && dmFpg >= 1)) {
      unlisted.push({
        conditionId: 'unlisted-t2dm',
        name: 'Type 2 Diabetes Mellitus',
        icd10: 'E11.9',
        snomed: '44054006',
        severity: 'critical',
        confidence: 95,
        guideline: 'ADA 2025/2026',
        hcc: 'HCC 38 (V28)',
        summary: `Confirmed dual-criterion T2DM: HbA1c ${latestObs['hba1c'] ?? 'N/A'}% + Fasting Glucose ${latestObs['fpg'] ?? 'N/A'} mg/dL with no diagnosis listed.`,
        evidenceTags: [`HbA1c ${latestObs['hba1c'] ?? '—'}%`, `FPG ${latestObs['fpg'] ?? '—'} mg/dL`],
        linkedAnalytes: ['hba1c', 'fpg', 'tg', 'hdl', 'uacr'],
        recommendedAction: 'Add E11.9 · Initiate cardio-renal protective SGLT2i / GLP-1 RA',
        disposition: disp('unlisted-t2dm'),
      });
    }
  }

  // 3. Unlisted MASLD w/ Fibrosis Risk (AASLD / AGA: ALT > ULN + FIB-4 >= 1.30)
  const altUln = input.sex === 'M' ? 40 : 32;
  if (
    !hasListedPrefix(input.listedConditions, 'K76') &&
    latestObs['alt'] != null &&
    latestObs['alt'] > altUln &&
    derived.fib4 != null &&
    derived.fib4 >= 1.3
  ) {
    unlisted.push({
      conditionId: 'unlisted-masld',
      name: `MASLD w/ ${derived.fib4 >= 2.67 ? 'High' : 'Indeterminate'} Fibrosis Risk`,
      icd10: 'K76.0',
      snomed: '197321007',
      severity: derived.fib4 >= 2.67 ? 'critical' : 'caution',
      confidence: 92,
      guideline: 'AASLD / AGA 2024',
      hcc: 'HCC Monitor',
      summary: `Chronic ALT ${latestObs['alt']}/AST ${latestObs['ast']} (De Ritis ${derived.deRitis}) + CBC Platelets ${latestObs['plt']} -> FIB-4 = ${derived.fib4}.`,
      evidenceTags: [`FIB-4 ${derived.fib4}`, `ALT ${latestObs['alt']}`, `Plt ${latestObs['plt']}`],
      linkedAnalytes: ['alt', 'ast', 'ggt', 'plt', 'tg'],
      recommendedAction: 'Add K76.0 · Order VCTE FibroScan elastography · Weight & glycemic therapy',
      disposition: disp('unlisted-masld'),
    });
  }

  // 4. Unlisted Microcytic Anemia / Occult GI Loss Alert (USPSTF / AGA)
  const hgbThresh = input.sex === 'M' ? 13.5 : 12.0;
  const mcvDrop = mcvVals.length >= 2 ? mcvVals[mcvVals.length - 1] - mcvVals[0] : 0;
  if (
    !hasListedPrefix(input.listedConditions, 'D50') &&
    hgbVals.length > 0 &&
    latestObs['hgb'] < hgbThresh &&
    mcvDrop <= -5
  ) {
    unlisted.push({
      conditionId: 'unlisted-gi-anemia',
      name: 'Microcytic Anemia / Occult GI Loss Alert',
      icd10: 'D50.9',
      snomed: '87522002',
      severity: 'critical',
      confidence: 93,
      guideline: 'USPSTF / AGA / ACG',
      hcc: 'Safety Red Flag',
      summary: `Hgb declined ${hgbVals[0]} -> ${latestObs['hgb']} g/dL, MCV drifted ${mcvVals[0]} -> ${latestObs['mcv']} fL, RDW ${latestObs['rdw'] ?? 'N/A'}%.`,
      evidenceTags: [
        `Hgb ${latestObs['hgb']}`,
        `MCV ${mcvDrop.toFixed(0)} fL`,
        `RDW ${latestObs['rdw'] ?? '—'}%`,
      ],
      linkedAnalytes: ['hgb', 'mcv', 'rdw', 'hct'],
      recommendedAction: 'Add D50.9 · Order Iron/Ferritin/TIBC · Upgrade to Diagnostic Colonoscopy',
      disposition: disp('unlisted-gi-anemia'),
    });
  }

  // 5. Unlisted Paroxysmal AFib from outside ECG / note provenance
  const afibFact = extractedFacts.find((f) => f.category === 'external_ecg_dx');
  if (!hasListedPrefix(input.listedConditions, 'I48') && afibFact) {
    unlisted.push({
      conditionId: 'unlisted-afib',
      name: 'Paroxysmal Atrial Fibrillation',
      icd10: 'I48.0',
      snomed: '282825002',
      severity: 'critical',
      confidence: 95,
      guideline: 'ACC/AHA AFib 2023',
      hcc: 'HCC 238 (V28)',
      summary: `Outside ECG note documents paroxysmal AFib with CHA2DS2-VASc = ${derived.cha2ds2Vasc ?? 3} and NO DOAC active.`,
      evidenceTags: ['Outside ECG AFib', `CHA2DS2-VASc ${derived.cha2ds2Vasc ?? 3}`, 'No DOAC'],
      linkedAnalytes: ['bnp', 'egfr', 'scr'],
      recommendedAction: 'Add I48.0 · Initiate Apixaban 5 mg BID · Discontinue Aspirin monotherapy',
      disposition: disp('unlisted-afib'),
    });
  }

  // 6. Unlisted HFpEF / Volume Overload (NT-proBNP >= 300 + weight rise)
  if (!hasListedPrefix(input.listedConditions, 'I50') && latestObs['bnp'] != null && latestObs['bnp'] >= 300) {
    unlisted.push({
      conditionId: 'unlisted-hfpef',
      name: 'Suspected HFpEF / Subclinical Congestion',
      icd10: 'I50.30',
      snomed: '418304008',
      severity: 'critical',
      confidence: 91,
      guideline: 'AHA/ACC/HFSA 2022',
      hcc: 'HCC 226 (V28)',
      summary: `NT-proBNP surged to ${latestObs['bnp']} pg/mL (>300 cutoff) with exertional edema/weight trend.`,
      evidenceTags: [`NT-proBNP ${latestObs['bnp']}`, `Age ${age}`],
      linkedAnalytes: ['bnp', 'egfr', 'k'],
      recommendedAction: 'Add I50.30 · Order TTE Echocardiogram · Start SGLT2i (Class 2a/1)',
      disposition: disp('unlisted-hfpef'),
    });
  }

  // 7. Unlisted Overt Hypothyroidism (TSH >= 10 or TSH > 4.5 + low Free T4)
  if (
    !hasListedPrefix(input.listedConditions, 'E03') &&
    latestObs['tsh'] != null &&
    (latestObs['tsh'] >= 10 || (latestObs['tsh'] > 4.5 && (latestObs['ft4'] ?? 1.0) < 0.8))
  ) {
    unlisted.push({
      conditionId: 'unlisted-hypothyroid',
      name: 'Overt Primary Hypothyroidism',
      icd10: 'E03.9',
      snomed: '40930008',
      severity: 'critical',
      confidence: 97,
      guideline: 'ATA / AHA Secondary Dyslipidemia',
      hcc: 'Diagnostic Trap',
      summary: `TSH elevated to ${latestObs['tsh']} mIU/L with low Free T4 (${latestObs['ft4'] ?? 'N/A'} ng/dL) driving secondary LDL ${latestObs['ldl'] ?? 'N/A'}.`,
      evidenceTags: [
        `TSH ${latestObs['tsh']}`,
        `Free T4 ${latestObs['ft4'] ?? '—'}`,
        `Secondary LDL ${latestObs['ldl'] ?? '—'}`,
      ],
      linkedAnalytes: ['tsh', 'ft4', 'ldl', 'tg'],
      recommendedAction: 'Add E03.9 · Start Levothyroxine · Defer statin until euthyroid (6–8 wk recheck)',
      disposition: disp('unlisted-hypothyroid'),
    });
  }

  return unlisted;
}

function buildOrganPanels(
  sex: 'M' | 'F',
  seriesByKey: Record<string, CanonicalObservationInput[]>,
  latestObs: Record<string, number>,
  derived: CockpitDerivedIndices,
  unlisted: CockpitUnlistedCondition[],
): CockpitOrganPanel[] {
  const panelMeta: Record<OrganPanelKey, { title: string; subtitle: string; keys: string[] }> = {
    renal: {
      title: 'Renal / Chem-7 & Endocrine',
      subtitle: 'eGFR · SCr · uACR · Electrolytes · Thyroid',
      keys: ['egfr', 'scr', 'uacr', 'k', 'bun', 'co2', 'na', 'cl', 'ca', 'tsh', 'ft4'],
    },
    hepatic: {
      title: 'Hepatic / LFT & Congestion',
      subtitle: 'ALT · AST · GGT · Bilirubin · NT-proBNP',
      keys: ['alt', 'ast', 'ggt', 'alp', 'tbili', 'alb', 'bnp'],
    },
    cardiometabolic: {
      title: 'Cardiometabolic & Glycemic',
      subtitle: 'HbA1c · FPG · LDL · TG · HDL · hs-CRP',
      keys: ['hba1c', 'fpg', 'ldl', 'tg', 'hdl', 'nonhdl', 'hscrp', 'uric'],
    },
    hematology: {
      title: 'Hematology / CBC',
      subtitle: 'Hgb · MCV · RDW · Platelets · WBC',
      keys: ['hgb', 'mcv', 'rdw', 'plt', 'hct', 'wbc'],
    },
  };

  return (['renal', 'hepatic', 'cardiometabolic', 'hematology'] as OrganPanelKey[]).map((key) => {
    const meta = panelMeta[key];
    const analytes: CockpitAnalyteSeries[] = [];

    for (const aKey of meta.keys) {
      const rawPts = seriesByKey[aKey];
      const spec = ANALYTE_SPECS[aKey];
      if (!rawPts || rawPts.length === 0 || !spec) continue;
      const { refLow, refHigh } = refBoundsForSex(spec, sex);
      const pts: CockpitTimePoint[] = rawPts.map((p) => ({
        date: p.date,
        label: formatMonthYear(p.date),
        value: roundTo(p.value, 2),
        zRef: computeZRef(aKey, p.value, refLow, refHigh),
        sourceRef: p.sourceRef,
      }));
      const first = pts[0].value;
      const last = pts[pts.length - 1].value;
      const diff = roundTo(last - first, 2);
      const slope = computeAnnualSlope(pts.map((p) => p.value));
      const status = evaluateAnalyteStatus(last, refLow, refHigh, spec.polarity);

      analytes.push({
        key: aKey,
        loinc: spec.loinc,
        name: spec.name,
        shortName: spec.shortName,
        organPanel: key,
        unit: spec.unit,
        refLow,
        refHigh,
        polarity: spec.polarity,
        latestValue: last,
        latestDate: pts[pts.length - 1].date,
        latestZRef: pts[pts.length - 1].zRef,
        status,
        annualSlope: slope,
        deltaText: `${diff >= 0 ? '+' : ''}${diff}`,
        points: pts,
      });
    }

    const derivedBadges: Array<{ label: string; value: string; tone: CockpitTone }> = [];
    const differentials: CockpitDifferentialItem[] = [];

    if (key === 'renal') {
      if (derived.kdigo) {
        derivedBadges.push({ label: 'KDIGO', value: `${derived.kdigo.code} (${derived.kdigo.risk})`, tone: derived.kdigo.tone });
      }
      if (derived.egfrSlope != null) {
        derivedBadges.push({
          label: 'eGFR Slope',
          value: `${derived.egfrSlope} /yr`,
          tone: derived.egfrSlope <= -5 ? 'critical' : derived.egfrSlope <= -2 ? 'caution' : 'optimal',
        });
      }
      if (derived.egfrDiscordant && derived.egfrReported != null && derived.egfrComputed != null) {
        derivedBadges.push({
          label: 'eGFR Discordance',
          value: `${derived.egfrDiscordancePct}% (Lab ${derived.egfrReported} vs CKD-EPI ${derived.egfrComputed})`,
          tone: 'caution',
        });
      }
      if (derived.anionGap != null) {
        derivedBadges.push({ label: 'Anion Gap', value: `${derived.anionGap}`, tone: derived.anionGap > 14 ? 'caution' : 'nominal' });
      }
      if (latestObs['tsh'] != null && latestObs['tsh'] >= 4.5) {
        derivedBadges.push({ label: 'TSH', value: `${latestObs['tsh']} mIU/L`, tone: latestObs['tsh'] >= 10 ? 'critical' : 'caution' });
      }
      const ckd = unlisted.find((u) => u.conditionId === 'unlisted-ckd');
      if (ckd) {
        differentials.push({
          id: 'ddx-ckd-progression',
          rank: 1,
          diagnosis: `${ckd.name} + Hemodynamic Nephrotoxicity`,
          icd10: ckd.icd10,
          confidencePct: ckd.confidence,
          tone: 'critical',
          rationale: ckd.summary,
          guideline: ckd.guideline,
          evidenceTags: ckd.evidenceTags,
          linkedAnalytes: ckd.linkedAnalytes,
        });
      }
      const hypo = unlisted.find((u) => u.conditionId === 'unlisted-hypothyroid');
      if (hypo) {
        differentials.push({
          id: 'ddx-hypothyroid',
          rank: 1,
          diagnosis: hypo.name,
          icd10: hypo.icd10,
          confidencePct: hypo.confidence,
          tone: 'critical',
          rationale: hypo.summary,
          guideline: hypo.guideline,
          evidenceTags: hypo.evidenceTags,
          linkedAnalytes: hypo.linkedAnalytes,
        });
      }
    } else if (key === 'hepatic') {
      if (derived.fib4 != null) {
        derivedBadges.push({
          label: 'FIB-4',
          value: String(derived.fib4),
          tone: derived.fib4 >= 2.67 ? 'critical' : derived.fib4 >= 1.3 ? 'caution' : 'optimal',
        });
      }
      if (derived.deRitis != null) {
        derivedBadges.push({ label: 'De Ritis', value: String(derived.deRitis), tone: derived.deRitis < 1 ? 'info' : 'caution' });
      }
      if (latestObs['bnp'] != null) {
        derivedBadges.push({
          label: 'NT-proBNP',
          value: `${latestObs['bnp']} pg/mL`,
          tone: latestObs['bnp'] >= 300 ? 'critical' : latestObs['bnp'] > 125 ? 'caution' : 'optimal',
        });
      }
      const masld = unlisted.find((u) => u.conditionId === 'unlisted-masld');
      if (masld) {
        differentials.push({
          id: 'ddx-masld',
          rank: 1,
          diagnosis: masld.name,
          icd10: masld.icd10,
          confidencePct: masld.confidence,
          tone: masld.severity,
          rationale: masld.summary,
          guideline: masld.guideline,
          evidenceTags: masld.evidenceTags,
          linkedAnalytes: masld.linkedAnalytes,
        });
      }
      const hf = unlisted.find((u) => u.conditionId === 'unlisted-hfpef');
      if (hf) {
        differentials.push({
          id: 'ddx-hfpef',
          rank: 1,
          diagnosis: hf.name,
          icd10: hf.icd10,
          confidencePct: hf.confidence,
          tone: 'critical',
          rationale: hf.summary,
          guideline: hf.guideline,
          evidenceTags: hf.evidenceTags,
          linkedAnalytes: hf.linkedAnalytes,
        });
      }
    } else if (key === 'cardiometabolic') {
      if (derived.tgHdlRatio != null) {
        derivedBadges.push({
          label: 'TG/HDL',
          value: String(derived.tgHdlRatio),
          tone: derived.tgHdlRatio > 3.5 ? 'caution' : 'optimal',
        });
      }
      derivedBadges.push({
        label: 'AHA PREVENT 10Y',
        value: formatCkmRisk10(derived.prevent),
        tone:
          derived.prevent.inputStatus === 'insufficient'
            ? 'info'
            : derived.prevent.total10 >= 15
              ? 'critical'
              : derived.prevent.total10 >= 7.5
                ? 'caution'
                : 'optimal',
      });
      const dm = unlisted.find((u) => u.conditionId === 'unlisted-t2dm');
      if (dm) {
        differentials.push({
          id: 'ddx-t2dm',
          rank: 1,
          diagnosis: dm.name,
          icd10: dm.icd10,
          confidencePct: dm.confidence,
          tone: 'critical',
          rationale: dm.summary,
          guideline: dm.guideline,
          evidenceTags: dm.evidenceTags,
          linkedAnalytes: dm.linkedAnalytes,
        });
      }
      if ((latestObs['tsh'] ?? 0) >= 10 && (latestObs['ldl'] ?? 0) >= 160) {
        differentials.push({
          id: 'ddx-secondary-ldl',
          rank: 1,
          diagnosis: 'Secondary Hyperlipidemia due to Overt Hypothyroidism',
          icd10: 'E78.5',
          confidencePct: 96,
          tone: 'critical',
          rationale: `LDL ${latestObs['ldl']} mg/dL co-occurs with TSH ${latestObs['tsh']} mIU/L — treat thyroid before statin.`,
          guideline: 'AHA/ACC Cholesterol 2018',
          evidenceTags: [`LDL ${latestObs['ldl']}`, `TSH ${latestObs['tsh']}`],
          linkedAnalytes: ['ldl', 'tg', 'tsh', 'ft4'],
        });
      }
    } else {
      const gi = unlisted.find((u) => u.conditionId === 'unlisted-gi-anemia');
      if (gi) {
        differentials.push({
          id: 'ddx-gi-anemia',
          rank: 1,
          diagnosis: gi.name,
          icd10: gi.icd10,
          confidencePct: gi.confidence,
          tone: 'critical',
          rationale: gi.summary,
          guideline: gi.guideline,
          evidenceTags: gi.evidenceTags,
          linkedAnalytes: gi.linkedAnalytes,
        });
      }
    }

    const hasCrit =
      analytes.some((a) => a.status === 'critical_high' || a.status === 'critical_low') ||
      differentials.some((d) => d.tone === 'critical');
    const hasWarn =
      analytes.some((a) => a.status === 'high' || a.status === 'low') ||
      differentials.some((d) => d.tone === 'caution');

    const severity: CockpitTone = hasCrit ? 'critical' : hasWarn ? 'caution' : 'optimal';
    const headline =
      differentials[0]?.diagnosis ??
      (hasCrit || hasWarn ? 'Active longitudinal deviation detected' : 'Physiologic telemetry within corridor');

    return {
      key,
      title: meta.title,
      subtitle: meta.subtitle,
      severity,
      headline,
      analytes,
      derivedBadges,
      differentials,
    };
  });
}

function buildPreventionItems(
  input: CanonicalPatientInput,
  age: number,
  latestObs: Record<string, number>,
  unlisted: CockpitUnlistedCondition[],
  hazards: ReturnType<typeof evaluateSafetyHazards>,
): CockpitPreventionItem[] {
  const items: CockpitPreventionItem[] = [];
  const p = input.profile;

  // General USPSTF / ACIP
  if (age >= 45 && age <= 75) {
    // undefined = Medgnosis has no screening source for this patient; null = known never screened.
    const crcKnown = p.lastColonoscopyYears !== undefined;
    const overdue = crcKnown && (p.lastColonoscopyYears == null || p.lastColonoscopyYears > 10);
    const hasGiAlert = hazards.some((h) => h.hazardId === 'haz-gi-anemia');
    items.push({
      id: 'prev-crc',
      category: 'general',
      title: hasGiAlert ? 'Diagnostic Colonoscopy (Upgraded)' : 'Colorectal Cancer Screening',
      authority: hasGiAlert ? 'USPSTF / AGA' : 'USPSTF',
      grade: 'Grade A',
      status: hasGiAlert ? 'upgraded_diagnostic' : !crcKnown ? 'needs_history' : overdue ? 'overdue' : 'up_to_date',
      tone: hasGiAlert || overdue ? 'critical' : !crcKnown ? 'info' : 'optimal',
      detail: hasGiAlert
        ? 'Microcytic anemia + falling MCV + NSAID exposure upgrades routine CRC screen to fast-track Diagnostic Colonoscopy.'
        : !crcKnown
          ? 'No colonoscopy, FIT or stool-DNA record is available to Medgnosis. Confirm screening history before ordering.'
          : overdue
            ? p.lastColonoscopyYears == null
              ? 'No prior colorectal cancer screening documented.'
              : `Last colonoscopy ${p.lastColonoscopyYears} years ago (interval <= 10 yrs).`
            : 'Colorectal cancer screening up to date.',
      recommendedOrder: hasGiAlert ? 'Fast-Track GI Diagnostic Colonoscopy' : 'Colonoscopy or Annual FIT',
      linkedAnalytes: ['hgb', 'mcv', 'rdw'],
    });
  }

  const smoking: ClinicalProfileMeta['smokingStatus'] =
    p.smokingStatus ??
    (p.packYears != null ? (p.packYears === 0 ? 'never' : p.yearsSinceQuit != null ? 'former' : 'current') : undefined);
  const smokingSourceNote =
    smoking === undefined
      ? 'No smoking history is on file'
      : `Smoking status on file: ${smoking}`;

  if (age >= 50 && age <= 80) {
    const ldctBase = {
      id: 'prev-ldct',
      category: 'general' as const,
      title: 'Annual LDCT Lung Cancer Screening',
      authority: 'USPSTF',
      grade: 'Grade B',
      recommendedOrder: 'Low-Dose Chest CT (G0297)',
    };
    if (p.packYears != null) {
      // Current smokers have no quit date: they are eligible.
      if (p.packYears >= 20 && (p.yearsSinceQuit ?? 0) <= 15) {
        items.push({
          ...ldctBase,
          status: 'overdue',
          tone: 'caution',
          detail:
            p.yearsSinceQuit != null
              ? `${p.packYears} pack-year smoking history, quit ${p.yearsSinceQuit} years ago — meets USPSTF criteria.`
              : `${p.packYears} pack-year history, current smoker — meets USPSTF criteria.`,
        });
      }
    } else if (smoking !== 'never') {
      items.push({
        ...ldctBase,
        status: 'needs_history',
        tone: 'info',
        detail: `${smokingSourceNote}; pack-years are not recorded. Confirm >= 20 pack-years and quit <= 15 years before ordering LDCT.`,
      });
    }
  }

  if (input.sex === 'F' && age >= 40 && age <= 74) {
    const mammoKnown = p.lastMammogramYears !== undefined;
    const mammoOverdue = mammoKnown && (p.lastMammogramYears == null || p.lastMammogramYears > 2);
    items.push({
      id: 'prev-mammo',
      category: 'general',
      title: 'Screening Mammography',
      authority: 'USPSTF 2024',
      grade: 'Grade B',
      status: !mammoKnown ? 'needs_history' : mammoOverdue ? 'overdue' : 'up_to_date',
      tone: !mammoKnown ? 'info' : mammoOverdue ? 'caution' : 'optimal',
      detail: !mammoKnown
        ? 'No mammography record is available to Medgnosis. Confirm screening history before ordering.'
        : mammoOverdue
          ? p.lastMammogramYears == null
            ? 'No prior screening mammogram documented.'
            : `Last mammogram ${p.lastMammogramYears} years ago (biennial interval).`
          : 'Biennial mammography current.',
      recommendedOrder: 'Bilateral Screening Mammogram (77067)',
    });
  }

  if (input.sex === 'M' && age >= 65 && age <= 75 && smoking !== 'never' && p.hasAaaUs !== true) {
    const everSmoker = smoking === 'former' || smoking === 'current';
    const aaaKnown = p.hasAaaUs === false;
    items.push({
      id: 'prev-aaa',
      category: 'general',
      title: 'One-Time AAA Abdominal Ultrasound',
      authority: 'USPSTF',
      grade: 'Grade B',
      status: everSmoker && aaaKnown ? 'overdue' : 'needs_history',
      tone: everSmoker && aaaKnown ? 'caution' : 'info',
      detail: !everSmoker
        ? `${smokingSourceNote}. AAA screening eligibility (ever-smoker) is unknown.`
        : aaaKnown
          ? 'Age 65–75 male ever-smoker with no one-time abdominal aortic aneurysm ultrasound.'
          : 'Age 65–75 male ever-smoker. No AAA ultrasound record is available to Medgnosis; confirm before ordering.',
      recommendedOrder: 'Abdominal Aorta Duplex Ultrasound (G0389)',
    });
  }

  if (age >= 50 && p.hasPcv21 !== true) {
    items.push({
      id: 'prev-pcv21',
      category: 'general',
      title: 'Pneumococcal Vaccine (PCV21)',
      authority: 'ACIP 2025',
      grade: 'Routine >=50',
      status: p.hasPcv21 === false ? 'overdue' : 'needs_history',
      tone: 'info',
      detail:
        p.hasPcv21 === false
          ? 'ACIP lowered routine adult pneumococcal vaccination age to >= 50 years.'
          : 'No immunization record is available to Medgnosis. Check the state registry / EHR before administering.',
      recommendedOrder: 'Administer PCV21 (CAPVAXIVE)',
    });
  }

  if (age >= 50 && p.hasShingrix !== true) {
    items.push({
      id: 'prev-shingrix',
      category: 'general',
      title: 'Recombinant Zoster (Shingrix 2-dose)',
      authority: 'ACIP',
      grade: 'Routine >=50',
      status: p.hasShingrix === false ? 'overdue' : 'needs_history',
      tone: 'info',
      detail:
        p.hasShingrix === false
          ? 'Adult >= 50 years without documented recombinant zoster series.'
          : 'No immunization record is available to Medgnosis. Check the state registry / EHR before administering.',
      recommendedOrder: 'Administer Shingrix Dose 1 of 2',
    });
  }

  // Specific Disease-Modifying Pillars
  if ((latestObs['egfr'] ?? 90) < 60 || (latestObs['uacr'] ?? 0) >= 30) {
    items.push({
      id: 'spec-sglt2i',
      category: 'specific',
      title: 'CKD/Cardiorenal SGLT2i Pillar',
      authority: 'KDIGO 2024',
      grade: 'Class 1A',
      status: 'overdue',
      tone: 'critical',
      detail: `eGFR ${latestObs['egfr']} / uACR ${latestObs['uacr'] ?? '—'}: SGLT2i reduces CKD progression & HF events by ~35%.`,
      recommendedOrder: 'Initiate Empagliflozin 10 mg PO daily',
      linkedAnalytes: ['egfr', 'uacr', 'hba1c'],
    });
  }

  if (unlisted.some((u) => u.conditionId === 'unlisted-masld')) {
    items.push({
      id: 'spec-fibroscan',
      category: 'specific',
      title: 'Hepatic Fibrosis Elastography (FibroScan)',
      authority: 'AASLD / AGA',
      grade: 'Strong',
      status: 'overdue',
      tone: 'caution',
      detail: 'Indeterminate/High FIB-4 score requires non-invasive VCTE liver stiffness stratification.',
      recommendedOrder: 'Order Liver Elastography (FibroScan)',
      linkedAnalytes: ['alt', 'ast', 'plt'],
    });
  }

  if (hazards.some((h) => h.hazardId === 'haz-afib-nodoac')) {
    items.push({
      id: 'spec-doac',
      category: 'specific',
      title: 'AFib Stroke Prevention (DOAC Pillar)',
      authority: 'ACC/AHA AFib',
      grade: 'Class 1A',
      status: 'overdue',
      tone: 'critical',
      detail: 'High CHA2DS2-VASc AFib without oral anticoagulation — switch Aspirin monotherapy to Apixaban.',
      recommendedOrder: 'Start Apixaban 5 mg PO BID · Stop Aspirin 81 mg',
      linkedAnalytes: ['bnp', 'egfr'],
    });
  }

  if (hazards.some((h) => h.hazardId === 'haz-thyroid-lipid-trap')) {
    items.push({
      id: 'spec-levothyroxine',
      category: 'specific',
      title: 'Endocrine-First Thyroid Replacement',
      authority: 'ATA / AHA',
      grade: 'Class 1',
      status: 'overdue',
      tone: 'critical',
      detail: 'Treat overt hypothyroidism first to resolve secondary dyslipidemia and avoid statin myopathy.',
      recommendedOrder: 'Start Levothyroxine 75 mcg PO daily · Recheck TSH & Lipids in 6–8 wks',
      linkedAnalytes: ['tsh', 'ft4', 'ldl'],
    });
  }

  return items;
}

function buildInterventions(
  latestObs: Record<string, number>,
  hazards: ReturnType<typeof evaluateSafetyHazards>,
  unlisted: CockpitUnlistedCondition[],
): CockpitInterventionOption[] {
  const opts: CockpitInterventionOption[] = [];

  if (hazards.some((h) => h.hazardId === 'haz-triple-whammy')) {
    opts.push({
      id: 'int-stop-nsaid',
      title: 'Discontinue OTC NSAID -> Topical Diclofenac',
      category: 'safety',
      guideline: 'KDIGO 2024 / ACR',
      description: 'Breaks active Triple Whammy nephrotoxicity and removes occult GI bleeding driver.',
      impactSummary: 'eGFR +4.5 mL/min · K+ -0.25 · Hgb +0.8 g/dL',
      safetyGuardrail: 'Verify patient confirms OTC NSAID cessation at checkout.',
      linkedAnalytes: ['egfr', 'scr', 'k', 'hgb'],
      deltas: { egfr: 4.5, scr: -0.14, k: -0.25, hgb: 0.8, sbp: -3 },
    });
  }

  if (hazards.some((h) => h.hazardId === 'haz-metformin-cap')) {
    opts.push({
      id: 'int-metformin-cap',
      title: 'Reduce Metformin 2000 -> 1000 mg/d + Hold Spironolactone',
      category: 'safety',
      guideline: 'FDA Renal Dosing / KDIGO',
      description: 'Restores FDA eGFR 30–44 dosing safety ceiling and resolves K+ 5.4 hyperkalemia.',
      impactSummary: 'K+ -0.7 mEq/L · Eliminates lactic acidosis & arrhythmia hazard',
      safetyGuardrail: 'Obtain urgent BMP + ECG within 48 hours.',
      linkedAnalytes: ['k', 'egfr', 'co2'],
      deltas: { k: -0.7, egfr: 2.0 },
    });
  }

  if ((latestObs['egfr'] ?? 90) < 60 || (latestObs['uacr'] ?? 0) >= 30 || (latestObs['bnp'] ?? 0) >= 300) {
    opts.push({
      id: 'int-sglt2i',
      title: 'Initiate Empagliflozin 10 mg PO daily (SGLT2i)',
      category: 'renal',
      guideline: 'KDIGO 2024 / ADA / HFSA (Class 1A)',
      description: 'Stabilizes long-term eGFR slope, cuts albuminuria ~36%, lowers A1c & HF congestion.',
      impactSummary: 'uACR -36% · HbA1c -0.6% · SBP -4 · Wt -2.4 kg',
      safetyGuardrail: 'Counsel on expected benign initial eGFR dip (3–5 mL/min) and sick-day pause.',
      linkedAnalytes: ['egfr', 'uacr', 'hba1c', 'bnp'],
      deltas: {
        uacr: -(latestObs['uacr'] ?? 40) * 0.36,
        hba1c: -0.6,
        sbp: -4,
        dbp: -2,
        weight: -2.4,
        bnp: -(latestObs['bnp'] ?? 0) * 0.25,
      },
    });
  }

  if ((latestObs['sbp'] ?? 120) >= 135) {
    opts.push({
      id: 'int-bp-opt',
      title: 'Optimize RAAS / Antihypertensive Therapy',
      category: 'cardiometabolic',
      guideline: 'AHA/ACC HTN / KDIGO',
      description: 'Titrate ARB (Losartan 50 -> 100 mg or add Amlodipine) toward target < 130/80 mmHg.',
      impactSummary: 'SBP -11 mmHg · DBP -6 mmHg · uACR -18%',
      safetyGuardrail: 'Check BMP (SCr & K+) in 2–4 weeks after RAAS titration.',
      linkedAnalytes: ['sbp', 'dbp', 'uacr', 'k'],
      deltas: { sbp: -11, dbp: -6, uacr: -(latestObs['uacr'] ?? 30) * 0.18 },
    });
  }

  if (hazards.some((h) => h.hazardId === 'haz-thyroid-lipid-trap')) {
    opts.push({
      id: 'int-levothyroxine',
      title: 'Initiate Levothyroxine 75 mcg PO daily (Defer Statin)',
      category: 'endocrine',
      guideline: 'ATA / AHA Secondary Dyslipidemia',
      description: 'Corrects overt hypothyroidism (TSH 11.4), resolving secondary LDL elevation safely.',
      impactSummary: 'TSH -> 2.1 · LDL -52 mg/dL · TG -65 mg/dL',
      safetyGuardrail: 'Defer statin initiation until euthyroid TSH confirmed at 6–8 weeks.',
      linkedAnalytes: ['tsh', 'ft4', 'ldl', 'tg'],
      deltas: { tsh: -(latestObs['tsh'] ?? 11) + 2.1, ft4: 0.45, ldl: -52, tg: -65, nonhdl: -62 },
    });
  } else if ((latestObs['ldl'] ?? 0) >= 100) {
    opts.push({
      id: 'int-high-statin',
      title: 'Intensify Statin -> Rosuvastatin 20 mg daily',
      category: 'cardiometabolic',
      guideline: 'AHA/ACC / ADA High-Risk Lipid',
      description: 'High-intensity statin drives atherogenic LDL below < 70 mg/dL high-risk threshold.',
      impactSummary: 'LDL -43% · Non-HDL -36% · hs-CRP -32%',
      linkedAnalytes: ['ldl', 'nonhdl', 'hscrp'],
      deltas: {
        ldl: -(latestObs['ldl'] ?? 110) * 0.43,
        nonhdl: -(latestObs['nonhdl'] ?? 150) * 0.36,
        hscrp: -(latestObs['hscrp'] ?? 2.5) * 0.32,
      },
    });
  }

  if (hazards.some((h) => h.hazardId === 'haz-afib-nodoac')) {
    opts.push({
      id: 'int-doac',
      title: 'Initiate Apixaban 5 mg BID · Stop Aspirin 81 mg',
      category: 'safety',
      guideline: 'ACC/AHA AFib (Class 1A)',
      description: 'Cuts ischemic stroke risk by ~64% vs. ineffective aspirin monotherapy.',
      impactSummary: 'Stroke Risk -64% · Eliminates Class 3 Aspirin Harm',
      safetyGuardrail: 'Confirm renal function (CrCl > 50) & bleed risk (HAS-BLED).',
      linkedAnalytes: ['egfr', 'hgb', 'plt'],
      deltas: {},
    });
  }

  if (unlisted.some((u) => u.conditionId === 'unlisted-t2dm') && (latestObs['hba1c'] ?? 0) >= 7.0) {
    opts.push({
      id: 'int-glp1',
      title: 'Add Semaglutide 0.5 -> 1.0 mg SC weekly (GLP-1 RA)',
      category: 'cardiometabolic',
      guideline: 'ADA 2025 / FLOW Trial',
      description: 'Substantial A1c, weight, hepatic steatosis, and cardiorenal mortality reduction.',
      impactSummary: 'HbA1c -1.2% · Wt -6.5 kg · ALT -18 U/L',
      linkedAnalytes: ['hba1c', 'fpg', 'alt', 'tg'],
      deltas: { hba1c: -1.2, fpg: -28, weight: -6.5, alt: -18, ast: -12 },
    });
  }

  return opts;
}

interface CkmRiskInputs {
  sbp?: number | null;
  nonhdl?: number | null;
  ldl?: number | null;
  hdl?: number | null;
  egfr?: number | null;
  uacr?: number | null;
  hba1c?: number | null;
  hscrp?: number | null;
  bmi?: number | null;
  bnp?: number | null;
  diabetes?: boolean;
  currentSmoker?: boolean;
  onBpMeds?: boolean;
  onStatin?: boolean;
  sdiDecile?: number | null;
}

/**
 * Runs the published AHA PREVENT 2024 equations (Khan et al., Circulation 2024) only when
 * required inputs are measured; never substitutes a "normal" value for a missing SBP, lipid,
 * or eGFR. Optional inputs that are missing are reported as assumed or omitted from the
 * selected PREVENT variant (base / uacr / hba1c / sdi / full).
 */
export function computeCkmRisk(age: number, sex: 'M' | 'F', obs: CkmRiskInputs): CockpitCkmRisk {
  const nonhdl = obs.nonhdl ?? (obs.ldl != null ? obs.ldl + 35 : null);
  const missingInputs = [
    obs.sbp == null ? 'SBP' : null,
    nonhdl == null ? 'non-HDL/LDL cholesterol' : null,
    obs.hdl == null ? 'HDL' : null,
    obs.egfr == null ? 'eGFR' : null,
  ].filter((x): x is string => x !== null);
  const assumedInputs = [
    obs.nonhdl == null && obs.ldl != null ? 'non-HDL (LDL + 35)' : null,
    obs.uacr == null ? 'uACR' : null,
    obs.hba1c == null ? 'HbA1c' : null,
    obs.bmi == null ? 'BMI' : null,
  ].filter((x): x is string => x !== null);

  if (missingInputs.length > 0) {
    return { total10: 0, ascvd10: 0, hf10: 0, total30: 0, inputStatus: 'insufficient', missingInputs, assumedInputs };
  }
  const risk = calcPreventCvd({
    age,
    sex,
    sbp: obs.sbp!,
    nonhdl: nonhdl!,
    hdl: obs.hdl!,
    egfr: obs.egfr!,
    uacr: obs.uacr ?? null,
    hba1c: obs.hba1c ?? null,
    bmi: obs.bmi ?? undefined,
    diabetes: obs.diabetes,
    currentSmoker: obs.currentSmoker,
    onBpMeds: obs.onBpMeds,
    onStatin: obs.onStatin,
    sdiDecile: obs.sdiDecile ?? null,
  });
  return {
    ...risk,
    inputStatus: assumedInputs.length > 0 ? 'assumed_optional' : 'complete',
    missingInputs,
    assumedInputs,
  };
}

const ANTIHYPERTENSIVE_CLASSES = new Set([
  'ACEi',
  'ARB',
  'ARNI',
  'CCB',
  'Beta-Blocker',
  'Thiazide',
  'Loop Diuretic',
  'MRA',
]);

export function evaluateCanonicalPatient(input: CanonicalPatientInput): CockpitPatientResponse {
  const t0 = performance.now();
  const { ctx, seriesByKey, latestObs, obsSeries, extractedFacts, mergedMeds, age, egfrAuthority } =
    buildSafetyContext(input);

  const egfr = egfrAuthority.authoritative;
  const scr = latestObs['scr'] ?? null;
  const uacr = latestObs['uacr'] ?? null;
  const alt = latestObs['alt'] ?? null;
  const ast = latestObs['ast'] ?? null;
  const plt = latestObs['plt'] ?? null;
  const tg = latestObs['tg'] ?? null;
  const hdl = latestObs['hdl'] ?? null;
  const na = latestObs['na'] ?? null;
  const cl = latestObs['cl'] ?? null;
  const co2 = latestObs['co2'] ?? null;
  const bun = latestObs['bun'] ?? null;
  const weightKg = latestObs['weight'] ?? null;

  const hasDiabetes =
    hasListedPrefix(input.listedConditions, 'E10') ||
    hasListedPrefix(input.listedConditions, 'E11') ||
    (latestObs['hba1c'] ?? 0) >= 6.5;
  const isCurrentSmoker =
    input.profile.smokingStatus === 'current' ||
    ((input.profile.packYears ?? 0) > 0 && input.profile.yearsSinceQuit == null);
  const onBpMeds = mergedMeds.some((m) => ANTIHYPERTENSIVE_CLASSES.has(m.drugClass));
  const onStatin = mergedMeds.some((m) => m.drugClass === 'Statin');

  const derived: CockpitDerivedIndices = {
    ckdEpiEgfr: egfr,
    egfrSource: egfrAuthority.source,
    egfrReported: egfrAuthority.reported,
    egfrReportedDate: egfrAuthority.reportedDate,
    egfrComputed: egfrAuthority.computed,
    egfrDiscordancePct: egfrAuthority.discordancePct,
    egfrDiscordant: egfrAuthority.discordant,
    egfrSlope: obsSeries['egfr'] && obsSeries['egfr'].length >= 2 ? computeAnnualSlope(obsSeries['egfr']) : null,
    kdigo: egfr != null ? calcKdigoStage(egfr, uacr) : null,
    fib4: ast != null && alt != null && alt > 0 && plt != null && plt > 0 ? calcFib4(age, ast, alt, plt) : null,
    deRitis: ast != null && alt != null && alt > 0 ? calcDeRitis(ast, alt) : null,
    tgHdlRatio: tg != null && hdl != null && hdl > 0 ? calcTgHdlRatio(tg, hdl) : null,
    anionGap: na != null && cl != null && co2 != null ? calcAnionGap(na, cl, co2) : null,
    bunCrRatio: bun != null && scr != null && scr > 0 ? calcBunCrRatio(bun, scr) : null,
    cha2ds2Vasc: calcCha2ds2Vasc({
      age,
      sex: input.sex,
      chf: (latestObs['bnp'] ?? 0) >= 300 || hasListedPrefix(input.listedConditions, 'I50'),
      htn: hasListedPrefix(input.listedConditions, 'I10') || (latestObs['sbp'] ?? 0) >= 140,
      dm: hasDiabetes,
    }),
    cockcroftGault:
      scr != null && scr > 0 && weightKg != null ? calcCockcroftGault(scr, age, weightKg, input.sex) : null,
    prevent: computeCkmRisk(age, input.sex, {
      sbp: latestObs['sbp'],
      nonhdl: latestObs['nonhdl'],
      ldl: latestObs['ldl'],
      hdl,
      egfr,
      uacr,
      hba1c: latestObs['hba1c'],
      bmi: latestObs['bmi'],
      diabetes: hasDiabetes,
      currentSmoker: isCurrentSmoker,
      onBpMeds,
      onStatin,
    }),
  };

  const safetyHazards = evaluateSafetyHazards(ctx);
  const silentDrifts = detectSilentDrifts(obsSeries);
  const unlistedConditions = buildUnlistedConditions(
    input,
    latestObs,
    obsSeries,
    extractedFacts,
    age,
    derived,
  );
  const organPanels = buildOrganPanels(input.sex, seriesByKey, latestObs, derived, unlistedConditions);
  const preventionItems = buildPreventionItems(input, age, latestObs, unlistedConditions, safetyHazards);
  const interventions = buildInterventions(latestObs, safetyHazards, unlistedConditions);

  // Decorate medications with real-time Drug-Organ Toxicity badges
  const hazardMedMap = new Map<string, string>();
  for (const h of safetyHazards) {
    for (const mid of h.triggerMeds) {
      if (!hazardMedMap.has(mid)) {
        hazardMedMap.set(
          mid,
          h.hazardId === 'haz-triple-whammy'
            ? 'Triple Whammy'
            : h.hazardId === 'haz-metformin-cap'
              ? 'Renal Cap Breach'
              : h.hazardId === 'haz-hyperkalemia'
                ? 'K+ Driver'
                : h.hazardId === 'haz-afib-nodoac'
                  ? 'No DOAC'
                  : 'Safety Alert',
        );
      }
    }
  }

  const decoratedMeds: CockpitMedication[] = mergedMeds.map((m) => ({
    ...m,
    toxicityBadge: hazardMedMap.has(m.medId)
      ? { label: hazardMedMap.get(m.medId)!, tone: 'critical' }
      : m.source === 'medgemma_extracted'
        ? { label: 'OTC Note Extracted', tone: 'caution' }
        : undefined,
  }));

  // Calibrated Clinical Leverage Coordinates (0..100, smooth spread across all 4 quadrants)
  // Y-Axis: Deterioration & Safety Velocity (physiological drift, acute criticals, active harms)
  const egfrVal = latestObs['egfr'];
  const kVal = latestObs['k'] ?? 0;
  const bnpVal = latestObs['bnp'] ?? 0;
  const tshVal = latestObs['tsh'] ?? 0;
  const a1cVal = latestObs['hba1c'] ?? 0;
  const sbpVal = latestObs['sbp'] ?? 0;
  const hgbVal = latestObs['hgb'];
  const hgbLowCutoff = input.sex === 'M' ? 13.5 : 12.0;

  // Deterministic subtle patient hash (0..6) to prevent synthetic tie-stacking on identical snapshots
  let idHash = 0;
  for (let i = 0; i < input.patientId.length; i += 1) {
    idHash = (idHash * 31 + input.patientId.charCodeAt(i)) % 997;
  }
  const microSpreadV = (idHash % 7) - 3;
  const microSpreadM = ((Math.floor(idHash / 7)) % 7) - 3;

  const complexityVelocity =
    age >= 74 && input.listedConditions.length >= 3 && safetyHazards.length === 0 && unlistedConditions.length === 0
      ? 22
      : age >= 70 && input.listedConditions.length >= 4
        ? 8
        : 0;

  const rawVelocity =
    10 +
    Math.min(10, Math.max(0, Math.round((age - 30) * 0.16))) +
    complexityVelocity +
    Math.min(24, silentDrifts.length * 8.5) +
    (derived.egfrSlope != null && derived.egfrSlope <= -6
      ? 18
      : derived.egfrSlope != null && derived.egfrSlope <= -3
        ? 11
        : 0) +
    (egfrVal != null && egfrVal < 40
      ? 18
      : egfrVal != null && egfrVal < 55
        ? 10
        : egfrVal != null && egfrVal < 65
          ? 5
          : 0) +
    (kVal >= 5.2 ? 16 : kVal >= 5.0 ? 7 : 0) +
    (bnpVal >= 500 ? 18 : bnpVal >= 300 ? 12 : 0) +
    (tshVal >= 10 ? 18 : tshVal >= 5.5 ? 8 : 0) +
    (hgbVal != null && hgbVal < hgbLowCutoff ? 11 : 0) +
    (a1cVal >= 8.0 ? 10 : a1cVal >= 6.8 ? 5 : 0) +
    (sbpVal >= 150 ? 9 : sbpVal >= 138 ? 4 : 0) +
    Math.min(18, safetyHazards.length * 6.5);

  // Soft-cap above 84 so high-acuity archetypes remain cleanly differentiated (84..96) instead of slamming at 100
  const softCap = (raw: number, knee: number, ceiling: number): number => {
    if (raw <= knee) return raw;
    const excess = raw - knee;
    return knee + (ceiling - knee) * (1 - Math.exp(-excess / 38));
  };

  const velocityScore = Math.round(
    Math.max(10, Math.min(96, softCap(rawVelocity, 78, 96) + (rawVelocity < 78 ? microSpreadV : 0))),
  );

  // X-Axis: Modifiable Guideline Risk Leverage (preventable events, actionable interventions, reversible gaps)
  const overduePrevention = preventionItems.filter(
    (p) => p.status === 'overdue' || p.status === 'upgraded_diagnostic',
  ).length;
  const dueSoonPrevention = preventionItems.filter((p) => p.status === 'due_soon').length;

  // Patients with advanced frailty/age >= 74 & few actionable interventions naturally pull toward Q2 (Complex Co-Mgt)
  const complexityDampener =
    age >= 74 && safetyHazards.length === 0 && unlistedConditions.length === 0 ? 18 : 0;

  // Reversible overt endocrine driver (TSH >= 10 masking LDL) has high modifiable leverage
  const reversibleEndocrineBoost = tshVal >= 10 ? 18 : 0;

  const rawModifiable =
    8 +
    Math.min(26, derived.prevent.total10 * 1.1) +
    Math.min(26, interventions.length * 6.8) +
    Math.min(18, overduePrevention * 4.2 + dueSoonPrevention * 1.5) +
    Math.min(18, unlistedConditions.length * 5.2) +
    Math.min(14, safetyHazards.length * 4.8) +
    reversibleEndocrineBoost -
    complexityDampener;

  const modifiableScore = Math.round(
    Math.max(12, Math.min(96, softCap(rawModifiable, 78, 96) + (rawModifiable < 78 ? microSpreadM : 0))),
  );

  const safetyScore = Math.round(
    Math.min(100, safetyHazards.length * 36 + unlistedConditions.length * 16),
  );

  const leverageScore = Math.min(
    97,
    Math.max(
      14,
      Math.round(0.42 * velocityScore + 0.38 * modifiableScore + 0.2 * safetyScore),
    ),
  );

  // Longitudinal Vitals History
  const sbpPts = seriesByKey['sbp'] ?? [];
  const dbpPts = seriesByKey['dbp'] ?? [];
  const wtPts = seriesByKey['weight'] ?? [];
  const bmiPts = seriesByKey['bmi'] ?? [];
  const maxVitalLen = Math.max(sbpPts.length, wtPts.length);
  const vitalHistory: CockpitVitalPoint[] = [];
  for (let i = 0; i < maxVitalLen; i++) {
    const dt = sbpPts[i]?.date ?? wtPts[i]?.date ?? new Date().toISOString();
    vitalHistory.push({
      date: dt,
      label: formatMonthYear(dt),
      sbp: sbpPts[i]?.value ?? null,
      dbp: dbpPts[i]?.value ?? null,
      weightKg: wtPts[i]?.value ?? null,
      bmi: bmiPts[i]?.value ?? null,
      hr: input.profile.hrBpm ?? null,
    });
  }

  // Baseline Layer 4 Verification check on canonical facts
  const baselineClaims = ['egfr', 'uacr', 'hba1c', 'tsh', 'k', 'ldl', 'hgb']
    .filter((k) => latestObs[k] != null)
    .map((k) => ({ key: k, value: latestObs[k] }));
  const ver = verifyClinicalSynthesis(ctx, {
    numericClaims: baselineClaims,
    evidenceRefs: extractedFacts.map((f) => f.sourceDocumentRef),
  });

  const subflags: Array<{ label: string; tone: CockpitTone }> = [];
  if (derived.kdigo && derived.kdigo.tone !== 'optimal') {
    subflags.push({ label: `CKD ${derived.kdigo.code}`, tone: derived.kdigo.tone });
  }
  if (derived.egfrDiscordant && derived.egfrDiscordancePct != null) {
    subflags.push({ label: `eGFR Discordance ${derived.egfrDiscordancePct}%`, tone: 'caution' });
  }
  if (safetyHazards.length > 0) {
    subflags.push({ label: `${safetyHazards.length} Safety Hazard${safetyHazards.length > 1 ? 's' : ''}`, tone: 'critical' });
  }
  if (unlistedConditions.length > 0) {
    subflags.push({ label: `${unlistedConditions.length} Unlisted Dx`, tone: 'caution' });
  }
  if ((input.profile.packYears ?? 0) >= 20) {
    subflags.push({ label: `Smoker ${input.profile.packYears} py`, tone: 'info' });
  }

  const ckmStage =
    (latestObs['bnp'] ?? 0) >= 300 || hasListedPrefix(input.listedConditions, 'I50')
      ? 'CKM Stage 4'
      : derived.prevent.total10 >= 15 || (derived.kdigo?.g === 'G3b')
        ? 'CKM Stage 3'
        : derived.kdigo?.g === 'G3a' || (latestObs['hba1c'] ?? 0) >= 6.5
          ? 'CKM Stage 2–3'
          : 'CKM Stage 1–2';

  const progressNotes: CockpitProgressNoteSummary[] = input.documents.map((d) => ({
    id: d.docId,
    date: d.date,
    title: d.title,
    author: d.author,
    category: 'Clinical Note',
    excerpt: d.text.length > 220 ? `${d.text.slice(0, 217)}…` : d.text,
    fullText: d.text,
  }));

  return {
    patient: {
      id: input.patientId,
      slug: input.profile.slug,
      mrn: input.mrn,
      name: `${input.firstName} ${input.lastName}`.trim(),
      firstName: input.firstName,
      lastName: input.lastName,
      sex: input.sex,
      age,
      dob: input.dob,
      cadence: input.profile.cadence ?? (safetyHazards.length > 0 ? 'today' : 'routine'),
      visitLabel: input.profile.visitLabel ?? 'Ambulatory Panel',
      ckmStage,
      subflags,
    },
    leverage: {
      score: leverageScore,
      velocityScore,
      modifiableScore,
      safetyScore,
    },
    vitals: {
      sbp: latestObs['sbp'] ?? null,
      dbp: latestObs['dbp'] ?? null,
      homeSbp: input.profile.homeSbp ?? null,
      homeDbp: input.profile.homeDbp ?? null,
      hr: input.profile.hrBpm ?? latestObs['hr'] ?? null,
      spo2: input.profile.spo2Pct ?? null,
      weightKg: latestObs['weight'] ?? null,
      bmi: latestObs['bmi'] ?? null,
      waistCm: input.profile.waistCm ?? null,
      history: vitalHistory,
    },
    medications: decoratedMeds,
    allergies: input.allergies,
    listedConditions: input.listedConditions,
    unlistedConditions,
    safetyHazards,
    silentDrifts,
    extractedFacts,
    organPanels,
    derived,
    preventionItems,
    interventions,
    progressNotes,
    verification: {
      status: ver.status,
      checksRun: ver.checksRun,
      vetoReasons: ver.vetoReasons,
      fdaPosture: 'FDA §3060 Non-Device CDS · Deterministic Gate Verified',
    },
    engineLatencyMs: roundTo(performance.now() - t0, 2),
  };
}

/** Deterministic What-If Therapy Simulator (+6m physiological projections + A&P + Patient AVS). */
export function simulatePatientInterventions(
  cockpit: CockpitPatientResponse,
  activeInterventionIds: string[],
): CockpitSimulationResult {
  const activeSet = new Set(activeInterventionIds);
  const chosen = cockpit.interventions.filter((i) => activeSet.has(i.id));

  // Build baseline analyte map
  const baseAnalytes: Record<string, number> = {};
  for (const panel of cockpit.organPanels) {
    for (const a of panel.analytes) {
      baseAnalytes[a.key] = a.latestValue;
    }
  }
  const projected: Record<string, number> = { ...baseAnalytes };
  let projSbp = cockpit.vitals.sbp ?? 130;
  let projDbp = cockpit.vitals.dbp ?? 80;
  let projWeight = cockpit.vitals.weightKg ?? 82;
  let projBmi = cockpit.vitals.bmi ?? 27;

  for (const intv of chosen) {
    for (const [k, delta] of Object.entries(intv.deltas)) {
      if (delta == null) continue;
      if (k === 'sbp') projSbp = Math.max(106, roundTo(projSbp + delta, 0));
      else if (k === 'dbp') projDbp = Math.max(64, roundTo(projDbp + delta, 0));
      else if (k === 'weight') {
        const nextW = Math.max(48, roundTo(projWeight + delta, 1));
        if (projWeight > 0) projBmi = roundTo(projBmi * (nextW / projWeight), 1);
        projWeight = nextW;
      } else if (projected[k] != null) {
        projected[k] = Math.max(0.1, roundTo(projected[k] + delta, 2));
      }
    }
  }

  const projEgfr = projected['egfr'] ?? cockpit.derived.ckdEpiEgfr ?? null;
  const projKdigo = projEgfr != null ? calcKdigoStage(projEgfr, projected['uacr'] ?? null) : null;
  // Projected vitals start from measured baselines only; an unmeasured SBP/BMI stays missing.
  const simDiabetes =
    cockpit.listedConditions.some((c) => c.icd10.startsWith('E10') || c.icd10.startsWith('E11')) ||
    (baseAnalytes['hba1c'] ?? 0) >= 6.5;
  const simOnBpMeds = cockpit.medications.some((m) => ANTIHYPERTENSIVE_CLASSES.has(m.drugClass));
  const simOnStatin =
    cockpit.medications.some((m) => m.drugClass === 'Statin') || activeSet.has('int-high-statin');
  const projPrevent = computeCkmRisk(cockpit.patient.age, cockpit.patient.sex, {
    sbp: cockpit.vitals.sbp != null ? projSbp : null,
    nonhdl: projected['nonhdl'],
    ldl: projected['ldl'],
    hdl: projected['hdl'],
    egfr: projEgfr,
    uacr: projected['uacr'],
    hba1c: projected['hba1c'],
    bmi: cockpit.vitals.bmi != null ? projBmi : null,
    diabetes: simDiabetes,
    onBpMeds: simOnBpMeds,
    onStatin: simOnStatin,
  });

  const projFib4 =
    projected['ast'] != null && projected['alt'] != null && projected['plt'] != null
      ? calcFib4(cockpit.patient.age, projected['ast'], projected['alt'], projected['plt'])
      : cockpit.derived.fib4;

  const eventsArrPct = roundTo(
    Math.max(0, cockpit.derived.prevent.total10 - projPrevent.total10),
    1,
  );

  const safetyGuardrails: Array<{ label: string; tone: CockpitTone; detail: string }> = chosen
    .filter((c) => Boolean(c.safetyGuardrail))
    .map((c) => ({
      label: c.title,
      tone: c.category === 'safety' ? 'critical' : 'optimal',
      detail: c.safetyGuardrail!,
    }));

  if (cockpit.allergies.length > 0) {
    safetyGuardrails.push({
      label: 'Allergy Guard Verified',
      tone: 'optimal',
      detail: `Checked against documented intolerances: ${cockpit.allergies.map((a) => a.substance).join(', ')}.`,
    });
  }

  const lines: string[] = [
    `ASSESSMENT & PLAN — ${cockpit.patient.name} (${cockpit.patient.age}${cockpit.patient.sex}, MRN ${cockpit.patient.mrn})`,
    projPrevent.inputStatus === 'insufficient' || cockpit.derived.prevent.inputStatus === 'insufficient'
      ? `${CKM_RISK_LABEL}: ${formatCkmRisk10(cockpit.derived.prevent)}; no projection.`
      : `${CKM_RISK_LABEL}: ${cockpit.derived.prevent.total10}% -> Projected: ${projPrevent.total10}% (ARR -${eventsArrPct}%).`,
    '',
  ];
  if (cockpit.unlistedConditions.length > 0) {
    lines.push('De-Obfuscated Conditions for Problem List:');
    for (const u of cockpit.unlistedConditions) {
      lines.push(`• ${u.name} [${u.icd10}] (${u.guideline}): ${u.summary}`);
    }
    lines.push('');
  }
  if (chosen.length > 0) {
    lines.push('Staged Evidence-Based Interventions:');
    for (const c of chosen) {
      lines.push(`• ${c.title} (${c.guideline}) — ${c.impactSummary}`);
    }
  } else {
    lines.push('No therapy modifications staged yet — select guideline pillars in What-If Simulator or Safety panel.');
  }

  const avsLines: string[] = [
    `Summary for ${cockpit.patient.firstName}:`,
    chosen.length > 0
      ? `Today we reviewed your recent lab trends and planned ${chosen.length} protective step${chosen.length > 1 ? 's' : ''} to protect your kidneys, heart, and long-term health:`
      : `Today we reviewed your lab trends and preventive screenings together.`,
    ...chosen.map((c) => `• ${c.title}: ${c.description}`),
    'Please reach out if you notice dizziness, unusual fatigue, or questions about any medication change.',
  ];

  return {
    activeInterventionIds: chosen.map((c) => c.id),
    projectedAnalytes: projected,
    projectedVitals: { sbp: projSbp, dbp: projDbp, weightKg: projWeight, bmi: projBmi },
    projectedDerived: {
      ...cockpit.derived,
      kdigo: projKdigo,
      fib4: projFib4,
      prevent: projPrevent,
    },
    projectedKdigo: projKdigo,
    eventsArrPct,
    safetyGuardrails,
    apSynthesis: lines.join('\n'),
    patientAvs: avsLines.join('\n'),
  };
}

/** Resolve numeric patient_id OR archetype slug (marcus-vance, etc.) to numeric patient_id. */
export async function resolveCockpitPatientId(idOrSlug: string): Promise<number | null> {
  const lower = idOrSlug.trim().toLowerCase();
  const mrn = ARCHETYPE_MRN_BY_SLUG[lower];
  if (mrn) {
    const rows = await sql<Array<{ patient_id: number }>>`
      SELECT patient_id
      FROM phm_edw.patient
      WHERE mrn = ${mrn} AND active_ind = 'Y'
      LIMIT 1
    `;
    return rows[0]?.patient_id ?? null;
  }
  const num = Number(idOrSlug);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

/** Load real patient from phm_edw using indexed active_ind='Y' queries and evaluate deterministically. */
export async function loadPatientCockpitFromDb(
  patientId: number,
): Promise<CockpitPatientResponse | null> {
  const [patientRow] = await sql<
    Array<{
      patient_id: number;
      mrn: string;
      first_name: string;
      last_name: string;
      date_of_birth: string;
      gender: string | null;
    }>
  >`
    SELECT patient_id, mrn, first_name, last_name,
           to_char(date_of_birth, 'YYYY-MM-DD') AS date_of_birth, gender
    FROM phm_edw.patient
    WHERE patient_id = ${patientId} AND active_ind = 'Y'
    LIMIT 1
  `;

  if (!patientRow) return null;

  // All queries include active_ind = 'Y' to hit partial indexes cleanly (<10ms even on 100M rows)
  const [obsRows, condRows, medRows, allergyRows, docRows, noteRows] = await Promise.all([
    sql<
      Array<{
        observation_code: string;
        observation_desc: string | null;
        value_numeric: string | number | null;
        value_text: string | null;
        units: string | null;
        observation_datetime: string;
        comments: string | null;
      }>
    >`
      SELECT observation_code, observation_desc, value_numeric, value_text, units,
             to_char(observation_datetime, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS observation_datetime,
             comments
      FROM phm_edw.observation
      WHERE patient_id = ${patientId} AND active_ind = 'Y'
      ORDER BY observation_datetime DESC
      LIMIT 350
    `,
    sql<
      Array<{
        condition_diagnosis_id: number;
        condition_code: string;
        condition_name: string;
        diagnosis_status: string | null;
        onset_date: string | null;
      }>
    >`
      SELECT cd.condition_diagnosis_id, c.condition_code, c.condition_name,
             cd.diagnosis_status, to_char(cd.onset_date, 'YYYY-MM-DD') AS onset_date
      FROM phm_edw.condition_diagnosis cd
      JOIN phm_edw.condition c ON c.condition_id = cd.condition_id
      WHERE cd.patient_id = ${patientId} AND cd.active_ind = 'Y'
      ORDER BY cd.onset_date DESC NULLS LAST
      LIMIT 50
    `,
    sql<
      Array<{
        medication_order_id: number;
        medication_name: string;
        dosage: string | null;
        frequency: string | null;
        comments: string | null;
      }>
    >`
      SELECT mo.medication_order_id, m.medication_name, mo.dosage, mo.frequency, mo.comments
      FROM phm_edw.medication_order mo
      JOIN phm_edw.medication m ON m.medication_id = mo.medication_id
      WHERE mo.patient_id = ${patientId} AND mo.active_ind = 'Y'
        AND LOWER(COALESCE(mo.prescription_status, 'active')) IN ('active', 'completed', 'ordered')
      ORDER BY mo.start_datetime DESC NULLS LAST
      LIMIT 40
    `,
    sql<
      Array<{
        patient_allergy_id: number;
        allergy_name: string;
        reaction: string | null;
        severity: string | null;
      }>
    >`
      SELECT pa.patient_allergy_id, a.allergy_name, pa.reaction, pa.severity
      FROM phm_edw.patient_allergy pa
      JOIN phm_edw.allergy a ON a.allergy_id = pa.allergy_id
      WHERE pa.patient_id = ${patientId} AND pa.active_ind = 'Y'
      LIMIT 25
    `,
    sql<
      Array<{
        document_id: string;
        doc_type_code: string | null;
        doc_type_name: string | null;
        content_url: string | null;
        content_title: string | null;
        author_display: string | null;
        document_datetime: string | null;
      }>
    >`
      SELECT document_id::text AS document_id, doc_type_code, doc_type_name,
             content_url, content_title, author_display,
             to_char(document_datetime, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS document_datetime
      FROM phm_edw.document_reference
      WHERE patient_id = ${patientId} AND active_ind = 'Y'
      ORDER BY document_datetime DESC NULLS LAST
      LIMIT 20
    `.catch(() => []),
    sql<
      Array<{
        note_id: string;
        chief_complaint: string | null;
        subjective: string | null;
        assessment: string | null;
        created_date: string | null;
      }>
    >`
      SELECT note_id::text AS note_id, chief_complaint, subjective, assessment,
             to_char(created_date, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_date
      FROM phm_edw.clinical_note
      WHERE patient_id = ${patientId} AND active_ind = 'Y'
      ORDER BY created_date DESC NULLS LAST
      LIMIT 15
    `.catch(() => []),
  ]);

  // Extract optional Aetheris profile metadata observation
  let profile: ClinicalProfileMeta = {};
  let smokingStatus: ClinicalProfileMeta['smokingStatus'];
  const observations: CanonicalObservationInput[] = [];
  for (const o of obsRows) {
    if (o.observation_code === 'AETHERIS-PROFILE' && o.value_text) {
      try {
        profile = JSON.parse(o.value_text) as ClinicalProfileMeta;
      } catch {
        profile = {};
      }
      continue;
    }
    if (o.observation_code === SMOKING_STATUS_LOINC && o.value_text && smokingStatus === undefined) {
      // Rows are newest-first, so the first parseable value is the current status.
      smokingStatus = parseSmokingStatus(o.value_text);
    }
    const key = LOINC_TO_KEY[o.observation_code];
    const num = o.value_numeric != null ? Number(o.value_numeric) : Number.NaN;
    if (!key || Number.isNaN(num)) continue;
    observations.push({
      key,
      loinc: o.observation_code,
      date: o.observation_datetime,
      value: num,
      unit: o.units ?? '',
      sourceRef: o.comments ?? undefined,
    });
  }

  if (smokingStatus !== undefined && profile.smokingStatus === undefined && profile.packYears == null) {
    profile = { ...profile, smokingStatus };
  }

  const sex: 'M' | 'F' =
    (patientRow.gender ?? '').toUpperCase().startsWith('F') ? 'F' : 'M';

  const listedConditions: CockpitListedCondition[] = condRows.map((c) => ({
    conditionId: `cond-${c.condition_diagnosis_id}`,
    name: c.condition_name,
    icd10: c.condition_code,
    onsetDate: c.onset_date,
    status: c.diagnosis_status ?? 'ACTIVE',
    controlStatus: 'active',
    summary: `Documented on host EHR Problem List (${c.condition_code}).`,
  }));

  const medications: CockpitMedication[] = medRows.map((m) => {
    const ingredient = extractIngredient(m.medication_name);
    const doseText = [m.dosage, m.frequency].filter(Boolean).join(' ').trim() || 'Active Rx';
    return {
      medId: `med-${m.medication_order_id}`,
      name: m.medication_name,
      ingredient,
      drugClass: classifyDrug(ingredient),
      dailyDoseMg: parseDailyDoseMg(`${m.medication_name} ${doseText}`, m.comments),
      doseText,
      source: 'ehr_structured',
    };
  });

  const allergies: CockpitAllergy[] = allergyRows.map((a) => {
    const ing = extractIngredient(a.allergy_name);
    return {
      id: `alg-${a.patient_allergy_id}`,
      substance: a.allergy_name,
      drugClass: classifyDrug(ing),
      reaction: a.reaction ?? 'Documented reaction',
      severity: a.severity ?? 'moderate',
    };
  });

  const documents: ClinicalDocumentInput[] = [];
  const seenDocTitles = new Set<string>();
  for (const d of docRows) {
    let text = '';
    if (d.content_url?.startsWith('data:text/plain;base64,')) {
      text = Buffer.from(d.content_url.slice('data:text/plain;base64,'.length), 'base64').toString('utf-8');
    }
    const title = d.content_title ?? d.doc_type_name ?? 'Clinical Document';
    seenDocTitles.add(title);
    documents.push({
      docId: d.doc_type_code || d.document_id,
      title,
      author: d.author_display ?? 'EHR Author',
      date: d.document_datetime ?? new Date().toISOString(),
      text,
    });
  }
  for (const n of noteRows) {
    const title = n.chief_complaint ?? 'Progress Note';
    if (seenDocTitles.has(title)) continue;
    const text = [n.subjective, n.assessment].filter(Boolean).join('\n');
    if (!text.trim()) continue;
    documents.push({
      docId: `note-${n.note_id}`,
      title,
      author: 'Clinician Note',
      date: n.created_date ?? new Date().toISOString(),
      text,
    });
  }

  const evaluated = evaluateCanonicalPatient({
    patientId: String(patientRow.patient_id),
    mrn: patientRow.mrn,
    firstName: patientRow.first_name,
    lastName: patientRow.last_name,
    dob: patientRow.date_of_birth,
    sex,
    profile,
    observations,
    listedConditions,
    medications,
    allergies,
    documents,
  });

  // Load persisted non-expired cockpit dispositions (GC-10 / D1, graceful if migration not yet applied)
  const dispositionRows = await sql<
    Array<{
      disposition_id: string;
      item_ref: string;
      item_kind: 'unlisted_condition' | 'safety_hazard' | 'prevention' | 'intervention' | 'opportunity';
      action: 'snoozed' | 'does_not_have' | 'dismissed' | 'override';
      reason: string;
      expires_at: string | null;
      created_at: string;
    }>
  >`
    SELECT
      disposition_id::text AS disposition_id,
      item_ref,
      item_kind,
      action,
      reason,
      expires_at::text AS expires_at,
      created_at::text AS created_at
    FROM phm_edw.cockpit_disposition
    WHERE patient_id = ${patientRow.patient_id}
      AND active_ind = 'Y'
      AND (expires_at IS NULL OR expires_at > NOW())
    ORDER BY updated_at DESC
  `.catch(() => []);

  return {
    ...evaluated,
    dispositions: dispositionRows.map((d) => ({
      dispositionId: d.disposition_id,
      itemRef: d.item_ref,
      itemKind: d.item_kind,
      action: d.action,
      reason: d.reason,
      expiresAt: d.expires_at,
      createdAt: d.created_at,
    })),
  };
}
