import type { FastifyReply, FastifyRequest } from 'fastify';

export type EhrAdminScope = { kind: 'global' } | { kind: 'org'; orgId: number };

/**
 * An admin bound to an organization is confined to tenants that organization
 * owns. super_admin, and admins with no organization, stay global: the
 * production superuser (admin@acumenus.net) is an org-less 'admin', and EHR
 * tenant administration predates org binding, so confining org-less admins
 * would lock the platform operator out.
 */
export function ehrAdminScope(request: FastifyRequest): EhrAdminScope {
  if (request.user.role === 'super_admin') return { kind: 'global' };
  const orgId = positiveOrgId(request.user.org_id);
  return orgId === null ? { kind: 'global' } : { kind: 'org', orgId };
}

export function tenantInScope(scope: EhrAdminScope, tenant: { orgId: number | null }): boolean {
  return scope.kind === 'global' || tenant.orgId === scope.orgId;
}

export function sendTenantNotFound(reply: FastifyReply): FastifyReply {
  return reply.status(404).send({
    success: false,
    error: { code: 'NOT_FOUND', message: 'EHR tenant not found' },
  });
}

function positiveOrgId(value: unknown): number | null {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^\d+$/.test(value.trim())
      ? Number(value.trim())
      : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}
