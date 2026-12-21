// =============================================================================
// Medgnosis API — Generalized 81-Condition 4-Tier Suspect Detection Engine
// Replaces the 2-condition CKD/Obesity-only scanner with a metadata-driven,
// cohort-scoped single-pass detector over:
//   Tier A: Structured labs (>=90d persistence), vitals, FIB-4, lab pairs
//   Tier B: Medications (RxNorm/name), procedures/DME, ICD-10 'with' linkage
//   Tier C: Negation-guarded note/imaging/pathology NLP (+ MedGemma E4B hook)
//   Tier D: Composite cross-specialty syndromes (e.g., MT-12 ATTR-CM)
// NEVER performs a global scan over the 1.01B-row phm_edw.observation table.
// NEVER auto-codes diagnoses — every suspect routes to clinician MEAT review.
// =============================================================================

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from '@medgnosis/db';
import { calcFib4 } from './clinicalCore/calculators.js';
import { computeMarginalRaf, icd10ToV28Hcc } from './v28Scorer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REGISTER_JSON = join(__dirname, '..', '..', '..', '..', 'packages', 'db', 'data', 'condition-register.json');

export interface LabPoint {
  loinc: string;
  value: number;
  date: string; // ISO YYYY-MM-DD
}

export interface VitalPoint {
  date: string;
  bmi?: number | null;
  sbp?: number | null;
  dbp?: number | null;
  spo2?: number | null;
}

export interface NoteSnippet {
  sourceType: 'diagnostic_report' | 'document_reference' | 'specialty_note';
  sourceId: string;
  date: string;
  text: string;
}

export interface PatientProblem {
  problemId: number;
  icd10: string;
}

export interface PatientClinicalSnapshot {
  patientId: number;
  ageYears: number;
  sex: 'M' | 'F' | 'U';
  activeProblems: PatientProblem[];
  labs: LabPoint[];
  vitals: VitalPoint[];
  medNames: string[];
  procedureTerms: string[];
  notes: NoteSnippet[];
}

export interface ConditionRuleConfig {
  id: string;
  domain: string;
  name: string;
  icd10: string;
  prefixes: string[];
  hcc: string | null;
  ovr: number | null;
  oig: boolean;
  path: boolean;
  nonmap: boolean;
  tier: 'A' | 'B' | 'C' | 'D';
  family: string;
  cfg: Record<string, unknown>;
}

export interface DetectedSuspect {
  conditionId: string;
  domain: string;
  findingType: string;
  pass: 1 | 2;
  currentProblemId?: number;
  currentIcd10?: string;
  suggestedIcd10: string;
  suggestedName: string;
  evidenceTier: 'lab_structured' | 'drug_device' | 'linkage' | 'note_nlp' | 'composite';
  confidence: 'high' | 'moderate';
  evidence: Record<string, unknown>;
  sourceProvenance: Record<string, unknown>;
  incrementalRaf: number;
  complianceFlags: string[];
}

const NEGATION_RE = /\b(no|denies|denied|negative for|without|rules? out|ruled out|absent|no evidence of|free of|unlikely)\b/i;

/** Returns true if keyword appears in text outside a negation window (prior 40 chars). */
export function matchAffirmativeKeyword(text: string, keywords: string[]): { keyword: string; span: string; start: number; end: number } | null {
  const lower = text.toLowerCase();
  for (const rawKw of keywords) {
    const kw = rawKw.toLowerCase().trim();
    if (!kw) continue;
    let from = 0;
    while (from < lower.length) {
      const idx = lower.indexOf(kw, from);
      if (idx === -1) break;
      const prefix = lower.slice(Math.max(0, idx - 42), idx);
      if (!NEGATION_RE.test(prefix)) {
        const sStart = Math.max(0, idx - 32);
        const sEnd = Math.min(text.length, idx + kw.length + 48);
        return { keyword: rawKw, span: text.slice(sStart, sEnd).trim(), start: idx, end: idx + kw.length };
      }
      from = idx + kw.length;
    }
  }
  return null;
}

function hasAnyPrefix(codes: string[], prefixes: string[]): boolean {
  return codes.some((c) => {
    const u = c.toUpperCase();
    return prefixes.some((p) => u.startsWith(p.toUpperCase()));
  });
}

function daysBetween(a: string, b: string): number {
  const da = Date.parse(a);
  const db = Date.parse(b);
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 0;
  return Math.abs(Math.round((db - da) / 86_400_000));
}

function meetsLabPersistence(
  labs: LabPoint[],
  loincCodes: string[],
  cfg: { min?: number; max?: number; minCount?: number; minDaysApart?: number },
): { matched: LabPoint[]; daysSpan: number } | null {
  const minCount = cfg.minCount ?? 1;
  const minDays = cfg.minDaysApart ?? 0;
  const loincSet = new Set(loincCodes);
  const pts = labs
    .filter((l) => loincSet.has(l.loinc))
    .filter((l) => (cfg.min == null || l.value >= cfg.min) && (cfg.max == null || l.value <= cfg.max))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (pts.length < minCount) return null;
  if (minCount === 1) return { matched: pts.slice(0, 1), daysSpan: 0 };

  const newest = pts[0]!;
  for (let i = 1; i < pts.length; i += 1) {
    const span = daysBetween(newest.date, pts[i]!.date);
    if (span >= minDays) {
      return { matched: [newest, pts[i]!], daysSpan: span };
    }
  }
  return null;
}

function buildComplianceFlags(rule: ConditionRuleConfig): string[] {
  const flags = ['F2F_MEAT_REQUIRED'];
  if (rule.oig) flags.push('OIG_HIGH_RISK');
  if (rule.path) flags.push('PATHOLOGY_CONFIRM_REQUIRED');
  if (rule.nonmap) flags.push('NON_MAPPING_SAFETY_ONLY');
  return flags;
}

function firstIcd(rule: ConditionRuleConfig): string {
  return rule.icd10.split('/')[0]!.replace(/\s*\+.*/, '').replace(/x+$/i, '').trim();
}

/** Pure single-condition evaluator across all 4 tiers (A, B, C, D). */
export function evaluateConditionRule(
  rule: ConditionRuleConfig,
  snap: PatientClinicalSnapshot,
): DetectedSuspect | null {
  const cfg = rule.cfg;
  const problemCodes = snap.activeProblems.map((p) => p.icd10.toUpperCase());
  const excludePrefixes = (cfg['excludeIcdPrefixes'] as string[] | undefined) ?? [];

  // For restage families, only skip if target is already documented AND no restage source exists.
  const restageSources = (cfg['restageFromPrefixes'] as string[] | undefined) ?? [];
  const isRestageFamily = rule.family === 'lab_restage' || rule.family === 'lab_or_drug_restage';

  if (!isRestageFamily && excludePrefixes.length > 0 && hasAnyPrefix(problemCodes, excludePrefixes)) {
    return null;
  }

  // Condition prerequisite checks
  const reqCond = cfg['requiresConditionPrefixes'] as string[] | undefined;
  if (reqCond && reqCond.length > 0 && !hasAnyPrefix(problemCodes, reqCond)) {
    return null;
  }

  const medsLower = snap.medNames.map((m) => m.toLowerCase());
  const procsLower = snap.procedureTerms.map((p) => p.toLowerCase());
  const medTerms = (cfg['medTerms'] as string[] | undefined) ?? [];
  const altMedTerms = (cfg['altMedTerms'] as string[] | undefined) ?? [];
  const procTerms = (cfg['procedureTerms'] as string[] | undefined) ?? [];
  const noteKeywords = (cfg['noteKeywords'] as string[] | undefined) ?? [];
  const loinc = (cfg['loinc'] as string[] | undefined) ?? [];

  const matchedMed = [...medTerms, ...altMedTerms].find((t) => medsLower.some((m) => m.includes(t.toLowerCase())));
  const matchedProc = procTerms.find((t) => procsLower.some((p) => p.includes(t.toLowerCase())));
  const matchedNote = noteKeywords.length > 0
    ? snap.notes
        .map((n) => ({ note: n, hit: matchAffirmativeKeyword(n.text, noteKeywords) }))
        .find((x) => x.hit !== null) ?? null
    : null;

  let evidence: Record<string, unknown> | null = null;
  let sourceProvenance: Record<string, unknown> = {};
  let evidenceTier: DetectedSuspect['evidenceTier'] = 'lab_structured';
  let confidence: DetectedSuspect['confidence'] = 'high';
  let pass: 1 | 2 = 2;
  let currentProblem: PatientProblem | undefined;

  // ── Tier B: ICD-10 'with' Linkage Rules (RN-06, RN-07) ────────────────────
  if (rule.family === 'linkage') {
    const groups = (cfg['requiresAllPrefixes'] as string[][] | undefined) ?? [];
    const allMet = groups.every((g) => hasAnyPrefix(problemCodes, g));
    if (!allMet || hasAnyPrefix(problemCodes, excludePrefixes)) return null;
    evidenceTier = 'linkage';
    pass = 1;
    currentProblem = snap.activeProblems.find((p) => groups[0]?.some((g) => p.icd10.toUpperCase().startsWith(g.toUpperCase())));
    evidence = { linkage_groups: groups, existing_codes: problemCodes.slice(0, 8) };
    sourceProvenance = { kind: 'icd10_linkage', problemIds: snap.activeProblems.map((p) => p.problemId) };
  }

  // ── Tier A: FIB-4 Score (GI-01 cirrhosis, GI-06 MASLD F2-F3) ──────────────
  else if (rule.family === 'fib4_score') {
    const ast = snap.labs.filter((l) => l.loinc === '1920-8').sort((a, b) => b.date.localeCompare(a.date))[0];
    const alt = snap.labs.filter((l) => l.loinc === '1742-6').sort((a, b) => b.date.localeCompare(a.date))[0];
    const plt = snap.labs.filter((l) => l.loinc === '777-3').sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!ast || !alt || !plt) return null;
    const fib4 = calcFib4(snap.ageYears, ast.value, alt.value, plt.value);
    if (fib4 == null) return null;
    const minFib4 = cfg['minFib4'] as number | undefined;
    const maxFib4 = cfg['maxFib4'] as number | undefined;
    if ((minFib4 != null && fib4 < minFib4) || (maxFib4 != null && fib4 > maxFib4)) return null;
    evidenceTier = 'lab_structured';
    evidence = { fib4, ast: ast.value, alt: alt.value, platelets: plt.value, age: snap.ageYears, observed_at: ast.date };
    sourceProvenance = { kind: 'fib4_derived', dates: { ast: ast.date, alt: alt.date, plt: plt.date } };
  }

  // ── Tier A: Lab Persistence / Lab Restage ─────────────────────────────────
  else if (rule.family === 'lab_persistence' || rule.family === 'lab_restage') {
    const hit = loinc.length > 0
      ? meetsLabPersistence(snap.labs, loinc, {
          min: cfg['min'] as number | undefined,
          max: cfg['max'] as number | undefined,
          minCount: cfg['minCount'] as number | undefined,
          minDaysApart: cfg['minDaysApart'] as number | undefined,
        })
      : null;

    if (rule.family === 'lab_restage') {
      currentProblem = snap.activeProblems.find((p) =>
        restageSources.some((src) => p.icd10.toUpperCase().startsWith(src.toUpperCase())),
      );
      if (hit && currentProblem) {
        pass = 1;
        evidence = { values: hit.matched, days_apart: hit.daysSpan, current_icd10: currentProblem.icd10 };
        sourceProvenance = { kind: 'lab_restage', observations: hit.matched };
      } else if (hit && !hasAnyPrefix(problemCodes, rule.prefixes)) {
        pass = 2;
        evidence = { values: hit.matched, days_apart: hit.daysSpan };
        sourceProvenance = { kind: 'lab_persistence', observations: hit.matched };
      } else if (matchedNote?.hit && !hasAnyPrefix(problemCodes, rule.prefixes)) {
        evidenceTier = 'note_nlp';
        confidence = 'moderate';
        evidence = { note_keyword: matchedNote.hit.keyword, excerpt: matchedNote.hit.span, observed_at: matchedNote.note.date };
        sourceProvenance = { kind: matchedNote.note.sourceType, sourceId: matchedNote.note.sourceId, span: matchedNote.hit };
      } else {
        return null;
      }
    } else if (hit) {
      evidence = { values: hit.matched, days_apart: hit.daysSpan };
      sourceProvenance = { kind: 'lab_persistence', observations: hit.matched };
    } else if (matchedMed) {
      evidenceTier = 'drug_device';
      confidence = 'moderate';
      evidence = { medication: matchedMed };
      sourceProvenance = { kind: 'medication_order', term: matchedMed };
    } else {
      return null;
    }
  }

  // ── Tier A: Lab Pair (MT-09 Ca+PTH, GI-10 Ferritin+Hb) ────────────────────
  else if (rule.family === 'lab_pair') {
    const prim = meetsLabPersistence(snap.labs, loinc, {
      min: cfg['min'] as number | undefined,
      max: cfg['max'] as number | undefined,
      minCount: cfg['minCount'] as number | undefined,
    });
    const secLoinc = (cfg['secondaryLoinc'] as string[] | undefined) ?? [];
    const sec = secLoinc.length > 0
      ? meetsLabPersistence(snap.labs, secLoinc, {
          min: cfg['secondaryMin'] as number | undefined,
          max: cfg['secondaryMax'] as number | undefined,
          minCount: 1,
        })
      : null;
    if (!prim || !sec) return null;
    evidence = { primary: prim.matched, secondary: sec.matched };
    sourceProvenance = { kind: 'lab_pair', primary: prim.matched[0], secondary: sec.matched[0] };
  }

  // ── Tier A: Lab With Condition (RN-08 Anemia CKD, MT-11 Hypokalemia HTN) ──
  else if (rule.family === 'lab_with_condition') {
    const maxBySex = cfg['maxBySex'] as Record<string, number> | undefined;
    const maxVal = maxBySex ? (maxBySex[snap.sex] ?? maxBySex['F']) : (cfg['max'] as number | undefined);
    const hit = meetsLabPersistence(snap.labs, loinc, { min: cfg['min'] as number | undefined, max: maxVal, minCount: 1 });
    if (!hit) return null;
    evidence = { lab: hit.matched[0], sex_cutoff: maxVal ?? null };
    sourceProvenance = { kind: 'lab_with_condition', observation: hit.matched[0] };
  }

  // ── Tier A: Vital Threshold / Persistence (MT-07 BMI>=40, CV-09 2x BP) ────
  else if (rule.family === 'vital_threshold') {
    const field = (cfg['vitalField'] as 'bmi' | 'spo2') ?? 'bmi';
    const minV = cfg['min'] as number | undefined;
    const maxV = cfg['max'] as number | undefined;
    const vit = [...snap.vitals]
      .sort((a, b) => b.date.localeCompare(a.date))
      .find((v) => v[field] != null && (minV == null || v[field]! >= minV) && (maxV == null || v[field]! <= maxV));
    if (!vit) return null;
    evidence = { [field]: vit[field], observed_at: vit.date };
    sourceProvenance = { kind: 'vital_sign', date: vit.date, field };
  } else if (rule.family === 'vital_persistence') {
    const sbpMin = (cfg['sbpMin'] as number | undefined) ?? 140;
    const dbpMin = (cfg['dbpMin'] as number | undefined) ?? 90;
    const minCount = (cfg['minCount'] as number | undefined) ?? 2;
    const minDays = (cfg['minDaysApart'] as number | undefined) ?? 1;
    const elevated = snap.vitals
      .filter((v) => (v.sbp != null && v.sbp >= sbpMin) || (v.dbp != null && v.dbp >= dbpMin))
      .sort((a, b) => b.date.localeCompare(a.date));
    if (elevated.length < minCount) return null;
    const span = daysBetween(elevated[0]!.date, elevated[1]!.date);
    if (span < minDays) return null;
    evidence = { bp_readings: elevated.slice(0, 2), days_apart: span };
    sourceProvenance = { kind: 'vital_persistence', dates: [elevated[0]!.date, elevated[1]!.date] };
  }

  // ── Tier B: Drug / Procedure / Restage Families ───────────────────────────
  else if (rule.family === 'drug_exposure' || rule.family === 'drug_with_condition') {
    if (matchedMed) {
      evidenceTier = 'drug_device';
      evidence = { medication: matchedMed };
      sourceProvenance = { kind: 'medication_order', term: matchedMed };
    } else if (matchedNote?.hit) {
      evidenceTier = 'note_nlp';
      confidence = 'moderate';
      evidence = { note_keyword: matchedNote.hit.keyword, excerpt: matchedNote.hit.span, observed_at: matchedNote.note.date };
      sourceProvenance = { kind: matchedNote.note.sourceType, sourceId: matchedNote.note.sourceId, span: matchedNote.hit };
    } else {
      return null;
    }
  } else if (rule.family === 'lab_or_drug_restage') {
    currentProblem = snap.activeProblems.find((p) =>
      restageSources.some((src) => p.icd10.toUpperCase().startsWith(src.toUpperCase())),
    );
    const labHit = loinc.length > 0 ? meetsLabPersistence(snap.labs, loinc, { min: cfg['min'] as number | undefined, minCount: 1 }) : null;
    if (!labHit && !matchedMed) return null;
    if (!currentProblem && hasAnyPrefix(problemCodes, rule.prefixes)) return null;
    pass = currentProblem ? 1 : 2;
    evidenceTier = labHit ? 'lab_structured' : 'drug_device';
    evidence = {
      ...(labHit ? { lab: labHit.matched[0] } : {}),
      ...(matchedMed ? { medication: matchedMed } : {}),
      ...(currentProblem ? { current_icd10: currentProblem.icd10 } : {}),
    };
    sourceProvenance = { kind: 'lab_or_drug_restage', lab: labHit?.matched[0] ?? null, med: matchedMed ?? null };
  } else if (rule.family === 'drug_or_lab') {
    const labHit = loinc.length > 0 ? meetsLabPersistence(snap.labs, loinc, { min: cfg['min'] as number | undefined, minCount: 1 }) : null;
    if (matchedMed) {
      evidenceTier = 'drug_device';
      evidence = { medication: matchedMed };
      sourceProvenance = { kind: 'medication_order', term: matchedMed };
    } else if (labHit) {
      evidenceTier = 'lab_structured';
      evidence = { lab: labHit.matched[0] };
      sourceProvenance = { kind: 'observation', obs: labHit.matched[0] };
    } else {
      return null;
    }
  } else if (rule.family === 'procedure_or_vital' || rule.family === 'procedure_or_note') {
    const vitField = cfg['vitalField'] as 'spo2' | undefined;
    const vitHit = vitField === 'spo2'
      ? snap.vitals.find((v) => v.spo2 != null && v.spo2 <= ((cfg['max'] as number | undefined) ?? 88))
      : undefined;
    if (matchedProc) {
      evidenceTier = 'drug_device';
      evidence = { procedure_or_dme: matchedProc };
      sourceProvenance = { kind: 'procedure_performed', term: matchedProc };
    } else if (vitHit) {
      evidenceTier = 'lab_structured';
      evidence = { spo2: vitHit.spo2, observed_at: vitHit.date };
      sourceProvenance = { kind: 'vital_sign', date: vitHit.date, field: 'spo2' };
    } else if (matchedNote?.hit) {
      evidenceTier = 'note_nlp';
      confidence = 'moderate';
      evidence = { note_keyword: matchedNote.hit.keyword, excerpt: matchedNote.hit.span, observed_at: matchedNote.note.date };
      sourceProvenance = { kind: matchedNote.note.sourceType, sourceId: matchedNote.note.sourceId, span: matchedNote.hit };
    } else {
      return null;
    }
  }

  // ── Tier C: Note / Radiology / Pathology NLP (Affirmative Span Guarded) ───
  else if (rule.family === 'note_nlp' || rule.family === 'drug_or_note' || rule.family === 'note_or_lab' || rule.family === 'lab_or_note') {
    const labHit = loinc.length > 0 ? meetsLabPersistence(snap.labs, loinc, { min: cfg['min'] as number | undefined, max: cfg['max'] as number | undefined, minCount: cfg['minCount'] as number | undefined, minDaysApart: cfg['minDaysApart'] as number | undefined }) : null;
    if (matchedNote?.hit) {
      evidenceTier = 'note_nlp';
      confidence = 'moderate';
      evidence = {
        note_keyword: matchedNote.hit.keyword,
        excerpt: matchedNote.hit.span,
        source_type: matchedNote.note.sourceType,
        observed_at: matchedNote.note.date,
        ...(labHit ? { corroborating_lab: labHit.matched[0] } : {}),
      };
      sourceProvenance = {
        kind: matchedNote.note.sourceType,
        sourceId: matchedNote.note.sourceId,
        charStart: matchedNote.hit.start,
        charEnd: matchedNote.hit.end,
        negationGuardPassed: true,
      };
    } else if (matchedMed) {
      evidenceTier = 'drug_device';
      evidence = { medication: matchedMed };
      sourceProvenance = { kind: 'medication_order', term: matchedMed };
    } else if (labHit) {
      evidenceTier = 'lab_structured';
      evidence = { lab: labHit.matched[0] };
      sourceProvenance = { kind: 'observation', obs: labHit.matched[0] };
    } else {
      return null;
    }
  }

  // ── Tier D: Composite Cross-Specialty Syndromes (e.g., MT-12 ATTR-CM) ─────
  else if (rule.family === 'composite_syndrome') {
    const anyCond = (cfg['requiresAnyConditionPrefixes'] as string[] | undefined) ?? [];
    const condMatches = problemCodes.filter((c) => anyCond.some((p) => c.startsWith(p.toUpperCase())));
    if (condMatches.length === 0 || !matchedNote?.hit) return null;
    evidenceTier = 'composite';
    confidence = 'moderate';
    evidence = {
      matching_conditions: condMatches,
      note_keyword: matchedNote.hit.keyword,
      excerpt: matchedNote.hit.span,
      observed_at: matchedNote.note.date,
    };
    sourceProvenance = {
      kind: 'composite_syndrome',
      conditions: condMatches,
      noteSourceId: matchedNote.note.sourceId,
      span: matchedNote.hit,
    };
  } else {
    return null;
  }

  // Compute exact marginal incremental V28 RAF against patient's active problems
  const existingHccs = snap.activeProblems
    .map((p) => icd10ToV28Hcc(p.icd10))
    .filter((h): h is string => h !== null);
  const candidateHcc = rule.hcc ?? icd10ToV28Hcc(firstIcd(rule));
  const marginal = candidateHcc ? computeMarginalRaf(existingHccs, [candidateHcc]) : null;
  const incrementalRaf = rule.ovr != null ? rule.ovr : (marginal?.incrementalRaf ?? 0);

  return {
    conditionId: rule.id,
    domain: rule.domain,
    findingType: `${rule.id.toLowerCase()}_${pass === 1 ? 'restage' : 'unlabeled'}`,
    pass,
    currentProblemId: currentProblem?.problemId,
    currentIcd10: currentProblem?.icd10,
    suggestedIcd10: firstIcd(rule),
    suggestedName: rule.name,
    evidenceTier,
    confidence,
    evidence,
    sourceProvenance,
    incrementalRaf,
    complianceFlags: buildComplianceFlags(rule),
  };
}

let cachedRules: ConditionRuleConfig[] | null = null;

export async function loadConditionRules(): Promise<ConditionRuleConfig[]> {
  if (cachedRules) return cachedRules;
  const raw = await readFile(REGISTER_JSON, 'utf8');
  cachedRules = JSON.parse(raw) as ConditionRuleConfig[];
  return cachedRules;
}

/** Evaluate all 81 rules against a single patient snapshot (deterministic, zero I/O). */
export function evaluateAllConditionsForPatient(
  rules: ConditionRuleConfig[],
  snap: PatientClinicalSnapshot,
): DetectedSuspect[] {
  const out: DetectedSuspect[] = [];
  for (const rule of rules) {
    const hit = evaluateConditionRule(rule, snap);
    if (hit) out.push(hit);
  }
  return out;
}

/**
 * Cohort-scoped single-pass runner for up to `limit` patients with active problem_list rows.
 * Persists new candidates into phm_edw.population_finder_candidate respecting dismissals.
 */
export async function runExpandedConditionFinder(limit = 150): Promise<{
  scanned: number;
  detected: number;
  inserted: number;
  byDomain: Record<string, number>;
  byTier: Record<string, number>;
  proceduresSkippedNoIndex: boolean;
}> {
  // Guard against unindexed 18 GB / 195M-row phm_edw.procedure_performed seq scans
  const procIdxRows = await sql<{ indexname: string }[]>`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'phm_edw'
      AND tablename = 'procedure_performed'
      AND (indexdef LIKE '%(patient_id)%' OR indexdef LIKE '%(patient_id,%')
    LIMIT 1
  `.catch(() => []);
  const hasProcIdx = procIdxRows.length > 0;

  const rules = await loadConditionRules();
  const allLoinc = [...new Set(rules.flatMap((r) => ((r.cfg['loinc'] as string[] | undefined) ?? [])))];
  allLoinc.push('1920-8', '1742-6', '777-3'); // ensure FIB-4 inputs are included

  const cohort = await sql<{ patient_id: number; patient_key: number; age_years: number; sex: string }[]>`
    SELECT DISTINCT pl.patient_id, dp.patient_key,
           GREATEST(0, EXTRACT(YEAR FROM AGE(CURRENT_DATE, p.date_of_birth))::int) AS age_years,
           UPPER(LEFT(COALESCE(p.gender, 'U'), 1)) AS sex
    FROM phm_edw.problem_list pl
    JOIN phm_edw.patient p ON p.patient_id = pl.patient_id AND p.active_ind = 'Y'
    JOIN phm_star.dim_patient dp ON dp.patient_id = pl.patient_id AND dp.is_current = TRUE
    WHERE pl.active_ind = 'Y' AND pl.problem_status = 'Active'
    LIMIT ${Math.max(1, Math.min(2000, limit))}
  `;

  let detected = 0;
  let inserted = 0;
  const byDomain: Record<string, number> = {};
  const byTier: Record<string, number> = {};

  for (const pt of cohort) {
    const [problems, labs, vitals, meds, procs, reports] = await Promise.all([
      sql<{ problem_id: number; icd10_code: string | null }[]>`
        SELECT problem_id, icd10_code FROM phm_edw.problem_list
        WHERE patient_id = ${pt.patient_id} AND problem_status = 'Active' AND active_ind = 'Y' AND icd10_code IS NOT NULL
      `,
      sql<{ code: string; val: string; obs_date: string }[]>`
        SELECT fo.observation_code AS code, fo.value_numeric::text AS val, dd.full_date::text AS obs_date
        FROM phm_star.fact_observation fo
        JOIN phm_star.dim_date dd ON dd.date_key = fo.date_key_obs
        WHERE fo.patient_key = ${pt.patient_key}
          AND fo.observation_code IN ${sql(allLoinc)}
          AND fo.value_numeric IS NOT NULL
        ORDER BY fo.date_key_obs DESC
        LIMIT 80
      `,
      sql<{ recorded_datetime: string; bmi: string | null; bp_systolic: number | null; bp_diastolic: number | null; spo2_percent: string | null }[]>`
        SELECT recorded_datetime::text, bmi::text, bp_systolic, bp_diastolic, spo2_percent::text
        FROM phm_edw.vital_sign
        WHERE patient_id = ${pt.patient_id} AND active_ind = 'Y'
        ORDER BY recorded_datetime DESC LIMIT 12
      `,
      sql<{ name: string }[]>`
        SELECT DISTINCT LOWER(m.medication_name) AS name
        FROM phm_edw.medication_order mo
        JOIN phm_edw.medication m ON m.medication_id = mo.medication_id
        WHERE mo.patient_id = ${pt.patient_id} AND mo.active_ind = 'Y'
        LIMIT 60
      `,
      hasProcIdx
        ? sql<{ desc: string }[]>`
            SELECT DISTINCT LOWER(pr.procedure_desc) AS desc
            FROM phm_edw.procedure_performed pp
            JOIN phm_edw.procedure pr ON pr.procedure_id = pp.procedure_id
            WHERE pp.patient_id = ${pt.patient_id} AND pp.active_ind = 'Y'
            LIMIT 40
          `
        : Promise.resolve([] as { desc: string }[]),
      sql<{ report_id: string; report_name: string | null; conclusion: string | null; effective_datetime: string | null }[]>`
        SELECT report_id::text, report_name, conclusion, effective_datetime::text
        FROM phm_edw.diagnostic_report
        WHERE patient_id = ${pt.patient_id} AND active_ind = 'Y' AND conclusion IS NOT NULL
        ORDER BY effective_datetime DESC NULLS LAST LIMIT 20
      `.catch(() => []),
    ]);

    const snap: PatientClinicalSnapshot = {
      patientId: pt.patient_id,
      ageYears: pt.age_years || 60,
      sex: pt.sex === 'M' || pt.sex === 'F' ? pt.sex : 'U',
      activeProblems: problems.map((p) => ({ problemId: p.problem_id, icd10: p.icd10_code! })),
      labs: labs.map((l) => ({ loinc: l.code, value: Number(l.val), date: l.obs_date.slice(0, 10) })),
      vitals: vitals.map((v) => ({
        date: v.recorded_datetime.slice(0, 10),
        bmi: v.bmi != null ? Number(v.bmi) : null,
        sbp: v.bp_systolic,
        dbp: v.bp_diastolic,
        spo2: v.spo2_percent != null ? Number(v.spo2_percent) : null,
      })),
      medNames: meds.map((m) => m.name),
      procedureTerms: procs.map((p) => p.desc),
      notes: reports.map((r) => ({
        sourceType: 'diagnostic_report',
        sourceId: r.report_id,
        date: (r.effective_datetime ?? '').slice(0, 10),
        text: `${r.report_name ?? ''} ${r.conclusion ?? ''}`,
      })),
    };

    const hits = evaluateAllConditionsForPatient(rules, snap);
    for (const h of hits) {
      detected += 1;
      byDomain[h.domain] = (byDomain[h.domain] ?? 0) + 1;
      byTier[h.evidenceTier] = (byTier[h.evidenceTier] ?? 0) + 1;

      const findingKey = `${h.findingType}:${h.suggestedIcd10}`;
      const [dismissed] = await sql<{ dismissal_id: number }[]>`
        SELECT dismissal_id FROM phm_edw.recommendation_dismissal
        WHERE patient_id = ${pt.patient_id} AND finding_key = ${findingKey}
          AND (dismissed_until IS NULL OR dismissed_until > CURRENT_DATE)
        LIMIT 1
      `;
      if (dismissed) continue;

      const res = await sql<{ candidate_id: number }[]>`
        INSERT INTO phm_edw.population_finder_candidate (
          patient_id, pass, finding_type, current_problem_id, current_icd10,
          suggested_icd10, suggested_name, evidence, confidence, status,
          condition_id, evidence_tier, source_provenance, incremental_raf, compliance_flags
        ) VALUES (
          ${pt.patient_id}, ${h.pass}, ${h.findingType}, ${h.currentProblemId ?? null}, ${h.currentIcd10 ?? null},
          ${h.suggestedIcd10}, ${h.suggestedName.slice(0, 250)}, ${sql.json(h.evidence as never)},
          ${h.confidence}, 'pending',
          ${h.conditionId}, ${h.evidenceTier}, ${sql.json(h.sourceProvenance as never)},
          ${h.incrementalRaf}, ${sql.array(h.complianceFlags)}
        )
        ON CONFLICT (patient_id, finding_type, suggested_icd10) DO NOTHING
        RETURNING candidate_id
      `;
      if (res.length > 0) inserted += 1;
    }
  }

  return { scanned: cohort.length, detected, inserted, byDomain, byTier, proceduresSkippedNoIndex: !hasProcIdx };
}
