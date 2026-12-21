// =============================================================================
// Admin Pillar II — Unified Clinical Interoperability & External Feeds
// Consolidates:
//   1. Decomposed EHR Tenants & Bulk Data (fixing Oracle 'oracle_cerner' enum,
//      edit drawer population, and wiring all 6 previously unused endpoints)
//   2. External Clinical Feeds Registry (Epic FHIR, LIS, RIS/PACS Orthanc,
//      and HL7v2 Surveillance intake/tick)
//   3. Legacy FHIR R4 Probes (clearly badged deprecated table fhir_endpoint)
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Database,
  Globe,
  Play,
  PlugZap,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Server,
  Zap,
} from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { fmtDateTime, StatusBadge } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type {
  EhrBulkJob,
  EhrBulkSchedule,
  EhrEnvironment,
  EhrIngestRun,
  EhrTenant,
  EhrTenantDetail,
  EhrTenantReadinessEvidence,
  EhrTenantSyncStatus,
  EhrVendor,
  FhirEndpoint,
} from '../types.js';
import type { ExternalIntegrationItem } from '../types/platform.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type InteropSection = 'tenants' | 'external-feeds' | 'legacy-fhir';
type TenantSubTab = 'readiness' | 'sync' | 'bulk' | 'ingest';

const VENDOR_PRESETS: ReadonlyArray<{
  label: string;
  vendor: EhrVendor;
  environment: EhrEnvironment;
  displayName: string;
  fhirBaseUrl: string;
  smartConfigUrl: string;
}> = [
  {
    label: 'Epic Sandbox',
    vendor: 'epic',
    environment: 'sandbox',
    displayName: 'Epic Interconnect Sandbox',
    fhirBaseUrl: 'https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4',
    smartConfigUrl: 'https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4/.well-known/smart-configuration',
  },
  {
    label: 'Oracle Health (Cerner)',
    vendor: 'oracle_cerner',
    environment: 'sandbox',
    displayName: 'Oracle Health Sandbox R4',
    fhirBaseUrl: 'https://fhir-open.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d',
    smartConfigUrl: 'https://fhir-open.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d/.well-known/smart-configuration',
  },
  {
    label: 'SMART Health IT',
    vendor: 'smart_generic',
    environment: 'sandbox',
    displayName: 'SMART Health IT R4',
    fhirBaseUrl: 'https://r4.smarthealthit.org',
    smartConfigUrl: 'https://r4.smarthealthit.org/.well-known/smart-configuration',
  },
];

export function ClinicalInteropPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSection: InteropSection =
    searchParams.get('view') === 'legacy-fhir'
      ? 'legacy-fhir'
      : searchParams.get('view') === 'external-feeds'
        ? 'external-feeds'
        : 'tenants';

  const [section, setSection] = useState<InteropSection>(initialSection);
  const [tenantTab, setTenantTab] = useState<TenantSubTab>('readiness');
  const [selectedTenantId, setSelectedTenantId] = useState<number | null>(null);
  const [tenantDrawerOpen, setTenantDrawerOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<EhrTenant | null>(null);
  const [selectedRun, setSelectedRun] = useState<EhrIngestRun | null>(null);
  const [hl7Sample, setHl7Sample] = useState('');
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  // Tenant form state (supports both Create and Edit!)
  const [formTenantKey, setFormTenantKey] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formVendor, setFormVendor] = useState<EhrVendor>('epic');
  const [formEnv, setFormEnv] = useState<EhrEnvironment>('sandbox');
  const [formFhirUrl, setFormFhirUrl] = useState('');
  const [formSmartUrl, setFormSmartUrl] = useState('');
  const [formIssuer, setFormIssuer] = useState('');

  // Queries
  const tenantsQ = useQuery({
    queryKey: ['ehr', 'admin', 'tenants'],
    queryFn: () => api.get<{ tenants: EhrTenant[] }>('/ehr/admin/tenants'),
    staleTime: 30_000,
  });

  const tenants = useMemo(() => tenantsQ.data?.data?.tenants ?? [], [tenantsQ.data]);

  useEffect(() => {
    if (tenants.length > 0 && (selectedTenantId === null || !tenants.some((t) => t.id === selectedTenantId))) {
      setSelectedTenantId(tenants[0].id);
    }
  }, [tenants, selectedTenantId]);

  const detailQ = useQuery({
    queryKey: ['ehr', 'admin', 'tenant', selectedTenantId],
    queryFn: () => api.get<EhrTenantDetail>(`/ehr/admin/tenants/${selectedTenantId}`),
    enabled: section === 'tenants' && selectedTenantId !== null,
  });

  const readinessQ = useQuery({
    queryKey: ['ehr', 'admin', 'readiness', selectedTenantId],
    queryFn: () => api.get<{ readinessEvidence: EhrTenantReadinessEvidence }>(`/ehr/admin/tenants/${selectedTenantId}/readiness-evidence`),
    enabled: section === 'tenants' && selectedTenantId !== null && tenantTab === 'readiness',
  });

  const syncQ = useQuery({
    queryKey: ['ehr', 'admin', 'sync-status', selectedTenantId],
    queryFn: () => api.get<{ syncStatus: EhrTenantSyncStatus }>(`/ehr/admin/tenants/${selectedTenantId}/sync-status`),
    enabled: section === 'tenants' && selectedTenantId !== null && tenantTab === 'sync',
  });

  const bulkJobsQ = useQuery({
    queryKey: ['ehr', 'admin', 'bulk-jobs', selectedTenantId],
    queryFn: () => api.get<{ bulkJobs: EhrBulkJob[] }>(`/ehr/admin/tenants/${selectedTenantId}/bulk-jobs?limit=15`),
    enabled: section === 'tenants' && selectedTenantId !== null && tenantTab === 'bulk',
  });

  const bulkSchedulesQ = useQuery({
    queryKey: ['ehr', 'admin', 'bulk-schedules', selectedTenantId],
    queryFn: () => api.get<{ bulkSchedules: EhrBulkSchedule[] }>(`/ehr/admin/tenants/${selectedTenantId}/bulk-schedules`),
    enabled: section === 'tenants' && selectedTenantId !== null && tenantTab === 'bulk',
  });

  const ingestRunsQ = useQuery({
    queryKey: ['ehr', 'admin', 'ingest-runs', selectedTenantId],
    queryFn: () => api.get<{ ingestRuns: EhrIngestRun[] }>(`/ehr/admin/tenants/${selectedTenantId}/ingest-runs?limit=30`),
    enabled: section === 'tenants' && selectedTenantId !== null && tenantTab === 'ingest',
  });

  const registryQ = useQuery({
    queryKey: ['admin', 'integrations', 'registry'],
    queryFn: () =>
      api.get<{ integrations: ExternalIntegrationItem[]; surveillanceSource: string }>(
        '/admin/integrations/registry',
      ),
    enabled: section === 'external-feeds',
  });

  const legacyFhirQ = useQuery({
    queryKey: ['admin', 'fhir-endpoints'],
    queryFn: () => api.get<{ endpoints: FhirEndpoint[] }>('/admin/fhir-endpoints'),
    enabled: section === 'legacy-fhir',
  });

  // Mutations
  const openCreateTenant = () => {
    setEditingTenant(null);
    setFormTenantKey('');
    setFormDisplayName('');
    setFormVendor('epic');
    setFormEnv('sandbox');
    setFormFhirUrl('');
    setFormSmartUrl('');
    setFormIssuer('');
    setTenantDrawerOpen(true);
  };

  const openEditTenant = (t: EhrTenant) => {
    setEditingTenant(t);
    setFormTenantKey(String(t.id));
    setFormDisplayName(t.name);
    setFormVendor(t.vendor);
    setFormEnv(t.environment);
    setFormFhirUrl(t.fhirBaseUrl);
    setFormSmartUrl(t.smartConfigUrl ?? '');
    setFormIssuer(t.issuer ?? '');
    setTenantDrawerOpen(true);
  };

  const upsertTenantMut = useMutation({
    mutationFn: () =>
      api.post('/ehr/admin/tenants', {
        name: formDisplayName.trim(),
        vendor: formVendor,
        environment: formEnv,
        fhirBaseUrl: formFhirUrl.trim(),
        smartConfigUrl: formSmartUrl.trim() || undefined,
        issuer: formIssuer.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(editingTenant ? 'Tenant updated' : 'EHR tenant registered');
      setTenantDrawerOpen(false);
      void qc.invalidateQueries({ queryKey: ['ehr', 'admin'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to save tenant')),
  });

  const diagnosticsMut = useMutation({
    mutationFn: () => api.post(`/ehr/admin/tenants/${selectedTenantId}/discover`, {}),
    onSuccess: () => {
      toast.success('SMART discovery & CapabilityStatement snapshot refreshed');
      void qc.invalidateQueries({ queryKey: ['ehr', 'admin'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Diagnostics failed')),
  });

  const tokenCheckMut = useMutation({
    mutationFn: () => api.post(`/ehr/admin/tenants/${selectedTenantId}/backend-token-check`, {}),
    onSuccess: () => {
      toast.success('Backend Services token exchange succeeded');
      void qc.invalidateQueries({ queryKey: ['ehr', 'admin', 'readiness', selectedTenantId] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Backend token check failed')),
  });

  const qdmCqlLoadMut = useMutation({
    mutationFn: () => api.post(`/ehr/admin/tenants/${selectedTenantId}/qdm/cql-load`, {}),
    onSuccess: () => toast.success('Tenant QDM/QI-Core evidence loaded into CQL sidecar'),
    onError: (err) => toast.error(apiErrorMessage(err, 'QDM/CQL load failed')),
  });

  const bulkKickoffMut = useMutation({
    mutationFn: () => api.post(`/ehr/admin/tenants/${selectedTenantId}/bulk-exports`, { exportLevel: 'system' }),
    onSuccess: () => {
      toast.success('Bulk Data $export kickoff enqueued');
      setBulkConfirmOpen(false);
      void qc.invalidateQueries({ queryKey: ['ehr', 'admin', 'bulk-jobs', selectedTenantId] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Bulk export kickoff failed')),
  });

  const replayQdmMut = useMutation({
    mutationFn: (runId: string) =>
      api.post(`/ehr/admin/tenants/${selectedTenantId}/ingest-runs/${encodeURIComponent(runId)}/qdm-normalization`, {}),
    onSuccess: () => {
      toast.success('QDM normalization replay completed');
      void qc.invalidateQueries({ queryKey: ['ehr', 'admin', 'ingest-runs', selectedTenantId] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'QDM replay failed')),
  });

  const surveillanceTickMut = useMutation({
    mutationFn: () => api.post('/surveillance/tick', {}),
    onSuccess: () => toast.success('Surveillance stream tick executed'),
    onError: (err) => toast.error(apiErrorMessage(err, 'Surveillance tick failed')),
  });

  const hl7IngestMut = useMutation({
    mutationFn: () => api.post('/surveillance/hl7v2/ingest', { message: hl7Sample }),
    onSuccess: () => {
      toast.success('HL7v2 ORU^R01 message ingested');
      setHl7Sample('');
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'HL7v2 ingestion failed')),
  });

  const legacyProbeMut = useMutation({
    mutationFn: (vars: { id: number; action: 'test' | 'sync' }) =>
      api.post(`/admin/fhir-endpoints/${vars.id}/${vars.action}`, {}),
    onSuccess: (_res, vars) => {
      toast.success(vars.action === 'test' ? 'CapabilityStatement probe succeeded' : 'Probe timestamp recorded');
      void qc.invalidateQueries({ queryKey: ['admin', 'fhir-endpoints'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'FHIR probe failed')),
  });

  const selectedTenant = tenants.find((t) => t.id === selectedTenantId) ?? null;
  const readiness = readinessQ.data?.data?.readinessEvidence;
  const syncStatus = syncQ.data?.data?.syncStatus;
  const bulkJobs = bulkJobsQ.data?.data?.bulkJobs ?? [];
  const bulkSchedules = bulkSchedulesQ.data?.data?.bulkSchedules ?? [];
  const ingestRuns = ingestRunsQ.data?.data?.ingestRuns ?? [];

  const switchSection = (next: InteropSection) => {
    setSection(next);
    if (next === 'tenants') setSearchParams({});
    else setSearchParams({ view: next });
  };

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <PlugZap size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">Clinical Interoperability &amp; External Feeds</h2>
            <p className="text-[10.5px] text-dim truncate">
              EHR tenants (Epic / Oracle Health / SMART), Bulk Data, LIS, RIS/PACS Orthanc, HL7v2 surveillance &amp; legacy FHIR probes
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30 shrink-0">
          {([
            ['tenants', 'EHR Tenants & Bulk'],
            ['external-feeds', 'LIS · PACS · HL7v2'],
            ['legacy-fhir', 'Legacy FHIR Probes'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchSection(id)}
              className={[
                'px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors whitespace-nowrap',
                section === id
                  ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                  : 'text-dim hover:text-bright border border-transparent',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: EHR Tenants Master-Detail */}
      {section === 'tenants' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch xl:flex-1 xl:min-h-0 xl:grid-rows-[minmax(0,1fr)]">
          {/* Left Tenant Directory Rail */}
          <aside className="xl:col-span-4 neo-surface p-0 overflow-hidden min-w-0 flex flex-col xl:min-h-0">
            <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Tenant Registry ({tenants.length})
              </span>
              <Button size="sm" onClick={openCreateTenant} className="h-6 px-2 text-[11px] gap-1">
                <Plus size={11} />
                <span>Register</span>
              </Button>
            </div>

            {tenantsQ.isError ? (
              <div className="p-3">
                <QueryError what="EHR tenant registry" onRetry={() => void tenantsQ.refetch()} />
              </div>
            ) : tenants.length === 0 ? (
              <div className="p-5 text-center text-xs text-ghost">No EHR tenants configured.</div>
            ) : (
              <div className="divide-y divide-edge/15 min-h-[260px] max-h-[65vh] xl:max-h-none xl:flex-1 overflow-y-auto scrollbar-thin">
                {tenants.map((t) => {
                  const active = t.id === selectedTenantId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTenantId(t.id)}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-surface-hover)]/70 ${
                        active ? 'bg-[var(--primary-bg)]/50 border-l-2 border-info' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-bright truncate">{t.name}</span>
                        <span className={`sig-chip text-[8.5px] ${t.status === 'active' ? 'optimal' : 'nominal'}`}>
                          {t.environment}
                        </span>
                      </div>
                      <div className="font-data text-[10.5px] text-dim mt-0.5 truncate">
                        {t.vendor} · Tenant #{t.id}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right Scoped Tenant Workspace */}
          <section className="xl:col-span-8 space-y-2.5 min-w-0">
            {selectedTenant ? (
              <>
                <div className="neo-surface p-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-xs font-bold text-bright truncate">{selectedTenant.name}</h3>
                      <span className="sig-chip info text-[8.5px]">{selectedTenant.vendor}</span>
                      <span className="sig-chip nominal text-[8.5px]">{selectedTenant.environment}</span>
                    </div>
                    <p className="font-data text-[10.5px] text-ghost truncate mt-0.5" title={selectedTenant.fhirBaseUrl}>
                      {selectedTenant.fhirBaseUrl}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <Button size="sm" variant="secondary" className="h-7 px-2 text-[11px]" onClick={() => openEditTenant(selectedTenant)}>
                      Edit Tenant
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={diagnosticsMut.isPending}
                      onClick={() => diagnosticsMut.mutate()}
                      className="h-7 px-2 text-[11px] gap-1"
                    >
                      <RefreshCw size={11} className={diagnosticsMut.isPending ? 'animate-spin' : ''} />
                      <span>Run diagnostics</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 px-2 text-[11px]"
                      disabled={tokenCheckMut.isPending}
                      onClick={() => tokenCheckMut.mutate()}
                    >
                      Token Check
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={qdmCqlLoadMut.isPending}
                      onClick={() => qdmCqlLoadMut.mutate()}
                      className="h-7 px-2 text-[11px] gap-1"
                    >
                      <Database size={11} />
                      <span>Load QDM → CQL</span>
                    </Button>
                  </div>
                </div>

                {/* Scoped Tenant Sub-Tabs */}
                <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30">
                  {([
                    ['readiness', 'Readiness & Discovery'],
                    ['sync', 'Sync & Crosswalk'],
                    ['bulk', 'Bulk Data & Schedules'],
                    ['ingest', 'Ingest Runs & QDM'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTenantTab(id)}
                      className={[
                        'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors',
                        tenantTab === id
                          ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                          : 'text-dim hover:text-bright border border-transparent',
                      ].join(' ')}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {tenantTab === 'readiness' && (
                  <div className="neo-surface p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-bright">Readiness Evidence &amp; Capability Snapshot</h4>
                      <span className="font-data text-[10.5px] text-ghost">
                        Clients: {detailQ.data?.data?.clientRegistrations?.length ?? 0}
                      </span>
                    </div>
                    {readiness ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">SMART Discovery</div>
                            <div className="font-data text-xs font-bold text-bright mt-0.5">
                              {readiness.discovery.smartOk ? 'Configured' : 'Missing'}
                            </div>
                          </div>
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">Backend Auth</div>
                            <div className="font-data text-xs font-bold text-bright mt-0.5">
                              {readiness.backendServices.credentialStatus}
                            </div>
                          </div>
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">SMART Launches (24h)</div>
                            <div className="font-data text-xs font-bold text-info tabular-nums mt-0.5">
                              {readiness.launch.callbacksSucceeded24h}/{readiness.launch.launchesStarted24h}
                            </div>
                          </div>
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">Readiness Issues</div>
                            <div className="font-data text-xs font-bold text-amber tabular-nums mt-0.5">
                              {readiness.issues.length}
                            </div>
                          </div>
                        </div>
                        {readiness.issues.length > 0 && (
                          <div className="space-y-1">
                            {readiness.issues.map((issue, idx) => (
                              <div key={idx} className="neo-well px-3 py-1.5 flex items-center gap-2 text-xs">
                                <AlertTriangle size={12} className="text-amber shrink-0" />
                                <span className="text-bright">{issue.message}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-ghost">No capability snapshot captured yet. Click “Run diagnostics”.</p>
                    )}
                  </div>
                )}

                {tenantTab === 'sync' && (
                  <div className="neo-surface p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-bright">Crosswalk &amp; Resource Sync Status</h4>
                      <Button size="sm" variant="secondary" onClick={() => void syncQ.refetch()} className="h-7 text-xs">
                        Refresh status
                      </Button>
                    </div>
                    {syncStatus ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">Crosswalk Rows</div>
                            <div className="font-data text-xs font-bold text-bright tabular-nums">
                              {syncStatus.crosswalk.totalResources.toLocaleString()}
                            </div>
                          </div>
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">Tracked Patients</div>
                            <div className="font-data text-xs font-bold text-info tabular-nums">
                              {syncStatus.patientSync.totalPatients.toLocaleString()}
                            </div>
                          </div>
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">Collisions</div>
                            <div className="font-data text-xs font-bold text-crimson tabular-nums">
                              {syncStatus.crosswalk.collisionResources}
                            </div>
                          </div>
                          <div className="neo-well p-2.5">
                            <div className="text-[10px] text-ghost">Sync Issues</div>
                            <div className="font-data text-xs font-bold text-amber tabular-nums">
                              {syncStatus.issues.length}
                            </div>
                          </div>
                        </div>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>FHIR Resource</TableHead>
                              <TableHead className="text-right">Synced</TableHead>
                              <TableHead className="text-right">Conflicts</TableHead>
                              <TableHead>Last Sync</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {syncStatus.resources.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={4} className="py-4 text-center text-xs text-ghost">
                                  No sync resources found
                                </TableCell>
                              </TableRow>
                            ) : (
                              syncStatus.resources.map((r) => (
                                <TableRow key={r.resourceType}>
                                  <TableCell className="font-data text-xs font-semibold text-bright">{r.resourceType}</TableCell>
                                  <TableCell className="text-right font-data text-xs tabular-nums">{r.localTargetResources}</TableCell>
                                  <TableCell className="text-right font-data text-xs tabular-nums text-amber">{r.collisionResources}</TableCell>
                                  <TableCell className="font-data text-[11px] text-ghost">{fmtDateTime(r.lastSeenAt)}</TableCell>
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <p className="text-xs text-ghost">Loading sync status...</p>
                    )}
                  </div>
                )}

                {tenantTab === 'bulk' && (
                  <div className="neo-surface p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-bright">Bulk Data ($export) Jobs &amp; Schedules</h4>
                        <p className="text-[11px] text-dim">
                          {bulkSchedules.length} recurring schedule(s) · {bulkJobs.length} recent export job(s)
                        </p>
                      </div>
                      <Button size="sm" onClick={() => setBulkConfirmOpen(true)} className="gap-1.5">
                        <Play size={12} />
                        <span>Kick Off Bulk $export</span>
                      </Button>
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Job ID</TableHead>
                          <TableHead>Level</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Created</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {bulkJobs.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={4} className="py-5 text-center text-xs text-ghost">
                              No Bulk Data jobs recorded for this tenant.
                            </TableCell>
                          </TableRow>
                        ) : (
                          bulkJobs.map((job) => (
                            <TableRow key={job.id}>
                              <TableCell className="font-data text-xs text-bright">#{job.id}</TableCell>
                              <TableCell className="text-xs text-dim">{job.exportLevel}</TableCell>
                              <TableCell>
                                <span className={`sig-chip text-[9px] ${job.status === 'completed' ? 'optimal' : job.status === 'failed' ? 'critical' : 'info'}`}>
                                  {job.status}
                                </span>
                              </TableCell>
                              <TableCell className="font-data text-[11px] text-ghost">{fmtDateTime(job.createdAt)}</TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {tenantTab === 'ingest' && (
                  <div className="neo-surface p-0 overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
                      <h4 className="text-xs font-bold text-bright">Recent Ingest Runs &amp; QDM Replay</h4>
                      <span className="font-data text-[10px] text-ghost">{ingestRuns.length} runs</span>
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Run</TableHead>
                          <TableHead>Mode</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Staged</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {ingestRuns.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="py-6 text-center text-xs text-ghost">
                              No ingest runs found
                            </TableCell>
                          </TableRow>
                        ) : (
                          ingestRuns.map((run) => (
                            <TableRow
                              key={run.id}
                              className="cursor-pointer hover:bg-[var(--bg-surface-hover)]/70"
                              onClick={() => setSelectedRun(run)}
                            >
                              <TableCell className="font-data text-xs font-semibold text-bright">#{run.id}</TableCell>
                              <TableCell className="text-xs text-dim">{run.mode}</TableCell>
                              <TableCell>
                                <span className={`sig-chip text-[9px] ${run.status === 'succeeded' ? 'optimal' : 'caution'}`}>
                                  {run.status}
                                </span>
                              </TableCell>
                              <TableCell className="text-right font-data text-xs tabular-nums">
                                {run.resourcesStaged.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="h-7 text-[11px]"
                                  disabled={replayQdmMut.isPending}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    replayQdmMut.mutate(run.id);
                                  }}
                                >
                                  Replay QDM
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </>
            ) : (
              <div className="neo-surface p-8 text-center text-xs text-ghost">
                Select or register an EHR tenant to manage SMART launch, Bulk Data, and QDM sync.
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: External Clinical Feeds Registry (Epic, LIS, RIS/PACS + Surveillance HL7v2) */}
      {section === 'external-feeds' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {(registryQ.data?.data?.integrations ?? []).map((item) => (
              <div key={item.key} className="neo-surface p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server size={14} className="text-info" />
                    <h3 className="text-xs font-bold text-bright">{item.title}</h3>
                  </div>
                  <span className={`sig-chip text-[9px] ${item.status === 'enabled' ? 'optimal' : 'nominal'}`}>
                    {item.status}
                  </span>
                </div>
                <p className="text-[11px] text-dim">{item.note}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {item.standards.map((std) => (
                    <span key={std} className="sig-chip info text-[8.5px]">{std}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <section className="neo-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity size={14} className="text-info" />
                <div>
                  <h3 className="text-xs font-bold text-bright">Acute Surveillance Feed Controls (`phm_rt`)</h3>
                  <p className="text-[11px] text-dim">
                    Active source mode:{' '}
                    <span className="font-data text-bright font-semibold">
                      {registryQ.data?.data?.surveillanceSource ?? 'simulated'}
                    </span>
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={surveillanceTickMut.isPending}
                onClick={() => surveillanceTickMut.mutate()}
                className="gap-1.5"
              >
                <Radio size={12} />
                <span>Run Manual Surveillance Tick</span>
              </Button>
            </div>

            <div className="space-y-2 pt-2 border-t border-edge/20">
              <label className="block text-xs text-dim" htmlFor="hl7-ingest-box">
                Admin HL7v2 ORU^R01 Test Payload Intake (<code className="font-data">POST /api/v1/surveillance/hl7v2/ingest</code>)
              </label>
              <Textarea
                id="hl7-ingest-box"
                rows={3}
                value={hl7Sample}
                onChange={(e) => setHl7Sample(e.target.value)}
                placeholder="MSH|^~\&|LIS|FACILITY|MEDGNOSIS|PHM|202612201200||ORU^R01|MSG001|P|2.5.1"
                className="font-data text-[11px]"
              />
              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={hl7IngestMut.isPending || hl7Sample.trim().length < 10}
                  onClick={() => hl7IngestMut.mutate()}
                >
                  Ingest HL7v2 Message
                </Button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: Legacy FHIR Endpoints (Clearly Marked Deprecated) */}
      {section === 'legacy-fhir' && (
        <div className="space-y-3">
          <div className="neo-surface px-4 py-2.5 border border-amber/35 flex flex-wrap items-center justify-between gap-2 text-xs text-amber">
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>
                <strong>Legacy Table Notice (phm_edw.fhir_endpoint):</strong> Production SMART/Bulk EHR integrations live under{' '}
                <strong>EHR Tenants &amp; Bulk</strong> (<code className="font-data">ehr_tenant</code>). Endpoints below perform read-only <code className="font-data">/metadata</code> CapabilityStatement probes only.
              </span>
            </div>
            <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => switchSection('tenants')}>
              Go to EHR Tenants
            </Button>
          </div>

          <section className="neo-surface p-0 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Endpoint</TableHead>
                  <TableHead>Base URL</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Probe</TableHead>
                  <TableHead className="text-right">Probe Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(legacyFhirQ.data?.data?.endpoints ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-ghost">
                      No legacy FHIR endpoints registered.
                    </TableCell>
                  </TableRow>
                ) : (
                  (legacyFhirQ.data?.data?.endpoints ?? []).map((ep) => (
                    <TableRow key={ep.endpoint_id}>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Globe size={12} className="text-info" />
                          <span className="text-xs font-semibold text-bright">{ep.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-data text-[11px] text-dim max-w-[260px] truncate">{ep.base_url}</TableCell>
                      <TableCell><StatusBadge status={ep.status} /></TableCell>
                      <TableCell className="font-data text-[11px] text-ghost">{fmtDateTime(ep.last_sync_at)}</TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-[11px]"
                          disabled={legacyProbeMut.isPending}
                          onClick={() => legacyProbeMut.mutate({ id: ep.endpoint_id, action: 'test' })}
                        >
                          Probe /metadata
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[11px]"
                          disabled={legacyProbeMut.isPending}
                          onClick={() => legacyProbeMut.mutate({ id: ep.endpoint_id, action: 'sync' })}
                        >
                          Probe &amp; Timestamp
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </section>
        </div>
      )}

      {/* Register / Edit EHR Tenant Drawer (Fixes Oracle 'oracle_cerner' enum & Edit population) */}
      <InspectorDrawer
        open={tenantDrawerOpen}
        onClose={() => setTenantDrawerOpen(false)}
        eyebrow="Vendor-Neutral EHR Registry"
        title={editingTenant ? `Edit Tenant: ${editingTenant.name}` : 'Register EHR Tenant'}
        subtitle="Configure FHIR R4 base URL and SMART discovery metadata (secrets stay env-referenced)."
      >
        {!editingTenant && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim">
              Vendor Presets
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VENDOR_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setFormVendor(p.vendor);
                    setFormEnv(p.environment);
                    setFormDisplayName(p.displayName);
                    setFormTenantKey(`${p.vendor}-${p.environment}`);
                    setFormFhirUrl(p.fhirBaseUrl);
                    setFormSmartUrl(p.smartConfigUrl);
                  }}
                  className="neo-btn py-0.5 px-2 text-[10.5px]"
                >
                  <Zap size={10} className="text-info" />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            upsertTenantMut.mutate();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-dim">Tenant Key *</span>
              <Input
                value={formTenantKey}
                onChange={(e) => setFormTenantKey(e.target.value)}
                required
                className="font-data text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-dim">Display Name *</span>
              <Input
                value={formDisplayName}
                onChange={(e) => setFormDisplayName(e.target.value)}
                required
                className="text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-dim">Vendor</span>
              <Select value={formVendor} onValueChange={(v) => setFormVendor(v as EhrVendor)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="epic">Epic</SelectItem>
                  <SelectItem value="oracle_cerner">Oracle Health (Cerner)</SelectItem>
                  <SelectItem value="smart_generic">SMART Generic</SelectItem>
                  <SelectItem value="hapi">HAPI FHIR</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-dim">Environment</span>
              <Select value={formEnv} onValueChange={(v) => setFormEnv(v as EhrEnvironment)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox">Sandbox</SelectItem>
                  <SelectItem value="staging">Staging</SelectItem>
                  <SelectItem value="production">Production</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-dim">FHIR Base URL *</span>
            <Input type="url" value={formFhirUrl} onChange={(e) => setFormFhirUrl(e.target.value)} required className="font-data text-xs" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-dim">SMART Configuration URL</span>
            <Input type="url" value={formSmartUrl} onChange={(e) => setFormSmartUrl(e.target.value)} className="font-data text-xs" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-dim">Issuer URI</span>
            <Input value={formIssuer} onChange={(e) => setFormIssuer(e.target.value)} className="font-data text-xs" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setTenantDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={upsertTenantMut.isPending} className="gap-1.5">
              <Save size={12} />
              <span>{upsertTenantMut.isPending ? 'Saving...' : 'Save Tenant'}</span>
            </Button>
          </div>
        </form>
      </InspectorDrawer>

      {/* Ingest Run Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(selectedRun)}
        onClose={() => setSelectedRun(null)}
        eyebrow="PHI-Light Ingest Run Detail"
        title={selectedRun ? `Ingest Run #${selectedRun.id}` : ''}
        subtitle={selectedRun ? `${selectedRun.mode} · ${selectedRun.status}` : undefined}
      >
        {selectedRun && (
          <pre className="neo-well p-3 font-data text-[11px] overflow-x-auto text-dim">
            {JSON.stringify(selectedRun, null, 2)}
          </pre>
        )}
      </InspectorDrawer>

      {/* Tier-1 Guard for Bulk $export Kickoff */}
      <AdminActionGuard
        open={bulkConfirmOpen}
        onOpenChange={setBulkConfirmOpen}
        tier={1}
        title={`Kick Off System Bulk Data ($export) for ${selectedTenant?.name ?? 'Tenant'}`}
        description="Enqueues a FHIR Bulk Data $export job against the connected EHR tenant and initiates asynchronous NDJSON download/staging."
        confirmLabel="Enqueue Bulk Export"
        pending={bulkKickoffMut.isPending}
        onConfirm={() => bulkKickoffMut.mutate()}
      />
    </div>
  );
}
