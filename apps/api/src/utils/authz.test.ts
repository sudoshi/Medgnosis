import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { JwtPayload } from '../plugins/auth.js';

const { mockSql } = vi.hoisted(() => ({ mockSql: vi.fn() }));

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));

import {
  getActorScope,
  NO_PANEL_PROVIDER_ID,
  requirePatientAccess,
  requirePatientWrite,
  scopedProviderId,
} from './authz.js';

function requestFor(user: Partial<JwtPayload>): FastifyRequest {
  return { user: { sub: 'u', email: 'u@example.test', org_id: '', ...user } } as unknown as FastifyRequest;
}

function replyStub(): FastifyReply & { statusCode?: number } {
  const reply = {
    status(code: number) {
      reply.statusCode = code;
      return reply;
    },
    send: vi.fn(),
  } as unknown as FastifyReply & { statusCode?: number };
  return reply;
}

beforeEach(() => {
  mockSql.mockReset();
  mockSql.mockResolvedValue([{ pcp_provider_id: 8 }]);
});

describe('provider panel scope', () => {
  it('scopes a provider to their resolved provider panel', () => {
    const request = requestFor({ role: 'provider', provider_id: 8 });

    expect(scopedProviderId(request)).toBe(8);
    expect(getActorScope(request)).toEqual({ providerId: 8, scoped: true });
  });

  it('fails closed for a provider with no resolved provider instead of granting every patient', () => {
    const request = requestFor({ role: 'provider' });

    expect(scopedProviderId(request)).toBe(NO_PANEL_PROVIDER_ID);
    expect(getActorScope(request)).toEqual({ providerId: NO_PANEL_PROVIDER_ID, scoped: true });
  });

  it.each(['admin', 'super_admin', 'analyst', 'care_coordinator'] as const)(
    'keeps %s without a provider binding population-wide',
    (role) => {
      const request = requestFor({ role });

      expect(scopedProviderId(request)).toBeUndefined();
      expect(getActorScope(request).scoped).toBe(false);
    },
  );

  it('denies patient access to a provider with no resolved provider', async () => {
    const reply = replyStub();

    const allowed = await requirePatientAccess(requestFor({ role: 'provider' }), reply, 42);

    expect(allowed).toBe(false);
    expect(reply.statusCode).toBe(403);
  });
});

describe('clinical write permission', () => {
  it.each(['provider', 'care_coordinator', 'admin', 'super_admin'] as const)('lets %s change clinical data', async (role) => {
    const reply = replyStub();

    await requirePatientWrite(requestFor({ role }), reply);

    expect(reply.statusCode).toBeUndefined();
    expect(reply.send).not.toHaveBeenCalled();
  });

  it('refuses the read-only analyst role with 403', async () => {
    const reply = replyStub();

    await requirePatientWrite(requestFor({ role: 'analyst' }), reply);

    expect(reply.statusCode).toBe(403);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, error: expect.objectContaining({ code: 'FORBIDDEN' }) }),
    );
  });
});
