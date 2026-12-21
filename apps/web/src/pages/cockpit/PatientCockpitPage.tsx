// =============================================================================
// Medgnosis × Aetheris — Tier 2 Single-Patient Organ-Synthesis Cockpit
// Persistent Patient Telemetry Strip (with always-on hover Longitudinal Vitals),
// 7 priority-ordered clinical views driven by the Left Rail, live What-If
// simulation, cross-panel causal evidence illumination, Grounded Abby Co-Pilot
// slide-over, and clinician-first EHR Staging Dock & To-Do Drawer.
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  FileText,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  CockpitAiSynthesisResponse,
  CockpitPanelCommandResponse,
  CockpitSimulationResult,
} from '@medgnosis/shared';
import {
  usePatientCockpit,
  useSimulatePatient,
  useSynthesizePatient,
} from '../../hooks/useCockpit.js';
import { useCockpitStore } from '../../stores/cockpit.js';
import { useToast } from '../../stores/ui.js';
import { QueryError } from '../../components/QueryError.js';
import { LongitudinalVitalsChartSVG } from '../../components/cockpit/viz/PatientViz.js';
import { PatientTodoDrawer } from './PatientTodoDrawer.js';
import {
  PatientContextSection,
  PatientDeobSection,
  PatientLabsSection,
  PatientMedsSection,
  PatientOverviewSection,
  PatientPreventionSection,
  PatientSimulatorSection,
  type CausalTraceState,
} from './PatientSections.js';

const EMPTY_TRACE: CausalTraceState = {
  analytes: new Set<string>(),
  meds: new Set<string>(),
  tone: 'true',
};

export function PatientCockpitPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();

  const {
    patientSection,
    setPatientSection,
    setActivePatient,
    updateBadges,
    patientMemory,
    autoHoverMorph,
  } = useCockpitStore();

  const { data, isLoading, isError, refetch } = usePatientCockpit(patientId);
  const queryClient = useQueryClient();
  const simMut = useSimulatePatient();
  const synthMut = useSynthesizePatient();
  const toast = useToast();

  // Read cached Panel Command queue for zero-latency Prev / Next huddle stepping
  const { prevPatient, nextPatient } = useMemo(() => {
    const cached = queryClient.getQueriesData<{ data?: CockpitPanelCommandResponse }>({
      queryKey: ['cockpit', 'panel'],
    });
    const panelData = cached.find(([, v]) => v?.data?.leverageNodes?.length)?.[1]?.data;
    const nodes = panelData?.leverageNodes ?? [];
    if (nodes.length < 2 || !patientId) return { prevPatient: null, nextPatient: null };
    const idx = nodes.findIndex((n) => String(n.patientId) === String(patientId));
    if (idx === -1) return { prevPatient: null, nextPatient: null };
    return {
      prevPatient: idx > 0 ? nodes[idx - 1] : null,
      nextPatient: idx < nodes.length - 1 ? nodes[idx + 1] : null,
    };
  }, [queryClient, patientId]);

  const [simulation, setSimulation] = useState<CockpitSimulationResult | null>(null);
  const [aiSynthesis, setAiSynthesis] = useState<CockpitAiSynthesisResponse | null>(null);
  const [vitalsPopoverOpen, setVitalsPopoverOpen] = useState(false);
  const vitalsCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [trace, setTrace] = useState<CausalTraceState>(EMPTY_TRACE);

  useEffect(() => {
    return () => {
      if (vitalsCloseTimerRef.current) clearTimeout(vitalsCloseTimerRef.current);
    };
  }, []);

  const handleVitalsStripEnter = () => {
    if (vitalsCloseTimerRef.current) clearTimeout(vitalsCloseTimerRef.current);
    if (autoHoverMorph) setVitalsPopoverOpen(true);
  };

  const handleVitalsStripLeave = () => {
    if (vitalsCloseTimerRef.current) clearTimeout(vitalsCloseTimerRef.current);
    vitalsCloseTimerRef.current = setTimeout(() => setVitalsPopoverOpen(false), 140);
  };

  const cockpit = data?.data;
  const resolvedId = cockpit?.patient.id ?? patientId ?? '';
  const mem = resolvedId ? patientMemory[resolvedId] : undefined;
  const activeInterventionsKey = (mem?.activeInterventions ?? []).join(',');

  // Sync patient label and Left Rail badge counts whenever patient loads
  useEffect(() => {
    if (!cockpit) return;
    setActivePatient(cockpit.patient.id, cockpit.patient.name);
    updateBadges({
      patientUnlistedCount: cockpit.unlistedConditions.length,
      patientHazardCount: cockpit.safetyHazards.length,
      patientPreventionGaps: cockpit.preventionItems.filter(
        (p) => p.status !== 'up_to_date',
      ).length,
      patientMedCount: cockpit.medications.length,
    });
  }, [cockpit, setActivePatient, updateBadges]);

  // Reset to synthesis overview when switching patients
  useEffect(() => {
    setPatientSection('pt-overview');
    setSimulation(null);
    setAiSynthesis(null);
    setTrace(EMPTY_TRACE);
  }, [patientId, setPatientSection]);

  const handleRunSynthesis = () => {
    if (!resolvedId || synthMut.isPending) return;
    synthMut.mutate(resolvedId, {
      onSuccess: (resp) => {
        if (resp.data) {
          setAiSynthesis(resp.data);
          toast.success(
            resp.data.usedLlm && resp.data.status === 'verified_llm'
              ? `MedGemma synthesis verified (${resp.data.model})`
              : 'Deterministic Layer 4 synthesis ready',
          );
        }
      },
      onError: () => {
        toast.error('Clinical synthesis request failed');
      },
    });
  };

  // Live server-backed What-If simulation whenever active interventions change
  useEffect(() => {
    if (!resolvedId) return;
    const ids = activeInterventionsKey ? activeInterventionsKey.split(',') : [];
    if (ids.length === 0) {
      setSimulation(null);
      return;
    }
    let cancelled = false;
    simMut.mutate(
      { patientId: resolvedId, activeInterventionIds: ids },
      {
        onSuccess: (resp) => {
          if (!cancelled && resp.data) {
            setSimulation(resp.data);
          }
        },
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedId, activeInterventionsKey]);

  const handleSetTrace = useCallback(
    (
      analytes: string[],
      meds: string[] = [],
      tone: 'true' | 'critical' | 'optimal' = 'true',
    ) => {
      setTrace({
        analytes: new Set(analytes),
        meds: new Set(meds),
        tone,
      });
    },
    [],
  );

  const handleClearTrace = useCallback(() => {
    setTrace(EMPTY_TRACE);
  }, []);

  // ── Loading Skeleton ─────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="neo-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="skeleton h-6 w-56 rounded" />
              <div className="skeleton h-3.5 w-80 rounded" />
            </div>
            <div className="skeleton h-10 w-64 rounded-lg" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="neo-surface p-4 space-y-3">
              <div className="skeleton h-4 w-44 rounded" />
              <div className="skeleton h-28 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Error State (Never Render Empty-on-Error) ────────────────────────────
  if (isError || !cockpit) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Link to="/dashboard" className="neo-btn">
            <ArrowLeft size={12} aria-hidden="true" />
            <span>Back to Panel Command</span>
          </Link>
          <Link to="/patients" className="neo-btn">
            <Users size={12} aria-hidden="true" />
            <span>All Patients</span>
          </Link>
        </div>
        <div className="neo-surface p-6">
          <QueryError
            what={`patient clinical cockpit (#${patientId ?? ''})`}
            onRetry={() => void refetch()}
          />
        </div>
      </div>
    );
  }

  const hasSim = Boolean(simulation && mem && mem.activeInterventions.length > 0);
  const isOverview = patientSection === 'pt-overview';
  const levTone =
    cockpit.leverage.score >= 85
      ? 'critical'
      : cockpit.leverage.score >= 65
        ? 'caution'
        : 'info';

  // Prioritize toxicity-flagged medications first so compact header always surfaces hazards
  const headerMeds = [...cockpit.medications].sort((a, b) => {
    const aScore = a.toxicityBadge ? 2 : a.source === 'medgemma_extracted' ? 1 : 0;
    const bScore = b.toxicityBadge ? 2 : b.source === 'medgemma_extracted' ? 1 : 0;
    return bScore - aScore;
  });

  const sectionProps = {
    cockpit,
    simulation,
    simLoading: simMut.isPending,
    trace,
    onSetTrace: handleSetTrace,
    onClearTrace: handleClearTrace,
  };

  return (
    <div className="flex flex-col min-h-full gap-3 pb-2">
      {/* ── Patient Header: Compact Single-Band on Synthesis, 44px Context Bar on Sub-Views ── */}
      {isOverview ? (
        <header className="neo-surface px-3.5 py-2.5 space-y-2">
          {/* Row 1: Nav + Queue Steppers + Identity + Quick Actions */}
          <div className="flex items-center justify-between gap-2.5 flex-wrap">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="neo-btn py-1 px-2"
                title="Return to Tier 1 Panel Command (P)"
              >
                <ArrowLeft size={11} aria-hidden="true" />
                <span>Panel</span>
                <span className="neo-kbd">P</span>
              </button>

              {(prevPatient || nextPatient) && (
                <div className="inline-flex items-center gap-0.5" role="group" aria-label="Panel queue navigation">
                  <button
                    type="button"
                    disabled={!prevPatient}
                    onClick={() => prevPatient && navigate(`/patients/${prevPatient.patientId}`)}
                    className="neo-btn p-1 disabled:opacity-35"
                    title={prevPatient ? `Previous: ${prevPatient.name}` : 'Start of queue'}
                    aria-label="Previous patient in queue"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={!nextPatient}
                    onClick={() => nextPatient && navigate(`/patients/${nextPatient.patientId}`)}
                    className="neo-btn p-1 disabled:opacity-35"
                    title={nextPatient ? `Next: ${nextPatient.name}` : 'End of queue'}
                    aria-label="Next patient in queue"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              )}

              <h1 className="text-base font-extrabold tracking-tight text-bright leading-none whitespace-nowrap">
                {cockpit.patient.name}
              </h1>
              <span
                className="font-data text-[11px] text-dim whitespace-nowrap"
                title={`DOB ${cockpit.patient.dob} · MRN ${cockpit.patient.mrn}`}
              >
                {cockpit.patient.age}
                {cockpit.patient.sex}
              </span>
              <span className={`sig-chip ${levTone} font-data tabular-nums`}>
                LEV {cockpit.leverage.score}
              </span>
              <span className="sig-chip info">{cockpit.patient.ckmStage}</span>
              {cockpit.patient.subflags.slice(0, 1).map((flag) => (
                <span key={flag.label} className={`sig-chip ${flag.tone}`}>
                  {flag.label}
                </span>
              ))}
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-data text-emerald whitespace-nowrap">
                <ShieldCheck size={11} aria-hidden="true" />
                Layer 4 Verified ({cockpit.verification.checksRun} · {cockpit.engineLatencyMs.toFixed(0)}ms)
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={handleRunSynthesis}
                disabled={synthMut.isPending}
                className={`neo-btn py-1 px-2.5 ${aiSynthesis ? 'neo-btn-optimal' : ''}`}
                title="Run grounded MedGemma synthesis with Layer 4 deterministic verification"
              >
                <BrainCircuit size={12} className="text-emerald" aria-hidden="true" />
                <span>{synthMut.isPending ? 'Synthesizing…' : 'MedGemma Synth'}</span>
              </button>

              <Link
                to={`/patients/${cockpit.patient.id}/supernote`}
                state={aiSynthesis ? { aiSynthesis } : undefined}
                className="neo-btn neo-btn-optimal py-1 px-2.5"
                title="Open AI-Augmented EBM SuperNote & FHIR EHR Submission"
              >
                <Sparkles size={12} aria-hidden="true" />
                <span>AI SuperNote</span>
              </Link>
            </div>
          </div>

          {/* Row 2: Single-Line Hoverable Vitals Well + Max-3 Compact High-Signal Meds */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-edge/20 flex-wrap">
            <div
              className="relative"
              onMouseEnter={handleVitalsStripEnter}
              onMouseLeave={handleVitalsStripLeave}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => setVitalsPopoverOpen((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setVitalsPopoverOpen((v) => !v);
                  }
                }}
                aria-expanded={vitalsPopoverOpen}
                className="neo-well px-2.5 py-1 flex items-center gap-2.5 cursor-pointer hover:border-info/50 text-[11px]"
              >
                <Activity size={12} className="text-info flex-shrink-0" aria-hidden="true" />
                <span className="font-data font-bold tabular-nums text-bright">
                  BP{' '}
                  <span className={(cockpit.vitals.sbp ?? 0) >= 140 ? 'text-crimson' : 'text-bright'}>
                    {cockpit.vitals.sbp ?? '—'}/{cockpit.vitals.dbp ?? '—'}
                  </span>
                </span>
                {cockpit.vitals.hr != null && (
                  <span className="font-data text-dim tabular-nums">HR {cockpit.vitals.hr}</span>
                )}
                {cockpit.vitals.bmi != null && (
                  <span className="font-data text-dim tabular-nums">
                    BMI {cockpit.vitals.bmi.toFixed(1)}
                  </span>
                )}
                {cockpit.vitals.weightKg != null && (
                  <span className="font-data text-dim tabular-nums">
                    {cockpit.vitals.weightKg.toFixed(1)} kg
                  </span>
                )}
                <span className="text-[10px] font-semibold text-info ml-1">
                  {autoHoverMorph ? 'Hover 4Y Vitals ▾' : 'Click 4Y Vitals ▾'}
                </span>
              </div>

              {vitalsPopoverOpen && (
                <div className="absolute left-0 top-full pt-2 z-40 w-[440px] max-w-[92vw]">
                  <div className="neo-surface p-3 shadow-2xl border-info/40">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-info">
                        Longitudinal Vitals Telemetry (BP · Weight · BMI)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setVitalsPopoverOpen(false);
                          setPatientSection('pt-context');
                        }}
                        className="text-[10px] text-dim hover:text-bright"
                      >
                        Full Context →
                      </button>
                    </div>
                    <LongitudinalVitalsChartSVG
                      history={cockpit.vitals.history}
                      projectedVitals={simulation?.projectedVitals}
                      hasSim={hasSim}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-ghost">
                Rx:
              </span>
              {headerMeds.length === 0 ? (
                <span className="text-[11px] text-ghost">None</span>
              ) : (
                headerMeds.slice(0, 3).map((m) => {
                  const isLit = trace.meds.has(m.medId);
                  const shortName = m.name.length > 28 ? `${m.name.slice(0, 26)}…` : m.name;
                  return (
                    <button
                      key={m.medId}
                      type="button"
                      title={m.name}
                      data-evidence-lit={isLit ? trace.tone : undefined}
                      onMouseEnter={() =>
                        handleSetTrace([], [m.medId], m.toxicityBadge ? 'critical' : 'true')
                      }
                      onMouseLeave={handleClearTrace}
                      onClick={() => setPatientSection('pt-meds')}
                      className={`sig-chip cursor-pointer max-w-[230px] truncate ${
                        m.toxicityBadge
                          ? m.toxicityBadge.tone
                          : m.source === 'medgemma_extracted'
                            ? 'violet'
                            : 'nominal'
                      }`}
                    >
                      <span className="truncate">{shortName}</span>
                      {m.toxicityBadge && <span className="flex-shrink-0">· ⚠ {m.toxicityBadge.label}</span>}
                    </button>
                  );
                })
              )}
              {headerMeds.length > 3 && (
                <button
                  type="button"
                  onClick={() => setPatientSection('pt-meds')}
                  className="text-[10.5px] font-semibold text-info hover:underline ml-0.5 whitespace-nowrap"
                >
                  +{headerMeds.length - 3} meds
                </button>
              )}
            </div>
          </div>
        </header>
      ) : (
        /* ── Collapsed 44px Patient Context Bar on all 6 Patient Sub-Views ── */
        <header className="context-bar-44">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setPatientSection('pt-overview')}
              className="neo-btn py-0.5 px-2 text-[10.5px]"
              title="Back to Patient Synthesis"
            >
              <ArrowLeft size={11} aria-hidden="true" />
              <span>Synthesis</span>
            </button>

            {(prevPatient || nextPatient) && (
              <div className="inline-flex items-center gap-0.5" role="group" aria-label="Panel queue navigation">
                <button
                  type="button"
                  disabled={!prevPatient}
                  onClick={() => prevPatient && navigate(`/patients/${prevPatient.patientId}`)}
                  className="neo-btn p-1 disabled:opacity-35"
                  title={prevPatient ? `Previous: ${prevPatient.name}` : 'Start of queue'}
                  aria-label="Previous patient in queue"
                >
                  <ChevronLeft size={11} />
                </button>
                <button
                  type="button"
                  disabled={!nextPatient}
                  onClick={() => nextPatient && navigate(`/patients/${nextPatient.patientId}`)}
                  className="neo-btn p-1 disabled:opacity-35"
                  title={nextPatient ? `Next: ${nextPatient.name}` : 'End of queue'}
                  aria-label="Next patient in queue"
                >
                  <ChevronRight size={11} />
                </button>
              </div>
            )}

            <h1 className="text-sm font-extrabold tracking-tight text-bright truncate">
              {cockpit.patient.name}
            </h1>
            <span className="font-data text-[10.5px] text-dim hidden sm:inline">
              {cockpit.patient.age}
              {cockpit.patient.sex}
            </span>
            <span className={`sig-chip ${levTone} font-data tabular-nums`}>
              LEV {cockpit.leverage.score}
            </span>
            <span className="sig-chip info hidden md:inline-flex">{cockpit.patient.ckmStage}</span>
            {cockpit.safetyHazards.length > 0 && (
              <span className="sig-chip critical hidden lg:inline-flex">
                {cockpit.safetyHazards.length} Hazards
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* Compact Hoverable 4Y Vitals Pill right in the 44px Context Bar */}
            <div
              className="relative"
              onMouseEnter={handleVitalsStripEnter}
              onMouseLeave={handleVitalsStripLeave}
            >
              <button
                type="button"
                onClick={() => setVitalsPopoverOpen((v) => !v)}
                aria-expanded={vitalsPopoverOpen}
                className="neo-well px-2 py-0.5 flex items-center gap-1.5 text-[10.5px] font-data tabular-nums hover:border-info/50"
                title="Hover or click for 4Y longitudinal vitals"
              >
                <Activity size={11} className="text-info" aria-hidden="true" />
                <span className={(cockpit.vitals.sbp ?? 0) >= 140 ? 'text-crimson font-bold' : 'text-bright font-bold'}>
                  {cockpit.vitals.sbp ?? '—'}/{cockpit.vitals.dbp ?? '—'}
                </span>
                {cockpit.vitals.hr != null && <span className="text-dim hidden xl:inline">HR {cockpit.vitals.hr}</span>}
                <span className="text-info text-[9.5px]">4Y ▾</span>
              </button>

              {vitalsPopoverOpen && (
                <div className="absolute right-0 top-full pt-2 z-40 w-[420px] max-w-[92vw]">
                  <div className="neo-surface p-3 shadow-2xl border-info/40">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-info">
                        Longitudinal Vitals Telemetry (BP · Weight · BMI)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setVitalsPopoverOpen(false);
                          setPatientSection('pt-context');
                        }}
                        className="text-[10px] text-dim hover:text-bright"
                      >
                        Full Context →
                      </button>
                    </div>
                    <LongitudinalVitalsChartSVG
                      history={cockpit.vitals.history}
                      projectedVitals={simulation?.projectedVitals}
                      hasSim={hasSim}
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleRunSynthesis}
              disabled={synthMut.isPending}
              className={`neo-btn py-0.5 px-2 text-[10.5px] ${aiSynthesis ? 'neo-btn-optimal' : ''}`}
              title="Run grounded MedGemma synthesis"
            >
              <BrainCircuit size={11} className="text-emerald" aria-hidden="true" />
              <span className="hidden md:inline">{synthMut.isPending ? 'Synth…' : 'MedGemma'}</span>
            </button>

            <Link
              to={`/patients/${cockpit.patient.id}/supernote`}
              state={aiSynthesis ? { aiSynthesis } : undefined}
              className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px]"
              title="Open AI-Augmented EBM SuperNote & FHIR EHR Submission"
            >
              <Sparkles size={11} aria-hidden="true" />
              <span>AI SuperNote</span>
            </Link>
          </div>
        </header>
      )}

      {/* ── On-Demand Layer 4 Verified MedGemma Clinical Synthesis Card ─── */}
      {aiSynthesis && (
        <section
          aria-label="MedGemma Verified Clinical Synthesis"
          className="neo-surface p-3.5 border-emerald/40 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <BrainCircuit size={14} className="text-emerald" aria-hidden="true" />
              <span className="text-xs font-bold text-bright">
                Clinical Synthesis ({aiSynthesis.model})
              </span>
              <span
                className={`sig-chip ${
                  aiSynthesis.status === 'verified_llm'
                    ? 'optimal'
                    : aiSynthesis.status === 'vetoed_fallback'
                      ? 'caution'
                      : 'info'
                }`}
              >
                {aiSynthesis.status === 'verified_llm'
                  ? 'Layer 4 Verified · MedGemma'
                  : aiSynthesis.status === 'vetoed_fallback'
                    ? 'Layer 4 Veto → Deterministic Safe Fallback'
                    : 'Deterministic Core Verified'}
              </span>
              <span className="text-[10px] font-data text-ghost">
                {aiSynthesis.latencyMs.toFixed(0)}ms · {aiSynthesis.fdaPosture} · AI-generated; verify
                before signing
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Link
                to={`/patients/${cockpit.patient.id}/supernote`}
                state={{ aiSynthesis }}
                className="neo-btn neo-btn-optimal"
                title="Carry verified MedGemma synthesis into AI SuperNote for FHIR EHR submission"
              >
                <FileText size={11} aria-hidden="true" />
                <span>Open in AI SuperNote</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(aiSynthesis.synthesis.apNote)
                    .then(() => toast.success('Verified A&P copied'));
                }}
                className="neo-btn"
              >
                <ClipboardCopy size={11} aria-hidden="true" />
                <span>Copy A&amp;P</span>
              </button>
              <button
                type="button"
                onClick={() => setAiSynthesis(null)}
                className="neo-btn"
                aria-label="Dismiss MedGemma synthesis"
              >
                <X size={11} aria-hidden="true" />
              </button>
            </div>
          </div>

          <p className="text-xs text-bright leading-relaxed">
            {aiSynthesis.synthesis.executiveSummary}
          </p>

          {aiSynthesis.synthesis.tradeoffs.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {aiSynthesis.synthesis.tradeoffs.map((t, i) => (
                <div key={i} className="neo-well px-2.5 py-1.5 text-[11px] text-dim">
                  • {t}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Active Priority-Ordered Clinical View ────────────────────────── */}
      <div className="flex-1">
        {patientSection === 'pt-overview' && <PatientOverviewSection {...sectionProps} />}
        {patientSection === 'pt-deob' && <PatientDeobSection {...sectionProps} />}
        {patientSection === 'pt-labs' && <PatientLabsSection {...sectionProps} />}
        {patientSection === 'pt-simulator' && <PatientSimulatorSection {...sectionProps} />}
        {patientSection === 'pt-prevention' && <PatientPreventionSection {...sectionProps} />}
        {patientSection === 'pt-meds' && <PatientMedsSection {...sectionProps} />}
        {patientSection === 'pt-context' && <PatientContextSection {...sectionProps} />}
      </div>

      {/* ── Persistent Bottom EHR Staging Dock & To-Do Drawer ────────────── */}
      <PatientTodoDrawer cockpit={cockpit} simulation={simulation} />
    </div>
  );
}
