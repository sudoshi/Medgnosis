// =============================================================================
// Medgnosis API — Single-source RBAC permission helpers (GC-40 / G3)
// Re-exports shared definitions from @medgnosis/shared so API middleware,
// Admin AccessAuthPage UI, and RBAC documentation never diverge.
// =============================================================================

export {
  ADMIN_PERMISSIONS,
  SUPER_ADMIN_PERMISSIONS,
  PROVIDER_PERMISSIONS,
  ANALYST_PERMISSIONS,
  ROLE_PERMISSION_DEFINITIONS,
  isUserRole,
  isAdminRole,
  isSuperAdminRole,
  permissionsForRole,
  roleSatisfies,
  hasPermission,
} from '@medgnosis/shared';
