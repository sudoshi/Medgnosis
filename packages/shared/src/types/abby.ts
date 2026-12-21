// =============================================================================
// @medgnosis/shared — Abby 2.0 (Glance-Architecture) Contracts
// Shared across apps/api (Fastify) and apps/web (React 19).
// =============================================================================

export type AbbyProviderName = 'gemini' | 'ollama' | 'anthropic' | 'openai' | 'offline';
export type AbbyTtsProviderName = 'gemini' | 'openai' | 'none';
export type AbbyPersona = 'crisp' | 'warm' | 'detailed';
export type AbbyModelMode = 'fast' | 'deep';
export type AbbyWebSearchMode = 'auto' | 'on' | 'off';

export const ABBY_ACTION_TYPES = [
  'navigate',
  'switch_panel_section',
  'switch_patient_section',
  'open_admin_tab',
  'stage_patient_condition',
  'toggle_patient_intervention',
  'stage_patient_prevention',
  'stage_optimal_bundle',
  'open_todo_drawer',
  'stage_panel_protocol',
  'stage_all_protocols',
  'open_delegation_drawer',
  'set_theme',
  'toggle_rail',
  'toggle_hover_agg',
  'toggle_compare_all',
  'open_search',
  'open_alerts',
  'add_task',
  'complete_task',
  'delete_task',
  'save_fact',
  'forget_fact',
  'create_draft',
  'set_voice',
] as const;

export type AbbyActionType = (typeof ABBY_ACTION_TYPES)[number];

export interface AbbyAction {
  type: AbbyActionType;
  target?: string;
}

export interface AbbyCitation {
  title: string;
  url: string;
  domain: string;
}

export interface AbbyDraft {
  kind: 'ap_note' | 'patient_avs' | 'referral' | 'outreach_message' | 'admin_report' | 'email' | 'note';
  subject: string;
  body: string;
}

export interface AbbyAttachment {
  mimeType: string;
  data: string; // base64
  name?: string;
}

export interface AbbyHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AbbyScreenContext {
  route: string;
  workspace: 'panel' | 'patient' | 'analytics' | 'admin' | 'settings';
  panelSection?: string;
  patientSection?: string;
  patientId?: string | null;
  patientName?: string | null;
  adminTab?: string;
  theme?: 'dark' | 'light';
  stagedSummary?: string;
  userTasks?: string[];
  memoryFacts?: string[];
  extraContext?: string;
}

export interface AbbyChatRequest {
  message: string;
  history?: AbbyHistoryMessage[];
  screen?: AbbyScreenContext;
  persona?: AbbyPersona;
  mode?: AbbyModelMode;
  webSearch?: AbbyWebSearchMode;
  lang?: string;
  attachments?: AbbyAttachment[];
}

export interface AbbyChatResponse {
  reply: string;
  spoken: string;
  actions: AbbyAction[];
  provider: AbbyProviderName;
  model: string | null;
  citations?: AbbyCitation[];
  searchQueries?: string[];
  drafts?: AbbyDraft[];
  followUps?: string[];
  grounded?: boolean;
  contextLabel?: string;
  fdaPosture?: string;
}

export interface AbbyVoiceOption {
  id: string;
  label: string;
  style: AbbyPersona;
}

export interface AbbyStatusResponse {
  enabled: boolean;
  provider: AbbyProviderName;
  model: string | null;
  proModel: string | null;
  streaming: boolean;
  localSetupAllowed: boolean;
  /** 'deidentified' when the active provider is a cloud model without a BAA: no patient data is sent. */
  phiMode: 'full' | 'deidentified';
  localOverrideActive: boolean;
  isAdmin: boolean;
  capabilities: {
    liveVoice: boolean;
    stt: boolean;
    vision: boolean;
    searchGrounding: boolean;
    deepMode: boolean;
    functionCalling: boolean;
  };
  tts: {
    enabled: boolean;
    provider: AbbyTtsProviderName;
    voice: string;
    voices: readonly AbbyVoiceOption[];
  };
}
