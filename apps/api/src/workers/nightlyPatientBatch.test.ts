import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSql } = vi.hoisted(() => ({ mockSql: vi.fn() }));
vi.mock('@medgnosis/db', () => ({ sql: mockSql }));

import {
  DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE,
  nightlyPatientBatchSize,
  parseNightlyPatientCursor,
  selectNightlyPatientBatch,
} from './nightlyPatientBatch.js';

function patients(...ids: number[]) {
  return ids.map((id) => ({ patient_id: id, org_id: id % 2 === 0 ? 3 : null }));
}

beforeEach(() => {
  mockSql.mockReset();
});

describe('selectNightlyPatientBatch', () => {
  it('continues after the cursor and advances it to the last patient', async () => {
    mockSql.mockResolvedValueOnce(patients(11, 12, 13));

    const batch = await selectNightlyPatientBatch(10, 3);

    expect(batch).toEqual({ patients: patients(11, 12, 13), nextCursor: 13, wrapped: false });
    expect(mockSql).toHaveBeenCalledTimes(1);
    expect(mockSql.mock.calls[0]!.slice(1)).toEqual(expect.arrayContaining([10, 3]));
  });

  it('wraps to the start of the population when the tail is short', async () => {
    mockSql.mockResolvedValueOnce(patients(98, 99)).mockResolvedValueOnce(patients(1, 2));

    const batch = await selectNightlyPatientBatch(97, 4);

    expect(batch.patients.map((p) => p.patient_id)).toEqual([98, 99, 1, 2]);
    expect(batch.nextCursor).toBe(2);
    expect(batch.wrapped).toBe(true);
    // The wrap stops at the old cursor so no patient is enqueued twice.
    expect(mockSql.mock.calls[1]!.slice(1)).toEqual(expect.arrayContaining([0, 97, 2]));
  });

  it('resets the cursor when the whole population fits in one window', async () => {
    mockSql.mockResolvedValueOnce(patients(1, 2));

    const batch = await selectNightlyPatientBatch(0, 10);

    expect(batch).toMatchObject({ nextCursor: 2, wrapped: true });
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it('returns cursor 0 for an empty population', async () => {
    mockSql.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    const batch = await selectNightlyPatientBatch(50, 10);

    expect(batch).toEqual({ patients: [], nextCursor: 0, wrapped: true });
  });

  it('carries the PCP provider org instead of a literal null', async () => {
    mockSql.mockResolvedValueOnce(patients(2));

    const batch = await selectNightlyPatientBatch(0, 1);
    const query = (mockSql.mock.calls[0]![0] as readonly string[]).join('?');

    expect(batch.patients[0]!.org_id).toBe(3);
    expect(query).toContain('pr.org_id');
    expect(query).toContain("p.active_ind = 'Y'");
    expect(query).toContain('ORDER BY p.patient_id');
  });
});

describe('nightly batch configuration', () => {
  it.each([
    [undefined, DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE],
    ['', DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE],
    ['abc', DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE],
    ['0', DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE],
    ['25000', 25_000],
    ['9999999', 250_000],
  ])('batch size %s -> %d', (raw, expected) => {
    expect(nightlyPatientBatchSize(raw)).toBe(expected);
  });

  it.each([
    [null, 0],
    ['', 0],
    ['-4', 0],
    ['nope', 0],
    ['1234', 1234],
  ])('cursor %s -> %d', (raw, expected) => {
    expect(parseNightlyPatientCursor(raw)).toBe(expected);
  });
});
