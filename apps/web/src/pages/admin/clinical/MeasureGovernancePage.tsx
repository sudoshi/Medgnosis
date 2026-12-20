// =============================================================================
// Admin Pillar I — Quality Measures & CQL Governance
// Decomposed 4-subview console replacing the 1,481-line MeasureGovernanceTab:
//   1. Promotion & Gates (SQL vs CQL + Tier-2 typed confirmation, no window.confirm)
//   2. Semantic Drift Adjudication (dynamic drift buckets + InspectorDrawer)
//   3. QDM Bridge Ops (run history + interactive issue triage PATCH)
//   4. Regulatory Exports (QRDA Cat I/III, QPP JSON, DEQM, MeasureReport)
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FilePlus2,
  GitCompareArrows,
  Scale,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { useAuthStore } from '../../../stores/auth.js';
import { fmtDateTime } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import {
  DRIFT_REVIEW_STATES,
  type DriftComment,
  type DriftReviewState,
  type MeasureDossier,
  type MeasureExportArtifact,
  type MeasureExportResponse,
  type MeasurePromotionConfig,
  type PopulationCounts,
  type QdmBridgeIssue,
  type QdmBridgeOperationalStatus,
  type SemanticDriftDetail,
  type SemanticDriftWorklist,
  type SemanticDriftWorklistRow,
} from '../types.js';
import type { QdmBridgeRunRow } from '../types/platform.js';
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

type SubView = 'promotion' | 'drift' | 'bridge' | 'exports';

const EXPORT_ARTIFACTS: ReadonlyArray<{ artifact: MeasureExportArtifact; label: string; standard: string }> = [
  { artifact: 'qrda-cat1', label: 'QRDA Cat I', standard: 'HL7 CDA R2 Patient-Level' },
  { artifact: 'qrda-cat3', label: 'QRDA Cat III', standard: 'HL7 CDA R2 Aggregate' },
  { artifact: 'qpp', label: 'QPP JSON', standard: 'CMS MIPS / QPP API' },
  { artifact: 'deqm', label: 'DEQM Bundle', standard: 'Da Vinci DEQM 5.0.0 Gaps-in-Care' },
  { artifact: 'measure-report', label: 'MeasureReport', standard: 'HL7 FHIR R4 MeasureReport' },
];

function triggerArtifactDownload(result: MeasureExportResponse): void {
  const blob = new Blob([result.content], { type: result.contentType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = result.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function countText(counts: PopulationCounts | undefined) {
  if (!counts) return '—';
  return `${counts.denominator}/${counts.numerator}/${counts.exclusion}`;
}

function labelize(value: string | null | undefined): string {
  if (!value) return 'None';
  return value.replace(/_/g, ' ');
}

export function MeasureGovernancePage() {
  const toast = useToast();
  const qc = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);

  const [subView, setSubView] = useState<SubView>('promotion');
  const [measureCode, setMeasureCode] = useState<string>('CMS122v12');
  const [driftFilter, setDriftFilter] = useState<string>('all');
  const [selectedDriftRow, setSelectedDriftRow] = useState<SemanticDriftWorklistRow | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [promoteGuardOpen, setPromoteGuardOpen] = useState(false);
  const [toleranceInput, setToleranceInput] = useState('');
  const [lastExportMeta, setLastExportMeta] = useState<MeasureExportResponse | null>(null);

  const configsQ = useQuery({
    queryKey: ['admin', 'measure-promotion-configs'],
    queryFn: () =>
      api.get<{ configs: MeasurePromotionConfig[] }>('/admin/measure-promotion-configs?limit=100'),
    staleTime: 30_000,
  });

  const configs = useMemo(() => configsQ.data?.data?.configs ?? [], [configsQ.data]);

  useEffect(() => {
    if (configs.length > 0 && !configs.some((c) => c.measureCode === measureCode)) {
      setMeasureCode(configs[0].measureCode);
    }
  }, [configs, measureCode]);

  const activeConfig = configs.find((c) => c.measureCode === measureCode) ?? null;

  useEffect(() => {
    if (activeConfig) {
      setToleranceInput(String(activeConfig.tolerance ?? 0));
    }
  }, [activeConfig]);

  const worklistQ = useQuery({
    queryKey: ['admin', 'semantic-drift-worklist', measureCode, driftFilter],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '25' });
      if (driftFilter !== 'all') params.set('denominatorDrift', driftFilter);
      return api.get<SemanticDriftWorklist>(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/semantic-drift-worklist?${params}`,
      );
    },
    enabled: Boolean(measureCode),
    staleTime: 30_000,
  });

  const dossierQ = useQuery({
    queryKey: ['admin', 'measure-dossier', measureCode],
    queryFn: () => api.get<MeasureDossier>(`/measures/${encodeURIComponent(measureCode)}/dossier`),
    enabled: Boolean(measureCode),
    staleTime: 60_000,
  });

  const detailQ = useQuery({
    queryKey: ['admin', 'semantic-drift-detail', measureCode, selectedDriftRow?.dossierPatientId],
    queryFn: () =>
      api.get<SemanticDriftDetail>(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/semantic-drift-worklist/${selectedDriftRow!.dossierPatientId}`,
      ),
    enabled: Boolean(selectedDriftRow),
  });

  const commentsQ = useQuery({
    queryKey: ['admin', 'semantic-drift-comments', measureCode, selectedDriftRow?.dossierPatientId],
    queryFn: () =>
      api.get<{ comments: DriftComment[] }>(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/semantic-drift-worklist/${selectedDriftRow!.dossierPatientId}/comments`,
      ),
    enabled: Boolean(selectedDriftRow),
  });

  const bridgeStatusQ = useQuery({
    queryKey: ['admin', 'qdm-bridge', 'status'],
    queryFn: () => api.get<{ status: QdmBridgeOperationalStatus }>('/admin/qdm-bridge/status'),
    staleTime: 30_000,
  });

  const bridgeIssuesQ = useQuery({
    queryKey: ['admin', 'qdm-bridge', 'issues'],
    queryFn: () => api.get<{ issues: QdmBridgeIssue[] }>('/admin/qdm-bridge/issues?limit=50'),
    staleTime: 30_000,
  });

  const bridgeRunsQ = useQuery({
    queryKey: ['admin', 'qdm-bridge', 'runs'],
    queryFn: () => api.get<{ runs: QdmBridgeRunRow[] }>('/admin/qdm-bridge/runs?limit=25'),
    enabled: subView === 'bridge',
    staleTime: 30_000,
  });

  const worklist = worklistQ.data?.data;
  const dossier = dossierQ.data?.data;
  const bridgeStatus = bridgeStatusQ.data?.data?.status;
  const bridgeIssues = bridgeIssuesQ.data?.data?.issues ?? [];
  const bridgeRuns = bridgeRunsQ.data?.data?.runs ?? [];

  // Dynamic drift buckets derived from the active measure's classificationCounts (fixes CMS122 hardcoding)
  const dynamicDriftBuckets = useMemo(() => {
    const raw = (worklist?.classificationCounts?.denominatorDrift ??
      worklist?.classificationCounts) as Record<string, unknown> | undefined;
    if (!raw || typeof raw !== 'object') return [] as Array<[string, number]>;
    return Object.entries(raw)
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0)
      .sort((a, b) => b[1] - a[1]);
  }, [worklist]);

  const latestRecon = activeConfig?.latestReconciliationRun ?? null;
  const shadowMeta = activeConfig?.metadata?.latestShadowMaterialization;
  const reconRunId = latestRecon?.id ?? shadowMeta?.reconciliationRunId ?? null;
  const reportId = shadowMeta?.measureReportId ?? null;
  const promotionEligible = Boolean(latestRecon?.promotionEligible && reconRunId && reportId);

  // Mutations
  const updateConfigMut = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.patch(`/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}`, body),
    onSuccess: () => {
      toast.success(`Updated governance config for ${measureCode}`);
      void qc.invalidateQueries({ queryKey: ['admin', 'measure-promotion-configs'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to update promotion config')),
  });

  const generateDossierMut = useMutation({
    mutationFn: () =>
      api.post<{ dossier?: { dossierId?: number | null } }>(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/semantic-drift-dossier`,
        {
          reconciliationRunId: reconRunId ?? undefined,
          persist: true,
        },
      ),
    onSuccess: (res) => {
      const id = res.data?.dossier?.dossierId;
      toast.success(id ? `Dossier ${id} generated` : 'Semantic drift dossier generated');
      void qc.invalidateQueries({ queryKey: ['admin', 'semantic-drift-worklist', measureCode] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to generate dossier')),
  });

  const promoteMut = useMutation({
    mutationFn: (vars: { dryRun: boolean; reason?: string }) =>
      api.post<{ promotion?: { dryRun?: boolean; rowsPromoted?: number } }>(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/promote-cql-authoritative`,
        {
          reconciliationRunId: reconRunId ?? undefined,
          measureReportId: reportId ?? undefined,
          dryRun: vars.dryRun,
          reason: vars.reason,
        },
      ),
    onSuccess: (res, vars) => {
      const rows = res.data?.promotion?.rowsPromoted ?? 0;
      toast.success(
        vars.dryRun
          ? `Promotion dry-run completed: ${rows} rows`
          : `Promoted ${measureCode} to CQL authoritative (${rows} rows)`,
      );
      setPromoteGuardOpen(false);
      void qc.invalidateQueries({ queryKey: ['admin', 'measure-promotion-configs'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Promotion request failed')),
  });

  const reviewStateMut = useMutation({
    mutationFn: (vars: { dossierPatientId: number; reviewState: DriftReviewState }) =>
      api.patch(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/semantic-drift-worklist/${vars.dossierPatientId}/review-state`,
        { reviewState: vars.reviewState },
      ),
    onSuccess: () => {
      toast.success('Drift review state updated');
      void qc.invalidateQueries({ queryKey: ['admin', 'semantic-drift-worklist', measureCode] });
      void qc.invalidateQueries({ queryKey: ['admin', 'semantic-drift-detail', measureCode] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to update review state')),
  });

  const assignMut = useMutation({
    mutationFn: (vars: { dossierPatientId: number; assignedToUserId: string | null }) =>
      api.patch(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/semantic-drift-worklist/${vars.dossierPatientId}/assignee`,
        { assignedToUserId: vars.assignedToUserId },
      ),
    onSuccess: () => {
      toast.success('Assignee updated');
      void qc.invalidateQueries({ queryKey: ['admin', 'semantic-drift-worklist', measureCode] });
      void qc.invalidateQueries({ queryKey: ['admin', 'semantic-drift-detail', measureCode] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to update assignee')),
  });

  const commentMut = useMutation({
    mutationFn: (vars: { dossierPatientId: number; body: string }) =>
      api.post(
        `/admin/measure-promotion-configs/${encodeURIComponent(measureCode)}/semantic-drift-worklist/${vars.dossierPatientId}/comments`,
        { body: vars.body },
      ),
    onSuccess: () => {
      setCommentBody('');
      toast.success('Reviewer comment recorded');
      void qc.invalidateQueries({ queryKey: ['admin', 'semantic-drift-comments', measureCode] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to post comment')),
  });

  const triageIssueMut = useMutation({
    mutationFn: (vars: { id: string; status: 'acknowledged' | 'resolved' | 'suppressed' }) =>
      api.patch(`/admin/qdm-bridge/issues/${encodeURIComponent(vars.id)}/triage`, { status: vars.status }),
    onSuccess: () => {
      toast.success('QDM bridge issue triaged');
      void qc.invalidateQueries({ queryKey: ['admin', 'qdm-bridge'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'command-summary'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Issue triage failed')),
  });

  const exportMut = useMutation({
    mutationFn: (artifact: MeasureExportArtifact) =>
      api.post<MeasureExportResponse>(
        `/admin/measure-exports/${encodeURIComponent(measureCode)}/${artifact}`,
        {},
      ),
    onSuccess: (res) => {
      if (res.data) {
        setLastExportMeta(res.data);
        triggerArtifactDownload(res.data);
        toast.success(`Downloaded ${res.data.filename}`);
      }
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Export failed')),
  });

  const openIssuesCount = bridgeIssues.filter((i) => i.status === 'open').length;

  return (
    <div className="space-y-4">
      {/* Header + Governed Measure Selector */}
      <div className="neo-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
            <Scale size={16} strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-bright">Measure Governance &amp; CQL Authority</h2>
            <p className="text-[11px] text-dim">
              Evidence-gated SQL → CQL promotion, patient-level semantic drift adjudication, QDM bridge ops, and regulatory reporting exports
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="sig-chip nominal text-[9.5px] font-data tabular-nums">
            {configs.length} governed measures
          </span>
          <Select value={measureCode} onValueChange={(v) => { setMeasureCode(v); setDriftFilter('all'); setSelectedDriftRow(null); }}>
            <SelectTrigger className="w-44 h-8 text-xs font-data">
              <SelectValue placeholder="Select measure" />
            </SelectTrigger>
            <SelectContent>
              {configs.map((c) => (
                <SelectItem key={c.measureCode} value={c.measureCode}>
                  {c.measureCode} · {c.promotionMode}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {configsQ.isError && (
        <QueryError what="measure promotion configs" onRetry={() => void configsQ.refetch()} />
      )}

      {/* Measure Strip + Sub-View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {configs.map((c) => (
            <button
              key={c.measureCode}
              type="button"
              onClick={() => { setMeasureCode(c.measureCode); setDriftFilter('all'); setSelectedDriftRow(null); }}
              className={`neo-btn py-1 px-2.5 text-[11px] font-data ${c.measureCode === measureCode ? 'is-active' : ''}`}
            >
              <span>{c.measureCode}</span>
              <span
                className={`sig-chip text-[8.5px] ${
                  c.promotionMode === 'cql_authoritative'
                    ? 'optimal'
                    : c.promotionMode === 'manual_hold'
                      ? 'caution'
                      : 'info'
                }`}
              >
                {c.promotionMode}
              </span>
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30">
          {([
            ['promotion', 'Promotion & Gates', ShieldCheck],
            ['drift', 'Semantic Drift', GitCompareArrows],
            ['bridge', `QDM Bridge (${openIssuesCount})`, Activity],
            ['exports', 'Regulatory Exports', Download],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubView(id)}
              className={[
                'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors',
                subView === id
                  ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                  : 'text-dim hover:text-bright border border-transparent',
              ].join(' ')}
            >
              <Icon size={12} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sub-View 1: Promotion & Gates */}
      {subView === 'promotion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          <div className="lg:col-span-5 neo-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-data text-sm font-bold text-bright">{measureCode}</h3>
              <span
                className={`sig-chip text-[9.5px] ${
                  activeConfig?.promotionMode === 'cql_authoritative' ? 'optimal' : 'caution'
                }`}
              >
                {activeConfig?.promotionMode ?? 'sql_only'}
              </span>
            </div>
            <p className="text-xs text-dim">
              Authoritative Source:{' '}
              <span className="font-data font-semibold text-bright">
                {activeConfig?.authoritativeSource ?? 'sql_bundle'}
              </span>
            </p>

            <div className="grid grid-cols-2 gap-2">
              <div className="neo-well p-2.5">
                <div className="text-[10px] text-ghost">SQL Baseline (D/N/X)</div>
                <div className="font-data text-sm font-bold text-bright tabular-nums">
                  {countText(shadowMeta?.sqlCounts)}
                </div>
              </div>
              <div className="neo-well p-2.5">
                <div className="text-[10px] text-ghost">CQL Shadow (D/N/X)</div>
                <div className="font-data text-sm font-bold text-info tabular-nums">
                  {countText(shadowMeta?.cqlCounts)}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-edge/25">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim">
                Reconciliation Policy
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  step={0.001}
                  value={toleranceInput}
                  onChange={(e) => setToleranceInput(e.target.value)}
                  className="h-7 w-28 font-data text-xs"
                  aria-label="Reconciliation tolerance"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={updateConfigMut.isPending}
                  onClick={() => updateConfigMut.mutate({ tolerance: Number(toleranceInput) || 0 })}
                >
                  Save tolerance
                </Button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 neo-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Governance Actions &amp; Evidence Gate
              </h3>
              <span className={`sig-chip text-[9.5px] ${promotionEligible ? 'optimal' : 'caution'}`}>
                {promotionEligible ? 'Eligible for CQL Promotion' : 'Promotion Held (Evidence Gate)'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={activeConfig?.promotionMode === 'cql_shadow' || updateConfigMut.isPending}
                onClick={() => updateConfigMut.mutate({ promotionMode: 'cql_shadow' })}
              >
                Set shadow mode
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={activeConfig?.promotionMode === 'manual_hold' || updateConfigMut.isPending}
                onClick={() => updateConfigMut.mutate({ promotionMode: 'manual_hold' })}
              >
                Place manual hold
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={generateDossierMut.isPending}
                onClick={() => generateDossierMut.mutate()}
                className="gap-1.5"
              >
                <FilePlus2 size={13} />
                <span>{generateDossierMut.isPending ? 'Generating...' : 'Generate dossier'}</span>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={promoteMut.isPending}
                onClick={() => promoteMut.mutate({ dryRun: true })}
              >
                Dry-run promotion
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={!promotionEligible || promoteMut.isPending}
                onClick={() => setPromoteGuardOpen(true)}
                className="gap-1.5"
              >
                <ShieldCheck size={13} />
                <span>Request promotion</span>
              </Button>
            </div>

            {dossier && (
              <div className="neo-well p-3 space-y-1.5 text-xs">
                <div className="font-semibold text-bright">Dossier Evidence</div>
                <p className="text-[11px] text-dim">
                  {dossier.components.testDeckCoverage?.status === 'passed'
                    ? `Local test deck validated (${dossier.components.testDeckCoverage.subjectCount} subjects).`
                    : 'No validated local test-deck evidence is registered for this measure.'}
                </p>
                <div className="flex flex-wrap gap-3 text-[11px] font-data text-ghost tabular-nums">
                  <span>Value Sets: {dossier.valueSets?.length ?? 0}</span>
                  <span>Reconciliation Status: {latestRecon?.status ?? 'none'}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-View 2: Semantic Drift Adjudication */}
      {subView === 'drift' && (
        <section className="neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-edge/25 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Semantic Drift Worklist · {measureCode}
              </h3>
              <p className="text-[10.5px] text-dim">
                Select any patient discrepancy row to inspect SQL vs CQL evidence and record clinical adjudication.
              </p>
            </div>

            <Select value={driftFilter} onValueChange={setDriftFilter}>
              <SelectTrigger className="w-64 h-8 text-xs">
                <SelectValue placeholder="Filter drift classification" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All drift buckets ({worklist?.pagination.total ?? 0})</SelectItem>
                {dynamicDriftBuckets.map(([bucket, count]) => (
                  <SelectItem key={bucket} value={bucket}>
                    {labelize(bucket)} ({count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {worklistQ.isError ? (
            <div className="p-4">
              <QueryError what="semantic drift worklist" onRetry={() => void worklistQ.refetch()} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Patient Key</TableHead>
                  <TableHead>Denominator Drift</TableHead>
                  <TableHead>Numerator Drift</TableHead>
                  <TableHead>Review State</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead className="text-right">Inspect</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(worklist?.rows ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-xs text-ghost">
                      No rows for this filter
                    </TableCell>
                  </TableRow>
                ) : (
                  (worklist?.rows ?? []).map((row) => (
                    <TableRow
                      key={row.dossierPatientId}
                      className="cursor-pointer hover:bg-[var(--bg-surface-hover)]/70"
                      onClick={() => setSelectedDriftRow(row)}
                    >
                      <TableCell className="font-data text-xs font-semibold text-bright">
                        #{row.patientId}
                      </TableCell>
                      <TableCell className="text-xs text-dim">
                        {labelize(row.denominatorDrift)}
                      </TableCell>
                      <TableCell className="text-xs text-dim">
                        {labelize(row.numeratorDrift)}
                      </TableCell>
                      <TableCell>
                        <span className="sig-chip info text-[9px]">
                          {row.reviewState ?? 'open'}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-ghost">
                        {row.assigneeUserId ?? 'Unassigned'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs gap-1">
                          <Eye size={12} />
                          <span>Proof</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </section>
      )}

      {/* Sub-View 3: QDM Bridge Ops (Run History + Interactive Issue Triage) */}
      {subView === 'bridge' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="neo-surface p-3">
              <div className="text-[10px] uppercase font-bold text-ghost">Bridge Status</div>
              <div className="font-data text-base font-bold text-bright mt-1">
                {bridgeStatus?.latestStatus ?? '—'}
              </div>
            </div>
            <div className="neo-surface p-3">
              <div className="text-[10px] uppercase font-bold text-ghost">Open Issues</div>
              <div className="font-data text-base font-bold text-amber tabular-nums mt-1">
                {openIssuesCount}
              </div>
            </div>
            <div className="neo-surface p-3">
              <div className="text-[10px] uppercase font-bold text-ghost">Blocking Issues</div>
              <div className="font-data text-base font-bold text-crimson tabular-nums mt-1">
                {bridgeStatus?.openBlockingIssueCount ?? 0}
              </div>
            </div>
            <div className="neo-surface p-3">
              <div className="text-[10px] uppercase font-bold text-ghost">Recent Runs</div>
              <div className="font-data text-base font-bold text-info tabular-nums mt-1">
                {bridgeRuns.length}
              </div>
            </div>
          </div>

          <section className="neo-surface p-0 overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-edge/25">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                QDM Bridge Issues (Interactive Triage)
              </h3>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Severity</TableHead>
                  <TableHead>Code / Message</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Detected</TableHead>
                  <TableHead className="text-right">Triage Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bridgeIssues.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-ghost">
                      No open QDM bridge issues
                    </TableCell>
                  </TableRow>
                ) : (
                  bridgeIssues.map((issue) => (
                    <TableRow key={issue.id}>
                      <TableCell>
                        <span
                          className={`sig-chip text-[9px] ${
                            issue.severity === 'critical' || issue.severity === 'error'
                              ? 'critical'
                              : 'caution'
                          }`}
                        >
                          {issue.severity}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="font-data text-xs font-semibold text-bright">{issue.issueType}</div>
                        <div className="text-[11px] text-dim">{issue.message}</div>
                      </TableCell>
                      <TableCell>
                        <span className="sig-chip nominal text-[9px]">{issue.status}</span>
                      </TableCell>
                      <TableCell className="font-data text-[11px] text-ghost">
                        {fmtDateTime(issue.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex gap-1">
                          {issue.status !== 'acknowledged' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 px-2 text-[11px]"
                              disabled={triageIssueMut.isPending}
                              onClick={() => triageIssueMut.mutate({ id: issue.id, status: 'acknowledged' })}
                            >
                              Ack
                            </Button>
                          )}
                          {issue.status !== 'resolved' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 px-2 text-[11px]"
                              disabled={triageIssueMut.isPending}
                              onClick={() => triageIssueMut.mutate({ id: issue.id, status: 'resolved' })}
                            >
                              Resolve
                            </Button>
                          )}
                          {issue.status !== 'suppressed' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              disabled={triageIssueMut.isPending}
                              onClick={() => triageIssueMut.mutate({ id: issue.id, status: 'suppressed' })}
                            >
                              Suppress
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </section>

          <section className="neo-surface p-0 overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-edge/25">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                QDM Bridge Run Ledger
              </h3>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operation</TableHead>
                  <TableHead>Measure</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Records</TableHead>
                  <TableHead>Started</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bridgeRuns.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-ghost">
                      No recent bridge runs recorded
                    </TableCell>
                  </TableRow>
                ) : (
                  bridgeRuns.map((run) => (
                    <TableRow key={run.run_id}>
                      <TableCell className="font-data text-xs text-bright">{run.operation}</TableCell>
                      <TableCell className="font-data text-xs text-dim">{run.measure_code ?? 'All'}</TableCell>
                      <TableCell>
                        <span className={`sig-chip text-[9px] ${run.status === 'completed' ? 'optimal' : 'caution'}`}>
                          {run.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">
                        {run.records_processed?.toLocaleString() ?? '—'}
                      </TableCell>
                      <TableCell className="font-data text-[11px] text-ghost">
                        {fmtDateTime(run.started_at)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </section>
        </div>
      )}

      {/* Sub-View 4: Regulatory Reporting Exports */}
      {subView === 'exports' && (
        <section className="neo-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Regulatory Reporting Artifacts · {measureCode}
              </h3>
              <p className="text-[11px] text-dim mt-0.5">
                Structural CI checks pass locally; artifacts remain tagged not-submission-ready until validated by Cypress CVU+ / QPP sandbox.
              </p>
            </div>
            <span className="sig-chip caution text-[9.5px]">External Validator Required</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {EXPORT_ARTIFACTS.map((item) => (
              <div key={item.artifact} className="neo-well p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-bright">{item.label}</div>
                  <div className="text-[10.5px] text-dim truncate">{item.standard}</div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={exportMut.isPending}
                  onClick={() => exportMut.mutate(item.artifact)}
                  className="gap-1 shrink-0"
                >
                  <Download size={12} />
                  <span>Export</span>
                </Button>
              </div>
            ))}
          </div>

          {lastExportMeta && (
            <div className="neo-well p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald" />
                <span className="font-data text-bright">{lastExportMeta.filename}</span>
              </div>
              <span className="text-[11px] text-dim">
                Submission Ready:{' '}
                <strong className="text-amber">
                  {lastExportMeta.submissionReadiness?.validated ? 'Validated' : 'Not Validated (Local Structural Only)'}
                </strong>
              </span>
            </div>
          )}
        </section>
      )}

      {/* Drift Proof & Adjudication Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(selectedDriftRow)}
        onClose={() => setSelectedDriftRow(null)}
        eyebrow={`Semantic Drift Adjudication · ${measureCode}`}
        title={selectedDriftRow ? `Patient #${selectedDriftRow.patientId}` : ''}
        subtitle={selectedDriftRow ? `Denominator: ${labelize(selectedDriftRow.denominatorDrift)}` : undefined}
      >
        {selectedDriftRow && (
          <div className="space-y-4">
            <div className="neo-well p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-info">
                  Clinical Adjudication State
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs gap-1"
                  disabled={assignMut.isPending}
                  onClick={() =>
                    assignMut.mutate({
                      dossierPatientId: selectedDriftRow.dossierPatientId,
                      assignedToUserId: currentUser?.id ?? null,
                    })
                  }
                >
                  <UserCheck size={12} />
                  <span>Claim review</span>
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DRIFT_REVIEW_STATES.map((state) => (
                  <button
                    key={state}
                    type="button"
                    disabled={reviewStateMut.isPending}
                    onClick={() =>
                      reviewStateMut.mutate({
                        dossierPatientId: selectedDriftRow.dossierPatientId,
                        reviewState: state,
                      })
                    }
                    className={`neo-btn py-0.5 px-2.5 text-[10.5px] capitalize ${
                      (detailQ.data?.data?.worklistRow?.reviewState ?? selectedDriftRow.reviewState) === state
                        ? 'is-active'
                        : ''
                    }`}
                  >
                    <ClipboardCheck size={10} />
                    <span>{state.replace(/_/g, ' ')}</span>
                  </button>
                ))}
              </div>
            </div>

            {detailQ.data?.data && (
              <div className="neo-surface p-3 space-y-2 text-xs">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  SQL vs CQL Population Flags
                </div>
                <pre className="neo-well p-2.5 font-data text-[10.5px] overflow-x-auto max-h-60 text-dim">
                  {JSON.stringify(detailQ.data.data.measureReportEvidence ?? detailQ.data.data.worklistRow, null, 2)}
                </pre>
              </div>
            )}

            <div className="neo-surface p-3 space-y-2.5">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim">
                Non-PHI Reviewer Comments
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {(commentsQ.data?.data?.comments ?? []).length === 0 ? (
                  <p className="text-[11px] text-ghost">No reviewer notes yet.</p>
                ) : (
                  (commentsQ.data?.data?.comments ?? []).map((c) => (
                    <div key={c.id} className="neo-well px-2.5 py-1.5 text-xs">
                      <p className="text-bright">{c.body}</p>
                      <p className="text-[10px] text-ghost mt-0.5">
                        {c.authorUserId ?? 'Reviewer'} · {fmtDateTime(c.createdAt)}
                      </p>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <Textarea
                  rows={2}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Add clinical adjudication rationale (do not include patient PHI)..."
                  className="text-xs resize-none"
                />
                <Button
                  size="sm"
                  disabled={commentMut.isPending || commentBody.trim().length < 2}
                  onClick={() =>
                    commentMut.mutate({
                      dossierPatientId: selectedDriftRow.dossierPatientId,
                      body: commentBody.trim(),
                    })
                  }
                  className="self-end gap-1"
                >
                  <Send size={12} />
                  <span>Post</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </InspectorDrawer>

      {/* Tier-2 Blast-Radius Guard for CQL Authoritative Promotion */}
      <AdminActionGuard
        open={promoteGuardOpen}
        onOpenChange={setPromoteGuardOpen}
        tier={2}
        title={`Promote ${measureCode} to CQL Authoritative`}
        description="Switches the authoritative quality-measure population source from SQL bundle logic to CQL clinical-reasoning output."
        confirmPhrase={`PROMOTE-${measureCode}`}
        confirmLabel="Promote to CQL Authoritative"
        pending={promoteMut.isPending}
        impactItems={[
          { label: 'Target Measure', value: measureCode, tone: 'info' },
          { label: 'SQL Baseline (D/N/X)', value: countText(shadowMeta?.sqlCounts) },
          { label: 'CQL Candidate (D/N/X)', value: countText(shadowMeta?.cqlCounts), tone: 'optimal' },
          { label: 'Reconciliation Run', value: reconRunId ?? 'None' },
        ]}
        warnings={[
          'This alters downstream quality measure dashboards, provider scorecards, and care-gap numerators.',
          'Ensure clinical sign-off on all residual semantic drift buckets prior to promotion.',
        ]}
        onConfirm={({ reason }) => promoteMut.mutate({ dryRun: false, reason })}
      />
    </div>
  );
}
