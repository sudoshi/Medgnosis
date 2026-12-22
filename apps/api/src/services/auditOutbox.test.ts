// =============================================================================
// Unit tests — Durable Redis Audit Outbox (GC-28 / E5)
// =============================================================================

import { describe, expect, it, vi } from 'vitest';

vi.mock('../config.js', () => ({ config: { redisUrl: 'redis://localhost:6379' } }));
vi.mock('./auditLog.js', () => ({ writeAuditLog: vi.fn(async () => undefined) }));

import { AUDIT_OUTBOX_KEY, drainAuditOutbox, enqueueAuditOutbox, getAuditOutboxDepth } from './auditOutbox.js';

describe('auditOutbox (GC-28)', () => {
  it('enqueues failed audit writes into Redis and trims to max length', async () => {
    const rpush = vi.fn(async () => 1);
    const ltrim = vi.fn(async () => 'OK' as const);

    const ok = await enqueueAuditOutbox(
      { action: 'test_action', resourceType: 'patient', resourceId: '42' },
      { rpush, ltrim },
    );
    expect(ok).toBe(true);
    expect(rpush).toHaveBeenCalledWith(AUDIT_OUTBOX_KEY, expect.stringContaining('"action":"test_action"'));
    expect(ltrim).toHaveBeenCalledTimes(1);
  });

  it('replays queued records into PostgreSQL and marks replayed_from_outbox', async () => {
    const queue = [
      JSON.stringify({
        action: 'cockpit_synthesis_success',
        resourceType: 'cockpit_synthesis',
        details: { patient_bound: true },
        queuedAt: '2026-12-22T15:00:00Z',
      }),
    ];
    const writer = vi.fn(async () => undefined);
    const fakeRedis = {
      lpop: vi.fn(async () => queue.shift() ?? null),
      lpush: vi.fn(async (_k: string, v: string) => { queue.unshift(v); return queue.length; }),
      llen: vi.fn(async () => queue.length),
    };

    const res = await drainAuditOutbox(10, { redis: fakeRedis, writer });
    expect(res).toEqual({ drained: 1, remaining: 0, failed: 0 });
    expect(writer).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'cockpit_synthesis_success',
        details: expect.objectContaining({ replayed_from_outbox: true }),
      }),
    );
  });

  it('requeues item at head and stops draining when DB is still unavailable', async () => {
    const raw = JSON.stringify({
      action: 'abby_config_cleared',
      resourceType: 'abby_assistant',
      queuedAt: '2026-12-22T15:00:00Z',
    });
    const queue = [raw];
    const writer = vi.fn(async () => { throw new Error('DB down'); });
    const fakeRedis = {
      lpop: vi.fn(async () => queue.shift() ?? null),
      lpush: vi.fn(async (_k: string, v: string) => { queue.unshift(v); return queue.length; }),
      llen: vi.fn(async () => queue.length),
    };

    const res = await drainAuditOutbox(10, { redis: fakeRedis, writer });
    expect(res).toEqual({ drained: 0, remaining: 1, failed: 1 });
    expect(queue).toEqual([raw]);
    expect(await getAuditOutboxDepth(fakeRedis)).toBe(1);
  });
});
