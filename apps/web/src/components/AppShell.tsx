// =============================================================================
// Medgnosis × Aetheris — Unified Two-Tier Clinical App Shell
// Persistent Top Command Bar (Medgnosis Brand + Two-Tier Switcher + Workspace
// Switcher + Silent FHIR Status + Obsidian/Ceramic Toggle + Live Alerts) +
// Priority-Ordered Left Navigation Rail + Main Clinical Canvas.
// =============================================================================

import { useEffect, useState } from 'react';
import { Outlet, Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Moon,
  Search,
  Sparkles,
  Sun,
  WifiOff,
  BarChart3,
  Compass,
} from 'lucide-react';
import { useAuthStore } from '../stores/auth.js';
import { useUiStore } from '../stores/ui.js';
import { useWsStore } from '../stores/ws.js';
import { useThemeStore } from '../stores/theme.js';
import { useCockpitStore } from '../stores/cockpit.js';
import { useAbbyStore } from '../stores/abby.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';
import { ClinicalNavRail, type ShellMode } from './cockpit/ClinicalNavRail.js';
import { AlertSlideOver } from './cockpit/AlertSlideOver.js';
import { AbbyPanel } from './abby/AbbyPanel.js';

function WsIndicator() {
  const status = useWsStore((s) => s.status);
  const label =
    status === 'connected'
      ? 'Real-time: Connected'
      : status === 'reconnecting'
        ? 'Real-time: Reconnecting'
        : 'Real-time: Offline';

  if (status === 'connected') {
    return (
      <div className="hidden lg:flex items-center gap-1.5" title={label} aria-label={label}>
        <span className="beacon optimal pulse" aria-hidden="true" />
        <span className="text-[11px] font-data text-dim">Live</span>
      </div>
    );
  }

  if (status === 'reconnecting') {
    return (
      <div className="hidden lg:flex items-center gap-1.5" title={label} aria-label={label}>
        <span className="beacon caution" aria-hidden="true" />
        <span className="text-[11px] font-data text-amber">Syncing</span>
      </div>
    );
  }

  return (
    <div className="hidden lg:flex items-center gap-1.5" title={label} aria-label={label}>
      <WifiOff size={12} strokeWidth={1.6} className="text-ghost" aria-hidden="true" />
      <span className="text-[11px] font-data text-ghost">Offline</span>
    </div>
  );
}

const PATIENT_COCKPIT_RE = /^\/patients\/([^/]+)$/;

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { patientId } = useParams();
  const { clearAuth, isAdmin } = useAuthStore();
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

  // Determine current shell mode from route
  const isPanelRoute = location.pathname === '/dashboard' || location.pathname === '/';
  const isPatientRoute = PATIENT_COCKPIT_RE.test(location.pathname);
  const shellMode: ShellMode = isPanelRoute
    ? 'panel'
    : isPatientRoute
      ? 'patient'
      : 'analytics';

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
        'flex flex-col h-screen aetheris-canvas overflow-hidden p-2.5 gap-2.5',
        hasBottomStagingDock ? 'pb-[66px]' : '',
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

          {/* Workspace Mode Switcher: Cockpit vs Analytics/Quality vs Admin */}
          <div className="hidden xl:inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate('/measures')}
              className={[
                'neo-btn text-[11px] py-1 px-2.5',
                shellMode === 'analytics' &&
                !location.pathname.startsWith('/admin') &&
                !location.pathname.startsWith('/settings')
                  ? 'is-active'
                  : '',
              ].join(' ')}
              title="Quality Measures, Bundles, Surveillance, Cohorts, Data Quality & Coding"
            >
              <BarChart3 size={12} aria-hidden="true" />
              <span>Analytics Suite</span>
            </button>

            {shellMode === 'analytics' && (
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

        {/* Right: Command Search + Silent FHIR Pill + WS Live + Theme + Alerts */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={toggleSearch}
            className="neo-well flex items-center gap-2 h-8 px-2.5 text-left text-dim hover:text-bright hover:border-edge/70 transition-colors cursor-text w-40 md:w-56"
            aria-label="Search patients"
            aria-haspopup="dialog"
          >
            <Search size={13} strokeWidth={1.6} className="flex-shrink-0 text-ghost" aria-hidden="true" />
            <span className="flex-1 text-xs truncate">Search patients…</span>
            <span className="neo-kbd hidden sm:inline-flex">⌘K</span>
          </button>

          <span
            className="fhir-silent-pill hidden 2xl:inline-flex"
            title="Connected transparently to Host EHR & EDW via FHIR R4"
          >
            <span className="beacon optimal" aria-hidden="true" />
            <span>EHR Sync · FHIR R4</span>
          </span>

          <WsIndicator />

          {/* Global Abby 2.0 Co-Pilot Trigger (Every Page: Clinician + Admin) */}
          <button
            type="button"
            onClick={toggleAbbyDrawerOpen}
            className={['neo-btn py-1 px-2.5 text-[11px]', abbyDrawerOpen ? 'is-active' : ''].join(' ')}
            aria-label="Open Abby AI Assistant"
            title="Ask Abby AI — Full Context Co-Pilot (Shortcut: G)"
          >
            <Sparkles size={13} strokeWidth={1.8} className="text-info" aria-hidden="true" />
            <span className="hidden sm:inline font-semibold">Abby AI</span>
            <span className="neo-kbd hidden lg:inline-flex">G</span>
          </button>

          {/* Dual-Mode Obsidian / Daylight Ceramic Alabaster Toggle (L) */}
          <button
            type="button"
            onClick={toggleTheme}
            className="neo-btn py-1 px-2.5 text-[11px]"
            aria-label={
              resolvedTheme === 'dark'
                ? 'Switch to Daylight Ceramic Light theme'
                : 'Switch to Dark Obsidian theme'
            }
            title="Switch Dark Obsidian / Daylight Ceramic Alabaster (Shortcut: L)"
          >
            {resolvedTheme === 'dark' ? (
              <>
                <Sun size={13} strokeWidth={1.7} aria-hidden="true" />
                <span className="hidden md:inline">Ceramic Light</span>
              </>
            ) : (
              <>
                <Moon size={13} strokeWidth={1.7} aria-hidden="true" />
                <span className="hidden md:inline">Dark Obsidian</span>
              </>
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
            <Bell size={14} strokeWidth={1.7} aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-crimson text-white font-data text-[9.5px] font-bold tabular-nums flex items-center justify-center leading-none"
                aria-hidden="true"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {isAdmin() && location.pathname !== '/admin' && (
            <Link
              to="/admin"
              className="hidden sm:inline-flex neo-btn py-1 px-2.5 text-[11px]"
              title="System Administration"
            >
              Admin
            </Link>
          )}
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════════════════
          MAIN WORKSPACE FRAME: PRIORITY LEFT RAIL + FOCUSED CLINICAL CANVAS
          ══════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-1 min-h-0 overflow-hidden gap-2.5">
        <ClinicalNavRail
          mode={shellMode}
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
