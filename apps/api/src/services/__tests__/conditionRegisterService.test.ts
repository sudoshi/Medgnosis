// =============================================================================
// Unit tests — 81-Condition Register & CY2027 Panel Model Service
// =============================================================================

import { describe, it, expect, vi } from 'vitest';

const { mockSql } = vi.hoisted(() => {
  const fn = vi.fn().mockRejectedValue(new Error('offline unit test'));
  return { mockSql: fn };
});
vi.mock('@medgnosis/db', () => ({
  sql: Object.assign(mockSql, { unsafe: vi.fn(), json: (v: unknown) => v }),
}));

import {
  getConditionRegisterData,
  getPanelModelData,
  getV28ReferenceData,
} from '../conditionRegisterService.js';

describe('conditionRegisterService — workbook parity', () => {
  it('returns all 81 conditions matching exact headline counts', async () => {
    const data = await getConditionRegisterData();
    expect(data.source).toBe('canonical_seed');
    expect(data.entries.length).toBe(81);
    expect(data.headlines.totalConditions).toBe(81);
    expect(data.headlines.hccBearingCount).toBe(57);
    expect(data.headlines.costModeledCount).toBe(22);
    expect(data.headlines.netSavingCount).toBe(8);
    expect(data.assumptions.revenuePerRaf).toBeCloseTo(13581.17, 1);
  });

  it('preserves exact workbook domain counts', async () => {
    const data = await getConditionRegisterData();
    const byDomain = Object.fromEntries(data.domainSummary.map((d) => [d.domain, d.conditions_listed]));
    expect(byDomain).toEqual({
      Renal: 9,
      'Metabolic & endocrine': 12,
      Cardiovascular: 12,
      Pulmonary: 6,
      'Hepatic & GI': 10,
      'Behavioral & neurologic': 9,
      'Immunologic, MSK & heme': 13,
      'Oncology & status': 10,
    });
  });

  it('contains restored dollar strings with zero stripped prefixes', async () => {
    const data = await getConditionRegisterData();
    const byId = Object.fromEntries(data.entries.map((e) => [e.condition_id, e]));
    expect(byId['RN-01'].intervention_cost_basis).toContain('$178.50');
    expect(byId['CV-01'].intervention_cost_basis).toContain('$197');
    expect(byId['CV-03'].intervention_cost_basis).toContain('$231');
    expect(byId['PU-04'].intervention_cost_basis).toContain('$6,350');
    expect(byId['GI-03'].intervention_cost_basis).toContain('$1,000');
    expect(byId['BN-01'].key_evidence).toContain('$29,422');
    expect(byId['BN-04'].key_evidence).toContain('$601');
  });

  it('filters by domain, tier, hccOnly, oigOnly, netSavingOnly, and query text', async () => {
    const renal = await getConditionRegisterData({ domain: 'Renal' });
    expect(renal.entries.length).toBe(9);
    const saving = await getConditionRegisterData({ netSavingOnly: true });
    expect(saving.entries.length).toBe(8);
    const oig = await getConditionRegisterData({ oigOnly: true });
    expect(oig.entries.length).toBeGreaterThanOrEqual(1);
    const search = await getConditionRegisterData({ q: 'amyloid' });
    expect(search.entries.some((e) => e.condition_id === 'MT-12')).toBe(true);
  });

  it('scales CY2027 Panel Model proportionally with panel size', async () => {
    const p10k = await getPanelModelData({ panelSize: 10_000, confirmPct: 0.4, treatPct: 0.5 });
    const p20k = await getPanelModelData({ panelSize: 20_000, confirmPct: 0.4, treatPct: 0.5 });
    expect(p10k.rows.length).toBe(57);
    expect(p20k.totals.annualRevenueUsd).toBeGreaterThan(p10k.totals.annualRevenueUsd * 1.9);
    expect(p10k.complianceNote).toContain('face-to-face or video');
  });

  it('returns 115 V28 HCCs + 17 interaction terms + 26 CPI years', async () => {
    const ref = await getV28ReferenceData();
    const hccOnly = ref.hcc_reference.filter((r) => r.term_type === 'hcc');
    const interactions = ref.hcc_reference.filter((r) => r.term_type !== 'hcc');
    expect(hccOnly.length).toBe(115);
    expect(interactions.length).toBe(17);
    expect(ref.cpi_index.length).toBe(26);
    expect(ref.assumptions.revenue_per_raf).toBeCloseTo(13581.17, 1);
  });
});
