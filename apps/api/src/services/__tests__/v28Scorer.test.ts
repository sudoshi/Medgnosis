import { describe, it, expect } from 'vitest';
import {
  DEFAULT_V28_ASSUMPTIONS,
  computeCostAvoidance,
  computeMarginalRaf,
  computeRevenuePerRaf,
  icd10ToV28Hcc,
  scorePatientV28,
} from '../v28Scorer.js';

describe('CMS-HCC V28 (CY2027) CNA Scoring Engine', () => {
  it('computes exact CY2027 revenue per 1.000 RAF', () => {
    expect(computeRevenuePerRaf(DEFAULT_V28_ASSUMPTIONS)).toBeCloseTo(13581.17, 2);
  });

  it('enforces V28 non-mapping corrections verified in the register', () => {
    const nonMapping = [
      'D84.821', 'Z99.2', 'Z94.0', 'N18.9', 'N18.30', 'N18.1', 'N18.2',
      'E43', 'E44.0', 'F32.9', 'F32.A', 'F32.0', 'F33.0', 'J45.909',
      'I70.201', 'Z85.3', 'Z85.46', 'Z86.73', 'Z86.718', 'Z89.411',
      'L89.119', 'K86.81', 'M80.08XD', 'E27.3', 'E27.40', 'E66.812',
    ];
    for (const code of nonMapping) {
      expect(icd10ToV28Hcc(code), `expected ${code} to be non-mapping`).toBeNull();
    }
  });

  it('maps CKD stages to exact V28 HCCs (329=3a, 328=3b, 327=4, 326=5)', () => {
    expect(icd10ToV28Hcc('N18.31')).toBe('329');
    expect(icd10ToV28Hcc('N18.32')).toBe('328');
    expect(icd10ToV28Hcc('N18.4')).toBe('327');
    expect(icd10ToV28Hcc('N18.5')).toBe('326');
  });

  it('suppresses lower-ranked HCCs within hierarchy groups', () => {
    const res = scorePatientV28(['329', '328', '327', '326', '64', '63', '38', '37']);
    expect(res.activeHccs).toEqual(['37', '63', '326']);
    expect(res.suppressedHccs).toEqual(['38', '64', '327', '328', '329']);
    expect(res.diseaseScore).toBeCloseTo(0.166 + 0.962 + 0.815, 3);
  });

  it('calculates incremental margin for E11.9 -> E11.22 as $0 and Stage 3 -> Stage 4 as +0.387', () => {
    expect(computeMarginalRaf(['38'], ['37']).incrementalRaf).toBe(0);
    expect(computeMarginalRaf(['328'], ['327']).incrementalRaf).toBeCloseTo(0.387, 3);
    expect(computeMarginalRaf(['64'], ['63']).incrementalRaf).toBeCloseTo(0.515, 3);
  });

  it('applies all 5 V28 disease interactions accurately', () => {
    const res = scorePatientV28(['38', '226', '328', '280', '213', '238']);
    const terms = res.interactions.map((i) => i.term).sort();
    expect(terms).toEqual([
      'CHR_LUNG_CARD_RESP_FAIL_V28',
      'DIABETES_HF_V28',
      'HF_CHR_LUNG_V28',
      'HF_HCC238_V28',
      'HF_KIDNEY_V28',
    ]);
    expect(res.interactionScore).toBeCloseTo(0.254 + 0.112 + 0.078 + 0.077 + 0.176, 3);
    expect(res.countTerm).toBe('D6');
    expect(res.countScore).toBe(0.102);
  });

  it('computes NNT x CPI-U cost avoidance matching workbook formulas', () => {
    // RN-01: $91,795 (2017 CPI avg 506.805) -> $115,756, NNT 42, 2.4y, drug $2,142 -> -$994
    const rn01 = computeCostAvoidance({
      nnt: 42,
      nntHorizonYears: 2.4,
      eventCostSourceUsd: 91795,
      eventCostYear: 2017,
      sourceYearCpiAvg: 506.805,
      annualInterventionCostUsd: 2142,
    });
    expect(rn01.inflatedEventCostUsd).toBe(115756);
    expect(rn01.grossAvoidedPerPatientYearUsd).toBe(1148);
    expect(rn01.netMedicalImpactPerPatientYearUsd).toBe(-994);

    // BN-04 Dementia: $2,404 (2015 CPI avg 476.171) -> $3,227, NNT 1, 1y, prog $1,268 -> +$1,959
    const bn04 = computeCostAvoidance({
      nnt: 1,
      nntHorizonYears: 1,
      eventCostSourceUsd: 2404,
      eventCostYear: 2015,
      sourceYearCpiAvg: 476.171,
      annualInterventionCostUsd: 1268,
    });
    expect(bn04.netMedicalImpactPerPatientYearUsd).toBe(1959);
  });
});
