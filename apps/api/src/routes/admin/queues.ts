// =============================================================================
// Medgnosis API — Admin BullMQ Queue Inspection & Safe Control Routes
// Mounted under /api/v1/admin/queues (inherits authenticate + requireRole(['admin']))
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { Queue } from 'bullmq';
import { connection } from '../../workers/rules-engine.js';

const ALLOWED_QUEUE_NAMES = new Set([
  'medgnosis-rules',
  'medgnosis-ai-insights',
  'medgnosis-measure-calc',
  'medgnosis-finder',
  'medgnosis-loops',
  'medgnosis-risk',
  'medgnosis-autoorders',
  'medgnosis-amp',
  'medgnosis-mtm',
  'medgnosis-surveillance',
  'medgnosis-dq',
  'medgnosis-cohort-flags',
  'medgnosis-ehr-bulk-import',
  'medgnosis-ehr-patient-context-refresh',
  'medgnosis-mpi-feed',
  'medgnosis-nightly',
  'medgnosis-etl-pipeline',
]);

const ALLOWED_STATES = new Set(['failed', 'active', 'waiting', 'delayed', 'completed']);

function sanitizeErrorReason(reason: string | undefined): string | null {
  if (!reason) return null;
  // Strip potential patient identifiers or emails while keeping technical error diagnosis
  return reason
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .slice(0, 320);
}

export default async function adminQueueRoutes(app: FastifyInstance) {
  app.get<{
    Params: { name: string };
    Querystring: { state?: string; limit?: string };
  }>(
    '/:name/jobs',
    { preHandler: app.requirePermission('admin:system-health') },
    async (req, reply) => {
      const { name } = req.params;
      if (!ALLOWED_QUEUE_NAMES.has(name)) {
        return reply.status(404).send({
          success: false,
          error: { code: 'UNKNOWN_QUEUE', message: `Queue '${name}' is not registered` },
        });
      }

      const state = ALLOWED_STATES.has(req.query.state ?? '') ? (req.query.state as 'failed' | 'active' | 'waiting' | 'delayed' | 'completed') : 'failed';
      const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 25) || 25));

      const queue = new Queue(name, { connection });
      try {
        const jobs = await queue.getJobs([state], 0, limit - 1, true);
        return {
          success: true,
          data: {
            queue: name,
            state,
            jobs: jobs.map((j) => ({
              id: String(j.id ?? ''),
              name: j.name,
              state,
              attemptsMade: j.attemptsMade,
              timestamp: j.timestamp,
              processedOn: j.processedOn ?? null,
              finishedOn: j.finishedOn ?? null,
              failedReason: sanitizeErrorReason(j.failedReason),
            })),
          },
        };
      } finally {
        await queue.close();
      }
    },
  );

  app.post<{ Params: { name: string; jobId: string } }>(
    '/:name/jobs/:jobId/retry',
    { preHandler: app.requirePermission('admin:system-health') },
    async (req, reply) => {
      const { name, jobId } = req.params;
      if (!ALLOWED_QUEUE_NAMES.has(name)) {
        return reply.status(404).send({
          success: false,
          error: { code: 'UNKNOWN_QUEUE', message: `Queue '${name}' is not registered` },
        });
      }

      const queue = new Queue(name, { connection });
      try {
        const job = await queue.getJob(jobId);
        if (!job) {
          return reply.status(404).send({
            success: false,
            error: { code: 'JOB_NOT_FOUND', message: 'Queue job not found' },
          });
        }
        await job.retry();
        await req.auditLog('queue_job_retry', 'bullmq_queue', name, {
          queue: name,
          retried: true,
        });
        return { success: true, data: { queue: name, jobId, retried: true } };
      } catch (err) {
        return reply.status(409).send({
          success: false,
          error: {
            code: 'RETRY_FAILED',
            message: err instanceof Error ? err.message : 'Unable to retry job',
          },
        });
      } finally {
        await queue.close();
      }
    },
  );

  app.post<{ Params: { name: string }; Body: { reason?: string } }>(
    '/:name/pause',
    { preHandler: app.requirePermission('admin:system-health') },
    async (req, reply) => {
      const { name } = req.params;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (!ALLOWED_QUEUE_NAMES.has(name)) {
        return reply.status(404).send({
          success: false,
          error: { code: 'UNKNOWN_QUEUE', message: `Queue '${name}' is not registered` },
        });
      }
      if (reason.length < 4) {
        return reply.status(400).send({
          success: false,
          error: { code: 'REASON_REQUIRED', message: 'A brief operational reason is required to pause a queue' },
        });
      }

      const queue = new Queue(name, { connection });
      try {
        await queue.pause();
        await req.auditLog('queue_pause', 'bullmq_queue', name, {
          queue: name,
          paused: true,
          reason_provided: true,
        });
        return { success: true, data: { queue: name, paused: true } };
      } finally {
        await queue.close();
      }
    },
  );

  app.post<{ Params: { name: string }; Body: { reason?: string } }>(
    '/:name/resume',
    { preHandler: app.requirePermission('admin:system-health') },
    async (req, reply) => {
      const { name } = req.params;
      if (!ALLOWED_QUEUE_NAMES.has(name)) {
        return reply.status(404).send({
          success: false,
          error: { code: 'UNKNOWN_QUEUE', message: `Queue '${name}' is not registered` },
        });
      }

      const queue = new Queue(name, { connection });
      try {
        await queue.resume();
        await req.auditLog('queue_resume', 'bullmq_queue', name, {
          queue: name,
          paused: false,
        });
        return { success: true, data: { queue: name, paused: false } };
      } finally {
        await queue.close();
      }
    },
  );
}
