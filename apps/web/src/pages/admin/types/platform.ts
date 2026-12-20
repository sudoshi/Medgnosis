// =============================================================================
// Admin Console — Technical Platform, Warehouse, OMOP, Queues & Forensic Audit
// =============================================================================

export interface WarehouseSchemaTableInfo {
  schema_name: string;
  table_name: string;
  approx_rows: number;
  size_bytes: number;
}

export interface WarehouseMatViewInfo {
  view_name: string;
  is_populated: boolean;
  approx_rows: number;
  size_bytes: number;
}

export interface WarehouseSchemaHealth {
  schemas: Array<{
    schema: string;
    label: string;
    tableCount: number;
    approxTotalRows: number;
    totalSizeBytes: number;
  }>;
  edwTopTables: WarehouseSchemaTableInfo[];
  starMatViews: WarehouseMatViewInfo[];
  realtimeLane: {
    sourceMode: string;
    admissions: number;
    vitalStreams: number;
    ewsScores: number;
    glucoseStreams: number;
    latestVitalAt: string | null;
  };
  tombstones: {
    softDeletedCrosswalkRows: number;
    activeCrosswalkRows: number;
  };
  migrations: {
    applied: number;
    latestName: string | null;
    latestAppliedAt: string | null;
  };
}

export interface EtlDryRunEstimate {
  job: 'mat_views' | 'measures' | 'cohort_flags' | 'full_pipeline';
  estimatedSeconds: number;
  targetViews: string[];
  targetFacts: string[];
  activePatients: number;
  activeLocks: number;
  warnings: string[];
}

export interface AsyncEtlJobStatus {
  jobId: string;
  job: string;
  state: 'queued' | 'active' | 'completed' | 'failed';
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  result?: {
    job: string;
    status: 'success' | 'partial';
    total_duration_ms: number;
    steps: Array<{ name: string; status: 'ok' | 'error'; duration_ms: number; detail?: string }>;
  };
  error?: string;
}

export interface QueueJobSummary {
  id: string;
  name: string;
  state: string;
  attemptsMade: number;
  timestamp: number;
  processedOn: number | null;
  finishedOn: number | null;
  failedReason: string | null;
}

export interface ExternalIntegrationItem {
  key: string;
  title: string;
  status: 'enabled' | 'disabled' | 'planned';
  standards: string[];
  note: string;
}

export interface OmopCoverageSummary {
  cdmVersion: string;
  vocabularyMode: string;
  domains: Array<{
    domain: 'person' | 'condition_occurrence' | 'measurement';
    sourceTable: string;
    totalSourceRows: number;
    mappedConceptRows: number;
    unmappedRows: number;
    coveragePct: number;
    mappedCodeCount: number;
  }>;
  topUnmappedCodes: Array<{
    domain: string;
    codeSystem: string;
    code: string;
    label: string | null;
    rowCount: number;
  }>;
}

export interface AuditFacets {
  actions: Array<{ action: string; count: number }>;
  resourceTypes: Array<{ resourceType: string; count: number }>;
  isGlobalScope: boolean;
  orgId: number | null;
}

export interface AdminUserSession {
  id: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  user_agent: string | null;
  ip_address: string | null;
  is_active: boolean;
}

export interface QdmBridgeRunRow {
  run_id: number;
  operation: string;
  status: string;
  measure_code: string | null;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  records_processed: number | null;
  issue_count: number | null;
  summary: Record<string, unknown> | null;
}
