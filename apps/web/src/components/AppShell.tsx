// =============================================================================
// Medgnosis × Aetheris — Unified Two-Tier Clinical App Shell
// Persistent Top Command Bar (Medgnosis Brand + Two-Tier Switcher + Workspace
// Switcher + Silent FHIR Status + Obsidian/Ceramic Toggle + Live Alerts) +
// Priority-Ordered Left Navigation Rail + Main Clinical Canvas.
// =============================================================================

import { useEffect, useRef, useState } from 'react';
import { Outlet, Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  ChevronDown,
  Clock,
  FolderKanban,
  Moon,
  Search,
  Sparkles,
  Sun,
  BarChart3,
  Compass,
} from 'lucide-react';
import type { CockpitPanelCommandResponse } from '@medgnosis/shared';
import { useAuthStore } from '../stores/auth.js';
import { useUiStore } from '../stores/ui.js';
import { useWsStore } from '../stores/ws.js';
import { useThemeStore } from '../stores/theme.js';
import { useCockpitStore } from '../stores/cockpit.js';
import { useAbbyStore } from '../stores/abby.js';
import { useCockpitArchetypes } from '../hooks/useCockpit.js';
import { useAdminCommandSummary } from '../hooks/useAdminCommandSummary.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';
import { ClinicalNavRail, type ShellMode } from './cockpit/ClinicalNavRail.js';
import { AlertSlideOver } from './cockpit/AlertSlideOver.js';
import { AbbyPanel } from './abby/AbbyPanel.js';

function WsIndicator() {
  const status = useWsStore((s) => s.status);
  if (status === 'connected') {
    return (
      <span
        className="hidden lg:inline-flex items-center"
        title="Real-time clinical feed: Connected"
        aria-label="Real-time: Connected"
      >
        <span className="beacon optimal pulse" aria-hidden="true" />
      </span>
    );
  }
  if (status === 'reconnecting') {
    return (
      <span
        className="hidden lg:inline-flex items-center"
        title="Real-time clinical feed: Reconnecting"
        aria-label="Real-time: Reconnecting"
      >
        <span className="beacon caution" aria-hidden="true" />
      </span>
    );
  }
  return null;
}

function TopBarClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div
      className="hidden xl:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-well)] border border-edge/35 shadow-inner select-none"
      aria-label="Current date and time"
    >
      <Clock size={12} className="text-info shrink-0" aria-hidden="true" />
      <span className="text-[11.5px] font-semibold text-soft tracking-tight">{dateStr}</span>
      <span className="text-ghost" aria-hidden="true">·</span>
      <span className="font-data text-[12px] font-bold text-bright tabular-nums tracking-tight">
        {timeStr}
      </span>
    </div>
  );
}

const PATIENT_COCKPIT_RE = /^\/patients\/([^/]+)$/;

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { patientId } = useParams();
  const queryClient = useQueryClient();
  const { clearAuth } = useAuthStore();
  const { toggleSearch } = useUiStore();
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const {
    activePatientId,
    activePatientLabel,
    setActivePatient,
    toggleAlertDrawerOpen,
    abbyDrawerOpen,
    setAbbyDrawerOpen,
    toggleAbbyDrawerOpen,
  } = useCockpitStore();
  const abbyDocked = useAbbyStore((s) => s.prefs.docked);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [casesOpen, setCasesOpen] = useState(false);
  const casesRef = useRef<HTMLDivElement>(null);

  // Lazily fetch curated archetypes only when Current Cases dropdown is opened (reuses panel cache when present)
  const archetypesQuery = useCockpitArchetypes({ enabled: casesOpen });
  const cachedPanel = queryClient.getQueryData<{ data?: CockpitPanelCommandResponse }>([
    'cockpit',
    'panel',
    'command',
  ]);
  const panelArchetypes = (cachedPanel?.data?.leverageNodes ?? []).filter((n) => n.isArchetype);
  const currentCases =
    panelArchetypes.length > 0
      ? panelArchetypes.map((n) => ({
          patientId: n.patientId,
          name: n.name,
          badge: `${n.ageSex} · LEV ${n.leverageScore}`,
          subtitle: n.headline,
          hasHazard: n.safetyHazardCount > 0,
        }))
      : (archetypesQuery.data?.data ?? []).map((a) => ({
          patientId: a.patientId,
          name: a.name,
          badge: a.sex,
          subtitle: `MRN ${a.mrn}`,
          hasHazard: true,
        }));

  // Close Current Cases popover on outside click or Escape
  useEffect(() => {
    if (!casesOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (casesRef.current && !casesRef.current.contains(e.target as Node)) {
        setCasesOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCasesOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [casesOpen]);

  // Determine current shell mode from route
  const isPanelRoute = location.pathname === '/dashboard' || location.pathname === '/';
  const isPatientRoute = PATIENT_COCKPIT_RE.test(location.pathname);
  const isAdminRoute = location.pathname === '/admin' || location.pathname.startsWith('/admin/');
  const shellMode: ShellMode = isPanelRoute
    ? 'panel'
    : isPatientRoute
      ? 'patient'
      : isAdminRoute
        ? 'admin'
        : 'analytics';

  const { data: adminSummary } = useAdminCommandSummary({ enabled: shellMode === 'admin' });

  // Sync activePatientId whenever visiting a patient route
  useEffect(() => {
    if (patientId) {
      setActivePatient(patientId);
    }
  }, [patientId, setActivePatient]);

  // Unread alert count for top-bar bell badge
  const { data: alertData } = useQuery({
    queryKey: ['alerts', 'unread-count'],
    queryFn: () => api.get<never[]>('/alerts?acknowledged=false&per_page=1'),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const unreadCount = (alertData as { meta?: { total?: number } } | undefined)?.meta?.total ?? 0;

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Server-side revocation failed, still clear local session
    }
    clearAuth();
    navigate('/login');
  };

  const hasBottomStagingDock = shellMode === 'panel' || shellMode === 'patient';

  return (
    <div
      className={[
        'flex flex-col h-screen aetheris-canvas overflow-hidden p-2 gap-2',
        hasBottomStagingDock ? 'pb-[58px]' : '',
      ].join(' ')}
    >
      {/* Skip link for keyboard & screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-btn focus:bg-teal focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-fg focus:shadow-panel-hover"
      >
        Skip to main content
      </a>

      {/* ══════════════════════════════════════════════════════════════════
          PERSISTENT TOP TWO-TIER COMMAND BAR (Medgnosis × Aetheris)
          ══════════════════════════════════════════════════════════════════ */}
      <header className="tier-nav-bar" aria-label="Medgnosis Two-Tier Navigation">
        {/* Left: Medgnosis Brand + Two-Tier Switcher + Workspace Switcher */}
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <Link
            to="/dashboard"
            className="flex items-center gap-2 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/50 rounded-lg pr-1"
            title="Medgnosis Clinical Intelligence"
          >
            <span className="medgnosis-emblem" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none" className="w-5 h-5">
                <circle
                  cx="16"
                  cy="16"
                  r="12.5"
                  stroke="var(--sig-info)"
                  strokeWidth="1.5"
                  strokeDasharray="3 2.5"
                  opacity="0.8"
                />
                <circle cx="16" cy="16" r="7" stroke="var(--sig-optimal)" strokeWidth="1.6" />
                <path
                  d="M16 4V9M16 23V28M4 16H9M23 16H28"
                  stroke="var(--sig-info)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <circle cx="16" cy="16" r="2.5" fill="var(--sig-info)" />
              </svg>
            </span>
            <span className="font-ui font-bold text-sm tracking-tight text-bright hidden sm:inline">
              Medgnosis
            </span>
          </Link>

          {/* Two-Tier Spatial Continuity Switcher */}
          <div className="tier-switcher" role="tablist" aria-label="Clinical Hierarchy Level">
            <button
              type="button"
              role="tab"
              aria-selected={shellMode === 'panel'}
              onClick={() => navigate('/dashboard')}
              className={['tier-tab', shellMode === 'panel' ? 'is-active' : ''].join(' ')}
              title="Rolled-up Panel Command (Shortcut: P)"
            >
              <span className="beacon info" aria-hidden="true" />
              <span>Panel Command</span>
              <span className="neo-kbd hidden md:inline-flex">P</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={shellMode === 'patient'}
              onClick={() => {
                if (activePatientId) {
                  navigate(`/patients/${encodeURIComponent(activePatientId)}`);
                } else {
                  navigate('/patients');
                }
              }}
              className={['tier-tab', shellMode === 'patient' ? 'is-active' : ''].join(' ')}
              title="Single-Patient Organ Cockpit (Shortcut: P)"
            >
              <span className="beacon optimal" aria-hidden="true" />
              <span className="max-w-[160px] truncate">
                {activePatientLabel ? `Patient · ${activePatientLabel}` : 'Patient Cockpit'}
              </span>
            </button>
          </div>

          {/* Workspace Mode Switcher + Subtle Current Cases Dropdown */}
          <div className="hidden lg:inline-flex items-center gap-1.5">
            <div ref={casesRef} className="relative">
              <button
                type="button"
                onClick={() => setCasesOpen((v) => !v)}
                aria-expanded={casesOpen}
                aria-haspopup="menu"
                className={['neo-btn text-[11px] py-1 px-2.5', casesOpen ? 'is-active' : ''].join(' ')}
                title="Jump to curated active clinical cases"
              >
                <FolderKanban size={12} className="text-info" aria-hidden="true" />
                <span>Current Cases</span>
                <ChevronDown size={11} className="text-dim" aria-hidden="true" />
              </button>

              {casesOpen && (
                <div
                  role="menu"
                  aria-label="Current Cases"
                  className="absolute left-0 top-full mt-1.5 w-72 neo-surface p-1.5 shadow-xl border-edge/50 z-50 space-y-0.5"
                >
                  <div className="px-2 py-1 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim flex items-center justify-between">
                    <span>Curated Clinical Cases</span>
                    <span className="font-data text-ghost">{currentCases.length}</span>
                  </div>
                  {currentCases.length === 0 ? (
                    <div className="px-2.5 py-2 text-[11px] text-dim">
                      {archetypesQuery.isLoading ? 'Loading cases…' : 'No active cases available'}
                    </div>
                  ) : (
                    currentCases.map((c) => (
                      <button
                        key={c.patientId}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActivePatient(c.patientId, c.name);
                          setCasesOpen(false);
                          navigate(`/patients/${encodeURIComponent(c.patientId)}`);
                        }}
                        className={[
                          'w-full text-left px-2.5 py-1.5 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] flex items-start justify-between gap-2',
                          activePatientId === c.patientId ? 'bg-[var(--sig-info-soft)]' : '',
                        ].join(' ')}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`beacon ${c.hasHazard ? 'critical' : 'info'}`}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-semibold text-bright truncate">
                              {c.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-dim truncate mt-0.5 pl-3">
                            {c.subtitle}
                          </div>
                        </div>
                        <span className="font-data text-[9.5px] text-info flex-shrink-0 mt-0.5">
                          {c.badge}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {(shellMode === 'analytics' || shellMode === 'admin') && (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="neo-btn text-[11px] py-1 px-2.5"
                title="Return to Clinical Cockpit"
              >
                <Compass size={12} aria-hidden="true" />
                <span>Cockpit</span>
              </button>
            )}
          </div>
        </div>

        {/* Center: Prominent Live Date & Time */}
        <div className="flex items-center justify-center flex-shrink-0">
          <TopBarClock />
        </div>

        {/* Right: Command Search + Analytics + Live Dot + Abby AI + Theme + Alerts */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={toggleSearch}
            className="neo-well flex items-center gap-2 h-7 px-2.5 text-left text-dim hover:text-bright hover:border-edge/70 transition-colors cursor-text w-36 md:w-44"
            aria-label="Search patients"
            aria-haspopup="dialog"
          >
            <Search size={12} strokeWidth={1.7} className="flex-shrink-0 text-ghost" aria-hidden="true" />
            <span className="flex-1 text-[11.5px] truncate">Search patients…</span>
            <span className="neo-kbd hidden sm:inline-flex">⌘K</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/measures')}
            className={[
              'hidden md:inline-flex neo-btn text-[11px] py-1 px-2.5',
              shellMode === 'analytics' &&
              !location.pathname.startsWith('/admin') &&
              !location.pathname.startsWith('/settings')
                ? 'is-active'
                : '',
            ].join(' ')}
            title="Quality Measures, Bundles, Surveillance, Cohorts, Data Quality & Coding"
          >
            <BarChart3 size={12} aria-hidden="true" />
            <span>Analytics</span>
          </button>

          <WsIndicator />

          {/* Single Global Abby 2.0 Co-Pilot Trigger (Every Page: Clinician + Admin) */}
          <button
            type="button"
            onClick={toggleAbbyDrawerOpen}
            className={['neo-btn py-1 px-2.5 text-[11px]', abbyDrawerOpen ? 'is-active' : ''].join(' ')}
            aria-label="Open Abby AI Assistant"
            title="Ask Abby AI — Full Context Co-Pilot (Shortcut: G)"
          >
            <Sparkles size={12} strokeWidth={1.8} className="text-info" aria-hidden="true" />
            <span className="hidden sm:inline font-semibold">Abby AI</span>
            <span className="neo-kbd hidden lg:inline-flex">G</span>
          </button>

          {/* Dual-Mode Obsidian / Daylight Ceramic Toggle (L) */}
          <button
            type="button"
            onClick={toggleTheme}
            className="neo-btn py-1 px-2 text-[11px]"
            aria-label={
              resolvedTheme === 'dark'
                ? 'Switch to Daylight Ceramic Light theme'
                : 'Switch to Dark Obsidian theme'
            }
            title="Switch Dark Obsidian / Daylight Ceramic Light (Shortcut: L)"
          >
            {resolvedTheme === 'dark' ? (
              <Sun size={13} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              <Moon size={13} strokeWidth={1.7} aria-hidden="true" />
            )}
            <span className="neo-kbd hidden lg:inline-flex">L</span>
          </button>

          {/* Non-Interruptive Clinical Alert Slide-Over Trigger */}
          <button
            type="button"
            onClick={toggleAlertDrawerOpen}
            className="relative neo-btn p-1.5"
            aria-label={unreadCount > 0 ? `View ${unreadCount} unread alerts` : 'View alerts'}
            title="Active Clinical Alerts"
          >
            <Bell size={13} strokeWidth={1.7} aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-crimson text-white font-data text-[9px] font-bold tabular-nums flex items-center justify-center leading-none"
                aria-hidden="true"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════════════════
          MAIN WORKSPACE FRAME: PRIORITY LEFT RAIL + FOCUSED CLINICAL CANVAS
          ══════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-1 min-h-0 overflow-hidden gap-2">
        <ClinicalNavRail
          mode={shellMode}
          adminBadges={adminSummary?.data?.badges}
          onRequestLogout={() => setConfirmLogout(true)}
        />

        <main
          className="flex-1 overflow-y-auto scrollbar-thin focus:outline-none min-w-0 pr-0.5"
          id="main-content"
          tabIndex={-1}
        >
          <div className="max-w-[1920px] mx-auto h-full">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Non-interruptive Alert Slide-Over */}
      <AlertSlideOver />

      {/* Global Context-Aware Abby 2.0 Co-Pilot Drawer */}
      {abbyDrawerOpen && (
        <aside
          aria-label="Ask Abby AI Clinical Co-Pilot"
          className={[
            'fixed inset-y-0 right-0 z-[100000] w-full bg-s0/95 backdrop-blur-xl border-l border-edge/50 shadow-2xl flex flex-col transition-all',
            abbyDocked ? 'max-w-2xl' : 'max-w-lg',
          ].join(' ')}
        >
          <AbbyPanel onClose={() => setAbbyDrawerOpen(false)} />
        </aside>
      )}

      {/* Protected Logout Confirmation Modal */}
      <ConfirmModal
        open={confirmLogout}
        title="Sign out?"
        body="You will be redirected to the login screen."
        confirmLabel="Sign out"
        confirmVariant="danger"
        onConfirm={handleLogout}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
