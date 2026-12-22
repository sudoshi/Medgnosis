// =============================================================================
// Every route that changes clinical data must carry requirePatientWrite, so a
// read-only role (analyst) cannot mutate care gaps, notes, orders, the problem
// list, or worklist dispositions. New clinical write routes belong in this list.
// =============================================================================

import Fastify from 'fastify';
import type { FastifyPluginAsync, RouteOptions } from 'fastify';
import { describe, expect, it, vi } from 'vitest';

// Route modules read config at import; dummy values only, no connection is made.
process.env['DATABASE_URL'] ??= 'postgres://guard:guard@127.0.0.1:5432/guard';
process.env['JWT_SECRET'] ??= 'clinical-write-guard-test-secret-0000000000';

vi.mock('@medgnosis/db', () => {
  const sql = Object.assign(vi.fn().mockResolvedValue([]), { begin: vi.fn(), unsafe: vi.fn(), json: vi.fn() });
  return { sql };
});

import { requirePatientWrite } from '../../utils/authz.js';

const GUARDED: Array<{ module: string; routes: string[] }> = [
  { module: '../alerts/index.js', routes: ['POST /:id/acknowledge'] },
  { module: '../amp/index.js', routes: ['POST /:id/disposition'] },
  {
    module: '../auto-orders/index.js',
    routes: ['POST /enrollments', 'POST /enrollments/:id/cosign', 'POST /enrollments/:id/disenroll'],
  },
  { module: '../care-gaps/index.js', routes: ['PATCH /:id'] },
  { module: '../close-the-loop/index.js', routes: ['POST /:id/resolve'] },
  {
    module: '../cockpit/index.js',
    routes: [
      'POST /panel/delegate',
      'PATCH /panel/tasks/:taskId',
      'POST /patients/:id/commit-todo',
      'POST /patients/:id/dispositions',
      'DELETE /patients/:id/dispositions/:itemRef',
    ],
  },
  { module: '../cohorts/index.js', routes: ['POST /message', 'POST /message/:id/resolve'] },
  { module: '../mtm/index.js', routes: ['POST /:id/advance'] },
  { module: '../orders/index.js', routes: ['POST /place', 'POST /place-batch'] },
  { module: '../patients/index.js', routes: ['POST /'] },
  {
    module: '../population-finder/index.js',
    routes: ['POST /:id/accept', 'POST /:id/reject', 'POST /:id/dismiss'],
  },
  { module: '../problem-list/index.js', routes: ['POST /bulk'] },
  {
    module: '../supernote/index.js',
    routes: [
      'POST /:patientId/augment',
      'POST /:patientId/submit-fhir',
      'POST /:patientId/submissions/:submissionId/amend',
      'DELETE /:patientId/drafts/:noteId',
      'POST /:patientId/finalize',
    ],
  },
];

function hasGuard(route: RouteOptions): boolean {
  const pre = route.preHandler;
  const handlers = Array.isArray(pre) ? pre : pre ? [pre] : [];
  return handlers.includes(requirePatientWrite as never);
}

async function registeredRoutes(modulePath: string): Promise<Map<string, RouteOptions>> {
  const mod = (await import(modulePath)) as { default: FastifyPluginAsync };
  const app = Fastify();
  const noop = async (): Promise<void> => undefined;
  app.decorate('authenticate', noop);
  app.decorate('requireRole', () => noop);
  app.decorate('requirePermission', () => noop);
  app.decorate('requireSuperAdmin', noop);
  app.decorate('optionalAuth', noop);
  app.decorateRequest('auditLog', null);

  const routes = new Map<string, RouteOptions>();
  app.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const m of methods) routes.set(`${m} ${route.url}`, route);
  });
  await app.register(mod);
  await app.ready();
  await app.close();
  return routes;
}

describe('clinical write routes require patients:write', () => {
  it.each(GUARDED)('$module guards its write routes', async ({ module, routes }) => {
    const registered = await registeredRoutes(module);
    for (const key of routes) {
      const route = registered.get(key);
      expect(route, `${module} should register ${key}`).toBeDefined();
      expect(hasGuard(route!), `${module} ${key} must use requirePatientWrite`).toBe(true);
    }
  });
});
