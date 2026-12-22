// =============================================================================
// Medgnosis API — Tenant-Configurable SMART Launch User & PCP Attribution Policy
// (GC-20)
//
// Both policies default OFF so existing SMART launches never unexpectedly link
// external identities or re-assign primary-care panels. Tenants opt in via
// `phm_edw.ehr_tenant.metadata`:
//   - metadata.smart_user_association: boolean (default false)
//   - metadata.smart_pcp_attribution: 'none' | 'launching_provider' (default 'none')
//
// Never mutates /api/v1/auth contracts or creates shadow app_users rows.
// =============================================================================

import { sql } from '@medgnosis/db';

export type SmartPcpAttributionPolicy = 'none' | 'launching_provider';

export interface SmartTenantLaunchPolicy {
  associateFhirUser: boolean;
  pcpAttributionPolicy: SmartPcpAttributionPolicy;
}

export interface SmartPolicyApplicationResult {
  policy: SmartTenantLaunchPolicy;
  fhirUserRef: string | null;
  fhirUserAssociated: boolean;
  matchedUserId: string | null;
  pcpAttributed: boolean;
  attributedProviderId: number | null;
}

export function resolveSmartTenantLaunchPolicy(
  metadata: Record<string, unknown> | null | undefined,
): SmartTenantLaunchPolicy {
  const m = metadata && typeof metadata === 'object' ? metadata : {};
  const associateFhirUser = m['smart_user_association'] === true;
  const pcpAttributionPolicy: SmartPcpAttributionPolicy =
    m['smart_pcp_attribution'] === 'launching_provider' ? 'launching_provider' : 'none';
  return { associateFhirUser, pcpAttributionPolicy };
}

export function extractFhirUserRef(launchContext: Record<string, unknown>): string | null {
  const raw = launchContext['fhirUser'];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
}

export async function loadTenantSmartLaunchPolicy(
  ehrTenantId: number,
): Promise<SmartTenantLaunchPolicy> {
  const rows = await sql<Array<{ metadata: Record<string, unknown> | null }>>`
    SELECT metadata
    FROM phm_edw.ehr_tenant
    WHERE id = ${ehrTenantId}
    LIMIT 1
  `.catch(() => []);
  return resolveSmartTenantLaunchPolicy(rows[0]?.metadata);
}

/**
 * Applies tenant-configured SMART launch user association and imported-patient
 * PCP attribution after a SMART handoff completes. Fail-safe: never breaks a
 * launch if optional metadata lookup or attribution is unavailable.
 */
export async function applySmartLaunchPolicies(input: {
  ehrTenantId: number;
  orgId: number | null;
  authenticatedUserId: string;
  authenticatedProviderId?: number | null;
  patientId: number | null;
  patientSyncStatus?: string | null;
  launchContext: Record<string, unknown>;
  policyOverride?: SmartTenantLaunchPolicy;
}): Promise<SmartPolicyApplicationResult> {
  const policy = input.policyOverride ?? (await loadTenantSmartLaunchPolicy(input.ehrTenantId));
  const fhirUserRef = extractFhirUserRef(input.launchContext);

  let fhirUserAssociated = false;
  let matchedUserId: string | null = null;

  if (policy.associateFhirUser && fhirUserRef && input.orgId != null) {
    // Verify the launching authenticated user is an active member of this tenant's org
    // and record the external fhirUser binding in smart_launch_session metadata only.
    const activeRows = await sql<Array<{ id: string }>>`
      SELECT id::text AS id
      FROM public.app_users
      WHERE id = ${input.authenticatedUserId}::uuid
        AND org_id = ${input.orgId}
        AND is_active = TRUE
      LIMIT 1
    `.catch(() => []);
    if (activeRows[0]?.id) {
      fhirUserAssociated = true;
      matchedUserId = activeRows[0].id;
    }
  }

  let pcpAttributed = false;
  let attributedProviderId: number | null = null;

  if (
    policy.pcpAttributionPolicy === 'launching_provider' &&
    input.patientId != null &&
    input.patientSyncStatus === 'imported' &&
    input.authenticatedProviderId != null &&
    input.authenticatedProviderId > 0
  ) {
    // Only attribute PCP when the newly imported patient has no existing PCP.
    const updated = await sql<Array<{ patient_id: number }>>`
      UPDATE phm_edw.patient
      SET pcp_provider_id = ${input.authenticatedProviderId},
          updated_date = NOW()
      WHERE patient_id = ${input.patientId}
        AND pcp_provider_id IS NULL
      RETURNING patient_id
    `.catch(() => []);
    if (updated[0]?.patient_id) {
      pcpAttributed = true;
      attributedProviderId = input.authenticatedProviderId;
    }
  }

  return {
    policy,
    fhirUserRef,
    fhirUserAssociated,
    matchedUserId,
    pcpAttributed,
    attributedProviderId,
  };
}
