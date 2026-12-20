/**
 * AETHERIS // Multi-Patient Clinical Reasoning, Normalization & Simulation Engine
 * Supports ALL synthetic patient archetypes in PATIENT_RECORDS (default: Marcus Vance)
 * Pure deterministic clinical science calculations (KDIGO, FIB-4, PREVENT, Z_ref, FHIR R4)
 */

import { TIMEPOINT_YEARS } from '../data/patient-data.js';
import { PATIENT_RECORDS } from '../data/patient-registry.js';

export function getPatientRecord(patientId = 'marcus-vance') {
  return PATIENT_RECORDS[patientId] || PATIENT_RECORDS['marcus-vance'];
}

/** Build fast lookup map for every analyte by ID within a patient record */
export function getAnalyteMap(record = getPatientRecord()) {
  const map = new Map();
  for (const panel of record.organPanels) {
    for (const a of panel.analytes) {
      map.set(a.id, { ...a, panelId: panel.id });
    }
  }
  return map;
}

/**
 * Physiological Reference-Deviation Score Z_ref
 * Maps any analyte's normal corridor [low, high] into [-1.0, +1.0],
 * preserving directional clinical semantics for multi-analyte organ overlay charts.
 */
export function normalizeAnalyteValue(analyte, value) {
  const { low, high, id } = analyte;

  if (id === 'uacr') {
    if (value <= 30) return -0.8 + (value / 30) * 1.7;
    return Math.min(2.55, 1.0 + Math.log10(value / 30) * 1.4);
  }
  if (id === 'egfr') {
    if (value >= 60) return -0.95 + Math.min(1, (value - 60) / 45) * 1.8;
    return Math.max(-2.55, -1.0 - ((60 - value) / 14) * 1.0);
  }
  if (id === 'hba1c') {
    if (value <= 5.6) return -0.8 + ((value - 4.5) / 1.1) * 1.7;
    return Math.min(2.55, 1.0 + (value - 5.6) * 0.72);
  }
  if (id === 'hscrp') {
    if (value <= 2.0) return -0.7 + (value / 2.0) * 1.6;
    return Math.min(2.5, 1.0 + (value - 2.0) * 0.65);
  }
  if (id === 'bnp') {
    if (value <= 125) return -0.8 + (value / 125) * 1.7;
    return Math.min(2.5, 1.0 + Math.log10(value / 125) * 1.6);
  }
  if (id === 'tsh') {
    if (value >= 0.4 && value <= 4.5) return -0.9 + ((value - 0.4) / 4.1) * 1.8;
    if (value > 4.5) return Math.min(2.5, 1.0 + (value - 4.5) * 0.22);
    return -1.5;
  }

  const mid = (low + high) / 2;
  const halfSpan = Math.max(0.001, (high - low) / 2);
  const raw = (value - mid) / halfSpan;
  return Math.max(-2.55, Math.min(2.55, raw));
}

/** Classify an analyte's current clinical flag state */
export function evaluateAnalyteStatus(analyte, value) {
  const { low, high, polarity, driftFlag } = analyte;
  if (polarity === 'high-bad') {
    if (value > high) return { status: 'critical', flagText: 'HIGH ↑', dir: 'high' };
  } else if (polarity === 'low-bad') {
    if (value < low) return { status: 'critical', flagText: 'LOW ↓', dir: 'low' };
  } else {
    if (value > high) return { status: 'critical', flagText: 'HIGH ↑', dir: 'high' };
    if (value < low) return { status: 'critical', flagText: 'LOW ↓', dir: 'low' };
  }

  if (driftFlag) {
    return { status: 'caution', flagText: driftFlag, dir: 'drift' };
  }

  return { status: 'nominal', flagText: 'OK', dir: 'ok' };
}

/** Compute ordinary least squares slope (units/year) for longitudinal values */
export function computeAnnualSlope(values) {
  const n = values.length;
  const xs = TIMEPOINT_YEARS;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (values[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

/**
 * Compute simulated 6-month physiological state for ANY patient record
 */
export function computeClinicalSimulation(activeIds = [], previewId = null, record = getPatientRecord()) {
  const combinedIds = new Set(activeIds);
  if (previewId) combinedIds.add(previewId);

  const selected = record.interventions.filter((item) => combinedIds.has(item.id));
  const analyteMap = getAnalyteMap(record);
  const pat = record.patient;

  // Baseline current values
  const base = {};
  for (const [id, a] of analyteMap.entries()) {
    base[id] = a.values[a.values.length - 1];
  }
  base.sbp = pat.vitals.sbp.current;
  base.dbp = pat.vitals.dbp.current;
  base.weight = pat.vitals.weight.current;
  base.bmi = pat.vitals.bmi.current;

  const proj = { ...base };
  let uacrMult = 1.0;
  let ldlMult = 1.0;
  let tgMult = 1.0;
  let hscrpMult = 1.0;
  let egfrSlopeBonus = 0;
  let hfRiskMult = 1.0;
  let tripleWhammyResolved = false;

  for (const intv of selected) {
    const d = intv.deltas || {};
    if (d.egfr && proj.egfr !== undefined) proj.egfr += d.egfr;
    if (d.scr && proj.scr !== undefined) proj.scr += d.scr;
    if (d.bun && proj.bun !== undefined) proj.bun += d.bun;
    if (d.k && proj.k !== undefined) proj.k += d.k;
    if (d.sbp) proj.sbp += d.sbp;
    if (d.dbp) proj.dbp += d.dbp;
    if (d.hgb && proj.hgb !== undefined) proj.hgb += d.hgb;
    if (d.hct && proj.hct !== undefined) proj.hct += d.hct;
    if (d.mcv && proj.mcv !== undefined) proj.mcv += d.mcv;
    if (d.rdw && proj.rdw !== undefined) proj.rdw += d.rdw;
    if (d.hba1c && proj.hba1c !== undefined) proj.hba1c += d.hba1c;
    if (d.fpg && proj.fpg !== undefined) proj.fpg += d.fpg;
    if (d.weight) proj.weight += d.weight;
    if (d.uric && proj.uric !== undefined) proj.uric += d.uric;
    if (d.alt && proj.alt !== undefined) proj.alt += d.alt;
    if (d.ast && proj.ast !== undefined) proj.ast += d.ast;
    if (d.ggt && proj.ggt !== undefined) proj.ggt += d.ggt;
    if (d.hdl && proj.hdl !== undefined) proj.hdl += d.hdl;
    if (d.tsh && proj.tsh !== undefined) proj.tsh += d.tsh;
    if (d.ft4 && proj.ft4 !== undefined) proj.ft4 += d.ft4;

    if (d.uacrPct) uacrMult *= (1 + d.uacrPct);
    if (d.ldlPct) ldlMult *= (1 + d.ldlPct);
    if (d.tgPct) tgMult *= (1 + d.tgPct);
    if (d.hscrpPct) hscrpMult *= (1 + d.hscrpPct);
    if (d.egfrSlopeBonus) egfrSlopeBonus += d.egfrSlopeBonus;
    if (d.hfRiskMultiplier) hfRiskMult *= d.hfRiskMultiplier;
    if (intv.resolvesTripleWhammy) tripleWhammyResolved = true;
  }

  // Clamp and round smoothly
  if (base.uacr !== undefined) proj.uacr = Math.max(10, Math.round(base.uacr * uacrMult));
  if (base.ldl !== undefined) proj.ldl = Math.max(42, Math.round(base.ldl * ldlMult));
  if (base.tg !== undefined) proj.tg = Math.max(85, Math.round(base.tg * tgMult));
  if (base.hscrp !== undefined) proj.hscrp = Math.max(0.6, +(base.hscrp * hscrpMult).toFixed(1));
  if (proj.hdl !== undefined) proj.hdl = Math.min(72, Math.round(proj.hdl));
  if (proj.ldl !== undefined && proj.tg !== undefined) proj.nonhdl = Math.round(proj.ldl + proj.tg / 5);

  if (proj.egfr !== undefined) proj.egfr = Math.min(92, Math.round(proj.egfr));
  if (proj.scr !== undefined) proj.scr = Math.max(0.75, +proj.scr.toFixed(2));
  if (proj.bun !== undefined) proj.bun = Math.max(11, Math.round(proj.bun));
  if (proj.k !== undefined) proj.k = Math.max(3.8, Math.min(5.5, +proj.k.toFixed(2)));
  if (proj.tsh !== undefined) proj.tsh = Math.max(1.2, +proj.tsh.toFixed(1));
  if (proj.ft4 !== undefined) proj.ft4 = Math.min(1.5, +proj.ft4.toFixed(2));
  if (proj.bnp !== undefined && hfRiskMult < 0.85) proj.bnp = Math.round(base.bnp * 0.62);

  proj.sbp = Math.max(112, Math.round(proj.sbp));
  proj.dbp = Math.max(68, Math.round(proj.dbp));
  if (proj.hba1c !== undefined) proj.hba1c = Math.max(5.3, +proj.hba1c.toFixed(1));
  if (proj.fpg !== undefined) proj.fpg = Math.max(88, Math.round(proj.fpg));
  if (proj.alt !== undefined) proj.alt = Math.max(20, Math.round(proj.alt));
  if (proj.ast !== undefined) proj.ast = Math.max(18, Math.round(proj.ast));
  if (proj.ggt !== undefined) proj.ggt = Math.max(24, Math.round(proj.ggt));
  if (proj.uric !== undefined) proj.uric = Math.max(4.5, +proj.uric.toFixed(1));
  if (proj.hgb !== undefined) proj.hgb = Math.min(15.2, +proj.hgb.toFixed(1));
  if (proj.hct !== undefined) proj.hct = Math.min(45.0, +proj.hct.toFixed(1));
  if (proj.mcv !== undefined) proj.mcv = Math.min(92, Math.round(proj.mcv));
  if (proj.rdw !== undefined) proj.rdw = Math.max(12.6, +proj.rdw.toFixed(1));
  proj.weight = Math.max(58, +proj.weight.toFixed(1));
  proj.bmi = +(proj.weight / ((pat.vitals.heightCm / 100) ** 2)).toFixed(1);

  const egfrAnalyte = analyteMap.get('egfr');
  const egfrBaselineSlope = egfrAnalyte ? computeAnnualSlope(egfrAnalyte.values) : -1.0;
  const egfrProjSlope = Math.min(-0.8, +(egfrBaselineSlope + egfrSlopeBonus).toFixed(1));

  const calcFib4 = (ast, alt, plt) => {
    if (!ast || !alt || !plt) return 1.0;
    return +((pat.age * ast) / (plt * Math.sqrt(alt))).toFixed(2);
  };
  const baseFib4 = calcFib4(base.ast, base.alt, base.plt);
  const projFib4 = calcFib4(proj.ast, proj.alt, proj.plt);

  const baseDeRitis = base.alt ? +(base.ast / base.alt).toFixed(2) : 0.8;
  const projDeRitis = proj.alt ? +(proj.ast / proj.alt).toFixed(2) : 0.8;

  const baseAnionGap = (base.na && base.cl && base.co2) ? Math.round(base.na - (base.cl + base.co2)) : 12;
  const baseBunCr = (base.bun && base.scr) ? +(base.bun / base.scr).toFixed(1) : 15;
  const projBunCr = (proj.bun && proj.scr) ? +(proj.bun / proj.scr).toFixed(1) : 15;

  const baseTgHdl = (base.tg && base.hdl) ? +(base.tg / base.hdl).toFixed(2) : 2.5;
  const projTgHdl = (proj.tg && proj.hdl) ? +(proj.tg / proj.hdl).toFixed(2) : 2.5;

  const getKdigo = (egfr = 80, uacr = 12) => {
    const g = egfr >= 90 ? 'G1' : egfr >= 60 ? 'G2' : egfr >= 45 ? 'G3a' : egfr >= 30 ? 'G3b' : 'G4';
    const a = uacr < 30 ? 'A1' : uacr <= 300 ? 'A2' : 'A3';
    let risk = 'Moderate Risk';
    let tone = 'caution';
    if ((g === 'G3b' && (a === 'A2' || a === 'A3')) || g === 'G4' || a === 'A3') {
      risk = 'Very High';
      tone = 'critical';
    } else if ((g === 'G3a' && a === 'A2') || g === 'G3b') {
      risk = 'High Risk';
      tone = 'critical';
    } else if ((g === 'G1' || g === 'G2') && a === 'A1') {
      risk = 'Low Risk';
      tone = 'optimal';
    }
    return { g, a, code: `${g}${a}`, risk, tone };
  };

  // AHA PREVENT™ Parameterized 10-Yr & 30-Yr CVD Risk Model
  const calcPrevent = (s, hfMult = 1.0) => {
    const ageOffset = (pat.age - 62) * 0.055;
    const sexOffset = pat.sex === 'F' ? -0.28 : 0;
    const sbpTerm = (s.sbp - 120) * 0.0145;
    const nonHdlTerm = ((s.nonhdl ?? 130) - 100) * 0.0044;
    const hdlTerm = (45 - (s.hdl ?? 45)) * 0.010;
    const egfrTerm = Math.max(0, (75 - (s.egfr ?? 75))) * 0.0105;
    const uacrTerm = Math.log10(Math.max(10, s.uacr ?? 12) / 10) * 0.19;
    const a1cTerm = Math.max(0, (s.hba1c ?? 5.5) - 5.7) * 0.16;
    const crpTerm = Math.max(0, (s.hscrp ?? 1.5) - 1.5) * 0.045;
    const bmiTerm = Math.max(0, s.bmi - 25) * 0.014;
    const bnpTerm = s.bnp && s.bnp > 250 ? 0.36 : 0;

    const linear = -2.92 + ageOffset + sexOffset + sbpTerm + nonHdlTerm + hdlTerm + egfrTerm + uacrTerm + a1cTerm + crpTerm + bmiTerm + bnpTerm;
    const total10 = +(100 / (1 + Math.exp(-linear))).toFixed(1);
    const ascvd10 = +(total10 * 0.68).toFixed(1);
    const hf10 = +(total10 * 0.43 * hfMult).toFixed(1);
    const total30 = +Math.min(68, total10 * 2.48).toFixed(1);
    return { total10, ascvd10, hf10, total30 };
  };

  const basePrevent = calcPrevent(base, 1.0);
  const projPrevent = calcPrevent(proj, hfRiskMult);
  const arr10 = +(basePrevent.total10 - projPrevent.total10).toFixed(1);
  const nnt10 = arr10 > 0.3 ? Math.round(100 / arr10) : null;

  const safetyFlags = [];
  if (!tripleWhammyResolved) {
    safetyFlags.push({
      tone: 'critical',
      title: record.safetyBanner.activeTitle,
      detail: record.safetyBanner.activeDetail
    });
  } else {
    safetyFlags.push({
      tone: 'optimal',
      title: record.safetyBanner.resolvedTitle,
      detail: record.safetyBanner.resolvedDetail
    });
  }

  if (proj.k !== undefined && proj.k >= 4.95) {
    safetyFlags.push({
      tone: 'caution',
      title: `Potassium Safety Watch (Proj. K⁺ ${proj.k.toFixed(2)} mEq/L)`,
      detail: 'Recheck BMP + K⁺ in 48h–2wks; ensure NSAIDs & potassium-sparing agents are held/adjusted.'
    });
  }

  return {
    recordId: record.id,
    hasSimulation: selected.length > 0,
    isPreviewOnly: previewId !== null && !activeIds.includes(previewId),
    selectedInterventions: selected,
    base,
    proj,
    derived: {
      egfrSlope: { base: +egfrBaselineSlope.toFixed(1), proj: egfrProjSlope },
      fib4: { base: baseFib4, proj: projFib4 },
      deRitis: { base: baseDeRitis, proj: projDeRitis },
      anionGap: baseAnionGap,
      bunCr: { base: baseBunCr, proj: projBunCr },
      tgHdl: { base: baseTgHdl, proj: projTgHdl },
      kdigo: {
        base: getKdigo(base.egfr, base.uacr),
        proj: getKdigo(proj.egfr, proj.uacr)
      },
      prevent: {
        base: basePrevent,
        proj: projPrevent,
        arr10,
        nnt10
      }
    },
    tripleWhammyResolved,
    safetyFlags
  };
}

/**
 * Generate a copyable, clinically crisp Assessment & Plan synthesis note for ANY patient record
 */
export function generateClinicalAPNote(state, sim, record = getPatientRecord()) {
  const pat = record.patient;
  const stagedConds = record.conditions.filter((c) => state.stagedConditions.has(c.id));
  const stagedPrevs = record.preventionItems.filter((p) => state.stagedPrevention.has(p.id));
  const stagedInts = record.interventions.filter((i) => state.activeInterventions.has(i.id));

  const lines = [
    `AETHERIS CLINICAL SYNTHESIS // ${pat.name} (${pat.age}${pat.sex}, MRN ${pat.mrn})`,
    `Encounter Date: 2026-12-20 | AHA PREVENT 10-Yr CVD Risk: ${sim.derived.prevent.base.total10}%${sim.hasSimulation ? ` -> Projected ${sim.derived.prevent.proj.total10}% (ARR -${sim.derived.prevent.arr10}%)` : ''}`,
    `Vitals: Clinic BP ${pat.vitals.sbp.current}/${pat.vitals.dbp.current} (Home avg ${pat.vitals.sbp.homeAvg}/${pat.vitals.dbp.homeAvg}), BMI ${pat.vitals.bmi.current} kg/m², Waist ${pat.vitals.waistCm} cm.`,
    '',
    `1. PROBLEM LIST DE-OBFUSCATION (${stagedConds.length} Staged Additions):`
  ];

  if (stagedConds.length === 0) {
    lines.push('   - No unlisted diagnoses staged yet.');
  } else {
    for (const c of stagedConds) {
      lines.push(`   + ${c.name} [${c.icd10}${c.hcc ? ' · ' + c.hcc : ''}] — ${c.summary}`);
    }
  }

  lines.push('', `2. EVIDENCE-BASED THERAPEUTIC OPTIMIZATION (${stagedInts.length} Staged Actions):`);
  if (stagedInts.length === 0) {
    lines.push('   - No medication changes staged yet.');
  } else {
    for (const i of stagedInts) {
      lines.push(`   • ${i.title} (${i.guideline}) — ${i.summary}`);
    }
  }

  lines.push('', `3. GENERAL & SPECIFIC PREVENTION ORDERS (${stagedPrevs.length} Staged Orders):`);
  if (stagedPrevs.length === 0) {
    lines.push('   - No preventive orders staged yet.');
  } else {
    for (const p of stagedPrevs) {
      lines.push(`   • ${p.title} [${p.orderCode}] (${p.authority}) — ${p.detail}`);
    }
  }

  lines.push(
    '',
    '4. AUTOMATED SAFETY & FOLLOW-UP:',
    ...sim.safetyFlags.map((f) => `   * ${f.title}: ${f.detail}`)
  );

  return lines.join('\n');
}

/**
 * Generate a syntactically valid SMART-on-FHIR R4 Transaction Bundle for ANY patient record
 */
export function generateFhirBundle(state, record = getPatientRecord()) {
  const pat = record.patient;
  const entries = [];

  for (const c of record.conditions) {
    if (!state.stagedConditions.has(c.id)) continue;
    entries.push({
      request: { method: 'POST', url: 'Condition' },
      resource: {
        resourceType: 'Condition',
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
        verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'confirmed' }] },
        code: {
          coding: [
            { system: 'http://hl7.org/fhir/sid/icd-10-cm', code: c.icd10, display: c.name },
            { system: 'http://snomed.info/sct', code: c.snomed, display: c.name }
          ]
        },
        subject: { reference: `Patient/${pat.id}`, display: pat.name },
        note: [{ text: `AETHERIS De-Obfuscation (${c.guideline}): ${c.summary}` }]
      }
    });
  }

  for (const i of record.interventions) {
    if (!state.activeInterventions.has(i.id)) continue;
    entries.push({
      request: { method: 'POST', url: 'MedicationRequest' },
      resource: {
        resourceType: 'MedicationRequest',
        status: 'draft',
        intent: 'order',
        medicationCodeableConcept: { text: i.title },
        subject: { reference: `Patient/${pat.id}` },
        reasonCode: [{ text: `${i.category} (${i.guideline})` }],
        note: [{ text: i.summary }]
      }
    });
  }

  for (const p of record.preventionItems) {
    if (!state.stagedPrevention.has(p.id)) continue;
    entries.push({
      request: { method: 'POST', url: 'ServiceRequest' },
      resource: {
        resourceType: 'ServiceRequest',
        status: 'draft',
        intent: 'order',
        code: { text: `${p.title} (${p.orderCode})` },
        subject: { reference: `Patient/${pat.id}` },
        priority: p.status === 'critical' ? 'urgent' : 'routine',
        reasonCode: [{ text: p.authority }]
      }
    });
  }

  return {
    resourceType: 'Bundle',
    type: 'transaction',
    timestamp: '2026-12-20T06:30:00-05:00',
    meta: {
      tag: [{ system: 'https://aetheris.clinical/sidecar', code: 'decision-deobfuscation-v2' }]
    },
    patient: `${pat.name} (${pat.id})`,
    totalStagedResources: entries.length,
    entry: entries
  };
}
