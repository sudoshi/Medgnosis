// =============================================================================
// Medgnosis × Aetheris — Layer 2 Deterministic Clinical Core & Layer 4
// Adversarial Safety Gate Parity Test Suite (matches Python reference vectors).
// =============================================================================

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@medgnosis/db', () => ({
  sql: vi.fn(async () => []),
}));
import {
  calcCha2ds2Vasc,
  calcCkdEpi2021,
  calcCockcroftGault,
  calcDeRitis,
  calcFib4,
  calcKdigoStage,
  calcPreventCvd,
} from './calculators.js';
import { classifyDrug, extractIngredient, LOINC_TO_KEY, normalizeUnit } from './terminology.js';
import {
  buildSafetyContext,
  evaluateCanonicalPatient,
  simulatePatientInterventions,
  type CanonicalObservationInput,
  type CanonicalPatientInput,
  type ClinicalProfileMeta,
} from './patientCockpit.js';
import { verifyClinicalSynthesis } from './safety.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEED_DIR = resolve(
  __dirname,
  '../../../../../aetheris/aegis-clinical-engine/data/fhir_seed/patients',
);

function loadArchetypeInput(slug: string): CanonicalPatientInput {
  const bundle = JSON.parse(readFileSync(resolve(SEED_DIR, `${slug}.json`), 'utf-8')) as {
    entry: Array<{ resource: Record<string, unknown> }>;
  };
  const resources = bundle.entry.map((e) => e.resource);
  const pt = resources.find((r) => r['resourceType'] === 'Patient')!;
  const mrn = ((pt['identifier'] as Array<{ value: string }>)[0]?.value ?? slug);
  const name = (pt['name'] as Array<{ family: string; given: string[] }>)[0];
  const ext = (pt['extension'] as Array<{ url: string; valueString: string }>)?.find(
    (e) => e.url === 'https://aetheris.clinical/ext/clinical-profile',
  );
  const profile: ClinicalProfileMeta = ext ? { ...(JSON.parse(ext.valueString) as ClinicalProfileMeta), slug } : { slug };

  const observations: CanonicalObservationInput[] = [];
  for (const r of resources.filter((x) => x['resourceType'] === 'Observation')) {
    const coding = ((r['code'] as { coding?: Array<{ code: string }> })?.coding ?? [])[0];
    const vq = r['valueQuantity'] as { value?: number; unit?: string } | undefined;
    if (!coding?.code || typeof vq?.value !== 'number') continue;
    const key = LOINC_TO_KEY[coding.code];
    if (!key) continue;
    observations.push({
      key,
      loinc: coding.code,
      date: String(r['effectiveDateTime'] ?? '2026-12-01T00:00:00Z'),
      value: vq.value,
      unit: vq.unit ?? '',
      sourceRef: `Observation/${String(r['id'])}`,
    });
  }

  const listedConditions = resources
    .filter((x) => x['resourceType'] === 'Condition')
    .map((c) => {
      const codeObj = c['code'] as { text?: string; coding?: Array<{ system?: string; code?: string }> };
      const icd = codeObj.coding?.find((x) => x.system?.includes('icd'))?.code ?? codeObj.coding?.[0]?.code ?? 'R69';
      return {
        conditionId: String(c['id']),
        name: codeObj.text ?? icd,
        icd10: icd,
        onsetDate: '2022-01-01',
        status: 'ACTIVE',
        controlStatus: 'active' as const,
        summary: 'Documented in EHR',
      };
    });

  const medications = resources
    .filter((x) => x['resourceType'] === 'MedicationRequest')
    .map((m) => {
      const mc = m['medicationCodeableConcept'] as { text?: string };
      const doseExt = (m['extension'] as Array<{ url: string; valueDecimal?: number }> | undefined)?.find(
        (e) => e.url === 'https://aetheris.clinical/ext/daily-dose-mg',
      );
      const medName = mc.text ?? 'Unknown';
      const ing = extractIngredient(medName);
      return {
        medId: String(m['id']),
        name: medName,
        ingredient: ing,
        drugClass: classifyDrug(ing),
        dailyDoseMg: doseExt?.valueDecimal ?? 0,
        doseText: ((m['dosageInstruction'] as Array<{ text?: string }>)?.[0]?.text ?? 'PO daily'),
        source: 'ehr_structured' as const,
      };
    });

  const allergies = resources
    .filter((x) => x['resourceType'] === 'AllergyIntolerance')
    .map((a) => {
      const text = (a['code'] as { text?: string })?.text ?? 'Allergy';
      const ing = extractIngredient(text);
      return {
        id: String(a['id']),
        substance: text,
        drugClass: classifyDrug(ing),
        reaction: 'Documented intolerance',
        severity: 'moderate',
      };
    });

  const documents = resources
    .filter((x) => x['resourceType'] === 'DocumentReference')
    .map((d) => {
      const att = ((d['content'] as Array<{ attachment?: { data?: string } }>)?.[0]?.attachment);
      const decoded = att?.data ? Buffer.from(att.data, 'base64').toString('utf-8') : '';
      return {
        docId: String(d['id']),
        title: (d['type'] as { text?: string })?.text ?? 'Note',
        author: ((d['author'] as Array<{ display?: string }>)?.[0]?.display) ?? 'Care Team',
        date: String(d['date'] ?? '2026-12-20T00:00:00Z'),
        text: decoded,
      };
    });

  return {
    patientId: slug,
    mrn,
    firstName: name.given[0],
    lastName: name.family,
    dob: String(pt['birthDate']),
    sex: String(pt['gender']).toLowerCase() === 'female' ? 'F' : 'M',
    profile,
    observations,
    listedConditions,
    medications,
    allergies,
    documents,
  };
}

describe('Layer 2A Deterministic Calculators (Python Reference Vector Parity)', () => {
  it('computes CKD-EPI 2021 eGFR for Marcus Vance', () => {
    expect(calcCkdEpi2021(1.47, 62, 'M')).toBeCloseTo(53.5, 0);
  });

  it('computes FIB-4 and De Ritis ratio for Marcus Vance', () => {
    expect(calcFib4(62, 47, 64, 172)).toBe(2.12);
    expect(calcDeRitis(47, 64)).toBe(0.73);
  });

  it('classifies KDIGO 2024 G/A stages accurately', () => {
    expect(calcKdigoStage(54, 64)).toMatchObject({ code: 'G3aA2', risk: 'High Risk' });
    expect(calcKdigoStage(38, 410)).toMatchObject({ code: 'G3bA3', risk: 'Very High' });
  });

  it('computes published AHA PREVENT 2024 10-Yr and 30-Yr CVD risk (full model)', () => {
    const res = calcPreventCvd({
      age: 62,
      sex: 'M',
      sbp: 146,
      nonhdl: 164,
      hdl: 37,
      egfr: 54,
      uacr: 64,
      hba1c: 6.8,
      bmi: 29.3,
      diabetes: true,
      onBpMeds: true,
    });
    expect(res.model).toBe('full');
    expect(res.total10).toBeGreaterThan(20);
    expect(res.ascvd10).toBeGreaterThan(10);
    expect(res.hf10).toBeGreaterThan(10);
    expect(res.total30).toBeGreaterThan(res.total10);
  });

  it('computes CHA2DS2-VASc and Cockcroft-Gault CrCl', () => {
    expect(calcCha2ds2Vasc({ age: 71, sex: 'M', chf: true, htn: true, dm: false })).toBe(3);
    expect(calcCockcroftGault(1.38, 71, 96.4, 'M')).toBeGreaterThan(55);
  });

  it('normalizes SI UCUM units deterministically', () => {
    const scr = normalizeUnit('scr', 130, 'umol/L');
    expect(scr.unit).toBe('mg/dL');
    expect(Math.abs(scr.value - 1.47)).toBeLessThanOrEqual(0.02);

    const wt = normalizeUnit('weight', 204.6, 'lbs');
    expect(wt.unit).toBe('kg');
    expect(Math.abs(wt.value - 92.8)).toBeLessThanOrEqual(0.2);
  });
});

describe('Golden Archetype End-to-End De-Obfuscation & Layer 4 Safety Gate', () => {
  it('de-obfuscates Marcus Vance (OTC Ibuprofen -> Triple Whammy, GI Anemia, 4 Unlisted Dx, What-If ARR)', () => {
    const input = loadArchetypeInput('marcus-vance');
    const res = evaluateCanonicalPatient(input);

    expect(
      res.extractedFacts.some(
        (f) => f.category === 'otc_medication' && f.payload['drug'] === 'ibuprofen',
      ),
    ).toBe(true);

    const hazardIds = new Set(res.safetyHazards.map((h) => h.hazardId));
    expect(hazardIds.has('haz-triple-whammy')).toBe(true);
    expect(hazardIds.has('haz-gi-anemia')).toBe(true);

    const unlistedIcds = new Set(res.unlistedConditions.map((c) => c.icd10));
    for (const icd of ['N18.31', 'E11.9', 'K76.0', 'D50.9']) {
      expect(unlistedIcds.has(icd)).toBe(true);
    }
    expect(res.derived.fib4).toBe(2.12);
    expect(res.derived.egfrSlope).toBeLessThanOrEqual(-9.0);

    // What-If simulator reduces PREVENT 10Y risk and generates A&P + AVS
    const sim = simulatePatientInterventions(
      res,
      res.interventions.map((i) => i.id),
    );
    expect(sim.projectedDerived.prevent.total10).toBeLessThan(res.derived.prevent.total10);
    expect(sim.eventsArrPct).toBeGreaterThan(0);
    expect(sim.apSynthesis).toContain('ASSESSMENT & PLAN');
    expect(sim.patientAvs).toContain('Marcus');
  });

  it('flags Elena Morales renal cap breach, hyperkalemia, Triple Whammy, and KDIGO G3bA3', () => {
    const res = evaluateCanonicalPatient(loadArchetypeInput('elena-morales'));
    const hazardIds = new Set(res.safetyHazards.map((h) => h.hazardId));
    expect(hazardIds.has('haz-metformin-cap')).toBe(true);
    expect(hazardIds.has('haz-hyperkalemia')).toBe(true);
    expect(hazardIds.has('haz-triple-whammy')).toBe(true);
    expect(res.derived.kdigo?.code).toBe('G3bA3');
  });

  it('extracts David Okafor external ECG AFib and flags stroke gap + HFpEF', () => {
    const res = evaluateCanonicalPatient(loadArchetypeInput('david-okafor'));
    expect(res.extractedFacts.some((f) => f.category === 'external_ecg_dx')).toBe(true);
    expect(res.safetyHazards.some((h) => h.hazardId === 'haz-afib-nodoac')).toBe(true);
    const unlistedIcds = new Set(res.unlistedConditions.map((c) => c.icd10));
    expect(unlistedIcds.has('I48.0')).toBe(true);
    expect(unlistedIcds.has('I50.30')).toBe(true);
  });

  it('enforces negation guard on Priya Nair ("Denies NSAID use") and catches hypothyroid-LDL trap', () => {
    const res = evaluateCanonicalPatient(loadArchetypeInput('priya-nair'));
    expect(res.extractedFacts.some((f) => f.category === 'otc_medication')).toBe(false);
    expect(res.safetyHazards.some((h) => h.hazardId === 'haz-thyroid-lipid-trap')).toBe(true);
    expect(res.unlistedConditions.some((c) => c.icd10 === 'E03.9')).toBe(true);
  });

  it('executes all 4 Adversarial Layer 4 Safety Gate Vetoes deterministically', () => {
    // 1. Allergy Veto (Lisinopril for Marcus Vance)
    const { ctx: ctxM } = buildSafetyContext(loadArchetypeInput('marcus-vance'));
    const algVeto = verifyClinicalSynthesis(ctxM, {
      proposedTherapies: [{ ingredient: 'lisinopril', dailyDoseMg: 10 }],
    });
    expect(algVeto.status).toBe('vetoed');
    expect(algVeto.vetoReasons.some((r) => r.includes('ALLERGY_VETO'))).toBe(true);

    // 2. Hallucinated numeric eGFR + fabricated FHIR reference
    const halVeto = verifyClinicalSynthesis(ctxM, {
      numericClaims: [{ key: 'egfr', value: 79 }],
      evidenceRefs: ['Observation/fake-hallucinated-999'],
    });
    expect(halVeto.status).toBe('vetoed');
    expect(halVeto.vetoReasons.some((r) => r.includes('NUMERIC_MISMATCH'))).toBe(true);
    expect(halVeto.vetoReasons.some((r) => r.includes('PROVENANCE_HALLUCINATION'))).toBe(true);

    // 3. Renal Cap + Hyperkalemia Veto on Elena Morales
    const { ctx: ctxE } = buildSafetyContext(loadArchetypeInput('elena-morales'));
    const elenaVeto = verifyClinicalSynthesis(ctxE, {
      proposedTherapies: [
        { ingredient: 'metformin', dailyDoseMg: 2000 },
        { ingredient: 'spironolactone', dailyDoseMg: 50 },
      ],
    });
    expect(elenaVeto.status).toBe('vetoed');
    expect(elenaVeto.vetoReasons.some((r) => r.includes('RENAL_CAP_VETO'))).toBe(true);
    expect(elenaVeto.vetoReasons.some((r) => r.includes('HYPERKALEMIA_VETO'))).toBe(true);

    // 4. Premature Statin Veto on untreated hypothyroid Priya Nair
    const { ctx: ctxP } = buildSafetyContext(loadArchetypeInput('priya-nair'));
    const priyaVeto = verifyClinicalSynthesis(ctxP, {
      proposedTherapies: [{ ingredient: 'atorvastatin', dailyDoseMg: 40 }],
    });
    expect(priyaVeto.status).toBe('vetoed');
    expect(priyaVeto.vetoReasons.some((r) => r.includes('HYPOTHYROID_MYOPATHY_VETO'))).toBe(true);
  });
});
