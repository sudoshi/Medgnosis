// =============================================================================
// Admin Pillar III — Runtime Services, Sidecars & BullMQ Worker Observability
// Infrastructure and sidecar probes, workers grouped by domain, live queue job
// inspection, single-job Retry, and Tier-1 guarded Pause/Resume controls.
// =============================================================================

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlarmClock,
  Cpu,
  Database,
  Eye,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Wifi,
} from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { fmtDateTime } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type { SystemHealth, WorkerQueueStatus } from '../types.js';
import type { QueueJobSummary } from '../types/platform.js';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

function toneForStatus(status: string): 'optimal' | 'caution' | 'critical' | 'nominal' {
  if (status === 'ok' || status === 'healthy' || status === 'ready') return 'optimal';
  if (status === 'disabled' || status === 'skipped') return 'nominal';
  if (status === 'blocked' || status === 'error' || status === 'failed' || status === 'critical') return 'critical';
  return 'caution';
}

function groupForQueue(q: WorkerQueueStatus): 'Clinical & Quality' | 'EHR & Interop' | 'Surveillance & Scheduler' {
  if (q.role.startsWith('ehr_') || q.name.includes('ehr') || q.name.includes('mpi')) return 'EHR & Interop';
  if (q.role === 'scheduler' || q.role === 'surveillance') return 'Surveillance & Scheduler';
  return 'Clinical & Quality';
}

export function RuntimeOpsPage() {
  const toast = useToast();
  const qc = useQueryClient();

  const [activePanel, setActivePanel] = useState<'queues' | 'telemetry'>('queues');
  const [queueDomain, setQueueDomain] = useState<'all' | 'Clinical & Quality' | 'EHR & Interop' | 'Surveillance & Scheduler'>('all');
  const [inspectQueue, setInspectQueue] = useState<WorkerQueueStatus | null>(null);
  const [jobStateFilter, setJobStateFilter] = useState<'failed' | 'active' | 'waiting' | 'delayed'>('failed');
  const [pauseTarget, setPauseTarget] = useState<{ queue: WorkerQueueStatus; action: 'pause' | 'resume' } | null>(null);

  const healthQ = useQuery({
    queryKey: ['admin', 'system-health'],
    queryFn: () => api.get<SystemHealth>('/admin/system-health'),
    refetchInterval: 60_000,
  });

  const depsQ = useQuery({
    queryKey: ['admin', 'system-health', 'deps'],
    queryFn: () =>
      api.get<{
        status: string;
        duration_ms: number;
        dependencies: {
          santempi: { status: string; latency_ms: number; detail?: string };
          audit_outbox: { status: string; queued: number; detail?: string };
        };
      }>('/admin/system-health/deps'),
    refetchInterval: 60_000,
  });

  const telemetryQ = useQuery({
    queryKey: ['admin', 'telemetry', 'routes'],
    queryFn: () =>
      api.get<{
        window: string;
        total_requests: number;
        total_4xx: number;
        total_5xx: number;
        audit_outbox_depth: number;
        routes: Array<{
          route: string;
          count: number;
          p50_ms: number;
          p95_ms: number;
          err_4xx: number;
          err_5xx: number;
          error_rate_pct: number;
        }>;
      }>('/admin/telemetry/routes'),
    refetchInterval: 30_000,
  });

  const queueJobsQ = useQuery({
    queryKey: ['admin', 'queues', inspectQueue?.name, jobStateFilter],
    queryFn: () =>
      api.get<{ jobs: QueueJobSummary[] }>(
        `/admin/queues/${encodeURIComponent(inspectQueue!.name)}/jobs?state=${jobStateFilter}&limit=25`,
      ),
    enabled: Boolean(inspectQueue),
  });

  const retryJobMut = useMutation({
    mutationFn: (vars: { queueName: string; jobId: string }) =>
      api.post(`/admin/queues/${encodeURIComponent(vars.queueName)}/jobs/${encodeURIComponent(vars.jobId)}/retry`, {}),
    onSuccess: () => {
      toast.success('Failed job queued for retry');
      void qc.invalidateQueries({ queryKey: ['admin', 'queues'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'system-health'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to retry job')),
  });

  const pauseResumeMut = useMutation({
    mutationFn: (vars: { queueName: string; action: 'pause' | 'resume'; reason: string }) =>
      api.post(`/admin/queues/${encodeURIComponent(vars.queueName)}/${vars.action}`, { reason: vars.reason }),
    onSuccess: (_res, vars) => {
      toast.success(`Queue ${vars.queueName} ${vars.action === 'pause' ? 'paused' : 'resumed'}`);
      setPauseTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'system-health'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Queue control action failed')),
  });

  const h = healthQ.data?.data;
  const queues = h?.workers.queues ?? [];

  const visibleQueues =
    queueDomain === 'all' ? queues : queues.filter((q) => groupForQueue(q) === queueDomain);

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <Activity size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">Runtime Services, Sidecars &amp; BullMQ Workers</h2>
            <p className="text-[10.5px] text-dim truncate">
              Infrastructure probes, Aetheris GPU sidecar, scheduler SLA &amp; interactive BullMQ queue triage
              {h ? ` · Probe ${h.duration_ms}ms` : ''}
            </p>
          </div>
        </div>
        <Button size="sm" variant="secondary" onClick={() => void healthQ.refetch()} disabled={healthQ.isFetching} className="h-7 px-2.5 text-[11px] gap-1 shrink-0">
          <RefreshCw size={11} className={healthQ.isFetching ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </Button>
      </div>

      {healthQ.isError && <QueryError what="runtime health telemetry" onRetry={() => void healthQ.refetch()} />}

      {/* Core Infrastructure & Sidecars Grid */}
      {h && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {[
            {
              icon: Server,
              name: 'Fastify API',
              status: h.api.status,
              detail: `NODE_ENV=${h.api.node_env}`,
            },
            {
              icon: Database,
              name: 'PostgreSQL Warehouse',
              status: h.database.status,
              detail: h.database.error ?? `${h.migrations.migrations.applied} migrations · ${h.migrations.materialized_views.populated}/${h.migrations.materialized_views.total} MVs`,
            },
            {
              icon: Wifi,
              name: 'Redis 7 & Pub/Sub',
              status: h.redis.status,
              detail: h.redis.pubsub
                ? `${h.redis.pubsub.alert_channels} channels · ${h.redis.pubsub.patterns} patterns`
                : h.redis.endpoint,
            },
            {
              icon: Search,
              name: 'Apache Solr 9.7',
              status: h.solr.status,
              detail: h.solr.enabled
                ? h.solr.cores.map((c) => `${c.name}:${c.healthy ? 'ok' : 'down'}`).join(' · ')
                : 'Disabled (PG fallback)',
            },
            {
              icon: Cpu,
              name: 'Aetheris GPU Sidecar',
              status: h.aetheris_engine?.status ?? 'disabled',
              detail: h.aetheris_engine?.reachable
                ? `${h.aetheris_engine.synth_model ?? 'MedGemma 2'} · ${h.aetheris_engine.fda_mode ?? 'Non-Device'}`
                : 'Deterministic TS core active',
            },
            {
              icon: AlarmClock,
              name: 'Nightly Scheduler',
              status: h.scheduler.status,
              detail: h.scheduler.missed
                ? `MISSED (> ${h.scheduler.stale_after_hours}h SLA)`
                : h.scheduler.next_run_at
                  ? `Next ${fmtDateTime(h.scheduler.next_run_at)}`
                  : 'Scheduled',
            },
            {
              icon: Activity,
              name: 'BullMQ Fleet',
              status: h.workers.status,
              detail: `${h.workers.total_workers} workers · ${h.workers.counts.failed} failed · ${h.workers.stalled_queues} stalled`,
            },
            {
              icon: Server,
              name: 'SanteMPI & Audit Outbox',
              status:
                depsQ.data?.data?.dependencies.audit_outbox.status === 'error'
                  ? 'error'
                  : depsQ.data?.data?.dependencies.santempi.status ?? 'disabled',
              detail: depsQ.data?.data
                ? `MPI: ${depsQ.data.data.dependencies.santempi.status} · Outbox: ${depsQ.data.data.dependencies.audit_outbox.queued} queued`
                : 'Probing deep dependencies...',
            },
          ].map((svc) => {
            const Icon = svc.icon;
            return (
              <div key={svc.name} className="neo-surface px-2.5 py-2 space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Icon size={13} className="text-info shrink-0" />
                    <span className="text-[11.5px] font-bold text-bright truncate">{svc.name}</span>
                  </div>
                  <span className={`sig-chip text-[8.5px] shrink-0 ${toneForStatus(svc.status)}`}>
                    {svc.status}
                  </span>
                </div>
                <p className="text-[10px] text-dim truncate" title={svc.detail}>
                  {svc.detail}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Unified BullMQ Queues & API Route Telemetry Console */}
      <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
        <div className="px-3 py-2 border-b border-edge/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActivePanel('queues')}
              className={`neo-btn py-0.5 px-2 text-[10px] font-bold ${activePanel === 'queues' ? 'is-active' : ''}`}
            >
              BullMQ Queues ({queues.length})
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('telemetry')}
              className={`neo-btn py-0.5 px-2 text-[10px] font-bold ${activePanel === 'telemetry' ? 'is-active' : ''}`}
            >
              API Latency &amp; Errors ({telemetryQ.data?.data?.routes.length ?? 0})
            </button>
            {activePanel === 'queues' && (
              <>
                {([
                  ['all', 'All'],
                  ['Clinical & Quality', 'Clinical & Quality'],
                  ['EHR & Interop', 'EHR & Interop'],
                  ['Surveillance & Scheduler', 'Surveillance & Scheduler'],
                ] as const).map(([domain, label]) => (
                  <button
                    key={domain}
                    type="button"
                    onClick={() => setQueueDomain(domain)}
                    className={`neo-btn py-0.5 px-2 text-[10px] ${queueDomain === domain ? 'is-active' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </>
            )}
          </div>
          <span className="font-data text-[10px] text-ghost tabular-nums">
            {activePanel === 'queues'
              ? `${visibleQueues.length} queues`
              : `${(telemetryQ.data?.data?.total_requests ?? 0).toLocaleString()} req · ${telemetryQ.data?.data?.total_5xx ?? 0} 5xx`}
          </span>
        </div>
        <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
          {activePanel === 'telemetry' ? (
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                <TableRow>
                  <TableHead>Route</TableHead>
                  <TableHead className="text-right">Requests</TableHead>
                  <TableHead className="text-right">p50</TableHead>
                  <TableHead className="text-right">p95</TableHead>
                  <TableHead className="text-right">4xx / 5xx</TableHead>
                  <TableHead className="text-right">Error Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(telemetryQ.data?.data?.routes ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-xs text-ghost py-8">
                      No per-route latency samples recorded yet in the current 24h rolling window.
                    </TableCell>
                  </TableRow>
                ) : (
                  (telemetryQ.data?.data?.routes ?? []).map((r) => (
                    <TableRow key={r.route}>
                      <TableCell className="font-data text-xs text-bright">{r.route}</TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">{r.count.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">{r.p50_ms}ms</TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">{r.p95_ms}ms</TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">
                        {r.err_4xx} / <span className={r.err_5xx > 0 ? 'text-crimson font-bold' : ''}>{r.err_5xx}</span>
                      </TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">
                        {r.error_rate_pct}%
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
              <TableRow>
                <TableHead>Queue</TableHead>
                <TableHead>Domain</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Workers</TableHead>
                <TableHead className="text-right">W / A / D / F</TableHead>
                <TableHead>Last / Next</TableHead>
                <TableHead className="text-right">Controls</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleQueues.map((q) => (
                <TableRow key={q.name}>
                  <TableCell className="max-w-[210px]">
                    <div className="text-xs font-semibold text-bright truncate">{q.label}</div>
                    <div className="font-data text-[10px] text-ghost truncate">{q.name}</div>
                  </TableCell>
                  <TableCell className="text-[10.5px] text-dim whitespace-nowrap">
                    {groupForQueue(q)}
                  </TableCell>
                  <TableCell>
                    <span className={`sig-chip text-[8.5px] ${q.paused ? 'caution' : toneForStatus(q.status)}`}>
                      {q.paused ? 'Paused' : q.status}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-data text-xs tabular-nums">{q.workers}</TableCell>
                  <TableCell className="text-right font-data text-xs tabular-nums whitespace-nowrap">
                    {q.counts.waiting}/{q.counts.active}/{q.counts.delayed}/
                    <span className={q.counts.failed > 0 ? 'text-crimson font-bold' : 'text-ghost'}>
                      {q.counts.failed}
                    </span>
                  </TableCell>
                  <TableCell className="font-data text-[10.5px] text-ghost whitespace-nowrap">
                    {q.next_run_at ? `Next ${fmtDateTime(q.next_run_at)}` : fmtDateTime(q.latest_completed_at ?? null)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap space-x-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-[10.5px] gap-1"
                      onClick={() => {
                        setJobStateFilter('failed');
                        setInspectQueue(q);
                      }}
                    >
                      <Eye size={10} />
                      <span>Jobs</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-6 px-2 text-[10.5px] gap-1"
                      onClick={() => setPauseTarget({ queue: q, action: q.paused ? 'resume' : 'pause' })}
                    >
                      {q.paused ? <Play size={10} /> : <Pause size={10} />}
                      <span>{q.paused ? 'Resume' : 'Pause'}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          )}
        </div>
      </section>

      {/* Queue Job Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(inspectQueue)}
        onClose={() => setInspectQueue(null)}
        eyebrow="BullMQ Queue Inspector"
        title={inspectQueue?.label ?? ''}
        subtitle={inspectQueue?.name}
      >
        <div className="flex flex-wrap gap-1.5">
          {(['failed', 'active', 'waiting', 'delayed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setJobStateFilter(st)}
              className={`neo-btn py-0.5 px-2.5 text-[10.5px] capitalize ${jobStateFilter === st ? 'is-active' : ''}`}
            >
              {st}
            </button>
          ))}
        </div>

        {queueJobsQ.isLoading ? (
          <p className="text-xs text-ghost py-4">Loading queue jobs...</p>
        ) : (queueJobsQ.data?.data?.jobs ?? []).length === 0 ? (
          <p className="text-xs text-ghost py-6 text-center">No {jobStateFilter} jobs in this queue.</p>
        ) : (
          <div className="space-y-2">
            {(queueJobsQ.data?.data?.jobs ?? []).map((job) => (
              <div key={job.id} className="neo-well p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-data font-bold text-bright">
                    #{job.id} · {job.name}
                  </span>
                  {jobStateFilter === 'failed' && inspectQueue && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-6 px-2 text-[10.5px] gap-1"
                      disabled={retryJobMut.isPending}
                      onClick={() => retryJobMut.mutate({ queueName: inspectQueue.name, jobId: job.id })}
                    >
                      <RotateCcw size={10} />
                      <span>Retry</span>
                    </Button>
                  )}
                </div>
                <div className="font-data text-[10.5px] text-ghost">
                  Attempts: {job.attemptsMade} · Queued {fmtDateTime(new Date(job.timestamp).toISOString())}
                </div>
                {job.failedReason && (
                  <p className="text-[11px] text-crimson font-data break-words">{job.failedReason}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </InspectorDrawer>

      {/* Tier-1 Guard for Queue Pause/Resume */}
      <AdminActionGuard
        open={Boolean(pauseTarget)}
        onOpenChange={(o) => { if (!o) setPauseTarget(null); }}
        tier={1}
        requireReason={pauseTarget?.action === 'pause'}
        title={
          pauseTarget
            ? `${pauseTarget.action === 'pause' ? 'Pause' : 'Resume'} Queue: ${pauseTarget.queue.label}`
            : ''
        }
        description={
          pauseTarget?.action === 'pause'
            ? 'Pausing halts new job processing on this queue until manually resumed. In-flight jobs complete normally.'
            : 'Resumes background job processing on this BullMQ queue.'
        }
        confirmLabel={pauseTarget?.action === 'pause' ? 'Pause Queue' : 'Resume Queue'}
        pending={pauseResumeMut.isPending}
        onConfirm={({ reason }) => {
          if (!pauseTarget) return;
          pauseResumeMut.mutate({
            queueName: pauseTarget.queue.name,
            action: pauseTarget.action,
            reason: reason || 'Resumed via Admin Runtime Ops',
          });
        }}
      />
    </div>
  );
}
