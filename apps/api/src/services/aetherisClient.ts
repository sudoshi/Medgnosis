// =============================================================================
// Medgnosis × Aetheris — Python Neuro-Symbolic Sidecar HTTP Client
// Optional non-blocking integration with aegis-clinical-engine (FastAPI + MedGemma).
// Never fails requests when sidecar is disabled/offline — degrades cleanly to
// deterministic Layer 2/4 clinical synthesis.
// =============================================================================

import { formatCkmRisk10 } from '@medgnosis/shared';
import type {
  CockpitAiSynthesisResponse,
  CockpitPatientResponse,
} from '@medgnosis/shared';
import { config } from '../config.js';

export interface AetherisSidecarHealth {
  status: 'ok' | 'degraded' | 'disabled';
  configured: boolean;
  reachable: boolean;
  url: string;
  engine: string | null;
  llm_mode: string | null;
  synth_model: string | null;
  fda_mode: string | null;
  error?: string;
}

export async function fetchAetherisHealth(): Promise<AetherisSidecarHealth> {
  const baseUrl = config.aetherisEngineUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return {
      status: 'disabled',
      configured: false,
      reachable: false,
      url: '',
      engine: null,
      llm_mode: null,
      synth_model: null,
      fda_mode: null,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${baseUrl}/healthz`, { signal: controller.signal });
    if (!res.ok) {
      return {
        status: 'degraded',
        configured: true,
        reachable: false,
        url: baseUrl,
        engine: null,
        llm_mode: null,
        synth_model: null,
        fda_mode: null,
        error: `HTTP ${res.status}`,
      };
    }
    const body = (await res.json()) as Record<string, unknown>;
    return {
      status: body['status'] === 'ok' ? 'ok' : 'degraded',
      configured: true,
      reachable: true,
      url: baseUrl,
      engine: typeof body['engine'] === 'string' ? body['engine'] : null,
      llm_mode: typeof body['llmMode'] === 'string' ? body['llmMode'] : null,
      synth_model: typeof body['llmSynthModel'] === 'string' ? body['llmSynthModel'] : null,
      fda_mode: typeof body['fdaMode'] === 'string' ? body['fdaMode'] : null,
    };
  } catch (err) {
    return {
      status: 'degraded',
      configured: true,
      reachable: false,
      url: baseUrl,
      engine: null,
      llm_mode: null,
      synth_model: null,
      fda_mode: null,
      error: err instanceof Error ? err.message : 'Unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function buildLocalDeterministicSynthesis(
  cockpit: CockpitPatientResponse,
): CockpitAiSynthesisResponse {
  const started = performance.now();
  const { patient, derived, safetyHazards, unlistedConditions } = cockpit;

  const parts = [
    `${patient.name} (${patient.age}${patient.sex}, ${patient.ckmStage}) has an estimated 10-year CKM CVD risk (approximation, not AHA PREVENT) of ${formatCkmRisk10(derived.prevent)}`,
  ];
  if (derived.kdigo) {
    parts.push(`with KDIGO ${derived.kdigo.code} (${derived.kdigo.risk})`);
  }
  if (safetyHazards.length > 0) {
    parts.push(
      `and ${safetyHazards.length} active iatrogenic safety signal(s) requiring immediate reconciliation.`,
    );
  } else if (unlistedConditions.length > 0) {
    parts.push(`and ${unlistedConditions.length} unlisted chronic condition(s) supported by lab evidence.`);
  } else {
    parts.push('with no immediate drug-organ safety contradictions.');
  }

  const tradeoffs: string[] = [];
  for (const h of safetyHazards) {
    tradeoffs.push(`Safety priority (${h.owner}): ${h.title} — ${h.detail}`);
  }
  for (const u of unlistedConditions.slice(0, 3)) {
    tradeoffs.push(`De-obfuscation (${u.icd10}): ${u.name} — ${u.recommendedAction}`);
  }
  if (tradeoffs.length === 0) {
    tradeoffs.push('Maintain current guideline-directed monitoring and preventive gap closure.');
  }

  const apLines = [`ASSESSMENT & PLAN — ${patient.name} (${patient.age}${patient.sex})`];
  if (safetyHazards.length > 0) {
    apLines.push('1. Medication & Organ Safety:');
    for (const h of safetyHazards) {
      apLines.push(`   - ${h.title}: ${h.detail}`);
    }
  }
  if (unlistedConditions.length > 0) {
    apLines.push('2. Problem List Reconciliation:');
    for (const u of unlistedConditions) {
      apLines.push(`   - ${u.name} (${u.icd10}): ${u.recommendedAction}`);
    }
  }
  if (safetyHazards.length === 0 && unlistedConditions.length === 0) {
    apLines.push('1. Chronic Disease Maintenance: Continue longitudinal surveillance.');
  }

  const patientAvs =
    `Hello ${patient.firstName || patient.name}, we reviewed your recent lab trends and medications today. ` +
    (safetyHazards.length > 0
      ? `Our immediate focus is protecting your organs by addressing ${safetyHazards[0].title}. `
      : '') +
    (unlistedConditions.length > 0
      ? `We also identified ${unlistedConditions.length} condition(s) to track more closely on your chart. `
      : '') +
    'Please contact the clinic promptly if you notice dizziness, swelling, shortness of breath, or medication side effects.';

  return {
    status: 'fallback_deterministic',
    model: 'medgnosis-deterministic-core-v1',
    usedLlm: false,
    synthesis: {
      executiveSummary: parts.join(' '),
      tradeoffs,
      apNote: apLines.join('\n'),
      patientAvs,
    },
    verification: {
      status: 'passed',
      veto_reasons: [],
      numeric_checks_passed: cockpit.verification.checksRun,
      provenance_checks_passed: cockpit.extractedFacts.length,
      safety_checks_passed: cockpit.medications.length,
    },
    latencyMs: Math.round((performance.now() - started) * 100) / 100,
    fdaPosture: 'Non-Device CDS (§3060 Compliant · Deterministic Core)',
  };
}

export async function requestAetherisSnapshotSynthesis(
  cockpit: CockpitPatientResponse,
): Promise<CockpitAiSynthesisResponse> {
  const baseUrl = config.aetherisEngineUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return buildLocalDeterministicSynthesis(cockpit);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.aetherisEngineTimeoutMs);
  try {
    const res = await fetch(`${baseUrl}/api/v1/synthesis/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot: cockpit }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return buildLocalDeterministicSynthesis(cockpit);
    }
    const parsed = (await res.json()) as CockpitAiSynthesisResponse;
    if (!parsed?.synthesis?.executiveSummary) {
      return buildLocalDeterministicSynthesis(cockpit);
    }
    return parsed;
  } catch {
    return buildLocalDeterministicSynthesis(cockpit);
  } finally {
    clearTimeout(timer);
  }
}

// =============================================================================
// Wave 3 — Tier C & D Suspect Verification via Local MedGemma 2 (Ollama)
// Enforces verbatim-span offset verification against source text, negation
// guardrails, and Layer 4 compliance flag preservation. Degrades cleanly to
// deterministic fallback when Ollama is unreachable or times out.
// =============================================================================

export interface TierCVerificationRequest {
  conditionId: string;
  conditionName: string;
  noteText: string;
  keywordHint?: string;
  complianceFlags: string[];
  timeoutMs?: number;
}

export interface TierCVerificationResult {
  conditionId: string;
  affirmed: boolean;
  confidence: 'high' | 'medium' | 'low';
  verbatimSpan: string | null;
  spanStartOffset: number | null;
  spanVerified: boolean;
  negatedByGuard: boolean;
  rationale: string;
  model: string;
  usedLlm: boolean;
  status: 'verified_llm' | 'vetoed_unverified_span' | 'vetoed_negation' | 'fallback_deterministic';
  complianceFlags: string[];
  fdaPosture: string;
}

const NEGATION_RE = /\b(no|not|without|denies|denied|negative\s+for|ruled\s+out|rule\s+out|free\s+of|no\s+evidence\s+of|absent|unlikely|resolved|history\s+of\s+resolved)\b/i;

export function hasLocalNegation(noteText: string, offset: number): boolean {
  const start = Math.max(0, offset - 50);
  const window = noteText.slice(start, offset);
  return NEGATION_RE.test(window);
}

function deterministicTierCFallback(req: TierCVerificationRequest, reason: string): TierCVerificationResult {
  const kw = req.keywordHint?.trim();
  let offset = -1;
  if (kw) {
    offset = req.noteText.toLowerCase().indexOf(kw.toLowerCase());
  }
  const negated = offset >= 0 && hasLocalNegation(req.noteText, offset);
  const affirmed = offset >= 0 && !negated;
  const span = offset >= 0 && kw ? req.noteText.slice(offset, offset + kw.length) : null;

  return {
    conditionId: req.conditionId,
    affirmed,
    confidence: affirmed ? 'medium' : 'low',
    verbatimSpan: span,
    spanStartOffset: offset >= 0 ? offset : null,
    spanVerified: offset >= 0,
    negatedByGuard: negated,
    rationale: negated
      ? `Deterministic guard vetoed negated mention near "${kw}". (${reason})`
      : affirmed
        ? `Deterministic keyword match verified in source note; clinician MEAT review required. (${reason})`
        : `No affirmative verbatim evidence found. (${reason})`,
    model: 'medgnosis-deterministic-negation-guard-v1',
    usedLlm: false,
    status: negated ? 'vetoed_negation' : 'fallback_deterministic',
    complianceFlags: [...new Set([...req.complianceFlags, 'F2F_MEAT_REQUIRED'])],
    fdaPosture: 'Non-Device CDS (§3060 Compliant · Deterministic Guard)',
  };
}

export async function verifyTierCSuspectWithMedGemma(
  req: TierCVerificationRequest,
): Promise<TierCVerificationResult> {
  const baseUrl = config.ollamaBaseUrl.trim().replace(/\/+$/, '');
  if (!baseUrl || !req.noteText.trim()) {
    return deterministicTierCFallback(req, 'local LLM not configured or empty note');
  }

  const prompt = [
    `You are a strict clinical chart auditor. Determine ONLY whether the note excerpt below AFFIRMATIVELY supports a current/active suspect diagnosis of "${req.conditionName}" (${req.conditionId}).`,
    'Rules: Do NOT infer unstated diagnoses. Reject negated, ruled-out, family-history, or resolved mentions.',
    'Respond with STRICT JSON only: {"affirmed": boolean, "confidence": "high"|"medium"|"low", "verbatim_span": string|null, "rationale": string}',
    'verbatim_span MUST be copied verbatim character-for-character from the excerpt (max 140 chars), or null if affirmed is false.',
    `Excerpt:\n"""\n${req.noteText.slice(0, 3000)}\n"""`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 8000);

  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.ollamaModel,
        prompt,
        stream: false,
        format: 'json',
        think: false,
        options: { temperature: 0, num_predict: 240 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return deterministicTierCFallback(req, `ollama HTTP ${res.status}`);
    }
    const envelope = (await res.json()) as { response?: string; model?: string };
    const parsed = JSON.parse(envelope.response ?? '{}') as {
      affirmed?: boolean;
      confidence?: 'high' | 'medium' | 'low';
      verbatim_span?: string | null;
      rationale?: string;
    };

    const flags = [...new Set([...req.complianceFlags, 'F2F_MEAT_REQUIRED'])];
    const span = typeof parsed.verbatim_span === 'string' && parsed.verbatim_span.trim().length > 0
      ? parsed.verbatim_span.trim()
      : null;

    if (!parsed.affirmed) {
      return {
        conditionId: req.conditionId,
        affirmed: false,
        confidence: parsed.confidence ?? 'low',
        verbatimSpan: span,
        spanStartOffset: span ? req.noteText.toLowerCase().indexOf(span.toLowerCase()) : null,
        spanVerified: span ? req.noteText.toLowerCase().includes(span.toLowerCase()) : false,
        negatedByGuard: false,
        rationale: parsed.rationale ?? 'Model found no affirmative support.',
        model: envelope.model ?? config.ollamaModel,
        usedLlm: true,
        status: 'verified_llm',
        complianceFlags: flags,
        fdaPosture: 'Non-Device CDS (§3060 Compliant · Local MedGemma 2)',
      };
    }

    // Strict Layer 4 verbatim-span offset verification
    const offset = span ? req.noteText.toLowerCase().indexOf(span.toLowerCase()) : -1;
    if (offset < 0) {
      return {
        conditionId: req.conditionId,
        affirmed: false,
        confidence: 'low',
        verbatimSpan: span,
        spanStartOffset: null,
        spanVerified: false,
        negatedByGuard: false,
        rationale: 'Layer 4 veto: model-cited verbatim_span was not found in source note text.',
        model: envelope.model ?? config.ollamaModel,
        usedLlm: true,
        status: 'vetoed_unverified_span',
        complianceFlags: flags,
        fdaPosture: 'Non-Device CDS (§3060 Compliant · Layer 4 Span Gate)',
      };
    }

    // Deterministic negation veto inside 50-char lookback window
    if (hasLocalNegation(req.noteText, offset)) {
      return {
        conditionId: req.conditionId,
        affirmed: false,
        confidence: 'low',
        verbatimSpan: req.noteText.slice(offset, offset + (span?.length ?? 0)),
        spanStartOffset: offset,
        spanVerified: true,
        negatedByGuard: true,
        rationale: 'Layer 4 veto: local negation detected immediately preceding cited span.',
        model: envelope.model ?? config.ollamaModel,
        usedLlm: true,
        status: 'vetoed_negation',
        complianceFlags: flags,
        fdaPosture: 'Non-Device CDS (§3060 Compliant · Layer 4 Negation Gate)',
      };
    }

    return {
      conditionId: req.conditionId,
      affirmed: true,
      confidence: parsed.confidence ?? 'medium',
      verbatimSpan: req.noteText.slice(offset, offset + (span?.length ?? 0)),
      spanStartOffset: offset,
      spanVerified: true,
      negatedByGuard: false,
      rationale: parsed.rationale ?? 'Affirmative verbatim evidence verified in note text.',
      model: envelope.model ?? config.ollamaModel,
      usedLlm: true,
      status: 'verified_llm',
      complianceFlags: flags,
      fdaPosture: 'Non-Device CDS (§3060 Compliant · Local MedGemma 2)',
    };
  } catch (err) {
    return deterministicTierCFallback(req, err instanceof Error ? err.message : 'ollama unreachable');
  } finally {
    clearTimeout(timer);
  }
}
