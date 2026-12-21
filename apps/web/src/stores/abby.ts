// =============================================================================
// Medgnosis × Abby 2.0 — Glance-Architecture Persistent Assistant Store
// Manages multi-thread history, follow-up tasks, non-PHI workflow memory facts,
// Fast/Deep mode, Web Search grounding, Persona, HD Voice, and active Admin tab.
// =============================================================================

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AbbyAction,
  AbbyCitation,
  AbbyDraft,
  AbbyModelMode,
  AbbyPersona,
  AbbyProviderName,
  AbbyWebSearchMode,
} from '@medgnosis/shared';
import type { AdminNavId } from '../pages/admin/navRegistry.js';

export interface AbbyMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  streaming?: boolean;
  provider?: AbbyProviderName;
  model?: string | null;
  contextLabel?: string;
  actions?: AbbyAction[];
  citations?: AbbyCitation[];
  drafts?: AbbyDraft[];
  followUps?: string[];
  grounded?: boolean;
  attachments?: Array<{ name: string; mimeType: string }>;
}

export interface AbbyThread {
  id: string;
  title: string;
  pinned: boolean;
  updatedAt: number;
  messages: AbbyMessageItem[];
}

export interface AbbyTaskItem {
  id: string;
  title: string;
  priority: 'low' | 'normal' | 'high';
  tag: string;
  done: boolean;
  createdAt: number;
}

export interface AbbyMemoryFact {
  id: string;
  category: string;
  fact: string;
  createdAt: number;
}

export interface AbbyPrefs {
  persona: AbbyPersona;
  modelMode: AbbyModelMode;
  webSearch: AbbyWebSearchMode;
  autoSpeak: boolean;
  geminiVoice: string;
  docked: boolean;
}

function makeThread(title = 'New conversation'): AbbyThread {
  return {
    id: `th-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    pinned: false,
    updatedAt: Date.now(),
    messages: [],
  };
}

interface AbbyStoreState {
  prefs: AbbyPrefs;
  activeThreadId: string;
  threads: AbbyThread[];
  tasks: AbbyTaskItem[];
  facts: AbbyMemoryFact[];
  activeAdminTab: AdminNavId;

  // Preferences & Admin Tab sync
  setPrefs: (partial: Partial<AbbyPrefs>) => void;
  setActiveAdminTab: (tab: AdminNavId) => void;

  // Threads
  createThread: (title?: string) => string;
  selectThread: (id: string) => void;
  togglePinThread: (id: string) => void;
  deleteThread: (id: string) => void;
  appendMessage: (msg: AbbyMessageItem) => void;
  updateMessage: (id: string, patch: Partial<AbbyMessageItem>) => void;
  appendMessageDelta: (id: string, delta: string) => void;
  clearActiveThread: () => void;

  // Tasks & Non-PHI Memory Facts
  addTask: (title: string, priority?: 'low' | 'normal' | 'high', tag?: string) => void;
  toggleTask: (idOrTitle: string) => void;
  deleteTask: (idOrTitle: string) => void;
  saveFact: (category: string, fact: string) => void;
  forgetFact: (idOrText: string) => void;
}

const initialThread = makeThread('Current session');

export const useAbbyStore = create<AbbyStoreState>()(
  persist(
    (set) => ({
      prefs: {
        persona: 'warm',
        modelMode: 'fast',
        webSearch: 'auto',
        autoSpeak: false,
        geminiVoice: 'Kore',
        docked: false,
      },
      activeThreadId: initialThread.id,
      threads: [initialThread],
      tasks: [],
      facts: [],
      activeAdminTab: 'command',

      setPrefs: (partial) => set((s) => ({ prefs: { ...s.prefs, ...partial } })),

      setActiveAdminTab: (activeAdminTab) => set({ activeAdminTab }),

      createThread: (title) => {
        const th = makeThread(title || 'New conversation');
        set((s) => ({
          activeThreadId: th.id,
          threads: [th, ...s.threads].slice(0, 24),
        }));
        return th.id;
      },

      selectThread: (id) => set({ activeThreadId: id }),

      togglePinThread: (id) =>
        set((s) => ({
          threads: s.threads.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t)),
        })),

      deleteThread: (id) =>
        set((s) => {
          const remaining = s.threads.filter((t) => t.id !== id);
          if (remaining.length === 0) {
            const fresh = makeThread('Current session');
            return { threads: [fresh], activeThreadId: fresh.id };
          }
          return {
            threads: remaining,
            activeThreadId: s.activeThreadId === id ? remaining[0].id : s.activeThreadId,
          };
        }),

      appendMessage: (msg) =>
        set((s) => {
          let found = false;
          const threads = s.threads.map((t) => {
            if (t.id !== s.activeThreadId) return t;
            found = true;
            const nextMsgs = [...t.messages, msg].slice(-60);
            const autoTitle =
              t.messages.length === 0 && msg.role === 'user'
                ? msg.text.slice(0, 48)
                : t.title;
            return { ...t, title: autoTitle, updatedAt: Date.now(), messages: nextMsgs };
          });
          if (!found) {
            const th = makeThread(msg.role === 'user' ? msg.text.slice(0, 48) : 'Current session');
            th.messages = [msg];
            return { activeThreadId: th.id, threads: [th, ...s.threads].slice(0, 24) };
          }
          return { threads };
        }),

      updateMessage: (id, patch) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id !== s.activeThreadId
              ? t
              : {
                  ...t,
                  updatedAt: Date.now(),
                  messages: t.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
                },
          ),
        })),

      appendMessageDelta: (id, delta) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id !== s.activeThreadId
              ? t
              : {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === id ? { ...m, text: m.text + delta } : m,
                  ),
                },
          ),
        })),

      clearActiveThread: () =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id === s.activeThreadId
              ? { ...t, title: 'New conversation', messages: [], updatedAt: Date.now() }
              : t,
          ),
        })),

      addTask: (title, priority = 'normal', tag = 'Clinical') =>
        set((s) => ({
          tasks: [
            {
              id: `tsk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
              title: title.trim().slice(0, 160),
              priority,
              tag: tag.trim().slice(0, 32) || 'Clinical',
              done: false,
              createdAt: Date.now(),
            },
            ...s.tasks,
          ].slice(0, 60),
        })),

      toggleTask: (idOrTitle) =>
        set((s) => {
          const needle = idOrTitle.trim().toLowerCase();
          return {
            tasks: s.tasks.map((t) =>
              t.id === idOrTitle || t.title.toLowerCase().includes(needle)
                ? { ...t, done: !t.done }
                : t,
            ),
          };
        }),

      deleteTask: (idOrTitle) =>
        set((s) => {
          const needle = idOrTitle.trim().toLowerCase();
          return {
            tasks: s.tasks.filter(
              (t) => t.id !== idOrTitle && !t.title.toLowerCase().includes(needle),
            ),
          };
        }),

      saveFact: (category, fact) =>
        set((s) => {
          const clean = fact.trim().slice(0, 220);
          if (!clean) return s;
          if (s.facts.some((f) => f.fact.toLowerCase() === clean.toLowerCase())) return s;
          return {
            facts: [
              {
                id: `fct-${Date.now().toString(36)}`,
                category: category.trim().slice(0, 32) || 'Workflow',
                fact: clean,
                createdAt: Date.now(),
              },
              ...s.facts,
            ].slice(0, 40),
          };
        }),

      forgetFact: (idOrText) =>
        set((s) => {
          const needle = idOrText.trim().toLowerCase();
          return {
            facts: s.facts.filter(
              (f) => f.id !== idOrText && !f.fact.toLowerCase().includes(needle),
            ),
          };
        }),
    }),
    {
      name: 'medgnosis-abby-v2',
      partialize: (s) => ({
        prefs: s.prefs,
        activeThreadId: s.activeThreadId,
        threads: s.threads.map((t) => ({
          ...t,
          messages: t.messages.map((m) => ({ ...m, streaming: false })),
        })),
        tasks: s.tasks,
        facts: s.facts,
      }),
    },
  ),
);
