// =============================================================================
// Admin Pillar I — Clinical Terminologies & VSAC Governance
// Standard clinical vocabularies (VSAC, SNOMED CT, LOINC, RxNorm, ICD-10-CM,
// CPT/HCPCS, CVX), measure bridge version-drift matrix & OID code explorer.
// =============================================================================

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BookOpenCheck, CheckCircle2, RefreshCw, Search } from 'lucide-react';
import { api } from '../../../services/api.js';
import { MetricCard, fmtDateTime } from '../helpers.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type {
  TerminologiesSummary,
  VsacValueSetCatalogItem,
  VsacValueSetCodeItem,
} from '../types/governance.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function TerminologiesPage() {
  const [vsSearch, setVsSearch] = useState('');
  const [selectedVs, setSelectedVs] = useState<VsacValueSetCatalogItem | null>(null);
  const [codeSystemFilter, setCodeSystemFilter] = useState<string>('');

  const summaryQ = useQuery({
    queryKey: ['admin', 'terminologies', 'summary'],
    queryFn: () => api.get<TerminologiesSummary>('/admin/terminologies/summary'),
    staleTime: 60_000,
  });

  const catalogQ = useQuery({
    queryKey: ['admin', 'value-sets', vsSearch.trim()],
    queryFn: () => {
      const q = vsSearch.trim();
      return api.get<VsacValueSetCatalogItem[]>(
        q ? `/value-sets?search=${encodeURIComponent(q)}` : '/value-sets',
      );
    },
    staleTime: 60_000,
  });

  const codesQ = useQuery({
    queryKey: ['admin', 'value-sets', selectedVs?.value_set_oid, codeSystemFilter],
    queryFn: () => {
      const oid = selectedVs!.value_set_oid;
      const suffix = codeSystemFilter ? `?code_system=${encodeURIComponent(codeSystemFilter)}` : '';
      return api.get<VsacValueSetCodeItem[]>(`/value-sets/${encodeURIComponent(oid)}/codes${suffix}`);
    },
    enabled: Boolean(selectedVs),
    staleTime: 60_000,
  });

  const summary = summaryQ.data?.data;
  const catalog = useMemo(() => (catalogQ.data?.data ?? []).slice(0, 60), [catalogQ.data]);
  const codes = codesQ.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="neo-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
            <BookOpenCheck size={16} strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-bright">Clinical Terminologies &amp; VSAC Value Sets</h2>
            <p className="text-[11px] text-dim">
              Authoritative CMS/NLM value set expansions, SNOMED CT / LOINC / RxNorm / ICD-10 / CPT coverage, and measure version-drift audit
              {summary?.latestIngestedAt && (
                <> · Last ingested <span className="font-data text-ghost">{fmtDateTime(summary.latestIngestedAt)}</span></>
              )}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void summaryQ.refetch();
            void catalogQ.refetch();
          }}
          disabled={summaryQ.isFetching}
          className="gap-1.5"
        >
          <RefreshCw size={13} className={summaryQ.isFetching ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </Button>
      </div>

      {summaryQ.isError && (
        <QueryError what="terminology summary" onRetry={() => void summaryQ.refetch()} />
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MetricCard label="VSAC Value Sets" value={summary?.totals.valueSets ?? null} color="teal" />
        <MetricCard label="Flattened Codes" value={summary?.totals.codes ?? null} color="emerald" />
        <MetricCard
          label="Version Drift Measures"
          value={summary?.totals.measuresWithDrift ?? null}
          sub={`${summary?.totals.bridgedMeasures ?? 0} bridged · ${summary?.totals.unbridgedCmsMeasures ?? 0} unbridged`}
          color={(summary?.totals.measuresWithDrift ?? 0) > 0 ? 'amber' : 'emerald'}
        />
        <MetricCard
          label="Code Crosswalks"
          value={summary?.totals.crosswalkEntries ?? null}
          sub={`${summary?.totals.unmappedCrosswalks ?? 0} unmapped`}
          color={(summary?.totals.unmappedCrosswalks ?? 0) > 0 ? 'crimson' : 'teal'}
        />
        <MetricCard
          label="Dx Ontology Nodes"
          value={summary?.totals.dxOntologyEntries ?? null}
          sub={`${summary?.totals.expansionCacheEntries ?? 0} pinned caches`}
          color="teal"
        />
      </div>

      {/* Unbridged CMS Warning */}
      {(summary?.unbridgedCmsMeasures.length ?? 0) > 0 && (
        <div className="neo-surface px-3.5 py-2.5 border border-amber/35 flex flex-wrap items-center gap-2 text-xs text-amber">
          <AlertTriangle size={14} className="shrink-0" />
          <span className="font-semibold">Unbridged CMS Measures:</span>
          <span className="font-data text-[11px]">{summary?.unbridgedCmsMeasures.join(', ')}</span>
          <span className="text-dim ml-auto text-[11px]">Run <code className="font-data">packages/db/scripts/load-vsac.sh</code> to seed bindings.</span>
        </div>
      )}

      {/* 2-Col: Code Systems Matrix + Measure Bridge Drift */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        <section className="xl:col-span-5 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              Standard Reference Vocabularies
            </h3>
            <span className="sig-chip info text-[9px]">Standard DB</span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code System</TableHead>
                <TableHead className="text-right">Value Sets</TableHead>
                <TableHead className="text-right">Codes</TableHead>
                <TableHead>Version</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(summary?.codeSystems ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-xs text-ghost">
                    {summaryQ.isLoading ? 'Loading vocabularies...' : 'No VSAC code systems loaded'}
                  </TableCell>
                </TableRow>
              ) : (
                (summary?.codeSystems ?? []).map((cs) => (
                  <TableRow key={cs.codeSystem}>
                    <TableCell className="font-data text-xs font-semibold text-bright">{cs.codeSystem}</TableCell>
                    <TableCell className="text-right font-data text-xs tabular-nums text-dim">
                      {cs.valueSetCount.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-data text-xs font-bold tabular-nums text-bright">
                      {cs.codeCount.toLocaleString()}
                    </TableCell>
                    <TableCell className="font-data text-[11px] text-ghost">{cs.latestVersion ?? '—'}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>

        <section className="xl:col-span-7 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
              Measure ↔ VSAC Bridge &amp; Version Drift
            </h3>
            <span className="font-data text-[10px] text-ghost tabular-nums">
              {summary?.measureBridges.length ?? 0} measures
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Local Measure</TableHead>
                <TableHead>VSAC CMS ID</TableHead>
                <TableHead className="text-right">Value Sets</TableHead>
                <TableHead className="text-right">Unclassified</TableHead>
                <TableHead>Drift Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(summary?.measureBridges ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-xs text-ghost">
                    {summaryQ.isLoading ? 'Loading measure bridges...' : 'No bridged measures found'}
                  </TableCell>
                </TableRow>
              ) : (
                (summary?.measureBridges ?? []).map((b) => (
                  <TableRow key={b.measureCode}>
                    <TableCell>
                      <div className="font-data text-xs font-bold text-bright">{b.measureCode}</div>
                      <div className="text-[10.5px] text-dim truncate max-w-[240px]">{b.measureName}</div>
                    </TableCell>
                    <TableCell className="font-data text-xs text-dim">{b.vsacCmsId ?? '—'}</TableCell>
                    <TableCell className="text-right font-data text-xs tabular-nums">{b.totalValueSets}</TableCell>
                    <TableCell className="text-right font-data text-xs tabular-nums">
                      <span className={b.unclassifiedCount > 0 ? 'text-amber font-bold' : 'text-ghost'}>
                        {b.unclassifiedCount}
                      </span>
                    </TableCell>
                    <TableCell>
                      {b.versionDrift ? (
                        <span className="sig-chip caution text-[9px]">
                          <AlertTriangle size={10} />
                          <span>Version Drift</span>
                        </span>
                      ) : (
                        <span className="sig-chip optimal text-[9px]">
                          <CheckCircle2 size={10} />
                          <span>Aligned</span>
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>
      </div>

      {/* Interactive VSAC Value Set Explorer */}
      <section className="neo-surface p-0 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-edge/25 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              VSAC Value Set Explorer
            </h3>
            <p className="text-[10.5px] text-dim">
              Search by clinical concept or OID; select any row to inspect flattened member codes in the drawer.
            </p>
          </div>
          <div className="relative w-64">
            <Search size={13} className="absolute left-2.5 top-2 text-ghost" aria-hidden="true" />
            <Input
              value={vsSearch}
              onChange={(e) => setVsSearch(e.target.value)}
              placeholder="Search OID or value set name..."
              className="pl-8 h-7 text-xs"
            />
          </div>
        </div>

        {catalogQ.isError ? (
          <div className="p-4">
            <QueryError what="VSAC value sets catalog" onRetry={() => void catalogQ.refetch()} />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>OID</TableHead>
                <TableHead>Value Set Name</TableHead>
                <TableHead>QDM Category</TableHead>
                <TableHead>Expansion</TableHead>
                <TableHead className="text-right">Codes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {catalogQ.isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-xs text-ghost">
                    Searching VSAC catalog...
                  </TableCell>
                </TableRow>
              ) : catalog.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-xs text-ghost">
                    No matching value sets found
                  </TableCell>
                </TableRow>
              ) : (
                catalog.map((vs) => (
                  <TableRow
                    key={vs.value_set_oid}
                    className="cursor-pointer hover:bg-[var(--bg-surface-hover)]/70"
                    onClick={() => {
                      setCodeSystemFilter('');
                      setSelectedVs(vs);
                    }}
                  >
                    <TableCell className="font-data text-[11px] text-info">{vs.value_set_oid}</TableCell>
                    <TableCell className="text-xs font-semibold text-bright">{vs.name}</TableCell>
                    <TableCell className="text-xs text-dim">{vs.qdm_category ?? '—'}</TableCell>
                    <TableCell className="font-data text-[11px] text-ghost">{vs.expansion_version ?? '—'}</TableCell>
                    <TableCell className="text-right font-data text-xs font-bold tabular-nums">
                      {Number(vs.code_count ?? 0).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Progressive Disclosure Code Expansion Drawer */}
      <InspectorDrawer
        open={Boolean(selectedVs)}
        onClose={() => setSelectedVs(null)}
        eyebrow="VSAC Value Set Expansion"
        title={selectedVs?.name ?? ''}
        subtitle={selectedVs ? `OID ${selectedVs.value_set_oid} · Expansion ${selectedVs.expansion_version ?? 'current'}` : undefined}
        badges={
          selectedVs?.qdm_category ? (
            <span className="sig-chip info text-[9px]">{selectedVs.qdm_category}</span>
          ) : undefined
        }
      >
        <div className="flex items-center justify-between gap-2">
          <Input
            value={codeSystemFilter}
            onChange={(e) => setCodeSystemFilter(e.target.value)}
            placeholder="Filter code system (e.g. SNOMEDCT, LOINC, ICD10CM)..."
            className="h-8 text-xs"
          />
          <span className="font-data text-xs text-dim shrink-0 tabular-nums">
            {codes.length.toLocaleString()} codes
          </span>
        </div>

        {codesQ.isLoading ? (
          <p className="text-xs text-ghost py-6 text-center">Loading flattened expansion...</p>
        ) : codesQ.isError ? (
          <QueryError what="value set codes" onRetry={() => void codesQ.refetch()} />
        ) : (
          <div className="neo-surface p-0 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>System</TableHead>
                  <TableHead>Description</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {codes.slice(0, 200).map((c) => (
                  <TableRow key={`${c.code_system}:${c.code}`}>
                    <TableCell className="font-data text-xs font-semibold text-bright">{c.code}</TableCell>
                    <TableCell>
                      <span className="sig-chip nominal text-[9px]">{c.code_system}</span>
                    </TableCell>
                    <TableCell className="text-xs text-dim">{c.description ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {codes.length > 200 && (
              <div className="px-3 py-2 text-[11px] text-ghost border-t border-edge/20">
                Showing first 200 of {codes.length.toLocaleString()} codes. Filter by code system to narrow results.
              </div>
            )}
          </div>
        )}
      </InspectorDrawer>
    </div>
  );
}
