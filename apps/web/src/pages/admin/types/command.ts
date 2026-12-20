// =============================================================================
// Admin Console — Command Center, Safety Header & Exception Triage Types
// =============================================================================

import type { HealthStatusWire } from '../types.js';

export type AdminExceptionSeverity = 'critical' | 'warning' | 'info';

export interface AdminExceptionItem {
  id: string;
  pillar: 'clinical' | 'platform' | 'ops';
  severity: AdminExceptionSeverity;
  title: string;
  detail: string;
  metric?: string;
  targetPath: string;
  actionLabel: string;
}

export interface AdminPillarHealthSummary {
  pillar: 'clinical' | 'platform' | 'ops';
  label: string;
  status: HealthStatusWire;
  headline: string;
  issueCount: number;
  metrics: Array<{ label: string; value: string | number }>;
}

export interface AdminDataStoreVitality {
  key: string;
  name: string;
  kind: 'standard' | 'proprietary' | 'infrastructure';
  status: HealthStatusWire;
  summary: string;
  targetPath: string;
}

export interface AdminCommandSummary {
  environment: string;
  authorityScope: {
    isGlobal: boolean;
    role: string;
    orgId: number | null;
  };
  truthSignals: {
    measureEvaluator: 'sql' | 'cql' | string;
    surveillanceMode: 'simulated' | 'hl7v2' | string;
    cloudAiBaaSigned: boolean;
    localAuthEnabled: boolean;
    oidcEnabled: boolean;
  };
  badges: {
    exceptions: number;
    terminologyDrift: number;
    measureBlocked: number;
    knowledgePending: number;
    empiOpen: number;
    aiVetoes: number;
    warehouseStale: number;
    interopIssues: number;
    solrUnhealthy: number;
    pendingInvites: number;
    workerFailed: number;
    dqOpen: number;
    alertStatus: number;
    audit24h: number;
  };
  pillars: AdminPillarHealthSummary[];
  exceptions: AdminExceptionItem[];
  dataStores: AdminDataStoreVitality[];
  generatedAt: string;
}
