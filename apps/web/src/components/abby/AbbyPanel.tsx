// =============================================================================
// Medgnosis × Abby 2.0 — Glance-Architecture Full Context-Aware Co-Pilot Panel
// Works identically as Global Co-Pilot Drawer (in AppShell across EVERY page,
// including Panel Command, Patient Cockpit, Analytics Suite, Settings & Admin)
// AND embedded inside PatientDetailPage classic AbbyTab.
// Features:
//   - Live route/workspace/patient/admin context awareness
//   - True token-by-token SSE streaming (Gemini 2.5 Flash/Pro + Ollama + Fallback)
//   - Native Medgnosis action execution (navigate, stage, open Admin tabs, theme)
//   - Slash commands (/), multimodal attachments, Fast/Deep, Web Search, Persona
//   - Multi-thread history, follow-up tasks, non-PHI memory facts, copyable drafts
//   - HD Voice TTS (Gemini / Web Speech) & Mic Dictation + In-app Gemini Setup
// =============================================================================

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Brain,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Globe,
  ListTodo,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Paperclip,
  Pin,
  Plus,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type {
  AbbyAction,
  AbbyAttachment,
  AbbyChatResponse,
  AbbyScreenContext,
  AbbyStatusResponse,
} from '@medgnosis/shared';
import { api } from '../../services/api.js';
import { useAuthStore } from '../../stores/auth.js';
import {
  useCockpitStore,
  type PanelSectionId,
  type PatientSectionId,
} from '../../stores/cockpit.js';
import { useThemeStore } from '../../stores/theme.js';
import { useToast, useUiStore } from '../../stores/ui.js';
import { useAbbyStore, type AbbyMessageItem } from '../../stores/abby.js';
import { AbbyMarkdown } from './AbbyMarkdown.js';
import type { AdminTab } from '../../pages/admin/helpers.js';
import { matchAdminNavItem, resolveAdminRouteFromLegacy } from '../../pages/admin/navRegistry.js';

interface SlashCommandItem {
  cmd: string;
  desc: string;
  adminOnly?: boolean;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  { cmd: '/brief', desc: 'Executive clinical or panel briefing' },
  { cmd: '/deep ', desc: 'Deep clinical/ops reasoning (Gemini 2.5 Pro)' },
  { cmd: '/search ', desc: 'Live Google Search guideline grounding' },
  { cmd: '/hazards', desc: 'Inspect safety hazards & unlisted conditions' },
  { cmd: '/stage', desc: 'Stage optimal clinical bundle into To-Do Drawer' },
  { cmd: '/draft ', desc: 'Draft A&P note, Patient AVS, referral, or report' },
  { cmd: '/health', desc: 'Live Admin System Health & worker queue check', adminOnly: true },
  { cmd: '/users', desc: 'Open Admin Users & pending invites', adminOnly: true },
  { cmd: '/ehr', desc: 'Open Admin EHR Integrations & tenant status', adminOnly: true },
  { cmd: '/etl', desc: 'Open Admin ETL & warehouse pipeline status', adminOnly: true },
  { cmd: '/audit', desc: 'Open Admin PHI-safe Audit Log', adminOnly: true },
  { cmd: '/task ', desc: 'Add a follow-up task to Abby Tasks' },
  { cmd: '/remember ', desc: 'Save a non-PHI workflow preference' },
  { cmd: '/dark', desc: 'Switch to Dark Obsidian mode' },
  { cmd: '/light', desc: 'Switch to Daylight Ceramic mode' },
  { cmd: '/new', desc: 'Start a fresh conversation thread' },
  { cmd: '/export', desc: 'Export current conversation as Markdown' },
];

type AbbyViewTab = 'chat' | 'threads' | 'tools' | 'setup';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AbbyPanelProps {
  embedded?: boolean;
  patientId?: string;
  onClose?: () => void;
}

export function AbbyPanel({ embedded = false, patientId: propPatientId, onClose }: AbbyPanelProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const { user, tokens, isAdmin } = useAuthStore();
  const admin = isAdmin();
  const { resolvedTheme, setTheme } = useThemeStore();
  const { toggleSearch } = useUiStore();
  const cockpit = useCockpitStore();
  const abby = useAbbyStore();

  const [view, setView] = useState<AbbyViewTab>('chat');
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [listening, setListening] = useState(false);
  const [attachments, setAttachments] = useState<AbbyAttachment[]>([]);
  const [threadFilter, setThreadFilter] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newFactText, setNewFactText] = useState('');

  // Setup state (identical to Glance in-app Gemini configurator)
  const [setupProvider, setSetupProvider] = useState<'gemini' | 'ollama' | 'offline'>('gemini');
  const [setupKey, setSetupKey] = useState('');
  const [setupModel, setSetupModel] = useState('gemini-helium');
  const [setupProModel, setSetupProModel] = useState('gemini-helium');
  const [setupVoice, setSetupVoice] = useState(abby.prefs.geminiVoice || 'Kore');
  const [setupSaving, setSetupSaving] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Query live Abby backend status
  const statusQuery = useQuery({
    queryKey: ['abby', 'status'],
    queryFn: () => api.get<AbbyStatusResponse>('/abby/status'),
    staleTime: 60_000,
    retry: false,
  });
  const status = statusQuery.data?.data;

  // Derive live Screen Context automatically from current Medgnosis route & stores
  const routePatientId = useMemo(() => {
    if (propPatientId) return propPatientId;
    const m = location.pathname.match(/^\/patients\/([^/]+)/);
    return m?.[1] ?? null;
  }, [propPatientId, location.pathname]);

  const workspace = useMemo<AbbyScreenContext['workspace']>(() => {
    if (location.pathname.startsWith('/admin')) return 'admin';
    if (location.pathname.startsWith('/settings')) return 'settings';
    if (routePatientId) return 'patient';
    if (location.pathname === '/dashboard' || location.pathname === '/') return 'panel';
    return 'analytics';
  }, [location.pathname, routePatientId]);

  const screenContext = useMemo<AbbyScreenContext>(() => {
    const ptMem = routePatientId ? cockpit.patientMemory[routePatientId] : undefined;
    const stagedSummary = routePatientId
      ? ptMem
        ? `Staged Dx=${ptMem.stagedConditions.length}, Rx=${ptMem.activeInterventions.length}, Prev=${ptMem.stagedPrevention.length}`
        : 'No patient actions staged yet'
      : `Staged panel protocols=${cockpit.stagedProtocols.length}`;

    return {
      route: location.pathname,
      workspace,
      panelSection: workspace === 'panel' ? cockpit.panelSection : undefined,
      patientSection: workspace === 'patient' ? cockpit.patientSection : undefined,
      patientId: routePatientId,
      patientName: routePatientId ? cockpit.activePatientLabel : null,
      adminTab: workspace === 'admin' && admin ? abby.activeAdminTab : undefined,
      theme: resolvedTheme,
      stagedSummary,
      userTasks: abby.tasks.filter((t) => !t.done).slice(0, 8).map((t) => `[${t.priority}] ${t.title}`),
      memoryFacts: abby.facts.slice(0, 8).map((f) => `${f.category}: ${f.fact}`),
    };
  }, [
    location.pathname,
    workspace,
    cockpit.panelSection,
    cockpit.patientSection,
    cockpit.patientMemory,
    cockpit.stagedProtocols.length,
    cockpit.activePatientLabel,
    routePatientId,
    admin,
    abby.activeAdminTab,
    abby.tasks,
    abby.facts,
    resolvedTheme,
  ]);

  const activeThread = useMemo(() => {
    return (
      abby.threads.find((t) => t.id === abby.activeThreadId) ??
      abby.threads[0] ?? {
        id: 'default',
        title: 'Current session',
        pinned: false,
        updatedAt: Date.now(),
        messages: [],
      }
    );
  }, [abby.threads, abby.activeThreadId]);

  // Auto-scroll messages
  useEffect(() => {
    if (view === 'chat') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread.messages.length, streaming, view]);

  // Context badge label shown in header
  const liveContextBadge = useMemo(() => {
    if (workspace === 'patient') {
      return `Patient · ${cockpit.activePatientLabel || `#${routePatientId}`} · ${cockpit.patientSection.replace('pt-', '')}`;
    }
    if (workspace === 'admin') {
      const item = matchAdminNavItem(location.pathname);
      return `Admin Console · ${item.shortLabel}`;
    }
    if (workspace === 'panel') {
      return `Panel Command · ${cockpit.panelSection.replace('pop-', '')}`;
    }
    return `Workspace · ${location.pathname}`;
  }, [workspace, cockpit.activePatientLabel, cockpit.patientSection, cockpit.panelSection, routePatientId, location.pathname]);

  // Role + Workspace dynamic quick starter prompts
  const starterPrompts = useMemo(() => {
    if (workspace === 'patient') {
      return [
        'Summarize active safety hazards & unlisted conditions',
        'Review abnormal lab trajectories & derived indices',
        'Stage optimal clinical bundle into my To-Do Drawer',
        'Draft an Assessment & Plan and plain-language Patient AVS',
      ];
    }
    if (workspace === 'admin' && admin) {
      return [
        '/health Give me a full live System Health & queue audit',
        'How many active users & pending invites do we have?',
        'Check EHR tenants, CQL engine & Aetheris GPU sidecar status',
        'Draft an executive operations & readiness status report',
      ];
    }
    if (workspace === 'analytics') {
      return [
        'Explain how this workspace connects to my Panel Command KPIs',
        '/brief Summarize my highest-leverage patients & open loops',
        'Which quality measures or HCC gaps need attention first?',
        ...(admin ? ['/health Check system & worker queue health'] : []),
      ];
    }
    return [
      '/brief Executive morning panel briefing & top priorities',
      'Which patients today have active safety hazards?',
      'Stage care-team protocols & open Delegation Drawer',
      ...(admin ? ['/health Check live Medgnosis System Health'] : ['Open Quality Measures']),
    ];
  }, [workspace, admin]);

  // Slash command autocomplete matches
  const slashMatches = useMemo(() => {
    if (!input.startsWith('/')) return [];
    const q = input.toLowerCase();
    return SLASH_COMMANDS.filter(
      (c) => (!c.adminOnly || admin) && c.cmd.toLowerCase().startsWith(q.split(' ')[0]),
    ).slice(0, 6);
  }, [input, admin]);

  // ── Voice Read-Aloud (Gemini Native HD TTS -> Web Speech API fallback) ────
  const speakText = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      if (status?.tts.enabled && status.tts.provider === 'gemini') {
        try {
          const res = await fetch('/api/v1/abby/tts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(tokens?.access_token ? { Authorization: `Bearer ${tokens.access_token}` } : {}),
            },
            body: JSON.stringify({
              text: text.slice(0, 900),
              voice: abby.prefs.geminiVoice || status.tts.voice || 'Kore',
              persona: abby.prefs.persona,
            }),
          });
          if (res.ok) {
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audioRef.current = audio;
            audio.onended = () => URL.revokeObjectURL(url);
            await audio.play();
            return;
          }
        } catch {
          // Fall back cleanly to browser Web Speech Synthesis
        }
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(text.slice(0, 650));
        utter.rate = abby.prefs.persona === 'crisp' ? 1.1 : 1.0;
        window.speechSynthesis.speak(utter);
      }
    },
    [status, tokens?.access_token, abby.prefs.geminiVoice, abby.prefs.persona],
  );

  // ── Action Executor (Executes allowlisted Medgnosis UI/Clinical/Admin tools)
  const executeActions = useCallback(
    (actions: AbbyAction[]) => {
      for (const a of actions) {
        switch (a.type) {
          case 'navigate':
            if (a.target && a.target.startsWith('/')) {
              if (a.target.startsWith('/admin') && !admin) break;
              navigate(a.target);
            }
            break;
          case 'switch_panel_section':
            if (a.target) {
              cockpit.setPanelSection(a.target as PanelSectionId);
              if (location.pathname !== '/dashboard') navigate('/dashboard');
            }
            break;
          case 'switch_patient_section':
            if (a.target) {
              cockpit.setPatientSection(a.target as PatientSectionId);
            }
            break;
          case 'open_admin_tab':
            if (admin && a.target) {
              abby.setActiveAdminTab(a.target as AdminTab);
              const nextPath = resolveAdminRouteFromLegacy(a.target);
              if (location.pathname !== nextPath) navigate(nextPath);
            }
            break;
          case 'stage_patient_condition':
            if (routePatientId && a.target) {
              cockpit.togglePatientCondition(routePatientId, a.target);
            }
            break;
          case 'toggle_patient_intervention':
            if (routePatientId && a.target) {
              cockpit.togglePatientIntervention(routePatientId, a.target);
            }
            break;
          case 'stage_patient_prevention':
            if (routePatientId && a.target) {
              cockpit.togglePatientPrevention(routePatientId, a.target);
            }
            break;
          case 'stage_optimal_bundle':
            if (routePatientId) {
              const cached = qc.getQueryData<{
                data?: {
                  unlistedConditions: Array<{ conditionId: string }>;
                  interventions: Array<{ id: string }>;
                  preventionItems: Array<{ id: string; status: string }>;
                };
              }>(['cockpit', 'patient', routePatientId]);
              if (cached?.data) {
                cockpit.stagePatientBundle(routePatientId, {
                  conditions: cached.data.unlistedConditions.map((c) => c.conditionId),
                  interventions: cached.data.interventions.map((i) => i.id),
                  prevention: cached.data.preventionItems
                    .filter((p) => p.status !== 'up_to_date')
                    .map((p) => p.id),
                });
              }
            }
            break;
          case 'open_todo_drawer':
          case 'open_delegation_drawer':
            cockpit.setDrawerOpen(true);
            break;
          case 'stage_panel_protocol':
            if (a.target) cockpit.toggleProtocol(a.target);
            break;
          case 'stage_all_protocols': {
            const cachedPanel = qc.getQueryData<{
              data?: { batchProtocols: Array<{ id: string }> };
            }>(['cockpit', 'panel', 'command']);
            if (cachedPanel?.data) {
              cockpit.stageAllProtocols(cachedPanel.data.batchProtocols.map((p) => p.id));
            }
            break;
          }
          case 'set_theme':
            if (a.target === 'dark' || a.target === 'light') setTheme(a.target);
            break;
          case 'toggle_rail':
            cockpit.toggleRailCollapsed();
            break;
          case 'toggle_hover_agg':
            cockpit.toggleAutoHoverMorph();
            break;
          case 'toggle_compare_all':
            cockpit.toggleCompareAllLocked();
            break;
          case 'open_search':
            toggleSearch();
            break;
          case 'open_alerts':
            cockpit.setAlertDrawerOpen(true);
            break;
          case 'add_task':
            if (a.target) {
              const [title, prio, tag] = a.target.split('|').map((s) => s.trim());
              if (title) {
                abby.addTask(
                  title,
                  prio === 'high' || prio === 'low' ? prio : 'normal',
                  tag || 'Clinical',
                );
              }
            }
            break;
          case 'complete_task':
            if (a.target) abby.toggleTask(a.target);
            break;
          case 'delete_task':
            if (a.target) abby.deleteTask(a.target);
            break;
          case 'save_fact':
            if (a.target) {
              const [cat, ...rest] = a.target.split('|').map((s) => s.trim());
              const fact = rest.join(' | ') || cat;
              abby.saveFact(rest.length > 0 ? cat : 'Workflow', fact);
            }
            break;
          case 'forget_fact':
            if (a.target) abby.forgetFact(a.target);
            break;
          case 'set_voice':
            abby.setPrefs({ autoSpeak: a.target === 'on' });
            break;
          default:
            break;
        }
      }
    },
    [admin, navigate, cockpit, location.pathname, abby, routePatientId, qc, setTheme, toggleSearch],
  );

  // ── Export Current Thread as Markdown ────────────────────────────────────
  const handleExportThread = useCallback(() => {
    const md = [
      `# Medgnosis Abby Transcript — ${activeThread.title}`,
      `Exported: ${new Date().toISOString()}`,
      '',
      ...activeThread.messages.map(
        (m) => `### ${m.role === 'user' ? 'User' : 'Abby'}\n${m.text}\n`,
      ),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medgnosis-abby-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Conversation exported as Markdown');
  }, [activeThread, toast]);

  // ── Send Message (True SSE Token-by-Token Streaming + JSON Fallback) ─────
  const handleSend = useCallback(
    async (overrideText?: string) => {
      const rawText = (overrideText ?? input).trim();
      if (!rawText || streaming) return;

      // Local instant slash commands
      if (rawText === '/new') {
        abby.createThread();
        setInput('');
        toast.info('Started a new Abby conversation thread');
        return;
      }
      if (rawText === '/export') {
        handleExportThread();
        setInput('');
        return;
      }
      if (rawText.startsWith('/task ')) {
        const title = rawText.slice(6).trim();
        if (title) {
          abby.addTask(title, 'normal', admin && workspace === 'admin' ? 'Admin' : 'Clinical');
          toast.success(`Added task: ${title}`);
          setInput('');
          setView('tools');
          return;
        }
      }
      if (rawText.startsWith('/remember ')) {
        const fact = rawText.slice(10).trim();
        if (fact) {
          abby.saveFact('Workflow', fact);
          toast.success('Saved workflow preference to Abby Memory');
          setInput('');
          setView('tools');
          return;
        }
      }

      // Per-message overrides from /deep or /search slash prefix
      let effectiveMessage = rawText;
      let mode = abby.prefs.modelMode;
      let webSearch = abby.prefs.webSearch;
      if (rawText.toLowerCase().startsWith('/deep ')) {
        mode = 'deep';
        effectiveMessage = rawText.slice(6).trim() || rawText;
      } else if (rawText.toLowerCase().startsWith('/search ')) {
        webSearch = 'on';
        effectiveMessage = rawText.slice(8).trim() || rawText;
      }

      const currentAttachments = [...attachments];
      setInput('');
      setAttachments([]);
      setView('chat');

      const userMsgId = `u-${Date.now().toString(36)}`;
      const assistantMsgId = `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      const historyPayload = activeThread.messages
        .filter((m) => !m.streaming && m.text.trim())
        .slice(-16)
        .map((m) => ({ role: m.role, text: m.text }));

      abby.appendMessage({
        id: userMsgId,
        role: 'user',
        text: rawText,
        createdAt: Date.now(),
        attachments: currentAttachments.map((a) => ({
          name: a.name || 'attachment',
          mimeType: a.mimeType,
        })),
      });

      abby.appendMessage({
        id: assistantMsgId,
        role: 'assistant',
        text: '',
        createdAt: Date.now(),
        streaming: true,
        contextLabel: liveContextBadge,
      });

      setStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;

      const reqBody = {
        message: effectiveMessage,
        history: historyPayload,
        screen: screenContext,
        persona: abby.prefs.persona,
        mode,
        webSearch,
        attachments: currentAttachments,
      };

      const finalizeReply = (payload: AbbyChatResponse) => {
        abby.updateMessage(assistantMsgId, {
          text: payload.reply,
          streaming: false,
          provider: payload.provider,
          model: payload.model,
          contextLabel: payload.contextLabel || liveContextBadge,
          actions: payload.actions,
          citations: payload.citations,
          drafts: payload.drafts,
          followUps: payload.followUps,
          grounded: payload.grounded,
        });
        if (payload.actions && payload.actions.length > 0) {
          executeActions(payload.actions);
        }
        if (abby.prefs.autoSpeak && payload.spoken) {
          void speakText(payload.spoken);
        }
      };

      try {
        const res = await fetch('/api/v1/abby/chat/stream', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(tokens?.access_token ? { Authorization: `Bearer ${tokens.access_token}` } : {}),
          },
          body: JSON.stringify(reqBody),
          signal: controller.signal,
        });

        const ct = res.headers.get('content-type') ?? '';
        if (res.ok && ct.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          let curEvent = '';
          let receivedDone = false;

          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) break;
            buf += decoder.decode(chunk.value, { stream: true });
            const lines = buf.split(/\r?\n/);
            buf = lines.pop() ?? '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                curEvent = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                const jsonStr = line.slice(5).trim();
                if (!jsonStr) continue;
                try {
                  const data = JSON.parse(jsonStr) as Record<string, unknown>;
                  if (curEvent === 'delta' && typeof data['text'] === 'string') {
                    abby.appendMessageDelta(assistantMsgId, data['text']);
                  } else if (curEvent === 'done') {
                    receivedDone = true;
                    finalizeReply(data as unknown as AbbyChatResponse);
                  } else if (curEvent === 'error') {
                    throw new Error(String(data['message'] || 'Stream failed'));
                  }
                } catch {
                  // ignore partial chunk
                }
              }
            }
          }
          if (!receivedDone) {
            abby.updateMessage(assistantMsgId, { streaming: false });
          }
        } else {
          // Graceful JSON fallback
          const fallback = await api.post<AbbyChatResponse>('/abby/chat', reqBody);
          if (fallback.data) {
            finalizeReply(fallback.data);
          } else {
            throw new Error('Empty Abby response');
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          abby.updateMessage(assistantMsgId, { streaming: false });
        } else {
          abby.updateMessage(assistantMsgId, {
            text: 'Could not reach Abby right now. Check your connection or switch AI provider in **AI Setup**.',
            streaming: false,
          });
        }
      } finally {
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [
      input,
      streaming,
      abby,
      admin,
      workspace,
      attachments,
      activeThread.messages,
      liveContextBadge,
      screenContext,
      tokens?.access_token,
      executeActions,
      speakText,
      handleExportThread,
      toast,
    ],
  );

  // ── Multimodal Attachment Picker (PNG/JPEG/PDF/CSV/TXT <= 4 MB) ──────────
  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 4 - attachments.length);
    for (const f of files) {
      if (f.size > 4 * 1024 * 1024) {
        toast.warning(`${f.name} exceeds 4 MB limit`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        if (base64) {
          setAttachments((prev) =>
            [...prev, { name: f.name, mimeType: f.type || 'text/plain', data: base64 }].slice(0, 4),
          );
        }
      };
      reader.readAsDataURL(f);
    }
    e.target.value = '';
  };

  // ── Voice Mic Dictation (Web Speech API) ─────────────────────────────────
  const toggleMic = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      toast.info('Browser Speech Recognition is not supported in this browser');
      return;
    }
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0]?.transcript ?? '';
      }
      setInput(transcript.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  // ── Save Runtime Provider / Gemini Key Setup ─────────────────────────────
  const handleSaveSetup = async (verify: boolean) => {
    setSetupSaving(true);
    try {
      await api.post('/abby/config/local', {
        provider: setupProvider,
        ...(setupProvider === 'gemini'
          ? {
              geminiApiKey: setupKey.trim() || undefined,
              model: setupModel,
              proModel: setupProModel,
              voice: setupVoice,
              verify,
            }
          : setupProvider === 'ollama'
            ? { model: setupModel || 'medgemma2' }
            : {}),
      });
      abby.setPrefs({ geminiVoice: setupVoice });
      await statusQuery.refetch();
      toast.success(
        setupProvider === 'gemini'
          ? `Abby connected to Gemini (${setupModel} / ${setupProModel})`
          : setupProvider === 'ollama'
            ? `Abby switched to local Ollama (${setupModel || 'medgemma2'})`
            : 'Abby switched to Deterministic Clinical Core',
      );
      setSetupKey('');
      setView('chat');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update Abby AI provider');
    } finally {
      setSetupSaving(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const providerBadge = useMemo(() => {
    if (!status) return 'Clinical Core';
    if (status.provider === 'gemini') {
      return abby.prefs.modelMode === 'deep' && status.proModel
        ? `Gemini · ${status.proModel}`
        : `Gemini · ${status.model ?? '2.5-flash'}`;
    }
    if (status.provider === 'ollama') return `Ollama · ${status.model ?? 'local'}`;
    return 'Clinical Core';
  }, [status, abby.prefs.modelMode]);

  return (
    <div className={`flex flex-col ${embedded ? 'h-[620px] neo-surface overflow-hidden' : 'h-full'}`}>
      {/* ── Glance-Style Header + Live Context Pill ──────────────────────── */}
      <div className="p-3 border-b border-edge/30 space-y-2 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-8 w-8 rounded-xl neo-well flex items-center justify-center border border-info/40 flex-shrink-0">
              <Sparkles size={15} className="text-info" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-sm font-extrabold text-bright leading-tight">Abby AI</h2>
                <span className="sig-chip info font-data">{providerBadge}</span>
                {admin && <span className="sig-chip violet">Admin Aware</span>}
              </div>
              <p className="text-[10.5px] text-dim truncate mt-0.5" title={liveContextBadge}>
                Context: <span className="text-bright font-medium">{liveContextBadge}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {!embedded && (
              <button
                type="button"
                onClick={() => abby.setPrefs({ docked: !abby.prefs.docked })}
                className="neo-btn px-2 py-1"
                title={abby.prefs.docked ? 'Compact width' : 'Expand wide view'}
                aria-label="Toggle Abby panel width"
              >
                {abby.prefs.docked ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="neo-btn px-2 py-1"
                aria-label="Close Abby AI panel"
              >
                <X size={12} />
                <span className="neo-kbd">Esc</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Pills: Chat | Threads | Tasks & Memory | AI Setup */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="tier-switcher">
            <button
              type="button"
              onClick={() => setView('chat')}
              className={`tier-tab text-[10.5px] px-2.5 py-1 ${view === 'chat' ? 'is-active' : ''}`}
            >
              <MessageSquare size={11} />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setView('threads')}
              className={`tier-tab text-[10.5px] px-2.5 py-1 ${view === 'threads' ? 'is-active' : ''}`}
            >
              <span>Threads ({abby.threads.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setView('tools')}
              className={`tier-tab text-[10.5px] px-2.5 py-1 ${view === 'tools' ? 'is-active' : ''}`}
            >
              <ListTodo size={11} />
              <span>Tasks ({abby.tasks.filter((t) => !t.done).length})</span>
            </button>
            {(status?.localSetupAllowed || admin) && (
              <button
                type="button"
                onClick={() => setView('setup')}
                className={`tier-tab text-[10.5px] px-2.5 py-1 ${view === 'setup' ? 'is-active' : ''}`}
              >
                <Settings2 size={11} />
                <span>AI Setup</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => abby.setPrefs({ autoSpeak: !abby.prefs.autoSpeak })}
              className={`neo-btn px-2 py-1 text-[10px] ${abby.prefs.autoSpeak ? 'is-active' : ''}`}
              title={abby.prefs.autoSpeak ? 'Auto read-aloud ON' : 'Auto read-aloud OFF'}
              aria-label="Toggle voice read aloud"
            >
              {abby.prefs.autoSpeak ? <Volume2 size={11} /> : <VolumeX size={11} />}
            </button>
            <button
              type="button"
              onClick={() => abby.createThread()}
              className="neo-btn px-2 py-1 text-[10px]"
              title="New conversation thread (/new)"
              aria-label="New Abby thread"
            >
              <Plus size={11} />
            </button>
            <button
              type="button"
              onClick={handleExportThread}
              className="neo-btn px-2 py-1 text-[10px]"
              title="Export transcript as Markdown (/export)"
              aria-label="Export conversation"
            >
              <Download size={11} />
            </button>
          </div>
        </div>
      </div>

      {/* FDA §3060 / HIPAA Grounding Strip */}
      <div className="px-3 py-1.5 bg-s1/80 border-b border-edge/20 text-[10px] text-dim flex items-center justify-between gap-2 flex-shrink-0">
        <span className="inline-flex items-center gap-1.5 truncate">
          <ShieldCheck size={12} className="text-emerald flex-shrink-0" aria-hidden="true" />
          <span className="truncate">
            FDA §3060 Non-Device CDS · RBAC-scoped live context · Signed in as{' '}
            <strong className="text-bright">{user?.first_name || 'User'}</strong> ({user?.role})
          </span>
        </span>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          VIEW 1: CHAT STREAM
          ══════════════════════════════════════════════════════════════════ */}
      {view === 'chat' && (
        <>
          <div className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-3">
            {activeThread.messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <div className="neo-well p-3.5 space-y-1.5">
                  <div className="text-xs font-bold text-bright flex items-center gap-1.5">
                    <Sparkles size={13} className="text-info" />
                    <span>Hi {user?.first_name || 'there'} — I&apos;m Abby, your Medgnosis Co-Pilot</span>
                  </div>
                  <p className="text-[11.5px] text-dim leading-relaxed">
                    I&apos;m live-synced to your current screen (
                    <strong className="text-bright">{liveContextBadge}</strong>) and can answer clinical,
                    population quality{admin ? ', or live system administration' : ''} questions, stage
                    actions for review, draft notes, and navigate Medgnosis.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-dim px-0.5">
                    Context-Aware Quick Prompts
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void handleSend(prompt)}
                        className="neo-well px-3 py-2 text-left text-xs text-bright hover:border-info/50 transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              activeThread.messages.map((msg: AbbyMessageItem) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1.5 ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={[
                      'max-w-[92%] rounded-2xl px-3 py-2.5',
                      msg.role === 'user'
                        ? 'bg-info/15 border border-info/35 text-bright'
                        : 'neo-well border-edge/40 w-full',
                    ].join(' ')}
                  >
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                        {msg.attachments.map((att, idx) => (
                          <span key={idx} className="sig-chip nominal">
                            <Paperclip size={9} /> {att.name}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.role === 'user' ? (
                      <p className="text-xs leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <>
                        {msg.text ? (
                          <AbbyMarkdown content={msg.text} />
                        ) : msg.streaming ? (
                          <div className="flex items-center gap-2 text-xs text-dim py-1">
                            <span className="beacon info pulse" />
                            <span>Analyzing live Medgnosis context…</span>
                          </div>
                        ) : null}

                        {/* Executed Actions */}
                        {msg.actions && msg.actions.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-2 pt-2 border-t border-edge/25">
                            {msg.actions.map((act, idx) => (
                              <span key={idx} className="sig-chip optimal">
                                <CheckCircle2 size={10} />
                                {act.type.replace(/_/g, ' ')}
                                {act.target ? `: ${act.target.split('|')[0].trim()}` : ''}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Copyable Structured Draft Cards */}
                        {msg.drafts && msg.drafts.length > 0 && (
                          <div className="space-y-2 mt-2.5">
                            {msg.drafts.map((d, idx) => (
                              <div
                                key={idx}
                                className="neo-surface-sm p-2.5 space-y-1.5 border border-info/35"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10.5px] font-bold text-info uppercase">
                                    {d.kind.replace(/_/g, ' ')} · {d.subject}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void navigator.clipboard
                                        .writeText(d.body)
                                        .then(() => toast.success(`Copied ${d.subject}`))
                                    }
                                    className="neo-btn px-2 py-0.5 text-[10px]"
                                  >
                                    <ClipboardCopy size={10} /> Copy
                                  </button>
                                </div>
                                <pre className="whitespace-pre-wrap font-sans text-[11px] text-bright/90 leading-relaxed m-0 max-h-48 overflow-y-auto scrollbar-thin">
                                  {d.body}
                                </pre>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Grounded Web Citations */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-2 pt-2 border-t border-edge/20">
                            <span className="text-[9.5px] font-bold uppercase text-dim flex items-center gap-1">
                              <Globe size={10} className="text-info" /> Sources:
                            </span>
                            {msg.citations.map((c, idx) => (
                              <a
                                key={idx}
                                href={c.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="sig-chip info hover:brightness-110"
                              >
                                {c.domain} <ExternalLink size={9} />
                              </a>
                            ))}
                          </div>
                        )}

                        {/* Footer meta + Copy & Speak */}
                        {!msg.streaming && msg.text && (
                          <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-edge/15 text-[9.5px] text-ghost">
                            <span className="font-data truncate">
                              {msg.model || msg.provider || 'Abby'}
                              {msg.grounded ? ' · Grounded' : ''}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void speakText(msg.text)}
                                className="hover:text-bright inline-flex items-center gap-0.5"
                                title="Read aloud"
                              >
                                <Volume2 size={10} /> Read
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void navigator.clipboard
                                    .writeText(msg.text)
                                    .then(() => toast.success('Response copied'))
                                }
                                className="hover:text-bright inline-flex items-center gap-0.5"
                                title="Copy response"
                              >
                                <ClipboardCopy size={10} /> Copy
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Dynamic Follow-Up Chips */}
                  {msg.role === 'assistant' &&
                    !msg.streaming &&
                    msg.followUps &&
                    msg.followUps.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {msg.followUps.map((fu) => (
                          <button
                            key={fu}
                            type="button"
                            onClick={() => void handleSend(fu)}
                            className="neo-btn text-[10.5px] py-1 px-2.5"
                          >
                            {fu}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          {/* ── Glance Composer with Mode/Search/Persona/Slash/Attachments/Mic ─ */}
          <div className="p-2.5 border-t border-edge/30 space-y-2 flex-shrink-0 bg-s1/60">
            {/* Slash Command Autocomplete Popover */}
            {slashMatches.length > 0 && (
              <div className="neo-surface-sm p-1.5 space-y-0.5 border border-info/40">
                {slashMatches.map((item) => (
                  <button
                    key={item.cmd}
                    type="button"
                    onClick={() => setInput(item.cmd)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left text-xs hover:bg-s2"
                  >
                    <span className="font-data font-bold text-info">{item.cmd}</span>
                    <span className="text-[10.5px] text-dim truncate">{item.desc}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Mode / Search / Persona Toolbar */}
            <div className="flex items-center justify-between gap-1.5 flex-wrap text-[10px]">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    abby.setPrefs({
                      modelMode: abby.prefs.modelMode === 'fast' ? 'deep' : 'fast',
                    })
                  }
                  className={`neo-btn px-2 py-0.5 text-[10px] ${
                    abby.prefs.modelMode === 'deep' ? 'is-active' : ''
                  }`}
                  title="Toggle Fast (Flash) vs Deep (Pro) reasoning"
                >
                  {abby.prefs.modelMode === 'deep' ? <Brain size={10} /> : <Zap size={10} />}
                  <span>{abby.prefs.modelMode === 'deep' ? 'Deep (Pro)' : 'Fast'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next =
                      abby.prefs.webSearch === 'auto'
                        ? 'on'
                        : abby.prefs.webSearch === 'on'
                          ? 'off'
                          : 'auto';
                    abby.setPrefs({ webSearch: next });
                  }}
                  className={`neo-btn px-2 py-0.5 text-[10px] ${
                    abby.prefs.webSearch === 'on' ? 'is-active' : ''
                  }`}
                  title="Google Search guideline grounding mode (requires Gemini)"
                >
                  <Globe size={10} />
                  <span>Search: {abby.prefs.webSearch}</span>
                </button>
              </div>

              <select
                aria-label="Abby communication style"
                value={abby.prefs.persona}
                onChange={(e) =>
                  abby.setPrefs({ persona: e.target.value as 'crisp' | 'warm' | 'detailed' })
                }
                className="neo-well px-2 py-0.5 text-[10px] text-dim bg-transparent cursor-pointer focus:outline-none"
              >
                <option value="crisp" className="bg-s1 text-bright">Crisp</option>
                <option value="warm" className="bg-s1 text-bright">Warm</option>
                <option value="detailed" className="bg-s1 text-bright">Detailed</option>
              </select>
            </div>

            {/* Pending Attachments */}
            {attachments.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {attachments.map((att, idx) => (
                  <span key={idx} className="sig-chip info">
                    <Paperclip size={9} /> {att.name || 'file'}
                    <button
                      type="button"
                      onClick={() => setAttachments((p) => p.filter((_, i) => i !== idx))}
                      className="ml-1 hover:text-crimson"
                      aria-label={`Remove ${att.name}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Input Row */}
            <div className="flex items-end gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,text/csv,.md,.json"
                multiple
                onChange={handleFilePick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="neo-btn p-2"
                title="Attach image, PDF, CSV, or report (up to 4 MB)"
                aria-label="Attach file"
              >
                <Paperclip size={13} />
              </button>
              <button
                type="button"
                onClick={toggleMic}
                className={`neo-btn p-2 ${listening ? 'neo-btn-critical' : ''}`}
                title={listening ? 'Stop dictation' : 'Voice dictation'}
                aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
              >
                {listening ? <MicOff size={13} /> : <Mic size={13} />}
              </button>
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Ask Abby about ${workspace === 'patient' ? 'this patient' : workspace === 'admin' ? 'system health, users, EHR, or ETL' : 'your panel, measures, or care gaps'}… (type / for commands)`}
                className="flex-1 neo-well px-2.5 py-2 text-xs text-bright placeholder:text-ghost resize-none focus:outline-none focus:border-info/60"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="neo-btn neo-btn-critical p-2"
                  aria-label="Stop streaming"
                  title="Stop generating"
                >
                  <Square size={13} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!input.trim()}
                  className="neo-btn neo-btn-optimal p-2 disabled:opacity-40"
                  aria-label="Send message to Abby"
                  title="Send (Enter)"
                >
                  <Send size={13} />
                </button>
              )}
            </div>
            <p className="text-[9.5px] leading-snug text-ghost" data-testid="abby-ai-disclaimer">
              AI-generated decision support. Verify against the chart before acting; it does not replace
              clinical judgment.
              {status?.phiMode === 'deidentified' && (
                <span className="text-amber">
                  {' '}
                  Cloud AI without a BAA: patient details are withheld from the model. Do not type
                  identifiers.
                </span>
              )}
            </p>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          VIEW 2: MULTI-THREAD HISTORY
          ══════════════════════════════════════════════════════════════════ */}
      {view === 'threads' && (
        <div className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={threadFilter}
              onChange={(e) => setThreadFilter(e.target.value)}
              placeholder="Filter conversation threads…"
              className="flex-1 neo-well px-2.5 py-1.5 text-xs text-bright placeholder:text-ghost focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                abby.createThread();
                setView('chat');
              }}
              className="neo-btn neo-btn-optimal"
            >
              <Plus size={12} /> New
            </button>
          </div>

          <div className="space-y-1.5">
            {abby.threads
              .filter(
                (t) =>
                  !threadFilter.trim() ||
                  t.title.toLowerCase().includes(threadFilter.toLowerCase()),
              )
              .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
              .map((t) => (
                <div
                  key={t.id}
                  className={`neo-well p-2.5 flex items-center justify-between gap-2 ${
                    t.id === abby.activeThreadId ? 'border-info/60' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      abby.selectThread(t.id);
                      setView('chat');
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="text-xs font-semibold text-bright truncate">{t.title}</div>
                    <div className="text-[10px] text-ghost">
                      {t.messages.length} messages · {new Date(t.updatedAt).toLocaleTimeString()}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => abby.togglePinThread(t.id)}
                    className={`p-1 ${t.pinned ? 'text-info' : 'text-ghost hover:text-bright'}`}
                    aria-label="Pin thread"
                  >
                    <Pin size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => abby.deleteThread(t.id)}
                    className="p-1 text-ghost hover:text-crimson"
                    aria-label="Delete thread"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          VIEW 3: FOLLOW-UP TASKS & NON-PHI WORKFLOW MEMORY
          ══════════════════════════════════════════════════════════════════ */}
      {view === 'tools' && (
        <div className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-4">
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-info">
              Clinician &amp; Admin Follow-Up Tasks
            </h3>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTaskTitle.trim()) {
                    abby.addTask(newTaskTitle.trim(), 'normal', admin ? 'Admin' : 'Clinical');
                    setNewTaskTitle('');
                  }
                }}
                placeholder="Add follow-up task…"
                className="flex-1 neo-well px-2.5 py-1.5 text-xs text-bright placeholder:text-ghost focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (newTaskTitle.trim()) {
                    abby.addTask(newTaskTitle.trim(), 'normal', admin ? 'Admin' : 'Clinical');
                    setNewTaskTitle('');
                  }
                }}
                className="neo-btn neo-btn-optimal"
              >
                Add
              </button>
            </div>
            <div className="space-y-1.5">
              {abby.tasks.length === 0 ? (
                <p className="text-[11px] text-dim py-2">No tasks yet. Use /task or ask Abby to track a follow-up.</p>
              ) : (
                abby.tasks.map((t) => (
                  <div key={t.id} className="neo-well px-2.5 py-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => abby.toggleTask(t.id)}
                      className="flex items-center gap-2 text-left min-w-0 flex-1"
                    >
                      <span
                        className={`h-4 w-4 rounded border flex items-center justify-center flex-shrink-0 ${
                          t.done ? 'bg-emerald/20 border-emerald text-emerald' : 'border-edge'
                        }`}
                      >
                        {t.done && <Check size={10} />}
                      </span>
                      <span
                        className={`text-xs truncate ${t.done ? 'line-through text-ghost' : 'text-bright'}`}
                      >
                        {t.title}
                      </span>
                    </button>
                    <span className="sig-chip nominal">{t.tag}</span>
                    <button
                      type="button"
                      onClick={() => abby.deleteTask(t.id)}
                      className="text-ghost hover:text-crimson"
                      aria-label={`Delete task ${t.title}`}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="space-y-2 pt-2 border-t border-edge/25">
            <h3 className="text-xs font-bold uppercase tracking-wider text-violet">
              Saved Workflow Preferences (Non-PHI Memory)
            </h3>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newFactText}
                onChange={(e) => setNewFactText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newFactText.trim()) {
                    abby.saveFact('Workflow', newFactText.trim());
                    setNewFactText('');
                  }
                }}
                placeholder="e.g. Prefer KDIGO 2024 bullets first…"
                className="flex-1 neo-well px-2.5 py-1.5 text-xs text-bright placeholder:text-ghost focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (newFactText.trim()) {
                    abby.saveFact('Workflow', newFactText.trim());
                    setNewFactText('');
                  }
                }}
                className="neo-btn"
              >
                Save
              </button>
            </div>
            <div className="space-y-1.5">
              {abby.facts.length === 0 ? (
                <p className="text-[11px] text-dim py-1">No workflow facts saved yet.</p>
              ) : (
                abby.facts.map((f) => (
                  <div key={f.id} className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-bright truncate">
                      <span className="text-violet font-semibold">[{f.category}]</span> {f.fact}
                    </span>
                    <button
                      type="button"
                      onClick={() => abby.forgetFact(f.id)}
                      className="text-ghost hover:text-crimson"
                      aria-label="Forget fact"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          VIEW 4: IN-APP GEMINI / OLLAMA RUNTIME SETUP (GLANCE PATTERN)
          ══════════════════════════════════════════════════════════════════ */}
      {view === 'setup' && (
        <div className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-3">
          <div className="neo-well p-3 space-y-1">
            <div className="text-xs font-bold text-bright">
              Abby AI Engine Configuration (Glance Architecture)
            </div>
            <p className="text-[11px] text-dim leading-relaxed">
              Connect <strong>Gemini Helium</strong> (or Gemini 2.5 Flash / Pro) for true streaming,
              native Medgnosis tool execution, Google Search guideline grounding, multimodal vision,
              and HD voice — or run 100% locally via <strong>Ollama MedGemma 2</strong> on your RTX 3080.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-dim">
              Provider
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['gemini', 'ollama', 'offline'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setSetupProvider(p);
                    if (p === 'gemini') {
                      setSetupModel('gemini-helium');
                      setSetupProModel('gemini-helium');
                    }
                    if (p === 'ollama') setSetupModel('medgemma2');
                  }}
                  className={`neo-btn justify-center capitalize ${setupProvider === p ? 'is-active' : ''}`}
                >
                  {p === 'offline' ? 'Clinical Core' : p}
                </button>
              ))}
            </div>
          </div>

          {setupProvider === 'gemini' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold text-dim mb-1">
                  Gemini API Key (kept in server memory — never written to disk)
                </label>
                <input
                  type="password"
                  value={setupKey}
                  onChange={(e) => setSetupKey(e.target.value)}
                  placeholder="AIzaSy…"
                  className="w-full neo-well px-2.5 py-1.5 text-xs text-bright focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-semibold text-dim mb-1">
                    Fast Model
                  </label>
                  <input
                    type="text"
                    value={setupModel}
                    onChange={(e) => setSetupModel(e.target.value)}
                    className="w-full neo-well px-2.5 py-1.5 text-xs font-data text-bright focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-dim mb-1">
                    Deep Reasoning Model
                  </label>
                  <input
                    type="text"
                    value={setupProModel}
                    onChange={(e) => setSetupProModel(e.target.value)}
                    className="w-full neo-well px-2.5 py-1.5 text-xs font-data text-bright focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] text-dim">Presets:</span>
                {[
                  { label: 'Gemini Helium', fast: 'gemini-helium', pro: 'gemini-helium' },
                  { label: 'Gemini 2.5 Flash / Pro', fast: 'gemini-2.5-flash', pro: 'gemini-2.5-pro' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSetupModel(preset.fast);
                      setSetupProModel(preset.pro);
                    }}
                    className={`neo-btn text-[10px] py-0.5 px-2 ${
                      setupModel === preset.fast ? 'is-active' : ''
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold text-dim mb-1">
                  Gemini HD Voice
                </label>
                <select
                  value={setupVoice}
                  onChange={(e) => setSetupVoice(e.target.value)}
                  className="w-full neo-well px-2.5 py-1.5 text-xs text-bright bg-transparent focus:outline-none"
                >
                  {(status?.tts.voices ?? [{ id: 'Kore', label: 'Kore · Firm & clear', style: 'crisp' }]).map((v) => (
                    <option key={v.id} value={v.id} className="bg-s1 text-bright">
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {setupProvider === 'ollama' && (
            <div className="space-y-2">
              <label className="block text-[10.5px] font-semibold text-dim">
                Local Ollama Model (GPU)
              </label>
              <input
                type="text"
                value={setupModel}
                onChange={(e) => setSetupModel(e.target.value)}
                placeholder="medgemma2"
                className="w-full neo-well px-2.5 py-1.5 text-xs font-data text-bright focus:outline-none"
              />
              <div className="flex items-center gap-1.5 flex-wrap">
                {['medgemma2', 'medgemma2:26b', 'qwen3:8b'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSetupModel(preset)}
                    className={`neo-btn text-[10px] py-0.5 px-2 font-data ${setupModel === preset ? 'is-active' : ''}`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              disabled={setupSaving}
              onClick={() => void handleSaveSetup(setupProvider === 'gemini')}
              className="neo-btn neo-btn-optimal flex-1 justify-center"
            >
              {setupSaving ? 'Applying…' : 'Save & Activate'}
            </button>
            <button
              type="button"
              onClick={() => setView('chat')}
              className="neo-btn"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
