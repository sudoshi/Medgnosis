// =============================================================================
// Medgnosis API — Admin Command Summary Aggregator
// Feeds the mode='admin' Priority Left Rail badges, persistent Safety Header,
// and Exception-First Command Center (/admin). Resilient to partial sidecar outages.
// =============================================================================

import { sql } from '@medgnosis/db';
import { config } from '../../config.js';
import { getSystemHealth, type HealthStatus } from '../systemHealth.js';
import { getEmpiMetrics } from '../identity/empiMetrics.js';

export interface AdminCommandException {
  id: string;
  pillar: 'clinical' | 'platform' | 'ops';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  metric?: string;
  targetPath: string;
  actionLabel: string;
}

export interface AdminCommandPillar {
  pillar: 'clinical' | 'platform' | 'ops';
  label: string;
  status: HealthStatus;
  headline: string;
  issueCount: number;
  metrics: Array<{ label: string; value: string | number }>;
}

export interface AdminCommandStoreVitality {
  key: string;
  name: string;
  kind: 'standard' | 'proprietary' | 'infrastructure';
  status: HealthStatus;
  summary: string;
  targetPath: string;
}

export interface AdminCommandSummaryPayload {
  environment: string;
  authorityScope: {
    isGlobal: boolean;
    role: string;
    orgId: number | null;
  };
  truthSignals: {
    measureEvaluator: string;
    surveillanceMode: string;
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
  pillars: AdminCommandPillar[];
  exceptions: AdminCommandException[];
  dataStores: AdminCommandStoreVitality[];
  generatedAt: string;
}

export async function buildAdminCommandSummary(input: {
  role: string;
  isGlobal: boolean;
  orgId: number | null;
}): Promise<AdminCommandSummaryPayload> {
  const [
    healthRes,
    empiRes,
    measureRes,
    vsacDriftRes,
    dqOpenRes,
    aiVetoesRes,
    invitesRes,
    audit24hRes,
    edwPatientsRes,
  ] = await Promise.allSettled([
    getSystemHealth(),
    getEmpiMetrics(),
    sql<{ total: string; held_or_shadow: string; open_bridge_issues: string }[]>`
      SELECT
        (SELECT COUNT(*) FROM phm_edw.measure_promotion_config)::text AS total,
        (SELECT COUNT(*) FROM phm_edw.measure_promotion_config WHERE promotion_mode IN ('manual_hold', 'cql_shadow'))::text AS held_or_shadow,
        (SELECT COUNT(*) FROM phm_edw.qdm_bridge_issue WHERE status = 'open' AND severity IN ('error', 'critical'))::text AS open_bridge_issues
    `,
    sql<{ drift_measures: string; total_vs: string }[]>`
      SELECT
        (
          SELECT COUNT(DISTINCT mvs.measure_id)
          FROM phm_edw.measure_value_set mvs
          JOIN phm_edw.measure_definition md ON md.measure_id = mvs.measure_id
          WHERE md.measure_code <> mvs.vsac_cms_id
        )::text AS drift_measures,
        (SELECT COUNT(*) FROM phm_edw.vsac_value_set)::text AS total_vs
    `,
    sql<{ open_count: string; critical_count: string }[]>`
      SELECT
        COUNT(*) FILTER (WHERE status = 'open')::text AS open_count,
        COUNT(*) FILTER (WHERE status = 'open' AND severity = 'critical')::text AS critical_count
      FROM phm_edw.dq_finding
    `,
    sql<{ veto_count: string }[]>`
      SELECT COUNT(*)::text AS veto_count
      FROM public.audit_log
      WHERE action = 'cockpit_gate_veto'
        AND created_at >= NOW() - INTERVAL '30 days'
    `,
    input.isGlobal
      ? sql<{ pending: string }[]>`
          SELECT COUNT(*)::text AS pending
          FROM public.app_user_invites
          WHERE accepted_at IS NULL AND revoked_at IS NULL
        `
      : sql<{ pending: string }[]>`
          SELECT COUNT(*)::text AS pending
          FROM public.app_user_invites i
          JOIN public.app_users u ON u.id = i.user_id
          WHERE i.accepted_at IS NULL
            AND i.revoked_at IS NULL
            AND u.org_id = ${input.orgId}
        `,
    input.isGlobal
      ? sql<{ count: string }[]>`
          SELECT COUNT(*)::text AS count
          FROM public.audit_log
          WHERE created_at >= NOW() - INTERVAL '24 hours'
        `
      : sql<{ count: string }[]>`
          SELECT COUNT(*)::text AS count
          FROM public.audit_log al
          JOIN public.app_users au ON au.id = al.user_id
          WHERE al.created_at >= NOW() - INTERVAL '24 hours'
            AND au.org_id = ${input.orgId}
        `,
    sql<{ count: string }[]>`
      SELECT GREATEST(0, COALESCE(c.reltuples, 0))::bigint::text AS count
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'phm_edw'
      WHERE c.relname = 'patient'
    `,
  ]);

  const health = healthRes.status === 'fulfilled' ? healthRes.value : null;
  const empi = empiRes.status === 'fulfilled' ? empiRes.value : null;
  const measureRow = measureRes.status === 'fulfilled' ? measureRes.value[0] : null;
  const vsacRow = vsacDriftRes.status === 'fulfilled' ? vsacDriftRes.value[0] : null;
  const dqRow = dqOpenRes.status === 'fulfilled' ? dqOpenRes.value[0] : null;
  const aiVetoRow = aiVetoesRes.status === 'fulfilled' ? aiVetoesRes.value[0] : null;
  const inviteRow = invitesRes.status === 'fulfilled' ? invitesRes.value[0] : null;
  const auditRow = audit24hRes.status === 'fulfilled' ? audit24hRes.value[0] : null;
  const patientCount = Number(edwPatientsRes.status === 'fulfilled' ? (edwPatientsRes.value[0]?.count ?? 0) : 0);

  const empiOpen = empi?.reviewQueue.open ?? 0;
  const terminologyDrift = Number(vsacRow?.drift_measures ?? 0);
  const vsacTotal = Number(vsacRow?.total_vs ?? 0);
  const openBridgeIssues = Number(measureRow?.open_bridge_issues ?? 0);
  const measureBlocked = openBridgeIssues + (health?.observability.qdm_bridge.blocking_issues ?? 0);
  const dqOpen = Number(dqRow?.open_count ?? 0);
  const dqCritical = Number(dqRow?.critical_count ?? 0);
  const aiVetoes = Number(aiVetoRow?.veto_count ?? 0);
  const pendingInvites = Number(inviteRow?.pending ?? 0);
  const audit24h = Number(auditRow?.count ?? 0);
  const workerFailed = (health?.workers.counts.failed ?? 0) + (health?.workers.stalled_queues ?? 0);
  const unpopulatedMvs = health?.migrations.materialized_views.unpopulated ?? 0;
  const pendingMigrations = health?.migrations.migrations.pending ?? 0;
  const warehouseStale = unpopulatedMvs + pendingMigrations;
  const interopIssues =
    (health?.ehr_tenants.tenants.blocked ?? 0) +
    (health?.ehr_tenants.tenants.degraded ?? 0) +
    (health?.ehr_tenants.fhir_api.failed_requests_24h ?? 0);
  const solrUnhealthy =
    health?.solr.enabled
      ? health.solr.cores.filter((c) => !c.healthy).length
      : 0;

  const exceptions: AdminCommandException[] = [];

  if (health?.database.status === 'error') {
    exceptions.push({
      id: 'db-down',
      pillar: 'platform',
      severity: 'critical',
      title: 'Primary PostgreSQL warehouse unreachable',
      detail: health.database.error ?? 'Database health probe failed.',
      targetPath: '/admin/ops/runtime',
      actionLabel: 'Inspect runtime',
    });
  }

  if (empiOpen > 0) {
    exceptions.push({
      id: 'empi-open',
      pillar: 'clinical',
      severity: empiOpen >= 10 ? 'critical' : 'warning',
      title: 'EMPI patient identity conflicts awaiting steward adjudication',
      detail: 'Unresolved possible matches or identifier conflicts risk fragmented records or chart overlays.',
      metric: `${empiOpen} open`,
      targetPath: '/admin/clinical/identity',
      actionLabel: 'Adjudicate queue',
    });
  }

  if (openBridgeIssues > 0) {
    exceptions.push({
      id: 'qdm-bridge-issues',
      pillar: 'clinical',
      severity: 'critical',
      title: 'Blocking QDM / CQL bridge issues open',
      detail: 'Measure evaluation shadow pipeline has unresolved error/critical bridge issues.',
      metric: `${openBridgeIssues} blocking`,
      targetPath: '/admin/clinical/measures',
      actionLabel: 'Triage bridge',
    });
  }

  if (workerFailed > 0) {
    exceptions.push({
      id: 'worker-failed',
      pillar: 'ops',
      severity: 'critical',
      title: 'Background BullMQ worker failures or stalled queues detected',
      detail: `${health?.workers.counts.failed ?? 0} failed jobs · ${health?.workers.stalled_queues ?? 0} stalled queue(s).`,
      metric: `${workerFailed} alerts`,
      targetPath: '/admin/ops/runtime',
      actionLabel: 'Inspect queues',
    });
  }

  if (health?.scheduler.missed) {
    exceptions.push({
      id: 'scheduler-missed',
      pillar: 'ops',
      severity: 'warning',
      title: 'Nightly clinical scheduler missed its freshness window',
      detail: `Exceeds ${health.scheduler.stale_after_hours}h staleness SLA.`,
      targetPath: '/admin/ops/runtime',
      actionLabel: 'Review scheduler',
    });
  }

  if ((health?.ehr_tenants.tenants.blocked ?? 0) > 0 || (health?.ehr_tenants.tenants.degraded ?? 0) > 0) {
    exceptions.push({
      id: 'ehr-tenant-degraded',
      pillar: 'platform',
      severity: (health?.ehr_tenants.tenants.blocked ?? 0) > 0 ? 'critical' : 'warning',
      title: 'EHR / FHIR tenant connectivity or readiness degraded',
      detail: `${health?.ehr_tenants.tenants.blocked ?? 0} blocked · ${health?.ehr_tenants.tenants.degraded ?? 0} degraded · ${health?.ehr_tenants.fhir_api.failed_requests_24h ?? 0} FHIR errors (24h).`,
      metric: `${(health?.ehr_tenants.tenants.blocked ?? 0) + (health?.ehr_tenants.tenants.degraded ?? 0)} tenants`,
      targetPath: '/admin/platform/interop',
      actionLabel: 'Diagnose tenants',
    });
  }

  if (unpopulatedMvs > 0 || pendingMigrations > 0) {
    exceptions.push({
      id: 'warehouse-stale',
      pillar: 'platform',
      severity: pendingMigrations > 0 ? 'critical' : 'warning',
      title: 'Data warehouse views or schema migrations require attention',
      detail: `${unpopulatedMvs} unpopulated star materialized view(s) · ${pendingMigrations} pending migration(s).`,
      targetPath: '/admin/platform/warehouse',
      actionLabel: 'Open warehouse',
    });
  }

  if (terminologyDrift > 0) {
    exceptions.push({
      id: 'vsac-drift',
      pillar: 'clinical',
      severity: 'warning',
      title: 'VSAC measure-to-value-set version drift present',
      detail: 'Local measure code versions differ from matched VSAC CMS versions; review before CQL promotion.',
      metric: `${terminologyDrift} measures`,
      targetPath: '/admin/clinical/terminologies',
      actionLabel: 'Inspect drift',
    });
  }

  if (dqOpen > 0) {
    exceptions.push({
      id: 'dq-open',
      pillar: 'ops',
      severity: dqCritical > 0 ? 'critical' : 'warning',
      title: 'Data Quality anomaly findings open in Rogues’ Gallery',
      detail: `${dqCritical} critical · ${dqOpen} total open findings across clinical feeds.`,
      metric: `${dqOpen} open`,
      targetPath: '/admin/ops/conformance',
      actionLabel: 'Triage DQ',
    });
  }

  if (solrUnhealthy > 0) {
    exceptions.push({
      id: 'solr-down',
      pillar: 'platform',
      severity: 'warning',
      title: 'Apache Solr search core unhealthy',
      detail: `${solrUnhealthy} configured Solr core(s) failed health ping.`,
      targetPath: '/admin/platform/search-omop',
      actionLabel: 'Check Solr',
    });
  }

  const clinicalIssueCount = empiOpen + openBridgeIssues + terminologyDrift;
  const platformIssueCount =
    (health?.ehr_tenants.tenants.blocked ?? 0) +
    (health?.ehr_tenants.tenants.degraded ?? 0) +
    warehouseStale +
    solrUnhealthy;
  const opsIssueCount = workerFailed + (health?.scheduler.missed ? 1 : 0) + dqCritical;

  const pillars: AdminCommandPillar[] = [
    {
      pillar: 'clinical',
      label: 'Pillar I · Core Clinical',
      status:
        openBridgeIssues > 0
          ? 'blocked'
          : empiOpen > 0 || terminologyDrift > 0
            ? 'degraded'
            : 'ok',
      headline:
        clinicalIssueCount > 0
          ? `${clinicalIssueCount} clinical governance item(s) to review`
          : 'Terminologies, measures, EMPI & Layer 4 nominal',
      issueCount: clinicalIssueCount,
      metrics: [
        { label: 'VSAC Sets', value: vsacTotal },
        { label: 'EMPI Open', value: empiOpen },
        { label: 'L4 Vetoes (30d)', value: aiVetoes },
      ],
    },
    {
      pillar: 'platform',
      label: 'Pillar II · Technical & Data',
      status:
        health?.database.status === 'error' || (health?.ehr_tenants.tenants.blocked ?? 0) > 0
          ? 'blocked'
          : platformIssueCount > 0
            ? 'degraded'
            : 'ok',
      headline:
        platformIssueCount > 0
          ? `${platformIssueCount} warehouse or interop issue(s) active`
          : 'Warehouse, EHR interop, Solr & IAM healthy',
      issueCount: platformIssueCount,
      metrics: [
        { label: 'EDW Patients', value: patientCount },
        { label: 'Active Tenants', value: health?.ehr_tenants.tenants.active ?? 0 },
        { label: 'Pending Invites', value: pendingInvites },
      ],
    },
    {
      pillar: 'ops',
      label: 'Pillar III · Monitoring & Ops',
      status:
        workerFailed > 0
          ? 'error'
          : health?.scheduler.missed || dqOpen > 0
            ? 'degraded'
            : 'ok',
      headline:
        opsIssueCount > 0
          ? `${opsIssueCount} runtime or compliance alert(s)`
          : 'Workers, scheduler, validators & audit healthy',
      issueCount: opsIssueCount,
      metrics: [
        { label: 'Workers', value: health?.workers.total_workers ?? 0 },
        { label: 'Failed Jobs', value: health?.workers.counts.failed ?? 0 },
        { label: 'Audit (24h)', value: audit24h },
      ],
    },
  ];

  const dataStores: AdminCommandStoreVitality[] = [
    {
      key: 'phm_edw',
      name: 'PHM EDW + Star Schema',
      kind: 'proprietary',
      status: health?.database.status ?? 'degraded',
      summary: `~${patientCount.toLocaleString()} patients · ${health?.migrations.migrations.applied ?? 0} migrations · ${health?.migrations.materialized_views.populated ?? 0}/${health?.migrations.materialized_views.total ?? 0} MVs`,
      targetPath: '/admin/platform/warehouse',
    },
    {
      key: 'vsac',
      name: 'VSAC & Clinical Terminologies',
      kind: 'standard',
      status: terminologyDrift > 0 ? 'degraded' : vsacTotal > 0 ? 'ok' : 'disabled',
      summary: `${vsacTotal.toLocaleString()} value sets · ${terminologyDrift} version-drift measure(s)`,
      targetPath: '/admin/clinical/terminologies',
    },
    {
      key: 'cql_engine',
      name: 'HAPI CQL Clinical Reasoning',
      kind: 'standard',
      status: health?.cql_engine.status ?? 'disabled',
      summary: health?.cql_engine.reachable
        ? `Reachable · ${health.cql_engine.loaded.artifacts} artifact(s) loaded`
        : health?.cql_engine.runtime_configured
          ? 'Configured but unreachable'
          : 'Optional sidecar disabled (SQL authoritative)',
      targetPath: '/admin/clinical/measures',
    },
    {
      key: 'santempi',
      name: 'EMPI / SanteMPI Identity',
      kind: 'standard',
      status: empiOpen > 0 ? 'degraded' : config.mpiEnabled ? 'ok' : 'disabled',
      summary: `${(empi?.persons.active ?? 0).toLocaleString()} active persons · ${empiOpen} open review(s)`,
      targetPath: '/admin/clinical/identity',
    },
    {
      key: 'aetheris',
      name: 'Aetheris GPU & MedGemma / L4',
      kind: 'proprietary',
      status: health?.aetheris_engine?.status ?? 'disabled',
      summary: health?.aetheris_engine?.reachable
        ? `${health.aetheris_engine.synth_model ?? 'MedGemma'} · ${aiVetoes} L4 vetoes (30d)`
        : `Deterministic TS core active · ${aiVetoes} L4 vetoes (30d)`,
      targetPath: '/admin/clinical/ai-cds',
    },
    {
      key: 'solr',
      name: 'Apache Solr Search + CDC',
      kind: 'infrastructure',
      status: health?.solr.status ?? 'disabled',
      summary: health?.solr.enabled
        ? `${health.solr.cores.filter((c) => c.healthy).length}/${health.solr.cores.length} cores healthy`
        : 'Disabled (PostgreSQL fallback)',
      targetPath: '/admin/platform/search-omop',
    },
    {
      key: 'redis',
      name: 'Redis 7 & BullMQ (17 Workers)',
      kind: 'infrastructure',
      status: health?.redis.status ?? 'degraded',
      summary: `${health?.workers.total_workers ?? 0} workers · ${health?.workers.counts.active ?? 0} active · ${health?.workers.counts.failed ?? 0} failed`,
      targetPath: '/admin/ops/runtime',
    },
  ];

  const surveillanceSource = (process.env['SURVEILLANCE_SOURCE'] ?? 'simulated').toLowerCase();
  const measureEvaluator = (process.env['MEASURE_EVALUATOR'] ?? 'sql').toLowerCase();

  return {
    environment: config.nodeEnv,
    authorityScope: {
      isGlobal: input.isGlobal,
      role: input.role,
      orgId: input.orgId,
    },
    truthSignals: {
      measureEvaluator,
      surveillanceMode: surveillanceSource,
      cloudAiBaaSigned: config.anthropicBaaSigned,
      localAuthEnabled: config.localAuthEnabled,
      oidcEnabled: health?.auth.oidc_enabled ?? config.oidcEnabled,
    },
    badges: {
      exceptions: exceptions.length,
      terminologyDrift,
      measureBlocked,
      knowledgePending: 0,
      empiOpen,
      aiVetoes,
      warehouseStale,
      interopIssues,
      solrUnhealthy,
      pendingInvites,
      workerFailed,
      dqOpen,
      alertStatus: 0,
      audit24h,
    },
    pillars,
    exceptions,
    dataStores,
    generatedAt: new Date().toISOString(),
  };
}
