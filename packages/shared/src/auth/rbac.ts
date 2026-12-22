// =============================================================================
// @medgnosis/shared — Single-Source RBAC Role & Permission Definitions (GC-40)
// Shared by Fastify API authorization guards, Admin AccessAuthPage UI, and
// role-permission-matrix documentation so role boundaries never drift.
// =============================================================================

import type { AuthPermission, UserRole } from '../types/auth.js';

export const ADMIN_PERMISSIONS: readonly AuthPermission[] = [
  'admin:access',
  'admin:users',
  'admin:audit',
  'admin:system-health',
  'admin:etl',
  'admin:ehr',
  'patients:read',
  'patients:write',
] as const;

export const SUPER_ADMIN_PERMISSIONS: readonly AuthPermission[] = [
  ...ADMIN_PERMISSIONS,
  'admin:roles',
  'admin:auth-providers',
  'admin:ai-providers',
] as const;

export const PROVIDER_PERMISSIONS: readonly AuthPermission[] = [
  'patients:read',
  'patients:write',
] as const;

export const ANALYST_PERMISSIONS: readonly AuthPermission[] = [
  'patients:read',
] as const;

export interface RolePermissionDefinition {
  role: UserRole;
  scope: string;
  permissions: readonly AuthPermission[];
  capabilities: string;
  routeAccess: readonly string[];
}

export const ROLE_PERMISSION_DEFINITIONS: readonly RolePermissionDefinition[] = [
  {
    role: 'super_admin',
    scope: 'Global (All Orgs)',
    permissions: SUPER_ADMIN_PERMISSIONS,
    capabilities:
      'All Admin console operations, OIDC Auth Federation, AI/BAA Provider Policy (/admin/ai/provider), Role/Org Governance, Queue Controls, Warehouse ETL, Deep Dependency Health (/health/deps), and Full Clinical Access',
    routeAccess: [
      '/admin/*',
      '/api/v1/admin/auth-providers',
      '/api/v1/admin/ai/provider',
      '/api/v1/admin/queues/*',
      '/api/v1/admin/knowledge/*',
      '/api/v1/admin/telemetry/routes',
      '/health/deps',
      '/api/v1/cockpit/*',
      '/api/v1/supernote/*',
      '/api/v1/abby/*',
    ],
  },
  {
    role: 'admin',
    scope: 'Org-Scoped',
    permissions: ADMIN_PERMISSIONS,
    capabilities:
      'Org-scoped Users/Invites/Sessions, Clinical Knowledge & Measure Governance, EHR Tenants & EMPI Stewardship, Warehouse ETL, Runtime Ops (/health/deps, /admin/telemetry/routes), Org Audit Explorer, and Clinical Read/Write',
    routeAccess: [
      '/admin/* (excl. Auth Federation & Global AI Provider)',
      '/api/v1/admin/queues/*',
      '/api/v1/admin/knowledge/*',
      '/api/v1/admin/telemetry/routes',
      '/health/deps',
      '/api/v1/cockpit/*',
      '/api/v1/supernote/*',
      '/api/v1/abby/*',
    ],
  },
  {
    role: 'provider',
    scope: 'Attributed Clinical Panel',
    permissions: PROVIDER_PERMISSIONS,
    capabilities:
      'Panel Command, Patient Cockpit (dispositions, What-If, commit-todo), AI-Augmented SuperNote (augment, FHIR submit, amend), Orders, Care Gaps (close/defer/exception), Alerts, Close-the-Loop, Abby AI (no /admin)',
    routeAccess: [
      '/api/v1/cockpit/* (panel-scoped)',
      '/api/v1/supernote/* (panel-scoped, patients:write)',
      '/api/v1/patients/* (panel-scoped)',
      '/api/v1/care-gaps/* (patients:write)',
      '/api/v1/orders/* (patients:write)',
      '/api/v1/abby/* (clinician-only)',
    ],
  },
  {
    role: 'care_coordinator',
    scope: 'Care Outreach Panel',
    permissions: PROVIDER_PERMISSIONS,
    capabilities:
      'Care Lists, Care-Team Delegation Worklist, Close-the-Loop, Anticipatory AMP/MTM, Patient Outreach, Care Gap updates, and Abby AI (no /admin)',
    routeAccess: [
      '/api/v1/cockpit/panel/tasks',
      '/api/v1/care-gaps/* (patients:write)',
      '/api/v1/close-the-loop/* (patients:write)',
      '/api/v1/amp/*, /api/v1/mtm/*',
      '/api/v1/abby/* (clinician-only)',
    ],
  },
  {
    role: 'analyst',
    scope: 'Read-Only Population Analytics',
    permissions: ANALYST_PERMISSIONS,
    capabilities:
      'Read-only Measures, Bundles, Population Finder review, Cohorts, Data Quality, Coding/HCC, and Abby AI analytics (all clinical write routes enforced 403; no /admin)',
    routeAccess: [
      'GET /api/v1/measures/*',
      'GET /api/v1/bundles/*',
      'GET /api/v1/cohorts/*',
      'GET /api/v1/coding/*',
      'GET /api/v1/data-quality/*',
      'POST /api/v1/abby/chat (read-only context)',
    ],
  },
] as const;

export function isUserRole(role: string): role is UserRole {
  return ['provider', 'analyst', 'admin', 'super_admin', 'care_coordinator'].includes(role);
}

export function isAdminRole(role: string | undefined): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isSuperAdminRole(role: string | undefined): boolean {
  return role === 'super_admin';
}

export function permissionsForRole(role: string): AuthPermission[] {
  switch (role) {
    case 'super_admin':
      return [...SUPER_ADMIN_PERMISSIONS];
    case 'admin':
      return [...ADMIN_PERMISSIONS];
    case 'provider':
    case 'care_coordinator':
      return [...PROVIDER_PERMISSIONS];
    case 'analyst':
      return [...ANALYST_PERMISSIONS];
    default:
      return [];
  }
}

export function roleSatisfies(actualRole: UserRole, requiredRoles: UserRole[]): boolean {
  if (actualRole === 'super_admin' && requiredRoles.includes('admin')) {
    return true;
  }
  return requiredRoles.includes(actualRole);
}

export function hasPermission(role: string, permission: AuthPermission): boolean {
  return permissionsForRole(role).includes(permission);
}
