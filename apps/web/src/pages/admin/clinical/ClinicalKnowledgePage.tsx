// =============================================================================
// Admin Pillar I — Clinical Rules, 45 Disease Bundles, Risk Models & Cohorts
// Proprietary Medgnosis clinical logic governance with temporal as_of time-travel
// inspection and Tier-1 guarded lifecycle toggles / model recomputation.
// =============================================================================

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, GitBranch, Layers, Play, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { MetricCard, fmtDate } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import { ConditionRegisterPanel } from '../../../components/coding/ConditionRegisterPanel.js';
import type { ClinicalKnowledgeSummary } from '../types/governance.js';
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

type KnowledgeTab = 'rules' | 'bundles' | 'register' | 'risk-models' | 'protocols';

export function ClinicalKnowledgePage() {
  const toast = useToast();
  const qc = useQueryClient();

  const [tab, setTab] = useState<KnowledgeTab>('rules');
  const [search, setSearch] = useState('');
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [inspectRule, setInspectRule] = useState<{ entity: string; attribute: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<
    | { kind: 'bundle'; code: string; name: string; nextActive: boolean }
    | { kind: 'rule'; id: number; name: string; nextActive: boolean }
    | { kind: 'risk-models' }
    | null
  >(null);

  const summaryQ = useQuery({
    queryKey: ['admin', 'knowledge', 'summary'],
    queryFn: () => api.get<ClinicalKnowledgeSummary>('/admin/knowledge/summary'),
    staleTime: 60_000,
  });

  const ruleExplainQ = useQuery({
    queryKey: ['admin', 'rule-explain', inspectRule?.entity, inspectRule?.attribute, asOfDate],
    queryFn: () =>
      api.get<Record<string, unknown>>(
        `/rules/${encodeURIComponent(inspectRule!.entity)}/${encodeURIComponent(inspectRule!.attribute)}?as_of=${encodeURIComponent(asOfDate)}`,
      ),
    enabled: Boolean(inspectRule),
  });

  const bundleMut = useMutation({
    mutationFn: (vars: { code: string; active: boolean; reason: string }) =>
      api.patch(`/admin/knowledge/bundles/${encodeURIComponent(vars.code)}/status`, {
        active: vars.active,
        reason: vars.reason,
      }),
    onSuccess: () => {
      toast.success('Bundle status updated');
      setPendingAction(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'knowledge', 'summary'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to update bundle')),
  });

  const ruleMut = useMutation({
    mutationFn: (vars: { id: number; active: boolean; reason: string }) =>
      api.patch(`/admin/knowledge/rules/${vars.id}/status`, {
        active: vars.active,
        reason: vars.reason,
      }),
    onSuccess: () => {
      toast.success('Clinical rule status updated');
      setPendingAction(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'knowledge', 'summary'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to update rule')),
  });

  const riskRunMut = useMutation({
    mutationFn: () => api.post('/risk-models/run', {}),
    onSuccess: () => {
      toast.success('Population risk models recomputed');
      setPendingAction(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'knowledge', 'summary'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Risk model recomputation failed')),
  });

  const summary = summaryQ.data?.data;
  const q = search.trim().toLowerCase();

  const filteredRules = useMemo(
    () =>
      (summary?.rules ?? []).filter(
        (r) =>
          !q ||
          r.entity.toLowerCase().includes(q) ||
          r.attribute.toLowerCase().includes(q) ||
          (r.source_citation ?? '').toLowerCase().includes(q),
      ),
    [summary, q],
  );

  const filteredBundles = useMemo(
    () =>
      (summary?.bundles ?? []).filter(
        (b) =>
          !q ||
          b.bundle_code.toLowerCase().includes(q) ||
          b.bundle_name.toLowerCase().includes(q) ||
          (b.icd10_pattern ?? '').toLowerCase().includes(q),
      ),
    [summary, q],
  );

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <GitBranch size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">Clinical Knowledge, Rules, 45 Bundles &amp; Risk Models</h2>
            <p className="text-[10.5px] text-dim truncate">
              Effective-dated rules (as_of time-travel), chronic care bundles, risk calculators &amp; standing order protocols
            </p>
          </div>
        </div>
        <Button size="sm" variant="secondary" onClick={() => void summaryQ.refetch()} className="h-7 px-2.5 text-[11px] gap-1 shrink-0">
          <RefreshCw size={11} className={summaryQ.isFetching ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </Button>
      </div>

      {summaryQ.isError && (
        <QueryError what="clinical knowledge registry" onRetry={() => void summaryQ.refetch()} />
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <MetricCard
          label="Clinical Rules"
          value={summary?.totals.activeRules ?? null}
          sub={`${summary?.totals.totalRules ?? 0} total versioned`}
          color="teal"
        />
        <MetricCard
          label="Care-Gap Bundles"
          value={summary?.totals.activeBundles ?? null}
          sub={`${summary?.totals.overlapRules ?? 0} overlap rules`}
          color="emerald"
        />
        <MetricCard label="Risk Models" value={summary?.totals.riskModels ?? null} color="teal" />
        <MetricCard label="Order Protocols" value={summary?.totals.orderProtocols ?? null} color="teal" />
        <MetricCard
          label="Standard Cohorts"
          value={summary?.totals.cohorts ?? null}
          sub={`${summary?.totals.cmsBenchmarks ?? 0} CMS benchmarks`}
          color="teal"
        />
      </div>

      {/* Sub-view switcher + search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30">
          {([
            ['rules', 'Temporal Rules'],
            ['bundles', '45 Disease Bundles'],
            ['register', '81-Condition Register (V28)'],
            ['risk-models', 'Risk Models'],
            ['protocols', 'Protocols & Cohorts'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={[
                'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors',
                tab === id
                  ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                  : 'text-dim hover:text-bright border border-transparent',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'risk-models' && (
            <Button
              size="sm"
              onClick={() => setPendingAction({ kind: 'risk-models' })}
              className="gap-1.5"
            >
              <Play size={12} />
              <span>Recompute Risk Models</span>
            </Button>
          )}
          {tab !== 'register' && (
          <div className="relative w-60">
            <Search size={13} className="absolute left-2.5 top-2 text-ghost" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter catalog..."
              className="pl-8 h-7 text-xs"
            />
          </div>
          )}
        </div>
      </div>

      {tab === 'register' && <ConditionRegisterPanel fillViewport />}

      {tab === 'rules' && (
        <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
          <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                <TableRow>
                  <TableHead>Entity / Attribute</TableHead>
                  <TableHead>Threshold</TableHead>
                  <TableHead>Effective Window</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRules.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-6 text-center text-xs text-ghost">
                      No clinical rules matched
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRules.map((r) => (
                    <TableRow key={r.rule_id}>
                      <TableCell className="max-w-[200px]">
                        <div className="font-data text-xs font-semibold text-bright truncate">{r.entity}</div>
                        <div className="font-data text-[10.5px] text-info truncate">{r.attribute}</div>
                      </TableCell>
                      <TableCell className="font-data text-xs text-bright max-w-[140px] truncate">
                        {r.threshold_value ?? '—'} {r.operator ?? ''}
                      </TableCell>
                      <TableCell className="font-data text-[10.5px] text-ghost whitespace-nowrap">
                        {fmtDate(r.effective_from)} → {r.effective_to ? fmtDate(r.effective_to) : 'Present'}
                      </TableCell>
                      <TableCell className="text-xs text-dim max-w-[160px] truncate" title={r.source_citation ?? ''}>
                        {r.source_citation ?? '—'}
                      </TableCell>
                      <TableCell>
                        <span className={`sig-chip text-[8.5px] ${r.is_active ? 'optimal' : 'nominal'}`}>
                          {r.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap space-x-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[10.5px] gap-1"
                          onClick={() => setInspectRule({ entity: r.entity, attribute: r.attribute })}
                        >
                          <Calendar size={10} />
                          <span>as_of</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-6 px-2 text-[10.5px]"
                          onClick={() =>
                            setPendingAction({
                              kind: 'rule',
                              id: r.rule_id,
                              name: `${r.entity}.${r.attribute}`,
                              nextActive: !r.is_active,
                            })
                          }
                        >
                          {r.is_active ? 'Disable' : 'Enable'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {tab === 'bundles' && (
        <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
          <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Disease Bundle</TableHead>
                  <TableHead>ICD-10 Pattern</TableHead>
                  <TableHead className="text-right">Measures</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Lifecycle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBundles.map((b) => (
                  <TableRow key={b.bundle_code}>
                    <TableCell className="font-data text-xs font-bold text-info whitespace-nowrap">{b.bundle_code}</TableCell>
                    <TableCell className="text-xs font-semibold text-bright max-w-[240px] truncate">{b.bundle_name}</TableCell>
                    <TableCell className="font-data text-[11px] text-dim max-w-[180px] truncate" title={b.icd10_pattern ?? ''}>
                      {b.icd10_pattern ?? '—'}
                    </TableCell>
                    <TableCell className="text-right font-data text-xs tabular-nums">{b.measure_count}</TableCell>
                    <TableCell>
                      <span className={`sig-chip text-[8.5px] ${b.is_active ? 'optimal' : 'nominal'}`}>
                        {b.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 px-2 text-[10.5px]"
                        onClick={() =>
                          setPendingAction({
                            kind: 'bundle',
                            code: b.bundle_code,
                            name: b.bundle_name,
                            nextActive: !b.is_active,
                          })
                        }
                      >
                        {b.is_active ? 'Disable' : 'Enable'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {tab === 'risk-models' && (
        <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
          <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                <TableRow>
                  <TableHead>Model</TableHead>
                  <TableHead>Type / Version</TableHead>
                  <TableHead className="text-right">Scored Patients</TableHead>
                  <TableHead className="text-right">Care Gaps</TableHead>
                  <TableHead>Last Computed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summary?.riskModels ?? []).map((m) => (
                  <TableRow key={m.model_code}>
                    <TableCell className="max-w-[260px]">
                      <div className="text-xs font-bold text-bright truncate">{m.model_name}</div>
                      <div className="font-data text-[10.5px] text-info">{m.model_code}</div>
                    </TableCell>
                    <TableCell className="text-xs text-dim whitespace-nowrap">
                      {m.model_type ?? 'Clinical'} · <span className="font-data">{m.model_version ?? 'v1'}</span>
                    </TableCell>
                    <TableCell className="text-right font-data text-xs tabular-nums font-bold">
                      {m.scored_patients.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-data text-xs tabular-nums text-amber">
                      {m.open_care_gaps.toLocaleString()}
                    </TableCell>
                    <TableCell className="font-data text-[11px] text-ghost whitespace-nowrap">{fmtDate(m.last_computed)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {tab === 'protocols' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-stretch lg:flex-1 lg:min-h-0 lg:grid-rows-[minmax(0,1fr)]">
          <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:min-h-0">
            <div className="px-3 py-2 border-b border-edge/25 flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-info" />
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                Standing Auto-Order Protocols
              </h3>
            </div>
            <div className="min-h-[260px] max-h-[60vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                  <TableRow>
                    <TableHead>Protocol</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Enrolled</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(summary?.orderProtocols ?? []).map((p) => (
                    <TableRow key={p.protocol_id}>
                      <TableCell className="max-w-[220px]">
                        <div className="text-xs font-semibold text-bright truncate">{p.protocol_name}</div>
                        <div className="font-data text-[10px] text-ghost">{p.protocol_code}</div>
                      </TableCell>
                      <TableCell className="text-right font-data text-xs tabular-nums">{p.item_count}</TableCell>
                      <TableCell className="text-right font-data text-xs font-bold tabular-nums text-emerald">
                        {p.enrolled_patients.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:min-h-0">
            <div className="px-3 py-2 border-b border-edge/25 flex items-center gap-1.5 shrink-0">
              <Layers size={12} className="text-info" />
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
                Standard &amp; Custom Cohorts
              </h3>
            </div>
            <div className="min-h-[260px] max-h-[60vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                  <TableRow>
                    <TableHead>Cohort Name</TableHead>
                    <TableHead>Classification</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(summary?.cohorts ?? []).map((c) => (
                    <TableRow key={c.cohort_id}>
                      <TableCell className="text-xs font-semibold text-bright max-w-[260px] truncate">{c.cohort_name}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span className={`sig-chip text-[8.5px] ${c.is_standard ? 'info' : 'nominal'}`}>
                          {c.category ?? 'Cohort'}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        </div>
      )}

      {/* Temporal Rule as_of Time-Travel Drawer */}
      <InspectorDrawer
        open={Boolean(inspectRule)}
        onClose={() => setInspectRule(null)}
        eyebrow="Temporal Rules Time-Travel (as_of)"
        title={inspectRule ? `${inspectRule.entity} · ${inspectRule.attribute}` : ''}
        subtitle="Reproduce historical clinical logic as evaluated on any prior effective date."
      >
        <div className="flex items-center gap-2">
          <label className="text-xs text-dim" htmlFor="rule-as-of">
            Evaluate As-Of Date:
          </label>
          <Input
            id="rule-as-of"
            type="date"
            value={asOfDate}
            onChange={(e) => setAsOfDate(e.target.value)}
            className="w-40 h-8 font-data text-xs"
          />
        </div>
        {ruleExplainQ.isLoading ? (
          <p className="text-xs text-ghost py-4">Resolving historical rule snapshot...</p>
        ) : ruleExplainQ.isError ? (
          <QueryError what="temporal rule snapshot" onRetry={() => void ruleExplainQ.refetch()} />
        ) : (
          <pre className="neo-well p-3 font-data text-[11px] overflow-x-auto text-dim">
            {JSON.stringify(ruleExplainQ.data?.data ?? {}, null, 2)}
          </pre>
        )}
      </InspectorDrawer>

      {/* Tier-1 Guard for Lifecycle Toggles & Risk Model Runs */}
      <AdminActionGuard
        open={Boolean(pendingAction)}
        onOpenChange={(o) => { if (!o) setPendingAction(null); }}
        tier={1}
        requireReason={pendingAction?.kind !== 'risk-models'}
        title={
          pendingAction?.kind === 'bundle'
            ? `${pendingAction.nextActive ? 'Enable' : 'Disable'} Bundle ${pendingAction.code}`
            : pendingAction?.kind === 'rule'
              ? `${pendingAction.nextActive ? 'Enable' : 'Disable'} Clinical Rule ${pendingAction.name}`
              : 'Recompute Population Risk Models'
        }
        description={
          pendingAction?.kind === 'risk-models'
            ? 'Executes all active deterministic risk calculators (e.g., CHA2DS2-VASc, Gail) across eligible patients and updates care gaps.'
            : 'Modifies clinical knowledge lifecycle state. All changes are recorded to the immutable HIPAA audit trail.'
        }
        confirmLabel={pendingAction?.kind === 'risk-models' ? 'Run Risk Models' : 'Apply Lifecycle Change'}
        pending={bundleMut.isPending || ruleMut.isPending || riskRunMut.isPending}
        onConfirm={({ reason }) => {
          if (!pendingAction) return;
          if (pendingAction.kind === 'bundle') {
            bundleMut.mutate({ code: pendingAction.code, active: pendingAction.nextActive, reason });
          } else if (pendingAction.kind === 'rule') {
            ruleMut.mutate({ id: pendingAction.id, active: pendingAction.nextActive, reason });
          } else {
            riskRunMut.mutate();
          }
        }}
      />
    </div>
  );
}
