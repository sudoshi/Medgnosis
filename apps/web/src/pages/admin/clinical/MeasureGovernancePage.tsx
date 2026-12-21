// =============================================================================
// Admin Pillar I — Quality Measures Library & Regulatory Exports
// Displays the complete Medgnosis Quality Measures Library (CMS eCQMs +
// Chronic Disease Bundle measures from phm_edw.measure_definition &
// phm_star.fact_measure_result), specification inspection, audited lifecycle
// toggles, and regulatory reporting exports (QRDA Cat I/III, QPP, DEQM, FHIR).
// =============================================================================

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  Eye,
  RefreshCw,
  Scale,
  Search,
} from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { MetricCard, fmtDate } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type {
  MeasureExportArtifact,
  MeasureExportResponse,
} from '../types.js';
import type {
  MeasureLibraryItem,
  MeasureLibraryResponse,
} from '../types/governance.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

type SubView = 'library' | 'exports';
type CategoryFilter = 'all' | 'cms' | 'chronic' | 'process' | 'outcome';

const EXPORT_ARTIFACTS: ReadonlyArray<{
  artifact: MeasureExportArtifact;
  label: string;
  standard: string;
}> = [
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

export function MeasureGovernancePage() {
  const toast = useToast();
  const qc = useQueryClient();

  const [subView, setSubView] = useState<SubView>('library');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'all'>('active');
  const [evaluatedOnly, setEvaluatedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedMeasure, setSelectedMeasure] = useState<MeasureLibraryItem | null>(null);
  const [toggleTarget, setToggleTarget] = useState<MeasureLibraryItem | null>(null);
  const [exportMeasureCode, setExportMeasureCode] = useState<string>('CMS122v12');
  const [lastExportMeta, setLastExportMeta] = useState<MeasureExportResponse | null>(null);

  const libraryQ = useQuery({
    queryKey: ['admin', 'measures', 'library', statusFilter],
    queryFn: () =>
      api.get<MeasureLibraryResponse>(
        `/admin/measures/library?status=${encodeURIComponent(statusFilter)}`,
      ),
    staleTime: 60_000,
  });

  const library = libraryQ.data?.data;
  const allMeasures = useMemo(() => library?.measures ?? [], [library]);

  const cmsMeasures = useMemo(
    () => allMeasures.filter((m) => m.category === 'cms' && m.isActive),
    [allMeasures],
  );

  const filteredMeasures = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMeasures.filter((m) => {
      if (category === 'cms' && m.category !== 'cms') return false;
      if (category === 'chronic' && m.category !== 'chronic') return false;
      if (category === 'process' && m.measureType.toLowerCase() !== 'process') return false;
      if (category === 'outcome' && m.measureType.toLowerCase() !== 'outcome') return false;
      if (evaluatedOnly && m.denominator === 0) return false;
      if (q) {
        const hay = `${m.measureCode} ${m.measureName} ${m.bundleCode ?? ''} ${m.bundleName ?? ''} ${m.measureType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allMeasures, category, evaluatedOnly, search]);

  const statusMut = useMutation({
    mutationFn: (vars: { measureId: number; active: boolean; reason: string }) =>
      api.patch(`/admin/measures/${vars.measureId}/status`, {
        active: vars.active,
        reason: vars.reason,
      }),
    onSuccess: (_res, vars) => {
      toast.success(vars.active ? 'Quality measure enabled' : 'Quality measure disabled');
      setToggleTarget(null);
      setSelectedMeasure(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'measures', 'library'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'command-summary'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to update measure status')),
  });

  const exportMut = useMutation({
    mutationFn: (vars: { code: string; artifact: MeasureExportArtifact }) =>
      api.post<MeasureExportResponse>(
        `/admin/measure-exports/${encodeURIComponent(vars.code)}/${vars.artifact}`,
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

  const totals = library?.totals;

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      {/* Compact Header & Sub-View Switcher */}
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <Scale size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">
              Quality Measures Library &amp; Regulatory Exports
            </h2>
            <p className="text-[10.5px] text-dim truncate">
              Authoritative SQL measure catalog across CMS eCQMs &amp; 45 chronic disease bundles, criteria inspection, and CMS/HL7 reporting exports
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30">
            {([
              ['library', `Measures Library (${totals?.totalActive ?? 0})`, Scale],
              ['exports', 'Regulatory Exports', Download],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubView(id)}
                className={[
                  'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors whitespace-nowrap',
                  subView === id
                    ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                    : 'text-dim hover:text-bright border border-transparent',
                ].join(' ')}
              >
                <Icon size={11} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-2.5 text-[11px] gap-1"
            onClick={() => void libraryQ.refetch()}
            disabled={libraryQ.isFetching}
          >
            <RefreshCw size={11} className={libraryQ.isFetching ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {libraryQ.isError && (
        <QueryError what="quality measures library" onRetry={() => void libraryQ.refetch()} />
      )}

      {/* Compact 5-KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <MetricCard
          label="Active Measures"
          value={totals?.totalActive ?? null}
          sub={`${totals?.totalInactive ?? 0} archived/inactive`}
          color="teal"
        />
        <MetricCard
          label="CMS eCQMs"
          value={totals?.cmsCount ?? null}
          sub={`${totals?.totalValueSetLinks ?? 0} VSAC bindings`}
          color="teal"
        />
        <MetricCard
          label="Chronic Bundle Measures"
          value={totals?.chronicCount ?? null}
          sub="Across 45 disease bundles"
          color="emerald"
        />
        <MetricCard
          label="Actively Evaluated"
          value={totals?.evaluatedCount ?? null}
          sub="Populated in phm_star"
          color="emerald"
        />
        <MetricCard
          label="Avg Compliance"
          value={totals ? `${totals.avgCompliancePct}%` : null}
          sub="Across evaluated cohort"
          color={(totals?.avgCompliancePct ?? 0) >= 60 ? 'emerald' : 'amber'}
        />
      </div>

      {/* Sub-View 1: Full Quality Measures Library */}
      {subView === 'library' && (
        <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
          {/* Single-Row Filter Bar */}
          <div className="px-3 py-2 border-b border-edge/25 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {([
                ['all', 'All'],
                ['cms', `CMS eCQMs (${totals?.cmsCount ?? 0})`],
                ['chronic', `Chronic Bundles (${totals?.chronicCount ?? 0})`],
                ['process', 'Process'],
                ['outcome', 'Outcome'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCategory(id)}
                  className={`neo-btn py-0.5 px-2 text-[10.5px] ${category === id ? 'is-active' : ''}`}
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setEvaluatedOnly((v) => !v)}
                className={`neo-btn py-0.5 px-2 text-[10.5px] ${evaluatedOnly ? 'is-active' : ''}`}
              >
                Evaluated Only
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as 'active' | 'inactive' | 'all')}
              >
                <SelectTrigger className="w-28 h-7 text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Archived</SelectItem>
                  <SelectItem value="all">All Versions</SelectItem>
                </SelectContent>
              </Select>

              <div className="relative w-52">
                <Search size={12} className="absolute left-2.5 top-2 text-ghost" aria-hidden="true" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search code, name, bundle..."
                  className="pl-7 h-7 text-xs"
                />
              </div>

              <span className="font-data text-[10px] text-ghost tabular-nums shrink-0">
                {filteredMeasures.length.toLocaleString()} shown
              </span>
            </div>
          </div>

          <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                <TableRow>
                  <TableHead className="w-28">Code</TableHead>
                  <TableHead>Measure Name</TableHead>
                  <TableHead className="w-40">Bundle / Domain</TableHead>
                  <TableHead className="w-24">Type</TableHead>
                  <TableHead className="w-28 text-right">Num / Den</TableHead>
                  <TableHead className="w-20 text-right">Rate</TableHead>
                  <TableHead className="w-16 text-right">VSAC</TableHead>
                  <TableHead className="w-20">Status</TableHead>
                  <TableHead className="w-28 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {libraryQ.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="py-8 text-center text-xs text-ghost">
                      Loading quality measures library...
                    </TableCell>
                  </TableRow>
                ) : filteredMeasures.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="py-8 text-center text-xs text-ghost">
                      No quality measures match the current filters
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredMeasures.map((m) => (
                    <TableRow
                      key={m.measureId}
                      className="cursor-pointer hover:bg-[var(--bg-surface-hover)]/70"
                      onClick={() => setSelectedMeasure(m)}
                    >
                      <TableCell className="font-data text-xs font-bold text-info whitespace-nowrap">
                        {m.measureCode}
                      </TableCell>
                      <TableCell className="max-w-[300px]">
                        <div className="text-xs font-semibold text-bright truncate" title={m.measureName}>
                          {m.measureName}
                        </div>
                        {m.frequency && (
                          <div className="text-[10px] text-ghost truncate">{m.frequency}</div>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[160px]">
                        {m.bundleCode ? (
                          <div className="truncate" title={m.bundleName ?? m.bundleCode}>
                            <span className="font-data text-[10.5px] font-semibold text-bright">
                              {m.bundleCode}
                            </span>
                            {m.bundleName && (
                              <span className="text-[10px] text-dim"> · {m.bundleName}</span>
                            )}
                          </div>
                        ) : (
                          <span className="sig-chip info text-[8.5px]">CMS eCQM</span>
                        )}
                      </TableCell>
                      <TableCell className="text-[11px] text-dim capitalize whitespace-nowrap">
                        {m.measureType}
                      </TableCell>
                      <TableCell className="text-right font-data text-[11px] tabular-nums text-dim whitespace-nowrap">
                        {m.denominator > 0
                          ? `${m.numerator.toLocaleString()} / ${m.denominator.toLocaleString()}`
                          : '—'}
                      </TableCell>
                      <TableCell className="text-right font-data text-xs font-bold tabular-nums whitespace-nowrap">
                        {m.compliancePct !== null ? (
                          <span
                            className={
                              m.compliancePct >= 70
                                ? 'text-emerald'
                                : m.compliancePct >= 40
                                  ? 'text-amber'
                                  : 'text-crimson'
                            }
                          >
                            {m.compliancePct}%
                          </span>
                        ) : (
                          <span className="text-ghost">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-data text-[11px] tabular-nums text-ghost">
                        {m.valueSetCount > 0 ? m.valueSetCount : '—'}
                      </TableCell>
                      <TableCell>
                        <span className={`sig-chip text-[8.5px] ${m.isActive ? 'optimal' : 'nominal'}`}>
                          {m.isActive ? 'Active' : 'Archived'}
                        </span>
                      </TableCell>
                      <TableCell
                        className="text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-[10.5px] gap-1"
                            onClick={() => setSelectedMeasure(m)}
                          >
                            <Eye size={11} />
                            <span>Spec</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-6 px-2 text-[10.5px]"
                            onClick={() => setToggleTarget(m)}
                          >
                            {m.isActive ? 'Disable' : 'Enable'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {/* Sub-View 2: Regulatory Reporting Exports */}
      {subView === 'exports' && (
        <section className="neo-surface p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Regulatory Reporting Exports
              </h3>
              <p className="text-[11px] text-dim mt-0.5">
                Generate HL7 QRDA Cat I/III, CMS QPP JSON, Da Vinci DEQM 5.0 Bundles, or FHIR R4 MeasureReports for any CMS eCQM.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select value={exportMeasureCode} onValueChange={setExportMeasureCode}>
                <SelectTrigger className="w-64 h-8 text-xs font-data">
                  <SelectValue placeholder="Select CMS measure" />
                </SelectTrigger>
                <SelectContent>
                  {(cmsMeasures.length > 0
                    ? cmsMeasures
                    : [{ measureCode: 'CMS122v12', measureName: 'Diabetes: Hemoglobin A1c Poor Control (>9%)' }]
                  ).map((m) => (
                    <SelectItem key={m.measureCode} value={m.measureCode}>
                      {m.measureCode} · {m.measureName.slice(0, 42)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="sig-chip caution text-[9px] shrink-0">External Validator Required</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {EXPORT_ARTIFACTS.map((item) => (
              <div key={item.artifact} className="neo-well p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-bright">{item.label}</div>
                  <div className="text-[10.5px] text-dim truncate">{item.standard}</div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={exportMut.isPending}
                  onClick={() => exportMut.mutate({ code: exportMeasureCode, artifact: item.artifact })}
                  className="h-7 px-2.5 text-[11px] gap-1 shrink-0"
                >
                  <Download size={11} />
                  <span>Export</span>
                </Button>
              </div>
            ))}
          </div>

          {lastExportMeta && (
            <div className="neo-well px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={13} className="text-emerald" />
                <span className="font-data text-bright">{lastExportMeta.filename}</span>
              </div>
              <span className="text-[11px] text-dim">
                Submission Ready:{' '}
                <strong className="text-amber">
                  {lastExportMeta.submissionReadiness?.validated
                    ? 'Validated'
                    : 'Not Validated (Local Structural Only)'}
                </strong>
              </span>
            </div>
          )}
        </section>
      )}

      {/* Measure Specification Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(selectedMeasure)}
        onClose={() => setSelectedMeasure(null)}
        eyebrow={selectedMeasure?.category === 'cms' ? 'CMS eCQM Specification' : 'Chronic Disease Bundle Measure'}
        title={selectedMeasure ? `${selectedMeasure.measureCode} · ${selectedMeasure.measureName}` : ''}
        subtitle={
          selectedMeasure?.bundleName
            ? `Bundle ${selectedMeasure.bundleCode} — ${selectedMeasure.bundleName}`
            : selectedMeasure?.guidelineSource ?? undefined
        }
        badges={
          selectedMeasure && (
            <>
              <span className={`sig-chip text-[9px] ${selectedMeasure.isActive ? 'optimal' : 'nominal'}`}>
                {selectedMeasure.isActive ? 'Active' : 'Archived'}
              </span>
              <span className="sig-chip info text-[9px] capitalize">{selectedMeasure.measureType}</span>
            </>
          )
        }
      >
        {selectedMeasure && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="neo-well p-2.5">
                <div className="text-[10px] text-ghost">Denominator</div>
                <div className="font-data text-sm font-bold text-bright tabular-nums">
                  {selectedMeasure.denominator.toLocaleString()}
                </div>
              </div>
              <div className="neo-well p-2.5">
                <div className="text-[10px] text-ghost">Numerator</div>
                <div className="font-data text-sm font-bold text-emerald tabular-nums">
                  {selectedMeasure.numerator.toLocaleString()}
                </div>
              </div>
              <div className="neo-well p-2.5">
                <div className="text-[10px] text-ghost">Compliance</div>
                <div className="font-data text-sm font-bold text-info tabular-nums">
                  {selectedMeasure.compliancePct !== null ? `${selectedMeasure.compliancePct}%` : '—'}
                </div>
              </div>
            </div>

            {selectedMeasure.description && (
              <div className="neo-surface p-3 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim">Description</div>
                <p className="text-[11.5px] text-bright leading-relaxed">{selectedMeasure.description}</p>
              </div>
            )}

            <div className="neo-surface p-3 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-info">
                Clinical Population Criteria
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div>
                  <span className="font-semibold text-dim">Denominator: </span>
                  <span className="text-bright">{selectedMeasure.denominatorCriteria ?? 'Not specified'}</span>
                </div>
                <div>
                  <span className="font-semibold text-dim">Numerator: </span>
                  <span className="text-bright">{selectedMeasure.numeratorCriteria ?? 'Not specified'}</span>
                </div>
                {selectedMeasure.exclusionCriteria && (
                  <div>
                    <span className="font-semibold text-dim">Exclusions: </span>
                    <span className="text-bright">{selectedMeasure.exclusionCriteria}</span>
                  </div>
                )}
                {selectedMeasure.denominatorException && (
                  <div>
                    <span className="font-semibold text-dim">Exceptions: </span>
                    <span className="text-bright">{selectedMeasure.denominatorException}</span>
                  </div>
                )}
                {selectedMeasure.targetText && (
                  <div>
                    <span className="font-semibold text-dim">Clinical Target: </span>
                    <span className="text-info font-data">{selectedMeasure.targetText}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="neo-well p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-dim">
              <span>
                Effective:{' '}
                <strong className="font-data text-bright">
                  {fmtDate(selectedMeasure.effectiveStartDate)} →{' '}
                  {selectedMeasure.effectiveEndDate ? fmtDate(selectedMeasure.effectiveEndDate) : 'Present'}
                </strong>
              </span>
              <span>
                VSAC Sets: <strong className="font-data text-bright">{selectedMeasure.valueSetCount}</strong>
              </span>
              {selectedMeasure.loincCode && (
                <span>
                  LOINC: <strong className="font-data text-info">{selectedMeasure.loincCode}</strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-edge/25">
              {selectedMeasure.category === 'cms' && (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 text-[11px] gap-1"
                    disabled={exportMut.isPending}
                    onClick={() =>
                      exportMut.mutate({ code: selectedMeasure.measureCode, artifact: 'qrda-cat3' })
                    }
                  >
                    <Download size={11} />
                    <span>QRDA III</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 text-[11px] gap-1"
                    disabled={exportMut.isPending}
                    onClick={() =>
                      exportMut.mutate({ code: selectedMeasure.measureCode, artifact: 'deqm' })
                    }
                  >
                    <Download size={11} />
                    <span>DEQM</span>
                  </Button>
                </div>
              )}

              <Button
                size="sm"
                variant={selectedMeasure.isActive ? 'destructive' : 'default'}
                className="h-7 text-[11px] ml-auto"
                onClick={() => setToggleTarget(selectedMeasure)}
              >
                {selectedMeasure.isActive ? 'Disable Measure' : 'Enable Measure'}
              </Button>
            </div>
          </div>
        )}
      </InspectorDrawer>

      {/* Tier-1 Audited Lifecycle Guard */}
      <AdminActionGuard
        open={Boolean(toggleTarget)}
        onOpenChange={(o) => {
          if (!o) setToggleTarget(null);
        }}
        tier={1}
        title={
          toggleTarget
            ? `${toggleTarget.isActive ? 'Disable' : 'Enable'} Quality Measure ${toggleTarget.measureCode}`
            : 'Update Measure Status'
        }
        description="Updates active_ind in phm_edw.measure_definition and records an immutable HIPAA governance audit entry."
        confirmLabel={toggleTarget?.isActive ? 'Disable Measure' : 'Enable Measure'}
        pending={statusMut.isPending}
        impactItems={
          toggleTarget
            ? [
                { label: 'Measure Code', value: toggleTarget.measureCode, tone: 'info' },
                { label: 'Evaluated Patients', value: toggleTarget.denominator },
                { label: 'Next State', value: toggleTarget.isActive ? 'Archived' : 'Active', tone: toggleTarget.isActive ? 'caution' : 'optimal' },
              ]
            : []
        }
        onConfirm={({ reason }) => {
          if (!toggleTarget) return;
          statusMut.mutate({
            measureId: toggleTarget.measureId,
            active: !toggleTarget.isActive,
            reason,
          });
        }}
      />
    </div>
  );
}
