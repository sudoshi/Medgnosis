import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { EhrIngestRun } from '../types.js';
import { IngestRunSummary } from './IngestRunSummary.js';

function makeRun(overrides: Partial<EhrIngestRun> = {}): EhrIngestRun {
  return {
    id: '00000000-0000-4000-8000-000000000063',
    orgId: 7,
    ehrTenantId: 42,
    resourceType: 'Observation',
    mode: 'manual',
    status: 'succeeded',
    requestedSince: null,
    startedAt: '2026-12-20T12:00:00Z',
    finishedAt: '2026-12-20T12:05:00Z',
    resourcesReceived: 12,
    resourcesStaged: 12,
    resourcesUpdated: 10,
    errorCount: 0,
    errorMessage: null,
    errors: [],
    metadata: { patientRef: 'Patient/secret-123', contextResources: { received: 12 } },
    operationalSummary: {
      source: 'smart-patient-context-refresh',
      recommendedAction: 'No operator action is currently required.',
      durationMs: 300000,
      hasErrors: false,
      completionRatio: 1,
      updateRatio: 0.8333,
      bulkJobId: null,
      bulkOutputCount: null,
      contextResourceTypesAttempted: ['Observation', 'Condition'],
      contextResourceTypesSkipped: 0,
      contextResourcesReceived: 12,
      contextResourcesStaged: 12,
      contextErrors: 0,
      continuationPagesRemaining: 0,
      edwResourcesHydrated: 10,
      edwResourcesFailed: 2,
    },
    createdAt: '2026-12-20T12:00:00Z',
    updatedAt: '2026-12-20T12:05:00Z',
    ...overrides,
  };
}

describe('IngestRunSummary', () => {
  it('shows labelled counts, timing and the next action instead of raw JSON', () => {
    render(<IngestRunSummary run={makeRun()} />);

    expect(screen.getByText('No operator action is currently required.')).toBeInTheDocument();
    expect(screen.getByText('smart-patient-context-refresh')).toBeInTheDocument();
    expect(screen.getByText('5 min 0 s')).toBeInTheDocument();
    expect(screen.getByText('12 (100%)')).toBeInTheDocument();
    expect(screen.getByText('Observation, Condition')).toBeInTheDocument();
    // Warehouse failures count toward the error total.
    expect(screen.getByText('Error count').nextSibling).toHaveTextContent('2');
  });

  it('never renders the run metadata blob', () => {
    const { container } = render(<IngestRunSummary run={makeRun()} />);

    expect(container.querySelector('pre')).toBeNull();
    expect(container.textContent).not.toContain('Patient/secret-123');
    expect(container.textContent).not.toContain('{');
  });

  it('surfaces the run error message for a failed run', () => {
    render(
      <IngestRunSummary
        run={makeRun({ status: 'failed', errorCount: 1, errorMessage: 'Token exchange rejected', finishedAt: null })}
      />,
    );

    expect(screen.getByText('Token exchange rejected')).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
  });
});
