// =============================================================================
// Medgnosis × Aetheris — Tier 1 Panel Command Cockpit (/dashboard)
// Priority-ordered Population Command rolling up single-patient de-obfuscation
// across the attributed primary care panel with zero-click hover cross-filtering
// and 1-click drill-down into Tier 2 Patient Organ-Synthesis Cockpits.
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, RefreshCw } from 'lucide-react';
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

  const hoveredNode = panel?.leverageNodes.find((n) => n.patientId === hoveredNodeId) ?? null;

  return (
    <div className="space-y-3 pb-2">
      {/* ══════════════════════════════════════════════════════════════════
          PERSISTENT EXECUTIVE PANEL HEADER & 4-CARD KPI STRIP
          ══════════════════════════════════════════════════════════════════ */}
      <header
        className="neo-surface p-3.5 grid grid-cols-1 xl:grid-cols-12 gap-3 items-center"
        aria-label="Population Panel Overview and Executive KPIs"
      >
        <div className="xl:col-span-4 space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-[9.5px] font-extrabold tracking-[0.1em] uppercase text-info">
            <span className="beacon info pulse" aria-hidden="true" />
            <span>{panel?.provider.scopeLabel ?? 'PRIMARY CARE PANEL · VALUE-BASED CARE'}</span>
          </div>

          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h1 className="text-lg font-bold tracking-tight text-bright">{clinicianHeading}</h1>
            {panel && (
              <span className="text-xs font-data text-dim tabular-nums">
                {panel.provider.panelSize.toLocaleString()} Active Adults
              </span>
            )}
          </div>

          {/* Cadence Toggle + Archetype Quick-Jump Pills */}
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            {(
              [
                { key: 'all', label: 'All Panel' },
                {
                  key: 'today',
                  label: `Today (${panel?.provider.todayScheduledTotal ?? 18})`,
                },
                {
                  key: 'async',
                  label: `Async (${panel?.provider.asyncDeteriorators ?? 42})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCadence(opt.key)}
                className={[
                  'neo-btn text-[10.5px] py-0.5 px-2.5',
                  cadence === opt.key ? 'is-active' : '',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {archetypes.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[9.5px] uppercase font-bold text-ghost">Quick Drill:</span>
              {archetypes.map((a) => (
                <button
                  key={a.patientId}
                  type="button"
                  onClick={() => handleDrillDown(a.patientId)}
                  className="sig-chip info hover:brightness-110 cursor-pointer"
                  title={`${a.name} (${a.ageSex}) — ${a.headline}`}
                >
                  {a.name.split(' ')[0]} · LEV {a.leverageScore}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 4 Tactile Neomorphic KPI Wells */}
        <div className="xl:col-span-8 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="neo-well p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
              <span>Modifiable 10Y Events</span>
              <span className={`beacon ${sim.hasSim ? 'optimal' : 'critical'}`} />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-xl font-bold font-data tabular-nums ${sim.hasSim ? 'text-emerald' : 'text-bright'}`}
              >
                {panel ? sim.remainingEvents.toFixed(1) : '—'}
              </span>
              {sim.hasSim && (
                <span className="text-[10.5px] font-data text-emerald tabular-nums">
                  (-{sim.eventsAverted.toFixed(1)})
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-dim truncate">
              Preventable CVD / CKD events
            </div>
          </div>

          <div className="neo-well p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
              <span>Chart Truth Index</span>
              <span className={`beacon ${sim.projectedTruthPct >= 75 ? 'optimal' : 'caution'}`} />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-data text-bright tabular-nums">
                {panel ? `${sim.projectedTruthPct.toFixed(1)}%` : '—'}
              </span>
              {panel && (
                <span className="text-[10.5px] font-data text-crimson tabular-nums">
                  {panel.kpis.totalUnlistedDx} hidden
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-dim truncate">
              +{panel ? panel.kpis.rafDelta.toFixed(2) : '0.00'} RAF completeness
            </div>
          </div>

          <div className="neo-well p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
              <span>Active Safety Harms</span>
              <span className={`beacon ${sim.remainingHarms > 0 ? 'critical' : 'optimal'}`} />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-xl font-bold font-data tabular-nums ${sim.remainingHarms > 0 ? 'text-crimson' : 'text-emerald'}`}
              >
                {panel ? sim.remainingHarms : '—'}
              </span>
              {sim.harmsCleared > 0 && (
                <span className="text-[10.5px] font-data text-emerald tabular-nums">
                  (-{sim.harmsCleared})
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-dim truncate">
              Iatrogenic &amp; cancer red flags
            </div>
          </div>

          <div className="neo-well p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
              <span>Coverage &amp; Stars</span>
              <span className="beacon info" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-data text-info tabular-nums">
                {panel ? `${sim.projectedStars.toFixed(1)}★` : '—'}
              </span>
              {panel && (
                <span className="text-[10.5px] font-data text-dim tabular-nums">
                  {panel.kpis.generalCoveragePct}% / {panel.kpis.specificCoveragePct}%
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-dim truncate">
              USPSTF Outer / Chronic Inner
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
            <div className="skeleton h-[340px] w-full" />
          </div>
          <div className="lg:col-span-5 neo-surface p-4 space-y-2.5">
            <div className="skeleton h-6 w-1/2" />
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
            <div className="space-y-3">
              {/* Zero-Click Hover Cross-Filtering Harm Cluster Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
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
                        'text-left neo-surface-sm px-3 py-2.5 flex items-center justify-between gap-2 transition-all',
                        isActive ? 'border-info/70 shadow-[0_0_16px_var(--sig-info-glow)]' : '',
                      ].join(' ')}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`beacon ${isCleared ? 'optimal' : c.tone}`} />
                          <span className="text-xs font-bold text-bright truncate">
                            {c.shortTitle}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-dim truncate mt-0.5">{c.owner}</p>
                      </div>
                      <span
                        className={`sig-chip ${isCleared ? 'optimal' : c.tone} font-data tabular-nums`}
                      >
                        {isCleared ? 'STAGED' : c.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 2-Column Command Stage: Leverage Matrix + Ranked Actionable Queue */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
                <section
                  className="xl:col-span-7 neo-surface p-3.5 flex flex-col gap-2"
                  aria-label="Actionable Clinical Leverage Matrix"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-info">
                        Velocity × Modifiable Risk Leverage
                      </div>
                      <h2 className="text-sm font-bold text-bright">
                        Actionable Clinical Leverage Matrix
                      </h2>
                    </div>

                    <div className="flex items-center gap-2 text-[10.5px] font-data text-dim">
                      {pinnedHarmId && (
                        <button
                          type="button"
                          onClick={() => setPinnedHarmId(null)}
                          className="neo-btn text-[10px] py-0.5 px-2"
                        >
                          Clear Filter ✕
                        </button>
                      )}
                      <span className="tabular-nums">
                        Sweep: {panel.sweepLatencyMs} ms
                      </span>
                      <button
                        type="button"
                        onClick={() => void refetch()}
                        className="neo-btn p-1"
                        title="Refresh panel telemetry"
                        aria-label="Refresh panel telemetry"
                      >
                        <RefreshCw size={11} />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-[330px]">
                    <LeverageMatrixSVG
                      nodes={panel.leverageNodes}
                      matchingIds={matchingIds}
                      hoveredId={hoveredNodeId}
                      clearedHarmIds={sim.clearedHarmIds}
                      onHoverNode={setHoveredNodeId}
                      onSelectNode={handleDrillDown}
                    />
                  </div>

                  {/* Live Hover Telemetry Readout Strip */}
                  <div className="neo-well px-3 py-2 flex items-center justify-between gap-3 text-xs min-h-[38px]">
                    {hoveredNode ? (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="sig-chip critical font-data tabular-nums">
                            LEV {hoveredNode.leverageScore}
                          </span>
                          <span className="font-bold text-bright truncate">
                            {hoveredNode.name} ({hoveredNode.ageSex})
                          </span>
                          <span className="text-dim truncate hidden md:inline">
                            — {hoveredNode.headline}
                          </span>
                        </div>
                        <span className="text-[11px] font-data text-info flex-shrink-0">
                          Click dot to open Organ Cockpit →
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] text-dim">
                        Hover any Harm Cluster above or patient node to cross-filter · Click any node to open the single-patient Organ Cockpit.
                      </span>
                    )}
                  </div>
                </section>

                {/* Ranked Actionable Patient Queue */}
                <section
                  className="xl:col-span-5 neo-surface p-3.5 flex flex-col gap-2"
                  aria-label="Ranked Actionable Patient Queue"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-crimson">
                        Ranked by Clinical Leverage (L_p)
                      </div>
                      <h2 className="text-sm font-bold text-bright">
                        Actionable Priority Queue ({filteredNodes.length})
                      </h2>
                    </div>
                  </div>

                  <div className="flex-1 space-y-1.5 max-h-[430px] overflow-y-auto pr-1 scrollbar-thin">
                    {filteredNodes.map((pt) => {
                      const isHov = hoveredNodeId === pt.patientId;
                      return (
                        <button
                          key={pt.patientId}
                          type="button"
                          onMouseEnter={() => setHoveredNodeId(pt.patientId)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          onClick={() => handleDrillDown(pt.patientId)}
                          className={[
                            'w-full text-left neo-well px-3 py-2.5 transition-all flex items-start justify-between gap-2.5',
                            isHov ? 'border-info/60 shadow-[0_0_16px_var(--sig-info-glow)]' : '',
                          ].join(' ')}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`sig-chip font-data tabular-nums ${
                                  pt.leverageScore >= 80
                                    ? 'critical'
                                    : pt.leverageScore >= 60
                                      ? 'caution'
                                      : 'info'
                                }`}
                              >
                                LEV {pt.leverageScore}
                              </span>
                              <span className="text-xs font-bold text-bright truncate">
                                {pt.name}
                              </span>
                              <span className="text-[10.5px] font-data text-dim">
                                {pt.ageSex}
                              </span>
                              <span className="text-[10px] font-data text-info">
                                {pt.visitLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-dim leading-snug line-clamp-1">
                              {pt.headline}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] font-data text-ghost tabular-nums">
                              <span>KDIGO {pt.kdigoCode}</span>
                              <span>·</span>
                              <span>PREVENT {pt.prevent10Yr}%</span>
                              {pt.unlistedCount > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-crimson">{pt.unlistedCount} unlisted</span>
                                </>
                              )}
                            </div>
                          </div>
                          <ArrowRight
                            size={14}
                            className="text-dim flex-shrink-0 mt-1"
                            aria-hidden="true"
                          />
                        </button>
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
