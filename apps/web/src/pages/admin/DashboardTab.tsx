// =============================================================================
// Admin — Dashboard Tab (Quiet-Precision Platform Telemetry Overview)
// =============================================================================

import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api.js';
import { MetricCard, fmtDateTime } from './helpers.js';
import type { AdminStats, AuditLog } from './types.js';
import { QueryError } from '../../components/QueryError.js';

export function DashboardTab() {
  const {
    data: statsData,
    isError: statsError,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api.get('/admin/stats'),
    staleTime: 60_000,
  });
  const { data: auditData, isError: auditError } = useQuery({
    queryKey: ['admin', 'audit-log', 'recent'],
    queryFn: () => api.get('/admin/audit-log?limit=5'),
    staleTime: 60_000,
  });

  const stats = (statsData as { data?: AdminStats })?.data;
  const recentAudit = (auditData as { data?: { logs: AuditLog[] } })?.data?.logs ?? [];

  return (
    <div className="space-y-3.5 animate-fade-up">
      {/* Stats error — surface the failure rather than showing zeroed metrics. */}
      {statsError && (
        <QueryError what="admin statistics" onRetry={() => void refetchStats()} />
      )}

      {/* Metric cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label="Total Providers"  value={stats?.total_providers   ?? null} color="teal"    />
        <MetricCard label="Active Patients"  value={stats?.active_patients   ?? null} color="emerald" to="/patients" />
        <MetricCard label="Open Care Gaps"   value={stats?.open_care_gaps    ?? null} color="amber"   to="/measures" />
        <MetricCard
          label="ETL Status"
          value={stats?.last_etl_status ? stats.last_etl_status.toUpperCase() : null}
          sub={stats?.last_etl_at ? `Last run ${fmtDateTime(stats.last_etl_at)}` : undefined}
          color={stats?.last_etl_status === 'success' ? 'emerald' : 'amber'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Star schema health */}
        <div className="lg:col-span-5 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold text-info uppercase tracking-[0.09em]">
              Star Schema Health
            </h3>
            <span className="font-data text-[10px] text-ghost">phm_star</span>
          </div>
          <div className="px-3.5 py-1 divide-y divide-edge/15">
            {[
              { label: 'fact_patient_composite', value: stats?.star_composite_rows },
              { label: 'fact_patient_bundle',    value: stats?.star_bundle_rows    },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between py-2.5">
                <span className="font-data text-xs text-dim">{label}</span>
                <span className="font-data text-xs font-bold text-bright tabular-nums">
                  {value !== undefined ? Number(value).toLocaleString() : '...'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent audit events */}
        <div className="lg:col-span-7 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold text-bright uppercase tracking-[0.09em]">
              Recent Activity
            </h3>
            <span className="font-data text-[10px] text-ghost">Latest 5 events</span>
          </div>
          {auditError ? (
            <p className="text-xs text-crimson py-6 text-center">Couldn&rsquo;t load recent activity.</p>
          ) : recentAudit.length === 0 ? (
            <p className="text-xs text-dim py-6 text-center">No recent events</p>
          ) : (
            <div className="divide-y divide-edge/15">
              {recentAudit.map((log) => (
                <div
                  key={log.audit_id}
                  className="px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-[var(--bg-surface-hover)]/70 transition-colors"
                >
                  <span
                    className={`sig-chip text-[9px] mt-0.5 flex-shrink-0 ${
                      log.event_type === 'login'
                        ? 'info'
                        : log.event_type === 'phi_access'
                          ? 'caution'
                          : log.event_type === 'etl_run'
                            ? 'optimal'
                            : 'nominal'
                    }`}
                  >
                    {log.event_type.replace(/_/g, ' ')}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-bright truncate">{log.description ?? '\u2014'}</p>
                    <p className="text-[10.5px] text-dim mt-0.5">
                      {log.user_first_name
                        ? `${log.user_first_name} ${log.user_last_name ?? ''}`.trim()
                        : log.user_email ?? 'System'}
                      {' \u00b7 '}
                      <span className="font-data text-ghost">{fmtDateTime(log.created_at)}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
