// =============================================================================
// Admin Pillar III — Alerting, Webhook Dispatch & Incident Runbooks
// Separates active incident alerting & FHIR failure spikes from runtime health.
// =============================================================================

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BellRing, BookOpen, RefreshCw, Send } from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { fmtDateTime } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import type {
  EhrSyncAlertDispatchResult,
  SystemAlertDispatchResult,
  SystemAlertingStatus,
  SystemHealth,
} from '../types.js';
import { Button } from '@/components/ui/button';

const INCIDENT_RUNBOOKS = [
  {
    title: 'Validation & Release Gates',
    path: 'docs/superpowers/runbooks/validation-gates.md',
    scope: 'verify:release, migration parity, FHIR/DEQM/QRDA/QPP checks',
  },
  {
    title: 'EHR Bulk Replay & Dead-Letter Recovery',
    path: 'docs/superpowers/runbooks/ehr-bulk-replay-dead-letter.md',
    scope: 'Failed NDJSON file resume, Bulk job cancel, stalled Bulk poll remediation',
  },
  {
    title: 'Production Worker Restart',
    path: 'docs/superpowers/runbooks/worker-restart.md',
    scope: 'medgnosis-worker systemd recovery, queue drain & post-restart checks',
  },
  {
    title: 'SanteMPI EMPI & ATNA Audit Watchdog',
    path: 'docs/EMPI-SANTEMPI-SETUP.md',
    scope: 'santedb-arr syslog draining, probabilistic threshold tuning, backfill',
  },
];

export function AlertingOpsPage() {
  const toast = useToast();
  const [dispatchGuard, setDispatchGuard] = useState<'system' | 'ehr' | null>(null);
  const [lastEhrResult, setLastEhrResult] = useState<EhrSyncAlertDispatchResult | null>(null);
  const [lastSysResult, setLastSysResult] = useState<SystemAlertDispatchResult | null>(null);

  const healthQ = useQuery({
    queryKey: ['admin', 'system-health'],
    queryFn: () => api.get<SystemHealth>('/admin/system-health'),
    refetchInterval: 60_000,
  });

  const sysAlertQ = useQuery({
    queryKey: ['admin', 'system-health', 'system-alerts', 'status'],
    queryFn: () => api.get<{ systemAlertingStatus: SystemAlertingStatus }>('/admin/system-health/system-alerts/status'),
    refetchInterval: 60_000,
  });

  const dispatchEhrMut = useMutation({
    mutationFn: () =>
      api.post<{ ehrSyncAlertDispatch: EhrSyncAlertDispatchResult }>(
        '/admin/system-health/ehr-sync-alerts/dispatch',
      ),
    onSuccess: (res) => {
      if (res.data?.ehrSyncAlertDispatch) setLastEhrResult(res.data.ehrSyncAlertDispatch);
      toast.success('EHR sync alert snapshot dispatched');
      setDispatchGuard(null);
      void healthQ.refetch();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'EHR alert dispatch failed')),
  });

  const dispatchSysMut = useMutation({
    mutationFn: () =>
      api.post<{ systemAlertDispatch: SystemAlertDispatchResult }>(
        '/admin/system-health/system-alerts/dispatch',
      ),
    onSuccess: (res) => {
      if (res.data?.systemAlertDispatch) setLastSysResult(res.data.systemAlertDispatch);
      toast.success('System alert snapshot dispatched');
      setDispatchGuard(null);
      void sysAlertQ.refetch();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'System alert dispatch failed')),
  });

  const ehrAlerts = healthQ.data?.data?.ehr_sync_alerts;
  const fhirApi = healthQ.data?.data?.ehr_tenants.fhir_api;
  const sysAlerts = sysAlertQ.data?.data?.systemAlertingStatus;

  return (
    <div className="space-y-2.5 min-w-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <BellRing size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">Alerting, Webhooks &amp; Incident Runbooks</h2>
            <p className="text-[10.5px] text-dim truncate">
              PHI-safe outbound alert snapshots, signed webhooks, 24h FHIR error spikes &amp; recovery runbooks
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void healthQ.refetch();
            void sysAlertQ.refetch();
          }}
          className="h-7 px-2.5 text-[11px] gap-1 shrink-0"
        >
          <RefreshCw size={11} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* System Alerts + EHR Sync Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        <section className="neo-surface p-3 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              System Health Alerting Webhook
            </h3>
            <span className={`sig-chip text-[8.5px] ${sysAlerts?.enabled ? 'optimal' : 'nominal'}`}>
              {sysAlerts?.enabled ? 'Configured' : 'Disabled'}
            </span>
          </div>
          <div className="neo-well p-2.5 text-xs space-y-1">
            <div>
              Webhook Destination:{' '}
              <strong className="text-bright">
                {sysAlerts?.configured ? 'Configured (redacted)' : 'Not configured'}
              </strong>
            </div>
            <div>
              Last Dispatch:{' '}
              <span className="font-data text-dim">
                {sysAlerts?.last_dispatch_at
                  ? `${sysAlerts.last_dispatch_status ?? 'recorded'} · ${fmtDateTime(sysAlerts.last_dispatch_at)}`
                  : 'None recorded'}
              </span>
            </div>
            {lastSysResult && (
              <div className="font-data text-[11px] text-info">
                Result: {lastSysResult.status} / {lastSysResult.reason} / {lastSysResult.issueCount} issues
              </div>
            )}
          </div>
          <Button size="sm" variant="secondary" onClick={() => setDispatchGuard('system')} className="h-7 px-2.5 text-[11px] gap-1">
            <Send size={11} />
            <span>Dispatch System Alert Snapshot</span>
          </Button>
        </section>

        <section className="neo-surface p-3 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              EHR Sync Alerts &amp; 24h FHIR Failures
            </h3>
            <span className={`sig-chip text-[8.5px] ${ehrAlerts?.enabled ? 'optimal' : 'nominal'}`}>
              {ehrAlerts?.enabled ? 'Configured' : 'Disabled'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="neo-well p-2">
              <div className="text-[10px] text-ghost">FHIR Failures (24h)</div>
              <div className="font-data text-sm font-bold text-bright tabular-nums">
                {fhirApi?.failed_requests_24h ?? 0}
              </div>
            </div>
            <div className="neo-well p-2">
              <div className="text-[10px] text-ghost">401/403 Auth</div>
              <div className="font-data text-sm font-bold text-amber tabular-nums">
                {fhirApi?.auth_failures_24h ?? 0}
              </div>
            </div>
            <div className="neo-well p-2">
              <div className="text-[10px] text-ghost">429 Rate Limit</div>
              <div className="font-data text-sm font-bold text-crimson tabular-nums">
                {fhirApi?.rate_limit_failures_24h ?? 0}
              </div>
            </div>
          </div>
          {lastEhrResult && (
            <p className="font-data text-xs text-info">
              {lastEhrResult.status} / {lastEhrResult.reason} / {lastEhrResult.issueCount} issues
            </p>
          )}
          <Button size="sm" variant="secondary" onClick={() => setDispatchGuard('ehr')} className="h-7 px-2.5 text-[11px] gap-1">
            <Send size={11} />
            <span>Dispatch EHR sync alert</span>
          </Button>
        </section>
      </div>

      {/* Incident Runbooks */}
      <section className="neo-surface p-0 overflow-hidden min-w-0">
        <div className="px-3 py-2 border-b border-edge/25 flex items-center gap-1.5">
          <BookOpen size={12} className="text-info" />
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
            Operational Incident Runbooks
          </h3>
        </div>
        <div className="divide-y divide-edge/15">
          {INCIDENT_RUNBOOKS.map((rb) => (
            <div key={rb.title} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
              <div className="min-w-0">
                <div className="font-semibold text-bright">{rb.title}</div>
                <div className="text-[10.5px] text-dim truncate">{rb.scope}</div>
              </div>
              <code className="font-data text-[10px] text-info truncate max-w-[300px]">{rb.path}</code>
            </div>
          ))}
        </div>
      </section>

      <AdminActionGuard
        open={Boolean(dispatchGuard)}
        onOpenChange={(o) => { if (!o) setDispatchGuard(null); }}
        tier={1}
        title={dispatchGuard === 'ehr' ? 'Dispatch EHR Sync Alert Snapshot' : 'Dispatch System Health Alert Snapshot'}
        description="Sends a PHI-safe aggregate alert payload to the configured outbound webhook endpoint and logs the dispatch event to HIPAA audit."
        confirmLabel="Dispatch Alert"
        pending={dispatchEhrMut.isPending || dispatchSysMut.isPending}
        onConfirm={() => {
          if (dispatchGuard === 'ehr') dispatchEhrMut.mutate();
          else dispatchSysMut.mutate();
        }}
      />
    </div>
  );
}
