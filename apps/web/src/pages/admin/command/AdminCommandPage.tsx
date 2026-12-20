// =============================================================================
// Medgnosis Admin Console — Exception-First Command Center (/admin)
// Answers in < 3 seconds: Is Medgnosis clinically safe, data-fresh, and
// operationally healthy right now — and what requires admin action?
// =============================================================================

import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAdminCommandSummary } from '../../../hooks/useAdminCommandSummary.js';
import { ADMIN_NAV_BANDS, ADMIN_NAV_ITEMS } from '../navRegistry.js';
import { fmtDateTime } from '../helpers.js';
import { QueryError } from '../../../components/QueryError.js';
import { Button } from '@/components/ui/button';

function statusTone(status: string): 'optimal' | 'caution' | 'critical' | 'nominal' {
  if (status === 'ok' || status === 'healthy') return 'optimal';
  if (status === 'blocked' || status === 'error' || status === 'critical') return 'critical';
  if (status === 'degraded' || status === 'warning') return 'caution';
  return 'nominal';
}

function statusLabel(status: string): string {
  if (status === 'ok' || status === 'healthy') return 'Healthy';
  if (status === 'blocked') return 'Blocked';
  if (status === 'error') return 'Error';
  if (status === 'degraded') return 'Degraded';
  if (status === 'disabled') return 'Disabled';
  return status;
}

export function AdminCommandPage() {
  const { data, isLoading, isError, isFetching, refetch } = useAdminCommandSummary();
  const summary = data?.data;

  const pillars = summary?.pillars ?? [];
  const exceptions = summary?.exceptions ?? [];
  const dataStores = summary?.dataStores ?? [];

  const criticalCount = exceptions.filter((e) => e.severity === 'critical').length;
  const warningCount = exceptions.filter((e) => e.severity === 'warning').length;

  return (
    <div className="space-y-4">
      {/* Top Executive Triage Banner */}
      <div className="neo-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
              criticalCount > 0
                ? 'bg-crimson/10 border-crimson/30 text-crimson'
                : warningCount > 0
                  ? 'bg-amber/10 border-amber/30 text-amber'
                  : 'bg-emerald/10 border-emerald/30 text-emerald'
            }`}
          >
            {criticalCount > 0 ? (
              <ShieldAlert size={18} strokeWidth={1.8} />
            ) : warningCount > 0 ? (
              <AlertTriangle size={18} strokeWidth={1.8} />
            ) : (
              <ShieldCheck size={18} strokeWidth={1.8} />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-bright">
              {isLoading
                ? 'Evaluating platform clinical & operational posture...'
                : criticalCount > 0
                  ? `${criticalCount} critical ${criticalCount === 1 ? 'exception requires' : 'exceptions require'} immediate attention`
                  : warningCount > 0
                    ? `Platform operational · ${warningCount} governance or sync ${warningCount === 1 ? 'advisory' : 'advisories'}`
                    : 'All clinical governance, data pipelines, and runtime services nominal'}
            </h2>
            <p className="text-[11px] text-dim mt-0.5">
              Exception-first oversight across Core Clinical, Technical &amp; Data Platform, and Monitoring &amp; Compliance
              {summary?.generatedAt && (
                <>
                  {' · '}
                  <span className="font-data text-ghost tabular-nums">
                    Updated {fmtDateTime(summary.generatedAt)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="gap-1.5"
        >
          <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </Button>
      </div>

      {isError && (
        <QueryError what="admin command telemetry" onRetry={() => void refetch()} />
      )}

      {/* 3-Pillar Health Strip */}
      {pillars.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {pillars.map((pillar) => {
            const tone = statusTone(pillar.status);
            const firstRoute =
              pillar.pillar === 'clinical'
                ? '/admin/clinical/measures'
                : pillar.pillar === 'platform'
                  ? '/admin/platform/warehouse'
                  : '/admin/ops/runtime';
            return (
              <Link
                key={pillar.pillar}
                to={firstRoute}
                className="neo-surface p-3.5 block hover:border-info/45 transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                    {pillar.label}
                  </span>
                  <span className={`sig-chip text-[9.5px] ${tone}`}>
                    {statusLabel(pillar.status)}
                    {pillar.issueCount > 0 ? ` · ${pillar.issueCount}` : ''}
                  </span>
                </div>
                <p className="text-xs font-semibold text-bright">{pillar.headline}</p>
                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-edge/20">
                  {pillar.metrics.slice(0, 3).map((m) => (
                    <div key={m.label}>
                      <div className="text-[9.5px] text-ghost truncate">{m.label}</div>
                      <div className="font-data text-xs font-bold text-bright tabular-nums">
                        {typeof m.value === 'number' ? m.value.toLocaleString() : m.value}
                      </div>
                    </div>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Main Split: Active Exceptions Queue (7 cols) + Standard vs Proprietary Store Vitality (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        {/* Prioritized Active Exceptions */}
        <section className="xl:col-span-7 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle size={13} className="text-amber" aria-hidden="true" />
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                Active Exceptions &amp; Required Actions
              </h3>
            </div>
            <span className="font-data text-[10px] text-ghost tabular-nums">
              {exceptions.length} active
            </span>
          </div>

          {isLoading ? (
            <div className="p-6 text-center text-xs text-ghost">Loading active exceptions...</div>
          ) : exceptions.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <CheckCircle2 size={22} className="mx-auto text-emerald" />
              <p className="text-xs font-semibold text-bright">No unresolved administrative exceptions</p>
              <p className="text-[11px] text-dim">
                Measures, EMPI stewardship, pipelines, and runtime workers are operating within guardrails.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-edge/15">
              {exceptions.map((ex) => (
                <div
                  key={ex.id}
                  className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)]/60 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`sig-chip text-[9px] ${
                          ex.severity === 'critical'
                            ? 'critical'
                            : ex.severity === 'warning'
                              ? 'caution'
                              : 'info'
                        }`}
                      >
                        {ex.severity}
                      </span>
                      <span className="sig-chip nominal text-[9px]">{ex.pillar}</span>
                      <span className="text-xs font-semibold text-bright">{ex.title}</span>
                    </div>
                    <p className="text-[11px] text-dim">{ex.detail}</p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {ex.metric && (
                      <span className="font-data text-xs font-bold text-bright tabular-nums">
                        {ex.metric}
                      </span>
                    )}
                    <Link
                      to={ex.targetPath}
                      className="neo-btn py-1 px-2.5 text-[10.5px] text-info"
                    >
                      <span>{ex.actionLabel}</span>
                      <ArrowRight size={11} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Standard Databases & Proprietary Data Models Vitality */}
        <section className="xl:col-span-5 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database size={13} className="text-info" aria-hidden="true" />
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                Standard &amp; Proprietary Data Stores
              </h3>
            </div>
            <span className="font-data text-[10px] text-ghost tabular-nums">
              {dataStores.length} monitored
            </span>
          </div>

          {isLoading ? (
            <div className="p-6 text-center text-xs text-ghost">Checking data store vitality...</div>
          ) : dataStores.length === 0 ? (
            <div className="p-6 text-center text-xs text-dim">Data store status unavailable.</div>
          ) : (
            <div className="divide-y divide-edge/15">
              {dataStores.map((store) => (
                <Link
                  key={store.key}
                  to={store.targetPath}
                  className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-bright truncate">
                        {store.name}
                      </span>
                      <span
                        className={`text-[9px] uppercase font-bold px-1.5 py-0.2 rounded ${
                          store.kind === 'standard'
                            ? 'bg-info/10 text-info'
                            : store.kind === 'proprietary'
                              ? 'bg-violet/10 text-violet'
                              : 'bg-s2 text-ghost'
                        }`}
                      >
                        {store.kind}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-dim truncate">{store.summary}</p>
                  </div>
                  <span className={`sig-chip text-[9px] shrink-0 ${statusTone(store.status)}`}>
                    {statusLabel(store.status)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Three-Pillar Module Directory (Quick Launch) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {ADMIN_NAV_BANDS.filter((b) => b.id !== 'command').map((band) => {
          const items = ADMIN_NAV_ITEMS.filter((i) => i.pillar === band.id);
          return (
            <div key={band.id} className="neo-surface p-0 overflow-hidden">
              <div className="px-3.5 py-2 border-b border-edge/25">
                <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                  {band.label}
                </h3>
                <p className="text-[10.5px] text-dim mt-0.5">{band.subtitle}</p>
              </div>
              <div className="divide-y divide-edge/15">
                {items.map((item) => {
                  const ItemIcon = item.icon;
                  const count = item.badgeKey && summary ? summary.badges[item.badgeKey] : 0;
                  return (
                    <Link
                      key={item.id}
                      to={item.path}
                      className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)]/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ItemIcon size={14} className="text-dim shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-bright truncate">
                            {item.label}
                          </div>
                          <div className="text-[10.5px] text-dim truncate">
                            {item.description}
                          </div>
                        </div>
                      </div>
                      {count > 0 ? (
                        <span className="sig-chip caution text-[9.5px] font-data tabular-nums shrink-0">
                          {count}
                        </span>
                      ) : (
                        <ArrowRight size={12} className="text-ghost shrink-0" aria-hidden="true" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* HFE Governance Footnote */}
      <div className="flex items-center gap-2 text-[10.5px] text-ghost px-1">
        <Sparkles size={11} className="text-info shrink-0" aria-hidden="true" />
        <span>
          Tip: Press <kbd className="neo-kbd">G</kbd> to query live Admin telemetry with Abby AI, or{' '}
          <kbd className="neo-kbd">L</kbd> to toggle Dark Obsidian / Daylight Ceramic mode.
        </span>
      </div>
    </div>
  );
}
