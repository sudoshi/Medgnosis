import { beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import type { JwtPayload } from '../../plugins/auth.js';

const { mockSql } = vi.hoisted(() => ({
  mockSql: vi.fn(),
}));

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));
vi.mock('../../config.js', () => ({
  config: {
    fhirBaseUrl: 'http://test.local/fhir',
  },
}));

import fhirRoutes from './index.js';

const PROVIDER_USER: JwtPayload = {
  sub: 'user-1',
  email: 'provider@example.test',
  role: 'provider',
  org_id: 'org-1',
  provider_id: 7,
};

async function buildApp(user: JwtPayload = PROVIDER_USER): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorate('authenticate', async (request: FastifyRequest) => {
    request.user = user;
  });
  await app.register(fhirRoutes);
  await app.ready();
  return app;
}

function installSqlMock(): void {
  mockSql.mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('');

    if (text.includes('SELECT pcp_provider_id')) {
      return Promise.resolve([{ pcp_provider_id: 8 }]);
    }

    if (/FROM phm_edw\.patient\s/.test(text)) {
      return Promise.resolve([
        {
          patient_id: 42,
          first_name: 'Ada',
          last_name: 'Lovelace',
          date_of_birth: '1970-01-01',
          gender: 'female',
          race: null,
          ethnicity: null,
          mrn: 'MRN-42',
        },
      ]);
    }

    if (
      text.includes('FROM phm_edw.condition_diagnosis cd') ||
      text.includes('FROM phm_edw.observation o') ||
      text.includes('FROM phm_edw.medication_order mo')
    ) {
      return Promise.resolve([]);
    }

    return { text, values };
  });
}

beforeEach(() => {
  mockSql.mockReset();
  installSqlMock();
});

describe('FHIR route authorization', () => {
  it('scopes Patient search to the authenticated provider panel', async () => {
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/Patient' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ resourceType: 'Bundle', type: 'searchset' });
    expect(
      mockSql.mock.calls.some(([strings, ...values]) =>
        strings.join('').includes('pcp_provider_id') && values.includes(7),
      ),
    ).toBe(true);
    await app.close();
  });

  it('rejects direct patient reads outside the authenticated provider panel', async () => {
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/Patient/42' });

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      resourceType: 'OperationOutcome',
      issue: [{ code: 'forbidden' }],
    });
    await app.close();
  });

  it('normalizes Patient/id query references before checking resource access', async () => {
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/Condition?patient=Patient/42' });

    expect(res.statusCode).toBe(403);
    expect(mockSql.mock.calls[0]?.[1]).toBe('42');
    await app.close();
  });
});

// The clinical tables only carry partial indexes `WHERE active_ind = 'Y'`;
// PostgreSQL can use them only when the query states that predicate, so a read
// that omits it both returns soft-deleted (withdrawn) rows and falls back to a
// sequential scan of the ~1B-row observation table.
describe('FHIR clinical reads exclude soft-deleted rows', () => {
  const PANEL_PROVIDER: JwtPayload = { ...PROVIDER_USER, provider_id: 8 };

  function sqlTextFor(table: string): string {
    const call = mockSql.mock.calls.find(([strings]) =>
      (strings as TemplateStringsArray).join('').includes(`FROM phm_edw.${table}`),
    );
    expect(call, `expected a query against phm_edw.${table}`).toBeDefined();
    return (call![0] as TemplateStringsArray).join('');
  }

  it.each([
    ['/Observation?patient=42', 'observation o', 'o.active_ind'],
    ['/Condition?patient=42', 'condition_diagnosis cd', 'cd.active_ind'],
    ['/MedicationRequest?patient=42', 'medication_order mo', 'mo.active_ind'],
  ])('%s filters on the resource row active flag', async (url, table, predicate) => {
    const app = await buildApp(PANEL_PROVIDER);

    const res = await app.inject({ method: 'GET', url });

    expect(res.statusCode).toBe(200);
    expect(sqlTextFor(table)).toContain(`${predicate} = 'Y'`);
    await app.close();
  });

  it('Patient $everything filters every clinical resource on its active flag', async () => {
    const app = await buildApp(PANEL_PROVIDER);

    const res = await app.inject({ method: 'GET', url: '/Patient/42/$everything' });

    expect(res.statusCode).toBe(200);
    expect(sqlTextFor('observation o')).toContain("o.active_ind = 'Y'");
    expect(sqlTextFor('condition_diagnosis cd')).toContain("cd.active_ind = 'Y'");
    expect(sqlTextFor('medication_order mo')).toContain("mo.active_ind = 'Y'");
    await app.close();
  });

  it('rejects Observation search without a patient as too costly instead of scanning', async () => {
    const app = await buildApp({ ...PROVIDER_USER, role: 'admin', provider_id: undefined });

    const res = await app.inject({ method: 'GET', url: '/Observation' });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      resourceType: 'OperationOutcome',
      issue: [{ severity: 'error', code: 'too-costly' }],
    });
    expect(
      mockSql.mock.calls.some(([strings]) =>
        (strings as TemplateStringsArray).join('').includes('FROM phm_edw.observation'),
      ),
    ).toBe(false);
    await app.close();
  });
});
