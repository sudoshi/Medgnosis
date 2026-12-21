// =============================================================================
// Unit tests — FHIR measure operations route ($evaluate-measure)
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';

const { mockSql, mockBuildSqlMeasureReport } = vi.hoisted(() => ({
  mockSql: vi.fn(),
  mockBuildSqlMeasureReport: vi.fn(),
}));
vi.mock('@medgnosis/db', () => ({ sql: mockSql }));
vi.mock('../../services/measureExports.js', async () => {
  const actual = await vi.importActual<typeof import('../../services/measureExports.js')>(
    '../../services/measureExports.js',
  );
  return { ...actual, buildSqlMeasureReport: mockBuildSqlMeasureReport };
});

import measureOps from './measureOps.js';
import { MeasureExportError } from '../../services/measureExports.js';

const REPORT = { resourceType: 'MeasureReport', status: 'complete', measure: 'CMS122FHIR' };

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorate('authenticate', async () => {
    /* no-op auth for tests */
  });
  await app.register(measureOps);
  await app.ready();
  return app;
}

beforeEach(() => vi.clearAllMocks());

describe('GET /Measure/:id/$evaluate-measure', () => {
  it('returns the summary MeasureReport built from the SQL measure results', async () => {
    mockBuildSqlMeasureReport.mockResolvedValueOnce({ report: REPORT });
    const app = await buildApp();

    const res = await app.inject({
      method: 'GET',
      url: '/Measure/CMS122v12/$evaluate-measure?periodStart=2026-01-01&periodEnd=2026-12-31',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ resourceType: 'MeasureReport' });
    expect(res.headers['x-measure-source']).toBe('sql');
    expect(mockBuildSqlMeasureReport).toHaveBeenCalledWith('CMS122v12', {
      start: '2026-01-01',
      end: '2026-12-31',
    });
    await app.close();
  });

  it('404s with an OperationOutcome when the measure has no SQL results', async () => {
    mockBuildSqlMeasureReport.mockRejectedValueOnce(
      new MeasureExportError('NO_MEASURE_RESULTS', 'No SQL measure results for measure CMS122v12'),
    );
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/Measure/CMS122v12/$evaluate-measure' });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({
      resourceType: 'OperationOutcome',
      issue: [{ code: 'not-found', diagnostics: 'No SQL measure results for measure CMS122v12' }],
    });
    await app.close();
  });
});

describe('GET /Measure/$care-gaps', () => {
  it('builds a DEQM Gaps-in-Care Bundle from the patient care_gap rows', async () => {
    const future = '2099-12-31';
    mockSql.mockResolvedValueOnce([
      { gap_status: 'open', due_date: '2020-01-01', measure_code: 'CMS122v12', fhir_measure_url: 'https://madie.cms.gov/Measure/CMS122' },
      { gap_status: 'open', due_date: future, measure_code: 'CMS165v12', fhir_measure_url: null },
      { gap_status: 'closed', due_date: null, measure_code: 'CMS130v12', fhir_measure_url: null },
    ]);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/Measure/$care-gaps?subject=Patient/42' });

    expect(res.statusCode).toBe(200);
    const bundle = res.json();
    expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'document' });
    const types = (bundle.entry as Array<{ resource: { resourceType: string } }>).map((e) => e.resource.resourceType);
    expect(types.filter((t) => t === 'DetectedIssue')).toHaveLength(3);
    // open (overdue), prospective (future due), closed — one each
    const statuses = (bundle.entry as Array<{ resource: Record<string, unknown> }>)
      .filter((e) => e.resource.resourceType === 'DetectedIssue')
      .flatMap((e) =>
        (e.resource.modifierExtension as Array<{ valueCodeableConcept?: { coding?: Array<{ code: string }> } }>).flatMap(
          (x) => x.valueCodeableConcept?.coding?.map((c) => c.code) ?? [],
        ),
      );
    expect(statuses.sort()).toEqual(['closed-gap', 'open-gap', 'prospective-gap']);
    await app.close();
  });

  it('filters by status when requested', async () => {
    mockSql.mockResolvedValueOnce([
      { gap_status: 'open', due_date: '2099-12-31', measure_code: 'CMS165v12', fhir_measure_url: null },
      { gap_status: 'open', due_date: '2020-01-01', measure_code: 'CMS122v12', fhir_measure_url: null },
    ]);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/Measure/$care-gaps?subject=Patient/42&status=prospective' });

    expect(res.statusCode).toBe(200);
    const types = (res.json().entry as Array<{ resource: { resourceType: string } }>).map((e) => e.resource.resourceType);
    expect(types.filter((t) => t === 'DetectedIssue')).toHaveLength(1); // only the prospective gap
    await app.close();
  });

  it('400s when subject is missing', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/Measure/$care-gaps' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ resourceType: 'OperationOutcome' });
    await app.close();
  });
});
