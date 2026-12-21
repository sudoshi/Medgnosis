// =============================================================================
// Medgnosis Web — Coding & HCC Capture (CMS-HCC V28 Value-Based Care Suite)
// Executive RAF & annualized revenue lift telemetry, expandable V28 revenue &
// quality scenarios with MEAT documentation checklists and real patient chart
// drill-downs, provider HCC leaderboard, E&M MDM shift, and V24 -> V28 impact.
// =============================================================================

import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeDollarSign,
  TrendingUp,
  Search,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  FileCheck2,
  ArrowRight,
} from 'lucide-react';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import { ConditionRegisterPanel } from '../components/coding/ConditionRegisterPanel.js';
import {
  useHccCapture,
  useEmDistribution,
  useMissedOpportunities,
  useVbcScenarios,
  findingLabel,
  type ProviderCapture,
  type VbcScenario,
  type VbcScenarioCategory,
} from '../hooks/useCoding.js';

type CodingTab = 'scenarios' | 'register' | 'providers' | 'v28';
type CategoryFilter = 'all' | VbcScenarioCategory;

const CATEGORY_LABEL: Record<VbcScenarioCategory, { label: string; chip: string }> = {
  specificity: { label: 'Specificity', chip: 'info' },
  recapture: { label: 'Recapture', chip: 'caution' },
  lab_discovery: { label: 'Vitals / Lab', chip: 'critical' },
  em_alignment: { label: 'E&M MDM', chip: 'optimal' },
};

function captureClass(pct: number): string {
  if (pct >= 70) return 'text-emerald';
  if (pct >= 50) return 'text-amber';
  return 'text-crimson';
}

function captureBarBg(pct: number): string {
  if (pct >= 70) return 'bg-emerald';
  if (pct >= 50) return 'bg-amber';
  return 'bg-crimson';
}

function priorityChip(priority: VbcScenario['priority']): string {
  if (priority === 'CRITICAL') return 'critical';
  if (priority === 'HIGH') return 'caution';
  return 'info';
}

function formatUsd(amount: number): string {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(2)}M`;
  if (amount >= 1_000) return `$${Math.round(amount / 1_000).toLocaleString()}K`;
  return `$${amount.toLocaleString()}`;
}

function transitionTone(dir: string): string {
  if (dir === 'DROPPED') return 'critical';
  if (dir === 'CONSTRICTED' || dir === 'SPLIT') return 'caution';
  return 'optimal';
}

export function CodingPage() {
  const hccQuery = useHccCapture();
  const emQuery = useEmDistribution();
  const missedQuery = useMissedOpportunities();
  const vbcQuery = useVbcScenarios();

  const [activeTab, setActiveTab] = useState<CodingTab>('scenarios');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>('ckd-restage-v28');

  const overall = hccQuery.data?.data?.overall;
  const providers = hccQuery.data?.data?.byProvider ?? [];
  const emOverall = emQuery.data?.data?.overall;
  const emProviders = emQuery.data?.data?.byProvider ?? [];
  const missed = missedQuery.data?.data;
  const vbc = vbcQuery.data?.data;

  const scenarios = useMemo(() => {
    const list = vbc?.scenarios ?? [];
    if (catFilter === 'all') return list;
    return list.filter((s) => s.category === catFilter);
  }, [vbc?.scenarios, catFilter]);

  const emBar = (n: number | undefined, total: number | undefined, color: string, label: string) => {
    const safeN = Number(n ?? 0);
    const safeTotal = Number(total ?? 0);
    return (
      <div className="flex items-center gap-2.5">
        <span className="w-16 text-[11px] font-medium text-dim">{label}</span>
        <div className="flex-1 h-2.5 bg-[var(--bg-well)] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${color}`}
            style={{ width: `${safeTotal ? Math.round((safeN / safeTotal) * 100) : 0}%` }}
          />
        </div>
        <span className="w-14 text-right font-data tabular-nums text-xs font-semibold text-bright">
          {safeN.toLocaleString()}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="CMS-HCC V28 Value-Based Care"
        title="Coding & HCC Capture"
        icon={<BadgeDollarSign size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <>
            {vbc?.summary && (
              <>
                <span className="sig-chip optimal font-data tabular-nums">
                  {formatUsd(vbc.summary.est_annual_revenue_usd)} Est. Annual Lift
                </span>
                <span className="sig-chip info font-data tabular-nums">
                  RAF {vbc.summary.avg_current_raf.toFixed(2)} → {vbc.summary.projected_raf.toFixed(2)} (+
                  {vbc.summary.projected_raf_lift.toFixed(2)})
                </span>
              </>
            )}
            {overall && (
              <span
                className={`sig-chip font-data tabular-nums ${
                  overall.capture_pct >= 70 ? 'optimal' : overall.capture_pct >= 50 ? 'caution' : 'critical'
                }`}
              >
                {overall.capture_pct}% Capture ({overall.coded}/{overall.evident})
              </span>
            )}
            {emOverall && (
              <span className="sig-chip nominal font-data tabular-nums">
                {emOverall.pct_level4plus ?? 0}% E&amp;M L4+
              </span>
            )}
          </>
        }
        actions={
          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center rounded-md border border-edge/30 bg-[var(--bg-well)] p-0.5">
              {(
                [
                  ['scenarios', 'Revenue & Quality Scenarios'],
                  ['register', '81-Condition Register'],
                  ['providers', 'Provider Capture & E&M'],
                  ['v28', 'V28 & Missed HCCs'],
                ] as [CodingTab, string][]
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-2.5 py-0.5 text-[10.5px] font-semibold rounded transition-colors ${
                    activeTab === tab
                      ? 'bg-[var(--bg-surface)] text-bright shadow-xs'
                      : 'text-dim hover:text-bright'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <Link to="/population-finder" className="neo-btn py-1 px-2.5 text-[10.5px]">
              <Search size={11} aria-hidden="true" />
              <span>Population Finder</span>
              <ExternalLink size={10} aria-hidden="true" />
            </Link>
          </div>
        }
      />

      {/* Executive KPI Strip */}
      {vbc?.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              Est. Annual VBC Revenue Lift
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-data text-lg font-extrabold text-emerald tabular-nums">
                ${vbc.summary.est_annual_revenue_usd.toLocaleString()}
              </span>
              <span className="text-[10px] font-data text-ghost">
                @${(vbc.benchmark_pmpy_per_raf / 1000).toFixed(1)}K/RAF
              </span>
            </div>
          </div>

          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              Panel RAF Trajectory (V28)
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-data text-lg font-extrabold text-bright tabular-nums">
                {vbc.summary.avg_current_raf.toFixed(3)}{' '}
                <span className="text-info text-xs">→ {vbc.summary.projected_raf.toFixed(3)}</span>
              </span>
              <span className="sig-chip info text-[9.5px] font-data tabular-nums">
                +{vbc.summary.projected_raf_lift.toFixed(3)}
              </span>
            </div>
          </div>

          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              Actionable Coding &amp; QI Cases
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-data text-lg font-extrabold text-amber tabular-nums">
                {vbc.summary.total_opportunity_cases.toLocaleString()}
              </span>
              <span className="text-[10px] font-data text-ghost">
                {vbc.summary.active_vbc_panel.toLocaleString()} attributed pts
              </span>
            </div>
          </div>

          <div className="neo-surface px-3.5 py-2.5">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              V24 → V28 Specificity Exposure
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-data text-lg font-extrabold text-crimson tabular-nums">
                {vbc.summary.v28_at_risk_cases.toLocaleString()}
              </span>
              <span className="text-[10px] text-dim">MEAT restage priority</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: Revenue & Quality Improvement Scenarios */}
      {activeTab === 'scenarios' && (
        <section className="neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Sparkles size={13} className="text-emerald" aria-hidden="true" />
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-emerald">
                Revenue Enhancement &amp; Quality Improvement
              </span>
              <h2 className="text-xs font-bold text-bright">
                CMS-HCC V28 Capture Scenarios ({scenarios.length})
              </h2>
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  ['all', 'All Scenarios'],
                  ['specificity', 'Specificity'],
                  ['recapture', 'Recapture'],
                  ['lab_discovery', 'Vitals / Lab'],
                  ['em_alignment', 'E&M MDM'],
                ] as [CategoryFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCatFilter(key)}
                  className={`neo-btn py-0.5 px-2 text-[10px] ${catFilter === key ? 'is-active' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {vbcQuery.isError ? (
            <div className="p-4">
              <QueryError what="CMS-HCC V28 scenarios" onRetry={() => void vbcQuery.refetch()} />
            </div>
          ) : vbcQuery.isLoading ? (
            <div className="p-3 space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-11 rounded" />
              ))}
            </div>
          ) : scenarios.length === 0 ? (
            <div className="p-8 text-center text-xs text-dim">
              No active VBC scenarios for the selected filter.
            </div>
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    <th className="py-2 pl-3 pr-2 w-[26px]" />
                    <th className="py-2 px-2">Scenario &amp; Quality Co-Benefit</th>
                    <th className="py-2 px-2 w-[150px]">ICD-10 Upgrade Path</th>
                    <th className="py-2 px-2 w-[150px]">CMS-HCC V28</th>
                    <th className="py-2 px-2 text-right w-[74px]">Patients</th>
                    <th className="py-2 px-2 text-right w-[82px]">RAF Δ</th>
                    <th className="py-2 pl-2 pr-3.5 text-right w-[108px]">Est. Annual $</th>
                  </tr>
                </thead>
                <tbody>
                  {scenarios.map((s) => {
                    const isOpen = expandedId === s.id;
                    const cat = CATEGORY_LABEL[s.category];
                    return (
                      <Fragment key={s.id}>
                        <tr
                          onClick={() => setExpandedId(isOpen ? null : s.id)}
                          className={`border-b border-edge/20 cursor-pointer transition-colors ${
                            isOpen
                              ? 'bg-info/[0.06]'
                              : 'hover:bg-[var(--bg-surface-hover)]/75'
                          }`}
                        >
                          <td className="py-2.5 pl-3 pr-1 text-dim">
                            {isOpen ? (
                              <ChevronDown size={13} className="text-info" aria-hidden="true" />
                            ) : (
                              <ChevronRight size={13} aria-hidden="true" />
                            )}
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`sig-chip text-[8.5px] ${priorityChip(s.priority)}`}>
                                {s.priority}
                              </span>
                              <span className={`sig-chip text-[8.5px] ${cat.chip}`}>{cat.label}</span>
                              <span className="text-xs font-bold text-bright">{s.title}</span>
                            </div>
                            <div className="text-[10.5px] text-dim mt-0.5 truncate max-w-[440px]">
                              QI: {s.quality_cobenefit}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1 font-data text-[10.5px]">
                              <span className="text-ghost">{s.current_code}</span>
                              <ArrowRight size={10} className="text-info shrink-0" aria-hidden="true" />
                              <span className="font-bold text-bright">{s.target_code}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-data text-[10.5px] text-soft">
                            {s.hcc_v28}
                          </td>
                          <td className="py-2.5 px-2 text-right font-data text-xs font-bold tabular-nums text-bright">
                            {s.patient_count.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2 text-right font-data text-xs font-semibold tabular-nums text-info">
                            {s.raf_delta_per_patient > 0 ? `+${s.raf_delta_per_patient.toFixed(3)}` : 'MDM'}
                          </td>
                          <td className="py-2.5 pl-2 pr-3.5 text-right font-data text-xs font-extrabold tabular-nums text-emerald">
                            ${s.est_annual_revenue_usd.toLocaleString()}
                          </td>
                        </tr>

                        {isOpen && (
                          <tr className="border-b border-edge/25 bg-[var(--bg-well)]/55">
                            <td colSpan={7} className="p-3.5">
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                                {/* Left 7 cols: Rationale + MEAT Audit Checklist */}
                                <div className="lg:col-span-7 space-y-2.5">
                                  <div className="text-xs text-soft leading-relaxed">
                                    <span className="font-bold text-bright">Clinical &amp; V28 Rationale: </span>
                                    {s.clinical_rationale}
                                  </div>

                                  <div className="neo-surface p-2.5 space-y-1.5">
                                    <div className="flex items-center gap-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-info">
                                      <FileCheck2 size={11} aria-hidden="true" />
                                      <span>RADV-Defensible MEAT Documentation Checklist</span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                                      <div className="neo-well px-2.5 py-1.5">
                                        <span className="font-extrabold text-info">M · Monitor: </span>
                                        <span className="text-soft">{s.meat_criteria.monitor}</span>
                                      </div>
                                      <div className="neo-well px-2.5 py-1.5">
                                        <span className="font-extrabold text-amber">E · Evaluate: </span>
                                        <span className="text-soft">{s.meat_criteria.evaluate}</span>
                                      </div>
                                      <div className="neo-well px-2.5 py-1.5">
                                        <span className="font-extrabold text-emerald">A · Assess: </span>
                                        <span className="text-soft">{s.meat_criteria.assess}</span>
                                      </div>
                                      <div className="neo-well px-2.5 py-1.5">
                                        <span className="font-extrabold text-bright">T · Treat: </span>
                                        <span className="text-soft">{s.meat_criteria.treat}</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Right 5 cols: Real Live Patients to Drill Into */}
                                <div className="lg:col-span-5 neo-surface p-2.5 flex flex-col justify-between space-y-2">
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-amber">
                                        Priority Chart Drill-Down
                                      </span>
                                      <span className="font-data text-[10px] text-ghost">
                                        Top {s.sample_patients.length} of {s.patient_count}
                                      </span>
                                    </div>

                                    {s.sample_patients.length === 0 ? (
                                      <div className="text-xs text-dim py-3 text-center">
                                        No open charts queued for this scenario.
                                      </div>
                                    ) : (
                                      <div className="divide-y divide-edge/15">
                                        {s.sample_patients.map((pt) => (
                                          <div
                                            key={pt.patient_id}
                                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                                          >
                                            <Link
                                              to={`/patients/${pt.patient_id}`}
                                              className="inline-flex items-center gap-1 font-semibold text-bright hover:text-info truncate"
                                            >
                                              <span className="truncate">{pt.patient_name}</span>
                                              <ExternalLink size={10} className="text-ghost shrink-0" aria-hidden="true" />
                                            </Link>
                                            <div className="flex items-center gap-2 shrink-0 font-data text-[10.5px]">
                                              <span className="text-ghost">{pt.current_code}</span>
                                              <span className="text-amber font-bold tabular-nums">
                                                {pt.open_gaps} gaps
                                              </span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  <div className="pt-1.5 border-t border-edge/20 flex items-center justify-between">
                                    <span className="text-[10px] text-dim">
                                      Reconcile unlisted findings in chart
                                    </span>
                                    <Link
                                      to="/population-finder"
                                      className="text-[10.5px] font-semibold text-info hover:underline"
                                    >
                                      Batch Review →
                                    </Link>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Provider Capture Leaderboard & E&M Distribution */}
      {activeTab === 'register' && <ConditionRegisterPanel />}

      {activeTab === 'providers' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
          <section className="xl:col-span-7 neo-surface p-0 overflow-hidden">
            <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BadgeDollarSign size={13} className="text-info" aria-hidden="true" />
                <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                  Risk Adjustment Integrity
                </span>
                <h2 className="text-xs font-bold text-bright">HCC Capture by Provider</h2>
              </div>
              {overall && (
                <span className={`font-data text-sm font-extrabold tabular-nums ${captureClass(overall.capture_pct)}`}>
                  {overall.capture_pct}% Overall
                </span>
              )}
            </div>

            {hccQuery.isError ? (
              <div className="p-4">
                <QueryError what="HCC capture metrics" onRetry={() => void hccQuery.refetch()} />
              </div>
            ) : providers.length === 0 ? (
              <div className="p-8 text-center text-xs text-dim">No provider HCC capture records yet.</div>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    <th className="py-2 pl-3.5 pr-2">Provider</th>
                    <th className="py-2 px-2 w-[150px]">Capture Progress</th>
                    <th className="py-2 px-2 text-right w-[90px]">Coded</th>
                    <th className="py-2 pl-2 pr-3.5 text-right w-[80px]">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {providers.map((p: ProviderCapture) => (
                    <tr
                      key={p.provider_id ?? 'none'}
                      className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
                    >
                      <td className="py-2 pl-3.5 pr-2 text-xs font-semibold text-bright truncate">
                        {p.provider_name?.trim() || 'Unattributed'}
                      </td>
                      <td className="py-2 px-2">
                        <div className="h-2 bg-[var(--bg-well)] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${captureBarBg(p.capture_pct)}`}
                            style={{ width: `${Math.min(100, Math.max(2, p.capture_pct))}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-data text-[11px] text-dim tabular-nums">
                        {p.coded}/{p.evident}
                      </td>
                      <td
                        className={`py-2 pl-2 pr-3.5 text-right font-data text-xs font-extrabold tabular-nums ${captureClass(p.capture_pct)}`}
                      >
                        {p.capture_pct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="xl:col-span-5 neo-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <TrendingUp size={13} className="text-info" aria-hidden="true" />
                <h2 className="text-xs font-bold text-bright">E&amp;M Visit-Level Distribution</h2>
              </div>
              {emOverall && (
                <span className="sig-chip info font-data tabular-nums">
                  {emOverall.pct_level4plus ?? 0}% L4/L5
                </span>
              )}
            </div>

            {emQuery.isError ? (
              <QueryError what="E&M distribution" onRetry={() => void emQuery.refetch()} />
            ) : emOverall ? (
              <div className="space-y-2">
                {emBar(emOverall.level3, emOverall.total, 'bg-dim', '99213 L3')}
                {emBar(emOverall.level4, emOverall.total, 'bg-info', '99214 L4')}
                {emBar(emOverall.level5, emOverall.total, 'bg-amber', '99215 L5')}
              </div>
            ) : (
              <p className="text-xs text-dim">No E&amp;M visit telemetry recorded.</p>
            )}

            {emProviders.length > 0 && (
              <div className="pt-2 border-t border-edge/20">
                <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim mb-1.5">
                  Provider L4/L5 Alignment
                </div>
                <div className="space-y-1 max-h-[260px] overflow-y-auto scrollbar-thin">
                  {emProviders.slice(0, 10).map((ep) => (
                    <div
                      key={ep.provider_id ?? 'none'}
                      className="flex items-center justify-between text-xs py-1 border-b border-edge/10 last:border-0"
                    >
                      <span className="text-soft truncate pr-2">
                        {ep.provider_name?.trim() || 'Unattributed'}
                      </span>
                      <span className="font-data text-[11px] tabular-nums text-bright shrink-0">
                        {ep.pct_level4plus}% <span className="text-ghost">({ep.total})</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: V24 -> V28 Transition Matrix & Raw Missed HCCs */}
      {activeTab === 'v28' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
          {/* Left 7 cols: CMS-HCC V24 -> V28 Model Risk Matrix */}
          <section className="xl:col-span-7 neo-surface p-0 overflow-hidden">
            <div className="px-3.5 py-2 border-b border-edge/25 flex items-center gap-2">
              <ShieldCheck size={13} className="text-amber" aria-hidden="true" />
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-amber">
                Model Transition Risk
              </span>
              <h2 className="text-xs font-bold text-bright">CMS-HCC V24 → V28 Coefficient Shifts</h2>
            </div>

            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    <th className="py-2 pl-3.5 pr-2">Condition Group</th>
                    <th className="py-2 px-2">V24 → V28 Shift</th>
                    <th className="py-2 px-2 text-right w-[74px]">Exposed</th>
                    <th className="py-2 pl-2 pr-3.5 w-[104px] text-right">Impact</th>
                  </tr>
                </thead>
                <tbody>
                  {(vbc?.v28_transitions ?? []).map((t) => (
                    <tr
                      key={t.condition_group}
                      className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75"
                    >
                      <td className="py-2.5 pl-3.5 pr-2">
                        <div className="text-xs font-bold text-bright">{t.condition_group}</div>
                        <div className="text-[10.5px] text-dim mt-0.5">{t.mitigation_action}</div>
                      </td>
                      <td className="py-2.5 px-2 font-data text-[10.5px] text-soft">
                        <div className="text-ghost">{t.v24_hcc}</div>
                        <div className="text-bright font-semibold">{t.v28_hcc}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-data text-xs font-bold tabular-nums text-bright">
                        {t.panel_exposed.toLocaleString()}
                      </td>
                      <td className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap">
                        <span className={`sig-chip text-[9px] ${transitionTone(t.impact_direction)}`}>
                          {t.impact_direction}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Right 5 cols: Raw Missed Opportunities */}
          <section className="xl:col-span-5 neo-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Search size={13} className="text-amber" aria-hidden="true" />
                <h2 className="text-xs font-bold text-bright">Missed Capture Worklist</h2>
              </div>
              <Link to="/population-finder" className="text-[11px] font-semibold text-info hover:underline">
                Reconcile →
              </Link>
            </div>

            {missedQuery.isError ? (
              <QueryError what="missed opportunities" onRetry={() => void missedQuery.refetch()} />
            ) : missed ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="neo-well p-2.5 space-y-1">
                  <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    Lab / Vitals-Evident
                  </div>
                  {(missed.lab_evident ?? []).length === 0 ? (
                    <div className="text-[11px] text-ghost">None pending</div>
                  ) : (
                    (missed.lab_evident ?? []).map((r) => (
                      <div key={r.label} className="flex justify-between gap-2 text-xs py-0.5">
                        <span className="text-dim truncate">{findingLabel(r.label)}</span>
                        <span className="font-data font-bold tabular-nums text-bright">{r.count}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="neo-well p-2.5 space-y-1">
                  <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    Uncoded HCCs ({missed.total_uncoded_hcc ?? 0})
                  </div>
                  {(missed.uncoded_hcc ?? []).length === 0 ? (
                    <div className="text-[11px] text-ghost">None pending</div>
                  ) : (
                    (missed.uncoded_hcc ?? []).slice(0, 10).map((r) => (
                      <div key={r.label} className="flex justify-between gap-2 text-xs py-0.5">
                        <span className="font-data text-dim truncate">{r.label}</span>
                        <span className="font-data font-bold tabular-nums text-bright">{r.count}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
