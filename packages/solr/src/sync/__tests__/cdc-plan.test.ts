import { describe, expect, it } from 'vitest';
import { needsRowFetch, planCdcEvent } from '../cdc-plan.js';

describe('planCdcEvent', () => {
  it('skips tables that are not indexed', () => {
    expect(planCdcEvent({ table: 'provider', id: 1, op: 'UPDATE' }, { id: 'x' })).toEqual({ kind: 'skip' });
  });

  it('deletes on a DELETE event without needing the row', () => {
    const event = { table: 'medication_order', id: 42, op: 'DELETE' } as const;
    expect(needsRowFetch(event)).toBe(false);
    expect(planCdcEvent(event, null)).toEqual({ kind: 'delete', core: 'clinical', solrId: 'medication_42' });
  });

  it('deletes when an UPDATE soft-deleted the row (fetch returns null)', () => {
    const event = { table: 'condition_diagnosis', id: 7, op: 'UPDATE' } as const;
    expect(needsRowFetch(event)).toBe(true);
    expect(planCdcEvent(event, null)).toEqual({ kind: 'delete', core: 'clinical', solrId: 'condition_7' });
  });

  it('upserts an active row into its core', () => {
    const doc = { id: 'patient_5', doc_type: 'patient' };
    expect(planCdcEvent({ table: 'patient', id: 5, op: 'INSERT' }, doc)).toEqual({
      kind: 'upsert',
      core: 'search',
      doc,
    });
  });
});
