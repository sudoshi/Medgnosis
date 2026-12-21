// =============================================================================
// Medgnosis × Aetheris — Tier 1 Panel Command Cockpit (/dashboard)
// Ultra-slim single-row telemetry on Command; collapsing 44px context bar on
// all 6 sub-views; zero instructional prose; live hover cross-filtering.
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useAuthStore } from '../../stores/auth.js';
import { useCockpitStore, type PanelSectionId } from '../../stores/cockpit.js';
import { usePanelCommand } from '../../hooks/useCockpit.js';
import { getGreeting } from '../../utils/time.js';
import { QueryError } from '../../components/QueryError.js';
import { LeverageMatrixSVG } from '../../components/cockpit/viz/LeverageMatrixSVG.js';
import { PanelDelegationDrawer } from './PanelDelegationDrawer.js';
import { ModeledChip } from '../../components/cockpit/ModeledChip.js';
import {
  CarePillarsSection,
  ChartTruthSection,
  SafetyHazardsSection,
  TeamDelegationSection,
  TodaysHuddleSection,
  ValueBasedVbcSection,
} from './PanelSections.js';

const SUBVIEW_META: Record<Exclude<PanelSectionId, 'pop-command'>, { eyebrow: string; title: string }> = {
  'pop-safety': { eyebrow: 'SAFETY', title: 'Active Safety Hazards' },
  'pop-huddle': { eyebrow: 'HUDDLE', title: "Today's Pre-Visit Queue" },
  'pop-deob': { eyebrow: 'DE-OBFUSCATION', title: 'Chart Truth vs. Clinical Reality' },
  'pop-prevention': { eyebrow: 'CARE PILLARS', title: 'Dual-Ring Coverage Radar' },
  'pop-outreach': { eyebrow: 'DELEGATION', title: 'Care-Team Standing Protocols' },
  'pop-vbc': { eyebrow: 'VALUE-BASED', title: 'Stars, HCC & E&M Capture' },
};

export function PanelCommandPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const {
    panelSection,
    setPanelSection,
    cadence,
    setCadence,
    stagedProtocols,
    setActivePatient,
    updateBadges,
  } = useCockpitStore();

  const { data, isLoading, isError, refetch } = usePanelCommand();
  const panel = data?.data;

  const [hoveredHarmId, setHoveredHarmId] = useState<string | null>(null);
  const [pinnedHarmId, setPinnedHarmId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const activeHarmLens = hoveredHarmId ?? pinnedHarmId;

  // Deterministic live client-side simulation overlay matching backend math
  const sim = useMemo(() => {
    if (!panel) {
      return {
        hasSim: false,
        eventsAverted: 0,
        remainingEvents: 0,
        projectedStars: 0,
        projectedTruthPct: 0,
        remainingHarms: 0,
        harmsCleared: 0,
        effortMinutes: 0,
        clearedHarmIds: new Set<string>(),
        huddleBrief: '',
      };
    }
    const chosen = panel.batchProtocols.filter((p) => stagedProtocols.includes(p.id));
    const hasSim = chosen.length > 0;
    const eventsAverted = chosen.reduce((s, p) => s + p.eventsAverted, 0);
    const starsBoost = chosen.reduce((s, p) => s + p.starsBoost, 0);
    const harmsCleared = chosen.reduce((s, p) => s + p.harmsCleared, 0);
    const unlistedClosed = chosen.reduce((s, p) => s + p.unlistedClosed, 0);
    const effortMinutes = chosen.reduce((s, p) => s + p.effortMinutes, 0);
    const clearedHarmIds = new Set(chosen.flatMap((p) => p.harmClusterIds));

    const projectedStars = Math.min(5.0, panel.kpis.currentStars + starsBoost);
    const truthBoost =
      panel.kpis.totalUnlistedDx > 0
        ? (unlistedClosed / panel.kpis.totalUnlistedDx) * 34
        : 0;
    const projectedTruthPct = Math.min(96.5, panel.kpis.chartTruthPct + truthBoost);
    const remainingEvents = Math.max(0, panel.kpis.modifiableEvents10Yr - eventsAverted);
    const remainingHarms = Math.max(0, panel.kpis.openHarmsCount - harmsCleared);

    const topUrgent = panel.leverageNodes.slice(0, 4);
    const huddleBrief = [
      `MORNING HUDDLE CLINICAL ACTION BRIEF — Dr. ${user?.last_name ?? panel.provider.name}`,
      `Panel: ${panel.provider.panelSize.toLocaleString()} adults · Projected Quality Stars: ${panel.kpis.currentStars.toFixed(1)}★ → ${projectedStars.toFixed(1)}★`,
      '',
      'Top High-Leverage Patients:',
      ...topUrgent.map(
        (n) => `• ${n.name} (${n.ageSex}, LEV ${n.leverageScore}) — ${n.headline}`,
      ),
      '',
      chosen.length > 0
        ? `Staged Care-Team Standing Protocols (${chosen.length} · ~${effortMinutes}m total effort):`
        : 'No batch standing protocols staged yet.',
      ...chosen.map(
        (p) => `• [${p.ownerRole}] ${p.title} (${p.patientCount} pts · -${p.eventsAverted} 10Y events)`,
      ),
    ].join('\n');

    return {
      hasSim,
      eventsAverted,
      remainingEvents,
      projectedStars,
      projectedTruthPct,
      remainingHarms,
      harmsCleared,
      effortMinutes,
      clearedHarmIds,
      huddleBrief,
    };
  }, [panel, stagedProtocols, user?.last_name]);

  // Sync live badge counts into the Priority Left Navigation Rail
  useEffect(() => {
    if (!panel) return;
    updateBadges({
      openHarms: sim.remainingHarms,
      todayHighLeverage: panel.provider.todayHighLeverage,
      todayTotal: panel.provider.todayScheduledTotal,
      unlistedPanelCount: panel.kpis.totalUnlistedDx,
      specificCoveragePct: panel.kpis.specificCoveragePct,
      activeProtocolCount: panel.batchProtocols.length,
      projectedStars: sim.projectedStars,
    });
  }, [panel, sim.remainingHarms, sim.projectedStars, updateBadges]);

  const handleDrillDown = (patientId: string) => {
    const node = panel?.leverageNodes.find((n) => n.patientId === patientId);
    setActivePatient(patientId, node ? `${node.name} (${node.ageSex})` : null);
    navigate(`/patients/${encodeURIComponent(patientId)}`);
  };

  const greeting = getGreeting();
  const clinicianHeading = user ? `${greeting}, Dr. ${user.last_name}` : `${greeting}, Clinician`;

  // Filter matching patient nodes by cadence + hovered/pinned Harm Cluster lens
  const filteredNodes = useMemo(() => {
    if (!panel) return [];
    return panel.leverageNodes.filter((n) => {
      if (cadence === 'today' && n.cadence !== 'today') return false;
      if (cadence === 'async' && n.cadence === 'today') return false;
      if (activeHarmLens && !n.harmClusterIds.includes(activeHarmLens)) return false;
      return true;
    });
  }, [panel, cadence, activeHarmLens]);

  const matchingIds = useMemo(
    () => new Set(filteredNodes.map((n) => n.patientId)),
    [filteredNodes],
  );

  // Active preview node for the Matrix hover card (defaults to top matching patient)
  const activePreviewNode = useMemo(() => {
    if (!panel) return null;
    if (hoveredNodeId) {
      const found = panel.leverageNodes.find((n) => n.patientId === hoveredNodeId);
      if (found) return found;
    }
    return filteredNodes[0] ?? panel.leverageNodes[0] ?? null;
  }, [panel, hoveredNodeId, filteredNodes]);

  const activeHarmClusterObj = panel?.harmClusters.find((c) => c.id === activeHarmLens) ?? null;
  const isCommandView = panelSection === 'pop-command';
  const subMeta = !isCommandView ? SUBVIEW_META[panelSection] : null;

  return (
    <div
      className={[
        'flex flex-col gap-2',
        isCommandView ? 'xl:h-full xl:min-h-0' : 'min-h-full pb-2',
      ].join(' ')}
    >
      {/* ══════════════════════════════════════════════════════════════════
          ADAPTIVE HEADER:
          - Command view: Ultra-slim single-band Panel Telemetry Strip (~54px)
          - All 6 Sub-Views: Collapsed 44px Section Context Bar
          ══════════════════════════════════════════════════════════════════ */}
      {isCommandView ? (
        <header
          className="neo-surface px-3 py-2 flex items-center justify-between gap-3 flex-wrap flex-shrink-0"
          aria-label="Population Panel Overview and Executive KPIs"
        >
          <div className="flex items-center gap-3 flex-wrap min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="text-[15.5px] font-bold tracking-[-0.02em] text-bright leading-tight whitespace-nowrap">
                {clinicianHeading}
              </h1>
              {panel && (
                <span className="text-[11px] font-data text-dim tabular-nums whitespace-nowrap">
                  {panel.provider.panelSize.toLocaleString()} adults
                </span>
              )}
              {panel && (
                <span
                  className="text-[10px] font-data text-ghost tabular-nums whitespace-nowrap"
                  title="Harms, chart truth and the leverage matrix are computed over this evaluated sample, not the whole panel."
                >
                  · {panel.sample.evaluatedPatients} evaluated
                </span>
              )}
            </div>

            {/* Compact Segmented Cadence Filter */}
            <div className="tier-switcher" role="group" aria-label="Panel cadence filter">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'today', label: `Today ${panel ? panel.leverageNodes.filter((n) => n.cadence === 'today').length : '—'}` },
                  { key: 'async', label: `Async ${panel ? panel.leverageNodes.filter((n) => n.cadence !== 'today').length : '—'}` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCadence(opt.key)}
                  className={['tier-tab text-[10.5px] py-0.5 px-2.5', cadence === opt.key ? 'is-active' : ''].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4 Ultra-Slim Inline Telemetry Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div
              className="neo-well px-2.5 py-1 flex items-center gap-2"
              title="Preventable 10-year CVD, renal & early cancer events"
            >
              <span className={`beacon ${sim.hasSim ? 'optimal' : 'critical'}`} />
              <span className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">
                10Y Events
              </span>
              <ModeledChip />
              <span
                className={`font-data text-[13.5px] font-extrabold tabular-nums ${
                  sim.hasSim ? 'text-emerald' : 'text-crimson'
                }`}
              >
                {panel
                  ? sim.hasSim
                    ? `-${sim.eventsAverted.toFixed(1)}`
                    : sim.remainingEvents.toFixed(1)
                  : '—'}
              </span>
            </div>

            <div
              className="neo-well px-2.5 py-1 flex items-center gap-2"
              title={
                panel
                  ? `${panel.kpis.totalUnlistedDx} unlisted conditions in ${panel.sample.evaluatedPatients} evaluated patients · +${panel.kpis.rafDelta.toFixed(2)} RAF (modeled)`
                  : 'Chart Truth Index'
              }
            >
              <span className={`beacon ${sim.projectedTruthPct >= 75 ? 'optimal' : 'caution'}`} />
              <span className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">
                Chart Truth
              </span>
              <span
                className={`font-data text-[13.5px] font-extrabold tabular-nums ${
                  sim.hasSim && sim.projectedTruthPct > 72 ? 'text-emerald' : 'text-amber'
                }`}
              >
                {panel ? `${sim.projectedTruthPct.toFixed(1)}%` : '—'}
              </span>
            </div>

            <div
              className="neo-well px-2.5 py-1 flex items-center gap-2"
              title="Active iatrogenic safety hazards across 4 live clusters"
            >
              <span
                className={`beacon ${sim.remainingHarms > 0 ? 'critical pulse' : 'optimal'}`}
              />
              <span className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">
                Harms
              </span>
              <span
                className={`font-data text-[13.5px] font-extrabold tabular-nums ${
                  sim.remainingHarms > 0 ? 'text-crimson' : 'text-emerald'
                }`}
              >
                {panel ? sim.remainingHarms : '—'}
              </span>
            </div>

            <div
              className="neo-well px-2.5 py-1 flex items-center gap-2"
              title={
                panel
                  ? `General ${panel.kpis.generalCoveragePct}% · Chronic Pillars ${panel.kpis.specificCoveragePct}%`
                  : 'CMS Quality Stars'
              }
            >
              <span className={`beacon ${sim.projectedStars >= 4.4 ? 'optimal' : 'info'}`} />
              <span className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-dim">
                Stars
              </span>
              <ModeledChip />
              <span
                className={`font-data text-[13.5px] font-extrabold tabular-nums ${
                  sim.hasSim && sim.projectedStars >= 4.3 ? 'text-emerald' : 'text-info'
                }`}
              >
                {panel ? `${sim.projectedStars.toFixed(1)}★` : '—'}
              </span>
            </div>
          </div>
        </header>
      ) : (
        <header
          className="context-bar-44 flex-wrap"
          aria-label="Panel Section Context Bar"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setPanelSection('pop-command')}
              className="neo-btn py-0.5 px-2 text-[10.5px]"
              title="Back to Command Overview"
            >
              <ArrowLeft size={11} aria-hidden="true" />
              <span>Command</span>
            </button>
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info whitespace-nowrap">
                {subMeta?.eyebrow}
              </span>
              <h1 className="text-[14px] font-bold tracking-[-0.015em] text-bright truncate">
                {subMeta?.title}
              </h1>
            </div>
          </div>

          {panel && (
            <div className="flex items-center gap-1.5 flex-wrap font-data text-[10.5px] tabular-nums">
              <span className="sig-chip critical">Harms {sim.remainingHarms}</span>
              <span className="sig-chip caution">Unlisted {panel.kpis.totalUnlistedDx}</span>
              <span className="sig-chip info">{sim.projectedStars.toFixed(1)}★</span>
            </div>
          )}
        </header>
      )}

      {/* Error / Loading States */}
      {isError && (
        <QueryError what="Panel Command clinical telemetry" onRetry={() => void refetch()} />
      )}

      {isLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-7 neo-surface p-3.5 space-y-2.5">
            <div className="skeleton h-5 w-1/3" />
            <div className="skeleton h-[380px] w-full" />
          </div>
          <div className="lg:col-span-5 neo-surface p-3.5 space-y-2">
            <div className="skeleton h-5 w-1/2" />
            <div className="skeleton h-14 w-full" />
            <div className="skeleton h-14 w-full" />
            <div className="skeleton h-14 w-full" />
            <div className="skeleton h-14 w-full" />
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          FOCUSED PRIORITY SECTION CANVAS (Selected via Left Navigation Rail)
          ══════════════════════════════════════════════════════════════════ */}
      {panel && (
        <>
          {panelSection === 'pop-command' && (
            <div className="flex flex-col gap-2 flex-1 min-h-0">
              {/* Compact 2-Line Luminous Harm Cluster Strip */}
              <section
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 flex-shrink-0"
                aria-label="Active Safety Clusters"
              >
                {panel.harmClusters.map((c) => {
                  const isActive = activeHarmLens === c.id;
                  const isCleared = sim.clearedHarmIds.has(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onMouseEnter={() => setHoveredHarmId(c.id)}
                      onMouseLeave={() => setHoveredHarmId(null)}
                      onClick={() => setPinnedHarmId((cur) => (cur === c.id ? null : c.id))}
                      title={`${c.title} — ${c.summary}`}
                      className={[
                        'harm-card py-2 px-3',
                        c.tone === 'caution' ? 'tone-caution' : '',
                        isCleared ? 'is-cleared' : '',
                        isActive ? 'is-lens-active' : '',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`sig-chip ${isCleared ? 'optimal' : c.tone} text-[8.8px] py-[1px] px-[6px]`}
                          >
                            {isCleared ? '✓ MITIGATED' : '⚠ HARM'}
                          </span>
                          <span className="text-[9.5px] font-data text-dim truncate">
                            {c.owner}
                          </span>
                        </div>
                        <span
                          className={`font-data text-[14px] font-extrabold tabular-nums flex-shrink-0 ${
                            isCleared
                              ? 'text-emerald'
                              : c.tone === 'caution'
                                ? 'text-amber'
                                : 'text-crimson'
                          }`}
                        >
                          {isCleared ? '0' : c.count} pts
                        </span>
                      </div>
                      <div className="text-[11.5px] font-bold text-bright leading-tight truncate">
                        {c.title}
                      </div>
                    </button>
                  );
                })}
              </section>

              {/* 2-Column Command Stage: Leverage Matrix (Left) + Ranked Queue (Right) */}
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)] gap-2 items-stretch flex-1 min-h-0">
                <section
                  className="neo-surface p-3 flex flex-col gap-2 min-h-[390px] xl:min-h-0"
                  aria-label="Actionable Clinical Leverage Matrix"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="beacon critical" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
                          Velocity × Modifiable Impact
                        </div>
                        <h2 className="text-[13px] font-bold text-bright leading-tight">
                          Actionable Clinical Leverage Matrix
                        </h2>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {activeHarmClusterObj && (
                        <span className="sig-chip info font-data text-[9.5px]">
                          {activeHarmClusterObj.shortTitle} ({filteredNodes.length})
                          {pinnedHarmId && (
                            <button
                              type="button"
                              onClick={() => setPinnedHarmId(null)}
                              className="ml-1 font-extrabold hover:text-bright"
                              aria-label="Clear filter"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      )}
                      <span className="sig-chip info font-data text-[9px] hidden sm:inline-flex">
                        ◯ Drill-Down
                      </span>
                      <span className="sig-chip critical font-data text-[9px] hidden sm:inline-flex">
                        ● Harm
                      </span>
                      <button
                        type="button"
                        onClick={() => void refetch()}
                        className="neo-btn p-1.5"
                        title={`Refresh telemetry (${panel.sweepLatencyMs} ms)`}
                        aria-label="Refresh panel telemetry"
                      >
                        <RefreshCw size={11} />
                      </button>
                    </div>
                  </div>

                  {/* Collision-Free Scatter Plot */}
                  <div className="flex-1 min-h-[270px] xl:min-h-0 flex items-stretch overflow-hidden">
                    <LeverageMatrixSVG
                      nodes={panel.leverageNodes}
                      matchingIds={matchingIds}
                      hoveredId={activePreviewNode?.patientId ?? null}
                      clearedHarmIds={sim.clearedHarmIds}
                      onHoverNode={setHoveredNodeId}
                      onSelectNode={handleDrillDown}
                    />
                  </div>

                  {/* Persistent Hover Telemetry Preview Strip */}
                  <div className="neo-well matrix-hover-card py-2 px-3 min-h-[48px] flex-shrink-0">
                    {activePreviewNode ? (
                      <>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`beacon ${
                                activePreviewNode.safetyHazardCount > 0 ? 'critical' : 'info'
                              }`}
                            />
                            <span className="text-[12px] font-bold text-bright">
                              {activePreviewNode.name} ({activePreviewNode.ageSex})
                            </span>
                            <span
                              className={`sig-chip font-data text-[8.8px] py-[1px] px-[6px] ${
                                activePreviewNode.cadence === 'today' ? 'info' : 'caution'
                              }`}
                            >
                              {activePreviewNode.visitLabel}
                            </span>
                            <span
                              className={`sig-chip font-data text-[8.8px] py-[1px] px-[6px] ${
                                activePreviewNode.leverageScore >= 75
                                  ? 'critical'
                                  : activePreviewNode.leverageScore >= 50
                                    ? 'caution'
                                    : 'info'
                              }`}
                            >
                              LEV {activePreviewNode.leverageScore}
                            </span>
                            {activePreviewNode.velocityTag && (
                              <span className="font-data text-[9.8px] text-dim hidden md:inline">
                                {activePreviewNode.velocityTag}
                              </span>
                            )}
                          </div>
                          <p className="text-[10.8px] text-dim leading-tight truncate">
                            {activePreviewNode.headline}
                            {activePreviewNode.nextAction
                              ? ` · Next: ${activePreviewNode.nextAction}`
                              : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDrillDown(activePreviewNode.patientId)}
                          className="neo-btn neo-btn-optimal text-[10.5px] py-1 px-2.5 flex-shrink-0"
                        >
                          Open Cockpit →
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-dim">
                        No patients match active filter.
                      </span>
                    )}
                  </div>
                </section>

                {/* Ranked Actionable Patient Queue */}
                <section
                  className="neo-surface p-3 flex flex-col gap-2 min-h-[390px] xl:min-h-0"
                  aria-label="Ranked Actionable Patient Queue"
                >
                  <div className="flex items-center justify-between gap-2 flex-shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="beacon caution" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-amber">
                          Clinical Leverage (L_p)
                        </div>
                        <h2 className="text-[13px] font-bold text-bright leading-tight">
                          Most Immediately Actionable
                        </h2>
                      </div>
                    </div>
                    <span className="sig-chip info font-data tabular-nums text-[9.5px]">
                      {filteredNodes.length}
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col gap-1.5 max-h-[460px] xl:max-h-none xl:min-h-0 overflow-y-auto pr-1 scrollbar-thin">
                    {filteredNodes.length === 0 && (
                      <div className="neo-well p-5 text-center text-xs text-dim">
                        No matching patients in current filter.
                      </div>
                    )}

                    {filteredNodes.map((pt) => {
                      const isHov = activePreviewNode?.patientId === pt.patientId;
                      const levColorClass =
                        pt.leverageScore >= 75
                          ? 'text-crimson'
                          : pt.leverageScore >= 50
                            ? 'text-amber'
                            : 'text-info';

                      return (
                        <article
                          key={pt.patientId}
                          onMouseEnter={() => setHoveredNodeId(pt.patientId)}
                          onClick={() => handleDrillDown(pt.patientId)}
                          className={[
                            'queue-row py-2 px-2.5',
                            pt.isArchetype || pt.safetyHazardCount > 0 ? 'has-drilldown' : '',
                            isHov ? 'is-hovered' : '',
                          ].join(' ')}
                        >
                          <div
                            className="leverage-dial"
                            title={`Leverage ${pt.leverageScore} (Modifiable ${pt.modifiableScore} · Velocity ${pt.velocityScore})`}
                          >
                            <span className={`lv-num ${levColorClass}`}>
                              {pt.leverageScore}
                            </span>
                            <span className="lv-lbl">LEV</span>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[12px] font-bold text-bright truncate">
                                {pt.name}
                              </span>
                              <span className="font-data text-[10px] text-dim">
                                {pt.ageSex}
                              </span>
                              <span
                                className={`sig-chip font-data text-[8.5px] py-[1px] px-[5px] ${
                                  pt.cadence === 'today' ? 'info' : 'caution'
                                }`}
                              >
                                {pt.visitLabel}
                              </span>
                              {pt.unlistedCount > 0 && (
                                <span className="sig-chip critical font-data text-[8.5px] py-[1px] px-[5px]">
                                  +{pt.unlistedCount} Unlisted
                                </span>
                              )}
                            </div>

                            <div className="text-[10.8px] text-dim leading-snug mt-0.5 truncate">
                              {pt.headline}
                            </div>

                            <div className="font-data text-[9.8px] text-info mt-0.5 truncate">
                              Next: {pt.nextAction ?? `KDIGO ${pt.kdigoCode} · CVD est. ${pt.prevent10Yr == null ? 'n/a' : `${pt.prevent10Yr}%`}`}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDrillDown(pt.patientId);
                              }}
                              className={[
                                'neo-btn text-[10px] py-0.5 px-2.5',
                                pt.isArchetype ? 'neo-btn-optimal' : '',
                              ].join(' ')}
                            >
                              {pt.isArchetype ? 'Drill Down →' : 'Open →'}
                            </button>
                            <span className="font-data text-[8.8px] text-ghost max-w-[90px] truncate">
                              {pt.owner ?? `KDIGO ${pt.kdigoCode}`}
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          )}

          {panelSection === 'pop-safety' && (
            <SafetyHazardsSection panel={panel} onDrillDown={handleDrillDown} />
          )}

          {panelSection === 'pop-huddle' && (
            <TodaysHuddleSection panel={panel} onDrillDown={handleDrillDown} />
          )}

          {panelSection === 'pop-deob' && (
            <ChartTruthSection panel={panel} onDrillDown={handleDrillDown} />
          )}

          {panelSection === 'pop-prevention' && (
            <CarePillarsSection
              panel={panel}
              starsValue={sim.projectedStars}
              isSimulated={sim.hasSim}
            />
          )}

          {panelSection === 'pop-outreach' && (
            <TeamDelegationSection panel={panel} onDrillDown={handleDrillDown} />
          )}

          {panelSection === 'pop-vbc' && (
            <ValueBasedVbcSection panel={panel} projectedStars={sim.projectedStars} />
          )}

          {/* Persistent Care-Team Staging Dock & Clinician-First Delegation Drawer */}
          <PanelDelegationDrawer
            panel={panel}
            huddleBrief={sim.huddleBrief}
            eventsAverted={sim.eventsAverted}
            projectedStars={sim.projectedStars}
            totalEffortMinutes={sim.effortMinutes}
            harmsCleared={sim.harmsCleared}
          />
        </>
      )}
    </div>
  );
}
