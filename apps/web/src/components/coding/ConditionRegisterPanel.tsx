// =============================================================================
// Medgnosis Web — 81-Condition Under-Documentation Register & CY2027 Panel Model
// Shared across Coding Suite & Admin Clinical Knowledge Console.
// Shows honest Prospective V28 Revenue side-by-side with NNT x CPI Net Medical
// Cost Impact (including negative impacts) + PubMed citations & OIG/MEAT flags.
// =============================================================================

import { Fragment, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Table2,
} from 'lucide-react';
import { QueryError } from '../QueryError.js';
import {
  useConditionRegister,
  usePanelModel,
  type ConditionRegisterEntry,
} from '../../hooks/useCoding.js';

function usd(v: number | null | undefined, compact = false): string {
  if (v == null || Number.isNaN(v)) return '—';
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (compact) {
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000).toLocaleString()}K`;
  }
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

function tierBadgeClass(tier: ConditionRegisterEntry['detector_tier']): string {
  if (tier === 'A') return 'optimal';
  if (tier === 'B') return 'info';
  if (tier === 'C') return 'caution';
  return 'critical';
}

const TIER_LABEL: Record<ConditionRegisterEntry['detector_tier'], string> = {
  A: 'Tier A · Lab/Vital',
  B: 'Tier B · Med/Link',
  C: 'Tier C · Note NLP',
  D: 'Tier D · Composite',
};

interface ConditionRegisterPanelProps {
  /** When true, fills parent flex height inside the Admin Console. */
  fillViewport?: boolean;
}

export function ConditionRegisterPanel({ fillViewport = false }: ConditionRegisterPanelProps) {
  const [view, setView] = useState<'register' | 'model'>('register');
  const [domain, setDomain] = useState<string>('all');
  const [tier, setTier] = useState<string>('all');
  const [hccOnly, setHccOnly] = useState(false);
  const [oigOnly, setOigOnly] = useState(false);
  const [netSavingOnly, setNetSavingOnly] = useState(false);
  const [q, setQ] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [panelSize, setPanelSize] = useState(10_000);
  const [confirmPct, setConfirmPct] = useState(40);
  const [treatPct, setTreatPct] = useState(50);
  const [useLiveCounts, setUseLiveCounts] = useState(true);

  const registerQuery = useConditionRegister({
    domain,
    tier,
    hccOnly,
    oigOnly,
    netSavingOnly,
    q,
  });

  const modelQuery = usePanelModel({
    panelSize,
    confirmPct: confirmPct / 100,
    treatPct: treatPct / 100,
    useLiveCounts,
  });

  const reg = registerQuery.data?.data;
  const mod = modelQuery.data?.data;

  const containerCls = fillViewport ? 'flex flex-col flex-1 min-h-0 gap-2.5' : 'space-y-3';

  return (
    <div className={containerCls}>
      <div className="neo-surface p-2.5 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
          <span className="font-bold text-bright">CY2027 CMS-HCC V28 Register</span>
          {reg && (
            <>
              <span className="font-data text-dim">
                <strong className="text-bright tabular-nums">{reg.headlines.totalConditions}</strong> conditions
              </span>
              <span className="font-data text-dim">
                <strong className="text-info tabular-nums">{reg.headlines.hccBearingCount}</strong> HCC-bearing
              </span>
              <span className="font-data text-dim">
                <strong className="text-amber tabular-nums">{reg.headlines.costModeledCount}</strong> NNT-modeled
              </span>
              <span className="font-data text-dim">
                <strong className="text-emerald tabular-nums">{reg.headlines.netSavingCount}</strong> net-saving
              </span>
              <span className="font-data text-dim">
                <strong className="text-bright tabular-nums">{usd(reg.assumptions.revenuePerRaf)}</strong> / 1.000 RAF
              </span>
              <span className="sig-chip info text-[9px] uppercase font-bold">
                {reg.source === 'database' ? 'Live EDW' : 'Canonical Seed'}
              </span>
            </>
          )}
        </div>

        <div className="inline-flex items-center rounded-md border border-edge/30 bg-[var(--bg-well)] p-0.5">
          <button
            type="button"
            onClick={() => setView('register')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10.5px] font-semibold transition-colors ${
              view === 'register' ? 'bg-[var(--bg-surface)] text-bright shadow-xs' : 'text-dim hover:text-bright'
            }`}
          >
            <Table2 size={11} aria-hidden="true" />
            <span>Condition Register (81)</span>
          </button>
          <button
            type="button"
            onClick={() => setView('model')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10.5px] font-semibold transition-colors ${
              view === 'model' ? 'bg-[var(--bg-surface)] text-bright shadow-xs' : 'text-dim hover:text-bright'
            }`}
          >
            <SlidersHorizontal size={11} aria-hidden="true" />
            <span>CY2027 Panel Model</span>
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber/30 bg-amber/5 px-3 py-1.5 text-[10.5px] text-dim flex-shrink-0">
        <ShieldAlert size={13} className="text-amber mt-0.5 flex-shrink-0" aria-hidden="true" />
        <span>
          <strong className="text-bright">CY2027 Audit &amp; §3060 Posture:</strong> Every suspect requires{' '}
          <strong className="text-bright">face-to-face or video clinician MEAT documentation</strong> (unlinked chart reviews and audio-only visits excluded). Revenue lift and NNT × CPI medical cost impact are shown side-by-side — negative net impacts are preserved transparently.
        </span>
      </div>

      {view === 'register' ? (
        <div className={fillViewport ? 'flex flex-col flex-1 min-h-0 gap-2' : 'space-y-2.5'}>
          {reg && (
            <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setDomain('all')}
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                  domain === 'all'
                    ? 'bg-[var(--primary-bg)] text-[var(--primary)] border-[var(--primary-border)]'
                    : 'bg-[var(--bg-well)] text-dim border-edge/30 hover:text-bright'
                }`}
              >
                All Domains ({reg.headlines.totalConditions})
              </button>
              {reg.domainSummary.map((d) => (
                <button
                  key={d.domain}
                  type="button"
                  onClick={() => setDomain(domain === d.domain ? 'all' : d.domain)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                    domain === d.domain
                      ? 'bg-[var(--primary-bg)] text-[var(--primary)] border-[var(--primary-border)]'
                      : 'bg-[var(--bg-well)] text-dim border-edge/30 hover:text-bright'
                  }`}
                >
                  {d.domain} ({d.conditions_listed})
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ghost" aria-hidden="true" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search ID, condition, ICD-10, HCC, drug..."
                className="neo-input w-full pl-7 pr-2.5 py-1 text-[11px]"
              />
            </div>

            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className="neo-input py-1 px-2 text-[11px]"
              aria-label="Filter by detector tier"
            >
              <option value="all">All Tiers (A–D)</option>
              <option value="A">Tier A · Lab / Vital</option>
              <option value="B">Tier B · Med / Linkage</option>
              <option value="C">Tier C · Note NLP</option>
              <option value="D">Tier D · Composite</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-[10.5px] text-dim cursor-pointer select-none">
              <input type="checkbox" checked={hccOnly} onChange={(e) => setHccOnly(e.target.checked)} />
              <span>HCC-Only</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[10.5px] text-dim cursor-pointer select-none">
              <input type="checkbox" checked={oigOnly} onChange={(e) => setOigOnly(e.target.checked)} />
              <span>OIG Risk</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[10.5px] text-dim cursor-pointer select-none">
              <input type="checkbox" checked={netSavingOnly} onChange={(e) => setNetSavingOnly(e.target.checked)} />
              <span>Net-Saving</span>
            </label>

            {reg && (
              <span className="ml-auto font-data text-[10.5px] text-ghost tabular-nums">
                Showing {reg.entries.length} of {reg.headlines.totalConditions}
              </span>
            )}
          </div>

          <div className={`neo-surface overflow-hidden ${fillViewport ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
            {registerQuery.isError ? (
              <div className="p-4">
                <QueryError what="the 81-condition register" onRetry={() => void registerQuery.refetch()} />
              </div>
            ) : registerQuery.isLoading ? (
              <div className="p-8 text-center text-xs text-ghost">Loading 81-condition V28 register...</div>
            ) : (
              <div className={`overflow-auto scrollbar-thin ${fillViewport ? 'flex-1 min-h-0' : 'max-h-[620px]'}`}>
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-[var(--bg-surface-elevated)]">
                    <tr className="border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">
                      <th className="py-2 pl-2.5 pr-1 w-[26px]" />
                      <th className="py-2 px-1.5 w-[64px]">ID</th>
                      <th className="py-2 px-2">Condition &amp; Flags</th>
                      <th className="py-2 px-2 w-[90px]">ICD-10</th>
                      <th className="py-2 px-2 w-[82px]">V28 HCC</th>
                      <th className="py-2 px-2 text-right w-[68px]">+RAF</th>
                      <th className="py-2 px-2 text-right w-[86px]">Est. Rev/yr</th>
                      <th className="py-2 px-2 text-right w-[94px]">Net Med/PY</th>
                      <th className="py-2 pl-2 pr-3 w-[124px]">Detector</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reg?.entries ?? []).map((e) => {
                      const isOpen = expandedId === e.condition_id;
                      const netCls =
                        e.net_impact_per_py_usd == null
                          ? 'text-ghost'
                          : e.net_impact_per_py_usd > 0
                            ? 'text-emerald'
                            : 'text-crimson';
                      return (
                        <Fragment key={e.condition_id}>
                          <tr
                            onClick={() => setExpandedId(isOpen ? null : e.condition_id)}
                            className="border-b border-edge/20 hover:bg-[var(--bg-surface-hover)]/75 cursor-pointer transition-colors"
                          >
                            <td className="py-2 pl-2.5 pr-1 text-ghost">
                              {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            </td>
                            <td className="py-2 px-1.5 font-data text-[10.5px] font-bold text-bright whitespace-nowrap">
                              {e.condition_id}
                            </td>
                            <td className="py-2 px-2">
                              <div className="text-[11.5px] font-semibold text-bright leading-snug">
                                {e.condition_name}
                              </div>
                              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                <span className="text-[9.5px] text-ghost">{e.domain}</span>
                                {e.oig_audit_risk && (
                                  <span className="sig-chip critical text-[8.5px] font-extrabold uppercase">
                                    <AlertTriangle size={8} /> OIG Audit Risk
                                  </span>
                                )}
                                {e.requires_pathology_conf && (
                                  <span className="sig-chip caution text-[8.5px] font-extrabold uppercase">
                                    Pathology Req
                                  </span>
                                )}
                                {e.non_mapping_correction && (
                                  <span className="sig-chip info text-[8.5px] font-extrabold uppercase">
                                    Safety Only (No HCC)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-2 font-data text-[10.5px] text-dim whitespace-nowrap">
                              {e.target_icd10.split(' ')[0]}
                            </td>
                            <td className="py-2 px-2 font-data text-[10.5px] text-bright whitespace-nowrap">
                              {e.primary_hcc ? `HCC ${e.primary_hcc}` : <span className="text-ghost">—</span>}
                            </td>
                            <td className="py-2 px-2 text-right font-data text-[10.5px] tabular-nums text-info font-semibold">
                              {e.effective_incremental_raf > 0 ? `+${e.effective_incremental_raf.toFixed(3)}` : '—'}
                            </td>
                            <td className="py-2 px-2 text-right font-data text-[10.5px] tabular-nums font-semibold text-bright">
                              {e.est_annual_revenue_usd > 0 ? usd(e.est_annual_revenue_usd) : '—'}
                            </td>
                            <td className={`py-2 px-2 text-right font-data text-[10.5px] tabular-nums font-bold ${netCls}`}>
                              {usd(e.net_impact_per_py_usd)}
                            </td>
                            <td className="py-2 pl-2 pr-3 whitespace-nowrap">
                              <span className={`sig-chip ${tierBadgeClass(e.detector_tier)} text-[9px] font-bold`}>
                                {TIER_LABEL[e.detector_tier]}
                              </span>
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="bg-[var(--bg-well)]/60 border-b border-edge/30">
                              <td colSpan={9} className="px-5 py-3">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
                                  <div className="space-y-1.5">
                                    <div className="text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">
                                      Suspect Signals &amp; OMOP Pattern
                                    </div>
                                    <p className="text-bright leading-relaxed">{e.suspect_signals}</p>
                                    <p className="text-[10px] font-data text-ghost">{e.omop_pattern}</p>
                                    <p className="text-[10px] text-dim">
                                      <strong className="text-bright">Why missed:</strong> {e.why_missed}
                                    </p>
                                  </div>

                                  <div className="space-y-1.5">
                                    <div className="text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">
                                      Intervention &amp; NNT × CPI Economics
                                    </div>
                                    <p className="text-bright leading-relaxed">{e.intervention}</p>
                                    <p className="text-[10.5px] text-dim leading-relaxed">{e.key_evidence}</p>
                                    {e.nnt != null && (
                                      <div className="font-data text-[10px] text-dim space-y-0.5 pt-1 border-t border-edge/20">
                                        <div>
                                          NNT: <strong className="text-bright">{e.nnt}</strong> over{' '}
                                          <strong className="text-bright">{e.nnt_horizon_years}y</strong> ({e.modeled_outcome})
                                        </div>
                                        <div>
                                          Event cost (2026$): <strong className="text-bright">{usd(e.event_cost_2026_usd)}</strong>{' '}
                                          · Gross avoided/PY: <strong className="text-emerald">{usd(e.gross_avoided_per_py_usd)}</strong>
                                        </div>
                                        <div>
                                          Tx cost/PY: <strong className="text-bright">{usd(e.annual_intervention_cost_usd)}</strong>{' '}
                                          ({e.intervention_cost_basis})
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  <div className="space-y-1.5">
                                    <div className="text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">
                                      Compliance, Hierarchy &amp; PubMed
                                    </div>
                                    {e.hierarchy_notes && (
                                      <p className="text-[10px] text-dim">
                                        <strong className="text-bright">Hierarchy:</strong> {e.hierarchy_notes}
                                      </p>
                                    )}
                                    {e.compliance_caution && (
                                      <p className="text-[10px] text-amber leading-relaxed">{e.compliance_caution}</p>
                                    )}
                                    {e.pmids.length > 0 && (
                                      <div className="flex flex-wrap gap-1.5 pt-1">
                                        <BookOpen size={11} className="text-info mt-0.5" aria-hidden="true" />
                                        {e.pmids.map((pmid) => (
                                          <a
                                            key={pmid}
                                            href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`}
                                            target="_blank"
                                            rel="noreferrer"
                                            onClick={(ev) => ev.stopPropagation()}
                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-edge/30 font-data text-[9.5px] text-info hover:underline"
                                          >
                                            PMID {pmid}
                                            <ExternalLink size={8} aria-hidden="true" />
                                          </a>
                                        ))}
                                      </div>
                                    )}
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
          </div>
        </div>
      ) : (
        <div className={fillViewport ? 'flex flex-col flex-1 min-h-0 gap-2.5' : 'space-y-3'}>
          <div className="neo-surface p-3 flex flex-col gap-3 flex-shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-edge/20">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-semibold text-bright">Suspect Count Source:</span>
                <div className="inline-flex items-center rounded-md border border-edge/30 bg-[var(--bg-well)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setUseLiveCounts(true)}
                    className={`px-2.5 py-0.5 rounded text-[10.5px] font-semibold transition-colors ${
                      useLiveCounts ? 'bg-[var(--bg-surface)] text-emerald shadow-xs' : 'text-dim hover:text-bright'
                    }`}
                  >
                    Live EDW Suspects{mod?.sourceSummary ? ` (${mod.sourceSummary.panelLiveSuspectTotal.toLocaleString()})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseLiveCounts(false)}
                    className={`px-2.5 py-0.5 rounded text-[10.5px] font-semibold transition-colors ${
                      !useLiveCounts ? 'bg-[var(--bg-surface)] text-info shadow-xs' : 'text-dim hover:text-bright'
                    }`}
                  >
                    Benchmark / 10k Scaling
                  </button>
                </div>
              </div>
              <span className="text-[10px] text-ghost">
                {useLiveCounts
                  ? `Strictly using live phm_edw.population_finder_candidate counts (${mod?.sourceSummary?.liveSuspectTotal?.toLocaleString() ?? 0} HCC-bearing suspects; 0 where none detected)`
                  : `Scaling workbook default suspect rates per 10,000 members to ${panelSize.toLocaleString()} panel size`}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="font-semibold text-dim">{useLiveCounts ? 'Panel Denominator (PMPM)' : 'MA / ACO-REACH Panel Size'}</span>
                <span className="font-data font-bold text-bright tabular-nums">{panelSize.toLocaleString()}</span>
              </div>
              <input
                type="range"
                min={1000}
                max={100000}
                step={1000}
                value={panelSize}
                onChange={(e) => setPanelSize(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
            </label>

            <label className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="font-semibold text-dim">Clinician Confirm Rate (MEAT)</span>
                <span className="font-data font-bold text-bright tabular-nums">{confirmPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={90}
                step={5}
                value={confirmPct}
                onChange={(e) => setConfirmPct(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
            </label>

            <label className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="font-semibold text-dim">Guideline Treatment Adoption</span>
                <span className="font-data font-bold text-bright tabular-nums">{treatPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                step={5}
                value={treatPct}
                onChange={(e) => setTreatPct(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
            </label>
            </div>
          </div>

          {mod && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 flex-shrink-0">
              <div className="neo-surface p-2.5">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">Members Captured</div>
                <div className="font-data text-lg font-extrabold text-bright tabular-nums">
                  {Math.round(mod.totals.membersCaptured).toLocaleString()}
                </div>
              </div>
              <div className="neo-surface p-2.5">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">Prospective V28 Rev</div>
                <div className="font-data text-lg font-extrabold text-info tabular-nums">
                  {usd(mod.totals.annualRevenueUsd, true)}
                </div>
                <div className="text-[10px] font-data text-ghost">${mod.totals.revenuePmpmAcrossPanelUsd} PMPM</div>
              </div>
              <div className="neo-surface p-2.5">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">Gross Avoided (CPI)</div>
                <div className="font-data text-lg font-extrabold text-emerald tabular-nums">
                  {usd(mod.totals.grossAvoidedUsd, true)}
                </div>
              </div>
              <div className="neo-surface p-2.5">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">Annual Tx Cost</div>
                <div className="font-data text-lg font-extrabold text-amber tabular-nums">
                  {usd(mod.totals.interventionCostUsd, true)}
                </div>
              </div>
              <div className="neo-surface p-2.5">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">Net Medical Impact</div>
                <div className={`font-data text-lg font-extrabold tabular-nums ${mod.totals.netMedicalImpactUsd >= 0 ? 'text-emerald' : 'text-crimson'}`}>
                  {usd(mod.totals.netMedicalImpactUsd, true)}
                </div>
                <div className="text-[10px] text-ghost">NNT-modeled subset</div>
              </div>
            </div>
          )}

          <div className={`neo-surface overflow-hidden ${fillViewport ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
            <div className={`overflow-auto scrollbar-thin ${fillViewport ? 'flex-1 min-h-0' : 'max-h-[480px]'}`}>
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-[var(--bg-surface-elevated)]">
                  <tr className="border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-dim">
                    <th className="py-2 pl-3 pr-2">ID</th>
                    <th className="py-2 px-2">Condition</th>
                    <th className="py-2 px-2">HCC</th>
                    <th className="py-2 px-2 text-right">Suspects</th>
                    <th className="py-2 px-2 text-right">Captured</th>
                    <th className="py-2 px-2 text-right">V28 Rev/yr</th>
                    <th className="py-2 px-2 text-right">Avoided</th>
                    <th className="py-2 px-2 text-right">Tx Cost</th>
                    <th className="py-2 pl-2 pr-3 text-right">Net Impact</th>
                  </tr>
                </thead>
                <tbody>
                  {(mod?.rows ?? []).map((r) => (
                    <tr key={r.condition_id} className="border-b border-edge/20 hover:bg-[var(--bg-surface-hover)]/70">
                      <td className="py-1.5 pl-3 pr-2 font-data text-[10.5px] font-bold text-bright">{r.condition_id}</td>
                      <td className="py-1.5 px-2 text-[11px] text-bright">
                        {r.condition_name}
                        {r.oig_audit_risk && (
                          <span className="ml-1.5 sig-chip critical text-[8px] font-bold uppercase">OIG</span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 font-data text-[10.5px] text-dim">{r.primary_hcc ?? '—'}</td>
                      <td className="py-1.5 px-2 text-right font-data text-[10.5px] tabular-nums text-dim whitespace-nowrap">
                        {r.suspect_count}
                        <span className={`ml-1 text-[8px] font-bold uppercase ${r.suspect_source === 'live_edw' ? 'text-emerald' : 'text-ghost'}`}>
                          {r.suspect_source === 'live_edw' ? 'EDW' : 'est'}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right font-data text-[10.5px] tabular-nums text-bright">{r.members_captured}</td>
                      <td className="py-1.5 px-2 text-right font-data text-[10.5px] tabular-nums font-semibold text-info">
                        {usd(r.annual_revenue_usd)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-data text-[10.5px] tabular-nums text-emerald">
                        {r.cost_modeled ? usd(r.gross_avoided_usd) : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-right font-data text-[10.5px] tabular-nums text-amber">
                        {r.cost_modeled ? usd(r.intervention_cost_usd) : '—'}
                      </td>
                      <td className={`py-1.5 pl-2 pr-3 text-right font-data text-[10.5px] tabular-nums font-bold ${!r.cost_modeled ? 'text-ghost' : r.net_medical_impact_usd >= 0 ? 'text-emerald' : 'text-crimson'}`}>
                        {r.cost_modeled ? usd(r.net_medical_impact_usd) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {mod && (
            <p className="text-[10px] text-ghost flex-shrink-0">{mod.complianceNote}</p>
          )}
        </div>
      )}
    </div>
  );
}
