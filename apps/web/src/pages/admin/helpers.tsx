// =============================================================================
// Admin — Shared helpers & quiet-precision metric/status components
// =============================================================================

import {
  LayoutDashboard,
  Users,
  Globe,
  PlugZap,
  Database,
  ScrollText,
  KeyRound,
  KanbanSquare,
  ServerCog,
  Scale,
  Fingerprint,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowUpRight,
} from 'lucide-react';
import type { ElementType } from 'react';
import { Link } from 'react-router-dom';

// ─── Tab config ──────────────────────────────────────────────────────────────

export const ADMIN_TABS = [
  { id: 'dashboard',  label: 'Dashboard',          icon: LayoutDashboard },
  { id: 'users',      label: 'Users',              icon: Users           },
  { id: 'auth',       label: 'Auth Providers',     icon: KeyRound,       superAdminOnly: true },
  { id: 'health',     label: 'System Health',      icon: ServerCog       },
  { id: 'governance', label: 'Measure Governance', icon: Scale           },
  { id: 'identity',   label: 'Identity Review',    icon: Fingerprint     },
  { id: 'fhir',       label: 'FHIR Endpoints',     icon: Globe           },
  { id: 'ehr',        label: 'EHR Integrations',   icon: PlugZap         },
  { id: 'etl',        label: 'ETL & Database',     icon: Database        },
  { id: 'audit',      label: 'Audit Log',          icon: ScrollText      },
  { id: 'roadmap',    label: 'Roadmap',            icon: KanbanSquare    },
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number]['id'];

// ─── Small helpers ───────────────────────────────────────────────────────────

export function fmtDate(s: string | null) {
  if (!s) return '\u2014';
  return new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function fmtDateTime(s: string | null) {
  if (!s) return '\u2014';
  return new Date(s).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// ─── MetricCard ──────────────────────────────────────────────────────────────

export function MetricCard({ label, value, sub, color = 'teal', to }: {
  label: string;
  value: string | number | null;
  sub?: string;
  color?: 'teal' | 'amber' | 'crimson' | 'emerald';
  /** When set, the whole card becomes a link into the corresponding detail view. */
  to?: string;
}) {
  const colorMap: Record<string, string> = {
    teal:    'text-[var(--primary)]',
    amber:   'text-amber',
    crimson: 'text-crimson',
    emerald: 'text-emerald',
  };
  const body = (
    <>
      <p className="text-[9.5px] font-extrabold text-dim uppercase tracking-[0.08em] mb-0.5 truncate">{label}</p>
      <p className={`font-data text-lg font-extrabold tabular-nums leading-tight ${colorMap[color]}`}>
        {value === null ? '...' : typeof value === 'number' ? value.toLocaleString() : value}
      </p>
      {sub && <p className="text-[10px] text-ghost mt-0.5 truncate" title={sub}>{sub}</p>}
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="neo-surface px-3 py-2 group relative block hover:border-info/45 transition-colors duration-100 min-w-0"
      >
        {body}
        <ArrowUpRight
          size={12}
          strokeWidth={2}
          className="absolute top-2 right-2 text-ghost opacity-0 group-hover:opacity-100 group-hover:text-info transition-all duration-100"
          aria-hidden="true"
        />
      </Link>
    );
  }

  return <div className="neo-surface px-3 py-2 min-w-0">{body}</div>;
}

// ─── RoleBadge ───────────────────────────────────────────────────────────────

export function RoleBadge({ role }: { role: string }) {
  const tone: Record<string, string> = {
    admin:             'info',
    super_admin:       'caution',
    provider:          'optimal',
    analyst:           'nominal',
    care_coordinator:  'info',
  };
  return (
    <span className={`sig-chip text-[9.5px] capitalize ${tone[role] ?? 'nominal'}`}>
      {role.replace(/_/g, ' ')}
    </span>
  );
}

// ─── StatusBadge ─────────────────────────────────────────────────────────────

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { icon: ElementType; cls: string }> = {
    connected:    { icon: CheckCircle2,  cls: 'text-emerald' },
    degraded:     { icon: AlertTriangle, cls: 'text-amber'   },
    disconnected: { icon: XCircle,       cls: 'text-ghost'   },
  };
  const entry = map[status] ?? map.disconnected;
  const Icon = entry.icon;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${entry.cls}`}>
      <Icon size={12} strokeWidth={2} />
      <span className="capitalize">{status}</span>
    </span>
  );
}
