// =============================================================================
// Route tests — /health (public liveness) & /health/deps (admin-only deep check)
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyRequest, type FastifyReply } from 'fastify';

const { mockSql, mockGetDeepDependencyHealth } = vi.hoisted(() => ({
  mockSql: vi.fn(async () => [{ '?column?': 1 }]),
  mockGetDeepDependencyHealth: vi.fn(),
}));

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));
vi.mock('../services/systemHealth.js', () => ({
  getDeepDependencyHealth: mockGetDeepDependencyHealth,
}));

import healthRoutes from './health.js';

async function buildApp(role: 'anonymous' | 'provider' | 'admin') {
  const app = Fastify();
  app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    if (role === 'anonymous') {
      return reply.status(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: 'Missing token' } });
    }
    request.user = { sub: 'u-1', email: `${role}@example.test`, role, org_id: 'org-1' };
  });
  app.decorate('requireRole', (roles: string[]) => async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Admin required' } });
    }
  });
  await app.register(healthRoutes);
  await app.ready();
  return app;
}

beforeEach(() => {
  mockSql.mockReset().mockResolvedValue([{ '?column?': 1 }]);
  mockGetDeepDependencyHealth.mockReset().mockResolvedValue({
    status: 'healthy',
    timestamp: '2026-12-22T16:00:00.000Z',
    duration_ms: 12,
    dependencies: {
      database: { status: 'ok', latency_ms: 2 },
      redis: { status: 'ok', latency_ms: 1 },
      workers: { status: 'ok', latency_ms: 3, total_workers: 1, failed_jobs: 0 },
      solr: { status: 'disabled', latency_ms: 0 },
      aetheris_engine: { status: 'ok', latency_ms: 4 },
      santempi: { status: 'disabled', latency_ms: 0 },
      audit_outbox: { status: 'ok', latency_ms: 0, queued: 0 },
    },
  });
});

describe('health routes (GC-25)', () => {
  it('serves GET /health publicly without auth', async () => {
    const app = await buildApp('anonymous');
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'healthy', services: { database: 'up' } });
    await app.close();
  });

  it('rejects unauthenticated (401) and non-admin (403) callers on GET /health/deps', async () => {
    const anon = await buildApp('anonymous');
    const r401 = await anon.inject({ method: 'GET', url: '/health/deps' });
    expect(r401.statusCode).toBe(401);
    await anon.close();

    const prov = await buildApp('provider');
    const r403 = await prov.inject({ method: 'GET', url: '/health/deps' });
    expect(r403.statusCode).toBe(403);
    expect(mockGetDeepDependencyHealth).not.toHaveBeenCalled();
    await prov.close();
  });

  it('returns deep dependency probes for admin callers and 503 when unhealthy', async () => {
    const app = await buildApp('admin');
    const okRes = await app.inject({ method: 'GET', url: '/health/deps' });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json().data.dependencies).toHaveProperty('santempi');
    expect(okRes.json().data.dependencies).toHaveProperty('audit_outbox');
    expect(okRes.payload).not.toContain('cql');

    mockGetDeepDependencyHealth.mockResolvedValueOnce({
      status: 'unhealthy',
      timestamp: '2026-12-22T16:00:00.000Z',
      duration_ms: 25,
      dependencies: {
        database: { status: 'error', latency_ms: 20 },
        redis: { status: 'ok', latency_ms: 1 },
        workers: { status: 'degraded', latency_ms: 2, total_workers: 0, failed_jobs: 0 },
        solr: { status: 'disabled', latency_ms: 0 },
        aetheris_engine: { status: 'ok', latency_ms: 2 },
        santempi: { status: 'disabled', latency_ms: 0 },
        audit_outbox: { status: 'ok', latency_ms: 0, queued: 0 },
      },
    });
    const badRes = await app.inject({ method: 'GET', url: '/health/deps' });
    expect(badRes.statusCode).toBe(503);
    await app.close();
  });
});
