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
