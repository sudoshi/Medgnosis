// =============================================================================
// Medgnosis API — Abby 2.0 Routes (/api/v1/abby)
// Full Glance-architecture AI assistant for clinicians AND administrators:
//   GET  /status       — Active provider, models, capabilities, HD voices
//   POST /config/local — Runtime Gemini/Ollama configuration (localhost or Admin)
//   POST /chat         — Full JSON chat with live context & tool execution
//   POST /chat/stream  — True token-by-token SSE streaming (Gemini + Ollama + Fallback)
//   POST /tts          — Gemini Native HD TTS (WAV) / OpenAI TTS
//   POST /transcribe   — Gemini Multimodal Audio STT
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type {
  AbbyAction,
  AbbyAttachment,
  AbbyChatResponse,
  AbbyPersona,
  AbbyProviderName,
  AbbyStatusResponse,
  AbbyTtsProviderName,
} from '@medgnosis/shared';
import { sql } from '@medgnosis/db';
import { config } from '../../config.js';
import { baaEnvVarFor, phiModeFor, providerMayReceivePhi } from '../../services/abby/phiGate.js';
import {
  abbyActionSchema,
  extractFollowUps,
  GEMINI_VOICE_IDS,
  GEMINI_VOICES,
  markdownToSpoken,
  streamGeminiChat,
  synthesizeGeminiSpeech,
  transcribeGeminiAudio,
  type AbbyFetch,
  type AbbyProviderRuntimeConfig,
} from '../../services/abby/gemini.js';
import {
  hydrateAbbyContext,
  runDeterministicAbbyFallback,
  type HydratedAbbyContext,
} from '../../services/abby/contextBuilder.js';

const MULTIMODAL_BODY_LIMIT = 8 * 1024 * 1024;

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
]);

const attachmentSchema = z.object({
  mimeType: z
    .string()
    .trim()
    .refine((m) => ALLOWED_ATTACHMENT_MIMES.has(m.toLowerCase()), 'Unsupported attachment MIME type'),
  data: z.string().min(1).max(6_500_000),
  name: z.string().trim().max(120).optional(),
});

const historyItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(3000),
});

const screenContextSchema = z
  .object({
    route: z.string().trim().max(240).default('/dashboard'),
    workspace: z.enum(['panel', 'patient', 'analytics', 'admin', 'settings']).default('panel'),
    panelSection: z.string().trim().max(64).optional(),
    patientSection: z.string().trim().max(64).optional(),
    patientId: z.string().trim().max(64).nullable().optional(),
    patientName: z.string().trim().max(160).nullable().optional(),
    adminTab: z.string().trim().max(64).optional(),
    theme: z.enum(['dark', 'light']).optional(),
    stagedSummary: z.string().trim().max(600).optional(),
    userTasks: z.array(z.string().max(200)).max(15).optional(),
    memoryFacts: z.array(z.string().max(240)).max(15).optional(),
    extraContext: z.string().trim().max(2000).optional(),
  })
  .optional();

const chatBodySchema = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z.array(historyItemSchema).max(24).default([]),
  screen: screenContextSchema,
  persona: z.enum(['crisp', 'warm', 'detailed']).default('warm'),
  lang: z.string().trim().max(24).optional(),
  mode: z.enum(['fast', 'deep']).default('fast'),
  webSearch: z.enum(['auto', 'on', 'off']).default('auto'),
  attachments: z.array(attachmentSchema).max(4).default([]),
});

const ttsBodySchema = z.object({
  text: z.string().trim().min(1).max(1200),
  voice: z.string().trim().max(80).optional(),
  persona: z.enum(['crisp', 'warm', 'detailed']).optional(),
});

const transcribeBodySchema = z.object({
  audioBase64: z.string().min(16).max(6_500_000),
  mimeType: z
    .string()
    .trim()
    .refine(
      (m) => /^audio\/(webm|ogg|mp4|mpeg|wav|x-m4a)/i.test(m.split(';')[0]?.trim() ?? ''),
      'Unsupported audio MIME type',
    ),
  lang: z.string().trim().max(24).optional(),
});

const runtimeConfigSchema = z.object({
  provider: z.enum(['gemini', 'ollama', 'offline']).optional(),
  geminiApiKey: z.string().trim().max(220).optional(),
  clear: z.boolean().optional(),
  model: z.string().trim().max(120).optional(),
  proModel: z.string().trim().max(120).optional(),
  voice: z.string().trim().max(40).optional(),
  verify: z.boolean().default(false),
});

const PERSONA_GUIDANCE: Record<AbbyPersona, string> = {
  crisp:
    'Style: CRISP — ultra-short, sharp, executive chief-of-staff cadence (1-3 tight bullets or sentences, zero fluff).',
  warm:
    'Style: WARM — helpful, clear, collegial clinician/ops partner (concise, well-structured, proactive).',
  detailed:
    'Style: DETAILED — thorough, structured clinical or operational analysis with clear rationale, trade-offs, and next steps.',
};

function buildAbbySystemPrompt(
  persona: AbbyPersona,
  lang: string | undefined,
  hydratedPromptContext: string,
  isAdmin: boolean,
  forNonGeminiMarkdown = false,
): string {
  const langLine =
    lang && lang !== 'auto'
      ? `Language: Respond in ${lang} unless the user writes in another language.`
      : 'Language: Match the user language.';

  const adminCap = isAdmin
    ? '\n- The current user IS an Administrator: you may explain live system health, worker queues, scheduler status, migrations, EHR tenants, user/invite counts, measure governance, and open Admin tabs.'
    : '\n- The current user is NOT an administrator: never suggest Admin-only routes or expose system administration internals.';

  const nonGeminiFormat = forNonGeminiMarkdown
    ? `\n- Write directly in clean, structured Markdown (do NOT return raw JSON).
- At the end of your reply, you MAY append <followups>["Short follow-up 1","Short follow-up 2"]</followups>.`
    : '';

  return `You are Abby, the intelligent, context-aware clinical & operational chief-of-staff inside Medgnosis (modeled on the Glance assistant architecture).
${PERSONA_GUIDANCE[persona]}
${langLine}

Role & Safety Guardrails (FDA §3060 Non-Device CDS + HIPAA):
- You are fully aware of the user's current screen, active patient chart (when viewing one), attributed provider panel, quality measures, care gaps, and live operations telemetry provided below.
- Clinical Decision SUPPORT ONLY: never replace clinical judgment, never fabricate lab values/vitals/medications not in the context, and never bypass clinician review or Layer 4 safety verification.
- When asked to stage conditions, interventions, prevention orders, or protocols, use the staging tools so items land cleanly in the clinician's To-Do Drawer for human sign-off.
- Never repeat or store patient PHI inside general user memory facts.${adminCap}${nonGeminiFormat}

${hydratedPromptContext}`;
}

async function streamOllamaChat(input: {
  baseUrl: string;
  model: string;
  system: string;
  history: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>;
  message: string;
  fetchFn: AbbyFetch;
  onDelta?: (chunk: string) => void;
}): Promise<{ reply: string; followUps: string[]; model: string }> {
  const messages = [
    { role: 'system', content: input.system },
    ...input.history.map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: input.message },
  ];

  const res = await input.fetchFn(`${input.baseUrl.replace(/\/+$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: input.model,
      stream: true,
      think: false,
      messages,
      options: {
        temperature: 0.35,
        num_predict: 900,
      },
    }),
    signal: AbortSignal.timeout(35_000),
  });

  if (!res.ok) {
    throw new Error(`Ollama returned ${res.status}`);
  }

  let rawText = '';
  let emittedLength = 0;

  if (res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const obj = JSON.parse(trimmed) as { message?: { content?: string } };
          const delta = obj.message?.content ?? '';
          if (delta) {
            rawText += delta;
            const tagIdx = rawText.toLowerCase().indexOf('<followups');
            const safeEnd =
              tagIdx >= 0
                ? tagIdx
                : rawText.endsWith('<') || /<[a-z]{0,9}$/i.test(rawText)
                  ? rawText.lastIndexOf('<')
                  : rawText.length;
            if (safeEnd > emittedLength) {
              input.onDelta?.(rawText.slice(emittedLength, safeEnd));
              emittedLength = safeEnd;
            }
          }
        } catch {
          // ignore partial NDJSON line
        }
      }
    }
  } else {
    const data = (await res.json()) as { message?: { content?: string } };
    rawText = data.message?.content ?? '';
  }

  const { text: cleaned, followUps } = extractFollowUps(rawText);
  if (cleaned.length > emittedLength) {
    input.onDelta?.(cleaned.slice(emittedLength));
  }
  return {
    reply: cleaned || 'Done.',
    followUps,
    model: input.model,
  };
}

/**
 * Lightweight client-intent action detector for non-function-calling providers (e.g. Ollama)
 * so explicit commands ("open system health", "dark mode", "stage optimal bundle") execute too.
 */
function inferSafeActionsFromMessage(message: string, isAdmin: boolean): AbbyAction[] {
  const lower = message.trim().toLowerCase();
  const actions: AbbyAction[] = [];

  if (/^\/dark\b|\bswitch to dark\b|\bdark obsidian\b/.test(lower)) {
    actions.push({ type: 'set_theme', target: 'dark' });
  } else if (/^\/light\b|\bswitch to light\b|\bdaylight ceramic\b/.test(lower)) {
    actions.push({ type: 'set_theme', target: 'light' });
  } else if (/^\/stage\b|\bstage optimal bundle\b/.test(lower)) {
    actions.push({ type: 'stage_optimal_bundle' });
    actions.push({ type: 'open_todo_drawer' });
  } else if (/\bopen (?:the )?(?:clinical )?to-?do drawer\b/.test(lower)) {
    actions.push({ type: 'open_todo_drawer' });
  } else if (/\bopen (?:the )?delegation drawer\b/.test(lower)) {
    actions.push({ type: 'open_delegation_drawer' });
  } else if (/\bopen (?:quality )?measures\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/measures' });
  } else if (/\bopen (?:disease )?bundles\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/bundles' });
  } else if (/\bopen close[- ]the[- ]loop\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/close-the-loop' });
  } else if (/\bopen panel command\b|\bgo to dashboard\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/dashboard' });
  } else if (/\bopen safety hazards?\b/.test(lower)) {
    actions.push({ type: 'switch_panel_section', target: 'pop-safety' });
  } else if (/\bopen organ labs?\b|\bopen 2x2\b/.test(lower)) {
    actions.push({ type: 'switch_patient_section', target: 'pt-labs' });
  } else if (/\bopen what-?if\b|\bopen simulator\b/.test(lower)) {
    actions.push({ type: 'switch_patient_section', target: 'pt-simulator' });
  } else if (isAdmin && /\bopen (?:admin )?system health\b|\bgo to system health\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/admin' });
    actions.push({ type: 'open_admin_tab', target: 'health' });
  } else if (isAdmin && /\bopen (?:admin )?users\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/admin' });
    actions.push({ type: 'open_admin_tab', target: 'users' });
  } else if (isAdmin && /\bopen (?:admin )?ehr\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/admin' });
    actions.push({ type: 'open_admin_tab', target: 'ehr' });
  } else if (isAdmin && /\bopen (?:admin )?audit\b/.test(lower)) {
    actions.push({ type: 'navigate', target: '/admin' });
    actions.push({ type: 'open_admin_tab', target: 'audit' });
  }

  return actions.filter((a) => abbyActionSchema.safeParse(a).success);
}

export interface AbbyRoutesOptions {
  fetchFn?: AbbyFetch;
}

export default async function abbyRoutes(
  fastify: FastifyInstance,
  opts: AbbyRoutesOptions = {},
): Promise<void> {
  const fetchFn: AbbyFetch = opts.fetchFn ?? fetch;

  fastify.addHook('preHandler', fastify.authenticate);

  // Runtime override configured by Admin or localhost dev (identical to DayFlow Glance!)
  let runtimeOverride: {
    ai: AbbyProviderRuntimeConfig;
    ttsProvider: AbbyTtsProviderName;
    ttsVoice: string;
  } | null = null;

  // Admin-saved routing from Admin › AI Governance (ai_provider_settings, migration 094).
  // Provider and model only: API keys stay in the environment and are never stored.
  interface DbAbbySettings {
    abby_provider: string | null;
    abby_fast_model: string | null;
    abby_deep_model: string | null;
    ollama_base_url: string | null;
    ollama_model: string | null;
  }
  const DB_SETTINGS_TTL_MS = 30_000;
  let dbSettings: { loadedAt: number; row: DbAbbySettings | null } | null = null;

  async function refreshDbSettings(): Promise<void> {
    if (dbSettings && Date.now() - dbSettings.loadedAt < DB_SETTINGS_TTL_MS) return;
    try {
      const [row] = await sql<DbAbbySettings[]>`
        SELECT abby_provider, abby_fast_model, abby_deep_model, ollama_base_url, ollama_model
        FROM public.ai_provider_settings
        WHERE setting_key = 'default'
        LIMIT 1
      `;
      dbSettings = { loadedAt: Date.now(), row: row ?? null };
    } catch (err) {
      // Keep the last known routing; the env default applies if nothing was ever loaded.
      fastify.log.warn({ err: err instanceof Error ? err.message : String(err) }, 'Abby: ai_provider_settings unavailable');
      dbSettings = { loadedAt: Date.now(), row: dbSettings?.row ?? null };
    }
  }

  function dbAiConfig(): AbbyProviderRuntimeConfig | null {
    const row = dbSettings?.row;
    if (!row?.abby_provider) return null;
    switch (row.abby_provider) {
      case 'ollama': {
        const baseUrl = row.ollama_base_url || config.ollamaBaseUrl;
        if (!baseUrl) return null;
        return {
          provider: 'ollama',
          apiKey: null,
          baseUrl,
          model: row.abby_fast_model || row.ollama_model || config.abbyOllamaModel,
          proModel: null,
          liveModel: null,
          ttsModel: null,
          searchGrounding: false,
        };
      }
      case 'gemini':
        if (!config.geminiApiKey) return null;
        return {
          provider: 'gemini',
          apiKey: config.geminiApiKey,
          baseUrl: config.geminiBaseUrl,
          model: row.abby_fast_model || config.geminiModel,
          proModel: row.abby_deep_model || config.geminiProModel,
          liveModel: config.geminiLiveModel,
          ttsModel: config.geminiTtsModel,
          searchGrounding: config.geminiSearchGrounding,
        };
      case 'offline':
        return {
          provider: 'offline',
          apiKey: null,
          baseUrl: null,
          model: 'medgnosis-clinical-core',
          proModel: null,
          liveModel: null,
          ttsModel: null,
          searchGrounding: false,
        };
      default:
        return null;
    }
  }

  const baaFlags = () => ({
    anthropicBaaSigned: config.anthropicBaaSigned,
    geminiBaaSigned: config.geminiBaaSigned,
    openaiBaaSigned: config.openaiBaaSigned,
  });

  function envAiConfig(): AbbyProviderRuntimeConfig {
    if (config.abbyAiProvider === 'gemini' && config.geminiApiKey) {
      return {
        provider: 'gemini',
        apiKey: config.geminiApiKey,
        baseUrl: config.geminiBaseUrl,
        model: config.geminiModel,
        proModel: config.geminiProModel,
        liveModel: config.geminiLiveModel,
        ttsModel: config.geminiTtsModel,
        searchGrounding: config.geminiSearchGrounding,
      };
    }
    if (config.abbyAiProvider === 'ollama' && config.ollamaBaseUrl) {
      return {
        provider: 'ollama',
        apiKey: null,
        baseUrl: config.ollamaBaseUrl,
        model: config.abbyOllamaModel,
        proModel: null,
        liveModel: null,
        ttsModel: null,
        searchGrounding: false,
      };
    }
    if (config.abbyAiProvider === 'anthropic' && config.anthropicApiKey && config.anthropicBaaSigned) {
      return {
        provider: 'anthropic',
        apiKey: config.anthropicApiKey,
        baseUrl: 'https://api.anthropic.com',
        model: config.anthropicModel,
        proModel: null,
        liveModel: null,
        ttsModel: null,
        searchGrounding: false,
      };
    }
    if (config.abbyAiProvider === 'openai' && config.openaiApiKey) {
      return {
        provider: 'openai',
        apiKey: config.openaiApiKey,
        baseUrl: config.openaiBaseUrl,
        model: config.openaiModel,
        proModel: null,
        liveModel: null,
        ttsModel: null,
        searchGrounding: false,
      };
    }
    return {
      provider: 'offline',
      apiKey: null,
      baseUrl: null,
      model: 'medgnosis-clinical-core',
      proModel: null,
      liveModel: null,
      ttsModel: null,
      searchGrounding: false,
    };
  }

  function effectiveAi(): AbbyProviderRuntimeConfig {
    return runtimeOverride?.ai ?? dbAiConfig() ?? envAiConfig();
  }

  function effectiveTts(): { provider: AbbyTtsProviderName; voice: string } {
    if (runtimeOverride) {
      return { provider: runtimeOverride.ttsProvider, voice: runtimeOverride.ttsVoice };
    }
    const ai = effectiveAi();
    if (ai.provider === 'gemini' && ai.apiKey) {
      return { provider: 'gemini', voice: config.abbyTtsVoice || 'Kore' };
    }
    return { provider: config.abbyTtsProvider, voice: config.abbyTtsVoice || 'Kore' };
  }

  function userIsAdmin(role?: string): boolean {
    const r = (role ?? '').toLowerCase();
    return r === 'admin' || r === 'super_admin';
  }

  // ── GET /api/v1/abby/status ──────────────────────────────────────────────
  fastify.get('/status', async (request) => {
    await refreshDbSettings();
    const ai = effectiveAi();
    const tts = effectiveTts();
    const isAdmin = userIsAdmin((request.user as { role?: string } | undefined)?.role);
    const isGemini = ai.provider === 'gemini' && Boolean(ai.apiKey);

    const status: AbbyStatusResponse = {
      enabled: true,
      provider: ai.provider as AbbyProviderName,
      model: ai.model,
      proModel: isGemini ? ai.proModel : null,
      streaming: true,
      localSetupAllowed: config.nodeEnv !== 'production' || isAdmin,
      localOverrideActive: runtimeOverride !== null,
      isAdmin,
      phiMode: phiModeFor(ai.provider, baaFlags()),
      capabilities: {
        liveVoice: isGemini && Boolean(ai.liveModel),
        stt: isGemini,
        vision: isGemini,
        searchGrounding: isGemini && ai.searchGrounding,
        deepMode: isGemini && Boolean(ai.proModel),
        functionCalling: isGemini,
      },
      tts: {
        enabled: tts.provider !== 'none',
        provider: tts.provider,
        voice: tts.voice,
        voices: GEMINI_VOICES,
      },
    };
    return { success: true, data: status };
  });

  // ── POST /api/v1/abby/config/local ───────────────────────────────────────
  // Allows Admins (or localhost dev) to connect Gemini 2.5 Flash/Pro or switch Ollama/Offline in-app.
  fastify.post('/config/local', async (request, reply) => {
    const isAdmin = userIsAdmin((request.user as { role?: string } | undefined)?.role);
    if (config.nodeEnv === 'production' && !isAdmin) {
      return reply.status(403).send({
        success: false,
        error: {
          code: 'ADMIN_REQUIRED',
          message: 'Changing Abby AI provider configuration requires Admin permissions.',
        },
      });
    }

    const parsed = runtimeConfigSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_REQUEST',
          message: parsed.error.issues[0]?.message ?? 'Invalid configuration payload.',
        },
      });
    }

    if (parsed.data.clear) {
      runtimeOverride = null;
      const nextProvider = effectiveAi().provider;
      await request.auditLog('abby_config_cleared', 'abby_assistant', undefined, {
        cleared: true,
        effective_provider: nextProvider,
      });
      return { success: true, data: { cleared: true, provider: nextProvider } };
    }

    const requestedProvider = parsed.data.provider ?? (parsed.data.geminiApiKey ? 'gemini' : 'ollama');

    if (requestedProvider === 'offline') {
      runtimeOverride = {
        ai: {
          provider: 'offline',
          apiKey: null,
          baseUrl: null,
          model: 'medgnosis-clinical-core',
          proModel: null,
          liveModel: null,
          ttsModel: null,
          searchGrounding: false,
        },
        ttsProvider: 'none',
        ttsVoice: 'Kore',
      };
      await request.auditLog('abby_config_updated', 'abby_assistant', undefined, {
        provider: 'offline',
        model: 'medgnosis-clinical-core',
        tts_provider: 'none',
      });
      return { success: true, data: { configured: true, provider: 'offline', model: 'medgnosis-clinical-core' } };
    }

    if (requestedProvider === 'ollama') {
      const model = parsed.data.model || config.abbyOllamaModel || 'medgemma2';
      runtimeOverride = {
        ai: {
          provider: 'ollama',
          apiKey: null,
          baseUrl: config.ollamaBaseUrl,
          model,
          proModel: null,
          liveModel: null,
          ttsModel: null,
          searchGrounding: false,
        },
        ttsProvider: 'none',
        ttsVoice: 'Kore',
      };
      return { success: true, data: { configured: true, provider: 'ollama', model } };
    }

    // Gemini setup (identical to DayFlow Glance!)
    const apiKey = parsed.data.geminiApiKey?.trim() || effectiveAi().apiKey || config.geminiApiKey;
    if (!apiKey || apiKey.length < 16) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_API_KEY',
          message: 'Please provide a valid Gemini API key.',
        },
      });
    }

    const baseUrl = config.geminiBaseUrl || 'https://generativelanguage.googleapis.com';
    if (parsed.data.verify) {
      try {
        const check = await fetchFn(`${baseUrl}/v1beta/models?pageSize=1`, {
          headers: { 'x-goog-api-key': apiKey },
          signal: AbortSignal.timeout(10_000),
        });
        if (!check.ok) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'GEMINI_KEY_INVALID',
              message: `Gemini API key verification failed (HTTP ${check.status}).`,
            },
          });
        }
      } catch {
        return reply.status(502).send({
          success: false,
          error: {
            code: 'GEMINI_UNREACHABLE',
            message: 'Could not reach Gemini API to verify key.',
          },
        });
      }
    }

    const voice =
      parsed.data.voice && GEMINI_VOICE_IDS.has(parsed.data.voice) ? parsed.data.voice : 'Kore';
    const model = parsed.data.model || 'gemini-helium';
    const proModel = parsed.data.proModel || 'gemini-helium';

    runtimeOverride = {
      ai: {
        provider: 'gemini',
        apiKey,
        baseUrl,
        model,
        proModel,
        liveModel: config.geminiLiveModel || 'gemini-2.5-flash-native-audio-preview-12-2025',
        ttsModel: config.geminiTtsModel || 'gemini-2.5-flash-preview-tts',
        searchGrounding: config.geminiSearchGrounding,
      },
      ttsProvider: 'gemini',
      ttsVoice: voice,
    };

    await request.auditLog('abby_config_updated', 'abby_assistant', undefined, {
      provider: 'gemini',
      model,
      pro_model: proModel,
      verified: parsed.data.verify,
    });

    return {
      success: true,
      data: { configured: true, provider: 'gemini', model, proModel, voice },
    };
  });

  // ── Shared Execution Helper ──────────────────────────────────────────────
  async function executeAbbyTurn(
    request: Parameters<typeof hydrateAbbyContext>[0],
    reply: Parameters<typeof hydrateAbbyContext>[1],
    parsed: z.infer<typeof chatBodySchema>,
    opts: {
      onDelta?: (text: string) => void;
      /** Already-hydrated context (the stream route hydrates before hijacking the reply). */
      hydrated?: HydratedAbbyContext;
      auditAction?: 'abby_chat' | 'abby_chat_stream';
    } = {},
  ): Promise<AbbyChatResponse | null> {
    const { onDelta } = opts;
    const hydrated =
      opts.hydrated ?? (await hydrateAbbyContext(request, reply, parsed.screen, parsed.message));
    if (!hydrated) return null; // 403 already sent

    await refreshDbSettings();
    const ai = effectiveAi();
    const phiMode = phiModeFor(ai.provider, baaFlags());
    // Without a BAA the model gets aggregates only, and attachments (which may be PHI) are not sent.
    const contextText = phiMode === 'full' ? hydrated.promptText : hydrated.deidentifiedPromptText;
    const startedAt = performance.now();
    let payload: AbbyChatResponse;

    try {
      if (ai.provider === 'gemini' && ai.apiKey) {
        const system = buildAbbySystemPrompt(
          parsed.persona,
          parsed.lang,
          contextText,
          hydrated.isAdmin,
          false,
        );
        const gemRes = await streamGeminiChat({
          ai,
          system,
          history: parsed.history,
          message: parsed.message,
          attachments: phiMode === 'full' ? (parsed.attachments as ReadonlyArray<AbbyAttachment>) : [],
          mode: parsed.mode,
          webSearch: parsed.webSearch,
          persona: parsed.persona,
          isAdmin: hydrated.isAdmin,
          fetchFn,
          onDelta,
        });
        payload = {
          reply: gemRes.reply,
          spoken: gemRes.spoken,
          actions: gemRes.actions,
          citations: gemRes.citations,
          searchQueries: gemRes.searchQueries,
          drafts: gemRes.drafts,
          followUps: gemRes.followUps,
          grounded: gemRes.grounded,
          provider: 'gemini',
          model: gemRes.model,
          contextLabel: hydrated.contextLabel,
          fdaPosture: 'Non-Device CDS (§3060 Compliant)',
        };
      } else if (ai.provider === 'ollama' && ai.baseUrl && ai.model) {
        const system = buildAbbySystemPrompt(
          parsed.persona,
          parsed.lang,
          hydrated.promptText,
          hydrated.isAdmin,
          true,
        );
        const ollamaRes = await streamOllamaChat({
          baseUrl: ai.baseUrl,
          model: ai.model,
          system,
          history: parsed.history,
          message: parsed.message,
          fetchFn,
          onDelta,
        });
        const actions = inferSafeActionsFromMessage(parsed.message, hydrated.isAdmin);
        payload = {
          reply: ollamaRes.reply,
          spoken: markdownToSpoken(ollamaRes.reply),
          actions,
          followUps: ollamaRes.followUps,
          provider: 'ollama',
          model: ollamaRes.model,
          contextLabel: hydrated.contextLabel,
          fdaPosture: 'Non-Device CDS (§3060 Compliant · Local GPU)',
        };
      } else {
        payload = runDeterministicAbbyFallback(parsed.message, hydrated);
        if (onDelta) {
          const chunks = payload.reply.match(/\S+\s*/g) ?? [payload.reply];
          for (const ch of chunks) onDelta(ch);
        }
      }
    } catch (err) {
      request.log.warn(
        { err: err instanceof Error ? err.message : String(err), provider: ai.provider },
        'Abby upstream LLM failed — falling back to deterministic clinical/ops engine',
      );
      payload = runDeterministicAbbyFallback(parsed.message, hydrated);
      if (onDelta) {
        onDelta(payload.reply);
      }
    }

    // PHI-safe audit log (never log prompt, message, or response prose!)
    await request.auditLog(opts.auditAction ?? 'abby_chat', 'abby_assistant', undefined, {
      provider: payload.provider,
      model: payload.model,
      patient_bound: hydrated.patientBound,
      admin_bound: hydrated.adminBound,
      phi_mode: phiMode,
      mode: parsed.mode,
      action_count: payload.actions.length,
      attachment_count: parsed.attachments.length,
      duration_ms: Math.round(performance.now() - startedAt),
    });

    return payload;
  }

  // ── POST /api/v1/abby/chat (JSON) ────────────────────────────────────────
  fastify.post('/chat', { bodyLimit: MULTIMODAL_BODY_LIMIT }, async (request, reply) => {
    const parsed = chatBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_REQUEST',
          message: parsed.error.issues[0]?.message ?? 'Invalid Abby chat request.',
        },
      });
    }
    const payload = await executeAbbyTurn(request, reply, parsed.data);
    if (!payload) return reply;
    return { success: true, data: payload };
  });

  // ── POST /api/v1/abby/chat/stream (True SSE Token-by-Token Streaming) ────
  fastify.post('/chat/stream', { bodyLimit: MULTIMODAL_BODY_LIMIT }, async (request, reply) => {
    const parsed = chatBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_REQUEST',
          message: parsed.error.issues[0]?.message ?? 'Invalid Abby stream request.',
        },
      });
    }

    // Validate patient access BEFORE hijacking stream headers so 403 stays JSON
    const hydratedCheck = await hydrateAbbyContext(
      request,
      reply,
      parsed.data.screen,
      parsed.data.message,
    );
    if (!hydratedCheck) return reply;

    reply.hijack();
    const inherited: Record<string, string | number | string[]> = {};
    for (const [name, value] of Object.entries(reply.getHeaders())) {
      if (value !== undefined) inherited[name] = value;
    }
    reply.raw.writeHead(200, {
      ...inherited,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Content-Type-Options': 'nosniff',
    });

    const sendEvent = (event: string, data: unknown) => {
      if (reply.raw.writableEnded || reply.raw.destroyed) return;
      reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const payload = await executeAbbyTurn(request, reply, parsed.data, {
        hydrated: hydratedCheck,
        auditAction: 'abby_chat_stream',
        onDelta: (text) => {
          if (text) sendEvent('delta', { text });
        },
      });
      if (!payload) throw new Error('Abby turn produced no payload');
      sendEvent('done', payload);
    } catch {
      sendEvent('error', { code: 'STREAM_ERROR', message: 'Abby stream failed.' });
    } finally {
      if (!reply.raw.writableEnded) reply.raw.end();
    }
  });

  // ── POST /api/v1/abby/tts (Gemini Native HD TTS) ─────────────────────────
  fastify.post('/tts', async (request, reply) => {
    await refreshDbSettings();
    const ai = effectiveAi();
    const tts = effectiveTts();
    if (tts.provider !== 'none' && !providerMayReceivePhi(tts.provider, baaFlags())) {
      return reply.status(412).send({
        success: false,
        error: {
          code: 'BAA_REQUIRED',
          message: `Cloud text-to-speech is disabled until ${baaEnvVarFor(tts.provider)}=true (spoken text can contain PHI).`,
        },
      });
    }
    if (tts.provider !== 'gemini' || !ai.apiKey || !ai.baseUrl) {
      return reply.status(503).send({
        success: false,
        error: {
          code: 'TTS_NOT_CONFIGURED',
          message: 'Gemini HD TTS requires Gemini provider configuration.',
        },
      });
    }

    const parsed = ttsBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_REQUEST',
          message: parsed.error.issues[0]?.message ?? 'Invalid TTS payload.',
        },
      });
    }

    try {
      const { audio, contentType } = await synthesizeGeminiSpeech({
        baseUrl: ai.baseUrl,
        apiKey: ai.apiKey,
        model: ai.ttsModel || 'gemini-2.5-flash-preview-tts',
        text: parsed.data.text,
        voice: parsed.data.voice || tts.voice || 'Kore',
        persona: parsed.data.persona,
        fetchFn,
      });
      return reply
        .code(200)
        .header('Content-Type', contentType)
        .header('Cache-Control', 'no-store')
        .send(audio);
    } catch {
      return reply.status(502).send({
        success: false,
        error: { code: 'TTS_UPSTREAM_ERROR', message: 'Gemini HD TTS call failed.' },
      });
    }
  });

  // ── POST /api/v1/abby/transcribe (Gemini Multimodal STT) ─────────────────
  fastify.post('/transcribe', { bodyLimit: MULTIMODAL_BODY_LIMIT }, async (request, reply) => {
    await refreshDbSettings();
    const ai = effectiveAi();
    if (!providerMayReceivePhi(ai.provider, baaFlags())) {
      return reply.status(412).send({
        success: false,
        error: {
          code: 'BAA_REQUIRED',
          message: `Cloud speech-to-text is disabled until ${baaEnvVarFor(ai.provider)}=true (dictation can contain PHI).`,
        },
      });
    }
    if (ai.provider !== 'gemini' || !ai.apiKey || !ai.baseUrl || !ai.model) {
      return reply.status(503).send({
        success: false,
        error: {
          code: 'STT_NOT_CONFIGURED',
          message: 'Gemini audio transcription requires Gemini provider configuration.',
        },
      });
    }

    const parsed = transcribeBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_REQUEST',
          message: parsed.error.issues[0]?.message ?? 'Invalid audio payload.',
        },
      });
    }

    try {
      const text = await transcribeGeminiAudio({
        baseUrl: ai.baseUrl,
        apiKey: ai.apiKey,
        model: ai.model,
        audioBase64: parsed.data.audioBase64,
        mimeType: parsed.data.mimeType.split(';')[0]?.trim() || 'audio/webm',
        lang: parsed.data.lang,
        fetchFn,
      });
      return { success: true, data: { text } };
    } catch {
      return reply.status(502).send({
        success: false,
        error: { code: 'STT_UPSTREAM_ERROR', message: 'Gemini audio transcription failed.' },
      });
    }
  });
}
