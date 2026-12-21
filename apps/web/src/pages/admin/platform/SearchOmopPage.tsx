// =============================================================================
// Admin Pillar II — Apache Solr Search + PG CDC & OMOP CDM v5.4 Harmonization
// Wires existing orphaned GET /admin/solr-status & /admin/omop/* APIs plus
// our new OMOP concept-mapping coverage audit and audited de-identified cohort builder.
// =============================================================================

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, RefreshCw, SearchCode } from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { QueryError } from '../../../components/QueryError.js';
import type { OmopCoverageSummary } from '../types/platform.js';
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

interface SolrStatusPayload {
  available: boolean;
  enabled?: boolean;
  message?: string;
  searchCore?: { healthy: boolean; status: Record<string, unknown> | null };
  clinicalCore?: { healthy: boolean; status: Record<string, unknown> | null };
}

export function SearchOmopPage() {
  const toast = useToast();
  const [minAge, setMinAge] = useState('40');
  const [maxAge, setMaxAge] = useState('75');
  const [conditionsInput, setConditionsInput] = useState('E11, I10');
  const [cohortResult, setCohortResult] = useState<Array<Record<string, unknown>> | null>(null);

  const solrQ = useQuery({
    queryKey: ['admin', 'solr-status'],
    queryFn: () => api.get<SolrStatusPayload>('/admin/solr-status'),
    staleTime: 30_000,
  });

  const omopQ = useQuery({
    queryKey: ['admin', 'omop', 'coverage'],
    queryFn: () => api.get<OmopCoverageSummary>('/admin/omop/coverage'),
    staleTime: 60_000,
  });

  const cohortMut = useMutation({
    mutationFn: () => {
      const conditions = conditionsInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      return api.post<Array<Record<string, unknown>>>('/admin/omop/cohort', {
        min_age: minAge ? Number(minAge) : undefined,
        max_age: maxAge ? Number(maxAge) : undefined,
        conditions: conditions.length > 0 ? conditions : undefined,
      });
    },
    onSuccess: (res) => {
      const rows = Array.isArray(res.data) ? res.data : [];
      setCohortResult(rows);
      toast.success(`Generated de-identified OMOP cohort (${rows.length} rows)`);
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'OMOP cohort generation failed')),
  });

  const solr = solrQ.data?.data;
  const omop = omopQ.data?.data;

  const downloadCohort = () => {
    if (!cohortResult) return;
    const blob = new Blob([JSON.stringify(cohortResult, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medgnosis-omop-cohort-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <SearchCode size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">Apache Solr Search (CDC) &amp; OMOP CDM v5.4</h2>
            <p className="text-[10.5px] text-dim truncate">
              Clinical search index parity (search &amp; clinical cores) and OMOP observational research vocabulary harmonization
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void solrQ.refetch();
            void omopQ.refetch();
          }}
          className="h-7 px-2.5 text-[11px] gap-1 shrink-0"
        >
          <RefreshCw size={11} className={solrQ.isFetching || omopQ.isFetching ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Apache Solr & PG CDC Section */}
      <section className="neo-surface p-3 space-y-2 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              Apache Solr 9.7 Cores &amp; PostgreSQL CDC (medgnosis-cdc)
            </h3>
            <p className="text-[10.5px] text-dim truncate">
              Migration 029 <code className="font-data">pg_notify(&apos;solr_sync&apos;)</code> triggers index 6 clinical entities with Redis fallback queue (<code className="font-data">solr:cdc:queue</code>).
            </p>
          </div>
          <span className={`sig-chip text-[9px] shrink-0 ${solr?.available ? 'optimal' : 'nominal'}`}>
            {solr?.available ? 'Solr Available' : 'Disabled / Fallback'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {[
            {
              name: 'search core',
              entities: 'patient, care_gap',
              healthy: solr?.searchCore?.healthy ?? false,
            },
            {
              name: 'clinical core',
              entities: 'encounter, condition_diagnosis, observation, medication_order',
              healthy: solr?.clinicalCore?.healthy ?? false,
            },
          ].map((core) => (
            <div key={core.name} className="neo-well px-3 py-2 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="font-data text-xs font-bold text-bright">{core.name}</div>
                <div className="text-[10.5px] text-dim truncate">Entities: {core.entities}</div>
              </div>
              <span className={`sig-chip text-[8.5px] shrink-0 ${core.healthy ? 'optimal' : 'nominal'}`}>
                {core.healthy ? 'Healthy' : solr?.available ? 'Degraded' : 'Offline'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* OMOP CDM v5.4 Coverage Matrix */}
      {omopQ.isError && <QueryError what="OMOP mapping coverage" onRetry={() => void omopQ.refetch()} />}

      <section className="neo-surface p-0 overflow-hidden min-w-0">
        <div className="px-3 py-2 border-b border-edge/25 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              {omop?.cdmVersion ?? 'OMOP CDM v5.4'} Vocabulary Harmonization Coverage
            </h3>
            <p className="text-[10px] text-dim truncate">{omop?.vocabularyMode ?? 'Concept mapping audit'}</p>
          </div>
          <span className="sig-chip info text-[8.5px] shrink-0">Standard Research Model</span>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>OMOP Domain</TableHead>
              <TableHead>EDW Source</TableHead>
              <TableHead className="text-right">Mapped Codes</TableHead>
              <TableHead className="text-right">Source Rows</TableHead>
              <TableHead className="text-right">Coverage</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(omop?.domains ?? []).map((d) => (
              <TableRow key={d.domain}>
                <TableCell className="font-data text-xs font-bold text-bright">{d.domain}</TableCell>
                <TableCell className="font-data text-xs text-dim">{d.sourceTable}</TableCell>
                <TableCell className="text-right font-data text-xs tabular-nums">{d.mappedCodeCount}</TableCell>
                <TableCell className="text-right font-data text-xs tabular-nums">
                  {d.totalSourceRows.toLocaleString()}
                </TableCell>
                <TableCell className="text-right">
                  <span
                    className={`sig-chip font-data tabular-nums text-[9.5px] ${
                      d.coveragePct >= 80 ? 'optimal' : d.coveragePct >= 30 ? 'caution' : 'nominal'
                    }`}
                  >
                    {d.coveragePct}%
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      {/* Top Unmapped Codes + Audited De-Identified Cohort Builder */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch xl:flex-1 xl:min-h-0 xl:grid-rows-[minmax(0,1fr)]">
        <section className="xl:col-span-6 neo-surface p-0 overflow-hidden min-w-0 flex flex-col xl:min-h-0">
          <div className="px-3 py-2 border-b border-edge/25">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
              Top Unmapped Source Codes (concept_id = 0)
            </h3>
          </div>
          <div className="min-h-[220px] max-h-[50vh] xl:max-h-none xl:flex-1 overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                <TableRow>
                  <TableHead>Domain</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Label</TableHead>
                  <TableHead className="text-right">Rows</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(omop?.topUnmappedCodes ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-5 text-center text-xs text-ghost">
                      No unmapped codes sampled
                    </TableCell>
                  </TableRow>
                ) : (
                  (omop?.topUnmappedCodes ?? []).map((u, idx) => (
                    <TableRow key={`${u.domain}-${u.code}-${idx}`}>
                      <TableCell className="font-data text-[10.5px] text-dim whitespace-nowrap">{u.domain}</TableCell>
                      <TableCell className="font-data text-xs font-semibold text-amber whitespace-nowrap">{u.code}</TableCell>
                      <TableCell className="text-xs text-dim truncate max-w-[160px]" title={u.label ?? ''}>{u.label ?? '—'}</TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">
                        {u.rowCount.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </section>

        <section className="xl:col-span-6 neo-surface p-3 space-y-2.5 min-w-0">
          <div>
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              Audited De-Identified OMOP Cohort Builder
            </h3>
            <p className="text-[11px] text-dim mt-0.5">
              Generates 10-year age-bucketed de-identified research cohorts via <code className="font-data">POST /api/v1/admin/omop/cohort</code> with PHI-safe aggregate auditing.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-dim">Min Age</span>
              <Input type="number" min={0} max={120} value={minAge} onChange={(e) => setMinAge(e.target.value)} className="h-8 font-data text-xs" />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-dim">Max Age</span>
              <Input type="number" min={0} max={120} value={maxAge} onChange={(e) => setMaxAge(e.target.value)} className="h-8 font-data text-xs" />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-dim">Condition Code Filters (comma-separated, optional)</span>
            <Input value={conditionsInput} onChange={(e) => setConditionsInput(e.target.value)} className="h-8 font-data text-xs" />
          </label>
          <div className="flex items-center justify-between gap-2 pt-1">
            <Button size="sm" disabled={cohortMut.isPending} onClick={() => cohortMut.mutate()}>
              {cohortMut.isPending ? 'Generating...' : 'Generate Cohort'}
            </Button>
            {cohortResult && (
              <Button size="sm" variant="secondary" onClick={downloadCohort} className="gap-1.5">
                <Download size={12} />
                <span>Download JSON ({cohortResult.length})</span>
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
