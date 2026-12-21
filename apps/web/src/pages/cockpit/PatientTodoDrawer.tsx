// =============================================================================
// Medgnosis × Aetheris — Tier 2 Single-Patient EHR Staging Dock & To-Do Drawer
// Clinician-first 3-column layout (Hotkey: S) with ZERO raw FHIR JSON clutter:
//   Col 1: Grouped Clinical To-Do Checklist (Problem List / Rx & Safety / Orders)
//   Col 2: Formatted Assessment & Plan (A&P) Synthesis + Copy + Note Handoffs
//   Col 3: Layer 4 Safety Verification + Plain-Language Patient AVS + 1-Click Commit
// =============================================================================

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  NotebookPen,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatCkmRisk10 } from '@medgnosis/shared';
import type {
  CockpitPatientResponse,
  CockpitSimulationResult,
} from '@medgnosis/shared';
import { useCockpitStore } from '../../stores/cockpit.js';
import { useCommitPatientTodo } from '../../hooks/useCockpit.js';
import { useToast } from '../../stores/ui.js';

interface PatientTodoDrawerProps {
  cockpit: CockpitPatientResponse;
  simulation: CockpitSimulationResult | null;
}

function buildBaselineAp(
  cockpit: CockpitPatientResponse,
  stagedConditionNames: string[],
  stagedPreventionTitles: string[],
): string {
  const lines: string[] = [
    `ASSESSMENT & PLAN — ${cockpit.patient.name} (${cockpit.patient.age}${cockpit.patient.sex}, ${cockpit.patient.ckmStage})`,
    `Clinical Leverage: ${cockpit.leverage.score}/100 · 10Y CKM CVD est.: ${formatCkmRisk10(cockpit.derived.prevent)} · KDIGO: ${cockpit.derived.kdigo?.code ?? 'Unstaged'}`,
    '',
  ];

  if (cockpit.safetyHazards.length > 0) {
    lines.push('1. IMMEDIATE MEDICATION & ORGAN SAFETY');
    for (const h of cockpit.safetyHazards) {
      lines.push(`   - ${h.title}: ${h.detail} (Owner: ${h.owner})`);
    }
    lines.push('');
  }

  if (stagedConditionNames.length > 0) {
    lines.push('2. PROBLEM LIST RECONCILIATION (DE-OBFUSCATION)');
    for (const c of stagedConditionNames) {
      lines.push(`   - Add & codify: ${c}`);
    }
    lines.push('');
  }

  if (stagedPreventionTitles.length > 0) {
    lines.push('3. PREVENTIVE & DISEASE-MODIFYING ORDERS');
    for (const p of stagedPreventionTitles) {
      lines.push(`   - Order / close gap: ${p}`);
    }
    lines.push('');
  }

  if (stagedConditionNames.length === 0 && stagedPreventionTitles.length === 0) {
    lines.push('• Stage unlisted conditions, What-If therapies, or preventive orders to assemble your encounter A&P.');
  }

  return lines.join('\n');
}

function buildBaselineAvs(
  cockpit: CockpitPatientResponse,
  stagedConditionNames: string[],
  stagedPreventionTitles: string[],
): string {
  const lines: string[] = [
    `Hello ${cockpit.patient.firstName || cockpit.patient.name},`,
    '',
    'Here is a clear summary of today’s health plan we reviewed together:',
  ];

  if (cockpit.safetyHazards.length > 0) {
    lines.push(`• Medication safety check: We are updating your medicines to protect your kidneys and heart (${cockpit.safetyHazards[0].title}).`);
  }
  if (stagedConditionNames.length > 0) {
    lines.push(`• Health conditions updated on your chart: ${stagedConditionNames.join(', ')}.`);
  }
  if (stagedPreventionTitles.length > 0) {
    lines.push(`• Next recommended tests and preventive care: ${stagedPreventionTitles.join(', ')}.`);
  }
  lines.push('');
  lines.push('Please message the clinic or call if you experience dizziness, swelling, shortness of breath, or medication side effects.');
  return lines.join('\n');
}

export function PatientTodoDrawer({ cockpit, simulation }: PatientTodoDrawerProps) {
  const patientId = cockpit.patient.id;
  const {
    patientMemory,
    drawerOpen,
    setDrawerOpen,
    toggleDrawerOpen,
    togglePatientCondition,
    togglePatientIntervention,
    togglePatientPrevention,
    stagePatientBundle,
    clearPatientStaging,
  } = useCockpitStore();
  const commitMut = useCommitPatientTodo();
  const navigate = useNavigate();
  const toast = useToast();

  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);
  const [vetoError, setVetoError] = useState<string | null>(null);

  const mem = patientMemory[patientId] ?? {
    activeInterventions: [],
    stagedConditions: [],
    stagedPrevention: [],
  };

  const stagedCondItems = cockpit.unlistedConditions.filter((c) =>
    mem.stagedConditions.includes(c.conditionId),
  );
  const stagedIntItems = cockpit.interventions.filter((i) =>
    mem.activeInterventions.includes(i.id),
  );
  const stagedPrevItems = cockpit.preventionItems.filter((p) =>
    mem.stagedPrevention.includes(p.id),
  );

  const totalStaged =
    stagedCondItems.length + stagedIntItems.length + stagedPrevItems.length;

  const apText =
    simulation && mem.activeInterventions.length > 0
      ? simulation.apSynthesis
      : buildBaselineAp(
          cockpit,
          stagedCondItems.map((c) => `${c.name} (${c.icd10})`),
          stagedPrevItems.map((p) => `${p.title} — ${p.recommendedOrder}`),
        );

  const avsText =
    simulation && mem.activeInterventions.length > 0
      ? simulation.patientAvs
      : buildBaselineAvs(
          cockpit,
          stagedCondItems.map((c) => c.name),
          stagedPrevItems.map((p) => p.title),
        );

  const handleStageOptimal = () => {
    stagePatientBundle(patientId, {
      conditions: cockpit.unlistedConditions.map((c) => c.conditionId),
      interventions: cockpit.interventions.map((i) => i.id),
      prevention: cockpit.preventionItems
        .filter((p) => p.status !== 'up_to_date')
        .map((p) => p.id),
    });
    setVetoError(null);
    toast.success('Staged optimal clinical bundle');
  };

  const handleCopyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard`);
    } catch {
      toast.info(`Select and copy the ${label} directly from the panel`);
    }
  };

  const handleOpenPrefilledNote = () => {
    const assessmentLines: string[] = [
      `${cockpit.patient.ckmStage} · Clinical Leverage ${cockpit.leverage.score}/100 · 10Y CKM CVD est. ${formatCkmRisk10(cockpit.derived.prevent)} · KDIGO ${cockpit.derived.kdigo?.code ?? 'Unstaged'}`,
    ];
    if (cockpit.safetyHazards.length > 0) {
      assessmentLines.push(
        ...cockpit.safetyHazards.map((h) => `Safety Hazard (${h.owner}): ${h.title} — ${h.detail}`),
      );
    }
    if (stagedCondItems.length > 0) {
      assessmentLines.push(
        ...stagedCondItems.map((c) => `Unlisted Condition Reconciled: ${c.name} (${c.icd10}) — ${c.summary}`),
      );
    }

    const planLines: string[] = [];
    if (stagedIntItems.length > 0) {
      planLines.push(
        ...stagedIntItems.map((i) => `Therapy / Safety Order: ${i.title} (${i.guideline}) — ${i.impactSummary}`),
      );
    }
    if (stagedPrevItems.length > 0) {
      planLines.push(
        ...stagedPrevItems.map((p) => `Preventive Order: ${p.title} — ${p.recommendedOrder}`),
      );
    }
    if (planLines.length === 0) {
      planLines.push(apText);
    }

    const objectiveParts = [
      `BP ${cockpit.vitals.sbp ?? '—'}/${cockpit.vitals.dbp ?? '—'} mmHg`,
      cockpit.vitals.hr != null ? `HR ${cockpit.vitals.hr} bpm` : null,
      cockpit.vitals.bmi != null ? `BMI ${cockpit.vitals.bmi.toFixed(1)}` : null,
      cockpit.vitals.weightKg != null ? `Weight ${cockpit.vitals.weightKg.toFixed(1)} kg` : null,
      cockpit.derived.ckdEpiEgfr != null ? `eGFR ${cockpit.derived.ckdEpiEgfr} mL/min` : null,
    ].filter(Boolean);

    setDrawerOpen(false);
    navigate(`/patients/${patientId}/encounter-note`, {
      state: {
        prefill: {
          chiefComplaint: `${cockpit.patient.ckmStage} clinical review & care-gap reconciliation`,
          objective: objectiveParts.join(' · '),
          assessment: assessmentLines.join('\n'),
          plan_text: planLines.join('\n'),
        },
      },
    });
  };

  const handleCommit = () => {
    if (totalStaged === 0) {
      toast.warning('Stage at least one condition, therapy, or preventive order first');
      return;
    }
    setVetoError(null);
    commitMut.mutate(
      {
        patientId,
        payload: {
          stagedConditions: stagedCondItems.map((c) => ({
            conditionId: c.conditionId,
            icd10: c.icd10,
            name: c.name,
          })),
          activeInterventions: mem.activeInterventions,
          stagedPrevention: mem.stagedPrevention,
        },
      },
      {
        onSuccess: (resp) => {
          const summary =
            resp.data?.handoffSummary ??
            `Saved ${totalStaged} clinical actions in Medgnosis (not sent to the EHR).`;
          setHandoffBanner(summary);
          toast.success('Clinical To-Do committed and audited');
        },
        onError: (err) => {
          const msg =
            err instanceof Error
              ? err.message
              : 'Commit blocked by Layer 4 deterministic safety gate or server error.';
          setVetoError(msg);
          toast.error('Commit blocked — review Layer 4 safety verification');
        },
      },
    );
  };

  const hasSim = Boolean(simulation && mem.activeInterventions.length > 0);
  const preventDelta = hasSim && simulation
    ? +(cockpit.derived.prevent.total10 - simulation.projectedDerived.prevent.total10).toFixed(1)
    : 0;

  return (
    <>
      {/* Clinician-First Slide-Up Drawer (Zero Raw JSON) */}
      {drawerOpen && (
        <section
          className="staging-drawer space-y-3"
          aria-label="Clinical To-Do and EHR Staging Drawer"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="beacon optimal pulse" aria-hidden="true" />
              <div>
                <div className="text-[9.5px] font-extrabold tracking-[0.09em] uppercase text-info">
                  Clinical Encounter Staging · Deterministic Layer 4 Guardrails Active
                </div>
                <h2 className="text-sm font-bold text-bright">
                  Clinical To-Do, A&amp;P Synthesis &amp; Patient After-Visit Summary
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="fhir-silent-pill" title="Commits are saved in Medgnosis only. Place orders in the EHR.">
                <span className="beacon caution" aria-hidden="true" />
                <span>Saved in Medgnosis · not sent to EHR</span>
              </span>
              <button
                type="button"
                onClick={() => void handleCopyText('A&P Synthesis', apText)}
                className="neo-btn"
              >
                <ClipboardCopy size={12} aria-hidden="true" />
                <span>Copy A&amp;P</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="neo-btn"
              >
                <X size={12} aria-hidden="true" />
                <span>Close</span>
                <span className="neo-kbd">Esc</span>
              </button>
            </div>
          </div>

          {handoffBanner && (
            <div className="neo-well p-2.5 border-emerald/40 flex items-center justify-between gap-2 text-xs text-emerald">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={14} className="flex-shrink-0" aria-hidden="true" />
                <span className="font-medium">{handoffBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setHandoffBanner(null)}
                className="text-dim hover:text-bright text-[11px]"
              >
                Dismiss
              </button>
            </div>
          )}

          {vetoError && (
            <div
              role="alert"
              className="neo-well p-2.5 border-crimson/50 flex items-center justify-between gap-2 text-xs text-crimson"
            >
              <div className="flex items-center gap-2">
                <AlertOctagon size={14} className="flex-shrink-0" aria-hidden="true" />
                <span className="font-semibold">Layer 4 Safety Veto: {vetoError}</span>
              </div>
              <button
                type="button"
                onClick={() => setVetoError(null)}
                className="text-dim hover:text-bright text-[11px]"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Col 1: Grouped Clinical To-Do Checklist */}
            <div className="neo-well p-3 flex flex-col gap-2.5 max-h-[320px] overflow-y-auto scrollbar-thin">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
                <span>Staged Clinical To-Do List</span>
                <span className="font-data text-info tabular-nums">{totalStaged} ITEMS</span>
              </div>

              {totalStaged === 0 ? (
                <div className="py-7 text-center space-y-2.5">
                  <p className="text-xs text-dim">
                    No problem list updates, therapies, or preventive orders staged yet.
                  </p>
                  <button
                    type="button"
                    onClick={handleStageOptimal}
                    className="neo-btn neo-btn-optimal"
                  >
                    <Sparkles size={12} aria-hidden="true" />
                    <span>Stage Optimal Clinical Bundle</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {stagedCondItems.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-crimson">
                        Problem List Additions ({stagedCondItems.length})
                      </div>
                      {stagedCondItems.map((c) => (
                        <div
                          key={c.conditionId}
                          className="neo-surface-sm px-2.5 py-1.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-bright leading-tight">
                              {c.name}
                            </p>
                            <p className="text-[10px] font-data text-dim mt-0.5">
                              {c.icd10} · {c.hcc} · {c.guideline}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePatientCondition(patientId, c.conditionId)}
                            className="text-ghost hover:text-crimson p-1"
                            aria-label={`Remove ${c.name}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {stagedIntItems.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-emerald">
                        Rx &amp; Safety Adjustments ({stagedIntItems.length})
                      </div>
                      {stagedIntItems.map((i) => (
                        <div
                          key={i.id}
                          className="neo-surface-sm px-2.5 py-1.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-bright leading-tight">
                              {i.title}
                            </p>
                            <p className="text-[10px] text-dim mt-0.5">
                              {i.guideline} · {i.impactSummary}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePatientIntervention(patientId, i.id)}
                            className="text-ghost hover:text-crimson p-1"
                            aria-label={`Remove ${i.title}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {stagedPrevItems.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-info">
                        Orders &amp; Prevention ({stagedPrevItems.length})
                      </div>
                      {stagedPrevItems.map((p) => (
                        <div
                          key={p.id}
                          className="neo-surface-sm px-2.5 py-1.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-bright leading-tight">
                              {p.title}
                            </p>
                            <p className="text-[10px] text-dim mt-0.5">
                              {p.recommendedOrder} · {p.authority}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePatientPrevention(patientId, p.id)}
                            className="text-ghost hover:text-crimson p-1"
                            aria-label={`Remove ${p.title}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Col 2: Formatted A&P Synthesis + Note Handoffs */}
            <div className="neo-well p-3 flex flex-col gap-2 max-h-[320px]">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-dim">
                <span>Formatted Assessment &amp; Plan (A&amp;P)</span>
                <div className="flex items-center gap-1.5">
                  <Link
                    to={`/patients/${patientId}/supernote`}
                    className="text-[10px] text-teal hover:underline inline-flex items-center gap-1"
                  >
                    <FileText size={10} aria-hidden="true" />
                    SuperNote
                  </Link>
                  <span className="text-ghost">·</span>
                  <button
                    type="button"
                    onClick={handleOpenPrefilledNote}
                    className="text-[10px] text-info hover:underline inline-flex items-center gap-1 font-bold"
                    title="Create encounter note pre-filled with staged Objective, Assessment, and Plan"
                  >
                    <NotebookPen size={10} aria-hidden="true" />
                    Pre-fill Note
                  </button>
                </div>
              </div>
              <pre className="flex-1 overflow-y-auto scrollbar-thin whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-bright bg-transparent m-0">
                {apText}
              </pre>
            </div>

            {/* Col 3: Layer 4 Safety Verification + Patient AVS + Commit */}
            <div className="neo-well p-3 flex flex-col justify-between gap-2.5 max-h-[320px]">
              <div className="space-y-2 overflow-y-auto scrollbar-thin">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
                  <span>Pre-Commit Verification &amp; Patient AVS</span>
                  <span className="sig-chip optimal">
                    <ShieldCheck size={10} aria-hidden="true" />
                    {cockpit.verification.checksRun} Checks
                  </span>
                </div>

                {simulation && simulation.safetyGuardrails.length > 0 && (
                  <div className="space-y-1">
                    {simulation.safetyGuardrails.map((g, idx) => (
                      <div
                        key={idx}
                        className="neo-surface-sm px-2 py-1.5 text-[10.5px] flex items-start gap-1.5"
                      >
                        <span className={`beacon mt-1 ${g.tone}`} aria-hidden="true" />
                        <div>
                          <span className="font-semibold text-bright">{g.label}: </span>
                          <span className="text-dim">{g.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="neo-surface-sm p-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-info">
                      Plain-Language Patient AVS
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText('Patient AVS', avsText)}
                      className="text-[10px] text-dim hover:text-bright inline-flex items-center gap-1"
                    >
                      <ClipboardCopy size={10} aria-hidden="true" />
                      Copy AVS
                    </button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-dim whitespace-pre-line">
                    {avsText}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-edge/30">
                <button
                  type="button"
                  onClick={() => {
                    clearPatientStaging(patientId);
                    setVetoError(null);
                  }}
                  disabled={totalStaged === 0}
                  className="neo-btn disabled:opacity-40"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={handleCommit}
                  disabled={totalStaged === 0 || commitMut.isPending}
                  className="neo-btn neo-btn-optimal disabled:opacity-40"
                >
                  <Send size={12} aria-hidden="true" />
                  <span>
                    {commitMut.isPending
                      ? 'Safety-checking & saving...'
                      : `Save ${totalStaged} Actions to Medgnosis`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Persistent Bottom EHR Staging Dock */}
      <footer className="staging-dock" aria-label="Patient Clinical Staging Bar">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-dim">
            EHR Staging Dock:
          </span>
          <span className={`sig-chip ${stagedCondItems.length > 0 ? 'critical' : 'nominal'}`}>
            Dx +{stagedCondItems.length}
          </span>
          <span className={`sig-chip ${stagedIntItems.length > 0 ? 'optimal' : 'nominal'}`}>
            Rx &amp; Safety {stagedIntItems.length}
          </span>
          <span className={`sig-chip ${stagedPrevItems.length > 0 ? 'info' : 'nominal'}`}>
            Prevention {stagedPrevItems.length}
          </span>
          {hasSim && preventDelta > 0 && (
            <span className="sig-chip optimal">
              10Y CVD −{preventDelta}% ARR
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {totalStaged === 0 && (
            <button
              type="button"
              onClick={handleStageOptimal}
              className="neo-btn neo-btn-optimal"
            >
              <Sparkles size={12} aria-hidden="true" />
              <span>Stage Optimal Bundle</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleDrawerOpen}
            className={`neo-btn ${drawerOpen ? 'is-active' : 'neo-btn-optimal'}`}
          >
            <span>{drawerOpen ? 'Hide Clinical To-Do' : `Clinical To-Do (${totalStaged})`}</span>
            <span className="neo-kbd">S</span>
          </button>
        </div>
      </footer>
    </>
  );
}
