// =============================================================================
// Medgnosis API — Async BullMQ ETL Pipeline Worker & Dry-Run Estimator
// Moves heavy star-schema, measure, and cohort-flag pipelines off blocking
// HTTP requests while preserving a deterministic single execution engine.
// =============================================================================

import { Queue, Worker } from 'bullmq';
import { sql } from '@medgnosis/db';
import { connection } from './rules-engine.js';
import { getMeasureEvaluator } from '../services/measureEvaluator.js';
import { ensureStandardCohorts, runCohortFlags } from '../services/cohortFlags.js';

export const ETL_PIPELINE_QUEUE_NAME = 'medgnosis-etl-pipeline';

export type EtlJobKind = 'mat_views' | 'measures' | 'cohort_flags' | 'full_pipeline';

export interface EtlRunStep {
  name: string;
  status: 'ok' | 'error';
  duration_ms: number;
  detail?: string;
}

export interface EtlExecutionResult {
  job: EtlJobKind;
  status: 'success' | 'partial';
  total_duration_ms: number;
  steps: EtlRunStep[];
}

export interface EtlJobPayload {
  job: EtlJobKind;
  triggeredBy: string;
  reason?: string;
}

export interface EtlDryRunEstimate {
  job: EtlJobKind;
  estimatedSeconds: number;
  targetViews: string[];
  targetFacts: string[];
  activePatients: number;
  activeLocks: number;
  warnings: string[];
}

const DEFAULT_STAR_MAT_VIEWS = [
  'mv_patient_dashboard',
  'mv_bundle_compliance_by_provider',
  'mv_population_overview',
  'mv_care_gap_worklist',
  'mv_population_by_condition',
  'mv_provider_scorecard',
  'mv_patient_risk_tier',
];

export const etlPipelineQueue = new Queue<EtlJobPayload, EtlExecutionResult>(
  ETL_PIPELINE_QUEUE_NAME,
  {
    connection,
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 100 },
    },
  },
);

export async function refreshAllStarMatViews(): Promise<EtlRunStep[]> {
  const mvRows = await sql<{ matviewname: string }[]>`
    SELECT matviewname FROM pg_matviews WHERE schemaname = 'phm_star' ORDER BY matviewname
  `.catch(() => [] as { matviewname: string }[]);

  const viewNames =
    Array.isArray(mvRows) && mvRows.length > 0
      ? mvRows.map((r) => r.matviewname)
      : DEFAULT_STAR_MAT_VIEWS;

  const steps: EtlRunStep[] = [];
  for (const viewName of viewNames) {
    const t0 = Date.now();
    const qualified = `phm_star.${viewName}`;
    try {
      await sql.unsafe(`REFRESH MATERIALIZED VIEW CONCURRENTLY ${qualified}`).catch(async () => {
        await sql.unsafe(`REFRESH MATERIALIZED VIEW ${qualified}`);
      });
      steps.push({ name: qualified, status: 'ok', duration_ms: Date.now() - t0 });
    } catch (err) {
      steps.push({
        name: qualified,
        status: 'error',
        duration_ms: Date.now() - t0,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return steps;
}

export async function executeEtlJob(job: EtlJobKind): Promise<EtlExecutionResult> {
  const startedAt = new Date();
  const totalStart = Date.now();
  const steps: EtlRunStep[] = [];
  let rowsAffected = 0;

  if (job === 'mat_views' || job === 'full_pipeline') {
    const mvSteps = await refreshAllStarMatViews();
    steps.push(...mvSteps);
    rowsAffected += mvSteps.filter((s) => s.status === 'ok').length;
  }

  if (job === 'measures' || job === 'full_pipeline') {
    const t0 = Date.now();
    try {
      await getMeasureEvaluator().refresh();
      steps.push({
        name: 'quality_measure_evaluator',
        status: 'ok',
        duration_ms: Date.now() - t0,
        detail: 'fact_measure_result refreshed',
      });
      rowsAffected += 1;
    } catch (err) {
      steps.push({
        name: 'quality_measure_evaluator',
        status: 'error',
        duration_ms: Date.now() - t0,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (job === 'cohort_flags' || job === 'full_pipeline') {
    const t0 = Date.now();
    try {
      await ensureStandardCohorts();
      const res = await runCohortFlags();
      rowsAffected += res.cohort;
      steps.push({
        name: 'cohort_safety_flags',
        status: 'ok',
        duration_ms: Date.now() - t0,
        detail: `${res.cohort} patients evaluated (GFR<30: ${res.byFlag.GFR_LOW ?? 0}, ACE/ARB no BMP: ${res.byFlag.NEW_ACEARB_NO_BMP ?? 0}, K>=5.5: ${res.byFlag.HYPERKALEMIA ?? 0})`,
      });
    } catch (err) {
      steps.push({
        name: 'cohort_safety_flags',
        status: 'error',
        duration_ms: Date.now() - t0,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const allOk = steps.every((s) => s.status === 'ok');
  const totalDurationMs = Date.now() - totalStart;

  await sql`
    INSERT INTO phm_edw.etl_log (source_system, load_start_timestamp, load_end_timestamp, rows_inserted, load_status, error_message)
    VALUES (
      ${`etl_${job}`},
      ${startedAt},
      NOW(),
      ${rowsAffected},
      ${allOk ? 'success' : 'partial'},
      ${allOk ? null : steps.filter((s) => s.status !== 'ok').map((s) => `${s.name}: ${s.detail}`).join('; ').slice(0, 1800)}
    )
  `.catch(() => undefined);

  return {
    job,
    status: allOk ? 'success' : 'partial',
    total_duration_ms: totalDurationMs,
    steps,
  };
}

export async function estimateEtlDryRun(job: EtlJobKind): Promise<EtlDryRunEstimate> {
  const [mvRows, patientRows, lockRows] = await Promise.all([
    sql<{ matviewname: string }[]>`
      SELECT matviewname FROM pg_matviews WHERE schemaname = 'phm_star' ORDER BY matviewname
    `.catch(() => [] as { matviewname: string }[]),
    sql<{ count: string }[]>`
      SELECT GREATEST(0, COALESCE(c.reltuples, 0))::bigint::text AS count
      FROM pg_class c
      JOIN pg_namespace n ON n.nspname = 'phm_edw' AND n.oid = c.relnamespace
      WHERE c.relname = 'patient'
    `.catch(() => [{ count: '0' }]),
    sql<{ count: string }[]>`
      SELECT COUNT(*)::text AS count
      FROM pg_locks l
      JOIN pg_class c ON c.oid = l.relation
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'phm_star'
        AND l.mode ILIKE '%Exclusive%'
    `.catch(() => [{ count: '0' }]),
  ]);

  const targetViews =
    job === 'mat_views' || job === 'full_pipeline'
      ? (mvRows.length > 0 ? mvRows.map((r) => `phm_star.${r.matviewname}`) : DEFAULT_STAR_MAT_VIEWS.map((v) => `phm_star.${v}`))
      : [];

  const targetFacts: string[] = [];
  if (job === 'measures' || job === 'full_pipeline') targetFacts.push('phm_star.fact_measure_result');
  if (job === 'cohort_flags' || job === 'full_pipeline') {
    targetFacts.push('phm_edw.cohort_definition', 'phm_edw.patient_flag');
  }

  const activePatients = Number(patientRows[0]?.count ?? 0);
  const activeLocks = Number(lockRows[0]?.count ?? 0);
  const warnings: string[] = [];

  if (activeLocks > 0) {
    warnings.push(`${activeLocks} active exclusive lock(s) detected on phm_star; refresh may wait.`);
  }
  if (job === 'full_pipeline' && activePatients > 100_000) {
    warnings.push(
      `Full pipeline executes across ~${activePatients.toLocaleString()} patients; prefer off-peak execution via async worker queue.`,
    );
  }
  if (job === 'mat_views' || job === 'full_pipeline') {
    warnings.push('Views without unique indexes fall back from CONCURRENTLY to table-level ACCESS EXCLUSIVE refresh.');
  }

  const estimatedSeconds =
    job === 'full_pipeline' ? 95 : job === 'mat_views' ? 40 : job === 'measures' ? 35 : 20;

  return {
    job,
    estimatedSeconds,
    targetViews,
    targetFacts,
    activePatients,
    activeLocks,
    warnings,
  };
}

export async function enqueueEtlJob(payload: EtlJobPayload): Promise<{ jobId: string; state: 'queued'; queuedAt: string }> {
  const job = await etlPipelineQueue.add(payload.job, payload);
  return {
    jobId: String(job.id ?? ''),
    state: 'queued',
    queuedAt: new Date(job.timestamp).toISOString(),
  };
}

export async function getEtlJobStatus(jobId: string) {
  const job = await etlPipelineQueue.getJob(jobId);
  if (!job) return null;
  const state = await job.getState();
  const normalizedState: 'queued' | 'active' | 'completed' | 'failed' =
    state === 'completed'
      ? 'completed'
      : state === 'failed'
        ? 'failed'
        : state === 'active'
          ? 'active'
          : 'queued';

  return {
    jobId: String(job.id ?? jobId),
    job: job.data?.job ?? job.name,
    state: normalizedState,
    queuedAt: new Date(job.timestamp).toISOString(),
    startedAt: job.processedOn ? new Date(job.processedOn).toISOString() : null,
    finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    result: normalizedState === 'completed' ? job.returnvalue : undefined,
    error: normalizedState === 'failed' ? (job.failedReason ?? 'Job failed') : undefined,
  };
}

export function startEtlPipelineWorker(): Worker<EtlJobPayload, EtlExecutionResult> {
  const worker = new Worker<EtlJobPayload, EtlExecutionResult>(
    ETL_PIPELINE_QUEUE_NAME,
    async (job) => {
      return executeEtlJob(job.data.job);
    },
    { connection, concurrency: 1 },
  );
  worker.on('failed', (job, err) => {
    console.error(`[etl-pipeline] Job ${job?.id ?? '?'} failed:`, err.message);
  });
  return worker;
}
