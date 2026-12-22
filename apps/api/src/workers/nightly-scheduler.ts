// =============================================================================
// Medgnosis API — Nightly Scheduler Worker
// Runs on a cron schedule and enqueues batch jobs for:
//   - Rule evaluation for all active patients
//   - Risk score recalculation
//   - Measure recalculation
// =============================================================================

import { Worker, Queue } from 'bullmq';
import { sql } from '@medgnosis/db';
import { connection, rulesQueue, type RulesJobData } from './rules-engine.js';
import { aiInsightsQueue, type InsightJobData } from './ai-insights-worker.js';
import { measureQueue, type MeasureJobData } from './measure-calculator.js';
import { finderQueue, type FinderJobData } from './population-finder.js';
import { loopsQueue, riskQueue, type LoopsJobData, type RiskJobData } from './close-the-loop.js';
import { ampQueue, mtmQueue, autoOrdersQueue, type AnticipatoryJobData } from './anticipatory.js';
import { recomputeClinicalExclusions } from '../services/exclusionEngine.js';
import { dqQueue, cohortFlagsQueue, type DqJobData } from './data-quality.js';
import { enqueueDueEhrBulkExports } from './ehr-bulk-import.js';
import {
  dispatchEhrSyncAlertSnapshot,
  ehrSyncAlertAuditDetails,
  isEhrSyncAlertNightlyEnabled,
} from '../services/ehr/syncAlerts.js';
import {
  dispatchSystemAlertSnapshot,
  systemAlertAuditDetails,
  isSystemAlertNightlyEnabled,
} from '../services/systemAlerts.js';
import { writeSystemAuditLog } from '../services/auditLog.js';
import { drainAuditOutbox } from '../services/auditOutbox.js';
import { runDataRetentionSweep } from '../services/dataRetention.js';
import { etlPipelineQueue } from './etl-pipeline.js';
import {
  NIGHTLY_PATIENT_CURSOR_KEY,
  nightlyPatientBatchSize,
  parseNightlyPatientCursor,
  selectNightlyPatientBatch,
} from './nightlyPatientBatch.js';

export const SCHEDULER_QUEUE_NAME = 'medgnosis-nightly';

export const schedulerQueue = new Queue(SCHEDULER_QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: { count: 30 },
    removeOnFail: { count: 100 },
  },
});

async function processNightlyJob(): Promise<void> {
  console.info('[nightly] Starting nightly batch...');

  // 1. Next window of the rotating active-patient sweep
  const redis = await schedulerQueue.client;
  const cursor = parseNightlyPatientCursor(await redis.get(NIGHTLY_PATIENT_CURSOR_KEY));
  const batchSize = nightlyPatientBatchSize(process.env['NIGHTLY_PATIENT_BATCH_SIZE']);
  const { patients, nextCursor, wrapped } = await selectNightlyPatientBatch(cursor, batchSize);

  console.info(
    `[nightly] Processing ${patients.length} active patients after cursor ${cursor}`
      + (wrapped ? ' (rotation wrapped)' : ''),
  );

  // 2. Enqueue rules evaluation for each patient
  const rulesJobs = patients.map((p) => ({
    name: `rules-${p.patient_id}`,
    data: {
      patientId: String(p.patient_id),
      orgId: String(p.org_id ?? ''),
      triggeredBy: 'nightly_batch' as const,
    } satisfies RulesJobData,
  }));

  if (rulesJobs.length > 0) {
    await rulesQueue.addBulk(rulesJobs);
    console.info(`[nightly] Enqueued ${rulesJobs.length} rules jobs`);
  }

  // 3. Enqueue risk score recalculation for each patient
  const riskJobs = patients.map((p) => ({
    name: `risk-${p.patient_id}`,
    data: {
      patientId: String(p.patient_id),
      type: 'risk_stratification' as const,
    } satisfies InsightJobData,
  }));

  if (riskJobs.length > 0) {
    await aiInsightsQueue.addBulk(riskJobs);
    console.info(`[nightly] Enqueued ${riskJobs.length} risk score jobs`);
  }

  // Advance only after both queues accepted the window, so a failed night
  // re-evaluates the same patients instead of silently skipping them.
  await redis.set(NIGHTLY_PATIENT_CURSOR_KEY, String(nextCursor));

  // 4. Recompute clinical exclusions before enqueuing the measure refresh so
  //    the refresh reads corrected gap_status values from bundle_detail.
  const exclusions = await recomputeClinicalExclusions();
  console.info(
    `[nightly] exclusions recomputed: +${exclusions.newlyExcluded} / reverted ${exclusions.revertedToOpen}`,
  );

  // 5. Enqueue measure recalculation
  await measureQueue.add('nightly-measures', {
    triggerType: 'nightly',
  } satisfies MeasureJobData);

  // 6. Enqueue a single population-finder sweep (self-scopes to the cohort)
  await finderQueue.add('nightly-finder', {
    triggeredBy: 'nightly_batch',
  } satisfies FinderJobData);
  console.info('[nightly] Enqueued population-finder sweep');

  // 7. Close-the-Loop scan + population risk-model run (single self-scoping jobs)
  await loopsQueue.add('nightly-loops', { triggeredBy: 'nightly_batch' } satisfies LoopsJobData);
  await riskQueue.add('nightly-risk', { triggeredBy: 'nightly_batch' } satisfies RiskJobData);
  console.info('[nightly] Enqueued Close-the-Loop scan + risk-model run');

  // 7. Anticipatory care: AMP sweep + MTM scan nightly; Auto-Orders generation
  // on the 1st of the month (orders are future-dated, so monthly cadence suffices).
  await ampQueue.add('nightly-amp', { triggeredBy: 'nightly_batch' } satisfies AnticipatoryJobData);
  await mtmQueue.add('nightly-mtm', { triggeredBy: 'nightly_batch' } satisfies AnticipatoryJobData);
  if (new Date().getUTCDate() === 1) {
    await autoOrdersQueue.add('monthly-autoorders', { triggeredBy: 'monthly_batch' } satisfies AnticipatoryJobData);
    console.info('[nightly] Enqueued monthly Auto-Orders generation');
  }
  console.info('[nightly] Enqueued AMP sweep + MTM scan');

  // 8. Data-quality anomaly scan + cohort high-risk flag computation
  await dqQueue.add('nightly-dq', { triggeredBy: 'nightly_batch' } satisfies DqJobData);
  await cohortFlagsQueue.add('nightly-cohort-flags', { triggeredBy: 'nightly_batch' } satisfies DqJobData);
  console.info('[nightly] Enqueued DQ scan + cohort flags');

  // 8b. Capture nightly per-patient open-gap snapshots for real Care Lists trend sparklines (GC-18 / D9)
  try {
    const snapRes = await sql<{ captured: number }[]>`
      WITH agg AS (
        SELECT
          patient_id,
          COUNT(*) FILTER (WHERE gap_status IN ('open', 'identified', 'in_progress'))::int AS open_gap_count,
          COUNT(*) FILTER (WHERE gap_status IN ('open', 'identified') AND due_date < NOW())::int AS overdue_gap_count,
          COUNT(*) FILTER (WHERE gap_status = 'in_progress')::int AS in_progress_count
        FROM phm_edw.care_gap
        WHERE active_ind = 'Y'
          AND gap_status IN ('open', 'identified', 'in_progress')
        GROUP BY patient_id
      ),
      upserted AS (
        INSERT INTO phm_star.fact_patient_gap_snapshot (
          patient_id, snapshot_date, open_gap_count, overdue_gap_count, in_progress_count
        )
        SELECT patient_id, CURRENT_DATE, open_gap_count, overdue_gap_count, in_progress_count
        FROM agg
        ON CONFLICT (patient_id, snapshot_date)
        DO UPDATE SET
          open_gap_count = EXCLUDED.open_gap_count,
          overdue_gap_count = EXCLUDED.overdue_gap_count,
          in_progress_count = EXCLUDED.in_progress_count
        RETURNING 1
      )
      SELECT COUNT(*)::int AS captured FROM upserted
    `;
    console.info(`[nightly] Patient gap snapshots captured: ${snapRes[0]?.captured ?? 0}`);
  } catch (err) {
    console.warn('[nightly] Patient gap snapshot skipped:', err instanceof Error ? err.message : String(err));
  }

  // 8c. Enqueue nightly star-schema materialized-view refresh (GC-29 / E6)
  try {
    await etlPipelineQueue.add('nightly-mat-views', {
      job: 'mat_views',
      triggeredBy: 'nightly_scheduler',
      reason: 'Scheduled nightly star-schema materialized view refresh',
    });
    console.info('[nightly] Enqueued star-schema mat_views refresh');
  } catch (err) {
    console.warn('[nightly] Mat-views enqueue skipped:', err instanceof Error ? err.message : String(err));
  }

  // 9. EHR Bulk Data tenant schedules
  const bulkSchedules = await enqueueDueEhrBulkExports();
  console.info(
    '[nightly] EHR Bulk schedules: ' +
      `examined=${bulkSchedules.examined} enqueued=${bulkSchedules.enqueued} ` +
      `skipped=${bulkSchedules.skipped} failed=${bulkSchedules.failed}`,
  );

  // 10. EHR sync alert snapshot to an external operational channel.
  if (isEhrSyncAlertNightlyEnabled()) {
    try {
      const alertDispatch = await dispatchEhrSyncAlertSnapshot();
      await writeSystemAuditLog(
        'ehr_sync_alert_dispatch',
        'ehr_sync_alert',
        'nightly',
        ehrSyncAlertAuditDetails(alertDispatch, 'nightly'),
      );
      console.info(
        '[nightly] EHR sync alerts: ' +
          `status=${alertDispatch.status} reason=${alertDispatch.reason} issues=${alertDispatch.issueCount}`,
      );
    } catch (err) {
      console.error('[nightly] EHR sync alert dispatch failed:', err instanceof Error ? err.message : String(err));
    }
  }

  // 11. System-level operational alert snapshot to an external channel.
  if (isSystemAlertNightlyEnabled()) {
    try {
      const systemAlertDispatch = await dispatchSystemAlertSnapshot();
      await writeSystemAuditLog(
        'system_alert_dispatch',
        'system_alert',
        'nightly',
        systemAlertAuditDetails(systemAlertDispatch, 'nightly'),
      );
      console.info(
        '[nightly] System alerts: ' +
          `status=${systemAlertDispatch.status} reason=${systemAlertDispatch.reason} issues=${systemAlertDispatch.issueCount}`,
      );
    } catch (err) {
      console.error('[nightly] System alert dispatch failed:', err instanceof Error ? err.message : String(err));
    }
  }

  // 12. Drain any queued durable Redis audit outbox entries (GC-28 / E5)
  try {
    const outbox = await drainAuditOutbox(500);
    if (outbox.drained > 0 || outbox.remaining > 0) {
      console.info(
        `[nightly] Audit outbox replay: drained=${outbox.drained} remaining=${outbox.remaining} failed=${outbox.failed}`,
      );
    }
  } catch (err) {
    console.warn('[nightly] Audit outbox drain skipped:', err instanceof Error ? err.message : String(err));
  }

  // 13. Configurable data retention & purge sweep (GC-30 / E7 — opt-in dry-run by default)
  try {
    const retention = await runDataRetentionSweep();
    console.info(
      `[nightly] Data retention sweep: dry_run=${retention.dry_run} staging=${retention.staging_purged}/${retention.staging_candidates} exports=${retention.export_files_purged}/${retention.export_files_candidates} audit_archivable=${retention.audit_archive_candidates}`,
    );
  } catch (err) {
    console.warn('[nightly] Data retention sweep skipped:', err instanceof Error ? err.message : String(err));
  }

  console.info('[nightly] Nightly batch complete.');
}

export function startNightlyScheduler(): Worker {
  const worker = new Worker(
    SCHEDULER_QUEUE_NAME,
    processNightlyJob,
    { connection, concurrency: 1 },
  );

  // Schedule nightly run at 2 AM
  schedulerQueue
    .add(
      'nightly',
      {},
      {
        repeat: {
          pattern: '0 2 * * *', // 2:00 AM daily
        },
      },
    )
    .then(() => console.info('[nightly] Scheduler registered: 2 AM daily'))
    .catch((err) => console.error('[nightly] Failed to register schedule:', err));

  worker.on('completed', (job) => {
    console.info(`[nightly] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[nightly] Job ${job?.id ?? '?'} failed:`, err.message);
  });

  return worker;
}
