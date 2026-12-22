// =============================================================================
// Medgnosis API — Audit trail plugin
// Logs all mutating API calls to the audit_log table for compliance.
// =============================================================================

import type { FastifyInstance, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import { writeAuditLog } from '../services/auditLog.js';
import { enqueueAuditOutbox } from '../services/auditOutbox.js';

declare module 'fastify' {
  interface FastifyRequest {
    auditLog: (action: string, resourceType: string, resourceId?: string, details?: Record<string, unknown>) => Promise<void>;
  }
}

async function auditPlugin(fastify: FastifyInstance): Promise<void> {
  // Use null as initial value — Fastify decorateRequest with a function reference
  // shares it across all requests on the prototype, so `this` binding is unreliable.
  // Instead, assign the closure per-request in an onRequest hook.
  fastify.decorateRequest('auditLog', async () => { /* replaced per-request */ });

  fastify.addHook('onRequest', async (request: FastifyRequest) => {
    request.auditLog = async (
      action: string,
      resourceType: string,
      resourceId?: string,
      details?: Record<string, unknown>,
    ): Promise<void> => {
      const userId = (request.user as { sub?: string } | undefined)?.sub ?? null;
      const ipAddress = request.ip;
      const userAgent = request.headers['user-agent'] ?? null;
      const entry = { userId, action, resourceType, resourceId, details, ipAddress, userAgent };

      try {
        await writeAuditLog(entry);
      } catch (err) {
        const queued = await enqueueAuditOutbox(entry);
        request.log.error(
          { err, auditOutboxQueued: queued, action, resourceType },
          queued
            ? 'Audit DB write failed; persisted to durable Redis outbox for replay'
            : 'Failed to write audit log to DB and Redis outbox',
        );
      }
    };
  });
}

export default fp(auditPlugin, { name: 'audit' });
