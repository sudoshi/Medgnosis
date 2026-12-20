// =============================================================================
// Admin — FHIR Endpoints Tab (Live R4 CapabilityStatement Probe & Sync Console)
// =============================================================================

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Globe,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
  Check,
  Radio,
  Zap,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../stores/ui.js';
import { api, apiErrorMessage } from '../../services/api.js';
import { StatusBadge, fmtDateTime } from './helpers.js';
import type { FhirEndpoint } from './types.js';
import { ConfirmModal } from '../../components/ConfirmModal.js';
import { QueryError } from '../../components/QueryError.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface FhirProbeResult {
  reachable: boolean;
  http_status: number | null;
  latency_ms: number;
  fhir_version: string | null;
  software_name: string | null;
  software_version: string | null;
  publisher: string | null;
  supported_resources: string[];
  total_resources: number;
  status: 'connected' | 'degraded' | 'disconnected';
  message: string;
  checked_at: string;
}

const FHIR_PRESETS = [
  {
    label: 'SMART Health IT R4',
    name: 'SMART Health IT R4 Sandbox',
    ehrType: 'custom',
    baseUrl: 'https://r4.smarthealthit.org',
    authType: 'none',
    version: 'R4',
    notes: 'Public SMART on FHIR R4 test server with synthetic Synthea patients.',
  },
  {
    label: 'HAPI FHIR R4 Public',
    name: 'HAPI FHIR R4 Public Test Server',
    ehrType: 'custom',
    baseUrl: 'https://hapi.fhir.org/baseR4',
    authType: 'none',
    version: 'R4',
    notes: 'Public HL7 FHIR R4 reference server for live CapabilityStatement verification.',
  },
  {
    label: 'Epic Interconnect R4',
    name: 'Epic Sandbox R4',
    ehrType: 'epic',
    baseUrl: 'https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4',
    authType: 'smart',
    version: 'R4',
    notes: 'Epic SMART on FHIR R4 developer sandbox.',
  },
  {
    label: 'Oracle Cerner R4',
    name: 'Oracle Health Open Sandbox R4',
    ehrType: 'oracle',
    baseUrl: 'https://fhir-open.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d',
    authType: 'smart',
    version: 'R4',
    notes: 'Oracle Health (Cerner) open R4 clinical sandbox.',
  },
];

// ─── Modal: Add / Edit FHIR Endpoint ─────────────────────────────────────────

function FhirEndpointModal({
  endpoint,
  onClose,
  onSuccess,
}: {
  endpoint?: FhirEndpoint;
  onClose(): void;
  onSuccess(): void;
}) {
  const toast = useToast();
  const [name, setName] = useState(endpoint?.name ?? '');
  const [ehrType, setEhrType] = useState(endpoint?.ehr_type ?? 'epic');
  const [baseUrl, setBaseUrl] = useState(endpoint?.base_url ?? '');
  const [authType, setAuthType] = useState(endpoint?.auth_type ?? 'oauth2');
  const [version, setVersion] = useState(endpoint?.version ?? 'R4');
  const [notes, setNotes] = useState(endpoint?.notes ?? '');

  const save = useMutation({
    mutationFn: (body: object) =>
      endpoint
        ? api.patch(`/admin/fhir-endpoints/${endpoint.endpoint_id}`, body)
        : api.post('/admin/fhir-endpoints', body),
    onSuccess: () => {
      toast.success(endpoint ? 'Endpoint updated' : 'Endpoint added');
      onSuccess();
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to save endpoint')),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate({ name, ehr_type: ehrType, base_url: baseUrl, auth_type: authType, version, notes: notes || undefined });
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{endpoint ? 'Edit Endpoint' : 'Add FHIR Endpoint'}</DialogTitle>
        </DialogHeader>

        {!endpoint && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim">
              Quick-Fill Live R4 Presets
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FHIR_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setName(p.name);
                    setEhrType(p.ehrType);
                    setBaseUrl(p.baseUrl);
                    setAuthType(p.authType);
                    setVersion(p.version);
                    setNotes(p.notes);
                  }}
                  className="neo-btn py-0.5 px-2 text-[10.5px]"
                >
                  <Zap size={10} className="text-info" aria-hidden="true" />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-dim mb-1.5">Name *</label>
              <Input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs text-dim mb-1.5">EHR Type</label>
              <Select value={ehrType} onValueChange={setEhrType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="epic">Epic</SelectItem>
                  <SelectItem value="oracle">Oracle Health</SelectItem>
                  <SelectItem value="cerner">Cerner</SelectItem>
                  <SelectItem value="custom">Custom / Public R4</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-dim mb-1.5">Base URL *</label>
            <Input type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required placeholder="https://..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-dim mb-1.5">Auth type</label>
              <Select value={authType} onValueChange={setAuthType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="oauth2">OAuth 2.0</SelectItem>
                  <SelectItem value="smart">SMART on FHIR</SelectItem>
                  <SelectItem value="apikey">API Key</SelectItem>
                  <SelectItem value="none">None (Open R4)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-xs text-dim mb-1.5">FHIR version</label>
              <Select value={version} onValueChange={setVersion}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="R4">R4</SelectItem>
                  <SelectItem value="R4B">R4B</SelectItem>
                  <SelectItem value="STU3">STU3</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-dim mb-1.5">Notes</label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="resize-none" rows={2} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={save.isPending}>
              <Check />
              {save.isPending ? 'Saving...' : endpoint ? 'Update' : 'Add endpoint'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── FhirTab ─────────────────────────────────────────────────────────────────

export function FhirTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<FhirEndpoint | undefined>();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FhirEndpoint | null>(null);
  const [probes, setProbes] = useState<Record<number, FhirProbeResult>>({});
  const [activeProbeId, setActiveProbeId] = useState<number | null>(null);

  const { data: epData, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'fhir-endpoints'],
    queryFn: () => api.get('/admin/fhir-endpoints'),
    staleTime: 60_000,
  });

  const endpoints = (epData as { data?: { endpoints: FhirEndpoint[] } })?.data?.endpoints ?? [];

  const testMutation = useMutation({
    mutationFn: (id: number) =>
      api.post<{ endpoint: FhirEndpoint; probe: FhirProbeResult }>(`/admin/fhir-endpoints/${id}/test`, {}),
    onMutate: (id) => setActiveProbeId(id),
    onSuccess: (res, id) => {
      const probe = res.data?.probe;
      if (probe) {
        setProbes((prev) => ({ ...prev, [id]: probe }));
        setExpanded(id);
        if (probe.status === 'connected') toast.success(probe.message);
        else if (probe.status === 'degraded') toast.warning(probe.message);
        else toast.error(probe.message);
      }
      qc.invalidateQueries({ queryKey: ['admin', 'fhir-endpoints'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Live FHIR probe failed')),
    onSettled: () => setActiveProbeId(null),
  });

  const syncMutation = useMutation({
    mutationFn: (id: number) =>
      api.post<{ endpoint: FhirEndpoint; probe?: FhirProbeResult }>(`/admin/fhir-endpoints/${id}/sync`, {}),
    onMutate: (id) => setActiveProbeId(id),
    onSuccess: (res, id) => {
      const probe = res.data?.probe;
      if (probe) {
        setProbes((prev) => ({ ...prev, [id]: probe }));
        setExpanded(id);
      }
      toast.success(probe ? `Sync verified (${probe.latency_ms}ms)` : 'Sync completed');
      qc.invalidateQueries({ queryKey: ['admin', 'fhir-endpoints'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Sync failed')),
    onSettled: () => setActiveProbeId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/fhir-endpoints/${id}`),
    onSuccess: () => {
      toast.success('Endpoint removed');
      qc.invalidateQueries({ queryKey: ['admin', 'fhir-endpoints'] });
    },
    onError: () => toast.error('Failed to remove endpoint'),
  });

  const ehrTypeLabel: Record<string, string> = {
    epic: 'Epic', oracle: 'Oracle Health', cerner: 'Cerner', custom: 'Custom',
  };

  const connectedCount = endpoints.filter((e) => e.status === 'connected').length;
  const degradedCount = endpoints.filter((e) => e.status === 'degraded').length;
  const totalLinked = endpoints.reduce((sum, e) => sum + Number(e.patients_linked ?? 0), 0);

  return (
    <div className="space-y-3.5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-bright">FHIR Endpoints</h2>
          <p className="text-xs text-dim mt-0.5">
            Live FHIR R4 /metadata CapabilityStatement probes, latency telemetry, and sync control
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void refetch()}>
            <RefreshCw />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            <Plus />
            Add endpoint
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      {!isError && endpoints.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">Configured Endpoints</div>
            <div className="font-data text-lg font-extrabold text-bright tabular-nums mt-0.5">{endpoints.length}</div>
          </div>
          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">Verified Connected</div>
            <div className="font-data text-lg font-extrabold text-emerald tabular-nums mt-0.5">{connectedCount}</div>
          </div>
          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">Auth / Degraded</div>
            <div className="font-data text-lg font-extrabold text-amber tabular-nums mt-0.5">{degradedCount}</div>
          </div>
          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">Patients Linked</div>
            <div className="font-data text-lg font-extrabold text-info tabular-nums mt-0.5">{totalLinked.toLocaleString()}</div>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="neo-surface p-8 text-center">
          <p className="text-xs text-dim">Loading endpoints...</p>
        </div>
      )}

      {!isLoading && isError && (
        <QueryError what="FHIR endpoints" onRetry={() => void refetch()} />
      )}

      {!isLoading && !isError && endpoints.length === 0 && (
        <div className="neo-surface p-8 text-center">
          <Globe size={24} className="text-ghost mx-auto mb-3 text-2xl" />
          <p className="text-sm font-semibold text-bright">No FHIR endpoints configured</p>
          <p className="text-xs text-dim mt-1">Add an EHR integration or public R4 sandbox to verify live CapabilityStatements.</p>
        </div>
      )}

      <div className="space-y-2.5">
        {!isError && endpoints.map((ep) => {
          const isExpanded = expanded === ep.endpoint_id;
          const probe = probes[ep.endpoint_id];
          const isProbing = activeProbeId === ep.endpoint_id;

          return (
            <div key={ep.endpoint_id} className="neo-surface p-0 overflow-hidden">
              {/* Header row */}
              <div
                className="flex flex-wrap items-center gap-3 px-4 py-3 cursor-pointer hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
                onClick={() => setExpanded(isExpanded ? null : ep.endpoint_id)}
              >
                <div
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    ep.status === 'connected' ? 'bg-emerald' : ep.status === 'degraded' ? 'bg-amber' : 'bg-ghost'
                  }`}
                />

                <div className="flex-1 min-w-[220px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-bold text-bright">{ep.name}</p>
                    <span className="sig-chip nominal text-[9px]">
                      {ehrTypeLabel[ep.ehr_type] ?? ep.ehr_type}
                    </span>
                    <span className="sig-chip info font-data text-[9px]">
                      FHIR {probe?.fhir_version ?? ep.version}
                    </span>
                    {probe && (
                      <span className="font-data text-[10px] text-dim tabular-nums">
                        {probe.latency_ms}ms · {probe.total_resources} resources
                      </span>
                    )}
                  </div>
                  <p className="font-data text-[11px] text-ghost mt-0.5 truncate">{ep.base_url}</p>
                </div>

                <StatusBadge status={ep.status} />

                <div className="flex items-center gap-1.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => testMutation.mutate(ep.endpoint_id)}
                    disabled={isProbing}
                    className="neo-btn py-1 px-2 text-[10.5px] disabled:opacity-50"
                    title="Live probe /metadata CapabilityStatement"
                  >
                    <Radio size={11} className={isProbing ? 'animate-pulse text-info' : 'text-info'} aria-hidden="true" />
                    <span>Test Probe</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => syncMutation.mutate(ep.endpoint_id)}
                    disabled={isProbing}
                    className="neo-btn py-1 px-2 text-[10.5px] disabled:opacity-50"
                    title="Verify and record sync timestamp"
                  >
                    <RefreshCw size={11} className={isProbing ? 'animate-spin text-emerald' : 'text-emerald'} aria-hidden="true" />
                    <span>Sync</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(ep)}
                    className="p-1.5 text-ghost hover:text-bright transition-colors rounded"
                    title="Edit"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ep)}
                    className="p-1.5 text-ghost hover:text-crimson transition-colors rounded"
                    title="Remove"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {isExpanded ? <ChevronUp size={14} className="text-ghost flex-shrink-0" /> : <ChevronDown size={14} className="text-ghost flex-shrink-0" />}
              </div>

              {/* Expanded details + Live CapabilityStatement Telemetry */}
              {isExpanded && (
                <div className="border-t border-edge/20 px-4 py-3 bg-[var(--bg-well)]/55 space-y-3">
                  <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div className="neo-surface px-3 py-2">
                      <dt className="text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">Auth Type</dt>
                      <dd className="font-data text-xs font-bold text-bright mt-0.5 uppercase">{ep.auth_type}</dd>
                    </div>
                    <div className="neo-surface px-3 py-2">
                      <dt className="text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">Patients Linked</dt>
                      <dd className="font-data text-xs font-bold text-bright mt-0.5 tabular-nums">
                        {ep.patients_linked.toLocaleString()}
                      </dd>
                    </div>
                    <div className="neo-surface px-3 py-2">
                      <dt className="text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">Last Sync</dt>
                      <dd className="font-data text-xs font-bold text-bright mt-0.5">{fmtDateTime(ep.last_sync_at)}</dd>
                    </div>
                    <div className="neo-surface px-3 py-2">
                      <dt className="text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">Capability Endpoint</dt>
                      <dd className="font-data text-[10.5px] text-info truncate mt-0.5">
                        {ep.base_url.replace(/\/+$/, '')}/metadata
                      </dd>
                    </div>
                  </dl>

                  {probe && (
                    <div className="neo-surface p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-bright">
                          {probe.status === 'connected' ? (
                            <CheckCircle2 size={14} className="text-emerald" />
                          ) : probe.status === 'degraded' ? (
                            <AlertTriangle size={14} className="text-amber" />
                          ) : (
                            <XCircle size={14} className="text-crimson" />
                          )}
                          <span>{probe.message}</span>
                        </div>
                        <span className="font-data text-[10.5px] text-dim tabular-nums">
                          HTTP {probe.http_status ?? 'ERR'} · {probe.latency_ms}ms
                          {probe.software_name ? ` · ${probe.software_name} ${probe.software_version ?? ''}` : ''}
                        </span>
                      </div>
                      {probe.supported_resources.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          <span className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim mr-1">
                            Resources:
                          </span>
                          {probe.supported_resources.map((resName) => (
                            <span key={resName} className="sig-chip info font-data text-[9px]">
                              {resName}
                            </span>
                          ))}
                          {probe.total_resources > probe.supported_resources.length && (
                            <span className="font-data text-[10px] text-ghost">
                              +{probe.total_resources - probe.supported_resources.length} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {ep.notes && (
                    <p className="text-xs text-dim">
                      <span className="font-semibold text-bright">Notes: </span>
                      {ep.notes}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(showAdd || editing) && (
        <FhirEndpointModal
          endpoint={editing}
          onClose={() => { setShowAdd(false); setEditing(undefined); }}
          onSuccess={() => qc.invalidateQueries({ queryKey: ['admin', 'fhir-endpoints'] })}
        />
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={`Remove ${deleteTarget?.name ?? 'endpoint'}?`}
        body="This disconnects the EHR integration and stops syncing patient data from it."
        confirmLabel="Remove endpoint"
        confirmVariant="danger"
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.endpoint_id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
