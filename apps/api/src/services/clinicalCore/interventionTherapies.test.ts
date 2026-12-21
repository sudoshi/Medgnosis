import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { INTERVENTION_THERAPIES, therapiesForInterventions } from './interventionTherapies.js';
import { checkProposedDrugSafety, type PatientSafetyContext } from './safety.js';

const here = dirname(fileURLToPath(import.meta.url));

function ctx(overrides: Partial<PatientSafetyContext> = {}): PatientSafetyContext {
  return {
    age: 66,
    sex: 'M',
    latestObs: {},
    obsSeries: {},
    medications: [],
    allergies: [],
    listedConditions: [],
    extractedFacts: [],
    lastColonoscopyYears: null,
    knownEvidenceRefs: new Set<string>(),
    ...overrides,
  };
}

describe('intervention therapy mapping', () => {
  it('maps every What-If intervention the cockpit can offer', () => {
    const source = readFileSync(resolve(here, 'patientCockpit.ts'), 'utf8');
    const offered = [...source.matchAll(/id: '(int-[a-z0-9-]+)'/g)].map((m) => m[1]!);

    expect(offered.length).toBeGreaterThan(0);
    expect(offered.filter((id) => !(id in INTERVENTION_THERAPIES))).toEqual([]);
  });

  it('reports ids it cannot map so the commit fails closed', () => {
    const { therapies, unmapped } = therapiesForInterventions(['int-sglt2i', 'int-unknown']);

    expect(therapies).toEqual([{ ingredient: 'empagliflozin', dailyDoseMg: 10, route: 'oral' }]);
    expect(unmapped).toEqual(['int-unknown']);
  });
});

describe('route-aware NSAID nephrotoxicity veto', () => {
  const ckd = ctx({ latestObs: { egfr: 48 } });

  it('vetoes an oral NSAID in CKD', () => {
    expect(checkProposedDrugSafety(ckd, 'diclofenac', 150, { route: 'oral' }).join(' ')).toContain('NEPHROTOXIC_VETO');
  });

  it('treats an unspecified route as systemic', () => {
    expect(checkProposedDrugSafety(ckd, 'ibuprofen', 1200).join(' ')).toContain('NEPHROTOXIC_VETO');
  });

  it('allows the topical substitute in CKD', () => {
    expect(checkProposedDrugSafety(ckd, 'diclofenac', 0, { route: 'topical' })).toEqual([]);
  });

  it('still vetoes a topical NSAID for a documented NSAID allergy', () => {
    const allergic = ctx({
      latestObs: { egfr: 48 },
      allergies: [{ id: 'a1', substance: 'Ibuprofen (angioedema)', drugClass: 'NSAID', reaction: 'angioedema', severity: 'severe' }],
    });

    expect(checkProposedDrugSafety(allergic, 'diclofenac', 0, { route: 'topical' }).join(' ')).toContain('ALLERGY_VETO');
  });
});
