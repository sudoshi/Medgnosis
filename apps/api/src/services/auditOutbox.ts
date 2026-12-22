// =============================================================================
// Medgnosis API — Durable Redis Audit Outbox (GC-28 / E5)
// Prevents silent audit-log loss during transient PostgreSQL outages by
// enqueueing failed audit_log inserts into a durable Redis list that is drained
// periodically by the background worker and surfaced in /health/deps + Runtime Ops.
// =============================================================================

import { Redis } from 'ioredis';
import { config } from '../config.js';
import { writeAuditLog, type WriteAuditLogInput } from './auditLog.js';

export const AUDIT_OUTBOX_KEY = 'medgnosis:audit:outbox';
const MAX_OUTBOX_LENGTH = 50_000;

interface OutboxRecord extends WriteAuditLogInput {
  queuedAt: string;
}

let outboxRedis: Redis | null = null;

function getOutboxRedis(): Redis | null {
  if (process.env['NODE_ENV'] === 'test' || process.env['VITEST']) return null;
  if (!outboxRedis) {
    try {
      outboxRedis = new Redis(config.redisUrl, {
        maxRetriesPerRequest: 1,
        enableReadyCheck: false,
        lazyConnect: true,
      });
      outboxRedis.on('error', () => {
        // Handled by caller fallback logging
      });
    } catch {
      return null;
    }
  }
  return outboxRedis;
}

export async function enqueueAuditOutbox(
  input: WriteAuditLogInput,
  redisOverride?: Pick<Redis, 'rpush' | 'ltrim'> | null,
): Promise<boolean> {
  const redis = redisOverride !== undefined ? redisOverride : getOutboxRedis();
  if (!redis) return false;
  try {
    const payload: OutboxRecord = {
      ...input,
      queuedAt: new Date().toISOString(),
    };
    await redis.rpush(AUDIT_OUTBOX_KEY, JSON.stringify(payload));
    await redis.ltrim(AUDIT_OUTBOX_KEY, -MAX_OUTBOX_LENGTH, -1);
    return true;
  } catch {
    return false;
  }
}

export async function getAuditOutboxDepth(
  redisOverride?: Pick<Redis, 'llen'> | null,
): Promise<number> {
  const redis = redisOverride !== undefined ? redisOverride : getOutboxRedis();
  if (!redis) return 0;
  try {
    return await redis.llen(AUDIT_OUTBOX_KEY);
  } catch {
    return 0;
  }
}

export async function drainAuditOutbox(
  batchSize = 100,
  deps?: {
    redis?: Pick<Redis, 'lpop' | 'lpush' | 'llen'> | null;
    writer?: (input: WriteAuditLogInput) => Promise<void>;
  },
): Promise<{ drained: number; remaining: number; failed: number }> {
  const redis = deps?.redis !== undefined ? deps.redis : getOutboxRedis();
  const writer = deps?.writer ?? writeAuditLog;
  if (!redis) return { drained: 0, remaining: 0, failed: 0 };

  let drained = 0;
  let failed = 0;

  for (let i = 0; i < batchSize; i++) {
    let raw: string | null = null;
    try {
      raw = await redis.lpop(AUDIT_OUTBOX_KEY);
    } catch {
      break;
    }
    if (!raw) break;

    let parsed: OutboxRecord;
    try {
      parsed = JSON.parse(raw) as OutboxRecord;
    } catch {
      failed += 1;
      continue;
    }

    try {
      await writer({
        userId: parsed.userId ?? null,
        action: parsed.action,
        resourceType: parsed.resourceType,
        resourceId: parsed.resourceId ?? null,
        details: {
          ...(parsed.details ?? {}),
          replayed_from_outbox: true,
          queued_at: parsed.queuedAt,
        },
        ipAddress: parsed.ipAddress ?? null,
        userAgent: parsed.userAgent ?? null,
      });
      drained += 1;
    } catch {
      // DB still unavailable — push back to head and stop draining this cycle
      try {
        await redis.lpush(AUDIT_OUTBOX_KEY, raw);
      } catch {
        // best-effort requeue
      }
      failed += 1;
      break;
    }
  }

  let remaining = 0;
  try {
    remaining = await redis.llen(AUDIT_OUTBOX_KEY);
  } catch {
    // ignore
  }

  return { drained, remaining, failed };
}

export function startAuditOutboxDrainer(intervalMs = 60_000): { close(): Promise<void> } {
  const timer = setInterval(() => {
    void drainAuditOutbox(100)
      .then((res) => {
        if (res.drained > 0 || res.remaining > 0) {
          console.info(
            `[audit-outbox] drained=${res.drained} remaining=${res.remaining} failed=${res.failed}`,
          );
        }
      })
      .catch(() => {
        // non-fatal
      });
  }, intervalMs);
  timer.unref?.();

  return {
    async close() {
      clearInterval(timer);
      if (outboxRedis) {
        try {
          await outboxRedis.quit();
        } catch {
          // ignore
        }
        outboxRedis = null;
      }
    },
  };
}
