import { describe, expect, it } from 'vitest';
import { buildSummaryMeasureReport } from './summaryMeasureReport.js';

const base = {
  measureCode: 'CMS122v12',
  measureUrl: 'https://ecqi.healthit.gov/ecqm/ec/2024/cms0122v12',
  period: { start: '2026-01-01', end: '2026-12-31' },
  populations: { initialPopulation: 120, denominator: 100, denominatorExclusion: 10, numerator: 45 },
  generatedAt: '2026-12-20T12:00:00.000Z',
};

describe('buildSummaryMeasureReport', () => {
  it('emits a complete FHIR R4 summary MeasureReport with the four population codes', () => {
    const report = buildSummaryMeasureReport(base);
    expect(report).toMatchObject({
      resourceType: 'MeasureReport',
      status: 'complete',
      type: 'summary',
      measure: base.measureUrl,
      date: base.generatedAt,
      period: base.period,
    });
    const codes = report.group[0]!.population.map((p) => [p.code.coding[0]!.code, p.count]);
    expect(codes).toEqual([
      ['initial-population', 120],
      ['denominator', 100],
      ['denominator-exclusion', 10],
      ['numerator', 45],
    ]);
  });

  it('scores numerator over denominator minus exclusions', () => {
    const report = buildSummaryMeasureReport(base);
    expect(report.group[0]!.measureScore).toEqual({ value: 0.5 });
  });

  it('omits the score when no patient is left in the denominator', () => {
    const report = buildSummaryMeasureReport({
      ...base,
      populations: { initialPopulation: 5, denominator: 3, denominatorExclusion: 3, numerator: 0 },
    });
    expect(report.group[0]!.measureScore).toBeUndefined();
  });

  it('falls back to the measure code when no canonical URL is bound', () => {
    const report = buildSummaryMeasureReport({ ...base, measureUrl: null });
    expect(report.measure).toBe('Measure/CMS122v12');
  });

  it('labels the SQL evaluator as the reporter of record', () => {
    const report = buildSummaryMeasureReport(base);
    expect(report.extension).toEqual([
      { url: 'https://medgnosis.acumenus.net/fhir/StructureDefinition/measure-evaluator', valueCode: 'sql' },
    ]);
  });
});
