import { beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import type { JwtPayload } from '../../plugins/auth.js';

const { mockSql } = vi.hoisted(() => {
  const fn = vi.fn();
  return { mockSql: Object.assign(fn, { json: (value: unknown) => value }) };
});

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));
vi.mock('../../services/outcomeTracking.js', () => ({
  computeOutcomeMetrics: vi.fn().mockResolvedValue({}),
  parseWindowDays: () => 30,
}));

import closeTheLoopRoutes from './index.js';

const PROVIDER: JwtPayload = {
  sub: 'user-1',
  email: 'provider@example.test',
  role: 'provider',
  org_id: '1',
  provider_id: 7,
};
const ADMIN: JwtPayload = { sub: 'admin-1', email: 'admin@example.test', role: 'admin', org_id: '1' };

async function buildApp(user: JwtPayload): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorate('authenticate', async (request: FastifyRequest) => {
    request.user = user;
  });
  app.decorateRequest('auditLog', async () => {});
  await app.register(closeTheLoopRoutes);
  await app.ready();
  return app;
}

function callsContaining(fragment: string): unknown[][] {
  return mockSql.mock.calls.filter(([strings]) =>
    Array.isArray(strings) && (strings as TemplateStringsArray).join('').includes(fragment),
  );
}

beforeEach(() => {
  mockSql.mockReset();
  mockSql.mockImplementation((strings: TemplateStringsArray) => {
    const text = strings.join('');
    if (text.includes('COUNT(*)::int AS total')) return Promise.resolve([{ total: 0 }]);
    if (text.includes('UPDATE phm_edw.result_loop')) return Promise.resolve([]);
    return Promise.resolve([]);
  });
});

describe('close-the-loop panel scope', () => {
  it("limits a provider's worklist and its count to their own panel", async () => {
    const app = await buildApp(PROVIDER);

    const res = await app.inject({ method: 'GET', url: '/?status=open' });

    expect(res.statusCode).toBe(200);
    const panelFilters = callsContaining('p.pcp_provider_id =');
    // worklist rows + total count
    expect(panelFilters.length).toBeGreaterThanOrEqual(2);
    for (const [, ...values] of panelFilters) expect(values).toEqual([7]);
    await app.close();
  });

  it('keeps the worklist population-wide for admins', async () => {
    const app = await buildApp(ADMIN);

    const res = await app.inject({ method: 'GET', url: '/?status=open' });

    expect(res.statusCode).toBe(200);
    expect(callsContaining('p.pcp_provider_id =')).toHaveLength(0);
    await app.close();
  });

  it("only lets a provider resolve loops for patients on their panel", async () => {
    const app = await buildApp(PROVIDER);

    const res = await app.inject({
      method: 'POST',
      url: '/55/resolve',
      payload: { closure_type: 'reviewed' },
    });

    // Out-of-panel and missing loops are indistinguishable: 404, no update.
    expect(res.statusCode).toBe(404);
    const panelFilters = callsContaining('p.pcp_provider_id =');
    expect(panelFilters.length).toBeGreaterThanOrEqual(1);
    for (const [, ...values] of panelFilters) expect(values).toEqual([7]);
    await app.close();
  });

  it('rejects non-numeric paging instead of passing NaN to LIMIT/OFFSET', async () => {
    const app = await buildApp(ADMIN);

    const res = await app.inject({ method: 'GET', url: '/?page=abc&per_page=xyz' });

    expect(res.statusCode).toBe(200);
    const [listCall] = callsContaining('FROM phm_edw.result_loop rl');
    expect(listCall).toBeDefined();
    const numericParams = listCall!.slice(1).filter((v) => typeof v === 'number');
    expect(numericParams.every((v) => Number.isFinite(v as number))).toBe(true);
    await app.close();
  });
});
