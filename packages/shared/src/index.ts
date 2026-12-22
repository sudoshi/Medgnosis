// =============================================================================
// @medgnosis/shared — Public API
// =============================================================================

// Types
export type * from './types/auth.js';
export type * from './types/patient.js';
export type * from './types/measure.js';
export type * from './types/alert.js';
export type * from './types/dashboard.js';
export type * from './types/clinical.js';
export type * from './types/fhir.js';
export type * from './types/api.js';
export type * from './types/bundle.js';
export type * from './types/encounter-note.js';
export type * from './types/cockpit.js';
export type * from './types/supernote.js';
export { ABBY_ACTION_TYPES } from './types/abby.js';
export type * from './types/abby.js';

// Utilities
export { formatCkmRisk10, CKM_RISK_LABEL } from './utils/ckmRisk.js';

// Single-source RBAC & Roadmap Evidence Ledger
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
} from './auth/rbac.js';
export type { RolePermissionDefinition } from './auth/rbac.js';

export {
  ROADMAP_LEDGER_UPDATED_AT,
  ROADMAP_TRACKS,
  EXTERNAL_BLOCKERS,
  KNOWN_LIMITATIONS_SUMMARY,
} from './roadmap/ledger.js';
export type {
  LedgerItemStatus,
  LedgerDeliverable,
  LedgerTrack,
  ExternalBlockerItem,
  KnownLimitationEntry,
} from './roadmap/ledger.js';

// Constants
export {
  API_PREFIX,
  WS_EVENTS,
  ALERT_RULE_KEYS,
  ALERT_THRESHOLDS,
  RISK_BANDS,
  PAGINATION,
} from './constants/index.js';
export type { AlertRuleKey } from './constants/index.js';

// Zod schemas
export {
  loginRequestSchema,
  registerRequestSchema,
  changePasswordSchema,
  passwordResetRequestSchema,
  passwordResetConfirmSchema,
  mfaSetupConfirmSchema,
  mfaVerifySchema,
  mfaDisableSchema,
  patientSearchSchema,
  patientCreateSchema,
  careGapUpdateSchema,
  alertAcknowledgeSchema,
  measureFilterSchema,
  placeOrderSchema,
  placeOrderBatchSchema,
  bulkProblemActionSchema,
  finderDismissSchema,
  loopResolveSchema,
  protocolEnrollSchema,
  ampDispositionSchema,
  superNoteFinalizeSchema,
  superNoteAugmentSchema,
  superNoteFhirSubmitSchema,
  superNoteAmendSchema,
  cohortCreateSchema,
  cohortMessageSchema,
} from './schemas/index.js';
export type {
  LoginRequest,
  RegisterRequest,
  ChangePasswordRequest,
  PasswordResetRequest,
  PasswordResetConfirmRequest,
  MfaSetupConfirmRequest,
  MfaVerifyRequest,
  MfaDisableRequest,
  PatientSearchParams,
  PatientCreateRequest,
  CareGapUpdateRequest,
  AlertAcknowledgeRequest,
  MeasureFilterParams,
  PlaceOrderRequest,
  PlaceOrderBatchRequest,
  BulkProblemActionRequest,
  FinderDismissRequest,
  LoopResolveRequest,
  ProtocolEnrollRequest,
  AmpDispositionRequest,
  SuperNoteFinalizeRequest,
  SuperNoteAugmentRequest,
  SuperNoteFhirSubmitRequest,
  SuperNoteAmendRequest,
  CohortCreateRequest,
  CohortMessageRequest,
} from './schemas/index.js';
