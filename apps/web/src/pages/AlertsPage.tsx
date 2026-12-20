// =============================================================================
// Medgnosis Web — Clinical Alerts (Phansalkar Tabular Triage Ledger)
// Real-time clinical alert feed applying CDS human factors:
//   - Tiered hazard matching (CRITICAL / HIGH / MEDIUM / INFO)
//   - Tabular 3-second scannability with progressive row expansion
//   - 1-click Patient Cockpit drill-down & Acknowledge without alert-fatigue prose
// =============================================================================

import { Fragment, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { api } from '../services/api.js';
import { relativeTime } from '../utils/time.js';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';

interface Alert {
  id: string;
  patient_id: number | null;
  alert_type: string;
  rule_key: string | null;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info' | string;
  title: string;
  body: string | null;
  acknowledged_at: string | null;
  auto_resolved: boolean;
  created_at: string;
}

const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

function severityTone(severity: string): 'critical' | 'caution' | 'info' | 'nominal' {
  if (severity === 'critical') return 'critical';
  if (severity === 'high' || severity === 'medium') return 'caution';
  if (severity === 'info') return 'info';
  return 'nominal';
}

export function AlertsPage() {
  const [filter, setFilter] = useState<'unread' | 'all' | 'acknowledged'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'high' | 'medium'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['alerts', filter],
    queryFn: () => {
      const params = new URLSearchParams({ per_page: '50' });
      if (filter === 'unread') params.set('acknowledged', 'false');
      if (filter === 'acknowledged') params.set('acknowledged', 'true');
      return api.get<Alert[]>(`/alerts?${params}`);
    },
    refetchInterval: 30_000,
  });

  const { mutate: acknowledge, variables: acknowledgingId } = useMutation({
    mutationFn: (id: string) => api.post(`/alerts/${id}/acknowledge`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['alerts', 'unread-count'] });
      toast.success('Alert acknowledged');
    },
    onError: () => {
      toast.error('Failed to acknowledge alert');
    },
  });

  const sortedAlerts = [...(data?.data ?? [])].sort((a, b) => {
    const aResolved = a.acknowledged_at || a.auto_resolved ? 1 : 0;
    const bResolved = b.acknowledged_at || b.auto_resolved ? 1 : 0;
    if (aResolved !== bResolved) return aResolved - bResolved;
    return (SEVERITY_RANK[a.severity] ?? 5) - (SEVERITY_RANK[b.severity] ?? 5);
  });

  const alerts = sortedAlerts.filter((a) =>
    severityFilter === 'all' ? true : a.severity === severityFilter,
  );

  const activeCount = sortedAlerts.filter((a) => !a.acknowledged_at && !a.auto_resolved).length;
  const criticalCount = sortedAlerts.filter((a) => a.severity === 'critical' && !a.acknowledged_at).length;

  return (
    <div className="space-y-3">
      {/* Compact 44px Header + Triage Filters */}
      <SuitePageHeader
        eyebrow="Real-Time Telemetry"
        title="Alerts"
        icon={<Bell size={14} strokeWidth={1.7} aria-hidden="true" />}
        liveDot
        badges={
          <>
            {criticalCount > 0 && (
              <span className="sig-chip critical font-data tabular-nums">
                {criticalCount} Critical
              </span>
            )}
            {activeCount > 0 && (
              <span className="sig-chip caution font-data tabular-nums">
                {activeCount} Active
              </span>
            )}
          </>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {/* Severity Filter Pills */}
            <div className="flex items-center gap-1">
              {(['all', 'critical', 'high', 'medium'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`neo-btn py-0.5 px-2 text-[10.5px] capitalize ${
                    severityFilter === sev ? 'is-active' : ''
                  }`}
                >
                  {sev !== 'all' && <span className={`beacon ${severityTone(sev)}`} aria-hidden="true" />}
                  <span>{sev}</span>
                </button>
              ))}
            </div>

            {/* Status Switcher */}
            <div className="tier-switcher" role="tablist" aria-label="Alert status filter">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'unread', label: 'Unread' },
                  { id: 'acknowledged', label: 'Acknowledged' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === t.id}
                  onClick={() => setFilter(t.id)}
                  className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${filter === t.id ? 'is-active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {/* Phansalkar Tabular Clinical Alert Ledger */}
      <div className="neo-surface p-0 overflow-hidden">
        {!isLoading && isError ? (
          <div className="p-4">
            <QueryError what="alerts" onRetry={() => void refetch()} />
          </div>
        ) : isLoading ? (
          <div className="p-3 space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton h-10 rounded" />
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <div className="empty-state py-16">
            <Bell size={22} strokeWidth={1.5} className="text-ghost mx-auto mb-2" aria-hidden="true" />
            <p className="empty-state-title">No alerts</p>
            <p className="empty-state-desc">
              {filter === 'unread'
                ? 'All alerts have been acknowledged.'
                : filter === 'acknowledged'
                  ? 'No acknowledged alerts yet.'
                  : 'No clinical alerts match the active filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  <th className="py-2 pl-3 pr-2 w-[104px]">Severity</th>
                  <th className="py-2 px-2">Clinical Signal</th>
                  <th className="py-2 px-2 w-[124px]">Patient</th>
                  <th className="py-2 px-2 w-[130px] hidden md:table-cell">Category</th>
                  <th className="py-2 px-2 w-[88px] text-right">Time</th>
                  <th className="py-2 pl-2 pr-3 w-[150px] text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => {
                  const isActive = !alert.acknowledged_at && !alert.auto_resolved;
                  const isExpanded = expandedId === alert.id;
                  const isAcking = acknowledgingId === alert.id;
                  const tone = severityTone(alert.severity);

                  return (
                    <Fragment key={alert.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : alert.id)}
                        className={[
                          'border-b border-edge/20 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]/75',
                          !isActive ? 'opacity-65' : '',
                          alert.severity === 'critical' && isActive
                            ? 'border-l-2 border-l-crimson bg-[var(--sig-critical-soft)]/35'
                            : alert.severity === 'high' && isActive
                              ? 'border-l-2 border-l-amber'
                              : '',
                        ].join(' ')}
                      >
                        <td className="py-2 pl-3 pr-2 whitespace-nowrap">
                          <span className={`sig-chip ${tone} uppercase font-extrabold text-[9.5px]`}>
                            <span className={`beacon ${tone}`} aria-hidden="true" />
                            <span>{alert.severity || 'info'}</span>
                          </span>
                        </td>

                        <td className="py-2 px-2 min-w-[220px]">
                          <div className="flex items-center gap-1.5">
                            {alert.body ? (
                              isExpanded ? (
                                <ChevronDown size={12} className="text-info flex-shrink-0" aria-hidden="true" />
                              ) : (
                                <ChevronRight size={12} className="text-ghost flex-shrink-0" aria-hidden="true" />
                              )
                            ) : null}
                            <span className="text-xs font-bold text-bright leading-snug">
                              {alert.title}
                            </span>
                          </div>
                          {!isExpanded && alert.body && (
                            <p className="text-[11px] text-dim line-clamp-1 mt-0.5 pl-4">
                              {alert.body}
                            </p>
                          )}
                        </td>

                        <td
                          className="py-2 px-2 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {alert.patient_id ? (
                            <Link
                              to={`/patients/${alert.patient_id}`}
                              className="inline-flex items-center gap-1 font-data text-[11px] font-semibold text-info hover:underline tabular-nums"
                            >
                              <span>#{alert.patient_id}</span>
                              <ExternalLink size={10} aria-hidden="true" />
                            </Link>
                          ) : (
                            <span className="text-[11px] text-ghost">—</span>
                          )}
                        </td>

                        <td className="py-2 px-2 text-[11px] text-dim capitalize whitespace-nowrap hidden md:table-cell">
                          {alert.alert_type ? alert.alert_type.replace(/_/g, ' ') : '—'}
                        </td>

                        <td className="py-2 px-2 text-right font-data text-[10.5px] text-ghost tabular-nums whitespace-nowrap">
                          {relativeTime(alert.created_at)}
                        </td>

                        <td
                          className="py-2 pl-2 pr-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {alert.acknowledged_at ? (
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald font-data tabular-nums">
                              <CheckCircle2 size={11} aria-hidden="true" />
                              <span>{relativeTime(alert.acknowledged_at)}</span>
                            </span>
                          ) : alert.auto_resolved ? (
                            <span className="text-[10.5px] text-ghost italic">Auto-resolved</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => acknowledge(alert.id)}
                              disabled={isAcking}
                              className="neo-btn neo-btn-optimal py-1 px-2.5 text-[10.5px] disabled:opacity-50"
                              aria-label="Acknowledge alert"
                            >
                              <CheckCircle2 size={11} aria-hidden="true" />
                              <span>{isAcking ? 'Saving…' : 'Acknowledge'}</span>
                            </button>
                          )}
                        </td>
                      </tr>

                      {/* Progressive Disclosure Row: Full Alert Body + Rule Key */}
                      {isExpanded && (alert.body || alert.rule_key) && (
                        <tr className="bg-[var(--bg-well)] border-b border-edge/25">
                          <td colSpan={6} className="px-4 py-2.5">
                            <div className="flex items-start justify-between gap-4 flex-wrap">
                              <div className="space-y-1 max-w-3xl">
                                {alert.body && (
                                  <p className="text-xs text-bright/95 leading-relaxed">{alert.body}</p>
                                )}
                                {alert.rule_key && (
                                  <div className="font-data text-[10px] text-ghost">
                                    Rule key: {alert.rule_key}
                                  </div>
                                )}
                              </div>
                              {alert.patient_id && (
                                <Link
                                  to={`/patients/${alert.patient_id}`}
                                  className="neo-btn py-1 px-2.5 text-[10.5px] flex-shrink-0"
                                >
                                  <span>Open Patient Cockpit</span>
                                  <ExternalLink size={10} aria-hidden="true" />
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!isLoading && alerts.length > 0 && (
        <p className="text-[10.5px] text-ghost text-center font-data tabular-nums">
          {alerts.length} alert{alerts.length === 1 ? '' : 's'} · live refresh 30s
        </p>
      )}
    </div>
  );
}
