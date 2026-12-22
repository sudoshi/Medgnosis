// =============================================================================
// Auth Session & Provider Identity Binding Tests (EB-01)
// Proves multi-clinician panel isolation via app_users.provider_id and
// population/org-wide panel semantics for non-provider roles.
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

const { mockSql } = vi.hoisted(() => ({ mockSql: vi.fn() }));

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));

import { issueAuthSession, resolveProviderId, type AuthUserRow } from './session.js';

function makeFastifyStub() {
  const signedPayloads: Array<Record<string, unknown>> = [];
  const fastify = {
    jwt: {
      sign: vi.fn((payload: Record<string, unknown>) => {
        signedPayloads.push(payload);
        return `jwt:${JSON.stringify(payload)}`;
      }),
    },
  } as unknown as FastifyInstance;
  return { fastify, signedPayloads };
}

beforeEach(() => {
  mockSql.mockReset();
});

describe('resolveProviderId (EB-01)', () => {
  it('returns explicit app_users.provider_id directly without org LIMIT 1 fallback', async () => {
    const resolved = await resolveProviderId(1, { explicitProviderId: 402, role: 'provider' });

    expect(resolved).toBe(402);
    expect(mockSql).not.toHaveBeenCalled();
  });

  it('gives two providers in the same org distinct panels via explicit provider_id', async () => {
    const first = await resolveProviderId(1, { explicitProviderId: 101, role: 'provider' });
    const second = await resolveProviderId(1, { explicitProviderId: 202, role: 'provider' });

    expect(first).toBe(101);
    expect(second).toBe(202);
    expect(first).not.toBe(second);
    expect(mockSql).not.toHaveBeenCalled();
  });

  it.each(['analyst', 'care_coordinator', 'admin', 'super_admin'] as const)(
    'returns undefined (org/population-wide) for %s when provider_id is null',
    async (role) => {
      const resolved = await resolveProviderId(1, { explicitProviderId: null, role });

      expect(resolved).toBeUndefined();
      expect(mockSql).not.toHaveBeenCalled();
    },
  );

  it('honors an explicit provider_id binding on a care_coordinator', async () => {
    const resolved = await resolveProviderId(1, { explicitProviderId: 77, role: 'care_coordinator' });

    expect(resolved).toBe(77);
    expect(mockSql).not.toHaveBeenCalled();
  });

  it('falls back to org active provider for unlinked legacy provider accounts', async () => {
    mockSql.mockResolvedValueOnce([{ provider_id: 55 }]);

    const resolved = await resolveProviderId(1, { explicitProviderId: null, role: 'provider' });

    expect(resolved).toBe(55);
    expect(mockSql).toHaveBeenCalledTimes(1);
  });
});

describe('issueAuthSession (EB-01)', () => {
  it('stamps distinct provider_id JWT claims for two clinicians in the same org', async () => {
    mockSql.mockResolvedValue([{ id: '11111111-1111-4111-8111-111111111111' }]);
    const { fastify, signedPayloads } = makeFastifyStub();

    const baseUser: Omit<AuthUserRow, 'id' | 'email' | 'provider_id'> = {
      first_name: 'Dr',
      last_name: 'Clinician',
      role: 'provider',
      org_id: 1,
      mfa_enabled: false,
      must_change_password: false,
    };

    const s1 = await issueAuthSession(fastify, {
      ...baseUser,
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'doc1@medgnosis.test',
      provider_id: 11,
    });
    const s2 = await issueAuthSession(fastify, {
      ...baseUser,
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      email: 'doc2@medgnosis.test',
      provider_id: 22,
    });

    expect(s1.user.provider_id).toBe(11);
    expect(s2.user.provider_id).toBe(22);
    expect(signedPayloads[0]?.provider_id).toBe(11);
    expect(signedPayloads[1]?.provider_id).toBe(22);
  });

  it('omits provider_id from JWT for unbound analyst/admin even when org_id is set', async () => {
    mockSql.mockResolvedValue([{ id: '22222222-2222-4222-8222-222222222222' }]);
    const { fastify, signedPayloads } = makeFastifyStub();

    const session = await issueAuthSession(fastify, {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      email: 'analyst@medgnosis.test',
      first_name: 'Alex',
      last_name: 'Analyst',
      role: 'analyst',
      org_id: 1,
      provider_id: null,
      mfa_enabled: false,
      must_change_password: false,
    });

    expect(session.user.provider_id).toBeNull();
    expect(signedPayloads[0]?.provider_id).toBeUndefined();
  });
});
