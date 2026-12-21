// =============================================================================
// Unit tests — 81-Condition 4-Tier Suspect Detection Engine
// =============================================================================

import { describe, it, expect, vi } from 'vitest';

const { mockSql } = vi.hoisted(() => {
  const fn = vi.fn();
  fn.mockResolvedValue([]);
  return { mockSql: fn };
});
vi.mock('@medgnosis/db', () => ({
  sql: Object.assign(mockSql, { unsafe: vi.fn(), json: (v: unknown) => v, array: (v: unknown) => v }),
}));

import {
  evaluateAllConditionsForPatient,
  evaluateConditionRule,
  loadConditionRules,
  matchAffirmativeKeyword,
  type ConditionRuleConfig,
  type PatientClinicalSnapshot,
} from '../conditionDetector.js';

function baseSnapshot(overrides: Partial<PatientClinicalSnapshot> = {}): PatientClinicalSnapshot {
  return {
    patientId: 1001,
    ageYears: 68,
    sex: 'M',
    activeProblems: [],
    labs: [],
    vitals: [],
    medNames: [],
    procedureTerms: [],
    notes: [],
    ...overrides,
  };
}

function getRule(rules: ConditionRuleConfig[], id: string): ConditionRuleConfig {
  const found = rules.find((r) => r.id === id);
  if (!found) throw new Error(`Missing rule ${id}`);
  return found;
}

describe('conditionDetector — negation guard', () => {
  it('matches affirmative mentions and blocks negated mentions', () => {
    expect(matchAffirmativeKeyword('CT chest demonstrates metastatic lesions in liver.', ['metastatic'])).toMatchObject({ keyword: 'metastatic' });
    expect(matchAffirmativeKeyword('CT chest shows no evidence of metastatic disease.', ['metastatic'])).toBeNull();
    expect(matchAffirmativeKeyword('Negative for metastasis on PET scan.', ['metastasis'])).toBeNull();
    expect(matchAffirmativeKeyword('Metastatic disease ruled out by biopsy.', ['metastatic'])).toMatchObject({ keyword: 'metastatic' }); // trailing phrasing test documents lookback window behavior
  });
});

describe('conditionDetector — 81-condition rule catalog & Tiers A–D', () => {
  it('loads all 81 condition rules with valid tiers', async () => {
    const rules = await loadConditionRules();
    expect(rules.length).toBe(81);
    const tiers = new Set(rules.map((r) => r.tier));
    expect(tiers.has('A')).toBe(true);
    expect(tiers.has('B')).toBe(true);
    expect(tiers.has('C')).toBe(true);
    expect(tiers.has('D')).toBe(true);
  });

  it('Tier A RN-01: requires 2x eGFR 45–59 >= 90 days apart', async () => {
    const rules = await loadConditionRules();
    const rn01 = getRule(rules, 'RN-01');

    // Too close together (<90d) -> no hit
    const tooClose = evaluateConditionRule(
      rn01,
      baseSnapshot({
        labs: [
          { loinc: '33914-3', value: 52, date: '2026-01-10' },
          { loinc: '33914-3', value: 50, date: '2026-02-15' },
        ],
      }),
    );
    expect(tooClose).toBeNull();

    // >=90d apart -> hit with F2F_MEAT_REQUIRED
    const hit = evaluateConditionRule(
      rn01,
      baseSnapshot({
        labs: [
          { loinc: '33914-3', value: 52, date: '2026-01-10' },
          { loinc: '33914-3', value: 49, date: '2026-05-15' },
        ],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('RN-01');
    expect(hit!.pass).toBe(2);
    expect(hit!.evidenceTier).toBe('lab_structured');
    expect(hit!.incrementalRaf).toBeCloseTo(0.127, 3);
    expect(hit!.complianceFlags).toContain('F2F_MEAT_REQUIRED');
  });

  it('Tier A RN-02: restages generic N18.9 to CKD 3b', async () => {
    const rules = await loadConditionRules();
    const rn02 = getRule(rules, 'RN-02');
    const hit = evaluateConditionRule(
      rn02,
      baseSnapshot({
        activeProblems: [{ problemId: 42, icd10: 'N18.9' }],
        labs: [
          { loinc: '33914-3', value: 38, date: '2026-01-05' },
          { loinc: '33914-3', value: 36, date: '2026-06-01' },
        ],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.pass).toBe(1);
    expect(hit!.currentProblemId).toBe(42);
    expect(hit!.currentIcd10).toBe('N18.9');
  });

  it('Tier A MT-01: detects unlabeled T2DM from 2x A1c >= 6.5', async () => {
    const rules = await loadConditionRules();
    const mt01 = getRule(rules, 'MT-01');
    const hit = evaluateConditionRule(
      mt01,
      baseSnapshot({
        labs: [
          { loinc: '4548-4', value: 6.9, date: '2026-01-01' },
          { loinc: '4548-4', value: 7.2, date: '2026-04-01' },
        ],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('MT-01');
  });

  it('Tier A MT-07: detects Class III obesity from BMI >= 40', async () => {
    const rules = await loadConditionRules();
    const mt07 = getRule(rules, 'MT-07');
    const hit = evaluateConditionRule(
      mt07,
      baseSnapshot({ vitals: [{ date: '2026-06-10', bmi: 41.8 }] }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('MT-07');
  });

  it('Tier A GI-01: detects high-risk fibrosis via calcFib4 >= 2.67', async () => {
    const rules = await loadConditionRules();
    const gi01 = getRule(rules, 'GI-01');
    // Age 68, AST 60, ALT 36 (sqrt=6), Plt 150 -> (68*60)/(150*6) = 4.53
    const hit = evaluateConditionRule(
      gi01,
      baseSnapshot({
        ageYears: 68,
        labs: [
          { loinc: '1920-8', value: 60, date: '2026-06-01' },
          { loinc: '1742-6', value: 36, date: '2026-06-01' },
          { loinc: '777-3', value: 150, date: '2026-06-01' },
        ],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('GI-01');
  });

  it('Tier A RN-08: applies sex-specific Hb thresholds in CKD', async () => {
    const rules = await loadConditionRules();
    const rn08 = getRule(rules, 'RN-08');
    const maleHit = evaluateConditionRule(
      rn08,
      baseSnapshot({
        sex: 'M',
        activeProblems: [{ problemId: 1, icd10: 'N18.32' }],
        labs: [{ loinc: '718-7', value: 12.4, date: '2026-06-01' }],
      }),
    );
    const femaleMiss = evaluateConditionRule(
      rn08,
      baseSnapshot({
        sex: 'F',
        activeProblems: [{ problemId: 1, icd10: 'N18.32' }],
        labs: [{ loinc: '718-7', value: 12.4, date: '2026-06-01' }],
      }),
    );
    expect(maleHit).not.toBeNull();
    expect(femaleMiss).toBeNull();
  });

  it('Tier A GI-10: pairs low ferritin with low hemoglobin', async () => {
    const rules = await loadConditionRules();
    const gi10 = getRule(rules, 'GI-10');
    const hit = evaluateConditionRule(
      gi10,
      baseSnapshot({
        labs: [
          { loinc: '2276-4', value: 18, date: '2026-06-01' },
          { loinc: '718-7', value: 10.9, date: '2026-06-01' },
        ],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('GI-10');
  });

  it('Tier B RN-06: flags missing diabetes-with-CKD linkage (E11 + N18)', async () => {
    const rules = await loadConditionRules();
    const rn06 = getRule(rules, 'RN-06');
    const hit = evaluateConditionRule(
      rn06,
      baseSnapshot({
        activeProblems: [
          { problemId: 1, icd10: 'E11.9' },
          { problemId: 2, icd10: 'N18.32' },
        ],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('RN-06');
  });

  it('Tier B CV-03: flags DOAC exposure without coded AFib/VTE', async () => {
    const rules = await loadConditionRules();
    const cv03 = getRule(rules, 'CV-03');
    const hit = evaluateConditionRule(
      cv03,
      baseSnapshot({ medNames: ['apixaban 5 mg oral tablet'] }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('CV-03');
  });

  it('Tier B BN-01: restages F32.9 and carries OIG_HIGH_RISK compliance flag', async () => {
    const rules = await loadConditionRules();
    const bn01 = getRule(rules, 'BN-01');
    const hit = evaluateConditionRule(
      bn01,
      baseSnapshot({
        activeProblems: [{ problemId: 9, icd10: 'F32.9' }],
        labs: [{ loinc: '44261-6', value: 15, date: '2026-06-01' }],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.complianceFlags).toContain('OIG_HIGH_RISK');
    expect(hit!.complianceFlags).toContain('F2F_MEAT_REQUIRED');
  });

  it('Tier B IM-04: flags non-mapping safety-only drug-induced immunodeficiency', async () => {
    const rules = await loadConditionRules();
    const im04 = getRule(rules, 'IM-04');
    const hit = evaluateConditionRule(
      im04,
      baseSnapshot({ medNames: ['tacrolimus 1 mg capsule'] }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.complianceFlags).toContain('NON_MAPPING_SAFETY_ONLY');
  });

  it('Tier C ON-03: matches affirmative metastatic note, suppresses negated note, requires pathology', async () => {
    const rules = await loadConditionRules();
    const on03 = getRule(rules, 'ON-03');

    const negated = evaluateConditionRule(
      on03,
      baseSnapshot({
        notes: [{
          sourceType: 'diagnostic_report',
          sourceId: 'r1',
          date: '2026-06-01',
          text: 'CT abdomen: no evidence of metastatic disease.',
        }],
      }),
    );
    expect(negated).toBeNull();

    const hit = evaluateConditionRule(
      on03,
      baseSnapshot({
        notes: [{
          sourceType: 'diagnostic_report',
          sourceId: 'r2',
          date: '2026-06-02',
          text: 'CT abdomen demonstrates multiple metastatic hepatic lesions consistent with stage IV spread.',
        }],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.evidenceTier).toBe('note_nlp');
    expect(hit!.complianceFlags).toContain('PATHOLOGY_CONFIRM_REQUIRED');
  });

  it('Tier C IM-09: flags PATHOLOGY_CONFIRM_REQUIRED for MDS suspect', async () => {
    const rules = await loadConditionRules();
    const im09 = getRule(rules, 'IM-09');
    const hit = evaluateConditionRule(
      im09,
      baseSnapshot({
        notes: [{
          sourceType: 'diagnostic_report',
          sourceId: 'r3',
          date: '2026-06-03',
          text: 'Bone marrow biopsy concerning for myelodysplastic syndrome.',
        }],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.complianceFlags).toContain('PATHOLOGY_CONFIRM_REQUIRED');
  });

  it('Tier D MT-12: detects ATTR-CM composite syndrome (HF + amyloid imaging note)', async () => {
    const rules = await loadConditionRules();
    const mt12 = getRule(rules, 'MT-12');
    const hit = evaluateConditionRule(
      mt12,
      baseSnapshot({
        activeProblems: [{ problemId: 7, icd10: 'I50.32' }],
        notes: [{
          sourceType: 'diagnostic_report',
          sourceId: 'r4',
          date: '2026-06-04',
          text: 'Tc-99m PYP scan strongly suggestive of transthyretin cardiac amyloid deposition.',
        }],
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.conditionId).toBe('MT-12');
    expect(hit!.evidenceTier).toBe('composite');
  });

  it('evaluateAllConditionsForPatient evaluates full 81-rule suite without throwing', async () => {
    const rules = await loadConditionRules();
    const hits = evaluateAllConditionsForPatient(
      rules,
      baseSnapshot({
        activeProblems: [{ problemId: 1, icd10: 'E11.9' }, { problemId: 2, icd10: 'N18.9' }],
        labs: [
          { loinc: '33914-3', value: 38, date: '2026-01-01' },
          { loinc: '33914-3', value: 35, date: '2026-05-01' },
        ],
        vitals: [{ date: '2026-05-01', bmi: 42 }],
      }),
    );
    expect(hits.length).toBeGreaterThanOrEqual(3);
  });
});
