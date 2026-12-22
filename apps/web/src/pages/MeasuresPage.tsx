// =============================================================================
// Medgnosis Web — Quality Measures  (Clinical Obsidian v2)
// 2-column: measure list left, detail panel right
// =============================================================================

import { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Search,
  BarChart3,
  Users,
  CheckCircle2,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { api } from '../services/api.js';
import { ArcGauge } from '../components/charts/ArcGauge.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

// ─── Types ────────────────────────────────────────────────────────────────────

interface MeasureRow {
  id: number;
  title: string;
  code: string;
  description: string;
  active_ind: string;
}

interface MeasureDetail extends MeasureRow {
  population: {
    total_patients: number;
    compliant: number;
    eligible: number;
  };
}

interface MeasurePatientBurdenRow {
  patient_id: number;
  patient_name: string;
  mrn: string | null;
  age: number | null;
  gender: string | null;
  risk_tier: string;
  open_gaps: number;
  compliance_pct: number;
  chronic_count: number;
  hcc_risk_score: number;
  care_burden_score: number;
  ed_visits_12mo: number;
  is_compliant: boolean;
}

function burdenTone(tier: string, score: number): 'critical' | 'caution' | 'info' | 'optimal' {
  const t = tier?.toLowerCase();
  if (t === 'critical' || score >= 75) return 'critical';
  if (t === 'high' || score >= 55) return 'caution';
  if (t === 'low' || score < 30) return 'optimal';
  return 'info';
}

// ─── Arc Gauge — moved to components/charts/ArcGauge.tsx (shared w/ Bundles) ────

// ─── TrendBadge ───────────────────────────────────────────────────────────────

function TrendBadge({ value, label }: { value: number; label: string }) {
  if (value === 0) return <span className="text-xs text-ghost">{label}</span>;
  const up = value > 0;
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${up ? 'text-emerald' : 'text-crimson'}`}>
      {up ? (
        <TrendingUp size={11} strokeWidth={2} aria-hidden="true" />
      ) : (
        <TrendingDown size={11} strokeWidth={2} aria-hidden="true" />
      )}
      <span className="font-data tabular-nums">{Math.abs(value)}%</span>
      <span className="text-ghost">{label}</span>
    </span>
  );
}

// ─── MeasureDetailPanel ───────────────────────────────────────────────────────

function MeasureDetailPanel({ measureId }: { measureId: number }) {
  const [cohortTab, setCohortTab] = useState<'noncompliant' | 'eligible' | 'compliant'>('noncompliant');

  const { data, isLoading } = useQuery({
    queryKey: ['measure', measureId],
    queryFn: () => api.get<MeasureDetail>(`/measures/${measureId}`),
    enabled: !!measureId,
  });

  const { data: patientsResp, isLoading: patientsLoading } = useQuery({
    queryKey: ['measure', measureId, 'patients', cohortTab],
    queryFn: () =>
      api.get<MeasurePatientBurdenRow[]>(
        `/measures/${measureId}/patients?cohort=${cohortTab}&limit=15`,
      ),
    enabled: !!measureId,
  });
  const burdenPatients = Array.isArray(patientsResp?.data) ? patientsResp.data : [];

  const detail = data?.data;

  if (isLoading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="space-y-2">
          <div className="skeleton h-3 w-20 rounded" />
          <div className="skeleton h-7 w-3/4 rounded" />
          <div className="skeleton h-3 w-full rounded" />
          <div className="skeleton h-3 w-4/5 rounded" />
        </div>
        <div className="surface p-0 overflow-hidden">
          <div className="flex divide-x divide-edge/25">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex-1 px-4 py-3 space-y-1.5">
                <div className="skeleton h-6 w-16 rounded" />
                <div className="skeleton h-2.5 w-20 rounded" />
              </div>
            ))}
          </div>
        </div>
        <div className="surface flex items-center justify-center py-8">
          <div className="skeleton w-[140px] h-[90px] rounded-full" />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="empty-state py-20">
        <p className="empty-state-title">Measure not found</p>
      </div>
    );
  }

  const { eligible, compliant, total_patients, trend_delta } = (detail.population ?? {
    eligible: 0, compliant: 0, total_patients: 0, trend_delta: null,
  }) as {
    eligible: number;
    compliant: number;
    total_patients: number;
    trend_delta?: number | null;
  };
  const rate = eligible > 0 ? Math.round((compliant / eligible) * 100) : 0;
  const rateClass = rate >= 75 ? 'text-emerald' : rate >= 50 ? 'text-amber' : 'text-crimson';

  return (
    <div className="space-y-5 animate-fade-up">

      {/* Measure header */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-data text-xs text-teal tabular-nums mb-1">{detail.code}</p>
          <h2 className="text-xl font-semibold text-bright leading-tight">{detail.title}</h2>
          {detail.description && (
            <p className="text-sm text-dim mt-2 leading-relaxed">{detail.description}</p>
          )}
        </div>

        {/* ShadCN Dialog — measure definition (spike integration) */}
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="flex-shrink-0">
              <FileText />
              Definition
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{detail.title}</DialogTitle>
              <DialogDescription className="font-data text-teal">{detail.code}</DialogDescription>
            </DialogHeader>
            <p className="text-sm leading-relaxed text-dim">
              {detail.description || 'No definition text available for this measure.'}
            </p>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="rounded-card border border-edge/40 bg-s1 p-3">
                <p className="data-label">Eligible</p>
                <p className="font-data text-data-md tabular-nums text-bright">
                  {eligible.toLocaleString()}
                </p>
              </div>
              <div className="rounded-card border border-edge/40 bg-s1 p-3">
                <p className="data-label">Compliant</p>
                <p className="font-data text-data-md tabular-nums text-emerald">
                  {compliant.toLocaleString()}
                </p>
              </div>
              <div className="rounded-card border border-edge/40 bg-s1 p-3">
                <p className="data-label">Rate</p>
                <p className={`font-data text-data-md tabular-nums ${rateClass}`}>{rate}%</p>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="ghost" size="sm">
                  Close
                </Button>
              </DialogClose>
              <Button asChild size="sm">
                <Link to={`/patients?measure=${detail.code}&cohort=eligible`}>
                  View eligible patients
                </Link>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats strip */}
      <div className="surface p-0 overflow-hidden">
        <div className="flex items-stretch divide-x divide-edge/25">
          <div className="flex-1 px-4 py-3 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <BarChart3 size={13} strokeWidth={1.5} className={rateClass} aria-hidden="true" />
              <p className="data-label">Performance</p>
            </div>
            <p className={`font-data text-data-lg tabular-nums leading-none ${rateClass}`}>
              {rate}%
            </p>
            <div className="mt-1">
              {typeof trend_delta === 'number' ? (
                <TrendBadge value={trend_delta} label="vs prior period" />
              ) : (
                <span className="text-xs text-ghost">Baseline</span>
              )}
            </div>
          </div>
          <Link
            to={`/patients?measure=${detail.code}&cohort=eligible`}
            className="flex-1 px-4 py-3 min-w-0 hover:bg-s1 transition-colors group"
            title="View eligible patients"
          >
            <div className="flex items-center gap-2 mb-0.5">
              <Users size={13} strokeWidth={1.5} className="text-dim group-hover:text-teal transition-colors" aria-hidden="true" />
              <p className="data-label">Eligible</p>
            </div>
            <p className="font-data text-data-lg text-bright tabular-nums leading-none group-hover:text-teal transition-colors">
              {eligible.toLocaleString()}
            </p>
          </Link>
          <Link
            to={`/patients?measure=${detail.code}&cohort=compliant`}
            className="flex-1 px-4 py-3 min-w-0 hover:bg-s1 transition-colors group"
            title="View compliant patients"
          >
            <div className="flex items-center gap-2 mb-0.5">
              <CheckCircle2 size={13} strokeWidth={1.5} className="text-emerald" aria-hidden="true" />
              <p className="data-label">Compliant</p>
            </div>
            <p className="font-data text-data-lg text-bright tabular-nums leading-none group-hover:text-emerald transition-colors">
              {compliant.toLocaleString()}
            </p>
          </Link>
        </div>
      </div>

      {/* Performance gauge */}
      <div className="surface">
        <h3 className="text-xs font-semibold text-bright mb-4">Compliance Rate</h3>
        <div className="flex items-center gap-8">
          <ArcGauge value={rate} max={100} />

          <div className="flex-1 space-y-3">
            {/* Eligible bar */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-dim">Eligible patients</span>
                <span className="font-data text-xs text-bright tabular-nums">
                  {eligible.toLocaleString()}
                </span>
              </div>
              <div className="progress-track progress-track-md">
                <div
                  className="progress-teal"
                  style={{
                    '--bar-width': total_patients > 0
                      ? `${Math.round((eligible / total_patients) * 100)}%`
                      : '0%',
                    '--bar-delay': '0ms',
                  } as React.CSSProperties}
                />
              </div>
            </div>

            {/* Compliant bar */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-dim">Compliant patients</span>
                <span className="font-data text-xs text-bright tabular-nums">
                  {compliant.toLocaleString()}
                </span>
              </div>
              <div className="progress-track progress-track-md">
                <div
                  className="progress-emerald"
                  style={{
                    '--bar-width': eligible > 0
                      ? `${Math.round((compliant / eligible) * 100)}%`
                      : '0%',
                    '--bar-delay': '120ms',
                  } as React.CSSProperties}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Population totals */}
      <div className="surface">
        <h3 className="text-xs font-semibold text-bright mb-3">Population Coverage</h3>
        <div className="flex items-center justify-between py-1.5">
          <span className="text-sm text-dim">Total patients</span>
          <span className="font-data text-sm text-bright tabular-nums">
            {total_patients.toLocaleString()}
          </span>
        </div>
        <div className="flex items-center justify-between py-1.5 border-t border-edge/15">
          <span className="text-sm text-dim">Eligible for measure</span>
          <span className="font-data text-sm text-teal tabular-nums">
            {eligible.toLocaleString()}
          </span>
        </div>
        <div className="flex items-center justify-between py-1.5 border-t border-edge/15">
          <span className="text-sm text-dim">In compliance</span>
          <span className="font-data text-sm text-emerald tabular-nums">
            {compliant.toLocaleString()}
          </span>
        </div>
        <Link
          to={`/patients?measure=${detail.code}&cohort=noncompliant`}
          className="group -mx-2 flex items-center justify-between rounded px-2 py-1.5 border-t border-edge/15 transition-colors hover:bg-s1/50"
          title="View the patients with this open care gap"
        >
          <span className="text-sm text-dim group-hover:text-bright transition-colors">Not compliant</span>
          <span className="flex items-center gap-1 font-data text-sm text-amber tabular-nums">
            {(eligible - compliant).toLocaleString()}
            <ChevronRight
              size={13}
              strokeWidth={2}
              className="text-ghost transition-colors group-hover:text-amber"
              aria-hidden="true"
            />
          </span>
        </Link>
      </div>

      {/* Automatic Highest Care-Burden Patient Drill-Down List */}
      <div className="neo-surface p-0 overflow-hidden">
        <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-crimson">
              Highest Care Burden First
            </span>
            <h3 className="text-xs font-bold text-bright">Measure Patient Drill-Down</h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="tier-switcher" role="tablist" aria-label="Measure patient cohort filter">
              {(
                [
                  { id: 'noncompliant', label: 'Open Gap' },
                  { id: 'eligible', label: 'All Eligible' },
                  { id: 'compliant', label: 'Compliant' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={cohortTab === t.id}
                  onClick={() => setCohortTab(t.id)}
                  className={`tier-tab text-[10px] py-0.5 px-2 ${cohortTab === t.id ? 'is-active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <Link
              to={`/patients?measure=${detail.code}&cohort=${cohortTab}`}
              className="text-[10.5px] font-semibold text-info hover:underline inline-flex items-center gap-1"
            >
              <span>Full Directory</span>
              <ExternalLink size={10} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {patientsLoading ? (
          <div className="p-3 space-y-1.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-8 rounded" />
            ))}
          </div>
        ) : burdenPatients.length === 0 ? (
          <div className="p-6 text-center text-xs text-dim">
            No patients in this measure cohort.
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  <th className="py-1.5 pl-3.5 pr-2 w-[94px]">Burden</th>
                  <th className="py-1.5 px-2">Patient</th>
                  <th className="py-1.5 px-2 text-right w-[74px]">Open Gaps</th>
                  <th className="py-1.5 px-2 text-right w-[76px]">Chronic Dx</th>
                  <th className="py-1.5 px-2 text-right w-[68px]">HCC RAF</th>
                  <th className="py-1.5 pl-2 pr-3.5 text-right w-[82px]">Compliance</th>
                </tr>
              </thead>
              <tbody>
                {burdenPatients.map((pt) => {
                  const score = Math.round(Number(pt.care_burden_score ?? 0));
                  const tone = burdenTone(pt.risk_tier, score);
                  const comp = Math.round(Number(pt.compliance_pct ?? 0));
                  return (
                    <tr
                      key={pt.patient_id}
                      className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
                    >
                      <td className="py-2 pl-3.5 pr-2 whitespace-nowrap">
                        <span className={`sig-chip ${tone} font-data tabular-nums text-[9.5px]`}>
                          <span className={`beacon ${tone}`} aria-hidden="true" />
                          <span>{score}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2">
                        <Link
                          to={`/patients/${pt.patient_id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-bright hover:text-info transition-colors"
                        >
                          <span>{pt.patient_name}</span>
                          {pt.age != null && (
                            <span className="font-data text-[10px] font-normal text-dim">
                              {pt.age}{pt.gender ? pt.gender.charAt(0).toUpperCase() : ''}
                            </span>
                          )}
                          <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
                        </Link>
                      </td>
                      <td className="py-2 px-2 text-right font-data text-xs font-bold tabular-nums text-amber">
                        {pt.open_gaps}
                      </td>
                      <td className="py-2 px-2 text-right font-data text-xs tabular-nums text-bright">
                        {pt.chronic_count}
                      </td>
                      <td className="py-2 px-2 text-right font-data text-xs tabular-nums text-info">
                        {Number(pt.hcc_risk_score ?? 1).toFixed(2)}
                      </td>
                      <td
                        className={`py-2 pl-2 pr-3.5 text-right font-data text-xs font-bold tabular-nums ${
                          comp >= 75 ? 'text-emerald' : comp >= 50 ? 'text-amber' : 'text-crimson'
                        }`}
                      >
                        {comp}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MeasuresPage ─────────────────────────────────────────────────────────────

export function MeasuresPage() {
  const [search, setSearch]               = useState('');
  const [selectedId, setSelectedId]       = useState<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['measures'],
    queryFn: () => api.get<MeasureRow[]>('/measures'),
  });

  const measures = useMemo(() => data?.data ?? [], [data]);

  // Auto-select the first measure when the list loads
  useEffect(() => {
    if (!selectedId && measures.length > 0) {
      setSelectedId(measures[0].id);
    }
  }, [measures, selectedId]);

  const filtered = useMemo(() => {
    if (!search.trim()) return measures;
    const s = search.toLowerCase();
    return measures.filter(
      (m) =>
        m.code.toLowerCase().includes(s) ||
        m.title.toLowerCase().includes(s) ||
        m.description?.toLowerCase().includes(s),
    );
  }, [measures, search]);

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Quality Analytics"
        title="Quality Measures"
        icon={<BarChart3 size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <span className="sig-chip info font-data tabular-nums">
            {isLoading ? '…' : `${filtered.length}${search ? ` / ${measures.length}` : ''} Measures`}
          </span>
        }
        actions={
          <div className="neo-well flex items-center gap-1.5 h-7 px-2.5 w-60">
            <Search size={12} className="text-ghost flex-shrink-0" aria-hidden="true" />
            <input
              type="text"
              placeholder="Search code or measure…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-label="Search measures"
              className="w-full bg-transparent text-[11.5px] text-bright placeholder:text-ghost focus:outline-none"
            />
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch h-[calc(100vh-146px)] min-h-[460px]">
        {/* Left 4 Cols: Measure Catalog */}
        <section className="lg:col-span-4 neo-surface p-0 flex flex-col overflow-hidden min-h-0">
          <div className="px-3 py-2 border-b border-edge/25 bg-[var(--bg-surface-elevated)] flex items-center justify-between text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim flex-shrink-0">
            <span>eCQM / dQM Catalog</span>
            <span className="font-data tabular-nums">{filtered.length}</span>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin p-2 space-y-1">
            {isLoading ? (
              <div className="space-y-1.5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="neo-well p-2.5 space-y-1.5">
                    <div className="skeleton h-2.5 w-16 rounded" />
                    <div className="skeleton h-3 w-4/5 rounded" />
                  </div>
                ))}
              </div>
            ) : isError ? (
              <div className="p-2">
                <QueryError what="quality measures" onRetry={() => void refetch()} />
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <p className="text-xs font-semibold text-dim">No measures found</p>
              </div>
            ) : (
              filtered.map((m) => {
                const isSelected = selectedId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={[
                      'w-full text-left rounded-lg px-2.5 py-2 border transition-colors group flex items-center gap-2',
                      isSelected
                        ? 'bg-[var(--sig-info-soft)]/55 border-info/45'
                        : 'border-transparent hover:bg-[var(--bg-surface-hover)] hover:border-edge/30',
                    ].join(' ')}
                  >
                    <div className="flex-1 min-w-0">
                      <p
                        className={`font-data text-[11px] tabular-nums font-bold leading-none ${
                          isSelected ? 'text-info' : 'text-dim group-hover:text-info transition-colors'
                        }`}
                      >
                        {m.code}
                      </p>
                      <p className="text-xs font-medium text-bright mt-1 leading-snug line-clamp-2">
                        {m.title}
                      </p>
                    </div>
                    <ChevronRight
                      size={12}
                      strokeWidth={1.6}
                      className={`flex-shrink-0 ${isSelected ? 'text-info' : 'text-ghost'}`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right 8 Cols: Measure Detail Panel */}
        <section className="lg:col-span-8 neo-surface p-4 overflow-y-auto scrollbar-thin min-h-0">
          {selectedId ? (
            <MeasureDetailPanel key={selectedId} measureId={selectedId} />
          ) : (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-center">
              <BarChart3 size={22} className="text-ghost" aria-hidden="true" />
              <p className="text-xs font-semibold text-dim">Select a measure to inspect compliance</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
