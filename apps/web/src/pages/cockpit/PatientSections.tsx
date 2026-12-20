// =============================================================================
// Medgnosis × Aetheris — Tier 2 Single-Patient Priority Sections (7 Views)
//   1. pt-overview   — Unified 360° Organ & Risk Synthesis
//   2. pt-deob       — Unlisted Ghost Conditions & Active Safety Hazards
//   3. pt-labs       — Zero-Click Hover-Morph 2×2 Organ Workbench + Flowsheet Toggle
//   4. pt-simulator  — Live What-If Therapy Simulator (PREVENT, KDIGO, +6m Labs)
//   5. pt-prevention — Dual-Ring Prevention Radar + 45 Disease Care-Gap Bundles
//   6. pt-meds       — Active Meds, OTC Extracted Spans, Toxicity Matrix & Allergies
//   7. pt-context    — Longitudinal Vitals, Extracted Progress Notes, Docs & Encounters
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FileSearch,
  FlaskConical,
  Grid3x3,
  HeartPulse,
  Layers,
  Maximize2,
  Pin,
  PinOff,
  Quote,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  CockpitOrganPanel,
  CockpitPatientResponse,
  CockpitSimulationResult,
  CockpitTone,
} from '@medgnosis/shared';
import {
  AggregatedOrganChartSVG,
  KdigoMatrixSVG,
  LongitudinalVitalsChartSVG,
  MicroSparklineSVG,
  PreventGaugeSVG,
  PreventionRadarSVG,
  formatAnalyteValue,
} from '../../components/cockpit/viz/PatientViz.js';
import {
  EvidenceDossierModal,
  EvidenceDossierPanel,
  EvidencePeekTrigger,
  getSubjectId,
  type EvidenceDossierActions,
  type EvidenceSubject,
} from '../../components/cockpit/EvidenceDossier.js';
import { useCockpitStore } from '../../stores/cockpit.js';
import { useToast } from '../../stores/ui.js';
import { LabsVitalsTab } from '../../components/patient/LabsVitalsTab.js';
import { CareGapsTab } from '../../components/patient/CareGapsTab.js';
import { AllergiesTab } from '../../components/patient/AllergiesTab.js';
import { DocumentsReportsTab } from '../../components/patient/DocumentsReportsTab.js';
import { EncountersTab } from '../../components/patient/EncountersTab.js';

export interface CausalTraceState {
  analytes: Set<string>;
  meds: Set<string>;
  tone: 'true' | 'critical' | 'optimal';
}

export interface PatientSectionCommonProps {
  cockpit: CockpitPatientResponse;
  simulation: CockpitSimulationResult | null;
  simLoading: boolean;
  trace: CausalTraceState;
  onSetTrace: (analytes: string[], meds?: string[], tone?: 'true' | 'critical' | 'optimal') => void;
  onClearTrace: () => void;
}

function toneTextClass(tone: CockpitTone): string {
  switch (tone) {
    case 'critical':
      return 'text-crimson';
    case 'caution':
      return 'text-amber';
    case 'optimal':
      return 'text-emerald';
    case 'info':
      return 'text-info';
    case 'violet':
      return 'text-violet';
    default:
      return 'text-dim';
  }
}

function litAttr(active: boolean, tone: 'true' | 'critical' | 'optimal'): string | undefined {
  return active ? tone : undefined;
}

// =============================================================================
// 1. Unified 360° Clinical Synthesis Overview (pt-overview)
// =============================================================================

export function PatientOverviewSection({
  cockpit,
  simulation,
  trace,
  onSetTrace,
  onClearTrace,
}: PatientSectionCommonProps) {
  const patientId = cockpit.patient.id;
  const {
    setPatientSection,
    patientMemory,
    togglePatientCondition,
    togglePatientIntervention,
    togglePatientPrevention,
    stagePatientBundle,
    setDrawerOpen,
    autoHoverMorph,
    compareAllLocked,
  } = useCockpitStore();
  const toast = useToast();

  const [hoveredPanel, setHoveredPanel] = useState<string | null>(null);
  const [pinnedPanels, setPinnedPanels] = useState<Record<string, boolean>>({});
  const [modalSubject, setModalSubject] = useState<EvidenceSubject | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const handlePanelEnter = (key: string) => {
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    setHoveredPanel(key);
  };

  const handlePanelLeave = (key: string) => {
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      setHoveredPanel((cur) => (cur === key ? null : cur));
    }, 120);
  };

  const toggleOverviewPin = (key: string) => {
    setPinnedPanels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const mem = patientMemory[patientId] ?? {
    activeInterventions: [],
    stagedConditions: [],
    stagedPrevention: [],
  };
  const hasSim = Boolean(simulation && mem.activeInterventions.length > 0);
  const openPrevItems = cockpit.preventionItems.filter((p) => p.status !== 'up_to_date');
  const openPrevCount = openPrevItems.length;

  const findHazardIntervention = (triggerAnalytes: string[]) => {
    const keySet = new Set(triggerAnalytes.map((a) => a.toLowerCase()));
    return (
      cockpit.interventions.find((i) => i.category === 'safety') ??
      cockpit.interventions.find((i) => i.linkedAnalytes.some((a) => keySet.has(a.toLowerCase())))
    );
  };

  const handleStageOptimal = () => {
    stagePatientBundle(patientId, {
      conditions: cockpit.unlistedConditions.map((c) => c.conditionId),
      interventions: cockpit.interventions.map((i) => i.id),
      prevention: openPrevItems.map((p) => p.id),
    });
    setDrawerOpen(true);
    toast.success('Optimal evidence-based clinical bundle staged');
  };

  const overviewDossierActions: EvidenceDossierActions = {
    isConditionStaged: (id) => mem.stagedConditions.includes(id),
    onConditionDisposition: (conditionId, name, next) => {
      if (next === 'accepted' && !mem.stagedConditions.includes(conditionId)) {
        togglePatientCondition(patientId, conditionId);
        toast.success(`Accepted & staged ${name} to Problem List`);
      } else if (next === 'does_not_have') {
        if (mem.stagedConditions.includes(conditionId)) togglePatientCondition(patientId, conditionId);
        toast.info(`Marked "${name}" as Does Not Have`);
      } else if (next === 'snoozed') {
        toast.info(`Snoozed "${name}" for 90 days`);
      }
    },
    isInterventionStaged: (id) => mem.activeInterventions.includes(id),
    onToggleIntervention: (id, title) => {
      const wasActive = mem.activeInterventions.includes(id);
      togglePatientIntervention(patientId, id);
      toast.success(wasActive ? `Removed ${title}` : `Staged safety order: ${title}`);
    },
    onJumpToFlowsheet: () => {
      setModalSubject(null);
      setPatientSection('pt-labs');
    },
  };

  return (
    <div className="space-y-3.5">
      {/* Immediate Safety Hazards Ribbon with Hover Evidence Peek + 1-Click Stage */}
      {cockpit.safetyHazards.length > 0 && (
        <section className="neo-surface p-3 border-crimson/40 space-y-2" aria-label="Active Safety Hazards">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="beacon critical pulse" aria-hidden="true" />
              <span className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-crimson">
                Active Drug-Organ Safety Signals ({cockpit.safetyHazards.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPatientSection('pt-deob')}
              className="neo-btn neo-btn-critical py-1 px-2.5 text-[11px]"
            >
              Open Full Safety &amp; Provenance →
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {cockpit.safetyHazards.map((h) => {
              const subject: EvidenceSubject = { kind: 'hazard', item: h };
              const matchedInv = findHazardIntervention(h.triggerAnalytes);
              const invStaged = matchedInv ? mem.activeInterventions.includes(matchedInv.id) : false;
              return (
                <EvidencePeekTrigger
                  key={h.hazardId}
                  subject={subject}
                  cockpit={cockpit}
                  onOpenModal={setModalSubject}
                >
                  <div
                    onMouseEnter={() => onSetTrace(h.triggerAnalytes, h.triggerMeds, 'critical')}
                    onMouseLeave={onClearTrace}
                    className="neo-well p-2.5 flex items-start justify-between gap-2.5 hover:border-crimson/55 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <AlertTriangle size={12} className="text-crimson flex-shrink-0" aria-hidden="true" />
                        <span className="text-xs font-bold text-bright">{h.title}</span>
                        <span className="sig-chip critical">{h.owner}</span>
                      </div>
                      <p className="text-[11px] text-dim mt-0.5 leading-snug line-clamp-2">{h.detail}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setModalSubject(subject)}
                        className="neo-btn py-1 px-2 text-[10px]"
                        title="Inspect synthesized source evidence"
                      >
                        <Maximize2 size={10} aria-hidden="true" />
                        <span>Proof</span>
                      </button>
                      {matchedInv && (
                        <button
                          type="button"
                          onClick={() => {
                            togglePatientIntervention(patientId, matchedInv.id);
                            toast.success(invStaged ? `Removed ${matchedInv.title}` : `Staged ${matchedInv.title}`);
                          }}
                          className={`neo-btn py-1 px-2 text-[10px] ${invStaged ? 'neo-btn-optimal' : ''}`}
                          title={matchedInv.title}
                        >
                          {invStaged ? '✓ Staged' : '+ Stage'}
                        </button>
                      )}
                    </div>
                  </div>
                </EvidencePeekTrigger>
              );
            })}
          </div>
        </section>
      )}

      {/* Main 360° Two-Column Synthesis */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        {/* Left 8 cols: Compact 2×2 Organ System Cards */}
        <div className="xl:col-span-8 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                4-Organ Telemetry
              </span>
              <h2 className="text-sm font-bold text-bright">Organ-System Trajectory Matrix</h2>
            </div>
            <button
              type="button"
              onClick={() => setPatientSection('pt-labs')}
              className="neo-btn py-1 px-2.5 text-[11px]"
            >
              <FlaskConical size={12} aria-hidden="true" />
              <span>2×2 Workbench &amp; Flowsheet</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {cockpit.organPanels.map((panel) => {
              const anyLit = panel.analytes.some((a) => trace.analytes.has(a.key));
              const abnCount = panel.analytes.filter((a) => a.status !== 'normal').length;
              const isPinned = Boolean(pinnedPanels[panel.key]);
              const isMorphed =
                compareAllLocked ||
                isPinned ||
                (autoHoverMorph && hoveredPanel === panel.key);

              return (
                <article
                  key={panel.key}
                  data-organ-panel={panel.key}
                  data-morphed={String(isMorphed)}
                  data-evidence-lit={litAttr(anyLit, trace.tone)}
                  onMouseEnter={() => handlePanelEnter(panel.key)}
                  onMouseLeave={() => handlePanelLeave(panel.key)}
                  onClick={() => setPatientSection('pt-labs')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPatientSection('pt-labs');
                    }
                  }}
                  className="neo-surface p-3 flex flex-col gap-2.5 cursor-pointer hover:border-info/50 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`beacon ${panel.severity}`} aria-hidden="true" />
                        <h3 className="text-xs font-bold text-bright truncate">{panel.title}</h3>
                        <span className={`sig-chip ${isMorphed ? 'info' : abnCount > 0 ? panel.severity : 'optimal'}`}>
                          {isMorphed ? 'Z-SCORE GRAPH' : abnCount > 0 ? `${abnCount} ABN` : 'STABLE'}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-dim truncate mt-0.5">{panel.headline}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleOverviewPin(panel.key);
                      }}
                      className={`neo-btn px-2 py-0.5 text-[10px] flex-shrink-0 ${isPinned ? 'is-active' : ''}`}
                      title={isPinned ? 'Unpin graph' : 'Pin aggregated graph'}
                      aria-label={`${isPinned ? 'Unpin' : 'Pin'} ${panel.title} graph`}
                    >
                      {isPinned ? <PinOff size={10} /> : <Pin size={10} />}
                      <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                    </button>
                  </div>

                  {/* Stable-height Hover-Morphing Stage: Sparklines ↔ Aggregated Z-Score Graph */}
                  <div className="min-h-[176px] flex flex-col justify-center">
                    {isMorphed ? (
                      <div className="neo-well-deep p-2">
                        <AggregatedOrganChartSVG
                          panel={panel}
                          projectedAnalytes={simulation?.projectedAnalytes}
                          hasSim={hasSim}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {panel.analytes.slice(0, 4).map((a) => {
                          const isLit = trace.analytes.has(a.key);
                          const proj = hasSim ? simulation?.projectedAnalytes[a.key] ?? null : null;
                          return (
                            <div
                              key={a.key}
                              data-evidence-lit={litAttr(isLit, trace.tone)}
                              className="neo-well px-2 py-1 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex items-center gap-1.5">
                                <span className="text-[11px] font-semibold text-bright">{a.shortName}</span>
                                <span
                                  className={`font-data text-[11px] font-bold tabular-nums ${
                                    a.status.includes('critical')
                                      ? 'text-crimson'
                                      : a.status !== 'normal'
                                        ? 'text-amber'
                                        : 'text-bright'
                                  }`}
                                >
                                  {formatAnalyteValue(a.key, a.latestValue)}
                                </span>
                                <span className="text-[9.5px] text-ghost">{a.unit}</span>
                              </div>
                              <MicroSparklineSVG analyte={a} projectedValue={proj} hasSim={hasSim} />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Derived Clinical Indices + Hover Cue */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap pt-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {panel.derivedBadges.slice(0, 3).map((b) => (
                        <span key={b.label} className={`sig-chip ${b.tone}`}>
                          {b.label}: {b.value}
                        </span>
                      ))}
                    </div>
                    <span className="text-[9.5px] font-data text-ghost uppercase">
                      {isMorphed ? 'Click → Full Workbench' : autoHoverMorph ? 'Hover → Graph' : 'Pin → Graph'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Right 4 cols: PREVENT Gauge + KDIGO Matrix + Ghost Conditions Summary */}
        <div className="xl:col-span-4 space-y-3">
          {/* Prognosis Card */}
          <div className="neo-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-info">
                  CKM Prognosis &amp; Risk Horizon
                </div>
                <h3 className="text-xs font-bold text-bright">AHA PREVENT™ &amp; KDIGO 2024</h3>
              </div>
              <button
                type="button"
                onClick={() => setPatientSection('pt-simulator')}
                className="neo-btn neo-btn-optimal"
              >
                <SlidersHorizontal size={11} aria-hidden="true" />
                <span>What-If</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 items-center">
              <PreventGaugeSVG
                base={cockpit.derived.prevent}
                projected={simulation?.projectedDerived.prevent}
                hasSim={hasSim}
              />
              <KdigoMatrixSVG
                base={cockpit.derived.kdigo}
                projected={simulation?.projectedKdigo}
                hasSim={hasSim}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-edge/30">
              <button
                type="button"
                onClick={handleStageOptimal}
                className="neo-btn neo-btn-optimal flex-1 justify-center"
              >
                <Sparkles size={12} aria-hidden="true" />
                <span>Stage Optimal Bundle</span>
              </button>
              <button
                type="button"
                onClick={() => setPatientSection('pt-prevention')}
                className="neo-btn"
              >
                <span>Gaps ({openPrevCount})</span>
              </button>
            </div>
          </div>

          {/* Unlisted Ghost Conditions Quick Action Card */}
          <div className="neo-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-crimson">
                  Chart Truth vs. Clinical Reality
                </div>
                <h3 className="text-xs font-bold text-bright">
                  Unlisted Conditions ({cockpit.unlistedConditions.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPatientSection('pt-deob')}
                className="text-[11px] text-info hover:underline font-medium"
              >
                Full Review →
              </button>
            </div>

            {cockpit.unlistedConditions.length === 0 ? (
              <p className="text-xs text-emerald py-2">
                No unlisted chronic conditions detected.
              </p>
            ) : (
              <div className="space-y-1.5">
                {cockpit.unlistedConditions.map((c) => {
                  const staged = mem.stagedConditions.includes(c.conditionId);
                  const subject: EvidenceSubject = { kind: 'unlisted', item: c };
                  return (
                    <EvidencePeekTrigger
                      key={c.conditionId}
                      subject={subject}
                      cockpit={cockpit}
                      onOpenModal={setModalSubject}
                      align="right"
                    >
                      <div
                        onMouseEnter={() => onSetTrace(c.linkedAnalytes, [], 'critical')}
                        onMouseLeave={onClearTrace}
                        className="neo-well p-2.5 flex items-start justify-between gap-2 hover:border-info/45 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`beacon ${c.severity}`} aria-hidden="true" />
                            <span className="text-xs font-semibold text-bright">{c.name}</span>
                            <span className="font-data text-[10px] text-info">{c.icd10}</span>
                          </div>
                          <p className="text-[10.5px] text-dim mt-0.5 line-clamp-2">{c.summary}</p>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => setModalSubject(subject)}
                            className="neo-btn p-1"
                            title="Inspect source evidence dossier"
                            aria-label={`Inspect evidence for ${c.name}`}
                          >
                            <Maximize2 size={10} />
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePatientCondition(patientId, c.conditionId)}
                            className={`neo-btn py-1 px-2 text-[10.5px] ${staged ? 'neo-btn-optimal' : ''}`}
                          >
                            {staged ? '✓ Staged' : '+ Stage'}
                          </button>
                        </div>
                      </div>
                    </EvidencePeekTrigger>
                  );
                })}
              </div>
            )}
          </div>

          {/* 1-Click Overdue Prevention Gaps Quick-Stage Card */}
          {openPrevItems.length > 0 && (
            <div className="neo-surface p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-amber">
                    Open Prevention Gaps
                  </div>
                  <h3 className="text-xs font-bold text-bright">
                    Quick-Stage Orders ({openPrevCount})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPatientSection('pt-prevention')}
                  className="text-[11px] text-info hover:underline font-medium"
                >
                  All Gaps →
                </button>
              </div>
              <div className="space-y-1.5">
                {openPrevItems.slice(0, 3).map((item) => {
                  const staged = mem.stagedPrevention.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`beacon ${staged ? 'optimal' : item.tone}`} aria-hidden="true" />
                          <span className="text-[11.5px] font-semibold text-bright truncate">{item.title}</span>
                        </div>
                        <span className="text-[9.5px] font-data text-ghost">
                          {item.authority} · {item.recommendedOrder}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePatientPrevention(patientId, item.id)}
                        className={`neo-btn py-0.5 px-2 text-[10px] flex-shrink-0 ${staged ? 'neo-btn-optimal' : ''}`}
                      >
                        {staged ? '✓ Staged' : '+ Stage'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Centered Full Evidence & Provenance Modal (#2) */}
      <EvidenceDossierModal
        subject={modalSubject}
        cockpit={cockpit}
        onClose={() => setModalSubject(null)}
        actions={overviewDossierActions}
      />
    </div>
  );
}

// =============================================================================
// 2. Unlisted Ghost Conditions & Active Safety Hazards (pt-deob)
//    Option #1 (Live Right-Side Evidence Dossier + Click-to-Pin)
//    + Option #2 (Expandable Full-Transparency Provenance Modal)
// =============================================================================

export function PatientDeobSection({
  cockpit,
  trace,
  onSetTrace,
  onClearTrace,
}: PatientSectionCommonProps) {
  const patientId = cockpit.patient.id;
  const {
    patientMemory,
    togglePatientCondition,
    togglePatientIntervention,
    setPatientSection,
  } = useCockpitStore();
  const toast = useToast();
  const [dispositions, setDispositions] = useState<
    Record<string, 'pending' | 'accepted' | 'does_not_have' | 'snoozed'>
  >({});

  // Default initial subject: first Safety Hazard -> first Unlisted Condition -> first Silent Drift
  const defaultSubject = useMemo<EvidenceSubject | null>(() => {
    if (cockpit.safetyHazards[0]) return { kind: 'hazard', item: cockpit.safetyHazards[0] };
    if (cockpit.unlistedConditions[0]) return { kind: 'unlisted', item: cockpit.unlistedConditions[0] };
    if (cockpit.silentDrifts[0]) return { kind: 'drift', item: cockpit.silentDrifts[0] };
    return null;
  }, [cockpit.safetyHazards, cockpit.unlistedConditions, cockpit.silentDrifts]);

  const [hoveredSubject, setHoveredSubject] = useState<EvidenceSubject | null>(null);
  const [pinnedSubject, setPinnedSubject] = useState<EvidenceSubject | null>(null);
  const [modalSubject, setModalSubject] = useState<EvidenceSubject | null>(null);

  const activeSubject = pinnedSubject ?? hoveredSubject ?? defaultSubject;
  const activeSubjectId = activeSubject ? getSubjectId(activeSubject) : null;

  const mem = patientMemory[patientId] ?? {
    activeInterventions: [],
    stagedConditions: [],
    stagedPrevention: [],
  };

  const handleDisposition = (
    conditionId: string,
    name: string,
    next: 'accepted' | 'does_not_have' | 'snoozed',
  ) => {
    setDispositions((prev) => ({ ...prev, [conditionId]: next }));
    if (next === 'accepted' && !mem.stagedConditions.includes(conditionId)) {
      togglePatientCondition(patientId, conditionId);
      toast.success(`Accepted & staged ${name} to Problem List`);
    } else if (next === 'does_not_have') {
      if (mem.stagedConditions.includes(conditionId)) {
        togglePatientCondition(patientId, conditionId);
      }
      toast.info(`Marked "${name}" as Does Not Have for this review`);
    } else if (next === 'snoozed') {
      toast.info(`Snoozed "${name}" for 90-day re-evaluation`);
    }
  };

  const dossierActions: EvidenceDossierActions = {
    isConditionStaged: (id) => mem.stagedConditions.includes(id),
    getConditionDisposition: (id) => dispositions[id] ?? 'pending',
    onConditionDisposition: handleDisposition,
    isInterventionStaged: (id) => mem.activeInterventions.includes(id),
    onToggleIntervention: (id, title) => {
      const wasActive = mem.activeInterventions.includes(id);
      togglePatientIntervention(patientId, id);
      toast.success(wasActive ? `Removed ${title}` : `Staged order: ${title}`);
    },
    onJumpToFlowsheet: () => {
      setModalSubject(null);
      setPatientSection('pt-labs');
    },
  };

  const handleHoverSubject = (
    subject: EvidenceSubject,
    analytes: string[],
    meds: string[] = [],
  ) => {
    setHoveredSubject(subject);
    onSetTrace(analytes, meds, 'critical');
  };

  const handlePinToggle = (subject: EvidenceSubject) => {
    const id = getSubjectId(subject);
    setPinnedSubject((cur) => (cur && getSubjectId(cur) === id ? null : subject));
  };

  return (
    <div className="space-y-3.5">
      {/* Split-Pane Clinical Review: Left (Signal Lists) | Right (Sticky Live Evidence Dossier #1) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Left 7 Cols: Safety Hazards, Unlisted Conditions, Silent Drifts & Listed Problems */}
        <div className="lg:col-span-7 space-y-3.5">
          {/* Active Drug-Organ Safety Hazards */}
          <section className="neo-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert size={14} className="text-crimson" aria-hidden="true" />
                <div>
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-crimson">
                    Pharmacovigilance &amp; Organ Safety
                  </div>
                  <h2 className="text-sm font-bold text-bright leading-tight">
                    Active Drug-Organ Safety Hazards
                  </h2>
                </div>
              </div>
              <span className={`sig-chip ${cockpit.safetyHazards.length > 0 ? 'critical' : 'optimal'}`}>
                {cockpit.safetyHazards.length} ACTIVE
              </span>
            </div>

            {cockpit.safetyHazards.length === 0 ? (
              <div className="neo-well p-3 text-xs text-emerald">
                No active hard iatrogenic drug-organ safety contradictions detected.
              </div>
            ) : (
              <div className="space-y-2">
                {cockpit.safetyHazards.map((h) => {
                  const subject: EvidenceSubject = { kind: 'hazard', item: h };
                  const isSelected = activeSubjectId === getSubjectId(subject);
                  const isPinned = Boolean(pinnedSubject && getSubjectId(pinnedSubject) === getSubjectId(subject));
                  return (
                    <div
                      key={h.hazardId}
                      onMouseEnter={() => handleHoverSubject(subject, h.triggerAnalytes, h.triggerMeds)}
                      onMouseLeave={onClearTrace}
                      onClick={() => handlePinToggle(subject)}
                      className={[
                        'neo-well p-3 space-y-1.5 cursor-pointer transition-all',
                        isSelected
                          ? 'border-crimson/70 ring-1 ring-crimson/35'
                          : 'border-crimson/30 hover:border-crimson/55',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`beacon ${h.severity}`} aria-hidden="true" />
                          <span className="text-xs font-bold text-bright truncate">{h.title}</span>
                          {isPinned && <span className="sig-chip info text-[8.5px]">PINNED</span>}
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <span className="sig-chip critical">{h.owner}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setModalSubject(subject);
                            }}
                            className="neo-btn p-1"
                            title="Open full evidence dossier modal"
                            aria-label={`Open full evidence modal for ${h.title}`}
                          >
                            <Maximize2 size={10} />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-dim leading-relaxed">{h.detail}</p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {h.triggerAnalytes.map((a) => (
                          <span key={a} className="sig-chip nominal font-data">
                            {a.toUpperCase()}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Unlisted "Ghost" Conditions */}
          <section className="neo-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-crimson">
                  Chart Truth · De-Obfuscation
                </div>
                <h2 className="text-sm font-bold text-bright leading-tight">
                  Unlisted &ldquo;Ghost&rdquo; Conditions Detected
                </h2>
              </div>
              <span className="sig-chip critical">{cockpit.unlistedConditions.length} DETECTED</span>
            </div>

            {cockpit.unlistedConditions.length === 0 ? (
              <div className="neo-well p-3 text-xs text-emerald">
                Problem list is reconciled with all observed longitudinal evidence.
              </div>
            ) : (
              <div className="space-y-2">
                {cockpit.unlistedConditions.map((c) => {
                  const staged = mem.stagedConditions.includes(c.conditionId);
                  const disp = dispositions[c.conditionId] ?? c.disposition;
                  const isLit = c.linkedAnalytes.some((a) => trace.analytes.has(a));
                  const subject: EvidenceSubject = { kind: 'unlisted', item: c };
                  const isSelected = activeSubjectId === getSubjectId(subject);
                  const isPinned = Boolean(pinnedSubject && getSubjectId(pinnedSubject) === getSubjectId(subject));
                  return (
                    <div
                      key={c.conditionId}
                      data-evidence-lit={litAttr(isLit, trace.tone)}
                      onMouseEnter={() => handleHoverSubject(subject, c.linkedAnalytes, [])}
                      onMouseLeave={onClearTrace}
                      onClick={() => handlePinToggle(subject)}
                      className={[
                        'neo-well p-3 space-y-2 cursor-pointer transition-all',
                        disp === 'does_not_have' ? 'opacity-50' : '',
                        isSelected ? 'border-info/70 ring-1 ring-info/35' : 'hover:border-info/45',
                      ].join(' ')}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`beacon ${c.severity}`} aria-hidden="true" />
                            <span className="text-xs font-bold text-bright">{c.name}</span>
                            <span className="sig-chip info font-data">{c.icd10}</span>
                            <span className="sig-chip violet">{c.hcc}</span>
                            <span className="sig-chip nominal">{c.confidence}% conf</span>
                            {isPinned && <span className="sig-chip info text-[8.5px]">PINNED</span>}
                          </div>
                          <p className="text-xs text-dim mt-1 leading-relaxed">{c.summary}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalSubject(subject);
                          }}
                          className="neo-btn p-1 flex-shrink-0"
                          title="Open full evidence dossier modal"
                          aria-label={`Open full evidence modal for ${c.name}`}
                        >
                          <Maximize2 size={10} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {c.evidenceTags.map((tag) => (
                          <span key={tag} className="sig-chip caution font-data">
                            {tag}
                          </span>
                        ))}
                        <span className="text-[10px] text-ghost ml-1">{c.guideline}</span>
                      </div>

                      <div
                        className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-edge/25"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[11px] font-medium text-emerald truncate max-w-[260px]">
                          {c.recommendedAction}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDisposition(c.conditionId, c.name, 'accepted')}
                            className={`neo-btn py-1 px-2 text-[11px] ${staged ? 'neo-btn-optimal' : ''}`}
                          >
                            <Check size={11} aria-hidden="true" />
                            <span>{staged ? 'Staged to Problem List' : 'Accept & Stage'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDisposition(c.conditionId, c.name, 'snoozed')}
                            className={`neo-btn py-1 px-2 text-[11px] ${disp === 'snoozed' ? 'is-active' : ''}`}
                            title="Snooze for 90 days"
                          >
                            <Clock size={11} aria-hidden="true" />
                            <span>Snooze</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDisposition(c.conditionId, c.name, 'does_not_have')}
                            className={`neo-btn py-1 px-2 text-[11px] ${disp === 'does_not_have' ? 'neo-btn-critical' : ''}`}
                            title="Mark as Does Not Have"
                          >
                            <XCircle size={11} aria-hidden="true" />
                            <span>Does Not Have</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Silent Drifts + EHR Listed Problem List */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <section className="neo-surface p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Zap size={13} className="text-amber" aria-hidden="true" />
                  <h2 className="text-xs font-bold text-bright">Silent Drifts &amp; Note Spans</h2>
                </div>
                <span className="sig-chip caution">{cockpit.silentDrifts.length}</span>
              </div>

              {cockpit.silentDrifts.length === 0 && cockpit.extractedFacts.length === 0 ? (
                <div className="neo-well p-3 text-xs text-dim">
                  No occult lab velocities or uncoded note facts detected.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {cockpit.silentDrifts.map((d) => {
                    const subject: EvidenceSubject = { kind: 'drift', item: d };
                    const isSelected = activeSubjectId === getSubjectId(subject);
                    return (
                      <div
                        key={`${d.analyte}-${d.code}`}
                        onMouseEnter={() => handleHoverSubject(subject, [d.analyte], [])}
                        onMouseLeave={onClearTrace}
                        onClick={() => handlePinToggle(subject)}
                        className={[
                          'neo-well p-2.5 flex items-start justify-between gap-2 cursor-pointer transition-all',
                          isSelected ? 'border-amber/70 ring-1 ring-amber/35' : 'hover:border-amber/45',
                        ].join(' ')}
                      >
                        <div>
                          <span className="text-[10px] font-data font-bold text-amber uppercase">
                            {d.code.replace(/_/g, ' ')}
                          </span>
                          <p className="text-[11px] text-bright mt-0.5">{d.detail}</p>
                        </div>
                        <span className="sig-chip caution font-data tabular-nums flex-shrink-0">
                          {d.delta > 0 ? `+${d.delta}` : d.delta}
                        </span>
                      </div>
                    );
                  })}

                  {cockpit.extractedFacts.map((f) => (
                    <div key={f.factId} className="neo-well p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9.5px] font-bold uppercase tracking-wider text-info flex items-center gap-1">
                          <Quote size={10} aria-hidden="true" />
                          {f.category.replace(/_/g, ' ')}
                        </span>
                        <span className="sig-chip optimal">{Math.round(f.confidence * 100)}%</span>
                      </div>
                      <blockquote className="text-[11px] italic text-bright border-l-2 border-info pl-2 my-0.5">
                        &ldquo;{f.quoteSpan}&rdquo;
                      </blockquote>
                      <div className="text-[9.5px] font-data text-ghost">
                        {f.sourceDocumentRef} (chars {f.charStart}–{f.charEnd})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="neo-surface p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-bright">EHR Listed Problem List</h2>
                <span className="sig-chip nominal">{cockpit.listedConditions.length}</span>
              </div>
              {cockpit.listedConditions.length === 0 ? (
                <div className="neo-well p-3 text-xs text-dim">No active EHR conditions documented.</div>
              ) : (
                <div className="space-y-1.5">
                  {cockpit.listedConditions.map((c) => (
                    <div key={c.conditionId} className="neo-well p-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-bright">{c.name}</span>
                          <span className="font-data text-[10px] text-dim">{c.icd10}</span>
                        </div>
                        <p className="text-[10.5px] text-dim mt-0.5 line-clamp-2">{c.summary}</p>
                      </div>
                      <span
                        className={`sig-chip flex-shrink-0 ${
                          c.controlStatus === 'controlled'
                            ? 'optimal'
                            : c.controlStatus === 'suboptimal'
                              ? 'caution'
                              : 'info'
                        }`}
                      >
                        {c.controlStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Right 5 Cols (Sticky): Live 100% Transparent Evidence & Provenance Dossier (#1) */}
        <aside className="lg:col-span-5 lg:sticky lg:top-2 self-start">
          <EvidenceDossierPanel
            subject={activeSubject}
            cockpit={cockpit}
            pinned={Boolean(pinnedSubject)}
            onTogglePin={() => {
              if (pinnedSubject) {
                setPinnedSubject(null);
              } else if (activeSubject) {
                setPinnedSubject(activeSubject);
              }
            }}
            onExpandModal={() => activeSubject && setModalSubject(activeSubject)}
            actions={dossierActions}
          />
        </aside>
      </div>

      {/* Expandable Full-Transparency Provenance Modal (#2) */}
      <EvidenceDossierModal
        subject={modalSubject}
        cockpit={cockpit}
        onClose={() => setModalSubject(null)}
        actions={dossierActions}
      />
    </div>
  );
}

// =============================================================================
// 3. Zero-Click Hover-Morphing 2×2 Organ Lab Workbench + Flowsheet (pt-labs)
// =============================================================================

export function PatientLabsSection({
  cockpit,
  simulation,
  trace,
  onSetTrace,
  onClearTrace,
}: PatientSectionCommonProps) {
  const patientId = cockpit.patient.id;
  const {
    autoHoverMorph,
    toggleAutoHoverMorph,
    compareAllLocked,
    toggleCompareAllLocked,
    patientMemory,
  } = useCockpitStore();

  const [viewMode, setViewMode] = useState<'workbench' | 'flowsheet'>('workbench');
  const [hoveredPanel, setHoveredPanel] = useState<string | null>(null);
  const [pinnedPanels, setPinnedPanels] = useState<Record<string, boolean>>({});
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const handlePanelEnter = (key: string) => {
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    setHoveredPanel(key);
  };

  const handlePanelLeave = (key: string) => {
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      setHoveredPanel((cur) => (cur === key ? null : cur));
    }, 120);
  };

  const mem = patientMemory[patientId];
  const hasSim = Boolean(simulation && mem && mem.activeInterventions.length > 0);

  const togglePin = (key: string) => {
    setPinnedPanels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-3">
      {/* Workbench Control Bar (Prose-Free) */}
      <div className="neo-surface px-3 py-2 flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
            Laboratory &amp; Vitals
          </span>
          <h2 className="text-sm font-bold text-bright">Organ-System Lab Workbench</h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="tier-switcher" role="tablist" aria-label="Lab view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'workbench'}
              onClick={() => setViewMode('workbench')}
              className={`tier-tab ${viewMode === 'workbench' ? 'is-active' : ''}`}
            >
              <FlaskConical size={12} aria-hidden="true" />
              <span>2×2 Organ Workbench</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'flowsheet'}
              onClick={() => setViewMode('flowsheet')}
              className={`tier-tab ${viewMode === 'flowsheet' ? 'is-active' : ''}`}
            >
              <Grid3x3 size={12} aria-hidden="true" />
              <span>Flowsheet Table View</span>
            </button>
          </div>

          {viewMode === 'workbench' && (
            <>
              <button
                type="button"
                onClick={toggleAutoHoverMorph}
                className={`neo-btn ${autoHoverMorph ? 'is-active' : ''}`}
              >
                <Zap size={11} aria-hidden="true" />
                <span>Hover-Agg: {autoHoverMorph ? 'ON' : 'OFF'}</span>
                <span className="neo-kbd">A</span>
              </button>
              <button
                type="button"
                onClick={toggleCompareAllLocked}
                className={`neo-btn ${compareAllLocked ? 'is-active' : ''}`}
              >
                <Layers size={11} aria-hidden="true" />
                <span>Compare All</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Epic / Cerner Clinical Review Flowsheet */}
      {viewMode === 'flowsheet' ? (
        <LabsVitalsTab patientId={patientId} embedded />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {cockpit.organPanels.map((panel: CockpitOrganPanel) => {
            const isPinned = Boolean(pinnedPanels[panel.key]);
            const isMorphed =
              compareAllLocked ||
              isPinned ||
              (autoHoverMorph && hoveredPanel === panel.key);
            const panelLit = panel.analytes.some((a) => trace.analytes.has(a.key));

            return (
              <article
                key={panel.key}
                data-organ-panel={panel.key}
                data-morphed={String(isMorphed)}
                data-evidence-lit={litAttr(panelLit, trace.tone)}
                onMouseEnter={() => handlePanelEnter(panel.key)}
                onMouseLeave={() => handlePanelLeave(panel.key)}
                className="neo-surface p-3.5 flex flex-col gap-3"
              >
                {/* Organ Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`beacon ${panel.severity}`} aria-hidden="true" />
                      <h3 className="text-xs font-bold text-bright">{panel.title}</h3>
                      <span className={`sig-chip ${isMorphed ? 'info' : 'nominal'}`}>
                        {isMorphed ? 'Z-SCORE OVERLAY' : 'SPARKLINES'}
                      </span>
                    </div>
                    <p className="text-[11px] text-dim mt-0.5">{panel.headline}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePin(panel.key)}
                    className={`neo-btn flex-shrink-0 ${isPinned ? 'is-active' : ''}`}
                    title={isPinned ? 'Unpin aggregated overlay' : 'Pin aggregated overlay'}
                    aria-label={`${isPinned ? 'Unpin' : 'Pin'} ${panel.title} chart`}
                  >
                    {isPinned ? <PinOff size={11} /> : <Pin size={11} />}
                    <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                  </button>
                </div>

                {/* Derived Index Badges */}
                {panel.derivedBadges.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {panel.derivedBadges.map((b) => (
                      <span key={b.label} className={`sig-chip ${b.tone}`}>
                        {b.label}: {b.value}
                      </span>
                    ))}
                  </div>
                )}

                {/* Hover-Morphing Viewport: Stable min-height prevents cursor-leave flicker */}
                <div className="min-h-[250px] flex flex-col justify-center">
                {isMorphed ? (
                  <div className="neo-well-deep p-2.5 space-y-2">
                    <AggregatedOrganChartSVG
                      panel={panel}
                      projectedAnalytes={simulation?.projectedAnalytes}
                      hasSim={hasSim}
                    />
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-edge/20">
                      {panel.analytes.map((a) => (
                        <span
                          key={a.key}
                          className={`sig-chip ${
                            a.status.includes('critical')
                              ? 'critical'
                              : a.status !== 'normal'
                                ? 'caution'
                                : 'nominal'
                          }`}
                        >
                          {a.shortName}: {formatAnalyteValue(a.key, a.latestValue)} {a.unit}
                          {a.deltaText ? ` (${a.deltaText})` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {panel.analytes.map((a) => {
                      const isLit = trace.analytes.has(a.key);
                      const projVal = hasSim ? simulation?.projectedAnalytes[a.key] ?? null : null;
                      return (
                        <div
                          key={a.key}
                          data-evidence-lit={litAttr(isLit, trace.tone)}
                          className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-bright truncate">
                                {a.shortName}
                              </span>
                              <span className="text-[10px] text-ghost hidden sm:inline">
                                Ref {a.refLow}–{a.refHigh} {a.unit}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 flex-shrink-0">
                            <MicroSparklineSVG
                              analyte={a}
                              projectedValue={projVal}
                              hasSim={hasSim}
                            />
                            <div className="text-right min-w-[68px]">
                              <div
                                className={`font-data text-xs font-bold tabular-nums ${
                                  a.status.includes('critical')
                                    ? 'text-crimson'
                                    : a.status !== 'normal'
                                      ? 'text-amber'
                                      : 'text-bright'
                                }`}
                              >
                                {formatAnalyteValue(a.key, a.latestValue)}
                                {hasSim && projVal != null && Math.abs(projVal - a.latestValue) > 0.05 && (
                                  <span className="text-emerald">
                                    {' '}→ {formatAnalyteValue(a.key, projVal)}
                                  </span>
                                )}
                              </div>
                              <div className="text-[9.5px] font-data text-ghost">
                                {a.deltaText || a.unit}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                </div>

                {/* Ranked Differentials with Causal Analyte Tracing */}
                {panel.differentials.length > 0 && (
                  <div className="pt-2 border-t border-edge/25 space-y-1.5">
                    <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-dim">
                      Ranked Differential Synthesis
                    </div>
                    {panel.differentials.map((ddx) => (
                      <div
                        key={ddx.id}
                        onMouseEnter={() => onSetTrace(ddx.linkedAnalytes, [], 'true')}
                        onMouseLeave={onClearTrace}
                        className="neo-well px-2.5 py-2 space-y-1 cursor-default hover:border-info/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-bright">
                            #{ddx.rank} {ddx.diagnosis}{' '}
                            <span className="font-data text-[10px] text-info">({ddx.icd10})</span>
                          </span>
                          <span className={`sig-chip ${ddx.tone}`}>
                            {ddx.confidencePct}%
                          </span>
                        </div>
                        <p className="text-[11px] text-dim leading-snug">{ddx.rationale}</p>
                        <div className="flex items-center gap-1 flex-wrap">
                          {ddx.evidenceTags.map((t) => (
                            <span key={t} className="sig-chip nominal">
                              {t}
                            </span>
                          ))}
                          <span className="text-[10px] text-ghost ml-1">{ddx.guideline}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 4. Live What-If Therapy Simulator (pt-simulator)
// =============================================================================

export function PatientSimulatorSection({
  cockpit,
  simulation,
  simLoading,
  onSetTrace,
  onClearTrace,
}: PatientSectionCommonProps) {
  const patientId = cockpit.patient.id;
  const {
    patientMemory,
    togglePatientIntervention,
    stagePatientBundle,
    clearPatientStaging,
    setDrawerOpen,
  } = useCockpitStore();

  const mem = patientMemory[patientId] ?? {
    activeInterventions: [],
    stagedConditions: [],
    stagedPrevention: [],
  };
  const hasSim = Boolean(simulation && mem.activeInterventions.length > 0);

  const allAnalytes = cockpit.organPanels.flatMap((p) => p.analytes);
  const changedAnalytes = hasSim && simulation
    ? allAnalytes.filter((a) => {
        const pv = simulation.projectedAnalytes[a.key];
        return pv != null && Math.abs(pv - a.latestValue) > 0.05;
      })
    : [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left 7 cols: Interactive Evidence-Based Intervention Toggles */}
      <section className="xl:col-span-7 neo-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-emerald">
              Deterministic +6M Model
            </span>
            <h2 className="text-sm font-bold text-bright">
              What-If Therapy &amp; Deprescribing Simulator
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                stagePatientBundle(patientId, {
                  interventions: cockpit.interventions.map((i) => i.id),
                })
              }
              className="neo-btn neo-btn-optimal"
            >
              <Sparkles size={11} aria-hidden="true" />
              <span>Select All</span>
            </button>
            <button
              type="button"
              onClick={() => clearPatientStaging(patientId)}
              className="neo-btn"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {cockpit.interventions.map((opt) => {
            const active = mem.activeInterventions.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => togglePatientIntervention(patientId, opt.id)}
                onMouseEnter={() => onSetTrace(opt.linkedAnalytes, [], 'optimal')}
                onMouseLeave={onClearTrace}
                className={[
                  'w-full text-left neo-well p-3 flex items-start justify-between gap-3 transition-all',
                  active ? 'border-emerald/60 bg-emerald/5' : 'hover:border-info/40',
                ].join(' ')}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] font-bold ${
                        active
                          ? 'bg-emerald/20 border-emerald text-emerald'
                          : 'border-edge text-ghost'
                      }`}
                      aria-hidden="true"
                    >
                      {active ? '✓' : ''}
                    </span>
                    <span className="text-xs font-bold text-bright">{opt.title}</span>
                    <span className="sig-chip info">{opt.guideline}</span>
                  </div>
                  <p className="text-[11px] text-dim leading-snug">{opt.description}</p>
                  <div className="flex items-center gap-2 flex-wrap text-[10.5px]">
                    <span className="text-emerald font-semibold">{opt.impactSummary}</span>
                    {opt.safetyGuardrail && (
                      <span className="text-amber">· Guardrail: {opt.safetyGuardrail}</span>
                    )}
                  </div>
                </div>
                <span className={`sig-chip flex-shrink-0 ${active ? 'optimal' : 'nominal'}`}>
                  {active ? 'ACTIVE' : 'TOGGLE'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Right 5 cols: Live Projected Outcomes Canvas */}
      <section className="xl:col-span-5 space-y-3">
        <div className="neo-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-emerald">
                Deterministic +6 Month Trajectory
              </div>
              <h3 className="text-sm font-bold text-bright">
                {simLoading ? 'Recalculating Risk Models...' : 'Projected Cardiometabolic & Renal Shift'}
              </h3>
            </div>
            {hasSim && simulation && (
              <span className="sig-chip optimal">
                ARR −{simulation.eventsArrPct}%
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 items-center">
            <PreventGaugeSVG
              base={cockpit.derived.prevent}
              projected={simulation?.projectedDerived.prevent}
              hasSim={hasSim}
            />
            <KdigoMatrixSVG
              base={cockpit.derived.kdigo}
              projected={simulation?.projectedKdigo}
              hasSim={hasSim}
            />
          </div>

          {/* Projected Vitals */}
          {hasSim && simulation && (
            <div className="grid grid-cols-3 gap-2">
              <div className="neo-well p-2 text-center">
                <div className="text-[9.5px] text-dim uppercase font-bold">BP Target</div>
                <div className="font-data text-xs font-bold text-emerald mt-0.5 tabular-nums">
                  {Math.round(simulation.projectedVitals.sbp)}/{Math.round(simulation.projectedVitals.dbp)}
                </div>
                <div className="text-[9.5px] text-ghost">
                  from {cockpit.vitals.sbp ?? '—'}/{cockpit.vitals.dbp ?? '—'}
                </div>
              </div>
              <div className="neo-well p-2 text-center">
                <div className="text-[9.5px] text-dim uppercase font-bold">Weight</div>
                <div className="font-data text-xs font-bold text-emerald mt-0.5 tabular-nums">
                  {simulation.projectedVitals.weightKg.toFixed(1)} kg
                </div>
                <div className="text-[9.5px] text-ghost">
                  from {cockpit.vitals.weightKg?.toFixed(1) ?? '—'} kg
                </div>
              </div>
              <div className="neo-well p-2 text-center">
                <div className="text-[9.5px] text-dim uppercase font-bold">BMI</div>
                <div className="font-data text-xs font-bold text-emerald mt-0.5 tabular-nums">
                  {simulation.projectedVitals.bmi.toFixed(1)}
                </div>
                <div className="text-[9.5px] text-ghost">
                  from {cockpit.vitals.bmi?.toFixed(1) ?? '—'}
                </div>
              </div>
            </div>
          )}

          {/* Projected Lab Shifts */}
          {changedAnalytes.length > 0 && simulation && (
            <div className="space-y-1.5">
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-dim">
                Projected Biomarker Migration (+6m)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {changedAnalytes.map((a) => (
                  <div key={a.key} className="neo-well px-2.5 py-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-bright">{a.shortName}</span>
                    <span className="font-data tabular-nums">
                      <span className="text-dim">{formatAnalyteValue(a.key, a.latestValue)}</span>
                      <span className="text-emerald font-bold">
                        {' '}→ {formatAnalyteValue(a.key, simulation.projectedAnalytes[a.key])}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Safety Guardrails */}
          {hasSim && simulation && simulation.safetyGuardrails.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-edge/25">
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-amber">
                Layer 4 Monitoring Guardrails
              </div>
              {simulation.safetyGuardrails.map((g, idx) => (
                <div key={idx} className="neo-well px-2.5 py-1.5 text-[11px] flex items-start gap-2">
                  <span className={`beacon mt-1 ${g.tone}`} aria-hidden="true" />
                  <div>
                    <span className="font-semibold text-bright">{g.label}: </span>
                    <span className="text-dim">{g.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="neo-btn neo-btn-optimal w-full justify-center"
          >
            Review &amp; Commit Simulated Plan in To-Do Drawer →
          </button>
        </div>
      </section>
    </div>
  );
}

// =============================================================================
// 5. Dual-Ring Prevention Radar + 45 Disease Bundles (pt-prevention)
// =============================================================================

export function PatientPreventionSection({ cockpit }: PatientSectionCommonProps) {
  const patientId = cockpit.patient.id;
  const { patientMemory, togglePatientPrevention } = useCockpitStore();
  const [hoveredPrev, setHoveredPrev] = useState<string | null>(null);
  const [showLegacyBundles, setShowLegacyBundles] = useState(false);

  const mem = patientMemory[patientId] ?? {
    activeInterventions: [],
    stagedConditions: [],
    stagedPrevention: [],
  };
  const stagedSet = new Set(mem.stagedPrevention);
  const general = cockpit.preventionItems.filter((p) => p.category === 'general');
  const specific = cockpit.preventionItems.filter((p) => p.category === 'specific');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 4 cols: Interactive Dual-Ring Radar */}
        <section className="xl:col-span-4 neo-surface p-4 flex flex-col items-center justify-between gap-3">
          <div className="w-full">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
              Dual-Ring Horizon Radar
            </div>
            <h2 className="text-sm font-bold text-bright">
              Prevention &amp; Disease-Modifying Pillars
            </h2>
          </div>

          <PreventionRadarSVG
            items={cockpit.preventionItems}
            stagedIds={stagedSet}
            hoveredId={hoveredPrev}
            onHover={setHoveredPrev}
            onToggleStage={(id) => togglePatientPrevention(patientId, id)}
          />

          <div className="w-full flex items-center justify-center gap-3 text-[10.5px] text-dim">
            <span className="flex items-center gap-1"><span className="beacon critical" /> Overdue</span>
            <span className="flex items-center gap-1"><span className="beacon caution" /> Due Soon</span>
            <span className="flex items-center gap-1"><span className="beacon optimal" /> Staged / Closed</span>
          </div>
        </section>

        {/* Right 8 cols: General & Specific Prevention Lists */}
        <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[
            { title: 'General USPSTF / ACIP Screening', items: general },
            { title: 'Disease-Specific Modifiers (KDIGO / ADA / AHA)', items: specific },
          ].map((col) => (
            <section key={col.title} className="neo-surface p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-bright flex items-center gap-1.5">
                  <HeartPulse size={13} className="text-info" aria-hidden="true" />
                  <span>{col.title}</span>
                </h3>
                <span className="sig-chip nominal">{col.items.length}</span>
              </div>

              <div className="space-y-2">
                {col.items.map((item) => {
                  const staged = stagedSet.has(item.id);
                  const isHov = hoveredPrev === item.id;
                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setHoveredPrev(item.id)}
                      onMouseLeave={() => setHoveredPrev(null)}
                      data-evidence-lit={isHov ? 'true' : undefined}
                      className="neo-well p-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`beacon ${staged ? 'optimal' : item.tone}`} aria-hidden="true" />
                            <span className="text-xs font-semibold text-bright">{item.title}</span>
                          </div>
                          <p className="text-[10.5px] text-dim mt-0.5">{item.detail}</p>
                        </div>
                        <span className={`sig-chip flex-shrink-0 ${staged ? 'optimal' : item.tone}`}>
                          {staged ? 'STAGED' : item.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-edge/20">
                        <span className="text-[10px] font-data text-ghost">
                          {item.authority} · Grade {item.grade}
                        </span>
                        {item.status !== 'up_to_date' && (
                          <button
                            type="button"
                            onClick={() => togglePatientPrevention(patientId, item.id)}
                            className={`neo-btn ${staged ? 'neo-btn-optimal' : ''}`}
                          >
                            {staged ? '✓ Order Staged' : `+ ${item.recommendedOrder}`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* Preserved Medgnosis 45-Disease Care-Gap Bundles Accordion */}
      <section className="neo-surface p-3.5 space-y-3">
        <button
          type="button"
          onClick={() => setShowLegacyBundles((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left"
          aria-expanded={showLegacyBundles}
        >
          <div className="flex items-center gap-2">
            {showLegacyBundles ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <span className="text-xs font-bold text-bright">
              Medgnosis Clinical Care-Gap Bundles (45 Disease Protocols &amp; Order Resolution)
            </span>
          </div>
          <span className="sig-chip info">
            {showLegacyBundles ? 'Expanded' : 'Expand Full Registry'}
          </span>
        </button>

        {showLegacyBundles && (
          <div className="pt-2 border-t border-edge/25">
            <CareGapsTab patientId={patientId} />
          </div>
        )}
      </section>
    </div>
  );
}

// =============================================================================
// 6. Active Meds, OTC Extracted Spans, Toxicity Matrix & Allergies (pt-meds)
// =============================================================================

export function PatientMedsSection({
  cockpit,
  trace,
  onSetTrace,
  onClearTrace,
}: PatientSectionCommonProps) {
  const [showFullAllergies, setShowFullAllergies] = useState(false);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Medications & Real-Time Toxicity */}
        <section className="xl:col-span-8 neo-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                Pharmacotherapy
              </span>
              <h2 className="text-sm font-bold text-bright">
                Active Regimen &amp; OTC Extraction
              </h2>
              <span className="sig-chip nominal font-data">
                eGFR {cockpit.derived.ckdEpiEgfr ?? '—'} · CrCl {cockpit.derived.cockcroftGault ?? '—'}
              </span>
            </div>
            <span className="sig-chip info">{cockpit.medications.length} AGENTS</span>
          </div>

          {cockpit.medications.length === 0 ? (
            <div className="neo-well p-4 text-xs text-dim">No active medications recorded.</div>
          ) : (
            <div className="space-y-2">
              {cockpit.medications.map((m) => {
                const isLit = trace.meds.has(m.medId);
                return (
                  <div
                    key={m.medId}
                    data-evidence-lit={litAttr(isLit, trace.tone)}
                    onMouseEnter={() => onSetTrace([], [m.medId], m.toxicityBadge ? 'critical' : 'true')}
                    onMouseLeave={onClearTrace}
                    className="neo-well p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-bright">{m.name}</span>
                          <span className="sig-chip nominal">{m.drugClass}</span>
                          <span
                            className={`sig-chip ${
                              m.source === 'medgemma_extracted' ? 'violet' : 'nominal'
                            }`}
                          >
                            {m.source === 'medgemma_extracted'
                              ? 'Extracted from Note'
                              : m.source === 'pbm_dispense'
                                ? 'PBM Dispense'
                                : 'EHR Structured'}
                          </span>
                        </div>
                        <p className="text-[11px] text-dim mt-0.5">{m.doseText}</p>
                      </div>
                      {m.toxicityBadge && (
                        <span className={`sig-chip ${m.toxicityBadge.tone}`}>
                          ⚠ {m.toxicityBadge.label}
                        </span>
                      )}
                    </div>
                    {m.quoteSpan && (
                      <blockquote className="text-[11px] italic text-bright border-l-2 border-violet pl-2">
                        &ldquo;{m.quoteSpan}&rdquo;
                        {m.sourceRef && (
                          <span className="not-italic text-ghost ml-2 font-data text-[10px]">
                            ({m.sourceRef})
                          </span>
                        )}
                      </blockquote>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right 4 cols: Renal Dosing Parameters & Severity-Bordered Allergies */}
        <div className="xl:col-span-4 space-y-3.5">
          <section className="neo-surface p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-bright uppercase tracking-wider">
              Pharmacokinetic Guardrails
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="neo-well p-2.5">
                <div className="text-[9.5px] text-dim uppercase font-bold">CKD-EPI 2021</div>
                <div className="font-data text-sm font-bold text-bright tabular-nums mt-0.5">
                  {cockpit.derived.ckdEpiEgfr ?? '—'}{' '}
                  <span className="text-[10px] font-normal text-ghost">mL/min</span>
                </div>
              </div>
              <div className="neo-well p-2.5">
                <div className="text-[9.5px] text-dim uppercase font-bold">Cockcroft-Gault</div>
                <div className="font-data text-sm font-bold text-bright tabular-nums mt-0.5">
                  {cockpit.derived.cockcroftGault ?? '—'}{' '}
                  <span className="text-[10px] font-normal text-ghost">mL/min</span>
                </div>
              </div>
              <div className="neo-well p-2.5">
                <div className="text-[9.5px] text-dim uppercase font-bold">FIB-4 Hepatic</div>
                <div className="font-data text-sm font-bold text-bright tabular-nums mt-0.5">
                  {cockpit.derived.fib4 ?? '—'}
                </div>
              </div>
              <div className="neo-well p-2.5">
                <div className="text-[9.5px] text-dim uppercase font-bold">CHA₂DS₂-VASc</div>
                <div className="font-data text-sm font-bold text-bright tabular-nums mt-0.5">
                  {cockpit.derived.cha2ds2Vasc ?? 'N/A'}
                </div>
              </div>
            </div>
          </section>

          <section className="neo-surface p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-bright uppercase tracking-wider">
                Allergies &amp; Intolerances
              </h3>
              <span className={`sig-chip ${cockpit.allergies.length > 0 ? 'caution' : 'optimal'}`}>
                {cockpit.allergies.length > 0 ? `${cockpit.allergies.length} RECORDED` : 'NKDA'}
              </span>
            </div>

            {cockpit.allergies.length === 0 ? (
              <div className="neo-well p-3 text-xs text-emerald">
                No Known Drug Allergies (NKDA) documented.
              </div>
            ) : (
              <div className="space-y-1.5">
                {cockpit.allergies.map((a) => {
                  const isHigh = /severe|anaphyl|life/i.test(a.severity);
                  return (
                    <div
                      key={a.id}
                      className={`neo-well p-2.5 border-l-4 ${
                        isHigh ? 'border-l-crimson' : 'border-l-amber'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-bright">{a.substance}</span>
                        <span className={`sig-chip ${isHigh ? 'critical' : 'caution'}`}>
                          {a.severity}
                        </span>
                      </div>
                      <p className="text-[11px] text-dim mt-0.5">
                        Reaction: {a.reaction} · Class: {a.drugClass}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowFullAllergies((v) => !v)}
              className="neo-btn w-full justify-center"
            >
              {showFullAllergies ? 'Hide Full EHR Allergies Registry' : 'Open Full EHR Allergies Registry'}
            </button>
          </section>
        </div>
      </div>

      {showFullAllergies && (
        <div className="neo-surface p-3.5">
          <AllergiesTab patientId={cockpit.patient.id} />
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 7. Longitudinal Vitals, Progress Notes, Outside Reports & Encounters (pt-context)
// =============================================================================

export function PatientContextSection({
  cockpit,
  simulation,
}: PatientSectionCommonProps) {
  const patientId = cockpit.patient.id;
  const { patientMemory, autoHoverMorph, compareAllLocked } = useCockpitStore();
  const [subTab, setSubTab] = useState<'summary' | 'documents' | 'encounters'>('summary');
  const [vitalsHovered, setVitalsHovered] = useState(false);
  const [vitalsPinned, setVitalsPinned] = useState(false);
  const vitalsLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mem = patientMemory[patientId];
  const hasSim = Boolean(simulation && mem && mem.activeInterventions.length > 0);
  const showVitalsGraph =
    compareAllLocked || vitalsPinned || (autoHoverMorph && vitalsHovered);

  useEffect(() => {
    return () => {
      if (vitalsLeaveTimerRef.current) clearTimeout(vitalsLeaveTimerRef.current);
    };
  }, []);

  const handleVitalsEnter = () => {
    if (vitalsLeaveTimerRef.current) clearTimeout(vitalsLeaveTimerRef.current);
    setVitalsHovered(true);
  };

  const handleVitalsLeave = () => {
    if (vitalsLeaveTimerRef.current) clearTimeout(vitalsLeaveTimerRef.current);
    vitalsLeaveTimerRef.current = setTimeout(() => setVitalsHovered(false), 120);
  };

  return (
    <div className="space-y-4">
      {/* Sub-Navigation Switcher preserving legacy Documents & Encounters */}
      <div className="neo-surface p-3 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <FileSearch size={15} className="text-info" aria-hidden="true" />
          <h2 className="text-sm font-bold text-bright">
            Longitudinal Context, Progress Notes &amp; Historical Record
          </h2>
        </div>
        <div className="tier-switcher" role="tablist" aria-label="Context sub-views">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'summary'}
            onClick={() => setSubTab('summary')}
            className={`tier-tab ${subTab === 'summary' ? 'is-active' : ''}`}
          >
            Vitals &amp; Progress Notes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'documents'}
            onClick={() => setSubTab('documents')}
            className={`tier-tab ${subTab === 'documents' ? 'is-active' : ''}`}
          >
            Documents &amp; Reports
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'encounters'}
            onClick={() => setSubTab('encounters')}
            className={`tier-tab ${subTab === 'encounters' ? 'is-active' : ''}`}
          >
            Encounter History
          </button>
        </div>
      </div>

      {subTab === 'documents' && <DocumentsReportsTab patientId={patientId} />}
      {subTab === 'encounters' && <EncountersTab patientId={patientId} />}

      {subTab === 'summary' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <section
            data-vitals-morph-card="true"
            data-morphed={String(showVitalsGraph)}
            onMouseEnter={handleVitalsEnter}
            onMouseLeave={handleVitalsLeave}
            className="xl:col-span-6 neo-surface p-4 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-info">
                  Longitudinal Hemodynamics &amp; Anthropometrics · Hover Card for Graph
                </div>
                <h3 className="text-sm font-bold text-bright">
                  BP, Weight &amp; BMI History (Full 4-Digit Years)
                </h3>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {cockpit.vitals.homeSbp && (
                  <span className="sig-chip caution font-data">
                    Home BP {cockpit.vitals.homeSbp}/{cockpit.vitals.homeDbp}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setVitalsPinned((p) => !p)}
                  className={`neo-btn px-2.5 py-1 text-[10.5px] ${vitalsPinned ? 'is-active' : ''}`}
                  aria-label={vitalsPinned ? 'Unpin longitudinal vitals graph' : 'Pin longitudinal vitals graph'}
                >
                  {vitalsPinned ? <PinOff size={11} /> : <Pin size={11} />}
                  <span>{vitalsPinned ? 'Pinned' : 'Pin Graph'}</span>
                </button>
              </div>
            </div>

            <div className="min-h-[240px] flex flex-col justify-center">
              {showVitalsGraph || cockpit.vitals.history.length === 0 ? (
                <div className="neo-well-deep p-2.5">
                  <LongitudinalVitalsChartSVG
                    history={cockpit.vitals.history}
                    projectedVitals={simulation?.projectedVitals}
                    hasSim={hasSim}
                  />
                </div>
              ) : (
                <div className="neo-well overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-edge/30 text-[10px] uppercase tracking-wider text-dim">
                        <th className="py-2 px-3 text-left font-bold">Date (Year)</th>
                        <th className="py-2 px-3 text-left font-bold">Clinic BP</th>
                        <th className="py-2 px-3 text-left font-bold">Weight</th>
                        <th className="py-2 px-3 text-left font-bold">BMI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge/20 font-data tabular-nums">
                      {cockpit.vitals.history.map((pt, idx) => (
                        <tr key={`${pt.date}-${idx}`} className="hover:bg-s2/40">
                          <td className="py-2 px-3 font-semibold text-bright">{pt.label}</td>
                          <td
                            className={`py-2 px-3 font-bold ${
                              (pt.sbp ?? 0) >= 140 ? 'text-crimson' : 'text-bright'
                            }`}
                          >
                            {pt.sbp != null && pt.dbp != null ? `${pt.sbp}/${pt.dbp} mmHg` : '—'}
                          </td>
                          <td className="py-2 px-3 text-dim">
                            {pt.weightKg != null ? `${pt.weightKg.toFixed(1)} kg` : '—'}
                          </td>
                          <td className="py-2 px-3 text-dim">
                            {pt.bmi != null ? `${pt.bmi.toFixed(1)} kg/m²` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[10px] font-data text-ghost pt-1 border-t border-edge/20">
              <span>
                {showVitalsGraph
                  ? 'LONGITUDINAL VITALS GRAPH ACTIVE'
                  : autoHoverMorph
                    ? 'HOVER ANYWHERE ON CARD → LONGITUDINAL VITALS GRAPH'
                    : 'CLICK PIN GRAPH TO VIEW LONGITUDINAL TRAJECTORY'}
              </span>
              <span className="text-info">{cockpit.vitals.history.length} Visits</span>
            </div>
          </section>

          <section className="xl:col-span-6 neo-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-violet">
                  Provenance-Grounded Prose Synthesis
                </div>
                <h3 className="text-sm font-bold text-bright">
                  Recent Clinical &amp; Intake Notes ({cockpit.progressNotes.length})
                </h3>
              </div>
              <span className="sig-chip optimal">
                {cockpit.extractedFacts.length} VERIFIED SPANS
              </span>
            </div>

            {cockpit.progressNotes.length === 0 ? (
              <div className="neo-well p-4 text-xs text-dim">
                No unstructured clinical notes indexed yet. Switch to Documents &amp; Reports for outside records.
              </div>
            ) : (
              <div className="space-y-2.5">
                {cockpit.progressNotes.map((n) => (
                  <article key={n.id} className="neo-well p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-bright">{n.title}</span>
                      <span className="text-[10px] font-data text-ghost">
                        {n.date} · {n.author}
                      </span>
                    </div>
                    <p className="text-xs text-dim leading-relaxed">{n.excerpt}</p>
                  </article>
                ))}
              </div>
            )}

            {cockpit.extractedFacts.length > 0 && (
              <div className="pt-2 border-t border-edge/25 space-y-1.5">
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-info">
                  Extracted Evidence Spans Highlighted for Clinician Verification
                </div>
                {cockpit.extractedFacts.map((f) => (
                  <div key={f.factId} className="neo-surface-sm px-2.5 py-2 text-xs">
                    <span className={`font-semibold ${toneTextClass('info')}`}>
                      [{f.category.replace(/_/g, ' ')}]{' '}
                    </span>
                    <span className="italic text-bright">&ldquo;{f.quoteSpan}&rdquo;</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
