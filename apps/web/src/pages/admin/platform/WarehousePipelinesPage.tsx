// =============================================================================
// Admin Pillar II — Data Warehouse & Async ETL Pipelines
// Manages phm_edw (3NF), phm_star (Kimball + 8 MVs), phm_rt (Surveillance),
// public._migrations, crosswalk tombstones, and Dry-Run + Async BullMQ ETL.
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Layers,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { fmtDate, fmtDateTime } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { QueryError } from '../../../components/QueryError.js';
import type { EtlLog, Migration } from '../types.js';
import type {
  AsyncEtlJobStatus,
  EtlDryRunEstimate,
  WarehouseSchemaHealth,
} from '../types/platform.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type EtlJobKind = 'mat_views' | 'measures' | 'cohort_flags' | 'full_pipeline';

function fmtBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i >= 2 ? 1 : 0)} ${units[i]}`;
}

export function WarehousePipelinesPage() {
  const toast = useToast();
  const qc = useQueryClient();

  const [workbenchTab, setWorkbenchTab] = useState<'views' | 'ledgers'>('views');
  const [migrationSearch, setMigrationSearch] = useState('');
  const [dryRunPreview, setDryRunPreview] = useState<EtlDryRunEstimate | null>(null);
  const [activeAsyncJobId, setActiveAsyncJobId] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<AsyncEtlJobStatus['result'] | null>(null);

  const schemaQ = useQuery({
    queryKey: ['admin', 'warehouse', 'schema-health'],
    queryFn: () => api.get<WarehouseSchemaHealth>('/admin/warehouse/schema-health'),
    staleTime: 45_000,
  });

  const etlStatusQ = useQuery({
    queryKey: ['admin', 'etl-status'],
    queryFn: () =>
      api.get<{ etl_logs: EtlLog[]; migrations: Migration[] }>('/admin/etl-status'),
    staleTime: 45_000,
  });

  const jobPollQ = useQuery({
    queryKey: ['admin', 'etl-job', activeAsyncJobId],
    queryFn: () => api.get<AsyncEtlJobStatus>(`/admin/etl/jobs/${encodeURIComponent(activeAsyncJobId!)}`),
    enabled: Boolean(activeAsyncJobId),
    refetchInterval: (query) => {
      const state = query.state.data?.data?.state;
      return state === 'completed' || state === 'failed' ? false : 2_000;
    },
  });

  const polledJob = jobPollQ.data?.data;

  useEffect(() => {
    if (!polledJob) return;
    if (polledJob.state === 'completed') {
      toast.success(`Async ETL "${polledJob.job}" completed`);
      void qc.invalidateQueries({ queryKey: ['admin', 'etl-status'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'warehouse', 'schema-health'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'command-summary'] });
    } else if (polledJob.state === 'failed') {
      toast.error(`Async ETL failed: ${polledJob.error ?? 'Unknown error'}`);
    }
  }, [polledJob, qc, toast]);

  const dryRunMut = useMutation({
    mutationFn: (job: EtlJobKind) => api.post<EtlDryRunEstimate>('/admin/etl/dry-run', { job }),
    onSuccess: (res) => {
      if (res.data) setDryRunPreview(res.data);
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Unable to run pre-flight dry-run')),
  });

  const runMut = useMutation({
    mutationFn: (vars: { job: EtlJobKind; reason: string }) =>
      api.post<Record<string, unknown>>('/admin/etl/run', {
        job: vars.job,
        mode: 'async',
        reason: vars.reason,
      }),
    onSuccess: (res) => {
      setDryRunPreview(null);
      const data = res.data;
      if (data && typeof data.jobId === 'string' && data.jobId) {
        setActiveAsyncJobId(data.jobId);
        setSyncResult(null);
        toast.success(`Queued async ETL job #${data.jobId}`);
      } else if (data && Array.isArray(data.steps)) {
        setSyncResult(data as unknown as AsyncEtlJobStatus['result']);
        toast.success('ETL pipeline completed');
        void qc.invalidateQueries({ queryKey: ['admin', 'etl-status'] });
        void qc.invalidateQueries({ queryKey: ['admin', 'warehouse', 'schema-health'] });
      }
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'ETL execution failed')),
  });

  const schema = schemaQ.data?.data;
  const etlLogs = etlStatusQ.data?.data?.etl_logs ?? [];
  const migrations = useMemo(() => etlStatusQ.data?.data?.migrations ?? [], [etlStatusQ.data]);

  const filteredMigrations = useMemo(() => {
    const q = migrationSearch.trim().toLowerCase();
    if (!q) return migrations;
    return migrations.filter((m) => m.migration_name.toLowerCase().includes(q));
  }, [migrations, migrationSearch]);

  const displayResult = polledJob?.result ?? syncResult;

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      {/* Header + Pre-Flight Guarded Pipeline Command Bar */}
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <Database size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">Data Warehouse &amp; Async ETL Pipelines</h2>
            <p className="text-[10.5px] text-dim truncate">
              4-schema PostgreSQL warehouse (phm_edw, phm_star, phm_rt, public), materialized views &amp; BullMQ ETL
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            disabled={dryRunMut.isPending || runMut.isPending}
            onClick={() => dryRunMut.mutate('mat_views')}
            className="h-7 px-2 text-[11px] gap-1"
          >
            <RefreshCw size={11} />
            <span>Refresh Mat Views</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={dryRunMut.isPending || runMut.isPending}
            onClick={() => dryRunMut.mutate('measures')}
            className="h-7 px-2 text-[11px] gap-1"
          >
            <Activity size={11} />
            <span>Re-evaluate Measures</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={dryRunMut.isPending || runMut.isPending}
            onClick={() => dryRunMut.mutate('cohort_flags')}
            className="h-7 px-2 text-[11px] gap-1"
          >
            <Layers size={11} />
            <span>Recompute Cohorts</span>
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={dryRunMut.isPending || runMut.isPending}
            onClick={() => dryRunMut.mutate('full_pipeline')}
            className="h-7 px-2 text-[11px] gap-1"
          >
            <Play size={11} />
            <span>Run Full Pipeline</span>
          </Button>
        </div>
      </div>

      {(schemaQ.isError || etlStatusQ.isError) && (
        <QueryError
          what="warehouse schema health"
          onRetry={() => {
            void schemaQ.refetch();
            void etlStatusQ.refetch();
          }}
        />
      )}

      {/* Active Async Job / Last Result Banner */}
      {(polledJob || displayResult) && (
        <div className="neo-surface p-3.5 border border-info/35 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-bright">
              {polledJob?.state === 'failed' ? (
                <AlertTriangle size={14} className="text-crimson" />
              ) : polledJob?.state === 'queued' || polledJob?.state === 'active' ? (
                <RefreshCw size={14} className="text-info animate-spin" />
              ) : (
                <CheckCircle2 size={14} className="text-emerald" />
              )}
              <span>
                ETL Job <span className="font-data text-info">{polledJob?.job ?? displayResult?.job}</span>
                {polledJob ? ` · ${polledJob.state.toUpperCase()}` : ''}
              </span>
            </div>
            {displayResult && (
              <span className="font-data text-[11px] text-dim tabular-nums">
                {displayResult.steps.filter((s) => s.status === 'ok').length}/{displayResult.steps.length} steps OK ·{' '}
                {(displayResult.total_duration_ms / 1000).toFixed(2)}s
              </span>
            )}
          </div>
          {displayResult && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {displayResult.steps.map((step) => (
                <div key={step.name} className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-data text-bright truncate">{step.name}</span>
                  <span className={`font-data font-bold tabular-nums ${step.status === 'ok' ? 'text-emerald' : 'text-crimson'}`}>
                    {step.status === 'ok' ? `${step.duration_ms}ms` : 'ERR'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4-Schema Vitality Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        {(schema?.schemas ?? []).map((s) => (
          <div key={s.schema} className="neo-surface px-3 py-2 space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-data text-xs font-bold text-info truncate">{s.schema}</span>
              <span className="sig-chip nominal text-[8.5px] font-data tabular-nums shrink-0">
                {s.tableCount} tables
              </span>
            </div>
            <div className="text-[10.5px] text-dim truncate">{s.label}</div>
            <div className="flex items-baseline justify-between pt-1 border-t border-edge/20">
              <span className="font-data text-xs font-extrabold text-bright tabular-nums">
                {s.approxTotalRows.toLocaleString()} rows
              </span>
              <span className="font-data text-[10.5px] text-ghost tabular-nums">
                {fmtBytes(s.totalSizeBytes)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Real-Time Surveillance Lane Honesty & Tombstone Row */}
      {schema && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-7 neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                  Real-Time Lane · phm_rt
                </span>
                <span
                  className={`sig-chip text-[8.5px] ${
                    schema.realtimeLane.sourceMode === 'hl7v2' ? 'optimal' : 'caution'
                  }`}
                >
                  {schema.realtimeLane.sourceMode === 'hl7v2' ? 'HL7v2 Live Feed' : 'Simulated Stream'}
                </span>
              </div>
              <p className="text-[10.5px] text-dim truncate">
                Admissions: <strong className="font-data text-bright">{schema.realtimeLane.admissions}</strong> · Vitals:{' '}
                <strong className="font-data text-bright">{schema.realtimeLane.vitalStreams.toLocaleString()}</strong> · EWS:{' '}
                <strong className="font-data text-bright">{schema.realtimeLane.ewsScores.toLocaleString()}</strong> · Glucose:{' '}
                <strong className="font-data text-bright">{schema.realtimeLane.glucoseStreams.toLocaleString()}</strong>
              </p>
            </div>
            <span className="font-data text-[10px] text-ghost shrink-0">
              Latest: {fmtDateTime(schema.realtimeLane.latestVitalAt)}
            </span>
          </div>

          <div className="lg:col-span-5 neo-surface px-3 py-2 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                Crosswalk Tombstones &amp; Migrations
              </div>
              <p className="text-[10.5px] text-dim truncate mt-0.5">
                Active: <strong className="font-data text-bright">{schema.tombstones.activeCrosswalkRows.toLocaleString()}</strong> · Soft-deleted:{' '}
                <strong className="font-data text-amber">{schema.tombstones.softDeletedCrosswalkRows.toLocaleString()}</strong>
              </p>
            </div>
            <span className="sig-chip optimal font-data text-[9px] tabular-nums shrink-0">
              {schema.migrations.applied} migrations
            </span>
          </div>
        </div>
      )}

      {/* Tabbed Warehouse Workbench (Fits cleanly in 1 viewport) */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30">
          {([
            ['views', `Star Views & EDW Scale (${(schema?.starMatViews.length ?? 0)} MVs)`],
            ['ledgers', `ETL Ledger & Migrations (${migrations.length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setWorkbenchTab(id)}
              className={[
                'px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors whitespace-nowrap',
                workbenchTab === id
                  ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                  : 'text-dim hover:text-bright border border-transparent',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Star Mat Views + Top EDW Tables */}
      {workbenchTab === 'views' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch xl:flex-1 xl:min-h-0 xl:grid-rows-[minmax(0,1fr)]">
          <section className="xl:col-span-6 neo-surface p-0 overflow-hidden min-w-0 flex flex-col xl:min-h-0">
            <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Star Materialized Views · phm_star
              </h3>
              <span className="font-data text-[10px] text-ghost">{schema?.starMatViews.length ?? 0} views</span>
            </div>
            <div className="min-h-[260px] max-h-[60vh] xl:max-h-none xl:flex-1 overflow-y-auto scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                  <TableRow>
                    <TableHead>View Name</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead className="text-right">Rows</TableHead>
                    <TableHead className="text-right">Size</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(schema?.starMatViews ?? []).map((mv) => (
                    <TableRow key={mv.view_name}>
                      <TableCell className="font-data text-xs text-bright max-w-[200px] truncate" title={mv.view_name}>{mv.view_name}</TableCell>
                      <TableCell>
                        <span className={`sig-chip text-[8.5px] ${mv.is_populated ? 'optimal' : 'critical'}`}>
                          {mv.is_populated ? 'Populated' : 'Unpopulated'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">
                        {mv.approx_rows.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-data text-[11px] text-ghost tabular-nums">
                        {fmtBytes(mv.size_bytes)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="xl:col-span-6 neo-surface p-0 overflow-hidden min-w-0 flex flex-col xl:min-h-0">
            <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between shrink-0">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                EDW Scale — Largest Tables · phm_edw
              </h3>
              <span className="font-data text-[10px] text-ghost">Top 12 by row count</span>
            </div>
            <div className="min-h-[260px] max-h-[60vh] xl:max-h-none xl:flex-1 overflow-y-auto scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                  <TableRow>
                    <TableHead>Table</TableHead>
                    <TableHead className="text-right">Approx Rows</TableHead>
                    <TableHead className="text-right">Disk Size</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(schema?.edwTopTables ?? []).map((t) => (
                    <TableRow key={t.table_name}>
                      <TableCell className="font-data text-xs text-bright truncate max-w-[220px]">{t.table_name}</TableCell>
                      <TableCell className="text-right font-data text-xs font-bold tabular-nums">
                        {t.approx_rows.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-data text-[11px] text-ghost tabular-nums">
                        {fmtBytes(t.size_bytes)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        </div>
      )}

      {/* Tab 2: ETL Run History + Searchable Migration Ledger */}
      {workbenchTab === 'ledgers' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch xl:flex-1 xl:min-h-0 xl:grid-rows-[minmax(0,1fr)]">
          <section className="xl:col-span-6 neo-surface p-0 overflow-hidden min-w-0 flex flex-col xl:min-h-0">
            <div className="px-3 py-2 border-b border-edge/25">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                Recent ETL Execution Ledger · phm_edw.etl_log
              </h3>
            </div>
            <div className="min-h-[260px] max-h-[60vh] xl:max-h-none xl:flex-1 overflow-y-auto scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                  <TableRow>
                    <TableHead>Source / Job</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Rows</TableHead>
                    <TableHead>Timestamp</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {etlLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-6 text-center text-xs text-ghost">
                        No ETL executions recorded yet
                      </TableCell>
                    </TableRow>
                  ) : (
                    etlLogs.map((log, i) => (
                      <TableRow key={`${log.source_system}-${i}`}>
                        <TableCell className="font-data text-xs text-bright max-w-[160px] truncate">{log.source_system}</TableCell>
                        <TableCell>
                          <span className={`sig-chip text-[8.5px] ${log.load_status === 'success' ? 'optimal' : 'caution'}`}>
                            {log.load_status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-data text-xs tabular-nums">
                          {Number(log.rows_inserted ?? 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="font-data text-[10.5px] text-ghost whitespace-nowrap">
                          {fmtDateTime(log.created_at)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="xl:col-span-6 neo-surface p-0 overflow-hidden min-w-0 flex flex-col xl:min-h-0">
            <div className="px-3 py-1.5 border-b border-edge/25 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Migration Ledger · public._migrations
              </h3>
              <div className="relative w-48">
                <Search size={11} className="absolute left-2 top-2 text-ghost" />
                <Input
                  value={migrationSearch}
                  onChange={(e) => setMigrationSearch(e.target.value)}
                  placeholder="Search migrations..."
                  className="pl-6 h-6 text-xs"
                />
              </div>
            </div>
            <div className="min-h-[260px] max-h-[60vh] xl:max-h-none xl:flex-1 overflow-y-auto scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                  <TableRow>
                    <TableHead>Migration</TableHead>
                    <TableHead className="text-right">Applied</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMigrations.map((m) => (
                    <TableRow key={m.migration_name}>
                      <TableCell className="font-data text-xs text-bright truncate max-w-[260px]">{m.migration_name}</TableCell>
                      <TableCell className="text-right font-data text-[10.5px] text-ghost whitespace-nowrap">
                        {fmtDate(m.applied_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        </div>
      )}

      {/* Pre-Flight Dry-Run Blast-Radius Action Guard */}
      <AdminActionGuard
        open={Boolean(dryRunPreview)}
        onOpenChange={(o) => { if (!o) setDryRunPreview(null); }}
        tier={dryRunPreview?.job === 'full_pipeline' ? 2 : 1}
        confirmPhrase={dryRunPreview?.job === 'full_pipeline' ? 'RUN-FULL-ETL' : undefined}
        title={dryRunPreview ? `Queue Async ETL Pipeline: ${dryRunPreview.job}` : 'Queue ETL Pipeline'}
        description="Dispatches the ETL workflow onto the BullMQ background worker queue so API traffic remains non-blocking."
        confirmLabel="Queue Async Job"
        pending={runMut.isPending}
        impactItems={
          dryRunPreview
            ? [
                { label: 'Active Patients', value: dryRunPreview.activePatients, tone: 'info' },
                { label: 'Est. Runtime', value: `~${dryRunPreview.estimatedSeconds}s`, tone: 'caution' },
                { label: 'Target Mat Views', value: dryRunPreview.targetViews.length },
                { label: 'Active Star Locks', value: dryRunPreview.activeLocks, tone: dryRunPreview.activeLocks > 0 ? 'critical' : 'optimal' },
              ]
            : []
        }
        warnings={dryRunPreview?.warnings ?? []}
        onConfirm={({ reason }) => {
          if (!dryRunPreview) return;
          runMut.mutate({ job: dryRunPreview.job, reason });
        }}
      />
    </div>
  );
}
