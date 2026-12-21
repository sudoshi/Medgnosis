// =============================================================================
// Medgnosis API — Pure CMS-HCC V28 (2024 Model / CY2027) CNA Scoring Engine
// Official CNA relative factors, hierarchy suppression, all 5 disease
// interactions, payment-HCC count terms (D5..D10P), ICD-10-CM mapping with
// explicit V28 non-mapping guards, and NNT x CPI-U cost-avoidance modeling.
// Zero database I/O — 100% deterministic and unit-tested.
// =============================================================================

export interface V28PaymentAssumptions {
  paymentYear: number;
  baseRatePmpm: number;
  normalizationFactor: number;
  codingAdjustmentPct: number;
  enrollmentMonths: number;
  cpiTargetIndex: number;
}

export const DEFAULT_V28_ASSUMPTIONS: V28PaymentAssumptions = {
  paymentYear: 2027,
  baseRatePmpm: 1297.74,
  normalizationFactor: 1.079,
  codingAdjustmentPct: 0.059,
  enrollmentMonths: 12,
  cpiTargetIndex: 639.096,
};

/** Exact CY2027 revenue per 1.000 RAF per member-year ($13,581.17). */
export function computeRevenuePerRaf(a: V28PaymentAssumptions = DEFAULT_V28_ASSUMPTIONS): number {
  return Number(
    ((a.baseRatePmpm / a.normalizationFactor) * (1 - a.codingAdjustmentPct) * a.enrollmentMonths).toFixed(2),
  );
}

export interface V28HccDef {
  label: string;
  coeffCna: number;
  hierarchyGroup?: string;
  hierarchyRank?: number; // lower number outranks higher number
}

/** Official CMS-HCC V28 CNA weights & hierarchy ranks for all register-mapped HCCs. */
export const V28_HCC_TABLE: Record<string, V28HccDef> = {
  '1': { label: 'HIV/AIDS', coeffCna: 0.301 },
  '17': { label: 'Cancer Metastatic to Lung, Liver, Brain, and Other Organs', coeffCna: 4.209, hierarchyGroup: 'NEOPLASM', hierarchyRank: 1 },
  '18': { label: 'Cancer Metastatic to Bone, Other/Unspecified', coeffCna: 2.341, hierarchyGroup: 'NEOPLASM', hierarchyRank: 2 },
  '19': { label: 'Myelodysplastic Syndromes, Multiple Myeloma, and Other Cancers', coeffCna: 1.798, hierarchyGroup: 'NEOPLASM', hierarchyRank: 3 },
  '20': { label: 'Lung and Other Severe Cancers', coeffCna: 1.136, hierarchyGroup: 'NEOPLASM', hierarchyRank: 4 },
  '21': { label: 'Lymphoma and Other Cancers', coeffCna: 0.671, hierarchyGroup: 'NEOPLASM', hierarchyRank: 5 },
  '22': { label: 'Bladder, Colorectal, and Other Cancers', coeffCna: 0.363, hierarchyGroup: 'NEOPLASM', hierarchyRank: 6 },
  '23': { label: 'Prostate, Breast, and Other Cancers and Tumors', coeffCna: 0.186, hierarchyGroup: 'NEOPLASM', hierarchyRank: 7 },
  '36': { label: 'Diabetes with Severe Acute Complications', coeffCna: 0.166, hierarchyGroup: 'DIABETES', hierarchyRank: 1 },
  '37': { label: 'Diabetes with Chronic Complications', coeffCna: 0.166, hierarchyGroup: 'DIABETES', hierarchyRank: 2 },
  '38': { label: 'Diabetes with Glycemic, Unspecified, or No Complications', coeffCna: 0.166, hierarchyGroup: 'DIABETES', hierarchyRank: 3 },
  '48': { label: 'Morbid Obesity', coeffCna: 0.186 },
  '50': { label: 'Amyloidosis, Porphyria, and Other Specified Metabolic Disorders', coeffCna: 0.648 },
  '51': { label: 'Addisons/Cushings/Acromegaly & Specified Endocrine Disorders', coeffCna: 0.510 },
  '62': { label: 'Liver Transplant Status/Complications', coeffCna: 0.376, hierarchyGroup: 'LIVER', hierarchyRank: 1 },
  '63': { label: 'Chronic Liver Failure/End-Stage Liver Disorders', coeffCna: 0.962, hierarchyGroup: 'LIVER', hierarchyRank: 2 },
  '64': { label: 'Cirrhosis of Liver', coeffCna: 0.447, hierarchyGroup: 'LIVER', hierarchyRank: 3 },
  '65': { label: 'Chronic Hepatitis', coeffCna: 0.185, hierarchyGroup: 'LIVER', hierarchyRank: 4 },
  '68': { label: 'Cholangitis and Obstruction of Bile Duct Without Gallstones', coeffCna: 0.388 },
  '79': { label: 'Chronic Pancreatitis', coeffCna: 0.357 },
  '80': { label: 'Crohns Disease (Regional Enteritis)', coeffCna: 0.550, hierarchyGroup: 'IBD', hierarchyRank: 1 },
  '81': { label: 'Ulcerative Colitis', coeffCna: 0.244, hierarchyGroup: 'IBD', hierarchyRank: 2 },
  '93': { label: 'Rheumatoid Arthritis & Inflammatory Rheumatic Disorders', coeffCna: 0.617, hierarchyGroup: 'AUTOIMMUNE_RHEUM', hierarchyRank: 1 },
  '94': { label: 'Systemic Lupus & Connective Tissue Disorders', coeffCna: 0.268, hierarchyGroup: 'AUTOIMMUNE_RHEUM', hierarchyRank: 2 },
  '112': { label: 'Immune Thrombocytopenia & Specified Coagulation Defects', coeffCna: 0.450, hierarchyGroup: 'COAG', hierarchyRank: 2 },
  '125': { label: 'Dementia, Severe', coeffCna: 0.341, hierarchyGroup: 'DEMENTIA', hierarchyRank: 1 },
  '126': { label: 'Dementia, Moderate', coeffCna: 0.341, hierarchyGroup: 'DEMENTIA', hierarchyRank: 2 },
  '127': { label: 'Dementia, Mild or Unspecified', coeffCna: 0.341, hierarchyGroup: 'DEMENTIA', hierarchyRank: 3 },
  '135': { label: 'Drug Use with Psychotic Complications', coeffCna: 0.424, hierarchyGroup: 'SUBSTANCE', hierarchyRank: 1 },
  '136': { label: 'Alcohol Use with Psychotic Complications', coeffCna: 0.424, hierarchyGroup: 'SUBSTANCE', hierarchyRank: 1 },
  '137': { label: 'Drug Use Disorder, Moderate/Severe', coeffCna: 0.424, hierarchyGroup: 'SUBSTANCE', hierarchyRank: 2 },
  '138': { label: 'Drug Use Disorder, Mild, Uncomplicated', coeffCna: 0.423, hierarchyGroup: 'SUBSTANCE', hierarchyRank: 3 },
  '139': { label: 'Alcohol Use Disorder, Moderate/Severe', coeffCna: 0.242, hierarchyGroup: 'SUBSTANCE', hierarchyRank: 4 },
  '151': { label: 'Schizophrenia', coeffCna: 0.511, hierarchyGroup: 'PSYCH', hierarchyRank: 1 },
  '152': { label: 'Psychosis, Except Schizophrenia', coeffCna: 0.484, hierarchyGroup: 'PSYCH', hierarchyRank: 2 },
  '153': { label: 'Personality Disorders; Anorexia/Bulimia', coeffCna: 0.396, hierarchyGroup: 'PSYCH', hierarchyRank: 3 },
  '154': { label: 'Bipolar Disorders without Psychosis', coeffCna: 0.351, hierarchyGroup: 'PSYCH', hierarchyRank: 4 },
  '155': { label: 'Major Depression, Moderate or Severe, without Psychosis', coeffCna: 0.299, hierarchyGroup: 'PSYCH', hierarchyRank: 5 },
  '180': { label: 'Quadriplegia', coeffCna: 1.125, hierarchyGroup: 'SPINAL_PARALYSIS', hierarchyRank: 1 },
  '181': { label: 'Paraplegia', coeffCna: 0.942, hierarchyGroup: 'SPINAL_PARALYSIS', hierarchyRank: 2 },
  '182': { label: 'Spinal Cord Disorders/Injuries', coeffCna: 0.478, hierarchyGroup: 'SPINAL_PARALYSIS', hierarchyRank: 3 },
  '198': { label: 'Multiple Sclerosis', coeffCna: 0.647 },
  '199': { label: 'Parkinson & Degenerative Basal Ganglia Disease', coeffCna: 0.615 },
  '201': { label: 'Seizure Disorders and Convulsions', coeffCna: 0.245 },
  '211': { label: 'Respirator Dependence/Tracheostomy Status', coeffCna: 0.879, hierarchyGroup: 'RESP_FAIL', hierarchyRank: 1 },
  '212': { label: 'Respiratory Arrest', coeffCna: 0.370, hierarchyGroup: 'RESP_FAIL', hierarchyRank: 2 },
  '213': { label: 'Cardio-Respiratory Failure and Shock', coeffCna: 0.370, hierarchyGroup: 'RESP_FAIL', hierarchyRank: 3 },
  '221': { label: 'Heart Transplant Status/Complications', coeffCna: 1.053, hierarchyGroup: 'HF', hierarchyRank: 1 },
  '222': { label: 'End-Stage Heart Failure', coeffCna: 2.505, hierarchyGroup: 'HF', hierarchyRank: 2 },
  '223': { label: 'Heart Failure with Assist Device', coeffCna: 2.505, hierarchyGroup: 'HF', hierarchyRank: 2 },
  '224': { label: 'Acute on Chronic Heart Failure', coeffCna: 0.360, hierarchyGroup: 'HF', hierarchyRank: 3 },
  '225': { label: 'Acute Heart Failure', coeffCna: 0.360, hierarchyGroup: 'HF', hierarchyRank: 3 },
  '226': { label: 'Heart Failure, Except End-Stage and Acute', coeffCna: 0.360, hierarchyGroup: 'HF', hierarchyRank: 4 },
  '227': { label: 'Cardiomyopathy/Myocarditis', coeffCna: 0.189, hierarchyGroup: 'HF', hierarchyRank: 5 },
  '238': { label: 'Specified Heart Arrhythmias', coeffCna: 0.299 },
  '253': { label: 'Hemiplegia/Hemiparesis', coeffCna: 0.387, hierarchyGroup: 'PARALYSIS_LIMB', hierarchyRank: 1 },
  '254': { label: 'Monoplegia, Other Paralytic Syndromes', coeffCna: 0.321, hierarchyGroup: 'PARALYSIS_LIMB', hierarchyRank: 2 },
  '263': { label: 'Atherosclerosis of Extremities w/ Ulceration/Gangrene', coeffCna: 1.118, hierarchyGroup: 'VASCULAR', hierarchyRank: 1 },
  '264': { label: 'Vascular Disease with Complications', coeffCna: 0.455, hierarchyGroup: 'VASCULAR', hierarchyRank: 2 },
  '267': { label: 'Deep Vein Thrombosis and Pulmonary Embolism', coeffCna: 0.294 },
  '276': { label: 'Lung Transplant Status/Complications', coeffCna: 2.531, hierarchyGroup: 'CHR_LUNG', hierarchyRank: 1 },
  '277': { label: 'Cystic Fibrosis', coeffCna: 0.998, hierarchyGroup: 'CHR_LUNG', hierarchyRank: 2 },
  '278': { label: 'Idiopathic Pulmonary Fibrosis & Systemic Sclerosis Lung', coeffCna: 0.818, hierarchyGroup: 'CHR_LUNG', hierarchyRank: 3 },
  '279': { label: 'Severe Persistent Asthma', coeffCna: 0.818, hierarchyGroup: 'CHR_LUNG', hierarchyRank: 4 },
  '280': { label: 'COPD, Interstitial Lung & Other Chronic Lung Disorders', coeffCna: 0.319, hierarchyGroup: 'CHR_LUNG', hierarchyRank: 5 },
  '326': { label: 'Chronic Kidney Disease, Stage 5', coeffCna: 0.815, hierarchyGroup: 'CKD', hierarchyRank: 1 },
  '327': { label: 'Chronic Kidney Disease, Severe (Stage 4)', coeffCna: 0.514, hierarchyGroup: 'CKD', hierarchyRank: 2 },
  '328': { label: 'Chronic Kidney Disease, Moderate (Stage 3B)', coeffCna: 0.127, hierarchyGroup: 'CKD', hierarchyRank: 3 },
  '329': { label: 'Chronic Kidney Disease, Moderate (Stage 3, Except 3B)', coeffCna: 0.127, hierarchyGroup: 'CKD', hierarchyRank: 3 },
  '379': { label: 'Pressure Ulcer w/ Necrosis Through to Muscle/Bone', coeffCna: 1.965, hierarchyGroup: 'PRESSURE_ULCER', hierarchyRank: 1 },
  '380': { label: 'Chronic Ulcer of Skin Through to Bone/Muscle', coeffCna: 1.078, hierarchyGroup: 'CHRONIC_ULCER', hierarchyRank: 1 },
  '381': { label: 'Pressure Ulcer w/ Full Thickness Skin Loss', coeffCna: 1.075, hierarchyGroup: 'PRESSURE_ULCER', hierarchyRank: 2 },
  '382': { label: 'Pressure Ulcer w/ Partial Thickness Skin Loss', coeffCna: 0.838, hierarchyGroup: 'PRESSURE_ULCER', hierarchyRank: 3 },
  '383': { label: 'Chronic Ulcer of Skin, Not Specified to Bone/Muscle', coeffCna: 0.646, hierarchyGroup: 'CHRONIC_ULCER', hierarchyRank: 2 },
  '401': { label: 'Vertebral Fractures without Spinal Cord Injury', coeffCna: 0.522 },
  '405': { label: 'Traumatic Amputations and Complications', coeffCna: 0.598, hierarchyGroup: 'AMPUTATION', hierarchyRank: 1 },
  '409': { label: 'Amputation Status, Lower Limb/Complications', coeffCna: 0.598, hierarchyGroup: 'AMPUTATION', hierarchyRank: 2 },
  '454': { label: 'Stem Cell/Bone Marrow Transplant Status', coeffCna: 1.068 },
  '463': { label: 'Artificial Openings for Feeding or Elimination', coeffCna: 0.673 },
};

export const V28_INTERACTIONS: Record<string, number> = {
  CHR_LUNG_CARD_RESP_FAIL_V28: 0.254,
  DIABETES_HF_V28: 0.112,
  HF_CHR_LUNG_V28: 0.078,
  HF_HCC238_V28: 0.077,
  HF_KIDNEY_V28: 0.176,
};

export const V28_COUNT_TERMS: Record<string, number> = {
  D5: 0.050,
  D6: 0.102,
  D7: 0.188,
  D8: 0.316,
  D9: 0.444,
  D10P: 0.728,
};

/**
 * Verified ICD-10-CM -> CMS-HCC V28 mapping for primary care condition register.
 * Explicitly returns null for known V28 non-mapping codes (e.g. D84.821, Z99.2,
 * Z94.0, N18.9, N18.30, E43/E44, F32.9/F32.A/F32.0, J45.909, I70.20x, Z85.3,
 * Z85.46, Z86.73, Z86.718, Z89.41/42, L89.xx9, K86.81, M80.08XD, E27.3/40,
 * E66.812, Z68.35..39).
 */
export function icd10ToV28Hcc(rawCode: string | null | undefined): string | null {
  if (!rawCode) return null;
  const code = rawCode.trim().toUpperCase();

  // Explicit non-mapping guards (checked before prefix matches)
  if (
    code === 'D84.821' ||
    code === 'Z99.2' ||
    code === 'Z94.0' ||
    code === 'N18.9' ||
    code === 'N18.30' ||
    code === 'N18.1' ||
    code === 'N18.2' ||
    code === 'K86.81' ||
    code === 'J45.909' ||
    code === 'E27.3' ||
    code === 'E27.40' ||
    code === 'E66.812' ||
    code === 'F32.9' ||
    code === 'F32.A' ||
    code === 'F32.0' ||
    code === 'F33.0' ||
    code === 'F10.10' ||
    code.startsWith('E43') ||
    code.startsWith('E44') ||
    code.startsWith('I70.20') ||
    code.startsWith('Z85.3') ||
    code.startsWith('Z85.46') ||
    code.startsWith('Z86.73') ||
    code.startsWith('Z86.71') ||
    code.startsWith('Z89.41') ||
    code.startsWith('Z89.42') ||
    (code.startsWith('L89.') && code.endsWith('9')) ||
    (code.startsWith('M80.08') && (code.endsWith('D') || code.endsWith('G')))
  ) {
    return null;
  }

  // CKD
  if (code.startsWith('N18.5')) return '326';
  if (code.startsWith('N18.4')) return '327';
  if (code.startsWith('N18.32')) return '328';
  if (code.startsWith('N18.31')) return '329';

  // Diabetes (E11.621/E11.52 still contribute DM HCC 37 plus ulcer/PAD HCC separately)
  if (code.startsWith('E10.1') || code.startsWith('E11.1') || code.startsWith('E13.1')) return '36';
  if (code.startsWith('E10.9') || code.startsWith('E11.9') || code.startsWith('E13.9')) return '38';
  if (code.startsWith('E10.') || code.startsWith('E11.') || code.startsWith('E13.')) return '37';

  // Metabolic / endocrine
  if (code.startsWith('E66.01') || code.startsWith('E66.813') || code.startsWith('Z68.4')) return '48';
  if (code.startsWith('E85.82')) return '50';
  if (code.startsWith('E27.1')) return '51';

  // Cardiovascular
  if (code.startsWith('I50.2') || code.startsWith('I50.3') || code.startsWith('I50.4') || code.startsWith('I50.9') || code.startsWith('I11.0') || code.startsWith('I13.0') || code.startsWith('I27.2')) return '226';
  if (code.startsWith('I42')) return '227';
  if (code.startsWith('I48') || code.startsWith('I49.5') || code.startsWith('I44.2') || code.startsWith('I47.2')) return '238';
  if (code.startsWith('I82.5') || code.startsWith('I27.82')) return '267';
  if (code.startsWith('I69.35') || code.startsWith('G81')) return '253';
  if (code.startsWith('I70.23') || code.startsWith('I70.24') || code.startsWith('I70.25') || code.startsWith('I70.26')) return '263';

  // Pulmonary
  if (code.startsWith('J96.1')) return '213';
  if (code.startsWith('J45.5')) return '279';
  if (code.startsWith('J84.1')) return '278';
  if (code.startsWith('J44') || code.startsWith('J43')) return '280';

  // Hepatic & GI
  if (code.startsWith('I85.0') || code.startsWith('I85.1') || code.startsWith('K76.82')) return '63';
  if (code.startsWith('K74.6') || code.startsWith('K70.3')) return '64';
  if (code.startsWith('B18.1') || code.startsWith('B18.2')) return '65';
  if (code.startsWith('K74.3')) return '68';
  if (code.startsWith('K79') || code.startsWith('K86.1')) return '79';
  if (code.startsWith('K50')) return '80';
  if (code.startsWith('K51')) return '81';

  // Behavioral & neurologic
  if (code.startsWith('F32.1') || code.startsWith('F32.2') || code.startsWith('F33.1') || code.startsWith('F33.2')) return '155';
  if (code.startsWith('F31.2') || code.startsWith('F31.5')) return '152';
  if (code.startsWith('F31')) return '154';
  if (code.startsWith('F20') || code.startsWith('F25')) return '151';
  if (code.startsWith('F01') || code.startsWith('F02') || code.startsWith('F03') || code.startsWith('G30')) return '127';
  if (code.startsWith('F10.2')) return '139';
  if (code.startsWith('F11.2')) return '137';
  if (code.startsWith('F11.1')) return '138';
  if (code.startsWith('G40')) return '201';
  if (code.startsWith('G20')) return '199';
  if (code.startsWith('G35')) return '198';

  // Immunologic / MSK / Heme
  if (code.startsWith('M05') || code.startsWith('M06') || code.startsWith('L40.5') || code.startsWith('M45')) return '93';
  if (code.startsWith('M32') || code.startsWith('M31.5') || code.startsWith('M31.6')) return '94';
  if (code.startsWith('M80.08') || code.startsWith('M48.5')) return '401';
  if (code.startsWith('D45') || code.startsWith('D47.3')) return '23';
  if (code.startsWith('D47.1')) return '21';
  if (code.startsWith('D46')) return '19';
  if (code.startsWith('C91.1')) return '22';
  if (code.startsWith('C83')) return '21';
  if (code.startsWith('D69.3')) return '112';
  if (code.startsWith('B20') || code.startsWith('Z21')) return '1';

  // Oncology & status
  if (code.startsWith('C50') || code.startsWith('C61')) return '23';
  if (code.startsWith('C77') || code.startsWith('C78') || code.startsWith('C79')) return '17';
  if (code.startsWith('Z89.43') || code.startsWith('Z89.5') || code.startsWith('Z89.6')) return '409';
  if (code.startsWith('Z93.0')) return '211';
  if (code.startsWith('Z93.')) return '463';
  if (code.startsWith('Z94.1')) return '221';
  if (code.startsWith('Z94.2')) return '276';
  if (code.startsWith('Z94.4')) return '62';
  if (code.startsWith('Z94.81')) return '454';
  if (code.startsWith('L89.') && (code.endsWith('3') || code.endsWith('4') || code.endsWith('0'))) return '379';
  if (code.startsWith('L97') || code.startsWith('I83.0') || code.startsWith('I87.31')) return '383';
  if (code.startsWith('R53.2')) return '180';

  return null;
}

export interface V28ScoreBreakdown {
  activeHccs: string[];
  suppressedHccs: string[];
  diseaseScore: number;
  interactions: Array<{ term: string; value: number }>;
  interactionScore: number;
  countTerm: string | null;
  countScore: number;
  totalDiseaseRaf: number;
  annualRevenueUsd: number;
}

const HF_GROUP = new Set(['221', '222', '223', '224', '225', '226', '227']);
const DM_GROUP = new Set(['36', '37', '38']);
const CKD_GROUP = new Set(['326', '327', '328', '329']);
const CHR_LUNG_GROUP = new Set(['276', '277', '278', '279', '280']);
const RESP_FAIL_GROUP = new Set(['211', '212', '213']);

/** Applies V28 hierarchies, interactions, and D5..D10P count terms to a set of raw HCCs. */
export function scorePatientV28(
  rawHccs: Iterable<string>,
  assumptions: V28PaymentAssumptions = DEFAULT_V28_ASSUMPTIONS,
): V28ScoreBreakdown {
  const unique = [...new Set(rawHccs)].filter((h) => h in V28_HCC_TABLE);
  const suppressed = new Set<string>();

  // Group by hierarchy and suppress lower-ranked (higher hierarchyRank) HCCs.
  // Equal rank (e.g., 328 & 329 both rank 3): deterministic tie-break keeps lower numeric code.
  const bestByGroup = new Map<string, { code: string; rank: number }>();
  for (const code of unique) {
    const def = V28_HCC_TABLE[code]!;
    if (!def.hierarchyGroup || def.hierarchyRank == null) continue;
    const prev = bestByGroup.get(def.hierarchyGroup);
    if (!prev || def.hierarchyRank < prev.rank || (def.hierarchyRank === prev.rank && Number(code) < Number(prev.code))) {
      if (prev) suppressed.add(prev.code);
      bestByGroup.set(def.hierarchyGroup, { code, rank: def.hierarchyRank });
    } else {
      suppressed.add(code);
    }
  }

  const activeHccs = unique.filter((c) => !suppressed.has(c)).sort((a, b) => Number(a) - Number(b));
  const activeSet = new Set(activeHccs);

  let diseaseScore = 0;
  for (const code of activeHccs) {
    diseaseScore += V28_HCC_TABLE[code]!.coeffCna;
  }

  const has = (set: Set<string>): boolean => [...set].some((c) => activeSet.has(c));
  const hasHf = has(HF_GROUP);
  const hasDm = has(DM_GROUP);
  const hasCkd = has(CKD_GROUP);
  const hasLung = has(CHR_LUNG_GROUP);
  const hasRespFail = has(RESP_FAIL_GROUP);
  const hasHcc238 = activeSet.has('238');

  const interactions: Array<{ term: string; value: number }> = [];
  if (hasLung && hasRespFail) interactions.push({ term: 'CHR_LUNG_CARD_RESP_FAIL_V28', value: V28_INTERACTIONS.CHR_LUNG_CARD_RESP_FAIL_V28! });
  if (hasDm && hasHf) interactions.push({ term: 'DIABETES_HF_V28', value: V28_INTERACTIONS.DIABETES_HF_V28! });
  if (hasHf && hasLung) interactions.push({ term: 'HF_CHR_LUNG_V28', value: V28_INTERACTIONS.HF_CHR_LUNG_V28! });
  if (hasHf && hasHcc238) interactions.push({ term: 'HF_HCC238_V28', value: V28_INTERACTIONS.HF_HCC238_V28! });
  if (hasHf && hasCkd) interactions.push({ term: 'HF_KIDNEY_V28', value: V28_INTERACTIONS.HF_KIDNEY_V28! });

  const interactionScore = interactions.reduce((s, i) => s + i.value, 0);

  const count = activeHccs.length;
  let countTerm: string | null = null;
  if (count >= 10) countTerm = 'D10P';
  else if (count >= 5) countTerm = `D${count}`;
  const countScore = countTerm ? (V28_COUNT_TERMS[countTerm] ?? 0) : 0;

  const totalDiseaseRaf = Number((diseaseScore + interactionScore + countScore).toFixed(3));
  const revPerRaf = computeRevenuePerRaf(assumptions);

  return {
    activeHccs,
    suppressedHccs: [...suppressed].sort((a, b) => Number(a) - Number(b)),
    diseaseScore: Number(diseaseScore.toFixed(3)),
    interactions,
    interactionScore: Number(interactionScore.toFixed(3)),
    countTerm,
    countScore,
    totalDiseaseRaf,
    annualRevenueUsd: Math.round(totalDiseaseRaf * revPerRaf),
  };
}

/** True marginal incremental RAF & CY2027 revenue when adding candidate HCCs to a patient's existing HCCs. */
export function computeMarginalRaf(
  existingHccs: Iterable<string>,
  candidateHccs: Iterable<string>,
  assumptions: V28PaymentAssumptions = DEFAULT_V28_ASSUMPTIONS,
): { incrementalRaf: number; incrementalRevenueUsd: number; before: V28ScoreBreakdown; after: V28ScoreBreakdown } {
  const before = scorePatientV28(existingHccs, assumptions);
  const after = scorePatientV28([...existingHccs, ...candidateHccs], assumptions);
  const incrementalRaf = Number((after.totalDiseaseRaf - before.totalDiseaseRaf).toFixed(3));
  const revPerRaf = computeRevenuePerRaf(assumptions);
  return {
    incrementalRaf,
    incrementalRevenueUsd: Math.round(incrementalRaf * revPerRaf),
    before,
    after,
  };
}

export interface CostAvoidanceInput {
  nnt: number | null;
  nntHorizonYears: number | null;
  eventCostSourceUsd: number | null;
  eventCostYear: number | null;
  sourceYearCpiAvg: number | null;
  annualInterventionCostUsd: number | null;
  cpiTargetIndex?: number;
}

export interface CostAvoidanceResult {
  inflatedEventCostUsd: number | null;
  grossAvoidedPer100Usd: number | null;
  grossAvoidedPerPatientYearUsd: number | null;
  netMedicalImpactPerPatientYearUsd: number | null;
}

/** Exact CPI-U inflated NNT x event-cost avoidance formula from the Condition Register workbook. */
export function computeCostAvoidance(input: CostAvoidanceInput): CostAvoidanceResult {
  const { nnt, nntHorizonYears, eventCostSourceUsd, sourceYearCpiAvg, annualInterventionCostUsd } = input;
  const target = input.cpiTargetIndex ?? DEFAULT_V28_ASSUMPTIONS.cpiTargetIndex;
  if (eventCostSourceUsd == null || sourceYearCpiAvg == null || sourceYearCpiAvg <= 0) {
    return {
      inflatedEventCostUsd: null,
      grossAvoidedPer100Usd: null,
      grossAvoidedPerPatientYearUsd: null,
      netMedicalImpactPerPatientYearUsd: null,
    };
  }
  const inflated = (eventCostSourceUsd * target) / sourceYearCpiAvg;
  if (nnt == null || nnt <= 0) {
    return {
      inflatedEventCostUsd: Math.round(inflated),
      grossAvoidedPer100Usd: null,
      grossAvoidedPerPatientYearUsd: null,
      netMedicalImpactPerPatientYearUsd: null,
    };
  }
  const grossPer100 = (100 / nnt) * inflated;
  if (nntHorizonYears == null || nntHorizonYears <= 0) {
    return {
      inflatedEventCostUsd: Math.round(inflated),
      grossAvoidedPer100Usd: Math.round(grossPer100),
      grossAvoidedPerPatientYearUsd: null,
      netMedicalImpactPerPatientYearUsd: null,
    };
  }
  const grossPerPy = inflated / nnt / nntHorizonYears;
  const netPerPy = annualInterventionCostUsd != null ? grossPerPy - annualInterventionCostUsd : null;
  return {
    inflatedEventCostUsd: Math.round(inflated),
    grossAvoidedPer100Usd: Math.round(grossPer100),
    grossAvoidedPerPatientYearUsd: Math.round(grossPerPy),
    netMedicalImpactPerPatientYearUsd: netPerPy != null ? Math.round(netPerPy) : null,
  };
}
