// =============================================================================
// Admin Provider Identity Binding Route Tests (EB-01)
// Verifies GET /admin/providers, POST /admin/users provider_id binding,
// PATCH /admin/users/:id binding/unbinding, org-scope validation, and PHI-safe
// audit fields.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';

const { mockSql, mockAuditLog, mockCreateUserInvite, mockSendInviteEmail } = vi.hoisted(() => ({
  mockSql: vi.fn(),
  mockAuditLog: vi.fn(),
  mockCreateUserInvite: vi.fn(),
  mockSendInviteEmail: vi.fn(),
}));

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));
vi.mock('../../config.js', () => ({
  config: {
    nodeEnv: 'test',
    redisUrl: 'redis://localhost:6379',
    solrEnabled: false,
    solrUrl: 'http://localhost:8984/solr',
    webAppUrl: 'http://localhost:5175',
  },
}));
vi.mock('../../services/auth/invites.js', () => ({
  createPendingPasswordHash: vi.fn().mockResolvedValue('hashed-pending'),
  createUserInvite: mockCreateUserInvite,
  sendInviteEmail: mockSendInviteEmail,
}));

import adminRoutes from './index.js';

interface TestUser {
  sub: string;
  email: string;
  role: 'admin' | 'super_admin';
  org_id: string;
}

async function buildApp(user: TestUser) {
  const app = Fastify();
  app.decorate('authenticate', async (req: { user?: TestUser }) => {
    req.user = user;
  });
  app.decorate('requireRole', () => async () => {});
  app.decorate('requirePermission', () => async () => {});
  app.decorate('requireSuperAdmin', async () => {});
  app.addHook('onRequest', async (req) => {
    (req as unknown as { auditLog: typeof mockAuditLog }).auditLog = mockAuditLog;
  });
  await app.register(adminRoutes, { prefix: '/api/admin' });
  await app.ready();
  return app;
}

beforeEach(() => {
  mockSql.mockReset();
  mockAuditLog.mockReset().mockResolvedValue(undefined);
  mockCreateUserInvite.mockReset().mockResolvedValue({
    invite: {
      id: 'inv-1',
      user_id: '33333333-3333-4333-8333-333333333333',
      expires_at: '2026-12-29T00:00:00Z',
      created_at: '2026-12-22T00:00:00Z',
    },
    token: 'tok',
    activationUrl: 'https://medgnosis.app/accept-invite?token=tok',
  });
  mockSendInviteEmail.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Admin provider identity binding (EB-01)', () => {
  it('lists active providers scoped to org for normal admins', async () => {
    const app = await buildApp({
      sub: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'orgadmin@medgnosis.test',
      role: 'admin',
      org_id: '7',
    });
    mockSql.mockResolvedValueOnce([
      {
        provider_id: 101,
        first_name: 'Maya',
        last_name: 'Lin',
        display_name: 'Dr. Maya Lin',
        npi_number: '1234567890',
        specialty: 'Internal Medicine',
        email: 'maya.lin@medgnosis.test',
        org_id: 7,
      },
    ]);

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/providers?q=Lin&limit=50',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.providers).toHaveLength(1);
    expect(body.data.providers[0].provider_id).toBe(101);
    const [sqlStrings] = mockSql.mock.calls[0] as [TemplateStringsArray];
    expect(sqlStrings.join(' ')).toContain('AND org_id =');
    await app.close();
  });

  it('binds provider_id on POST /api/admin/users and audits provider_bound=true', async () => {
    const app = await buildApp({
      sub: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'orgadmin@medgnosis.test',
      role: 'admin',
      org_id: '7',
    });

    mockSql
      .mockResolvedValueOnce([{ provider_id: 101 }]) // validate provider in org
      .mockResolvedValueOnce([]) // email uniqueness check
      .mockResolvedValueOnce([
        {
          id: '33333333-3333-4333-8333-333333333333',
          email: 'maya.lin@medgnosis.test',
          first_name: 'Maya',
          last_name: 'Lin',
          role: 'provider',
          provider_id: 101,
          is_active: false,
          created_at: '2026-12-22T00:00:00Z',
        },
      ]);

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      payload: {
        email: 'maya.lin@medgnosis.test',
        first_name: 'Maya',
        last_name: 'Lin',
        role: 'provider',
        provider_id: 101,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.user.provider_id).toBe(101);
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_invite_create',
      'app_user',
      '33333333-3333-4333-8333-333333333333',
      expect.objectContaining({ provider_bound: true }),
    );
    await app.close();
  });

  it('rejects out-of-org or nonexistent provider_id with 400 INVALID_PROVIDER_ID', async () => {
    const app = await buildApp({
      sub: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'orgadmin@medgnosis.test',
      role: 'admin',
      org_id: '7',
    });
    mockSql.mockResolvedValueOnce([]); // provider lookup returns empty

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      payload: {
        email: 'doc@medgnosis.test',
        first_name: 'Doc',
        role: 'provider',
        provider_id: 999999,
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_PROVIDER_ID');
    await app.close();
  });

  it('supports binding and explicitly unbinding (null) provider_id via PATCH /api/admin/users/:id', async () => {
    const app = await buildApp({
      sub: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'super@medgnosis.test',
      role: 'super_admin',
      org_id: '1',
    });
    const targetId = '44444444-4444-4444-8444-444444444444';

    // 1. Bind provider_id = 205
    mockSql
      .mockResolvedValueOnce([{ id: targetId, role: 'provider', is_active: true, org_id: 1 }]) // scope check
      .mockResolvedValueOnce([{ provider_id: 205 }]) // provider exists check
      .mockResolvedValueOnce([
        {
          id: targetId,
          email: 'doc@medgnosis.test',
          first_name: 'Doc',
          last_name: 'Two',
          role: 'provider',
          provider_id: 205,
          is_active: true,
        },
      ]);

    const bindRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/users/${targetId}`,
      payload: { provider_id: 205 },
    });

    expect(bindRes.statusCode).toBe(200);
    expect(bindRes.json().data.user.provider_id).toBe(205);
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_update',
      'app_user',
      targetId,
      expect.objectContaining({ provider_id_changed: true, provider_bound: true }),
    );

    // 2. Unbind provider_id = null
    mockSql
      .mockResolvedValueOnce([{ id: targetId, role: 'provider', is_active: true, org_id: 1 }])
      .mockResolvedValueOnce([
        {
          id: targetId,
          email: 'doc@medgnosis.test',
          first_name: 'Doc',
          last_name: 'Two',
          role: 'provider',
          provider_id: null,
          is_active: true,
        },
      ]);

    const unbindRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/users/${targetId}`,
      payload: { provider_id: null },
    });

    expect(unbindRes.statusCode).toBe(200);
    expect(unbindRes.json().data.user.provider_id).toBeNull();
    expect(mockAuditLog).toHaveBeenCalledWith(
      'user_update',
      'app_user',
      targetId,
      expect.objectContaining({ provider_id_changed: true, provider_bound: false }),
    );
    await app.close();
  });
});
