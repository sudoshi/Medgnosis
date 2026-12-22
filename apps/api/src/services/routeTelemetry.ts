// =============================================================================
// Medgnosis API — Per-Route Latency & Error-Rate Telemetry (GC-27 / E4)
// Captures normalized Fastify route templates (never raw URLs with patient IDs
// or PHI), rolls up count / p50 / p95 / 4xx / 5xx in Redis with bounded sample
// rings, and exposes a read-only snapshot for Admin Runtime Ops.
// =============================================================================

import { Redis } from 'ioredis';
import { config } from '../config.js';

export const ROUTE_TELEMETRY_HASH = 'medgnosis:telemetry:routes:counts';
export const ROUTE_TELEMETRY_LATENCY_PREFIX = 'medgnosis:telemetry:routes:lat:';
const MAX_SAMPLES_PER_ROUTE = 200;
const TELEMETRY_TTL_SECONDS = 24 * 60 * 60;

export interface RouteTelemetryEntry {
  route: string;
  count: number;
  p50_ms: number;
  p95_ms: number;
  err_4xx: number;
  err_5xx: number;
  error_rate_pct: number;
}

export interface RouteTelemetrySnapshot {
  window: '24h_rolling';
  total_requests: number;
  total_4xx: number;
  total_5xx: number;
  routes: RouteTelemetryEntry[];
}

interface PendingSample {
  routeKey: string;
  statusCode: number;
  durationMs: number;
}

let sharedRedis: Redis | null = null;
let flushTimer: ReturnType<typeof setInterval> | null = null;
const pendingBuffer: PendingSample[] = [];
const MAX_BUFFER = 500;

function getRedisClient(): Redis | null {
  if (process.env['NODE_ENV'] === 'test' || process.env['VITEST']) return null;
  if (!sharedRedis) {
    try {
      sharedRedis = new Redis(config.redisUrl, {
        maxRetriesPerRequest: 1,
        enableReadyCheck: false,
        lazyConnect: true,
      });
      sharedRedis.on('error', () => {
        // Telemetry must never crash the API server on Redis hiccups
      });
    } catch {
      return null;
    }
  }
  return sharedRedis;
}

/** Pure percentile calculator (nearest-rank) over unsorted duration samples. */
export function percentile(samples: readonly number[], p: number): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]! * 10) / 10;
}

/** Normalize a Fastify method + route template into a PHI-free metric key. */
export function normalizeRouteKey(method: string, routePattern: string | undefined): string | null {
  if (!routePattern) return null;
  const cleanPattern = routePattern.split('?')[0]?.trim();
  if (!cleanPattern || cleanPattern === '/health') return null;
  return `${method.toUpperCase()} ${cleanPattern}`;
}

export function recordRouteTelemetry(
  method: string,
  routePattern: string | undefined,
  statusCode: number,
  durationMs: number,
): void {
  const routeKey = normalizeRouteKey(method, routePattern);
  if (!routeKey || !Number.isFinite(durationMs)) return;

  if (pendingBuffer.length >= MAX_BUFFER) {
    pendingBuffer.shift();
  }
  pendingBuffer.push({
    routeKey,
    statusCode,
    durationMs: Math.max(0, Math.round(durationMs * 10) / 10),
  });

  if (!flushTimer && process.env['NODE_ENV'] !== 'test' && !process.env['VITEST']) {
    flushTimer = setInterval(() => {
      void flushRouteTelemetry();
    }, 5000);
    flushTimer.unref?.();
  }
}

export async function flushRouteTelemetry(redisOverride?: Pick<Redis, 'pipeline'> | null): Promise<number> {
  if (pendingBuffer.length === 0) return 0;
  const batch = pendingBuffer.splice(0, pendingBuffer.length);
  const redis = redisOverride !== undefined ? redisOverride : getRedisClient();
  if (!redis) return 0;

  try {
    const pipe = redis.pipeline();
    const touchedLatKeys = new Set<string>();

    for (const s of batch) {
      pipe.hincrby(ROUTE_TELEMETRY_HASH, `${s.routeKey}|count`, 1);
      if (s.statusCode >= 400 && s.statusCode < 500) {
        pipe.hincrby(ROUTE_TELEMETRY_HASH, `${s.routeKey}|4xx`, 1);
      } else if (s.statusCode >= 500) {
        pipe.hincrby(ROUTE_TELEMETRY_HASH, `${s.routeKey}|5xx`, 1);
      }
      const latKey = `${ROUTE_TELEMETRY_LATENCY_PREFIX}${s.routeKey}`;
      pipe.lpush(latKey, String(s.durationMs));
      touchedLatKeys.add(latKey);
    }

    pipe.expire(ROUTE_TELEMETRY_HASH, TELEMETRY_TTL_SECONDS);
    for (const latKey of touchedLatKeys) {
      pipe.ltrim(latKey, 0, MAX_SAMPLES_PER_ROUTE - 1);
      pipe.expire(latKey, TELEMETRY_TTL_SECONDS);
    }
    await pipe.exec();
    return batch.length;
  } catch {
    return 0;
  }
}

export async function getRouteTelemetrySnapshot(
  limit = 25,
  redisOverride?: Pick<Redis, 'hgetall' | 'lrange'> | null,
): Promise<RouteTelemetrySnapshot> {
  const redis = redisOverride !== undefined ? redisOverride : getRedisClient();
  if (!redis) {
    return { window: '24h_rolling', total_requests: 0, total_4xx: 0, total_5xx: 0, routes: [] };
  }

  try {
    const rawCounts = await redis.hgetall(ROUTE_TELEMETRY_HASH);
    const byRoute = new Map<string, { count: number; err4xx: number; err5xx: number }>();

    for (const [field, val] of Object.entries(rawCounts)) {
      const sep = field.lastIndexOf('|');
      if (sep <= 0) continue;
      const route = field.slice(0, sep);
      const metric = field.slice(sep + 1);
      const num = Number(val) || 0;
      const entry = byRoute.get(route) ?? { count: 0, err4xx: 0, err5xx: 0 };
      if (metric === 'count') entry.count = num;
      else if (metric === '4xx') entry.err4xx = num;
      else if (metric === '5xx') entry.err5xx = num;
      byRoute.set(route, entry);
    }

    let totalRequests = 0;
    let total4xx = 0;
    let total5xx = 0;
    const routes: RouteTelemetryEntry[] = [];

    for (const [route, stats] of byRoute.entries()) {
      totalRequests += stats.count;
      total4xx += stats.err4xx;
      total5xx += stats.err5xx;

      const rawLats = await redis.lrange(
        `${ROUTE_TELEMETRY_LATENCY_PREFIX}${route}`,
        0,
        MAX_SAMPLES_PER_ROUTE - 1,
      );
      const nums = rawLats.map(Number).filter((n) => Number.isFinite(n));
      const errorRate =
        stats.count > 0
          ? Math.round(((stats.err4xx + stats.err5xx) / stats.count) * 1000) / 10
          : 0;

      routes.push({
        route,
        count: stats.count,
        p50_ms: percentile(nums, 50),
        p95_ms: percentile(nums, 95),
        err_4xx: stats.err4xx,
        err_5xx: stats.err5xx,
        error_rate_pct: errorRate,
      });
    }

    routes.sort((a, b) => b.p95_ms - a.p95_ms || b.count - a.count);

    return {
      window: '24h_rolling',
      total_requests: totalRequests,
      total_4xx: total4xx,
      total_5xx: total5xx,
      routes: routes.slice(0, Math.max(1, limit)),
    };
  } catch {
    return { window: '24h_rolling', total_requests: 0, total_4xx: 0, total_5xx: 0, routes: [] };
  }
}

export async function closeRouteTelemetry(): Promise<void> {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  await flushRouteTelemetry();
  if (sharedRedis) {
    try {
      await sharedRedis.quit();
    } catch {
      // ignore
    }
    sharedRedis = null;
  }
}
