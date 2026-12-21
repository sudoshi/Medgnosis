// =============================================================================
// Medgnosis × Aetheris — Priority-Ordered Left Clinical Navigation Rail
// Ultra-narrow (184px expanded / 52px collapsed via `[`), strictly ordered
// Critical Safety Top -> Guidelines Mid -> Operational Context Bottom.
// Adapts automatically across Tier 1 (Panel), Tier 2 (Patient), and Analytics.
// =============================================================================

import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BadgeDollarSign,
  BarChart3,
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileSearch,
  FlaskConical,
  HeartPulse,
  Layers,
  ListChecks,
  LogOut,
  Pill,
  Repeat,
  ScanSearch,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Users,
  UsersRound,
  Zap,
} from 'lucide-react';
import type { ElementType } from 'react';
import {
  useCockpitStore,
  type PanelSectionId,
  type PatientSectionId,
} from '../../stores/cockpit.js';
import { useAuthStore } from '../../stores/auth.js';
import { useAdminUiStore } from '../../stores/adminUi.js';
import { ADMIN_NAV_BANDS, ADMIN_NAV_ITEMS } from '../../pages/admin/navRegistry.js';
import type { AdminCommandSummary } from '../../pages/admin/types/command.js';

export type ShellMode = 'panel' | 'patient' | 'analytics' | 'admin';

interface RailSectionItem {
  id: string;
  label: string;
  icon: ElementType;
  badge?: string;
  badgeTone?: 'critical' | 'caution' | 'optimal' | 'info' | 'nominal';
  tone?: 'critical' | 'optimal' | 'info';
  tooltip: string;
  to?: string;
  end?: boolean;
}

interface RailBand {
  label: string;
  tone: 'band-critical' | 'band-high' | 'band-context';
  items: RailSectionItem[];
}

interface ClinicalNavRailProps {
  mode: ShellMode;
  adminBadges?: AdminCommandSummary['badges'];
  onRequestLogout: () => void;
}

export function ClinicalNavRail({ mode, adminBadges, onRequestLogout }: ClinicalNavRailProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin, isSuperAdmin } = useAuthStore();
  const personaLens = useAdminUiStore((s) => s.personaLens);
  const {
    railCollapsed,
    toggleRailCollapsed,
    panelSection,
    setPanelSection,
    patientSection,
    setPatientSection,
    autoHoverMorph,
    toggleAutoHoverMorph,
    compareAllLocked,
    toggleCompareAllLocked,
    toggleDrawerOpen,
    badges,
    stagedProtocols,
    activePatientId,
    patientMemory,
  } = useCockpitStore();

  const currentPatientMem = activePatientId ? patientMemory[activePatientId] : undefined;
  const stagedPatientCount = currentPatientMem
    ? currentPatientMem.activeInterventions.length +
      currentPatientMem.stagedConditions.length +
      currentPatientMem.stagedPrevention.length
    : 0;

  // ── Build priority-ordered bands per mode ─────────────────────────────────
  let eyebrow = 'WORKSPACE';
  let bands: RailBand[] = [];

  if (mode === 'panel') {
    eyebrow = 'PANEL PRIORITY';
    bands = [
      {
        label: 'Immediate Action',
        tone: 'band-critical',
        items: [
          {
            id: 'pop-command',
            label: 'Command',
            icon: Compass,
            badge: 'LIVE',
            badgeTone: 'info',
            tone: 'info',
            tooltip: 'Actionable Command Overview: Harm Clusters, Leverage Matrix & Queue',
          },
          {
            id: 'pop-safety',
            label: 'Safety Hazards',
            icon: AlertTriangle,
            badge: badges.openHarms > 0 ? String(badges.openHarms) : undefined,
            badgeTone: badges.openHarms > 0 ? 'critical' : 'optimal',
            tone: 'critical',
            tooltip: 'Active Iatrogenic, Open-Loop & Red-Flag Safety Clusters',
          },
          {
            id: 'pop-huddle',
            label: "Today's Huddle",
            icon: CalendarClock,
            badge:
              badges.todayTotal > 0
                ? `${badges.todayHighLeverage}/${badges.todayTotal}`
                : undefined,
            badgeTone: 'info',
            tone: 'info',
            tooltip: "Today's Pre-Visit Huddle & AMP T-14 preparation ranked by Leverage",
          },
        ],
      },
      {
        label: 'De-Obfuscation',
        tone: 'band-high',
        items: [
          {
            id: 'pop-deob',
            label: 'Chart Truth',
            icon: ScanSearch,
            badge: badges.unlistedPanelCount > 0 ? String(badges.unlistedPanelCount) : undefined,
            badgeTone: badges.unlistedPanelCount > 0 ? 'critical' : 'optimal',
            tone: 'critical',
            tooltip: 'Chart Truth vs. Clinical Reality — unlisted chronic conditions',
          },
          {
            id: 'pop-prevention',
            label: 'Care Pillars',
            icon: Layers,
            badge: badges.specificCoveragePct > 0 ? `${badges.specificCoveragePct}%` : undefined,
            badgeTone: badges.specificCoveragePct >= 70 ? 'optimal' : 'caution',
            tone: 'info',
            tooltip: 'Dual-Ring General Prevention & Chronic Disease-Modifying Pillars',
          },
        ],
      },
      {
        label: 'Outreach & Context',
        tone: 'band-context',
        items: [
          {
            id: 'pop-outreach',
            label: 'Team Delegation',
            icon: Repeat,
            badge:
              stagedProtocols.length > 0
                ? String(stagedProtocols.length)
                : badges.activeProtocolCount > 0
                  ? String(badges.activeProtocolCount)
                  : undefined,
            badgeTone: stagedProtocols.length > 0 ? 'optimal' : 'nominal',
            tone: 'optimal',
            tooltip: 'Async deteriorators, AMP ROI, Auto-Orders & MTM PharmD delegation',
          },
          {
            id: 'pop-vbc',
            label: 'Stars & RAF',
            icon: BadgeDollarSign,
            badge: badges.projectedStars > 0 ? `${badges.projectedStars.toFixed(1)}★` : undefined,
            badgeTone: badges.projectedStars >= 4.4 ? 'optimal' : 'nominal',
            tone: 'info',
            tooltip: 'Value-Based Quality Stars, HCC Capture & E&M Distribution',
          },
        ],
      },
    ];
  } else if (mode === 'patient') {
    eyebrow = 'PATIENT PRIORITY';
    bands = [
      {
        label: 'Immediate Risks',
        tone: 'band-critical',
        items: [
          {
            id: 'pt-overview',
            label: 'Synthesis',
            icon: Compass,
            badge: '360°',
            badgeTone: 'info',
            tone: 'info',
            tooltip: 'Unified Clinical Synthesis Overview',
          },
          {
            id: 'pt-deob',
            label: 'Unlisted & Safety',
            icon: AlertTriangle,
            badge:
              badges.patientUnlistedCount + badges.patientHazardCount > 0
                ? String(badges.patientUnlistedCount + badges.patientHazardCount)
                : undefined,
            badgeTone:
              badges.patientUnlistedCount + badges.patientHazardCount > 0
                ? 'critical'
                : 'optimal',
            tone: 'critical',
            tooltip: 'EHR Problem List vs. Evidence-Detected Unlisted Conditions & Harms',
          },
          {
            id: 'pt-labs',
            label: 'Organ Labs',
            icon: FlaskConical,
            badge: '2×2',
            badgeTone: 'info',
            tone: 'info',
            tooltip: 'Zero-Click Hover-Morphing 2×2 Organ Lab Workbench & Flowsheet',
          },
        ],
      },
      {
        label: 'Prognosis & Care',
        tone: 'band-high',
        items: [
          {
            id: 'pt-simulator',
            label: 'What-If Sim',
            icon: SlidersHorizontal,
            badge: stagedPatientCount > 0 ? String(stagedPatientCount) : undefined,
            badgeTone: stagedPatientCount > 0 ? 'optimal' : 'nominal',
            tone: 'optimal',
            tooltip: 'Live What-If Therapy Simulator (CKM risk estimate, KDIGO, FIB-4)',
          },
          {
            id: 'pt-prevention',
            label: 'Prevention',
            icon: HeartPulse,
            badge: badges.patientPreventionGaps > 0 ? String(badges.patientPreventionGaps) : undefined,
            badgeTone: badges.patientPreventionGaps > 0 ? 'caution' : 'optimal',
            tone: 'info',
            tooltip: 'General USPSTF/ACIP & Specific Disease-Modifying Prevention Radar',
          },
        ],
      },
      {
        label: 'Background Record',
        tone: 'band-context',
        items: [
          {
            id: 'pt-meds',
            label: 'Meds & Safety',
            icon: Pill,
            badge: badges.patientMedCount > 0 ? String(badges.patientMedCount) : undefined,
            badgeTone: 'nominal',
            tone: 'info',
            tooltip: 'Active Medications, PBM Dispenses, Allergies & Drug-Organ Toxicity',
          },
          {
            id: 'pt-context',
            label: 'Context & Notes',
            icon: FileSearch,
            tooltip: 'Longitudinal Vitals, Progress Notes Summary, Outside Reports & History',
          },
        ],
      },
    ];
  } else if (mode === 'admin') {
    eyebrow = personaLens === 'all' ? 'ADMIN CONSOLE' : `ADMIN · ${personaLens.toUpperCase()}`;
    bands = ADMIN_NAV_BANDS.map((band) => {
      const bandItems = ADMIN_NAV_ITEMS.filter((item) => {
        if (item.pillar !== band.id) return false;
        if (item.superAdminOnly && !isSuperAdmin()) return false;
        if (personaLens !== 'all' && !item.personas.includes(personaLens)) return false;
        return true;
      }).map<RailSectionItem>((item) => {
        const rawCount = item.badgeKey && adminBadges ? adminBadges[item.badgeKey] : 0;
        const badgeTone: RailSectionItem['badgeTone'] =
          rawCount > 0
            ? item.tone === 'critical'
              ? 'critical'
              : item.tone === 'optimal'
                ? 'caution'
                : 'caution'
            : undefined;
        return {
          id: `admin-${item.id}`,
          to: item.path,
          end: item.path === '/admin',
          label: item.shortLabel,
          icon: item.icon,
          badge: rawCount > 0 ? String(rawCount) : undefined,
          badgeTone,
          tone: item.tone,
          tooltip: `${item.label} — ${item.description}`,
        };
      });
      return {
        label: band.label,
        tone: band.tone,
        items: bandItems,
      };
    }).filter((band) => band.items.length > 0);
  } else {
    eyebrow = 'ANALYTICS & OPS';
    bands = [
      {
        label: 'Safety & Acute',
        tone: 'band-critical',
        items: [
          { id: 'nav-alerts', to: '/alerts', label: 'Alerts', icon: Bell, tooltip: 'Real-time clinical alert feed' },
          { id: 'nav-surveillance', to: '/surveillance', label: 'Surveillance', icon: Activity, tooltip: 'Acute MEWS/NEWS2 & Glucometrics surveillance' },
          { id: 'nav-loops', to: '/close-the-loop', label: 'Close the Loop', icon: Repeat, tooltip: 'Open abnormal results & CHA₂DS₂-VASc closure' },
        ],
      },
      {
        label: 'Quality & Cohorts',
        tone: 'band-high',
        items: [
          { id: 'nav-measures', to: '/measures', label: 'Measures', icon: BarChart3, tooltip: 'eCQM / Quality measure catalog & performance' },
          { id: 'nav-bundles', to: '/bundles', label: 'Bundles', icon: Layers, tooltip: '45 Disease care-gap bundles' },
          { id: 'nav-care-lists', to: '/care-lists', label: 'Care Lists', icon: ListChecks, tooltip: 'Bundle-grouped care-gap worklists & batch orders' },
          { id: 'nav-finder', to: '/population-finder', label: 'Pop Finder', icon: ScanSearch, tooltip: 'Unlabeled CKD & obesity de-obfuscation queue' },
          { id: 'nav-anticipatory', to: '/anticipatory', label: 'Anticipatory', icon: CalendarClock, tooltip: 'AMP T-14 outreach, Auto-Orders & MTM referrals' },
        ],
      },
      {
        label: 'Directory & VBC',
        tone: 'band-context',
        items: [
          { id: 'nav-patients', to: '/patients', end: true, label: 'Patients', icon: Users, tooltip: 'Full 1M-patient Solr directory & search' },
          { id: 'nav-cohorts', to: '/cohorts', label: 'Cohorts', icon: UsersRound, tooltip: 'Specialist-to-PCP closed-loop cohort manager' },
          { id: 'nav-dq', to: '/data-quality', label: 'Data Quality', icon: ShieldAlert, tooltip: "Five-tests feed board & rogues' gallery" },
          { id: 'nav-coding', to: '/coding', label: 'Coding & HCC', icon: BadgeDollarSign, tooltip: 'HCC capture, E&M shift & recognition gaps' },
        ],
      },
    ];
  }

  const initials = user
    ? `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase()
    : '?';
  const fullName = user ? `${user.first_name} ${user.last_name}`.trim() : '';

  return (
    <aside
      className={[
        'left-nav-rail scrollbar-thin',
        railCollapsed ? 'w-[56px]' : 'w-[198px]',
      ].join(' ')}
      aria-label="Clinical Priority Navigation"
    >
      {/* Sleek Rail Mode Strip + Collapse Toggle */}
      <div className="flex items-center justify-between gap-1 px-1 pb-1.5 border-b border-edge/25">
        {!railCollapsed && (
          <span className="text-[9px] font-extrabold tracking-[0.09em] uppercase text-info truncate">
            {eyebrow}
          </span>
        )}
        <button
          type="button"
          onClick={toggleRailCollapsed}
          title={railCollapsed ? 'Expand navigation rail ([)' : 'Collapse navigation rail ([)'}
          aria-label={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          className="neo-btn px-1.5 py-0.5 justify-center flex-shrink-0"
        >
          {railCollapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
        </button>
      </div>

      {/* Priority Bands */}
      <nav
        className={`flex-1 overflow-y-auto scrollbar-hidden ${mode === 'admin' ? 'space-y-1.5' : 'space-y-2.5'}`}
        aria-label="Main navigation"
      >
        {bands.map((band) => (
          <div key={band.label} className={mode === 'admin' ? 'space-y-0' : 'space-y-0.5'}>
            {!railCollapsed && (
              <div className={`rail-band-label ${band.tone} ${mode === 'admin' ? '!py-0.5 !text-[8.5px]' : ''}`}>
                {band.label}
              </div>
            )}
            {band.items.map((item) => {
              const Icon = item.icon;
              if (item.to) {
                return (
                  <NavLink
                    key={item.id}
                    to={item.to}
                    end={item.end}
                    title={item.tooltip}
                    className={({ isActive }) =>
                      [
                        'rail-item',
                        mode === 'admin' ? '!py-1 !min-h-[26px] !text-[11px]' : '',
                        isActive ? 'is-active' : '',
                        item.tone ? `tone-${item.tone}` : '',
                        railCollapsed ? 'justify-center px-1' : '',
                      ].join(' ')
                    }
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="rail-icon">
                        <Icon size={13} strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      {!railCollapsed && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>
                    {!railCollapsed && item.badge && (
                      <span className={`rail-badge ${item.badgeTone ?? ''}`}>{item.badge}</span>
                    )}
                  </NavLink>
                );
              }

              const isActive =
                mode === 'panel'
                  ? panelSection === item.id
                  : patientSection === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.tooltip}
                  onClick={() => {
                    if (mode === 'panel') {
                      setPanelSection(item.id as PanelSectionId);
                      if (location.pathname !== '/dashboard') navigate('/dashboard');
                    } else {
                      setPatientSection(item.id as PatientSectionId);
                    }
                  }}
                  className={[
                    'rail-item',
                    isActive ? 'is-active' : '',
                    item.tone ? `tone-${item.tone}` : '',
                    railCollapsed ? 'justify-center px-1' : '',
                  ].join(' ')}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="rail-icon">
                      <Icon size={13} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    {!railCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!railCollapsed && item.badge && (
                    <span className={`rail-badge ${item.badgeTone ?? ''}`}>{item.badge}</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Docked Global Cockpit Controls (Bottom of Left Rail per Aetheris HFE) */}
      {mode === 'patient' && (
        <div className="pt-2 border-t border-edge/30 space-y-1.5">
          {!railCollapsed && (
            <div className="rail-band-label">COCKPIT CONTROLS</div>
          )}
          <button
            type="button"
            onClick={toggleAutoHoverMorph}
            title="Toggle Zero-Click Hover Aggregation (A)"
            className={[
              'neo-btn w-full justify-between px-2 py-1 text-[10.5px]',
              autoHoverMorph ? 'is-active' : '',
              railCollapsed ? 'justify-center px-1' : '',
            ].join(' ')}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Zap size={11} aria-hidden="true" />
              {!railCollapsed && <span>Hover-Agg: {autoHoverMorph ? 'ON' : 'OFF'}</span>}
            </span>
            {!railCollapsed && <span className="neo-kbd">A</span>}
          </button>

          <button
            type="button"
            onClick={toggleCompareAllLocked}
            title="Compare all 4 organ clusters simultaneously"
            className={[
              'neo-btn w-full justify-start px-2 py-1 text-[10.5px]',
              compareAllLocked ? 'is-active' : '',
              railCollapsed ? 'justify-center px-1' : '',
            ].join(' ')}
          >
            <Layers size={11} aria-hidden="true" />
            {!railCollapsed && <span className="truncate">Compare All</span>}
          </button>

          <button
            type="button"
            onClick={toggleDrawerOpen}
            title="Open Clinical To-Do & EHR Staging Drawer (S)"
            className={[
              'neo-btn neo-btn-optimal w-full justify-between px-2 py-1 text-[10.5px]',
              railCollapsed ? 'justify-center px-1' : '',
            ].join(' ')}
          >
            <span className="truncate">
              {railCollapsed ? '✓' : `To-Do (${stagedPatientCount})`}
            </span>
            {!railCollapsed && <span className="neo-kbd">S</span>}
          </button>
        </div>
      )}

      {mode === 'panel' && (
        <div className="pt-2 border-t border-edge/30 space-y-1.5">
          {!railCollapsed && (
            <div className="rail-band-label">PANEL ACTIONS</div>
          )}
          <button
            type="button"
            onClick={toggleDrawerOpen}
            title="Open Care-Team Delegation To-Do Drawer (S)"
            className={[
              'neo-btn neo-btn-optimal w-full justify-between px-2 py-1 text-[10.5px]',
              railCollapsed ? 'justify-center px-1' : '',
            ].join(' ')}
          >
            <span className="truncate">
              {railCollapsed ? '✓' : `Delegation (${stagedProtocols.length})`}
            </span>
            {!railCollapsed && <span className="neo-kbd">S</span>}
          </button>
        </div>
      )}

      {/* Operations Footer: Admin (role-gated, hidden when already in Admin Console), Settings, Sign Out & User */}
      <div className={`${mode === 'admin' ? 'pt-1.5' : 'pt-2'} border-t border-edge/30 space-y-0.5 flex-shrink-0`}>
        {isAdmin() && mode !== 'admin' && (
          <NavLink
            to="/admin"
            end
            title="Admin"
            className={({ isActive }) =>
              [
                'rail-item',
                isActive ? 'is-active' : '',
                railCollapsed ? 'justify-center px-1' : '',
              ].join(' ')
            }
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="rail-icon">
                <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
              </span>
              {!railCollapsed && <span className="truncate">Admin</span>}
            </span>
          </NavLink>
        )}

        <NavLink
          to="/settings"
          end
          title="Settings"
          className={({ isActive }) =>
            [
              'rail-item',
              isActive ? 'is-active' : '',
              railCollapsed ? 'justify-center px-1' : '',
            ].join(' ')
          }
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="rail-icon">
              <Settings size={13} strokeWidth={1.8} aria-hidden="true" />
            </span>
            {!railCollapsed && <span className="truncate">Settings</span>}
          </span>
        </NavLink>

        <button
          type="button"
          onClick={onRequestLogout}
          title="Sign out"
          className={[
            'rail-item',
            railCollapsed ? 'justify-center px-1' : '',
          ].join(' ')}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="rail-icon">
              <LogOut size={13} strokeWidth={1.8} aria-hidden="true" />
            </span>
            {!railCollapsed && <span className="truncate">Sign out</span>}
          </span>
        </button>

        {!railCollapsed && (
          <div className="flex items-center gap-2 px-1.5 pt-2 mt-1 border-t border-edge/25">
            <div
              className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-teal/15 text-[10px] font-bold text-teal border border-teal/30"
              aria-label={fullName}
            >
              {initials || <UserRound size={12} />}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-bright truncate leading-tight">
                {fullName || 'Clinician'}
              </p>
              <p className="text-[9.5px] text-ghost truncate capitalize leading-tight">
                {(user as { role?: string } | null)?.role ?? 'Clinician'}
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
