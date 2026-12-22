// =============================================================================
// Medgnosis API — Clinical AI, HTI-1 Predictive DSI & Consent Governance Routes
// Mounted under /api/v1/admin/ai (inherits authenticate + requireRole(['admin']))
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';
import { config } from '../../config.js';
import { fetchAetherisHealth } from '../../services/aetherisClient.js';

interface PersistedAiSettingsRow {
  active_provider: string;
  ai_insights_enabled: boolean;
  ollama_base_url: string | null;
  ollama_model: string | null;
  abby_provider: string;
  abby_fast_model: string | null;
  abby_deep_model: string | null;
  abby_tts_enabled: boolean;
  updated_at: string;
  updated_by_email: string | null;
}

const HTI1_DSI_REGISTRY = [
  {
    id: 'aha-prevent-2024',
    name: 'AHA PREVENT 2024 10-Yr & 30-Yr CVD Risk Equations',
    category: 'predictive_risk',
    version: 'AHA-PREVENT-2024.2',
    fdaClassification: 'FDA §3060 Non-Device CDS (Transparent Deterministic)',
    intendedUse: 'Primary cardiovascular risk stratification (Total CVD, ASCVD, Heart Failure) for adults aged 30–79 without known ASCVD.',
    cautionedOutOfScope: 'Not validated for patients <30 or >79 years or acute coronary syndromes; 30-year equations validated for ages 30–59.',
    trainingAndValidationBasis:
      'Published AHA PREVENT equations (Khan et al., Circulation 2024;149:430–449 + 2026-10-14 Erratum, doi:10.1161/CIRCULATIONAHA.123.067626). Supports base, uACR, HbA1c, SDI, and full 10- and 30-year sex-specific equations mechanically extracted from preventr and verified against R golden test vectors. Returns insufficient data when required SBP, lipids, or eGFR are missing.',
    fairnessAndBiasNotes: 'Race-free equations incorporating kidney (eGFR, uACR), metabolic (BMI, HbA1c), and optional social deprivation (SDI) predictors.',
    maintenanceCadence: 'Annual guideline sync against AHA/ACC PREVENT updates.',
    active: true,
    layer4Guarded: true,
  },
  {
    id: 'kdigo-2024-ckd',
    name: 'KDIGO 2024 CKD Heat-Map & Rapid eGFR Slope Detector',
    category: 'deterministic_clinical',
    version: 'KDIGO-2024.1',
    fdaClassification: 'FDA §3060 Non-Device CDS (Guideline-Encoded)',
    intendedUse: 'Detect unlisted CKD stages (G1–G5 / A1–A3), rapid progression (>5 mL/min/yr), and nephrotoxic combinations.',
    cautionedOutOfScope: 'Not intended for acute kidney injury (AKI) or dialysis-dependent ESRD dosing.',
    trainingAndValidationBasis: 'Deterministic KDIGO 2024 clinical practice guidelines and CKD-EPI 2021 creatinine equation.',
    fairnessAndBiasNotes: 'Uses race-free CKD-EPI 2021 refit equation.',
    maintenanceCadence: 'Reviewed upon KDIGO guideline revisions.',
    active: true,
    layer4Guarded: true,
  },
  {
    id: 'aasld-fib4',
    name: 'FIB-4 Hepatic Fibrosis Index (MASLD Triage)',
    category: 'deterministic_clinical',
    version: 'AASLD-2024',
    fdaClassification: 'FDA §3060 Non-Device CDS',
    intendedUse: 'First-line non-invasive liver fibrosis risk stratification in metabolic dysfunction-associated steatotic liver disease.',
    cautionedOutOfScope: 'Reduced specificity in age >65 (higher low-risk cutoff 2.0) and age <35; invalid during acute hepatitis flares.',
    trainingAndValidationBasis: 'Published Sterling et al. / AASLD / AGA guidance.',
    fairnessAndBiasNotes: 'Age-adjusted interpretation warnings surfaced directly in clinician drawer.',
    maintenanceCadence: 'Annual hepatology guideline audit.',
    active: true,
    layer4Guarded: true,
  },
  {
    id: 'cha2ds2-vasc',
    name: 'CHA₂DS₂-VASc Anticoagulation Gap Model',
    category: 'predictive_risk',
    version: 'ACC-AHA-2023',
    fdaClassification: 'FDA §3060 Non-Device CDS',
    intendedUse: 'Identify atrial fibrillation patients with elevated stroke risk lacking documented anticoagulation.',
    cautionedOutOfScope: 'Does not replace bleeding risk assessment (HAS-BLED) or valvular AFib/mechanical valve contraindications.',
    trainingAndValidationBasis: 'ACC/AHA/HRS Atrial Fibrillation Clinical Practice Guidelines.',
    fairnessAndBiasNotes: 'Sex category threshold properly stratified (≥2 men, ≥3 women).',
    maintenanceCadence: 'Reviewed annually against ACC/AHA guidance.',
    active: true,
    layer4Guarded: true,
  },
  {
    id: 'medgemma2-synthesis',
    name: 'MedGemma 2 Clinical Synthesis & Note Extraction (Layer 3 + Layer 4 Gate)',
    category: 'generative_synthesis',
    version: 'MedGemma2-L4-Verified',
    fdaClassification: 'FDA §3060 Non-Device CDS (Human-in-the-Loop, Zero Autonomous Execution)',
    intendedUse: 'Summarize longitudinal organ trajectories, draft structured A&P / plain-language AVS, and extract verbatim clinical facts from progress notes.',
    cautionedOutOfScope: 'NEVER computes deterministic clinical math, NEVER overrides hard drug/allergy/renal vetoes, and NEVER commits orders without clinician sign-off.',
    trainingAndValidationBasis: 'Local GPU inference (zero-BAA data residency) verified against canonical FHIR/EDW numeric bounds (±0.15) and hard Layer 2B drug-safety rules.',
    fairnessAndBiasNotes: 'All outputs require verifiable source span citations; hallucinations or unsafe drug suggestions trigger automatic Layer 4 hard veto and audit logging.',
    maintenanceCadence: 'Continuous Layer 4 veto-rate monitoring + 15-case golden-patient regression suite.',
    active: true,
    layer4Guarded: true,
  },
] as const;

const ALLOWED_PROVIDERS = new Set(['ollama', 'anthropic', 'gemini', 'openai', 'offline']);
const ALLOWED_ABBY_PROVIDERS = new Set(['gemini', 'ollama', 'openai', 'offline']);

export default async function adminAiGovernanceRoutes(app: FastifyInstance) {
  app.get('/governance', async () => {
    const [persistedRes, sidecarRes, vetoStatsRes, consentRes] = await Promise.allSettled([
      sql<PersistedAiSettingsRow[]>`
        SELECT
          s.active_provider,
          s.ai_insights_enabled,
          s.ollama_base_url,
          s.ollama_model,
          s.abby_provider,
          s.abby_fast_model,
          s.abby_deep_model,
          s.abby_tts_enabled,
          s.updated_at::text AS updated_at,
          u.email AS updated_by_email
        FROM public.ai_provider_settings s
        LEFT JOIN public.app_users u ON u.id = s.updated_by
        WHERE s.setting_key = 'default'
        LIMIT 1
      `,
      fetchAetherisHealth(),
      sql<{ reason: string; count: string; latest_at: string | null }[]>`
        SELECT
          COALESCE(details->>'reason', details->>'veto_reason', 'deterministic_safety_veto') AS reason,
          COUNT(*)::text AS count,
          MAX(created_at)::text AS latest_at
        FROM public.audit_log
        WHERE action = 'cockpit_gate_veto'
          AND created_at >= NOW() - INTERVAL '30 days'
        GROUP BY 1
        ORDER BY COUNT(*) DESC
        LIMIT 10
      `,
      sql<{ active_users: string; consented_users: string }[]>`
        SELECT
          COUNT(*) FILTER (WHERE is_active = TRUE)::text AS active_users,
          COUNT(*) FILTER (WHERE is_active = TRUE AND ai_consent_given_at IS NOT NULL)::text AS consented_users
        FROM public.app_users
      `,
    ]);

    const persisted = persistedRes.status === 'fulfilled' ? persistedRes.value[0] : undefined;
    const sidecar = sidecarRes.status === 'fulfilled' ? sidecarRes.value : null;
    const vetoRows = vetoStatsRes.status === 'fulfilled' ? vetoStatsRes.value : [];
    const consentRow = consentRes.status === 'fulfilled' ? consentRes.value[0] : undefined;

    const activeUsers = Number(consentRow?.active_users ?? 0);
    const consentedUsers = Number(consentRow?.consented_users ?? 0);
    const totalVetoes = vetoRows.reduce((sum, r) => sum + Number(r.count), 0);
    const latestVetoAt = vetoRows.reduce<string | null>((latest, r) => {
      if (!r.latest_at) return latest;
      if (!latest || r.latest_at > latest) return r.latest_at;
      return latest;
    }, null);

    const activeProvider = persisted?.active_provider ?? config.aiProvider;
    const cloudPhiAllowed =
      activeProvider === 'anthropic'
        ? config.anthropicBaaSigned
        : activeProvider === 'ollama' || activeProvider === 'offline';

    return {
      success: true,
      data: {
        providerConfig: {
          activeProvider,
          aiInsightsEnabled: persisted?.ai_insights_enabled ?? config.aiInsightsEnabled,
          anthropicBaaSigned: config.anthropicBaaSigned,
          cloudPhiAllowed,
          ollamaBaseUrl: persisted?.ollama_base_url ?? config.ollamaBaseUrl,
          ollamaModel: persisted?.ollama_model ?? config.ollamaModel,
          abbyProvider: persisted?.abby_provider ?? config.abbyAiProvider,
          abbyFastModel: persisted?.abby_fast_model ?? process.env['GEMINI_FAST_MODEL'] ?? 'gemini-2.5-flash',
          abbyDeepModel: persisted?.abby_deep_model ?? process.env['GEMINI_DEEP_MODEL'] ?? 'gemini-2.5-pro',
          abbyTtsEnabled: persisted?.abby_tts_enabled ?? false,
          aetherisEngineUrl: process.env['AETHERIS_ENGINE_URL'] ?? null,
          persistedUpdatedAt: persisted?.updated_at ?? null,
          persistedUpdatedBy: persisted?.updated_by_email ?? null,
        },
        aetherisSidecar: {
          status: sidecar?.status ?? 'disabled',
          configured: sidecar?.configured ?? false,
          reachable: sidecar?.reachable ?? false,
          engine: sidecar?.engine ?? null,
          llmMode: sidecar?.llm_mode ?? null,
          synthModel: sidecar?.synth_model ?? null,
          fdaMode: sidecar?.fda_mode ?? null,
        },
        layer4Vetoes30d: {
          total: totalVetoes,
          byReason: vetoRows.map((r) => ({ reason: r.reason, count: Number(r.count) })),
          latestAt: latestVetoAt,
        },
        consentCoverage: {
          activeUsers,
          consentedUsers,
          adoptionPct: activeUsers > 0 ? Math.round((consentedUsers / activeUsers) * 1000) / 10 : 0,
        },
        dsiRegistry: HTI1_DSI_REGISTRY,
      },
    };
  });

  app.patch<{
    Body: {
      activeProvider?: string;
      aiInsightsEnabled?: boolean;
      ollamaBaseUrl?: string;
      ollamaModel?: string;
      abbyProvider?: string;
      abbyFastModel?: string;
      abbyDeepModel?: string;
      abbyTtsEnabled?: boolean;
      reason?: string;
    };
  }>(
    '/provider',
    { preHandler: [app.requireSuperAdmin, app.requirePermission('admin:ai-providers')] },
    async (req, reply) => {
      const body = req.body ?? {};
      const activeProvider = body.activeProvider ?? config.aiProvider;
      const abbyProvider = body.abbyProvider ?? config.abbyAiProvider;
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

      if (!ALLOWED_PROVIDERS.has(activeProvider)) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_PROVIDER', message: 'Unsupported AI provider' },
        });
      }
      if (!ALLOWED_ABBY_PROVIDERS.has(abbyProvider)) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_ABBY_PROVIDER', message: 'Unsupported Abby provider' },
        });
      }
      if (activeProvider === 'anthropic' && !config.anthropicBaaSigned) {
        return reply.status(412).send({
          success: false,
          error: {
            code: 'BAA_REQUIRED',
            message: 'ANTHROPIC_BAA_SIGNED=true must be configured before enabling cloud Anthropic PHI routing',
          },
        });
      }
      if (
        (abbyProvider === 'gemini' && !config.geminiBaaSigned) ||
        (abbyProvider === 'openai' && !config.openaiBaaSigned) ||
        (abbyProvider === 'anthropic' && !config.anthropicBaaSigned)
      ) {
        return reply.status(412).send({
          success: false,
          error: {
            code: 'BAA_REQUIRED',
            message: `${abbyProvider.toUpperCase()}_BAA_SIGNED=true must be configured before routing Abby to a cloud provider`,
          },
        });
      }
      if (reason.length < 4) {
        return reply.status(400).send({
          success: false,
          error: { code: 'REASON_REQUIRED', message: 'Audit justification is required when modifying AI routing' },
        });
      }

      const [saved] = await sql<{ active_provider: string; updated_at: string }[]>`
        INSERT INTO public.ai_provider_settings (
          setting_key, active_provider, ai_insights_enabled, ollama_base_url, ollama_model,
          abby_provider, abby_fast_model, abby_deep_model, abby_tts_enabled, notes, updated_by, updated_at
        )
        VALUES (
          'default',
          ${activeProvider},
          ${Boolean(body.aiInsightsEnabled ?? config.aiInsightsEnabled)},
          ${body.ollamaBaseUrl?.trim() || config.ollamaBaseUrl},
          ${body.ollamaModel?.trim() || config.ollamaModel},
          ${abbyProvider},
          ${body.abbyFastModel?.trim() || null},
          ${body.abbyDeepModel?.trim() || null},
          ${Boolean(body.abbyTtsEnabled ?? false)},
          ${reason.slice(0, 500)},
          ${req.user.sub}::uuid,
          NOW()
        )
        ON CONFLICT (setting_key) DO UPDATE SET
          active_provider     = EXCLUDED.active_provider,
          ai_insights_enabled = EXCLUDED.ai_insights_enabled,
          ollama_base_url     = EXCLUDED.ollama_base_url,
          ollama_model        = EXCLUDED.ollama_model,
          abby_provider       = EXCLUDED.abby_provider,
          abby_fast_model     = EXCLUDED.abby_fast_model,
          abby_deep_model     = EXCLUDED.abby_deep_model,
          abby_tts_enabled    = EXCLUDED.abby_tts_enabled,
          notes               = EXCLUDED.notes,
          updated_by          = EXCLUDED.updated_by,
          updated_at          = NOW()
        RETURNING active_provider, updated_at::text AS updated_at
      `;

      await req.auditLog('ai_provider_config_update', 'ai_provider_settings', 'default', {
        active_provider: activeProvider,
        abby_provider: abbyProvider,
        ai_insights_enabled: Boolean(body.aiInsightsEnabled ?? config.aiInsightsEnabled),
        reason_provided: true,
      });

      return { success: true, data: saved };
    },
  );
}
