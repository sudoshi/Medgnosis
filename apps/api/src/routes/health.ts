// =============================================================================
// Medgnosis API — Health check route
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';
import { getDeepDependencyHealth } from '../services/systemHealth.js';

export default async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  // Fast public liveness/readiness check (SELECT 1 only)
  fastify.get('/health', async (_request, reply) => {
    let dbOk = false;
    try {
      await sql`SELECT 1`;
      dbOk = true;
    } catch {
      // db unreachable
    }

    const status = dbOk ? 'healthy' : 'degraded';
    const statusCode = dbOk ? 200 : 503;

    return reply.status(statusCode).send({
      status,
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      services: {
        database: dbOk ? 'up' : 'down',
      },
    });
  });

  // Deep dependency health check (GC-25 / E2 — admin-authenticated)
  fastify.get(
    '/health/deps',
    { preHandler: [fastify.authenticate, fastify.requireRole(['admin', 'super_admin'])] },
    async (_request, reply) => {
      const report = await getDeepDependencyHealth();
      const statusCode = report.status === 'unhealthy' ? 503 : 200;
      return reply.status(statusCode).send({
        success: report.status !== 'unhealthy',
        data: report,
      });
    },
  );
}
