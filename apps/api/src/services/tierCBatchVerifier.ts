// =============================================================================
// Medgnosis API — Tier C & D MedGemma 2 Batch Note Verification Service
// Scans free-text clinical notes (clinical_note, consult_note, diagnostic_report)
// for Tier C/D keyword hits, excludes already-coded active problems, and runs
// sequential local MedGemma 2 verification with Layer 4 verbatim-span + negation
// gates. Never auto-codes diagnoses — always routes to clinician F2F/video MEAT.
// =============================================================================

import { sql } from '@medgnosis/db';
import {
  verifyTierCSuspectWithMedGemma,
  type TierCVerificationResult,
} from './aetherisClient.js';
import { loadConditionRules, type ConditionRuleConfig } from './conditionDetector.js';
import { computeMarginalRaf, icd10ToV28Hcc } from './v28Scorer.js';

export interface TierCBatchOptions {
  /** Maximum number of patient-condition pairs to send to MedGemma 2 in one batch. */
  maxVerifications?: number;
  /** Maximum clinical_note rows to pre-filter (newest first). */
  maxNotes?: number;
  /** Optional subset of condition IDs (e.g., ['ON-03', 'IM-05']). */
  conditionIds?: string[];
  /** When true, runs full LLM verification without inserting into population_finder_candidate. */
  dryRun?: boolean;
  /** Optional per-note LLM timeout ms (default 15000). */
  timeoutMs?: number;
}

export interface TierCBatchSample {
  conditionId: string;
  sourceType: 'clinical_note' | 'consult_note' | 'diagnostic_report';
  sourceId: string;
  keywordHint: string;
  status: TierCVerificationResult['status'];
  affirmed: boolean;
  spanVerified: boolean;
  negatedByGuard: boolean;
  usedLlm: boolean;
  model: string;
  confidence: TierCVerificationResult['confidence'];
  rationale: string;
  inserted: boolean;
  complianceFlags: string[];
}

export interface TierCBatchResult {
  notesScanned: {
    clinicalNotes: number;
    consultNotes: number;
    diagnosticReports: number;
  };
  rulesEvaluated: number;
  candidatePairsFound: number;
  skippedAlreadyCoded: number;
  skippedDismissed: number;
  verifiedCount: number;
  llmVerified: number;
  affirmed: number;
  vetoedUnverifiedSpan: number;
  vetoedNegation: number;
  fallbackDeterministic: number;
  inserted: number;
  dryRun: boolean;
  elapsedMs: number;
  samples: TierCBatchSample[];
}

interface RawNoteRecord {
  sourceType: 'clinical_note' | 'consult_note' | 'diagnostic_report';
  sourceId: string;
  patientId: number;
  noteDate: string;
  text: string;
}

function normalizeIcd(code: string): string {
  return code.trim().toUpperCase();
}

function hasAnyPrefix(codes: string[], prefixes: string[]): boolean {
  if (prefixes.length === 0) return false;
  return codes.some((c) => prefixes.some((p) => c.startsWith(p.toUpperCase())));
}

function firstIcd(rule: ConditionRuleConfig): string {
  return rule.icd10.split(/[\s,/]+/)[0] ?? rule.icd10;
}

function buildFlags(rule: ConditionRuleConfig): string[] {
  const flags = ['F2F_MEAT_REQUIRED'];
  if (rule.oig) flags.push('OIG_HIGH_RISK');
  if (rule.path) flags.push('PATHOLOGY_CONFIRM_REQUIRED');
  if (rule.nonmap) flags.push('NON_MAPPING_SAFETY_ONLY');
  return flags;
}

/** Extract a focused excerpt (~900 chars) centered around the matched keyword. */
export function extractKeywordWindow(text: string, keyword: string, radius = 420): string {
  const idx = text.toLowerCase().indexOf(keyword.toLowerCase());
  if (idx < 0) return text.slice(0, radius * 2);
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + keyword.length + radius);
  return text.slice(start, end).trim();
}

export async function runTierCMedGemmaBatch(
  options: TierCBatchOptions = {},
): Promise<TierCBatchResult> {
  const started = Date.now();
  const maxVerifications = Math.max(1, Math.min(200, options.maxVerifications ?? 25));
  const maxNotes = Math.max(10, Math.min(10_000, options.maxNotes ?? 5000));
  const dryRun = Boolean(options.dryRun);
  const filterSet = options.conditionIds?.length
    ? new Set(options.conditionIds.map((c) => c.toUpperCase()))
    : null;

  const allRules = await loadConditionRules();
  const rules = allRules.filter((r) => {
    if (r.tier !== 'C' && r.tier !== 'D') return false;
    if (filterSet && !filterSet.has(r.id.toUpperCase())) return false;
    const kws = (r.cfg['noteKeywords'] as string[] | undefined) ?? [];
    return kws.length > 0;
  });

  // Load recent notes across all 3 structured narrative tables
  const [clinicalRows, consultRows, reportRows] = await Promise.all([
    sql<{ note_id: string; patient_id: number; note_date: string; text: string }[]>`
      SELECT
        note_id::text,
        patient_id,
        COALESCE(finalized_at, created_date)::date::text AS note_date,
        CONCAT_WS(' | ',
          NULLIF(BTRIM(chief_complaint), ''),
          NULLIF(BTRIM(subjective), ''),
          NULLIF(BTRIM(objective), ''),
          NULLIF(BTRIM(assessment), ''),
          NULLIF(BTRIM(plan_text), '')
        ) AS text
      FROM phm_edw.clinical_note
      WHERE active_ind = 'Y'
      ORDER BY created_date DESC
      LIMIT ${maxNotes}
    `.catch(() => []),
    sql<{ consult_note_id: number; patient_id: number; note_date: string; text: string }[]>`
      SELECT
        consult_note_id,
        patient_id,
        COALESCE(note_datetime, created_date)::date::text AS note_date,
        CONCAT_WS(' | ',
          NULLIF(BTRIM(summary), ''),
          NULLIF(BTRIM(findings), ''),
          NULLIF(BTRIM(recommendations), '')
        ) AS text
      FROM phm_edw.consult_note
      WHERE active_ind = 'Y'
      ORDER BY note_datetime DESC NULLS LAST
      LIMIT 500
    `.catch(() => []),
    sql<{ report_id: string; patient_id: number; note_date: string; text: string }[]>`
      SELECT
        report_id::text,
        patient_id,
        COALESCE(effective_datetime, created_date)::date::text AS note_date,
        CONCAT_WS(' — ',
          NULLIF(BTRIM(report_name), ''),
          NULLIF(BTRIM(conclusion), '')
        ) AS text
      FROM phm_edw.diagnostic_report
      WHERE active_ind = 'Y' AND conclusion IS NOT NULL AND BTRIM(conclusion) <> ''
      ORDER BY effective_datetime DESC NULLS LAST
      LIMIT 500
    `.catch(() => []),
  ]);

  const notes: RawNoteRecord[] = [
    ...clinicalRows.map((r) => ({
      sourceType: 'clinical_note' as const,
      sourceId: r.note_id,
      patientId: r.patient_id,
      noteDate: r.note_date,
      text: r.text,
    })),
    ...consultRows.map((r) => ({
      sourceType: 'consult_note' as const,
      sourceId: String(r.consult_note_id),
      patientId: r.patient_id,
      noteDate: r.note_date,
      text: r.text,
    })),
    ...reportRows.map((r) => ({
      sourceType: 'diagnostic_report' as const,
      sourceId: r.report_id,
      patientId: r.patient_id,
      noteDate: r.note_date,
      text: r.text,
    })),
  ].filter((n) => n.text.length > 0);

  // Cheap keyword pre-filter (one candidate pair per patient + condition)
  interface MatchedPair {
    note: RawNoteRecord;
    rule: ConditionRuleConfig;
    keyword: string;
    excerpt: string;
  }
  const seenPairs = new Set<string>();
  const matchedPairs: MatchedPair[] = [];

  for (const note of notes) {
    const lower = note.text.toLowerCase();
    for (const rule of rules) {
      const pairKey = `${note.patientId}:${rule.id}`;
      if (seenPairs.has(pairKey)) continue;
      const kws = (rule.cfg['noteKeywords'] as string[] | undefined) ?? [];
      const hitKw = kws.find((kw) => kw.trim().length >= 3 && lower.includes(kw.toLowerCase()));
      if (hitKw) {
        seenPairs.add(pairKey);
        matchedPairs.push({
          note,
          rule,
          keyword: hitKw.trim(),
          excerpt: extractKeywordWindow(note.text, hitKw.trim()),
        });
      }
    }
  }

  let skippedAlreadyCoded = 0;
  let skippedDismissed = 0;
  let verifiedCount = 0;
  let llmVerified = 0;
  let affirmed = 0;
  let vetoedUnverifiedSpan = 0;
  let vetoedNegation = 0;
  let fallbackDeterministic = 0;
  let inserted = 0;
  const samples: TierCBatchSample[] = [];

  for (const pair of matchedPairs) {
    if (verifiedCount >= maxVerifications) break;

    const problems = await sql<{ icd10_code: string | null }[]>`
      SELECT icd10_code FROM phm_edw.problem_list
      WHERE patient_id = ${pair.note.patientId} AND problem_status = 'Active' AND active_ind = 'Y' AND icd10_code IS NOT NULL
    `;
    const activeCodes = problems.map((p) => normalizeIcd(p.icd10_code!));
    const excludePrefixes = (pair.rule.cfg['excludeIcdPrefixes'] as string[] | undefined) ?? [];
    if (hasAnyPrefix(activeCodes, excludePrefixes)) {
      skippedAlreadyCoded += 1;
      continue;
    }

    const suggestedIcd10 = firstIcd(pair.rule);
    const findingType = `${pair.rule.id.toLowerCase()}_unlabeled`;
    const findingKey = `${findingType}:${suggestedIcd10}`;
    const [dismissed] = await sql<{ dismissal_id: number }[]>`
      SELECT dismissal_id FROM phm_edw.recommendation_dismissal
      WHERE patient_id = ${pair.note.patientId} AND finding_key = ${findingKey}
        AND (dismissed_until IS NULL OR dismissed_until > CURRENT_DATE)
      LIMIT 1
    `;
    if (dismissed) {
      skippedDismissed += 1;
      continue;
    }

    const complianceFlags = buildFlags(pair.rule);
    const verdict = await verifyTierCSuspectWithMedGemma({
      conditionId: pair.rule.id,
      conditionName: pair.rule.name,
      noteText: pair.excerpt,
      keywordHint: pair.keyword,
      complianceFlags,
      timeoutMs: options.timeoutMs ?? 15_000,
    });

    verifiedCount += 1;
    if (verdict.usedLlm) llmVerified += 1;
    if (verdict.status === 'vetoed_unverified_span') vetoedUnverifiedSpan += 1;
    if (verdict.status === 'vetoed_negation') vetoedNegation += 1;
    if (verdict.status === 'fallback_deterministic') fallbackDeterministic += 1;

    let wasInserted = false;
    if (verdict.affirmed) {
      affirmed += 1;
      if (!dryRun) {
        const existingHccs = activeCodes
          .map((c) => icd10ToV28Hcc(c))
          .filter((h): h is string => h !== null);
        const candidateHcc = pair.rule.hcc ?? icd10ToV28Hcc(suggestedIcd10);
        const marginal = candidateHcc ? computeMarginalRaf(existingHccs, [candidateHcc]) : null;
        const incrementalRaf = pair.rule.ovr != null ? pair.rule.ovr : (marginal?.incrementalRaf ?? 0);

        const res = await sql<{ candidate_id: number }[]>`
          INSERT INTO phm_edw.population_finder_candidate (
            patient_id, pass, finding_type, current_problem_id, current_icd10,
            suggested_icd10, suggested_name, evidence, confidence, status,
            condition_id, evidence_tier, source_provenance, incremental_raf, compliance_flags
          ) VALUES (
            ${pair.note.patientId}, 2, ${findingType}, NULL, NULL,
            ${suggestedIcd10}, ${pair.rule.name.slice(0, 250)},
            ${sql.json({
              keyword: pair.keyword,
              span: verdict.verbatimSpan,
              observed_at: pair.note.noteDate,
              rationale: verdict.rationale,
            } as never)},
            ${verdict.confidence}, 'pending',
            ${pair.rule.id}, 'note_nlp',
            ${sql.json({
              kind: 'tier_c_medgemma',
              sourceType: pair.note.sourceType,
              sourceId: pair.note.sourceId,
              model: verdict.model,
              usedLlm: verdict.usedLlm,
              spanVerified: verdict.spanVerified,
              spanStartOffset: verdict.spanStartOffset,
              status: verdict.status,
              verifiedAt: new Date().toISOString(),
            } as never)},
            ${incrementalRaf},
            ${sql.array(verdict.complianceFlags)}
          )
          ON CONFLICT (patient_id, finding_type, suggested_icd10) DO NOTHING
          RETURNING candidate_id
        `;
        if (res.length > 0) {
          inserted += 1;
          wasInserted = true;
        }
      }
    }

    if (samples.length < 25) {
      samples.push({
        conditionId: pair.rule.id,
        sourceType: pair.note.sourceType,
        sourceId: pair.note.sourceId,
        keywordHint: pair.keyword,
        status: verdict.status,
        affirmed: verdict.affirmed,
        spanVerified: verdict.spanVerified,
        negatedByGuard: verdict.negatedByGuard,
        usedLlm: verdict.usedLlm,
        model: verdict.model,
        confidence: verdict.confidence,
        rationale: verdict.rationale,
        inserted: wasInserted,
        complianceFlags: verdict.complianceFlags,
      });
    }
  }

  return {
    notesScanned: {
      clinicalNotes: clinicalRows.length,
      consultNotes: consultRows.length,
      diagnosticReports: reportRows.length,
    },
    rulesEvaluated: rules.length,
    candidatePairsFound: matchedPairs.length,
    skippedAlreadyCoded,
    skippedDismissed,
    verifiedCount,
    llmVerified,
    affirmed,
    vetoedUnverifiedSpan,
    vetoedNegation,
    fallbackDeterministic,
    inserted,
    dryRun,
    elapsedMs: Date.now() - started,
    samples,
  };
}
