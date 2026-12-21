// Phase A6: missing data must never be rendered as normal.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@medgnosis/db', () => ({ sql: vi.fn(async () => []) }));

import { formatCkmRisk10 } from '@medgnosis/shared';
import { calcKdigoStage } from './calculators.js';
import {
  computeCkmRisk,
  evaluateCanonicalPatient,
  parseSmokingStatus,
  simulatePatientInterventions,
  type CanonicalObservationInput,
  type CanonicalPatientInput,
} from './patientCockpit.js';

const LOINC: Record<string, string> = { sbp: '8480-6', hdl: '2085-9', ldl: '18262-6', egfr: '33914-3', scr: '2160-0' };

function obs(key: string, value: number, date = '2026-06-01T00:00:00Z'): CanonicalObservationInput {
  return { key, loinc: LOINC[key] ?? key, date, value, unit: '' };
}

function patient(overrides: Partial<CanonicalPatientInput> = {}): CanonicalPatientInput {
  return {
    patientId: '9001',
    mrn: 'MRN-9001',
    firstName: 'Real',
    lastName: 'Patient',
    dob: '1958-03-01',
    sex: 'M',
    profile: {},
    observations: [],
    listedConditions: [],
    medications: [],
    allergies: [],
    documents: [],
    ...overrides,
  };
}

describe('CKM risk estimate inputs', () => {
  it('refuses to compute when a required input is missing', () => {
    const risk = computeCkmRisk(66, 'M', { hdl: 50, ldl: 120, egfr: 80 });

    expect(risk).toMatchObject({ inputStatus: 'insufficient', total10: 0, missingInputs: ['SBP'] });
    expect(formatCkmRisk10(risk)).toBe('insufficient data (no SBP)');
  });

  it('computes with assumed optional inputs and says which were assumed', () => {
    const risk = computeCkmRisk(66, 'M', { sbp: 142, hdl: 50, ldl: 120, egfr: 80 });

    expect(risk.inputStatus).toBe('assumed_optional');
    expect(risk.assumedInputs).toEqual(['non-HDL (LDL + 35)', 'uACR', 'HbA1c', 'BMI']);
    expect(risk.total10).toBeGreaterThan(0);
  });

  it('reports complete when every input is measured', () => {
    const risk = computeCkmRisk(66, 'M', { sbp: 142, nonhdl: 150, hdl: 50, egfr: 80, uacr: 12, hba1c: 5.6, bmi: 28 });

    expect(risk.inputStatus).toBe('complete');
    expect(risk.assumedInputs).toEqual([]);
  });
});

describe('KDIGO without albuminuria', () => {
  it('does not assume A1 when uACR is missing', () => {
    expect(calcKdigoStage(50, null)).toMatchObject({ code: 'G3aA?', a: 'A?', risk: 'Moderate Risk' });
    expect(calcKdigoStage(72, null)).toMatchObject({ code: 'G2A?', risk: 'uACR not measured', tone: 'info' });
    expect(calcKdigoStage(25, null)).toMatchObject({ risk: 'Very High' });
  });
});

describe('smoking status (LOINC 72166-2)', () => {
  it.each([
    ['Never smoked tobacco (finding)', 'never'],
    ['Ex-smoker (finding)', 'former'],
    ['Smokes tobacco daily (finding)', 'current'],
    ['Current some day smoker (finding)', 'current'],
    ['Tobacco smoking consumption unknown (finding)', undefined],
  ])('%s -> %s', (text, expected) => {
    expect(parseSmokingStatus(text)).toBe(expected);
  });
});

describe('cockpit evaluation of a patient with sparse data', () => {
  const res = evaluateCanonicalPatient(patient({ observations: [obs('scr', 1.1)] }));
  const prevention = (id: string) => res.preventionItems.find((p) => p.id === id);

  it('marks screening with no available record as needs_history, not overdue', () => {
    expect(prevention('prev-crc')).toMatchObject({ status: 'needs_history', tone: 'info' });
    expect(prevention('prev-pcv21')?.status).toBe('needs_history');
    expect(prevention('prev-shingrix')?.status).toBe('needs_history');
  });

  it('asks for smoking history instead of silently skipping LDCT and AAA', () => {
    expect(prevention('prev-ldct')).toMatchObject({ status: 'needs_history' });
    expect(prevention('prev-aaa')).toMatchObject({ status: 'needs_history' });
    expect(prevention('prev-ldct')?.detail).toMatch(/No smoking history is on file/);
  });

  it('returns no CKM number and no Cockcroft-Gault without measured inputs', () => {
    expect(res.derived.prevent.inputStatus).toBe('insufficient');
    expect(res.derived.cockcroftGault).toBeNull();
  });

  it('keeps the simulation from projecting a risk it could not compute', () => {
    const sim = simulatePatientInterventions(res, []);

    expect(sim.projectedDerived.prevent.inputStatus).toBe('insufficient');
    expect(sim.eventsArrPct).toBe(0);
    expect(sim.apSynthesis).toMatch(/insufficient data/);
  });

  it('skips LDCT and AAA for a documented never-smoker', () => {
    const never = evaluateCanonicalPatient(patient({ profile: { smokingStatus: 'never' } }));

    expect(never.preventionItems.find((p) => p.id === 'prev-ldct')).toBeUndefined();
    expect(never.preventionItems.find((p) => p.id === 'prev-aaa')).toBeUndefined();
  });

  it('keeps current smokers eligible for LDCT (no quit date)', () => {
    const current = evaluateCanonicalPatient(patient({ profile: { packYears: 30 } }));

    expect(current.preventionItems.find((p) => p.id === 'prev-ldct')).toMatchObject({ status: 'overdue' });
  });
});

describe('Layer 4 renal dosing without a body weight', () => {
  it('flags rivaroxaban 20 mg for verification instead of assuming 80 kg', () => {
    const res = evaluateCanonicalPatient(
      patient({
        observations: [obs('scr', 1.6)],
        medications: [
          {
            medId: 'med-1',
            name: 'Rivaroxaban 20 MG Oral Tablet',
            ingredient: 'rivaroxaban',
            drugClass: 'DOAC',
            dailyDoseMg: 20,
            doseText: '20 mg daily',
            source: 'ehr_structured',
          },
        ],
      }),
    );
    const hazardIds = res.safetyHazards.map((h) => h.hazardId);

    expect(hazardIds).toContain('haz-doac-cap-unverified');
    expect(hazardIds).not.toContain('haz-doac-cap');
  });
});
