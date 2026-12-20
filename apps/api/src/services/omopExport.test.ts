import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSql } = vi.hoisted(() => ({ mockSql: vi.fn() }));

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));

import { exportConditionsToOmop, exportMeasurementsToOmop } from './omopExport.js';

function lastQueryText(): string {
  const call = mockSql.mock.calls.at(-1);
  expect(call).toBeDefined();
  return (call![0] as TemplateStringsArray).join('?');
}

beforeEach(() => {
  mockSql.mockReset();
  mockSql.mockResolvedValue([]);
});

// Clinical tables carry only partial `active_ind = 'Y'` indexes; stating the
// predicate excludes soft-deleted rows and lets the planner use those indexes.
describe('OMOP export queries', () => {
  it('bounds a patient measurement export, newest first, on active observations', async () => {
    await exportMeasurementsToOmop(42);

    const text = lastQueryText();
    expect(text).toContain("active_ind = 'Y'");
    expect(text).toMatch(/ORDER BY observation_datetime DESC\s+LIMIT 5000/);
  });

  it('excludes soft-deleted observations from the sample export', async () => {
    await exportMeasurementsToOmop();

    expect(lastQueryText()).toContain("active_ind = 'Y'");
  });

  it.each([[42], [undefined]])('excludes soft-deleted condition diagnoses (patient %s)', async (patientId) => {
    await exportConditionsToOmop(patientId);

    expect(lastQueryText()).toContain("cd.active_ind = 'Y'");
  });
});
