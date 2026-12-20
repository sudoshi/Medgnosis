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
    path: 'docs/superpowers/runbooks/',
    scope: 'Failed NDJSON file resume, QDM replay, stalled Bulk poll remediation',
  },
  {
    title: 'Production Worker & HAPI CQL Sidecar Restart',
    path: 'docs/superpowers/runbooks/',
    scope: 'medgnosis-worker systemd recovery & CQL clinical-reasoning smoke',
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
    <div className="space-y-4">
      <div className="neo-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
            <BellRing size={16} strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-bright">Alerting, Webhooks &amp; Incident Runbooks</h2>
            <p className="text-[11px] text-dim">
              PHI-safe outbound alert snapshots, signed webhook configuration, 24h FHIR error spikes, and operational recovery runbooks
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
          className="gap-1.5"
        >
          <RefreshCw size={13} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* System Alerts + EHR Sync Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <section className="neo-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              System Health Alerting Webhook
            </h3>
            <span className={`sig-chip text-[9px] ${sysAlerts?.enabled ? 'optimal' : 'nominal'}`}>
              {sysAlerts?.enabled ? 'Configured' : 'Disabled'}
            </span>
          </div>
          <div className="neo-well p-3 text-xs space-y-1">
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
          <Button size="sm" variant="secondary" onClick={() => setDispatchGuard('system')} className="gap-1.5">
            <Send size={12} />
            <span>Dispatch System Alert Snapshot</span>
          </Button>
        </section>

        <section className="neo-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              EHR Sync Alerts &amp; 24h FHIR Failures
            </h3>
            <span className={`sig-chip text-[9px] ${ehrAlerts?.enabled ? 'optimal' : 'nominal'}`}>
              {ehrAlerts?.enabled ? 'Configured' : 'Disabled'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="neo-well p-2.5">
              <div className="text-[10px] text-ghost">FHIR Failures (24h)</div>
              <div className="font-data text-sm font-bold text-bright tabular-nums">
                {fhirApi?.failed_requests_24h ?? 0}
              </div>
            </div>
            <div className="neo-well p-2.5">
              <div className="text-[10px] text-ghost">401/403 Auth</div>
              <div className="font-data text-sm font-bold text-amber tabular-nums">
                {fhirApi?.auth_failures_24h ?? 0}
              </div>
            </div>
            <div className="neo-well p-2.5">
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
          <Button size="sm" variant="secondary" onClick={() => setDispatchGuard('ehr')} className="gap-1.5">
            <Send size={12} />
            <span>Dispatch EHR sync alert</span>
          </Button>
        </section>
      </div>

      {/* Incident Runbooks */}
      <section className="neo-surface p-0 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center gap-2">
          <BookOpen size={13} className="text-info" />
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
            Operational Incident Runbooks
          </h3>
        </div>
        <div className="divide-y divide-edge/15">
          {INCIDENT_RUNBOOKS.map((rb) => (
            <div key={rb.title} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-bright">{rb.title}</div>
                <div className="text-[11px] text-dim">{rb.scope}</div>
              </div>
              <code className="font-data text-[10.5px] text-info">{rb.path}</code>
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
