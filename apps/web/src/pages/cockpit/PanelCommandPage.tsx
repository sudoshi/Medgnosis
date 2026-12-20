// =============================================================================
// Medgnosis × Aetheris — Tier 1 Panel Command Cockpit (/dashboard)
// Priority-ordered Population Command rolling up single-patient de-obfuscation
// across the attributed primary care panel with zero-click hover cross-filtering
// and 1-click drill-down into Tier 2 Patient Organ-Synthesis Cockpits.
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useAuthStore } from '../../stores/auth.js';
import { useCockpitStore } from '../../stores/cockpit.js';
import { usePanelCommand } from '../../hooks/useCockpit.js';
import { getGreeting } from '../../utils/time.js';
import { QueryError } from '../../components/QueryError.js';
import { LeverageMatrixSVG } from '../../components/cockpit/viz/LeverageMatrixSVG.js';
import { PanelDelegationDrawer } from './PanelDelegationDrawer.js';
import {
  CarePillarsSection,
  ChartTruthSection,
  SafetyHazardsSection,
  TeamDelegationSection,
  TodaysHuddleSection,
  ValueBasedVbcSection,
} from './PanelSections.js';

export function PanelCommandPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const {
    panelSection,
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
        : 'No batch standing protocols staged yet — select protocols or click Apply Optimal Bundle.',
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

  const archetypes = useMemo(
    () => (panel?.leverageNodes ?? []).filter((n) => n.isArchetype),
    [panel],
  );

  // Active preview node for the Matrix hover card (defaults cleanly to top matching patient)
  const activePreviewNode = useMemo(() => {
    if (!panel) return null;
    if (hoveredNodeId) {
      const found = panel.leverageNodes.find((n) => n.patientId === hoveredNodeId);
      if (found) return found;
    }
    return filteredNodes[0] ?? panel.leverageNodes[0] ?? null;
  }, [panel, hoveredNodeId, filteredNodes]);

  const activeHarmClusterObj = panel?.harmClusters.find((c) => c.id === activeHarmLens) ?? null;

  const isViewportFitCommand = panelSection === 'pop-command';

  return (
    <div
      className={[
        'flex flex-col gap-2.5',
        isViewportFitCommand ? 'xl:h-full xl:min-h-0' : 'min-h-full pb-2',
      ].join(' ')}
    >
      {/* ══════════════════════════════════════════════════════════════════
          PERSISTENT EXECUTIVE PANEL HEADER & 4-CARD KPI STRIP (Aetheris)
          ══════════════════════════════════════════════════════════════════ */}
      <header
        className="neo-surface px-3.5 py-2.5 grid grid-cols-1 xl:grid-cols-[minmax(300px,1fr)_minmax(540px,2.15fr)] gap-3 items-center flex-shrink-0"
        aria-label="Population Panel Overview and Executive KPIs"
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-[9.5px] font-extrabold tracking-[0.1em] uppercase text-info">
            <span className="beacon info pulse" aria-hidden="true" />
            <span className="truncate">
              {panel?.provider.scopeLabel ?? 'PRIMARY CARE PANEL · VALUE-BASED CARE'}
            </span>
          </div>

          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h1 className="text-[16.5px] font-bold tracking-[-0.02em] text-bright leading-tight">
              {clinicianHeading}
            </h1>
            {panel && (
              <span className="text-[11.5px] font-data text-dim tabular-nums">
                {panel.provider.panelSize.toLocaleString()} Active Adults
              </span>
            )}
          </div>

          {/* Row 1: Cadence Toggle · Row 2: 4 Golden Archetype Quick-Jump Pills */}
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            {(
              [
                { key: 'all', label: 'All Panel' },
                {
                  key: 'today',
                  label: `Today · ${panel?.provider.todayScheduledTotal ?? 18}`,
                },
                {
                  key: 'async',
                  label: `Async · ${panel?.provider.asyncDeteriorators ?? 42}`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCadence(opt.key)}
                className={[
                  'neo-btn text-[10px] py-0.5 px-2.5',
                  cadence === opt.key ? 'is-active' : '',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {archetypes.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              {archetypes.map((a) => (
                <button
                  key={a.patientId}
                  type="button"
                  onClick={() => handleDrillDown(a.patientId)}
                  className="archetype-pill"
                  title={`Open ${a.name} (${a.ageSex}) Organ Cockpit — ${a.headline}`}
                >
                  <span
                    className={`beacon ${a.safetyHazardCount > 0 ? 'critical' : 'info'}`}
                    aria-hidden="true"
                  />
                  <span>{a.name.split(' ')[0]}</span>
                  <span className="font-data text-[9.5px] text-dim">{a.ageSex}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 4 Tactile Neomorphic KPI Wells */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="neo-well pop-kpi-card">
            <div className="pop-kpi-lbl">
              <span>Modifiable 10Y Events</span>
              <span className={`beacon ${sim.hasSim ? 'optimal' : 'critical'}`} />
            </div>
            <div
              className={`pop-kpi-val ${sim.hasSim ? 'text-emerald' : 'text-crimson'}`}
            >
              <span>
                {panel
                  ? sim.hasSim
                    ? `-${sim.eventsAverted.toFixed(1)}`
                    : sim.remainingEvents.toFixed(1)
                  : '—'}
              </span>
              <span className="text-[10px] font-semibold text-dim">
                {sim.hasSim ? 'averted' : 'preventable'}
              </span>
            </div>
            <div className="pop-kpi-sub font-data truncate">
              {sim.hasSim
                ? `${sim.remainingEvents.toFixed(1)} residual · ${sim.effortMinutes}m team`
                : 'CVD · Renal · Early Cancer'}
            </div>
          </div>

          <div className="neo-well pop-kpi-card">
            <div className="pop-kpi-lbl">
              <span>Chart Truth Index</span>
              <span className={`beacon ${sim.projectedTruthPct >= 75 ? 'optimal' : 'caution'}`} />
            </div>
            <div
              className={`pop-kpi-val ${sim.hasSim && sim.projectedTruthPct > 72 ? 'text-emerald' : 'text-amber'}`}
            >
              <span>{panel ? `${sim.projectedTruthPct.toFixed(1)}%` : '—'}</span>
            </div>
            <div className="pop-kpi-sub font-data truncate">
              {panel
                ? `${panel.kpis.totalUnlistedDx} unlisted dx · +${panel.kpis.rafDelta.toFixed(2)} RAF`
                : 'Unlisted chronic conditions'}
            </div>
          </div>

          <div className="neo-well pop-kpi-card">
            <div className="pop-kpi-lbl">
              <span>Active Safety Harms</span>
              <span
                className={`beacon ${sim.remainingHarms > 0 ? 'critical pulse' : 'optimal'}`}
              />
            </div>
            <div
              className={`pop-kpi-val ${sim.remainingHarms > 0 ? 'text-crimson' : 'text-emerald'}`}
            >
              <span>{panel ? sim.remainingHarms : '—'}</span>
              {panel && (
                <span className="text-[10px] font-semibold text-dim">
                  / {panel.kpis.openHarmsCount} pts
                </span>
              )}
            </div>
            <div className="pop-kpi-sub truncate">
              {sim.remainingHarms === 0
                ? 'All 4 harm clusters mitigated'
                : '4 live clusters · Top priority'}
            </div>
          </div>

          <div className="neo-well pop-kpi-card">
            <div className="pop-kpi-lbl">
              <span>Quality Stars · Pillars</span>
              <span className={`beacon ${sim.projectedStars >= 4.4 ? 'optimal' : 'info'}`} />
            </div>
            <div
              className={`pop-kpi-val ${sim.hasSim && sim.projectedStars >= 4.3 ? 'text-emerald' : 'text-info'}`}
            >
              <span>{panel ? `${sim.projectedStars.toFixed(1)}★` : '—'}</span>
            </div>
            <div className="pop-kpi-sub font-data truncate">
              {panel
                ? `Gen ${panel.kpis.generalCoveragePct}% · Pillars ${panel.kpis.specificCoveragePct}%`
                : 'USPSTF Outer / Chronic Inner'}
            </div>
          </div>
        </div>
      </header>

      {/* Error / Loading States (Never silently empty) */}
      {isError && (
        <QueryError what="Panel Command clinical telemetry" onRetry={() => void refetch()} />
      )}

      {isLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 neo-surface p-4 space-y-3">
            <div className="skeleton h-6 w-1/3" />
            <div className="skeleton h-[380px] w-full" />
          </div>
          <div className="lg:col-span-5 neo-surface p-4 space-y-2.5">
            <div className="skeleton h-6 w-1/2" />
            <div className="skeleton h-16 w-full" />
            <div className="skeleton h-16 w-full" />
            <div className="skeleton h-16 w-full" />
            <div className="skeleton h-16 w-full" />
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          FOCUSED PRIORITY SECTION CANVAS (Selected via Left Navigation Rail)
          ══════════════════════════════════════════════════════════════════ */}
      {panel && (
        <>
          {panelSection === 'pop-command' && (
            <div className="flex flex-col gap-2.5 flex-1 min-h-0">
              {/* Zero-Click Hover Cross-Filtering Luminous Harm Cluster Strip */}
              <section
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5"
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
                      className={[
                        'harm-card',
                        c.tone === 'caution' ? 'tone-caution' : '',
                        isCleared ? 'is-cleared' : '',
                        isActive ? 'is-lens-active' : '',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span
                          className={`sig-chip ${isCleared ? 'optimal' : c.tone} text-[9px] py-[1.5px] px-[7px]`}
                        >
                          {isCleared ? '✓ MITIGATED' : '⚠ LIVE HARM'}
                        </span>
                        <span
                          className={`font-data text-[15px] font-extrabold tabular-nums ${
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
                      <div className="text-[11.5px] font-bold text-bright leading-snug line-clamp-1">
                        {c.title}
                      </div>
                      <div className="text-[10px] text-dim leading-tight line-clamp-1">
                        {c.summary} · <strong className="text-bright/85">{c.owner}</strong>
                      </div>
                    </button>
                  );
                })}
              </section>

              {/* 2-Column Command Stage: Leverage Matrix (Left) + Ranked Actionable Queue (Right) */}
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-2.5 items-stretch flex-1 min-h-0">
                <section
                  className="neo-surface p-3 flex flex-col gap-2 min-h-[390px] xl:min-h-0"
                  aria-label="Actionable Clinical Leverage Matrix"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="beacon critical" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                          Deterioration Velocity × Modifiable Impact
                        </div>
                        <h2 className="text-[13.5px] font-bold text-bright leading-tight">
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
                      <span className="sig-chip info font-data text-[9.5px] hidden sm:inline-flex">
                        ◯ Organ Drill-Down
                      </span>
                      <span className="sig-chip critical font-data text-[9.5px] hidden sm:inline-flex">
                        ● Live Harm
                      </span>
                      <button
                        type="button"
                        onClick={() => void refetch()}
                        className="neo-btn p-1.5"
                        title={`Refresh panel telemetry (${panel.sweepLatencyMs} ms)`}
                        aria-label="Refresh panel telemetry"
                      >
                        <RefreshCw size={11} />
                      </button>
                    </div>
                  </div>

                  {/* Spacious Collision-Free Scatter Plot */}
                  <div className="flex-1 min-h-[260px] xl:min-h-0 flex items-stretch overflow-hidden">
                    <LeverageMatrixSVG
                      nodes={panel.leverageNodes}
                      matchingIds={matchingIds}
                      hoveredId={activePreviewNode?.patientId ?? null}
                      clearedHarmIds={sim.clearedHarmIds}
                      onHoverNode={setHoveredNodeId}
                      onSelectNode={handleDrillDown}
                    />
                  </div>

                  {/* Persistent Zero-Click Hover Telemetry Preview Bar (Always Alive) */}
                  <div className="neo-well matrix-hover-card flex-shrink-0">
                    {activePreviewNode ? (
                      <>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`beacon ${
                                activePreviewNode.safetyHazardCount > 0 ? 'critical' : 'info'
                              }`}
                            />
                            <span className="text-[12.5px] font-bold text-bright">
                              {activePreviewNode.name} ({activePreviewNode.ageSex})
                            </span>
                            <span
                              className={`sig-chip font-data text-[9px] py-[1px] px-[6px] ${
                                activePreviewNode.cadence === 'today' ? 'info' : 'caution'
                              }`}
                            >
                              {activePreviewNode.visitLabel}
                            </span>
                            <span
                              className={`sig-chip font-data text-[9px] py-[1px] px-[6px] ${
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
                              <span className="font-data text-[10px] text-dim hidden md:inline">
                                {activePreviewNode.velocityTag}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-dim leading-snug line-clamp-1">
                            {activePreviewNode.headline}
                            {activePreviewNode.nextAction
                              ? ` · Next: ${activePreviewNode.nextAction}`
                              : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDrillDown(activePreviewNode.patientId)}
                          className="neo-btn neo-btn-optimal text-[10.5px] py-1.5 px-3 flex-shrink-0"
                        >
                          Open Organ Cockpit →
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-dim">
                        No patients match this filter. Clear the active Harm Cluster or Cadence filter to restore the full panel scatter.
                      </span>
                    )}
                  </div>
                </section>

                {/* Ranked Actionable Patient Queue (Aetheris Sculpted Dials + Drill-Down Actions) */}
                <section
                  className="neo-surface p-3 flex flex-col gap-2 min-h-[390px] xl:min-h-0"
                  aria-label="Ranked Actionable Patient Queue"
                >
                  <div className="flex items-center justify-between gap-2 flex-shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="beacon caution" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-amber">
                          Ranked by Clinical Leverage (L_p)
                        </div>
                        <h2 className="text-[13.5px] font-bold text-bright leading-tight">
                          Most Immediately Actionable
                        </h2>
                      </div>
                    </div>
                    <span className="sig-chip info font-data tabular-nums text-[9.5px]">
                      {filteredNodes.length} PATIENTS
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col gap-1.5 max-h-[460px] xl:max-h-none xl:min-h-0 overflow-y-auto pr-1 scrollbar-thin">
                    {filteredNodes.length === 0 && (
                      <div className="neo-well p-6 text-center text-xs text-dim">
                        No matching patients in this slice. Clear filter to view all prioritized patients.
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
                            'queue-row',
                            pt.isArchetype || pt.safetyHazardCount > 0 ? 'has-drilldown' : '',
                            isHov ? 'is-hovered' : '',
                          ].join(' ')}
                        >
                          {/* Recessed Tactile Leverage Dial */}
                          <div
                            className="leverage-dial"
                            title={`Composite Clinical Leverage ${pt.leverageScore} (Modifiable ${pt.modifiableScore} · Velocity ${pt.velocityScore})`}
                          >
                            <span className={`lv-num ${levColorClass}`}>
                              {pt.leverageScore}
                            </span>
                            <span className="lv-lbl">LEV</span>
                          </div>

                          {/* Patient Identity + Headline + Next Action */}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[12.5px] font-bold text-bright truncate">
                                {pt.name}
                              </span>
                              <span className="font-data text-[10.5px] text-dim">
                                {pt.ageSex}
                              </span>
                              <span
                                className={`sig-chip font-data text-[8.8px] py-[1px] px-[6px] ${
                                  pt.cadence === 'today' ? 'info' : 'caution'
                                }`}
                              >
                                {pt.visitLabel}
                              </span>
                              {pt.unlistedCount > 0 && (
                                <span className="sig-chip critical font-data text-[8.8px] py-[1px] px-[6px]">
                                  +{pt.unlistedCount} Unlisted
                                </span>
                              )}
                              {pt.velocityTag && (
                                <span className="font-data text-[9.8px] text-ghost hidden 2xl:inline">
                                  {pt.velocityTag}
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] text-dim leading-snug mt-0.5 line-clamp-1">
                              {pt.headline}
                            </div>

                            <div className="font-data text-[10px] text-info mt-0.5 truncate">
                              Next: {pt.nextAction ?? `KDIGO ${pt.kdigoCode} · PREVENT ${pt.prevent10Yr}%`}
                            </div>
                          </div>

                          {/* Action Column */}
                          <div className="flex flex-col items-end gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDrillDown(pt.patientId);
                              }}
                              className={[
                                'neo-btn text-[10px] py-1 px-2.5',
                                pt.isArchetype ? 'neo-btn-optimal' : '',
                              ].join(' ')}
                            >
                              {pt.isArchetype ? 'Drill Down →' : 'Open →'}
                            </button>
                            <span className="font-data text-[9px] text-ghost max-w-[92px] truncate">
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
