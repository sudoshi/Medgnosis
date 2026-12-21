// =============================================================================
// Medgnosis API — FHIR summary MeasureReport from SQL measure results
// The SQL evaluator is the only measure evaluator, so every FHIR MeasureReport
// Medgnosis emits ($evaluate-measure, the reporting-artifact export) is built
// here from its authoritative population counts. Pure: the caller supplies the
// counts and the timestamp.
// =============================================================================

const POPULATION_CS = 'http://terminology.hl7.org/CodeSystem/measure-population';
const EVALUATOR_EXT = 'https://medgnosis.acumenus.net/fhir/StructureDefinition/measure-evaluator';

export interface SummaryPopulations {
  initialPopulation: number;
  denominator: number;
  denominatorExclusion: number;
  numerator: number;
}

export interface SummaryMeasureReportInput {
  measureCode: string;
  measureUrl: string | null;
  period: { start: string; end: string };
  populations: SummaryPopulations;
  generatedAt: string;
}

export interface SummaryMeasureReportPopulation {
  code: { coding: Array<{ system: string; code: string; display: string }> };
  count: number;
}

export interface SummaryMeasureReport {
  resourceType: 'MeasureReport';
  status: 'complete';
  type: 'summary';
  measure: string;
  date: string;
  period: { start: string; end: string };
  extension: Array<{ url: string; valueCode: string }>;
  group: Array<{
    population: SummaryMeasureReportPopulation[];
    measureScore?: { value: number };
  }>;
}

function population(code: string, display: string, count: number): SummaryMeasureReportPopulation {
  return { code: { coding: [{ system: POPULATION_CS, code, display }] }, count };
}

export function buildSummaryMeasureReport(input: SummaryMeasureReportInput): SummaryMeasureReport {
  const { initialPopulation, denominator, denominatorExclusion, numerator } = input.populations;
  // Proportion-measure scoring: exclusions leave the denominator before scoring.
  const scoredDenominator = denominator - denominatorExclusion;
  const group: SummaryMeasureReport['group'][number] = {
    population: [
      population('initial-population', 'Initial Population', initialPopulation),
      population('denominator', 'Denominator', denominator),
      population('denominator-exclusion', 'Denominator Exclusion', denominatorExclusion),
      population('numerator', 'Numerator', numerator),
    ],
  };
  if (scoredDenominator > 0) {
    group.measureScore = { value: Math.round((numerator / scoredDenominator) * 10000) / 10000 };
  }

  return {
    resourceType: 'MeasureReport',
    status: 'complete',
    type: 'summary',
    measure: input.measureUrl ?? `Measure/${input.measureCode}`,
    date: input.generatedAt,
    period: input.period,
    extension: [{ url: EVALUATOR_EXT, valueCode: 'sql' }],
    group: [group],
  };
}
