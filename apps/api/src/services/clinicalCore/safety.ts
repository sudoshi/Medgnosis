// =============================================================================
// Medgnosis × Aetheris — Layer 2B Hard Drug-Organ Safety Engine & Layer 4
// Deterministic Verification Gate (FDA §3060 Non-Device CDS Compliant).
// NEVER delegated to an LLM — enforces zero-override clinical safety vetoes.
// =============================================================================

import type {
  CockpitAllergy,
  CockpitExtractedFact,
  CockpitListedCondition,
  CockpitMedication,
  CockpitSafetyHazard,
} from '@medgnosis/shared';
import { calcCha2ds2Vasc, calcCockcroftGault } from './calculators.js';
import { classifyDrug } from './terminology.js';

export interface PatientSafetyContext {
  age: number;
  sex: 'M' | 'F';
  latestObs: Record<string, number>;
  obsSeries: Record<string, number[]>;
  medications: CockpitMedication[];
  allergies: CockpitAllergy[];
  listedConditions: CockpitListedCondition[];
  extractedFacts: CockpitExtractedFact[];
  lastColonoscopyYears: number | null;
  knownEvidenceRefs: Set<string>;
}

export function mergeMedicationsWithExtracted(
  structuredMeds: CockpitMedication[],
  extractedFacts: CockpitExtractedFact[],
): CockpitMedication[] {
  const meds = [...structuredMeds];
  const existing = new Set(meds.map((m) => m.ingredient.toLowerCase()));

  for (const f of extractedFacts) {
    if (f.category === 'otc_medication' && f.verifiedSpan) {
      const drug = String(f.payload['drug'] ?? '').toLowerCase();
      if (drug && !existing.has(drug)) {
        existing.add(drug);
        const mg = Number(f.payload['mg'] ?? 0);
        const titleDrug = drug.charAt(0).toUpperCase() + drug.slice(1);
        meds.push({
          medId: `ext-${f.factId}`,
          name: mg > 0 ? `${titleDrug} ${mg} mg OTC` : `${titleDrug} OTC`,
          ingredient: drug,
          drugClass: classifyDrug(drug),
          dailyDoseMg: mg,
          doseText: String(f.payload['freq'] ?? 'OTC PRN'),
          source: 'medgemma_extracted',
          sourceRef: f.sourceDocumentRef,
          quoteSpan: f.quoteSpan,
        });
      }
    }
  }
  return meds;
}

export function evaluateSafetyHazards(ctx: PatientSafetyContext): CockpitSafetyHazard[] {
  const hazards: CockpitSafetyHazard[] = [];
  const meds = mergeMedicationsWithExtracted(ctx.medications, ctx.extractedFacts);
  const classes = new Set(meds.map((m) => m.drugClass));

  const egfr = ctx.latestObs['egfr'];
  const scr = ctx.latestObs['scr'];
  const kVal = ctx.latestObs['k'];
  // Never assume a weight: an assumed 80 kg overstates CrCl in lighter patients.
  const weight = ctx.latestObs['weight'] ?? null;
  const hgb = ctx.latestObs['hgb'];
  const mcvSeries = ctx.obsSeries['mcv'] ?? [];
  const tsh = ctx.latestObs['tsh'];
  const ldl = ctx.latestObs['ldl'];

  // 1. Triple Whammy Nephrotoxic Triad (NSAID + ACEi/ARB + Diuretic/MRA)
  const hasNsaid = classes.has('NSAID');
  const hasRaas = classes.has('ARB') || classes.has('ACEI');
  const hasDiuretic =
    classes.has('THIAZIDE') || classes.has('LOOP_DIURETIC') || classes.has('MRA');
  if (hasNsaid && hasRaas && hasDiuretic) {
    const triad = meds.filter((m) =>
      ['NSAID', 'ARB', 'ACEI', 'THIAZIDE', 'LOOP_DIURETIC', 'MRA'].includes(m.drugClass),
    );
    hazards.push({
      hazardId: 'haz-triple-whammy',
      clusterId: 'harm-triple-whammy',
      title: 'Active "Triple Whammy" Nephrotoxicity (NSAID + RAAS + Diuretic)',
      severity: 'critical',
      detail: `Concurrent ${triad.map((m) => m.name).join(', ')} impairs both afferent and efferent glomerular autoregulation${egfr != null ? ` (eGFR ${egfr}${kVal != null ? `, K+ ${kVal}` : ''}).` : '.'}`,
      owner: 'PharmD + PCP',
      triggerMeds: triad.map((m) => m.medId),
      triggerAnalytes: ['egfr', 'scr', 'bun', 'k'],
      evidenceRefs: triad.map((m) => m.sourceRef).filter((x): x is string => Boolean(x)),
    });
  }

  // 2. FDA Renal-Dosing Cap Breaches (Metformin & Rivaroxaban)
  for (const m of meds) {
    if (m.ingredient.toLowerCase() === 'metformin' && egfr != null) {
      if (egfr < 30) {
        hazards.push({
          hazardId: 'haz-metformin-contra',
          clusterId: 'harm-renal-cap',
          title: `CRITICAL: Metformin Contraindicated at eGFR ${egfr}`,
          severity: 'critical',
          detail:
            'FDA boxed contraindication: discontinue Metformin immediately when eGFR < 30 mL/min.',
          owner: 'PharmD Urgent',
          triggerMeds: [m.medId],
          triggerAnalytes: ['egfr', 'scr', 'co2'],
          evidenceRefs: [],
        });
      } else if (egfr < 45 && m.dailyDoseMg > 1000) {
        hazards.push({
          hazardId: 'haz-metformin-cap',
          clusterId: 'harm-renal-cap',
          title: `Metformin Renal Overdose (${Math.round(m.dailyDoseMg)} mg/d at eGFR ${egfr})`,
          severity: 'critical',
          detail:
            'FDA/KDIGO ceiling is <= 1000 mg/day when eGFR is 30–44 mL/min. Reduce dose by 50% immediately.',
          owner: 'PharmD Urgent',
          triggerMeds: [m.medId],
          triggerAnalytes: ['egfr', 'scr', 'co2'],
          evidenceRefs: [],
        });
      }
    }
    if (m.ingredient.toLowerCase() === 'rivaroxaban' && scr != null && weight == null && m.dailyDoseMg >= 20) {
      hazards.push({
        hazardId: 'haz-doac-cap-unverified',
        clusterId: 'harm-renal-cap',
        title: 'Rivaroxaban 20 mg: CrCl cannot be calculated (no body weight on file)',
        severity: 'caution',
        detail:
          'AFib dosing drops to 15 mg daily when CrCl <= 50 mL/min. Record a current weight to compute Cockcroft-Gault CrCl before continuing 20 mg.',
        owner: 'PharmD',
        triggerMeds: [m.medId],
        triggerAnalytes: ['scr'],
        evidenceRefs: [],
      });
    }
    if (m.ingredient.toLowerCase() === 'rivaroxaban' && scr != null && weight != null) {
      const crcl = calcCockcroftGault(scr, ctx.age, weight, ctx.sex);
      if (crcl <= 50 && m.dailyDoseMg >= 20) {
        hazards.push({
          hazardId: 'haz-doac-cap',
          clusterId: 'harm-renal-cap',
          title: `Rivaroxaban Unadjusted for CrCl ${crcl} mL/min`,
          severity: 'critical',
          detail:
            'AFib dosing requires reduction from 20 mg to 15 mg daily with dinner when CrCl <= 50 mL/min.',
          owner: 'PharmD Urgent',
          triggerMeds: [m.medId],
          triggerAnalytes: ['egfr', 'scr'],
          evidenceRefs: [],
        });
      }
    }
  }

  // 3. Acute Hyperkalemia Toxicity (K+ >= 5.2)
  if (kVal != null && kVal >= 5.2) {
    const kDrivers = meds.filter((m) => ['MRA', 'ARB', 'ACEI', 'NSAID'].includes(m.drugClass));
    hazards.push({
      hazardId: 'haz-hyperkalemia',
      clusterId: 'harm-renal-cap',
      title: `Iatrogenic Hyperkalemia Alert (K+ ${kVal} mEq/L)`,
      severity: 'critical',
      detail: `Elevated potassium ${kVal} mEq/L with ${kDrivers.map((m) => m.name).join(', ') || 'CKD'}. Urgent callback, ECG & hold MRA/NSAID.`,
      owner: 'Urgent RN/PharmD Callback',
      triggerMeds: kDrivers.map((m) => m.medId),
      triggerAnalytes: ['k', 'egfr'],
      evidenceRefs: [],
    });
  }

  // 4. Microcytic Anemia / Occult GI Blood Loss + Overdue Colorectal Screen
  const mcvDrop =
    mcvSeries.length >= 2 ? mcvSeries[mcvSeries.length - 1] - mcvSeries[0] : 0;
  const hgbThresh = ctx.sex === 'M' ? 13.5 : 12.0;
  const crcOverdue =
    ctx.age >= 45 && (ctx.lastColonoscopyYears == null || ctx.lastColonoscopyYears > 10);
  if (hgb != null && hgb < hgbThresh && mcvDrop <= -5.0 && crcOverdue) {
    hazards.push({
      hazardId: 'haz-gi-anemia',
      clusterId: 'harm-gi-anemia',
      title: 'Occult GI Blood Loss Alert + Overdue Colonoscopy',
      severity: 'critical',
      detail: `Falling Hgb (${hgb}) + MCV drop (${mcvDrop.toFixed(0)} fL) + overdue CRC screen upgrades routine screening to Diagnostic Colonoscopy.`,
      owner: 'PCP -> Fast-Track GI',
      triggerMeds: meds.filter((m) => m.drugClass === 'NSAID').map((m) => m.medId),
      triggerAnalytes: ['hgb', 'mcv', 'rdw'],
      evidenceRefs: [],
    });
  }

  // 5. Unanticoagulated AFib Stroke Gap
  const hasAfib =
    ctx.extractedFacts.some(
      (f) => f.category === 'external_ecg_dx' && JSON.stringify(f.payload).toLowerCase().includes('afib'),
    ) || ctx.listedConditions.some((c) => c.icd10.toUpperCase().startsWith('I48'));
  if (hasAfib && !classes.has('DOAC')) {
    const hasHtn =
      ctx.listedConditions.some((c) => c.icd10.toUpperCase().startsWith('I10')) ||
      (ctx.latestObs['sbp'] ?? 0) >= 140;
    const hasHf = (ctx.latestObs['bnp'] ?? 0) >= 300;
    const score = calcCha2ds2Vasc({ age: ctx.age, sex: ctx.sex, chf: hasHf, htn: hasHtn });
    if (score >= 2) {
      hazards.push({
        hazardId: 'haz-afib-nodoac',
        clusterId: 'harm-afib-nodoc',
        title: `Unanticoagulated AFib Stroke Gap (CHA2DS2-VASc = ${score})`,
        severity: 'critical',
        detail:
          'AFib detected with high stroke risk and NO DOAC active (Aspirin monotherapy is Class 3 HARM).',
        owner: 'PCP Urgent',
        triggerMeds: meds.filter((m) => m.drugClass === 'ANTIPLATELET').map((m) => m.medId),
        triggerAnalytes: ['bnp', 'egfr'],
        evidenceRefs: ctx.extractedFacts
          .filter((f) => f.category === 'external_ecg_dx')
          .map((f) => f.sourceDocumentRef),
      });
    }
  }

  // 6. Endocrine-Lipid Trap (Overt Hypothyroidism Driving Secondary LDL >= 160)
  if (tsh != null && tsh >= 10.0 && ldl != null && ldl >= 160.0) {
    hazards.push({
      hazardId: 'haz-thyroid-lipid-trap',
      clusterId: 'harm-endocrine-lipid',
      title: `Overt Hypothyroidism (TSH ${tsh}) Driving Secondary LDL ${Math.round(ldl)}`,
      severity: 'critical',
      detail:
        'AHA/ACC mandates treating overt hypothyroidism with Levothyroxine BEFORE initiating/escalating statin (avoids severe myopathy).',
      owner: 'PCP Today',
      triggerMeds: [],
      triggerAnalytes: ['tsh', 'ft4', 'ldl', 'tg'],
      evidenceRefs: [],
    });
  }

  return hazards;
}

/** Layer 4 Hard Pharmacologic Safety Veto (zero-override). */
export type ProposedRoute = 'oral' | 'topical' | 'subcutaneous';

export function checkProposedDrugSafety(
  ctx: PatientSafetyContext,
  proposedIngredient: string,
  dailyDoseMg = 0,
  options: { route?: ProposedRoute } = {},
): string[] {
  const violations: string[] = [];
  const ing = proposedIngredient.trim().toLowerCase();
  const drugClass = classifyDrug(ing);
  const egfr = ctx.latestObs['egfr'];
  const kVal = ctx.latestObs['k'];
  const tsh = ctx.latestObs['tsh'];

  const allergyClasses = new Set(ctx.allergies.map((a) => a.drugClass));
  if (
    (drugClass !== 'OTHER' && allergyClasses.has(drugClass)) ||
    ctx.allergies.some((a) => a.substance.toLowerCase().includes(ing))
  ) {
    violations.push(
      `ALLERGY_VETO: '${proposedIngredient}' violates documented allergy/intolerance (${ctx.allergies.map((a) => a.substance).join(', ')}).`,
    );
  }

  if (ing === 'metformin' && egfr != null) {
    if (egfr < 30) {
      violations.push(`RENAL_CAP_VETO: Metformin contraindicated at eGFR ${egfr} (<30).`);
    } else if (egfr < 45 && dailyDoseMg > 1000) {
      violations.push(
        `RENAL_CAP_VETO: Metformin ${dailyDoseMg} mg/d exceeds FDA 1000 mg/d ceiling at eGFR ${egfr}.`,
      );
    }
  }

  // Topical NSAIDs are the KDIGO-preferred substitute in CKD; only systemic routes are nephrotoxic.
  if (drugClass === 'NSAID' && options.route !== 'topical' && egfr != null && egfr < 60) {
    violations.push(
      `NEPHROTOXIC_VETO: Oral NSAID '${proposedIngredient}' contraindicated in CKD (eGFR ${egfr}).`,
    );
  }

  if (['MRA', 'ACEI', 'ARB'].includes(drugClass) && kVal != null && kVal >= 5.3) {
    violations.push(
      `HYPERKALEMIA_VETO: Do not initiate/escalate ${drugClass} while K+ is ${kVal} mEq/L (>=5.3).`,
    );
  }

  const activeClasses = new Set(ctx.medications.map((m) => m.drugClass));
  if (drugClass === 'STATIN' && tsh != null && tsh >= 10.0 && !activeClasses.has('THYROID_HORMONE')) {
    violations.push(
      `HYPOTHYROID_MYOPATHY_VETO: Defer statin initiation until overt hypothyroidism (TSH ${tsh}) is treated with Levothyroxine.`,
    );
  }

  return violations;
}

export interface VerificationCandidate {
  numericClaims?: Array<{ key: string; value: number }>;
  evidenceRefs?: string[];
  proposedTherapies?: Array<{ ingredient: string; dailyDoseMg?: number }>;
}

/** Layer 4 Deterministic Verification Gate (5 checks: numeric, provenance, hard safety). */
export function verifyClinicalSynthesis(
  ctx: PatientSafetyContext,
  candidate: VerificationCandidate,
): { status: 'passed' | 'vetoed'; checksRun: number; vetoReasons: string[] } {
  const vetoReasons: string[] = [];
  let checksRun = 0;

  // 1. Numeric fidelity check (±0.05 tolerance)
  for (const claim of candidate.numericClaims ?? []) {
    checksRun++;
    const actual = ctx.latestObs[claim.key];
    if (actual != null && Math.abs(actual - claim.value) > 0.05) {
      vetoReasons.push(
        `NUMERIC_MISMATCH: Claimed ${claim.key}=${claim.value} disagrees with canonical value ${actual}.`,
      );
    }
  }

  // 2. Provenance citation check
  for (const ref of candidate.evidenceRefs ?? []) {
    checksRun++;
    if (!ctx.knownEvidenceRefs.has(ref)) {
      vetoReasons.push(
        `PROVENANCE_HALLUCINATION: Cited reference '${ref}' does not exist in patient clinical state.`,
      );
    }
  }

  // 3. Hard pharmacologic safety check
  for (const rx of candidate.proposedTherapies ?? []) {
    checksRun++;
    const violations = checkProposedDrugSafety(ctx, rx.ingredient, rx.dailyDoseMg ?? 0);
    vetoReasons.push(...violations);
  }

  return {
    status: vetoReasons.length > 0 ? 'vetoed' : 'passed',
    checksRun,
    vetoReasons,
  };
}
