// =============================================================================
// Medgnosis × Aetheris — Tier 2 Single-Patient Organ-Synthesis Cockpit
// Persistent Patient Telemetry Strip (with always-on hover Longitudinal Vitals),
// 7 priority-ordered clinical views driven by the Left Rail, live What-If
// simulation, cross-panel causal evidence illumination, Grounded Abby Co-Pilot
// slide-over, and clinician-first EHR Staging Dock & To-Do Drawer.
// =============================================================================

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BrainCircuit,
  ClipboardCopy,
  FileText,
  NotebookPen,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  CockpitAiSynthesisResponse,
  CockpitSimulationResult,
} from '@medgnosis/shared';
import {
  useCockpitArchetypes,
  usePatientCockpit,
  useSimulatePatient,
  useSynthesizePatient,
} from '../../hooks/useCockpit.js';
import { useCockpitStore } from '../../stores/cockpit.js';
import { useToast } from '../../stores/ui.js';
import { QueryError } from '../../components/QueryError.js';
import { LongitudinalVitalsChartSVG } from '../../components/cockpit/viz/PatientViz.js';
import { AbbyTab } from '../../components/patient/AbbyTab.js';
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
    abbyDrawerOpen,
    setAbbyDrawerOpen,
    toggleAbbyDrawerOpen,
  } = useCockpitStore();

  const { data, isLoading, isError, refetch } = usePatientCockpit(patientId);
  const archetypesQuery = useCockpitArchetypes();
  const simMut = useSimulatePatient();
  const synthMut = useSynthesizePatient();
  const toast = useToast();

  const [simulation, setSimulation] = useState<CockpitSimulationResult | null>(null);
  const [aiSynthesis, setAiSynthesis] = useState<CockpitAiSynthesisResponse | null>(null);
  const [vitalsPopoverOpen, setVitalsPopoverOpen] = useState(false);
  const [trace, setTrace] = useState<CausalTraceState>(EMPTY_TRACE);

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
  const archetypes = archetypesQuery.data?.data ?? [];
  const levTone =
    cockpit.leverage.score >= 85
      ? 'critical'
      : cockpit.leverage.score >= 65
        ? 'caution'
        : 'info';

  const sectionProps = {
    cockpit,
    simulation,
    simLoading: simMut.isPending,
    trace,
    onSetTrace: handleSetTrace,
    onClearTrace: handleClearTrace,
  };

  return (
    <div className="flex flex-col min-h-full gap-4 pb-2">
      {/* ── Persistent Patient Telemetry Strip ───────────────────────────── */}
      <header className="neo-surface p-3.5 space-y-3">
        {/* Top Row: Navigation + Identity + Quick Actions */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3 min-w-0 flex-wrap">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="neo-btn mt-0.5"
              title="Return to Tier 1 Panel Command (P)"
            >
              <ArrowLeft size={12} aria-hidden="true" />
              <span>Panel</span>
              <span className="neo-kbd">P</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-extrabold tracking-tight text-bright leading-tight">
                  {cockpit.patient.name}
                </h1>
                <span className={`sig-chip ${levTone} font-data tabular-nums`}>
                  LEV {cockpit.leverage.score}
                </span>
                <span className="sig-chip info">{cockpit.patient.ckmStage}</span>
                {cockpit.patient.subflags.slice(0, 3).map((flag) => (
                  <span key={flag.label} className={`sig-chip ${flag.tone}`}>
                    {flag.label}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 flex-wrap text-[11px] text-dim mt-1 font-data">
                <span>
                  {cockpit.patient.age}
                  {cockpit.patient.sex} · DOB {cockpit.patient.dob}
                </span>
                <span className="text-ghost">·</span>
                <span>MRN {cockpit.patient.mrn}</span>
                <span className="text-ghost">·</span>
                <span className="text-info font-semibold">{cockpit.patient.visitLabel}</span>
                <span className="text-ghost">·</span>
                <span className="inline-flex items-center gap-1 text-emerald">
                  <ShieldCheck size={11} aria-hidden="true" />
                  Layer 4 Verified ({cockpit.verification.checksRun} rules ·{' '}
                  {cockpit.engineLatencyMs.toFixed(0)}ms)
                </span>
              </div>
            </div>
          </div>

          {/* Right Controls: Curated Archetype Switcher + Note & Abby Shortcuts */}
          <div className="flex items-center gap-2 flex-wrap">
            {archetypes.length > 0 && (
              <label className="inline-flex items-center gap-1.5 neo-well px-2.5 py-1 text-[11px] text-dim">
                <span className="sr-only">Switch curated archetype patient</span>
                <Users size={11} className="text-info" aria-hidden="true" />
                <select
                  aria-label="Switch patient case"
                  value={
                    archetypes.some((a) => a.patientId === cockpit.patient.id)
                      ? cockpit.patient.id
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) navigate(`/patients/${e.target.value}`);
                  }}
                  className="bg-transparent text-bright text-[11px] font-semibold focus:outline-none cursor-pointer"
                >
                  {!archetypes.some((a) => a.patientId === cockpit.patient.id) && (
                    <option value="">Jump to Archetype…</option>
                  )}
                  {archetypes.map((a) => (
                    <option key={a.patientId} value={a.patientId} className="bg-s1 text-bright">
                      {a.name} ({a.sex})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={handleRunSynthesis}
              disabled={synthMut.isPending}
              className={`neo-btn ${aiSynthesis ? 'neo-btn-optimal' : ''}`}
              title="Run grounded MedGemma synthesis with Layer 4 deterministic verification"
            >
              <BrainCircuit size={12} className="text-emerald" aria-hidden="true" />
              <span>{synthMut.isPending ? 'Synthesizing…' : 'MedGemma Synth'}</span>
            </button>

            <button
              type="button"
              onClick={toggleAbbyDrawerOpen}
              className={`neo-btn ${abbyDrawerOpen ? 'is-active' : ''}`}
            >
              <Sparkles size={12} className="text-info" aria-hidden="true" />
              <span>Ask Abby AI</span>
            </button>

            <Link
              to={`/patients/${cockpit.patient.id}/supernote`}
              className="neo-btn"
              title="Open self-assembling SuperNote"
            >
              <FileText size={12} className="text-teal" aria-hidden="true" />
              <span>SuperNote</span>
            </Link>

            <Link
              to={`/patients/${cockpit.patient.id}/encounter-note`}
              className="neo-btn"
              title="Open Encounter Note"
            >
              <NotebookPen size={12} aria-hidden="true" />
              <span>Note</span>
            </Link>
          </div>
        </div>

        {/* Bottom Telemetry Row: Always-On Hover Vitals Well + Active Meds w/ Toxicity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-2 border-t border-edge/25">
          {/* Vitals Well with Always-On Hover Longitudinal Chart Popover */}
          <div
            className="lg:col-span-5 relative"
            onMouseEnter={() => setVitalsPopoverOpen(true)}
            onMouseLeave={() => setVitalsPopoverOpen(false)}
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
              className="neo-well px-3 py-2 flex items-center justify-between gap-2 flex-wrap cursor-pointer hover:border-info/50"
            >
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <Activity size={13} className="text-info flex-shrink-0" aria-hidden="true" />
                <span className="font-data font-bold tabular-nums text-bright">
                  BP{' '}
                  <span
                    className={
                      (cockpit.vitals.sbp ?? 0) >= 140 ? 'text-crimson' : 'text-bright'
                    }
                  >
                    {cockpit.vitals.sbp ?? '—'}/{cockpit.vitals.dbp ?? '—'}
                  </span>
                </span>
                {cockpit.vitals.hr != null && (
                  <span className="font-data text-dim tabular-nums">
                    HR {cockpit.vitals.hr}
                  </span>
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
              </div>
              <span className="text-[10px] font-semibold text-info">
                Hover 4Y Vitals ▾
              </span>
            </div>

            {vitalsPopoverOpen && (
              <div className="absolute left-0 right-0 top-full mt-2 z-40 neo-surface p-3 shadow-2xl border-info/40 min-w-[340px]">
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
            )}
          </div>

          {/* Active Medications & Real-Time Toxicity Strip */}
          <div className="lg:col-span-7 neo-well px-3 py-1.5 flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-dim mr-1">
              Meds:
            </span>
            {cockpit.medications.length === 0 ? (
              <span className="text-[11px] text-ghost">No active medications</span>
            ) : (
              cockpit.medications.slice(0, 5).map((m) => {
                const isLit = trace.meds.has(m.medId);
                return (
                  <button
                    key={m.medId}
                    type="button"
                    data-evidence-lit={isLit ? trace.tone : undefined}
                    onMouseEnter={() =>
                      handleSetTrace([], [m.medId], m.toxicityBadge ? 'critical' : 'true')
                    }
                    onMouseLeave={handleClearTrace}
                    onClick={() => setPatientSection('pt-meds')}
                    className={`sig-chip cursor-pointer ${
                      m.toxicityBadge
                        ? m.toxicityBadge.tone
                        : m.source === 'medgemma_extracted'
                          ? 'violet'
                          : 'nominal'
                    }`}
                  >
                    <span>{m.name}</span>
                    {m.toxicityBadge && <span>· ⚠ {m.toxicityBadge.label}</span>}
                  </button>
                );
              })
            )}
            {cockpit.medications.length > 5 && (
              <button
                type="button"
                onClick={() => setPatientSection('pt-meds')}
                className="text-[10.5px] text-info hover:underline ml-1"
              >
                +{cockpit.medications.length - 5} more
              </button>
            )}
          </div>
        </div>
      </header>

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
                {aiSynthesis.latencyMs.toFixed(0)}ms · {aiSynthesis.fdaPosture}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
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

      {/* ── Grounded "Ask Abby / MedGemma" Co-Pilot Slide-Over ──────────── */}
      {abbyDrawerOpen && (
        <aside
          aria-label="Ask Abby AI Clinical Co-Pilot"
          className="fixed inset-y-0 right-0 z-50 w-full max-w-lg bg-s0/95 backdrop-blur-xl border-l border-edge/50 shadow-2xl flex flex-col"
        >
          <div className="p-3.5 border-b border-edge/30 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-info">
                <Sparkles size={11} aria-hidden="true" />
                <span>Abby Clinical Co-Pilot · Local MedGemma</span>
              </div>
              <h2 className="text-sm font-bold text-bright">
                Chart-Grounded Reasoning — {cockpit.patient.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setAbbyDrawerOpen(false)}
              className="neo-btn"
              aria-label="Close Abby AI panel"
            >
              <X size={12} aria-hidden="true" />
              <span>Close</span>
              <span className="neo-kbd">Esc</span>
            </button>
          </div>

          <div className="px-3.5 py-2 bg-s1/80 border-b border-edge/25 text-[10.5px] text-dim flex items-center gap-2">
            <ShieldCheck size={13} className="text-emerald flex-shrink-0" aria-hidden="true" />
            <span>
              {cockpit.verification.fdaPosture} · Deterministic Layer 4 guardrails enforce all calculations &amp; safety checks.
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5">
            <AbbyTab patientId={cockpit.patient.id} />
          </div>
        </aside>
      )}

      {/* ── Persistent Bottom EHR Staging Dock & To-Do Drawer ────────────── */}
      <PatientTodoDrawer cockpit={cockpit} simulation={simulation} />
    </div>
  );
}
