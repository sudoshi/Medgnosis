// =============================================================================
// Admin — Shared types
// =============================================================================

export interface AdminProviderOption {
  provider_id: number;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  npi_number: string | null;
  specialty: string | null;
  email: string | null;
  org_id: number | null;
}

export interface AdminUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string | null;
  role: string;
  org_id?: number | null;
  provider_id?: number | null;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
  provider_first_name: string | null;
  provider_last_name: string | null;
  provider_display_name?: string | null;
  provider_npi?: string | null;
  pending_invite: {
    id: string;
    expires_at: string;
    created_at: string;
    status: 'pending' | 'expired';
  } | null;
}

export interface AuthProviderSetting {
  provider_type: string;
  display_name: string;
  enabled: boolean;
  settings: Record<string, unknown>;
  updated_at: string;
}

export type HealthStatusWire = 'ok' | 'degraded' | 'blocked' | 'error' | 'disabled';

export interface SystemHealth {
  api: { status: HealthStatusWire; node_env: string };
  database: { status: HealthStatusWire; error?: string };
  redis: {
    status: HealthStatusWire;
    endpoint: string;
    pubsub?: {
      alert_pattern: string;
      patterns: number;
      alert_channels: number;
    };
    error?: string;
  };
  solr: {
    status: HealthStatusWire;
    enabled: boolean;
    url: string;
    cores: Array<{
      role: 'search' | 'clinical';
      name: string;
      healthy: boolean;
      status: Record<string, unknown> | null;
    }>;
    error?: string;
  };
  auth: {
    status: HealthStatusWire;
    local_enabled: boolean;
    oidc_enabled: boolean;
    providers: AuthProviderHealth[];
    error?: string;
  };
  workers: {
    status: HealthStatusWire;
    total_workers: number;
    counts: QueueCounts;
    completed_recent: number;
    failure_rate: number;
    stalled_queues: number;
    queues: WorkerQueueStatus[];
  };
  scheduler: SchedulerHealth;
  migrations: MigrationHealth;
  observability: SystemObservability;
  aetheris_engine?: {
    status: HealthStatusWire;
    configured: boolean;
    reachable: boolean;
    url: string;
    engine: string | null;
    llm_mode: string | null;
    synth_model: string | null;
    fda_mode: string | null;
    error?: string;
  };
  ehr_tenants: {
    status: HealthStatusWire;
    tenants: {
      total: number;
      active: number;
      disabled: number;
      healthy: number;
      degraded: number;
      blocked: number;
      production: number;
      sandbox: number;
      staging: number;
    };
    discovery: {
      with_snapshots: number;
      smart_ok: number;
      capability_ok: number;
      with_resource_support: number;
      issuer_mismatches: number;
      missing_authorization_endpoint: number;
      missing_token_endpoint: number;
      latest_snapshot_at: string | null;
    };
    backend_services: {
      tenants_with_enabled_clients: number;
      enabled_clients: number;
      ready_for_token_exchange: number;
      credentials_incomplete: number;
      scopes_missing: number;
      token_requests_24h: number;
      latest_token_issued_at: string | null;
      latest_token_expired: number;
    };
    smart_launch: {
      launches_started_24h: number;
      launches_denied_24h: number;
      callbacks_succeeded_24h: number;
      callbacks_failed_24h: number;
      handoffs_completed_24h: number;
      expired_pending_launches: number;
      latest_success_at: string | null;
    };
    fhir_api: {
      failed_requests_24h: number;
      auth_failures_24h: number;
      rate_limit_failures_24h: number;
      network_failures_24h: number;
      backend_token_failures_24h: number;
      backend_token_auth_failures_24h: number;
      latest_failure_at: string | null;
      affected_resource_types: string[];
    };
    resource_coverage: {
      required_resource_types: string[];
      tenants_with_required_bulk_coverage: number;
      tenants_missing_required_bulk_coverage: number;
      average_required_bulk_coverage: number | null;
    };
    issues: string[];
    error?: string;
  };
  ehr_bulk: {
    status: HealthStatusWire;
    queue_enabled: boolean;
    tenants: {
      total: number;
      active: number;
      with_backend_services: number;
      with_capability_snapshots: number;
      ready_for_bulk: number;
    };
    schedules: {
      enabled: number;
      due: number;
      failed_24h: number;
      next_run_at: string | null;
    };
    bulk_jobs: {
      active: number;
      failed_24h: number;
      completed_24h: number;
      latest_completed_at: string | null;
    };
    issues: string[];
    error?: string;
  };
  ehr_sync_alerts: {
    status: HealthStatusWire;
    enabled: boolean;
    configured: boolean;
    nightly_enabled: boolean;
    endpoint_host: string | null;
    last_dispatch_at: string | null;
    last_dispatch_status: string | null;
    last_dispatch_reason: string | null;
    last_issue_count: number | null;
    last_critical_issue_count: number | null;
    last_warning_issue_count: number | null;
    error?: string;
  };
  standards: {
    status: HealthStatusWire;
    checks: Array<{
      key: 'fhir' | 'deqm' | 'qrda' | 'qpp';
      label: string;
      status: HealthStatusWire;
      runtime_configured: boolean;
      detail: string;
      commands: string[];
      artifacts: {
        present: number;
        total: number;
        missing: string[];
      };
      last_run?: {
        status: string;
        errors: number;
        fixtures_validated: number;
        validated_at: string;
      } | null;
    }>;
    issues: string[];
  };
  duration_ms: number;
}

export interface AuthProviderHealth {
  provider_type: 'local' | 'oidc';
  display_name: string;
  enabled: boolean;
  status: HealthStatusWire;
  updated_at: string | null;
  last_test: {
    status: 'ok' | 'error';
    tested_at: string;
    response_ms: number | null;
    issuer: string | null;
    client_configured: boolean | null;
    error_code: string | null;
    error_message: string | null;
  } | null;
  issues: string[];
}

export interface EhrSyncAlertDispatchResult {
  status: string;
  reason: string;
  enabled: boolean;
  configured: boolean;
  endpointHost: string | null;
  generatedAt: string;
  tenantCount: number;
  issueCount: number;
  criticalIssueCount: number;
  warningIssueCount: number;
  statusCode?: number;
  error?: string;
}

export interface QueueCounts {
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
}

export interface WorkerQueueStatus {
  name: string;
  label: string;
  role: string;
  status: HealthStatusWire;
  workers: number;
  paused: boolean;
  counts: QueueCounts;
  repeatable_jobs?: number;
  next_run_at?: string | null;
  latest_completed_at?: string | null;
  stalled?: boolean;
  completed_recent?: number;
  error?: string;
}

export interface SchedulerHealth {
  status: HealthStatusWire;
  queue: string;
  workers: number;
  paused: boolean;
  repeatable_scheduled: boolean;
  next_run_at: string | null;
  last_run_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  completed_recent: number;
  failed_recent: number;
  hours_since_last_run: number | null;
  missed: boolean;
  stale_after_hours: number;
  issues: string[];
  error?: string;
}

export interface MigrationHealth {
  status: HealthStatusWire;
  migrations: {
    applied: number;
    latest_name: string | null;
    latest_applied_at: string | null;
    pending: number;
  };
  materialized_views: {
    total: number;
    populated: number;
    unpopulated: number;
    names_unpopulated: string[];
  };
  issues: string[];
  error?: string;
}

export interface SystemObservability {
  status: HealthStatusWire;
  worker_queue: {
    depth: number;
    failed: number;
    failure_rate: number;
    completed_recent: number;
    stalled_queues: number;
  };
  scheduler: {
    last_run_at: string | null;
    last_success_at: string | null;
    missed: boolean;
    hours_since_last_run: number | null;
  };
  ehr_launch: {
    started_24h: number;
    succeeded_24h: number;
    failed_24h: number;
    denied_24h: number;
    success_rate_24h: number | null;
  };
  bulk_import: {
    completed_24h: number;
    failed_24h: number;
    active: number;
    failure_rate_24h: number | null;
  };
}

export type SystemAlertDispatchStatus = 'sent' | 'skipped' | 'failed';
export type SystemAlertSeverity = 'ok' | 'info' | 'warning' | 'critical';

export interface SystemAlertingStatus {
  status: 'ok' | 'degraded' | 'disabled';
  enabled: boolean;
  configured: boolean;
  nightly_enabled: boolean;
  endpoint_host: string | null;
  last_dispatch_at: string | null;
  last_dispatch_status: SystemAlertDispatchStatus | null;
  last_dispatch_reason: string | null;
  last_severity: SystemAlertSeverity | null;
  last_issue_count: number | null;
  last_critical_issue_count: number | null;
  last_warning_issue_count: number | null;
  error?: string;
}

export interface SystemAlertDispatchResult {
  status: SystemAlertDispatchStatus;
  reason: string;
  enabled: boolean;
  configured: boolean;
  endpointHost: string | null;
  generatedAt: string;
  overallStatus: HealthStatusWire | 'disabled';
  severity: SystemAlertSeverity;
  issueCount: number;
  criticalIssueCount: number;
  warningIssueCount: number;
  statusCode?: number;
  error?: string;
}

// ─── Reporting artifact exports (Phase 5) ─────────────────────────────────────

export type MeasureExportArtifact = 'qrda-cat1' | 'qrda-cat3' | 'qpp' | 'deqm' | 'measure-report';

export interface MeasureExportSubmissionReadiness {
  /** Always false — external validation has not been run. */
  validated: false;
  /** External validator that gates submission readiness for this artifact. */
  validator: string;
  /** Human-readable reason the artifact is not yet submission-ready. */
  reason: string;
}

export interface MeasureExportBound {
  bounded: boolean;
  sampleCap?: number;
  patientCount?: number;
}

export interface MeasureExportResponse {
  artifact: MeasureExportArtifact;
  filename: string;
  contentType: string;
  /** The serialized artifact content to download. */
  content: string;
  submissionReadiness: MeasureExportSubmissionReadiness;
  meta: {
    measureCode: string;
    period: { start: string; end: string };
    bound: MeasureExportBound;
    populations: {
      initialPopulation: number;
      denominator: number;
      numerator: number;
      denominatorExclusion: number;
    };
  };
}

export type EhrVendor = 'epic' | 'oracle_cerner' | 'smart_generic' | 'hapi' | 'other';
export type EhrEnvironment = 'sandbox' | 'staging' | 'production';
export type EhrClientType = 'smart_launch' | 'backend_services' | 'cds_hooks';
export type EhrIngestRunMode = 'incremental' | 'backfill' | 'bulk' | 'manual';
export type EhrIngestRunStatus = 'running' | 'succeeded' | 'failed' | 'canceled';
export type EhrBulkJobStatus = 'accepted' | 'in_progress' | 'completed' | 'failed' | 'canceled';
export type EhrBulkExportLevel = 'system' | 'group' | 'patient';
export type EhrBulkScheduleSinceMode = 'none' | 'fixed' | 'last_success';
export type EhrClientAuthMethod =
  | 'public_pkce'
  | 'client_secret_post'
  | 'client_secret_basic'
  | 'private_key_jwt'
  | 'fhir_authorization_jwt'
  | 'shared_secret';
export type EhrClientApprovalStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'revoked'
  | 'unknown';

export interface EhrTenant {
  id: number;
  orgId: number | null;
  vendor: EhrVendor;
  name: string;
  environment: EhrEnvironment;
  fhirBaseUrl: string;
  smartConfigUrl: string | null;
  issuer: string | null;
  audience: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface EhrClientRegistration {
  id: number;
  ehrTenantId: number;
  clientType: EhrClientType;
  clientSlot: string;
  clientId: string;
  jwksUrl: string | null;
  redirectUris: string[];
  launchUrl: string | null;
  scopesRequested: string;
  scopesGranted: string;
  authMethod: EhrClientAuthMethod;
  profileId: string | null;
  profileVersion: string | null;
  portalAppId: string | null;
  approvalStatus: EhrClientApprovalStatus;
  approvalEvidence: Record<string, unknown>;
  enabled: boolean;
  hasClientSecretRef: boolean;
  hasPrivateKeyRef: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EhrClientReadiness {
  clientSlot: string;
  clientType: EhrClientType;
  clientId: string;
  authMethod: EhrClientAuthMethod;
  status: 'ready' | 'blocked';
  missing: string[];
}

export interface EhrCapabilitySnapshot {
  id: number;
  ehrTenantId: number;
  smartConfiguration: Record<string, unknown> | null;
  capabilityStatement: Record<string, unknown> | null;
  resourceSupport: Record<string, unknown>;
  capturedAt: string;
}

export interface EhrTenantDetail {
  tenant: EhrTenant;
  clientRegistrations: EhrClientRegistration[];
  latestCapabilitySnapshot: EhrCapabilitySnapshot | null;
  readiness: {
    clients: EhrClientReadiness[];
  };
}

export interface EhrIngestRunOperationalSummary {
  source: string;
  recommendedAction: string;
  durationMs: number | null;
  hasErrors: boolean;
  completionRatio: number | null;
  updateRatio: number | null;
  bulkJobId: string | null;
  bulkOutputCount: number | null;
  contextResourceTypesAttempted: string[];
  contextResourceTypesSkipped: number;
  contextResourcesReceived: number | null;
  contextResourcesStaged: number | null;
  contextErrors: number | null;
  continuationPagesRemaining: number | null;
  edwResourcesHydrated: number | null;
  edwResourcesFailed: number | null;
}

export interface EhrIngestRun {
  id: string;
  orgId: number | null;
  ehrTenantId: number;
  resourceType: string | null;
  mode: EhrIngestRunMode;
  status: EhrIngestRunStatus;
  requestedSince: string | null;
  startedAt: string;
  finishedAt: string | null;
  resourcesReceived: number;
  resourcesStaged: number;
  resourcesUpdated: number;
  errorCount: number;
  errorMessage: string | null;
  errors: unknown[];
  metadata: Record<string, unknown>;
  operationalSummary: EhrIngestRunOperationalSummary;
  createdAt: string;
  updatedAt: string;
}

export interface EhrBulkImportFile {
  id: string;
  bulkJobId: string;
  orgId: number | null;
  ehrTenantId: number;
  ingestRunId: string | null;
  resourceType: string;
  fileUrlHash: string;
  fileUrlRedacted: string;
  manifestCount: number | null;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  rowsRead: number;
  resourcesStaged: number;
  errorCount: number;
  error: Record<string, unknown> | null;
  startedAt: string | null;
  completedAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface EhrBulkImportSummary {
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  activeFiles: number;
  skippedFiles: number;
  rowsRead: number;
  manifestRows: number | null;
  resourcesStaged: number;
  errorCount: number;
  canResumeFailedFiles: boolean;
  ingestRunId: string | null;
  ingestStatus: string | null;
  ingestFinishedAt: string | null;
  edwResourcesHydrated: number | null;
  edwResourcesFailed: number | null;
  recommendedAction: string;
}

export interface EhrBulkJob {
  id: string;
  orgId: number | null;
  ehrTenantId: number;
  ingestRunId: string | null;
  exportLevel: EhrBulkExportLevel;
  groupId: string | null;
  patientId: string | null;
  status: EhrBulkJobStatus;
  resourceTypes: string[];
  since: string | null;
  typeFilters: string[];
  requestUrl: string;
  statusUrl: string;
  manifest: Record<string, unknown> | null;
  outputFiles: Array<{ type: string; url: string; count?: number }>;
  error: Record<string, unknown> | null;
  retryAfterSeconds: number | null;
  pollCount: number;
  requestedAt: string;
  nextPollAt: string | null;
  completedAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  importFiles: EhrBulkImportFile[];
  importSummary: EhrBulkImportSummary;
}

export interface EhrBulkSchedule {
  id: string;
  orgId: number | null;
  ehrTenantId: number;
  enabled: boolean;
  exportLevel: EhrBulkExportLevel;
  groupId: string | null;
  patientId: string | null;
  resourceTypes: string[];
  sinceMode: EhrBulkScheduleSinceMode;
  since: string | null;
  typeFilters: string[];
  intervalMinutes: number;
  maxResourcesPerFile: number | null;
  lastEnqueuedAt: string | null;
  lastQueueJobId: string | null;
  lastBulkJobId: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: Record<string, unknown> | null;
  nextRunAt: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type EhrSyncIssueSeverity = 'info' | 'warning' | 'critical';
export type EhrSyncIssueSource = 'crosswalk' | 'ingest' | 'bulk_schedule' | 'bulk_worker' | 'patient_sync' | 'bulk_import';

export interface EhrSyncResourceStatus {
  resourceType: string;
  totalResources: number;
  localTargetResources: number;
  unmappedLocalResources: number;
  patientLinkedResources: number;
  missingPatientResources: number;
  staleResources: number;
  collisionResources: number;
  collisionTargets: number;
  lastSeenAt: string | null;
  lastIngestSucceededAt: string | null;
  lastIngestStartedAt: string | null;
  ingestResourcesReceived: number;
  ingestResourcesStaged: number;
  ingestResourcesUpdated: number;
  lastBulkExportSucceededAt: string | null;
  lastBulkImportSucceededAt: string | null;
  bulkRowsRead: number;
  bulkResourcesStaged: number;
  bulkErrorCount: number;
  bulkFailedFileCount: number;
  bulkActiveFileCount: number;
}

export interface EhrCrosswalkSummary {
  totalResources: number;
  localTargetResources: number;
  unmappedLocalResources: number;
  patientLinkedResources: number;
  missingPatientResources: number;
  staleResources: number;
  collisionResources: number;
  collisionTargets: number;
  patientCrosswalks: number;
  resourceTypes: number;
  lastSeenAt: string | null;
  staleAfterDays: number;
}

export interface EhrBulkScheduleSyncSummary {
  enabledSchedules: number;
  dueSchedules: number;
  nextBulkScheduleAt: string | null;
  lastBulkScheduleSuccessAt: string | null;
  lastBulkScheduleFailureAt: string | null;
}

export interface EhrBulkWorkerSyncSummary {
  lastEventAt: string | null;
  latestAction: string | null;
  lastFailureAt: string | null;
  failures24h: number;
  incompleteImports24h: number;
  activeOverdueJobs: number;
  oldestOverdueJobAt: string | null;
}

export interface EhrPatientResourceStatus {
  localPatientId: number;
  patientResourceId: string | null;
  totalResources: number;
  localTargetResources: number;
  resourceTypes: number;
  staleResources: number;
  lastSeenAt: string | null;
  latestResourceType: string | null;
}

export interface EhrCrosswalkConflictTarget {
  resourceType: string;
  localTable: string;
  localId: number;
  sourceCount: number;
  sourceResourceIds: string[];
  patientCount: number;
  lastSeenAt: string | null;
}

export interface EhrStalePatientResourceStatus {
  localPatientId: number;
  patientResourceId: string | null;
  resourceType: string;
  staleResources: number;
  oldestSeenAt: string | null;
  latestSeenAt: string | null;
}

export interface EhrPatientSyncSummary {
  totalPatients: number;
  displayedPatients: number;
  stalePatients: number;
  lastPatientSeenAt: string | null;
  staleAfterDays: number;
}

export interface EhrSyncIssue {
  severity: EhrSyncIssueSeverity;
  source: EhrSyncIssueSource;
  code: string;
  message: string;
  recommendedAction: string;
  drilldownAvailable: boolean;
  resourceType: string | null;
  count: number | null;
  lastSeenAt: string | null;
}

export interface EhrTenantSyncStatus {
  ehrTenantId: number;
  generatedAt: string;
  crosswalk: EhrCrosswalkSummary;
  resources: EhrSyncResourceStatus[];
  bulkSchedule: EhrBulkScheduleSyncSummary;
  bulkWorker: EhrBulkWorkerSyncSummary;
  patientSync: EhrPatientSyncSummary;
  lastSuccessfulIngestAt: string | null;
  lastSuccessfulBulkExportAt: string | null;
  lastSuccessfulBulkImportAt: string | null;
  lastSeenAt: string | null;
  issues: EhrSyncIssue[];
  patientResources: EhrPatientResourceStatus[];
  conflictTargets: EhrCrosswalkConflictTarget[];
  stalePatientResources: EhrStalePatientResourceStatus[];
}

export type EhrReadinessIssueSeverity = 'info' | 'warning' | 'critical';

export interface EhrDiscoveryDriftIssue {
  code: string;
  severity: EhrReadinessIssueSeverity;
  message: string;
}

export interface EhrDiscoveryEvidence {
  latestSnapshotId: number | null;
  capturedAt: string | null;
  smartConfigurationUrl: string | null;
  capabilityStatementUrl: string | null;
  smartOk: boolean;
  capabilityOk: boolean;
  registeredIssuer: string | null;
  discoveredIssuer: string | null;
  issuerMatches: boolean | null;
  authorizationEndpointPresent: boolean;
  tokenEndpointPresent: boolean;
  fhirVersion: string | null;
  resourceCount: number;
  drift: EhrDiscoveryDriftIssue[];
}

export interface EhrCapabilityReadinessEvidence {
  previousSnapshotId: number | null;
  previousCapturedAt: string | null;
  addedResourceTypes: string[];
  removedResourceTypes: string[];
  changedResourceTypes: string[];
  changedResourceCount: number;
  requiredBulkResourceTypes: string[];
  supportedRequiredBulkResourceTypes: string[];
  missingRequiredBulkResourceTypes: string[];
  bulkResourceCoverageRatio: number | null;
}

export type EhrBackendCredentialStatus = 'not_configured' | 'ready' | 'incomplete';

export interface EhrBackendServicesEvidence {
  enabledClientCount: number;
  authMethods: string[];
  credentialStatus: EhrBackendCredentialStatus;
  hasClientSecretRef: boolean;
  hasPrivateKeyRef: boolean;
  hasJwksUrl: boolean;
  scopesRequestedCount: number;
  scopesGrantedCount: number;
  tokenEndpointPresent: boolean;
  readyForTokenExchange: boolean;
  latestTokenIssuedAt: string | null;
  latestTokenExpiresAt: string | null;
  latestTokenExpired: boolean | null;
  tokenRequests24h: number;
}

export interface EhrLaunchEvidence {
  latestLaunchStartedAt: string | null;
  latestLaunchDeniedAt: string | null;
  latestCallbackSucceededAt: string | null;
  latestCallbackFailedAt: string | null;
  latestHandoffCompletedAt: string | null;
  latestSessionCreatedAt: string | null;
  latestSessionConsumedAt: string | null;
  latestSessionHandoffConsumedAt: string | null;
  activePendingLaunches: number;
  expiredPendingLaunches: number;
  launchesStarted24h: number;
  launchesDenied24h: number;
  callbacksSucceeded24h: number;
  callbacksFailed24h: number;
  handoffsCompleted24h: number;
}

export interface EhrBulkDiagnosticEvidence {
  readyForManualKickoff: boolean;
  activeJobs: number;
  failedJobs24h: number;
  completedJobs24h: number;
  latestJobRequestedAt: string | null;
  latestCompletedAt: string | null;
  enabledScheduleCount: number;
  overdueScheduleCount: number;
  nextScheduledAt: string | null;
}

export interface EhrReadinessIssue {
  severity: EhrReadinessIssueSeverity;
  code: string;
  message: string;
}

export interface EhrTenantReadinessEvidence {
  ehrTenantId: number;
  generatedAt: string;
  discovery: EhrDiscoveryEvidence;
  capability: EhrCapabilityReadinessEvidence;
  backendServices: EhrBackendServicesEvidence;
  launch: EhrLaunchEvidence;
  bulkDiagnostics: EhrBulkDiagnosticEvidence;
  issues: EhrReadinessIssue[];
}

export interface AuditLog {
  audit_id: number;
  event_type: string;
  user_email: string | null;
  user_first_name: string | null;
  user_last_name: string | null;
  target_type: string | null;
  target_id: string | null;
  description: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface EtlLog {
  source_system: string;
  load_status: string;
  rows_inserted: number;
  created_at: string;
}

export interface Migration {
  migration_name: string;
  applied_at: string;
}
