// =============================================================================
// Medgnosis Admin Console — Persistent Environment, Authority & Truth Header
// Left-justified Persona Lens toggle + active screen title; far-right status &
// environment isolation alert pills (IEC 62366-1 / NISTIR 7804).
// =============================================================================

import { ShieldCheck, Globe2, Activity, Lock } from 'lucide-react';
import { useAuthStore } from '../../../stores/auth.js';
import { useAdminUiStore } from '../../../stores/adminUi.js';
import { useAdminCommandSummary } from '../../../hooks/useAdminCommandSummary.js';
import type { AdminNavItem, AdminPersonaLens } from '../navRegistry.js';

const PERSONA_OPTIONS: ReadonlyArray<{ id: AdminPersonaLens; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'clinical', label: 'Clinical' },
  { id: 'platform', label: 'Platform' },
  { id: 'security', label: 'Security' },
];

export function AdminSafetyHeader({ activeItem }: { activeItem: AdminNavItem }) {
  const { user, isSuperAdmin } = useAuthStore();
  const { personaLens, setPersonaLens } = useAdminUiStore();
  const { data } = useAdminCommandSummary();
  const summary = data?.data;

  const env = (summary?.environment ?? 'production').toLowerCase();
  const envTone =
    env === 'production' ? 'critical' : env === 'staging' ? 'caution' : 'info';
  const orgId =
    summary?.authorityScope.orgId ??
    ((user as { org_id?: number | null } | null)?.org_id ?? null);
  const measureEval = summary?.truthSignals.measureEvaluator ?? 'sql';
  const surveillanceMode = summary?.truthSignals.surveillanceMode ?? 'simulated';
  const baaSigned = summary?.truthSignals.cloudAiBaaSigned ?? false;

  const Icon = activeItem.icon;

  return (
    <div className="neo-surface px-3 py-1.5 flex items-center justify-between gap-2 min-w-0 overflow-hidden">
      {/* Left-Justified: Persona Lens Toggle + Active Module Title */}
      <div className="flex items-center gap-2.5 min-w-0 shrink">
        <div
          className="inline-flex items-center rounded-full bg-[var(--bg-well)] p-0.5 border border-edge/35 shrink-0"
          role="group"
          aria-label="Admin Persona Lens"
        >
          {PERSONA_OPTIONS.map((option) => {
            const active = personaLens === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPersonaLens(option.id)}
                className={[
                  'px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors whitespace-nowrap',
                  active
                    ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                    : 'text-dim hover:text-bright border border-transparent',
                ].join(' ')}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <span className="hidden md:inline text-edge/60 shrink-0" aria-hidden="true">|</span>

        <div className="flex items-center gap-1.5 min-w-0">
          <Icon size={13} className="text-info shrink-0" aria-hidden="true" />
          <h1 className="text-xs font-bold text-bright tracking-tight truncate">
            Admin Console · {activeItem.label}
          </h1>
        </div>
      </div>

      {/* Far Right: Operational Alert & Isolation Pills */}
      <div className="flex items-center justify-end gap-1.5 shrink-0 ml-auto flex-wrap">
        <span
          className="hidden 2xl:inline-flex sig-chip nominal text-[9px]"
          title="Authoritative quality-measure evaluation engine"
        >
          <Globe2 size={10} aria-hidden="true" />
          <span>Measures: {measureEval.toUpperCase()}</span>
        </span>

        <span
          className={`hidden xl:inline-flex sig-chip text-[9px] ${
            surveillanceMode === 'hl7v2' ? 'optimal' : 'caution'
          }`}
          title="Acute surveillance stream source mode"
        >
          <Activity size={10} aria-hidden="true" />
          <span>{surveillanceMode === 'hl7v2' ? 'HL7v2 Live' : 'Surveillance: Sim'}</span>
        </span>

        <span
          className={`hidden xl:inline-flex sig-chip text-[9px] ${baaSigned ? 'optimal' : 'nominal'}`}
          title="Cloud PHI AI BAA status"
        >
          <Lock size={10} aria-hidden="true" />
          <span>PHI: {baaSigned ? 'BAA Signed' : 'Local'}</span>
        </span>

        <span
          className={`sig-chip text-[9.5px] ${isSuperAdmin() ? 'caution' : 'info'}`}
          title={
            isSuperAdmin()
              ? 'Global Super Admin authority across all organizations'
              : 'Organization-scoped Admin authority'
          }
        >
          <ShieldCheck size={10} aria-hidden="true" />
          <span>
            {isSuperAdmin()
              ? 'Global Super Admin'
              : orgId !== null
                ? `Org #${orgId} Admin`
                : 'Admin'}
          </span>
        </span>

        <span
          className={`sig-chip text-[9.5px] ${envTone}`}
          title="Active deployment environment (IEC 62366-1 isolation banner)"
        >
          <span
            className={`beacon ${envTone === 'critical' ? 'critical' : envTone === 'caution' ? 'caution' : 'info'}`}
            aria-hidden="true"
          />
          <span>{env.toUpperCase()}</span>
        </span>
      </div>
    </div>
  );
}
