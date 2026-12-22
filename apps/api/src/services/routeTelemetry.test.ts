// =============================================================================
// Unit tests — Per-Route Telemetry (GC-27 / E4)
// =============================================================================

import { describe, expect, it, vi } from 'vitest';

vi.mock('../config.js', () => ({ config: { redisUrl: 'redis://localhost:6379' } }));

import {
  flushRouteTelemetry,
  getRouteTelemetrySnapshot,
  normalizeRouteKey,
  percentile,
  recordRouteTelemetry,
} from './routeTelemetry.js';

describe('routeTelemetry (GC-27)', () => {
  it('computes accurate p50 and p95 percentiles', () => {
    const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(samples, 50)).toBe(50);
    expect(percentile(samples, 95)).toBe(100);
    expect(percentile([], 95)).toBe(0);
  });

  it('normalizes route templates and ignores /health and query strings', () => {
    expect(normalizeRouteKey('get', '/api/v1/patients/:id?foo=bar')).toBe('GET /api/v1/patients/:id');
    expect(normalizeRouteKey('GET', '/health')).toBeNull();
    expect(normalizeRouteKey('GET', undefined)).toBeNull();
  });

  it('flushes buffered samples and builds sorted p95/error-rate snapshots', async () => {
    const hincrby = vi.fn();
    const lpush = vi.fn();
    const ltrim = vi.fn();
    const expire = vi.fn();
    const exec = vi.fn(async () => []);
    const fakePipe = { hincrby, lpush, ltrim, expire, exec };

    recordRouteTelemetry('GET', '/api/v1/patients/:id', 200, 18.4);
    recordRouteTelemetry('GET', '/api/v1/patients/:id', 500, 120.2);

    const flushed = await flushRouteTelemetry({ pipeline: () => fakePipe as never });
    expect(flushed).toBe(2);
    expect(hincrby).toHaveBeenCalledWith(expect.any(String), 'GET /api/v1/patients/:id|count', 1);
    expect(hincrby).toHaveBeenCalledWith(expect.any(String), 'GET /api/v1/patients/:id|5xx', 1);

    const snap = await getRouteTelemetrySnapshot(10, {
      hgetall: vi.fn(async () => ({
        'GET /api/v1/patients/:id|count': '10',
        'GET /api/v1/patients/:id|5xx': '1',
        'GET /api/v1/measures|count': '20',
      })),
      lrange: vi.fn(async (key: string) =>
        key.includes('patients') ? ['10', '20', '30', '250'] : ['5', '8', '12'],
      ),
    });

    expect(snap.total_requests).toBe(30);
    expect(snap.total_5xx).toBe(1);
    expect(snap.routes[0]?.route).toBe('GET /api/v1/patients/:id');
    expect(snap.routes[0]?.p95_ms).toBe(250);
    expect(snap.routes[0]?.error_rate_pct).toBe(10);
  });
});
