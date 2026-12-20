// =============================================================================
// Admin — ETL & Database Tab (Live Pipeline Runner, Star Schema & EDW Scale)
// =============================================================================

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  RefreshCw,
  Play,
  Database,
  CheckCircle2,
  AlertTriangle,
  Search,
  Layers,
  Activity,
} from 'lucide-react';
import { useToast } from '../../stores/ui.js';
import { api, apiErrorMessage } from '../../services/api.js';
import { fmtDate, fmtDateTime } from './helpers.js';
import type { EtlLog, Migration, StarCounts } from './types.js';
import { QueryError } from '../../components/QueryError.js';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface MatViewInfo {
  view_name: string;
  is_populated: boolean;
  approx_rows: number;
}

interface EdwTableInfo {
  table_name: string;
  approx_rows: number;
}

interface EtlRunStep {
  name: string;
  status: 'ok' | 'error';
  duration_ms: number;
  detail?: string;
}

interface EtlRunResponse {
  job: string;
  status: 'success' | 'partial';
  total_duration_ms: number;
  steps: EtlRunStep[];
}

export function EtlTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const [migrationSearch, setMigrationSearch] = useState('');
  const [lastRun, setLastRun] = useState<EtlRunResponse | null>(null);
  const [activeJob, setActiveJob] = useState<string | null>(null);

  const { data: etlData, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'etl-status'],
    queryFn: () => api.get('/admin/etl-status'),
    staleTime: 60_000,
  });

  const payload = (
    etlData as {
      data?: {
        etl_logs: EtlLog[];
        migrations: Migration[];
        star_counts: StarCounts;
        mat_views?: MatViewInfo[];
        edw_tables?: EdwTableInfo[];
      };
    }
  )?.data;

  const etlLogs = payload?.etl_logs ?? [];
  const migrations = payload?.migrations ?? [];
  const counts = payload?.star_counts;
  const matViews = payload?.mat_views ?? [];
  const edwTables = payload?.edw_tables ?? [];

  const filteredMigrations = useMemo(() => {
    const q = migrationSearch.trim().toLowerCase();
    if (!q) return migrations;
    return migrations.filter((m) => m.migration_name.toLowerCase().includes(q));
  }, [migrations, migrationSearch]);

  const refreshMut = useMutation({
    mutationFn: () => api.post<{ results?: Array<{ view: string; status: string; duration_ms?: number; error?: string }> }>('/admin/refresh-mat-views', {}),
    onMutate: () => setActiveJob('mat_views'),
    onSuccess: (res) => {
      const results = res.data?.results ?? [];
      if (results.length > 0) {
        setLastRun({
          job: 'mat_views',
          status: results.every((r) => r.status === 'ok') ? 'success' : 'partial',
          total_duration_ms: results.reduce((s, r) => s + Number(r.duration_ms ?? 0), 0),
          steps: results.map((r) => ({
            name: r.view,
            status: r.status === 'ok' ? 'ok' : 'error',
            duration_ms: Number(r.duration_ms ?? 0),
            detail: r.error,
          })),
        });
      }
      toast.success('Materialized views refreshed');
      qc.invalidateQueries({ queryKey: ['admin', 'etl-status'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Refresh failed')),
    onSettled: () => setActiveJob(null),
  });

  const runJobMut = useMutation({
    mutationFn: (job: 'measures' | 'cohort_flags' | 'full_pipeline') =>
      api.post<EtlRunResponse>('/admin/etl/run', { job }),
    onMutate: (job) => setActiveJob(job),
    onSuccess: (res) => {
      if (res.data) {
        setLastRun(res.data);
        toast.success(`ETL job "${res.data.job}" completed in ${(res.data.total_duration_ms / 1000).toFixed(1)}s`);
      }
      qc.invalidateQueries({ queryKey: ['admin', 'etl-status'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'ETL pipeline execution failed')),
    onSettled: () => setActiveJob(null),
  });

  const starRows = counts
    ? [
        { table: 'fact_patient_composite',     rows: counts.composite_rows   },
        { table: 'fact_patient_bundle',        rows: counts.bundle_rows      },
        { table: 'fact_patient_bundle_detail', rows: counts.detail_rows      },
        { table: 'dim_patient',                rows: counts.dim_patient_rows },
        { table: 'dim_provider',               rows: counts.dim_provider_rows },
        { table: 'dim_bundle',                 rows: counts.dim_bundle_rows  },
      ]
    : [];

  const isAnyRunning = refreshMut.isPending || runJobMut.isPending;

  return (
    <div className="space-y-3.5 animate-fade-up">
      {/* Live ETL Pipeline Command Bar */}
      <div className="neo-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
            <Database size={16} strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-bright">ETL &amp; Database Operations</h2>
            <p className="text-[11px] text-dim">
              On-demand star schema refresh, quality measure evaluation, cohort safety flags, and migration ledger
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refreshMut.mutate()}
            disabled={isAnyRunning}
            className="gap-1.5"
          >
            <RefreshCw className={activeJob === 'mat_views' ? 'animate-spin' : ''} />
            Refresh mat views
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => runJobMut.mutate('measures')}
            disabled={isAnyRunning}
            className="gap-1.5"
          >
            <Activity className={activeJob === 'measures' ? 'animate-pulse' : ''} />
            Re-evaluate measures
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => runJobMut.mutate('cohort_flags')}
            disabled={isAnyRunning}
            className="gap-1.5"
          >
            <Layers className={activeJob === 'cohort_flags' ? 'animate-pulse' : ''} />
            Recompute cohort flags
          </Button>
          <Button
            size="sm"
            onClick={() => runJobMut.mutate('full_pipeline')}
            disabled={isAnyRunning}
            className="gap-1.5"
          >
            <Play />
            {activeJob === 'full_pipeline' ? 'Running pipeline...' : 'Run full pipeline'}
          </Button>
        </div>
      </div>

      {/* Live Execution Result Banner */}
      {lastRun && (
        <div className="neo-surface p-3.5 space-y-2 border border-info/35">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-bright">
              {lastRun.status === 'success' ? (
                <CheckCircle2 size={14} className="text-emerald" />
              ) : (
                <AlertTriangle size={14} className="text-amber" />
              )}
              <span>
                Last Execution: <span className="font-data text-info">{lastRun.job}</span>
              </span>
            </div>
            <span className="font-data text-[11px] text-dim tabular-nums">
              {lastRun.steps.filter((s) => s.status === 'ok').length}/{lastRun.steps.length} steps OK ·{' '}
              {(lastRun.total_duration_ms / 1000).toFixed(2)}s
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5">
            {lastRun.steps.map((step) => (
              <div key={step.name} className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <div className="font-data text-bright truncate">{step.name}</div>
                  {step.detail && <div className="text-[10px] text-dim truncate">{step.detail}</div>}
                </div>
                <span
                  className={`font-data text-[10px] font-bold shrink-0 tabular-nums ${
                    step.status === 'ok' ? 'text-emerald' : 'text-crimson'
                  }`}
                >
                  {step.status === 'ok' ? `${step.duration_ms}ms` : 'ERR'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 1: Star Schema Health + EDW Warehouse Scale */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        <div className="lg:col-span-6 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold text-info uppercase tracking-[0.09em]">
              Star Schema Health
            </h3>
            <span className="font-data text-[10px] text-ghost">phm_star</span>
          </div>
          <div className="p-3">
            {isLoading ? (
              <p className="text-xs text-dim py-4">Loading...</p>
            ) : isError ? (
              <QueryError what="ETL & database status" onRetry={() => void refetch()} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Table</TableHead>
                    <TableHead className="text-right">Row count</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {starRows.map(({ table, rows }) => (
                    <TableRow key={table}>
                      <TableCell><span className="font-data text-xs text-dim">{table}</span></TableCell>
                      <TableCell className="text-right">
                        <span className="font-data text-xs font-bold text-bright tabular-nums">
                          {Number(rows).toLocaleString()}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold text-emerald uppercase tracking-[0.09em]">
              EDW Warehouse &amp; Materialized Views
            </h3>
            <span className="font-data text-[10px] text-ghost">
              {matViews.length} matviews · phm_edw
            </span>
          </div>
          <div className="p-3 space-y-3">
            {edwTables.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {edwTables.slice(0, 8).map((t) => (
                  <div key={t.table_name} className="neo-well px-2.5 py-1.5">
                    <div className="font-data text-[10px] text-dim truncate">{t.table_name}</div>
                    <div className="font-data text-xs font-extrabold text-bright tabular-nums mt-0.5">
                      {t.approx_rows >= 1_000_000_000
                        ? `${(t.approx_rows / 1_000_000_000).toFixed(2)}B`
                        : t.approx_rows >= 1_000_000
                          ? `${(t.approx_rows / 1_000_000).toFixed(1)}M`
                          : t.approx_rows.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {matViews.length > 0 ? (
              <div className="divide-y divide-edge/15 max-h-52 overflow-y-auto scrollbar-thin">
                {matViews.map((mv) => (
                  <div key={mv.view_name} className="flex items-center justify-between py-1.5 text-xs">
                    <span className="font-data text-dim truncate pr-2">{mv.view_name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-data text-[11px] text-bright tabular-nums">
                        {mv.approx_rows.toLocaleString()}
                      </span>
                      <span className={`sig-chip text-[8.5px] ${mv.is_populated ? 'optimal' : 'caution'}`}>
                        {mv.is_populated ? 'Populated' : 'Empty'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-dim py-2">
                Live materialized view catalog populates on active Postgres connections.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Recent ETL Runs + Searchable Migration History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        <div className="lg:col-span-7 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold text-bright uppercase tracking-[0.09em]">
              Recent ETL Runs
            </h3>
            <span className="font-data text-[10px] text-ghost">phm_edw.etl_log</span>
          </div>
          <div className="p-3">
            {isError ? (
              <QueryError what="recent ETL runs" onRetry={() => void refetch()} />
            ) : etlLogs.length === 0 ? (
              <p className="text-xs text-dim text-center py-6">No ETL runs recorded</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>System</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Rows / Steps</TableHead>
                    <TableHead className="text-right">Timestamp</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {etlLogs.map((log, i) => (
                    <TableRow key={i}>
                      <TableCell><span className="font-data text-xs text-bright">{log.source_system}</span></TableCell>
                      <TableCell>
                        <span
                          className={`sig-chip text-[9px] ${
                            log.load_status === 'success' ? 'optimal' : 'caution'
                          }`}
                        >
                          {log.load_status}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="font-data text-xs text-bright tabular-nums">
                          {Number(log.rows_inserted).toLocaleString()}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="font-data text-[11px] text-ghost whitespace-nowrap tabular-nums">
                          {fmtDateTime(log.created_at)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between gap-2">
            <h3 className="text-[10px] font-extrabold text-bright uppercase tracking-[0.09em]">
              Migration History ({migrations.length})
            </h3>
            <div className="relative w-44">
              <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-ghost" />
              <input
                type="search"
                value={migrationSearch}
                onChange={(e) => setMigrationSearch(e.target.value)}
                placeholder="Filter migrations..."
                className="w-full pl-6 pr-2 py-0.5 text-[11px] rounded bg-[var(--bg-well)] border border-edge/25 text-bright placeholder:text-ghost focus:outline-none focus:border-info/60"
              />
            </div>
          </div>
          <div className="p-3">
            {isError ? (
              <QueryError what="migration history" onRetry={() => void refetch()} />
            ) : filteredMigrations.length === 0 ? (
              <p className="text-xs text-dim text-center py-6">No migrations tracked</p>
            ) : (
              <div className="divide-y divide-edge/15 max-h-64 overflow-y-auto scrollbar-thin">
                {filteredMigrations.map((m) => (
                  <div key={m.migration_name} className="flex items-center justify-between py-2 text-xs">
                    <span className="font-data text-dim truncate pr-2">{m.migration_name}</span>
                    <span className="font-data text-[10.5px] text-ghost shrink-0 tabular-nums">
                      {fmtDate(m.applied_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
