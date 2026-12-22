// =============================================================================
// Unit tests — Tenant-Configurable SMART User Association & PCP Attribution (GC-20)
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSql } = vi.hoisted(() => ({ mockSql: vi.fn() }));
vi.mock('@medgnosis/db', () => ({ sql: mockSql }));

import { applySmartLaunchPolicies, resolveSmartTenantLaunchPolicy } from './smartUserPolicy.js';

beforeEach(() => {
  mockSql.mockReset().mockResolvedValue([]);
});

describe('SMART launch user & PCP attribution policy (GC-20)', () => {
  it('defaults both fhirUser association and PCP attribution to OFF', () => {
    expect(resolveSmartTenantLaunchPolicy(undefined)).toEqual({
      associateFhirUser: false,
      pcpAttributionPolicy: 'none',
    });
    expect(resolveSmartTenantLaunchPolicy({})).toEqual({
      associateFhirUser: false,
      pcpAttributionPolicy: 'none',
    });
  });

  it('does not touch app_users or patient PCP when tenant policy is off', async () => {
    const res = await applySmartLaunchPolicies({
      ehrTenantId: 1,
      orgId: 10,
      authenticatedUserId: '00000000-0000-4000-8000-000000000001',
      authenticatedProviderId: 7,
      patientId: 42,
      patientSyncStatus: 'imported',
      launchContext: { fhirUser: 'Practitioner/doc-7' },
      policyOverride: { associateFhirUser: false, pcpAttributionPolicy: 'none' },
    });

    expect(res.fhirUserAssociated).toBe(false);
    expect(res.pcpAttributed).toBe(false);
    expect(mockSql).not.toHaveBeenCalled();
  });

  it('associates active org user and attributes PCP for newly imported patient when tenant opts in', async () => {
    mockSql.mockImplementation(async (strings: TemplateStringsArray) => {
      const q = strings.join(' ');
      if (q.includes('FROM public.app_users')) {
        return [{ id: '00000000-0000-4000-8000-000000000001' }];
      }
      if (q.includes('UPDATE phm_edw.patient')) {
        return [{ patient_id: 42 }];
      }
      return [];
    });

    const res = await applySmartLaunchPolicies({
      ehrTenantId: 1,
      orgId: 10,
      authenticatedUserId: '00000000-0000-4000-8000-000000000001',
      authenticatedProviderId: 7,
      patientId: 42,
      patientSyncStatus: 'imported',
      launchContext: { fhirUser: 'Practitioner/doc-7' },
      policyOverride: { associateFhirUser: true, pcpAttributionPolicy: 'launching_provider' },
    });

    expect(res.fhirUserAssociated).toBe(true);
    expect(res.matchedUserId).toBe('00000000-0000-4000-8000-000000000001');
    expect(res.pcpAttributed).toBe(true);
    expect(res.attributedProviderId).toBe(7);
  });

  it('never overwrites PCP attribution for already-resolved (non-imported) patients', async () => {
    const res = await applySmartLaunchPolicies({
      ehrTenantId: 1,
      orgId: 10,
      authenticatedUserId: '00000000-0000-4000-8000-000000000001',
      authenticatedProviderId: 7,
      patientId: 42,
      patientSyncStatus: 'resolved',
      launchContext: { fhirUser: 'Practitioner/doc-7' },
      policyOverride: { associateFhirUser: false, pcpAttributionPolicy: 'launching_provider' },
    });

    expect(res.pcpAttributed).toBe(false);
    expect(mockSql).not.toHaveBeenCalled();
  });
});
