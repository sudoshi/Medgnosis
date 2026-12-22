// =============================================================================
// Published AHA PREVENT 2024 Golden-Vector Parity (Khan et al., Circulation 2024
// + 2026-10-14 Erratum) & Authoritative eGFR / >30% Discordance Tests (GC-04/05)
// =============================================================================

import { describe, expect, it, vi } from 'vitest';

vi.mock('@medgnosis/db', () => ({ sql: vi.fn(async () => []) }));

import { calcPreventCvd } from './calculators.js';
import {
  evaluateCanonicalPatient,
  resolveAuthoritativeEgfr,
  type CanonicalObservationInput,
  type CanonicalPatientInput,
} from './patientCockpit.js';

describe('AHA PREVENT 2024 published equations — exact preventr golden-vector parity', () => {
  // All 8 vectors independently computed via martingmayer/preventr R/sysdata.rda
  const GOLDEN_VECTORS = [
    {
      name: 'Female 50 base (Khan et al. Circulation 2024 reference example)',
      input: {
        age: 50,
        sex: 'F' as const,
        totalCholesterol: 200,
        hdl: 45,
        sbp: 160,
        diabetes: true,
        currentSmoker: false,
        bmi: 35,
        egfr: 90,
        onBpMeds: true,
        onStatin: false,
      },
      expected: {
        model: 'base',
        thirtyYearValid: true,
        total10: 14.7,
        ascvd10: 9.2,
        hf10: 8.1,
        total30: 53.0,
        ascvd30: 35.4,
        hf30: 39.0,
      },
    },
    {
      name: 'Male 62 full (uACR + HbA1c, missing SDI)',
      input: {
        age: 62,
        sex: 'M' as const,
        totalCholesterol: 202,
        hdl: 42,
        sbp: 146,
        diabetes: true,
        currentSmoker: false,
        bmi: 31.4,
        egfr: 48,
        onBpMeds: true,
        onStatin: true,
        uacr: 145,
        hba1c: 7.4,
      },
      expected: {
        model: 'full',
        thirtyYearValid: false,
        total10: 29.8,
        ascvd10: 18.0,
        hf10: 20.0,
        total30: 53.0,
        ascvd30: 35.0,
        hf30: 41.5,
      },
    },
    {
      name: 'Female 58 uACR CKD',
      input: {
        age: 58,
        sex: 'F' as const,
        totalCholesterol: 210,
        hdl: 52,
        sbp: 138,
        diabetes: false,
        currentSmoker: true,
        bmi: 28.5,
        egfr: 52,
        onBpMeds: true,
        onStatin: false,
        uacr: 85,
      },
      expected: {
        model: 'uacr',
        thirtyYearValid: true,
        total10: 18.2,
        ascvd10: 9.7,
        hf10: 9.6,
        total30: 46.2,
        ascvd30: 26.7,
        hf30: 31.4,
      },
    },
    {
      name: 'Male 55 HbA1c prediabetes (no DM — tests 2026-10-14 erratum order)',
      input: {
        age: 55,
        sex: 'M' as const,
        totalCholesterol: 195,
        hdl: 48,
        sbp: 128,
        diabetes: false,
        currentSmoker: false,
        bmi: 26.2,
        egfr: 88,
        onBpMeds: false,
        onStatin: false,
        hba1c: 6.1,
      },
      expected: {
        model: 'hba1c',
        thirtyYearValid: true,
        total10: 5.1,
        ascvd10: 3.3,
        hf10: 2.0,
        total30: 25.0,
        ascvd30: 15.7,
        hf30: 13.2,
      },
    },
    {
      name: 'Female 45 SDI high deprivation (SBP <110 spline knot)',
      input: {
        age: 45,
        sex: 'F' as const,
        totalCholesterol: 185,
        hdl: 55,
        sbp: 105,
        diabetes: false,
        currentSmoker: true,
        bmi: 22.4,
        egfr: 105,
        onBpMeds: false,
        onStatin: false,
        sdiDecile: 8,
      },
      expected: {
        model: 'sdi',
        thirtyYearValid: true,
        total10: 1.8,
        ascvd10: 1.1,
        hf10: 0.8,
        total30: 11.8,
        ascvd30: 6.5,
        hf30: 6.3,
      },
    },
    {
      name: 'Male 71 full complete (uACR + HbA1c + SDI decile 5)',
      input: {
        age: 71,
        sex: 'M' as const,
        totalCholesterol: 175,
        hdl: 38,
        sbp: 152,
        diabetes: true,
        currentSmoker: true,
        bmi: 33.0,
        egfr: 38,
        onBpMeds: true,
        onStatin: true,
        uacr: 320,
        hba1c: 8.2,
        sdiDecile: 5,
      },
      expected: {
        model: 'full',
        thirtyYearValid: false,
        total10: 49.3,
        ascvd10: 29.3,
        hf10: 44.5,
        total30: 46.3,
        ascvd30: 27.6,
        hf30: 41.5,
      },
    },
    {
      name: 'Female 35 base young low risk',
      input: {
        age: 35,
        sex: 'F' as const,
        totalCholesterol: 170,
        hdl: 65,
        sbp: 108,
        diabetes: false,
        currentSmoker: false,
        bmi: 21.5,
        egfr: 115,
        onBpMeds: false,
        onStatin: false,
      },
      expected: {
        model: 'base',
        thirtyYearValid: true,
        total10: 0.3,
        ascvd10: 0.2,
        hf10: 0.1,
        total30: 2.1,
        ascvd30: 1.3,
        hf30: 1.1,
      },
    },
    {
      name: 'Male 78 base elderly high risk',
      input: {
        age: 78,
        sex: 'M' as const,
        totalCholesterol: 240,
        hdl: 35,
        sbp: 170,
        diabetes: true,
        currentSmoker: true,
        bmi: 36.0,
        egfr: 28,
        onBpMeds: true,
        onStatin: true,
      },
      expected: {
        model: 'base',
        thirtyYearValid: false,
        total10: 53.8,
        ascvd10: 38.4,
        hf10: 47.9,
        total30: 36.6,
        ascvd30: 25.3,
        hf30: 28.7,
      },
    },
  ];

  for (const vec of GOLDEN_VECTORS) {
    it(`matches preventr reference exactly: ${vec.name}`, () => {
      const actual = calcPreventCvd(vec.input);
      expect(actual).toEqual(vec.expected);
    });
  }
});

describe('Authoritative eGFR selection & >30% discordance rule (GC-05 / A11)', () => {
  const NOW = Date.parse('2026-12-22T00:00:00Z');
  const obs = (key: string, loinc: string, value: number, date: string): CanonicalObservationInput => ({
    key,
    loinc,
    value,
    date,
    unit: key === 'scr' ? 'mg/dL' : 'mL/min',
  });

  it('prefers fresh (<=365d) lab-reported eGFR and flags >30% discordance against CKD-EPI 2021', () => {
    // Mimics prod patient 5001: lab-reported eGFR 75 (G2) vs SCr 3.9 -> CKD-EPI ~16.5 (G4)
    const res = resolveAuthoritativeEgfr(
      [obs('egfr', '33914-3', 75, '2026-10-01T00:00:00Z')],
      [obs('scr', '2160-0', 3.9, '2026-10-01T00:00:00Z')],
      62,
      'M',
      NOW,
    );
    expect(res.source).toBe('lab_reported');
    expect(res.authoritative).toBe(75);
    expect(res.computed).toBeLessThan(20);
    expect(res.discordant).toBe(true);
    expect(res.discordancePct).toBeGreaterThan(70);
  });

  it('falls back to CKD-EPI 2021 when lab-reported eGFR is older than 365 days and SCr is present', () => {
    const res = resolveAuthoritativeEgfr(
      [obs('egfr', '33914-3', 82, '2024-05-01T00:00:00Z')],
      [obs('scr', '2160-0', 1.8, '2026-11-15T00:00:00Z')],
      62,
      'M',
      NOW,
    );
    expect(res.source).toBe('ckd_epi_2021');
    expect(res.authoritative).toBe(res.computed);
    expect(res.authoritative).toBeLessThan(50);
    expect(res.discordant).toBe(true);
  });

  it('unifies display, KDIGO staging, and surfaces discordance badge on cockpit evaluation', () => {
    const pt: CanonicalPatientInput = {
      patientId: '5001',
      mrn: 'MRN-5001',
      firstName: 'Discordant',
      lastName: 'Patient',
      dob: '1964-01-01',
      sex: 'M',
      profile: {},
      observations: [
        obs('egfr', '33914-3', 75, '2026-10-01T00:00:00Z'),
        obs('scr', '2160-0', 3.9, '2026-10-01T00:00:00Z'),
      ],
      listedConditions: [],
      medications: [],
      allergies: [],
      documents: [],
    };
    const evaluated = evaluateCanonicalPatient(pt);

    // Display eGFR and KDIGO staging MUST both use the same authoritative value (75 -> G2)
    expect(evaluated.derived.ckdEpiEgfr).toBe(75);
    expect(evaluated.derived.egfrSource).toBe('lab_reported');
    expect(evaluated.derived.kdigo?.g).toBe('G2');
    expect(evaluated.derived.egfrDiscordant).toBe(true);
    expect(evaluated.patient.subflags.some((f) => f.label.includes('eGFR Discordance'))).toBe(true);
    const renal = evaluated.organPanels.find((p) => p.key === 'renal');
    expect(renal?.derivedBadges.some((b) => b.label === 'eGFR Discordance')).toBe(true);
  });

  it('does not flag discordance when reported and CKD-EPI 2021 agree within 30%', () => {
    const res = resolveAuthoritativeEgfr(
      [obs('egfr', '33914-3', 54, '2026-11-01T00:00:00Z')],
      [obs('scr', '2160-0', 1.47, '2026-11-01T00:00:00Z')],
      62,
      'M',
      NOW,
    );
    expect(res.discordant).toBe(false);
    expect(res.discordancePct).toBeLessThan(5);
  });
});
