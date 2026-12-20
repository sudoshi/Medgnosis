// =============================================================================
// Medgnosis API — Abby 2.0 Gemini Engine (Ported from UDC/DayFlow Glance)
// True token-by-token SSE streaming, Fast (gemini-2.5-flash) / Deep (gemini-2.5-pro),
// native Medgnosis clinical & admin function calling, Google Search grounding,
// multimodal vision/document attachments, HD native TTS, STT, & Live voice tokens.
// =============================================================================

import { z } from 'zod';
import {
  ABBY_ACTION_TYPES,
  type AbbyAction,
  type AbbyAttachment,
  type AbbyCitation,
  type AbbyDraft,
  type AbbyModelMode,
  type AbbyPersona,
  type AbbyVoiceOption,
  type AbbyWebSearchMode,
} from '@medgnosis/shared';

export type AbbyFetch = typeof fetch;

export interface AbbyProviderRuntimeConfig {
  provider: 'gemini' | 'ollama' | 'anthropic' | 'openai' | 'offline';
  apiKey: string | null;
  baseUrl: string | null;
  model: string | null;
  proModel: string | null;
  liveModel: string | null;
  ttsModel: string | null;
  searchGrounding: boolean;
}

export const GEMINI_VOICES: readonly AbbyVoiceOption[] = [
  { id: 'Kore', label: 'Kore · Firm & clear (Chief of Staff)', style: 'crisp' },
  { id: 'Aoede', label: 'Aoede · Warm & conversational', style: 'warm' },
  { id: 'Zephyr', label: 'Zephyr · Bright & upbeat', style: 'warm' },
  { id: 'Puck', label: 'Puck · Lively & expressive', style: 'warm' },
  { id: 'Charon', label: 'Charon · Calm & clinical', style: 'detailed' },
  { id: 'Fenrir', label: 'Fenrir · Deep & grounded', style: 'crisp' },
  { id: 'Leda', label: 'Leda · Friendly & clear', style: 'warm' },
  { id: 'Orus', label: 'Orus · Confident & executive', style: 'detailed' },
] as const;

export const GEMINI_VOICE_IDS = new Set<string>(GEMINI_VOICES.map((v) => v.id));

export const abbyActionSchema = z.object({
  type: z.enum(ABBY_ACTION_TYPES),
  target: z.string().trim().max(1200).optional(),
});

export interface GeminiChatInput {
  ai: AbbyProviderRuntimeConfig;
  system: string;
  history: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>;
  message: string;
  attachments?: ReadonlyArray<AbbyAttachment>;
  mode: AbbyModelMode;
  webSearch: AbbyWebSearchMode;
  persona: AbbyPersona;
  isAdmin: boolean;
  fetchFn: AbbyFetch;
  onDelta?: (text: string) => void;
}

export interface GeminiChatResult {
  reply: string;
  spoken: string;
  actions: AbbyAction[];
  citations: AbbyCitation[];
  searchQueries: string[];
  drafts: AbbyDraft[];
  followUps: string[];
  model: string;
  grounded: boolean;
}

/**
 * Gemini native function declarations tailored to Medgnosis clinicians & administrators.
 */
export function buildMedgnosisFunctionDeclarations(isAdmin: boolean) {
  const adminTabRule = isAdmin
    ? ' For open_admin_tab: command, terminologies, measures, knowledge, identity, ai-cds, warehouse, interop, search-omop, access, runtime, conformance, alerts, audit, release (legacy aliases dashboard, users, auth, health, governance, fhir, ehr, etl, roadmap also supported).'
    : '';

  return [
    {
      name: 'control_medgnosis',
      description:
        'Navigate Medgnosis workspaces, switch Tier 1 Panel or Tier 2 Patient Cockpit sections, adjust theme/rail/Hover-Agg, open search/alerts' +
        (isAdmin ? ', or jump to any Admin Panel tab.' : '.'),
      parameters: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            description:
              'Allowlisted action: navigate, switch_panel_section, switch_patient_section, set_theme, toggle_rail, toggle_hover_agg, toggle_compare_all, open_search, open_alerts, set_voice' +
              (isAdmin ? ', open_admin_tab' : '') +
              '.',
          },
          target: {
            type: 'STRING',
            description:
              'Target value. For navigate: /dashboard, /patients, /patients/<id>, /patients/<id>/supernote, /patients/<id>/encounter-note, /measures, /bundles, /care-lists, /population-finder, /close-the-loop, /anticipatory, /surveillance, /cohorts, /data-quality, /coding, /alerts, /settings' +
              (isAdmin ? ', /admin' : '') +
              '. For switch_panel_section: pop-command|pop-safety|pop-huddle|pop-deob|pop-prevention|pop-outreach|pop-vbc. For switch_patient_section: pt-overview|pt-deob|pt-labs|pt-simulator|pt-prevention|pt-meds|pt-context. For set_theme: dark|light.' +
              adminTabRule,
          },
        },
        required: ['type'],
      },
    },
    {
      name: 'stage_clinical_action',
      description:
        'Stage a clinical item into the clinician’s To-Do Drawer or Panel Delegation Drawer for human review and Layer 4 verification (never commits without clinician sign-off).',
      parameters: {
        type: 'OBJECT',
        properties: {
          operation: {
            type: 'STRING',
            enum: [
              'stage_patient_condition',
              'toggle_patient_intervention',
              'stage_patient_prevention',
              'stage_optimal_bundle',
              'open_todo_drawer',
              'stage_panel_protocol',
              'stage_all_protocols',
              'open_delegation_drawer',
            ],
          },
          target: {
            type: 'STRING',
            description: 'Optional conditionId, interventionId, preventionId, or protocolId from the provided clinical context.',
          },
        },
        required: ['operation'],
      },
    },
    {
      name: 'manage_task',
      description:
        'Add, complete, or delete a clinical or administrative follow-up task in the user’s Abby task list.',
      parameters: {
        type: 'OBJECT',
        properties: {
          operation: { type: 'STRING', enum: ['add', 'complete', 'delete'] },
          title: { type: 'STRING', description: 'Short clear follow-up title.' },
          priority: { type: 'STRING', enum: ['low', 'normal', 'high'] },
          tag: { type: 'STRING', description: 'Optional category tag (Clinical, Quality, Admin, EHR, Follow-Up).' },
        },
        required: ['operation', 'title'],
      },
    },
    {
      name: 'manage_memory_fact',
      description:
        'Save or forget a durable non-PHI user workflow preference or operational fact for future sessions.',
      parameters: {
        type: 'OBJECT',
        properties: {
          operation: { type: 'STRING', enum: ['save', 'forget'] },
          category: { type: 'STRING', description: 'Preferences, Workflow, Quality, Admin, or General.' },
          fact: { type: 'STRING', description: 'Concise non-PHI preference or operational note.' },
        },
        required: ['operation', 'fact'],
      },
    },
    {
      name: 'create_draft',
      description:
        'Create a formatted, ready-to-copy clinical or administrative draft card (A&P note, patient AVS, referral letter, outreach message, admin ops report, or email).',
      parameters: {
        type: 'OBJECT',
        properties: {
          kind: {
            type: 'STRING',
            enum: ['ap_note', 'patient_avs', 'referral', 'outreach_message', 'admin_report', 'email', 'note'],
          },
          subject: { type: 'STRING', description: 'Concise draft title or subject.' },
          body: { type: 'STRING', description: 'Complete formatted draft text ready to copy.' },
        },
        required: ['kind', 'subject', 'body'],
      },
    },
  ];
}

function mapFunctionCallToActions(
  name: string,
  args: Record<string, unknown>,
  draftsOut: AbbyDraft[],
  isAdmin: boolean,
): AbbyAction[] {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  if (name === 'control_medgnosis') {
    const rawType = str(args['type']);
    const rawTarget = str(args['target']);
    if (!isAdmin && (rawType === 'open_admin_tab' || rawTarget.startsWith('/admin'))) {
      return [];
    }
    const parsed = abbyActionSchema.safeParse({
      type: rawType,
      target: rawTarget || undefined,
    });
    return parsed.success ? [parsed.data] : [];
  }

  if (name === 'stage_clinical_action') {
    const op = str(args['operation']);
    const target = str(args['target']);
    const parsed = abbyActionSchema.safeParse({
      type: op,
      target: target || undefined,
    });
    return parsed.success ? [parsed.data] : [];
  }

  if (name === 'manage_task') {
    const op = str(args['operation']).toLowerCase();
    const title = str(args['title']);
    if (!title) return [];
    if (op === 'complete') return [{ type: 'complete_task', target: title }];
    if (op === 'delete') return [{ type: 'delete_task', target: title }];
    const prio = str(args['priority']) || 'normal';
    const tag = str(args['tag']) || 'Clinical';
    return [{ type: 'add_task', target: `${title} | ${prio} | ${tag}` }];
  }

  if (name === 'manage_memory_fact') {
    const op = str(args['operation']).toLowerCase();
    const fact = str(args['fact']);
    if (!fact) return [];
    if (op === 'forget') return [{ type: 'forget_fact', target: fact }];
    const cat = str(args['category']) || 'Workflow';
    return [{ type: 'save_fact', target: `${cat} | ${fact}` }];
  }

  if (name === 'create_draft') {
    const rawKind = str(args['kind']).toLowerCase();
    const allowedKinds = new Set([
      'ap_note',
      'patient_avs',
      'referral',
      'outreach_message',
      'admin_report',
      'email',
      'note',
    ]);
    const kind = (allowedKinds.has(rawKind) ? rawKind : 'note') as AbbyDraft['kind'];
    const subject = str(args['subject']) || 'Draft';
    const body = str(args['body']);
    if (body) {
      draftsOut.push({ kind, subject, body: body.slice(0, 3200) });
      return [{ type: 'create_draft', target: `${kind} | ${subject}` }];
    }
    return [];
  }

  return [];
}

export function markdownToSpoken(md: string, maxChars = 650): string {
  const plain = md
    .replace(/```[\s\S]*?```/g, ' I included a formatted block in the chat. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_~>]+/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxChars) return plain;
  const cut = plain.slice(0, maxChars);
  const lastSentence = cut.lastIndexOf('. ');
  return lastSentence > 120 ? cut.slice(0, lastSentence + 1) : `${cut.trim()}…`;
}

export function extractFollowUps(raw: string): { text: string; followUps: string[] } {
  const match = raw.match(/<followups>\s*(\[[\s\S]*?\])\s*<\/followups>\s*$/i);
  if (!match?.[1]) return { text: raw.trim(), followUps: [] };
  const cleaned = raw.slice(0, match.index).trim();
  try {
    const parsed = JSON.parse(match[1]) as unknown;
    if (Array.isArray(parsed)) {
      const followUps = parsed
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 72))
        .slice(0, 4);
      return { text: cleaned, followUps };
    }
  } catch {
    // ignore malformed followup tags
  }
  return { text: cleaned, followUps: [] };
}

function shouldUseSearchGrounding(
  message: string,
  webSearch: AbbyWebSearchMode,
  searchEnabledInConfig: boolean,
): boolean {
  if (!searchEnabledInConfig || webSearch === 'off') return false;
  if (webSearch === 'on') return true;
  const q = message.toLowerCase();
  if (
    /^(open |go to |navigate |switch to |stage |toggle |dark mode|light mode|add task|remember |forget |draft |\/)/.test(
      q,
    )
  ) {
    return false;
  }
  return /\b(latest|2024|2025|2026|guideline|kdigo|uspstf|aha|ada|acc|fda|cms|ecqm|hedis|mips|trial|evidence|literature|search|look up|compare|dosing update|black box)\b/i.test(
    q,
  );
}

function extractCitations(
  groundingMetadata:
    | {
        webSearchQueries?: unknown;
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      }
    | undefined,
  citationsOut: AbbyCitation[],
  queriesOut: string[],
): void {
  if (!groundingMetadata) return;
  if (Array.isArray(groundingMetadata.webSearchQueries)) {
    for (const q of groundingMetadata.webSearchQueries) {
      if (typeof q === 'string' && q.trim() && !queriesOut.includes(q.trim())) {
        queriesOut.push(q.trim().slice(0, 120));
      }
    }
  }
  const seen = new Set(citationsOut.map((c) => c.url));
  for (const chunk of groundingMetadata.groundingChunks ?? []) {
    const uri = chunk.web?.uri;
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    let domain = 'web';
    try {
      domain = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      domain = 'web';
    }
    citationsOut.push({
      title: (chunk.web?.title || domain).trim().slice(0, 100),
      url: uri,
      domain,
    });
    if (citationsOut.length >= 6) break;
  }
}

function buildGeminiContents(
  history: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  message: string,
  attachments: ReadonlyArray<AbbyAttachment> | undefined,
) {
  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
  }> = history.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }));

  const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  for (const att of (attachments ?? []).slice(0, 4)) {
    userParts.push({
      inlineData: {
        mimeType: att.mimeType,
        data: att.data,
      },
    });
  }
  userParts.push({ text: message });
  contents.push({ role: 'user', parts: userParts });
  return contents;
}

function summarizeActionFallback(actions: readonly AbbyAction[], drafts: readonly AbbyDraft[]): string {
  if (drafts.length > 0) {
    return `Prepared your **${drafts[0]?.kind.replace(/_/g, ' ')}** draft: "${drafts[0]?.subject}".`;
  }
  if (actions.length === 0) return 'Done.';
  const labels = actions.map((a) => {
    const pretty = a.type.replaceAll('_', ' ');
    return a.target ? `${pretty} (${a.target.split('|')[0]?.trim()})` : pretty;
  });
  return `Done — executed ${labels.join(', ')}.`;
}

export async function streamGeminiChat(input: GeminiChatInput): Promise<GeminiChatResult> {
  const { ai, system, history, message, attachments, mode, webSearch, isAdmin, fetchFn, onDelta } =
    input;
  if (!ai.apiKey || !ai.baseUrl || !ai.model) {
    throw new Error('Gemini provider not configured');
  }

  const chosenModel = mode === 'deep' && ai.proModel ? ai.proModel : ai.model;
  const useSearch = shouldUseSearchGrounding(message, webSearch, ai.searchGrounding);

  const geminiSystem = `${system}

Response format for Gemini:
- Write directly in crisp, structured Markdown (do NOT wrap your reply in JSON).
- Use the provided tools whenever the user asks to navigate Medgnosis, open an Admin tab, stage clinical actions/protocols into the To-Do Drawer, manage tasks/memory facts, change UI settings, or prepare a copyable draft.
- When you call a tool, also include a concise, clear confirmation in prose.
- NEVER fabricate lab values, patient vitals, system health metrics, or medication doses not present in the context.
- At the very end of your response, you MAY append a single line: <followups>["Short suggestion 1","Short suggestion 2","Short suggestion 3"]</followups> with 2–3 context-aware next questions or actions.`;

  const tools = useSearch
    ? [{ google_search: {} }]
    : [{ functionDeclarations: buildMedgnosisFunctionDeclarations(isAdmin) }];

  const payload = {
    systemInstruction: { parts: [{ text: geminiSystem }] },
    contents: buildGeminiContents(history, message, attachments),
    tools,
    generationConfig: {
      maxOutputTokens: mode === 'deep' ? 2400 : 1400,
      temperature: mode === 'deep' ? 0.3 : 0.45,
    },
  };

  const url = `${ai.baseUrl}/v1beta/models/${encodeURIComponent(chosenModel)}:streamGenerateContent?alt=sse`;
  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': ai.apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(mode === 'deep' ? 45_000 : 30_000),
  });

  if (!res.ok) {
    throw new Error(`Gemini returned ${res.status}`);
  }

  const actions: AbbyAction[] = [];
  const citations: AbbyCitation[] = [];
  const searchQueries: string[] = [];
  const drafts: AbbyDraft[] = [];
  let rawText = '';
  let emittedLength = 0;

  const processCandidateObj = (obj: {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          thought?: boolean;
          functionCall?: { name?: string; args?: Record<string, unknown> };
        }>;
      };
      groundingMetadata?: {
        webSearchQueries?: unknown;
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  }) => {
    const candidate = obj.candidates?.[0];
    if (!candidate) return;
    extractCitations(candidate.groundingMetadata, citations, searchQueries);
    for (const part of candidate.content?.parts ?? []) {
      if (part.thought) continue;
      if (typeof part.text === 'string' && part.text.length > 0) {
        rawText += part.text;
        const tagIdx = rawText.toLowerCase().indexOf('<followups');
        const safeEnd =
          tagIdx >= 0
            ? tagIdx
            : rawText.endsWith('<') || /<[a-z]{0,9}$/i.test(rawText)
              ? rawText.lastIndexOf('<')
              : rawText.length;
        if (safeEnd > emittedLength) {
          onDelta?.(rawText.slice(emittedLength, safeEnd));
          emittedLength = safeEnd;
        }
      }
      if (part.functionCall?.name) {
        const mapped = mapFunctionCallToActions(
          part.functionCall.name,
          part.functionCall.args ?? {},
          drafts,
          isAdmin,
        );
        for (const a of mapped) {
          if (actions.length < 10) actions.push(a);
        }
      }
    }
  };

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('text/event-stream') && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          processCandidateObj(JSON.parse(jsonStr));
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
    if (buf.startsWith('data:')) {
      const jsonStr = buf.slice(5).trim();
      if (jsonStr && jsonStr !== '[DONE]') {
        try {
          processCandidateObj(JSON.parse(jsonStr));
        } catch {
          // ignore
        }
      }
    }
  } else {
    const bodyText = await res.text();
    try {
      const parsed = JSON.parse(bodyText);
      if (Array.isArray(parsed)) {
        for (const item of parsed) processCandidateObj(item);
      } else {
        processCandidateObj(parsed);
      }
    } catch {
      // ignore
    }
  }

  const { text: cleanedText, followUps } = extractFollowUps(rawText);
  if (cleanedText.length > emittedLength) {
    onDelta?.(cleanedText.slice(emittedLength));
  }

  const reply = (cleanedText || summarizeActionFallback(actions, drafts)).slice(0, 6500);
  const spoken = markdownToSpoken(reply);

  return {
    reply,
    spoken,
    actions,
    citations,
    searchQueries,
    drafts,
    followUps,
    model: chosenModel,
    grounded: citations.length > 0 || searchQueries.length > 0,
  };
}

export function pcm16ToWav(pcm: Buffer, sampleRate = 24000, numChannels = 1): Buffer {
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.byteLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.byteLength, 40);
  return Buffer.concat([header, pcm]);
}

export async function synthesizeGeminiSpeech(input: {
  baseUrl: string;
  apiKey: string;
  model: string;
  text: string;
  voice: string;
  persona?: AbbyPersona;
  fetchFn: AbbyFetch;
}): Promise<{ audio: Buffer; contentType: string }> {
  const voiceName = GEMINI_VOICE_IDS.has(input.voice) ? input.voice : 'Kore';
  const styleCue =
    input.persona === 'crisp'
      ? 'Read aloud in a crisp, intelligent, brisk clinical chief-of-staff cadence: '
      : input.persona === 'detailed'
        ? 'Read aloud in a calm, articulate, authoritative clinical voice: '
        : 'Read aloud in a warm, natural, reassuring clinical voice: ';

  const url = `${input.baseUrl}/v1beta/models/${encodeURIComponent(input.model)}:generateContent`;
  const res = await input.fetchFn(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': input.apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${styleCue}${input.text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    throw new Error(`Gemini TTS returned ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
    }>;
  };
  const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!inline?.data) {
    throw new Error('Gemini TTS response contained no audio data');
  }
  const rawAudio = Buffer.from(inline.data, 'base64');
  const mime = (inline.mimeType || 'audio/L16;codec=pcm;rate=24000').toLowerCase();
  if (mime.includes('l16') || mime.includes('pcm')) {
    const rateMatch = mime.match(/rate=(\d+)/);
    const rate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
    return { audio: pcm16ToWav(rawAudio, rate, 1), contentType: 'audio/wav' };
  }
  return { audio: rawAudio, contentType: inline.mimeType || 'audio/wav' };
}

export async function transcribeGeminiAudio(input: {
  baseUrl: string;
  apiKey: string;
  model: string;
  audioBase64: string;
  mimeType: string;
  lang?: string;
  fetchFn: AbbyFetch;
}): Promise<string> {
  const langHint =
    input.lang && input.lang !== 'auto' ? ` The speaker is likely using ${input.lang}.` : '';
  const url = `${input.baseUrl}/v1beta/models/${encodeURIComponent(input.model)}:generateContent`;
  const res = await input.fetchFn(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': input.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: input.mimeType, data: input.audioBase64 } },
            {
              text: `Transcribe the spoken clinical/administrative audio accurately with proper medical terminology and punctuation.${langHint} Return ONLY the verbatim transcript text.`,
            },
          ],
        },
      ],
      generationConfig: { maxOutputTokens: 400, temperature: 0 },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    throw new Error(`Gemini STT returned ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return (data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '').trim();
}
