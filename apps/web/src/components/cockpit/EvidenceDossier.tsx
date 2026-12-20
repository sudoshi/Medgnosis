// =============================================================================
// Medgnosis × Aetheris — 100% Transparent Clinical Evidence Synthesis Engine
// Grounded in Phansalkar et al. (JAMIA 2010), Bates' Ten Commandments,
// NISTIR 7804, and 2024-2025 Clinical XAI Calibrated-Trust principles:
//
//   Level 1: Glanceable 1-line numeric proof (compactProofLine) in Decision Ledger
//   Level 2: Left-to-Right 3-Part Clinical Rationale Drawer (EvidenceCompactDrawer)
//            1) Criteria Met Checklist  2) Flowsheet-style Proof Table  3) Counterfactual + Action
//   Level 3: Full Source Audit Modal (EvidenceDossierModal) with 6-point raw
//            timestamps, LOINCs, verbatim note char offsets, and Layer 4 stamp.
// =============================================================================

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Maximize2,
  Pill,
  Quote,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  CockpitAnalyteSeries,
  CockpitExtractedFact,
  CockpitInterventionOption,
  CockpitMedication,
  CockpitPatientResponse,
  CockpitSafetyHazard,
  CockpitSilentDrift,
  CockpitTone,
  CockpitUnlistedCondition,
} from '@medgnosis/shared';
import { MicroSparklineSVG } from './viz/PatientViz.js';

export type EvidenceSubject =
  | { kind: 'hazard'; item: CockpitSafetyHazard }
  | { kind: 'unlisted'; item: CockpitUnlistedCondition }
  | { kind: 'drift'; item: CockpitSilentDrift };

export const CDS_OVERRIDE_REASONS = [
  { id: 'clinical_judgment', label: 'Clinical judgment (benefit > risk)' },
  { id: 'already_addressed', label: 'Already addressed' },
  { id: 'data_error', label: 'Chart / lab data error' },
  { id: 'patient_declined', label: 'Patient declined' },
] as const;

export type CdsOverrideReasonId = (typeof CDS_OVERRIDE_REASONS)[number]['id'];

export interface SynthesizedEvidencePacket {
  id: string;
  kindLabel: string;
  shortTier: 'SAFETY' | 'UNLISTED' | 'DRIFT';
  tone: CockpitTone;
  title: string;
  summary: string;
  guideline: string | null;
  codes: Array<{ label: string; tone: CockpitTone }>;
  evidenceTags: string[];
  evidenceRefs: string[];
  recommendedAction: string | null;
  /** Concise 1-line tabular numeric proof for 3-second Decision Ledger scan */
  compactProofLine: string;
  /** Deterministic criteria checklist ("Why we flagged this") */
  criteriaChecklist: string[];
  /** Counterfactual clinical impact ("What changes if you act?") */
  counterfactualImpact: string | null;
  analytes: CockpitAnalyteSeries[];
  medications: CockpitMedication[];
  facts: CockpitExtractedFact[];
  derivedChips: Array<{ label: string; value: string; tone: CockpitTone }>;
  matchingInterventions: CockpitInterventionOption[];
  verificationSummary: string;
}

function formatShortDate(raw: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

function formatVal(val: number): string {
  if (!Number.isFinite(val)) return '—';
  if (Math.abs(val) >= 100) return String(Math.round(val));
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(2).replace(/0$/, '');
}

export function getSubjectId(subject: EvidenceSubject): string {
  if (subject.kind === 'hazard') return `hazard:${subject.item.hazardId}`;
  if (subject.kind === 'unlisted') return `unlisted:${subject.item.conditionId}`;
  return `drift:${subject.item.analyte}:${subject.item.code}`;
}

export function synthesizeEvidencePacket(
  subject: EvidenceSubject,
  cockpit: CockpitPatientResponse,
): SynthesizedEvidencePacket {
  const allAnalytes = cockpit.organPanels.flatMap((p) => p.analytes);
  const analyteByKey = new Map(allAnalytes.map((a) => [a.key.toLowerCase(), a]));

  let analyteKeys: string[] = [];
  let medIds: string[] = [];
  let evidenceRefs: string[] = [];
  let evidenceTags: string[] = [];
  let title = '';
  let summary = '';
  let guideline: string | null = null;
  let recommendedAction: string | null = null;
  let kindLabel = '';
  let shortTier: 'SAFETY' | 'UNLISTED' | 'DRIFT' = 'SAFETY';
  let tone: CockpitTone = 'critical';
  const codes: Array<{ label: string; tone: CockpitTone }> = [];

  if (subject.kind === 'hazard') {
    const h = subject.item;
    kindLabel = 'Drug-Organ Safety Hazard';
    shortTier = 'SAFETY';
    tone = h.severity;
    title = h.title;
    summary = h.detail;
    analyteKeys = h.triggerAnalytes ?? [];
    medIds = h.triggerMeds ?? [];
    evidenceRefs = h.evidenceRefs ?? [];
    codes.push({ label: h.owner, tone: 'critical' });
    guideline = 'Layer 4 Deterministic Pharmacovigilance & Organ Safety Rules';
  } else if (subject.kind === 'unlisted') {
    const c = subject.item;
    kindLabel = 'Unlisted Condition · Chart Truth';
    shortTier = 'UNLISTED';
    tone = c.severity;
    title = c.name;
    summary = c.summary;
    guideline = c.guideline;
    recommendedAction = c.recommendedAction;
    analyteKeys = c.linkedAnalytes ?? [];
    evidenceTags = c.evidenceTags ?? [];
    codes.push({ label: c.icd10, tone: 'info' });
    if (c.hcc) codes.push({ label: c.hcc, tone: 'violet' });
    if (c.snomed) codes.push({ label: `SNOMED ${c.snomed}`, tone: 'nominal' });
    codes.push({ label: `${c.confidence}% conf`, tone: 'optimal' });
  } else {
    const d = subject.item;
    kindLabel = 'Silent Longitudinal Drift';
    shortTier = 'DRIFT';
    tone = 'caution';
    title = d.code.replace(/_/g, ' ');
    summary = d.detail;
    analyteKeys = [d.analyte];
    codes.push({ label: `Δ ${d.delta > 0 ? `+${d.delta}` : d.delta}`, tone: 'caution' });
    guideline = 'Multi-Year Slope & Occult Velocity Detector';
  }

  // Match longitudinal analyte series
  const matchedAnalyteSet = new Map<string, CockpitAnalyteSeries>();
  for (const rawKey of analyteKeys) {
    const k = rawKey.toLowerCase();
    const hit =
      analyteByKey.get(k) ??
      allAnalytes.find(
        (a) => a.key.toLowerCase() === k || a.shortName.toLowerCase() === k,
      );
    if (hit) matchedAnalyteSet.set(hit.key, hit);
  }
  const analytes = [...matchedAnalyteSet.values()];

  // Match implicated medications
  const medSet = new Map<string, CockpitMedication>();
  const medIdLower = new Set(medIds.map((m) => m.toLowerCase()));
  const searchBlob = `${title} ${summary} ${evidenceTags.join(' ')}`.toLowerCase();
  for (const m of cockpit.medications) {
    if (
      medIdLower.has(m.medId.toLowerCase()) ||
      (subject.kind === 'hazard' && m.toxicityBadge && searchBlob.includes(m.ingredient.toLowerCase())) ||
      (subject.kind === 'hazard' && searchBlob.includes(m.name.toLowerCase().split(' ')[0]))
    ) {
      medSet.set(m.medId, m);
    }
  }
  const medications = [...medSet.values()];

  // Match relevant verbatim extracted note facts
  const refLower = new Set(evidenceRefs.map((r) => r.toLowerCase()));
  const facts = cockpit.extractedFacts.filter((f) => {
    if (refLower.has(f.sourceDocumentRef.toLowerCase()) || refLower.has(f.factId.toLowerCase())) {
      return true;
    }
    const q = `${f.quoteSpan} ${f.category}`.toLowerCase();
    if (medications.some((m) => q.includes(m.ingredient.toLowerCase()))) return true;
    if (searchBlob.includes('otc') || searchBlob.includes('nsaid') || searchBlob.includes('ibuprofen')) {
      return f.category === 'otc_medication';
    }
    if (searchBlob.includes('afib') || searchBlob.includes('atrial') || searchBlob.includes('ecg')) {
      return f.category === 'external_ecg_dx';
    }
    return false;
  });

  // Derived clinical indices tied to these analytes
  const derivedChips: Array<{ label: string; value: string; tone: CockpitTone }> = [];
  const keySet = new Set(analytes.map((a) => a.key.toLowerCase()));
  if (keySet.has('egfr') || keySet.has('scr') || keySet.has('cr') || keySet.has('uacr') || keySet.has('k')) {
    if (cockpit.derived.kdigo) {
      derivedChips.push({
        label: 'KDIGO',
        value: `${cockpit.derived.kdigo.code} (${cockpit.derived.kdigo.risk})`,
        tone: cockpit.derived.kdigo.tone,
      });
    }
    if (cockpit.derived.egfrSlope != null) {
      derivedChips.push({
        label: 'eGFR Slope',
        value: `${cockpit.derived.egfrSlope > 0 ? '+' : ''}${cockpit.derived.egfrSlope.toFixed(1)}/yr`,
        tone: cockpit.derived.egfrSlope <= -3 ? 'critical' : 'caution',
      });
    }
    if (cockpit.derived.cockcroftGault != null) {
      derivedChips.push({
        label: 'CrCl',
        value: `${Math.round(cockpit.derived.cockcroftGault)} mL/min`,
        tone: cockpit.derived.cockcroftGault < 45 ? 'critical' : 'info',
      });
    }
  }
  if (keySet.has('alt') || keySet.has('ast') || keySet.has('plt')) {
    if (cockpit.derived.fib4 != null) {
      derivedChips.push({
        label: 'FIB-4',
        value: cockpit.derived.fib4.toFixed(2),
        tone: cockpit.derived.fib4 >= 2.67 ? 'critical' : cockpit.derived.fib4 >= 1.3 ? 'caution' : 'optimal',
      });
    }
    if (cockpit.derived.deRitis != null) {
      derivedChips.push({
        label: 'AST/ALT',
        value: cockpit.derived.deRitis.toFixed(2),
        tone: 'info',
      });
    }
  }
  if (searchBlob.includes('afib') || searchBlob.includes('atrial')) {
    if (cockpit.derived.cha2ds2Vasc != null) {
      derivedChips.push({
        label: 'CHA₂DS₂-VASc',
        value: String(cockpit.derived.cha2ds2Vasc),
        tone: cockpit.derived.cha2ds2Vasc >= 2 ? 'critical' : 'caution',
      });
    }
  }

  // Match actionable What-If / safety interventions relevant specifically to THIS subject
  const matchingInterventions = cockpit.interventions
    .filter((inv) => {
      const analyteHit = inv.linkedAnalytes.some((a) => keySet.has(a.toLowerCase()));
      if (analyteHit) return true;
      if (subject.kind === 'hazard') {
        const invText = `${inv.title} ${inv.description}`.toLowerCase();
        const titleWords = title
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4 && !['active', 'alert', 'overdue', 'with', 'risk'].includes(w));
        return titleWords.some((w) => invText.includes(w));
      }
      return false;
    })
    .sort((a, b) => {
      // Prioritize safety category when analyte/keyword matched
      const aSafety = a.category === 'safety' ? 1 : 0;
      const bSafety = b.category === 'safety' ? 1 : 0;
      return bSafety - aSafety;
    })
    .slice(0, 2);

  // Build concise 1-line tabular numeric proof for the Decision Ledger (L1)
  const proofParts: string[] = [];
  if (medications.length > 0 && subject.kind === 'hazard') {
    proofParts.push(medications.map((m) => m.ingredient || m.name.split(' ')[0]).slice(0, 3).join(' + '));
  }
  if (analytes.length > 0) {
    for (const a of analytes.slice(0, medications.length > 0 && subject.kind === 'hazard' ? 2 : 3)) {
      const flag = a.status.includes('high') ? '↑' : a.status.includes('low') ? '↓' : '';
      proofParts.push(`${a.shortName} ${formatVal(a.latestValue)}${flag}`);
    }
  } else if (evidenceTags.length > 0) {
    proofParts.push(...evidenceTags.slice(0, 3));
  }
  const compactProofLine = proofParts.join(' · ') || summary.slice(0, 72);

  // Build structured 3-4 item Deterministic Criteria Checklist (L2 Part 1)
  const criteriaChecklist: string[] = [];
  if (subject.kind === 'hazard') {
    if (medications.length > 0) {
      criteriaChecklist.push(
        `${medications.length} concurrent interacting agent${medications.length > 1 ? 's' : ''}: ${medications.map((m) => m.ingredient || m.name.split(' ')[0]).join(' + ')}`,
      );
    }
    for (const a of analytes.slice(0, 2)) {
      criteriaChecklist.push(
        `${a.shortName} ${formatVal(a.latestValue)} ${a.unit} (Ref ${a.refLow}–${a.refHigh}, ${a.deltaText})`,
      );
    }
    if (facts[0]) {
      criteriaChecklist.push(`Corroborated by note span in ${facts[0].sourceDocumentRef}`);
    }
    if (criteriaChecklist.length === 0) criteriaChecklist.push(summary);
  } else if (subject.kind === 'unlisted') {
    if (evidenceTags.length > 0) {
      criteriaChecklist.push(`Biomarker criteria met: ${evidenceTags.join(' · ')}`);
    } else if (analytes.length > 0) {
      criteriaChecklist.push(
        `Sustained abnormality: ${analytes.slice(0, 2).map((a) => `${a.shortName} ${formatVal(a.latestValue)} ${a.unit}`).join(', ')}`,
      );
    }
    criteriaChecklist.push(`Absent from active EHR Problem List (${subject.item.icd10}${subject.item.hcc ? ` · ${subject.item.hcc}` : ''})`);
    criteriaChecklist.push(`Guideline rule: ${subject.item.guideline} (${subject.item.confidence}% deterministic confidence)`);
  } else {
    const a = analytes[0];
    if (a) {
      criteriaChecklist.push(`${a.name} trajectory: ${a.points.slice(-3).map((p) => formatVal(p.value)).join(' → ')} ${a.unit}`);
      criteriaChecklist.push(`Net shift ${a.deltaText} vs baseline (Ref ${a.refLow}–${a.refHigh})`);
    } else {
      criteriaChecklist.push(summary);
    }
  }

  // Counterfactual clinical impact ("What changes if I act?" — JMIR/JAMIA 2024 XAI)
  let counterfactualImpact: string | null = null;
  if (subject.kind === 'hazard' && searchBlob.includes('colonoscopy')) {
    counterfactualImpact =
      'Fast-track Diagnostic Colonoscopy + Iron/Ferritin/TIBC workup; stop OTC NSAID to halt occult GI bleeding.';
  } else if (matchingInterventions[0]) {
    counterfactualImpact = `${matchingInterventions[0].title}: ${matchingInterventions[0].impactSummary}`;
  } else if (recommendedAction) {
    counterfactualImpact = recommendedAction;
  } else if (subject.kind === 'hazard') {
    counterfactualImpact = `Resolving this hazard removes an active Layer 4 ${subject.item.owner} safety flag.`;
  }

  return {
    id: getSubjectId(subject),
    kindLabel,
    shortTier,
    tone,
    title,
    summary,
    guideline,
    codes,
    evidenceTags,
    evidenceRefs,
    recommendedAction,
    compactProofLine,
    criteriaChecklist,
    counterfactualImpact,
    analytes,
    medications,
    facts,
    derivedChips,
    matchingInterventions,
    verificationSummary: `Layer 4 Gate · ${cockpit.verification.checksRun} checks passed · ${cockpit.verification.fdaPosture}`,
  };
}

// =============================================================================
// Shared Actions Interface
// =============================================================================

export interface EvidenceDossierActions {
  isConditionStaged?: (conditionId: string) => boolean;
  getConditionDisposition?: (conditionId: string) => 'pending' | 'accepted' | 'does_not_have' | 'snoozed';
  onConditionDisposition?: (
    conditionId: string,
    name: string,
    next: 'accepted' | 'does_not_have' | 'snoozed',
    reasonLabel?: string,
  ) => void;
  isInterventionStaged?: (interventionId: string) => boolean;
  onToggleIntervention?: (interventionId: string, title: string) => void;
  onDismissSubject?: (subject: EvidenceSubject, reasonLabel: string) => void;
  onJumpToFlowsheet?: () => void;
}

// =============================================================================
// Level 2: Left-to-Right 3-Part Clinical Proof Drawer (Zero Clipping)
// =============================================================================

interface EvidenceCompactDrawerProps {
  subject: EvidenceSubject;
  cockpit: CockpitPatientResponse;
  onClose: () => void;
  onExpandModal: () => void;
  onStepPrev?: () => void;
  onStepNext?: () => void;
  stepIndexLabel?: string;
  actions?: EvidenceDossierActions;
}

export function EvidenceCompactDrawer({
  subject,
  cockpit,
  onClose,
  onExpandModal,
  onStepPrev,
  onStepNext,
  stepIndexLabel,
  actions,
}: EvidenceCompactDrawerProps) {
  const [showOverridePicker, setShowOverridePicker] = useState(false);

  const packet = useMemo(
    () => synthesizeEvidencePacket(subject, cockpit),
    [subject, cockpit],
  );

  useEffect(() => {
    setShowOverridePicker(false);
  }, [packet.id]);

  const condId = subject.kind === 'unlisted' ? subject.item.conditionId : null;
  const condStaged = condId ? Boolean(actions?.isConditionStaged?.(condId)) : false;
  const condDisp =
    subject.kind === 'unlisted'
      ? (actions?.getConditionDisposition?.(subject.item.conditionId) ?? subject.item.disposition)
      : 'pending';

  return (
    <aside
      aria-label="Clinical Rationale and Proof Drawer"
      className="neo-surface p-3.5 border-info/40 flex flex-col max-h-[calc(100vh-200px)] min-h-[380px]"
    >
      {/* Top Bar: Stepper + Full Audit + Close */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-edge/25 flex-shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`sig-chip font-extrabold ${
              packet.shortTier === 'SAFETY'
                ? 'critical'
                : packet.shortTier === 'UNLISTED'
                  ? 'caution'
                  : 'info'
            }`}
          >
            {packet.shortTier}
          </span>
          {stepIndexLabel && (
            <span className="font-data text-[10px] text-ghost tabular-nums">{stepIndexLabel}</span>
          )}
          {(onStepPrev || onStepNext) && (
            <div className="inline-flex items-center gap-0.5 ml-1">
              <button
                type="button"
                disabled={!onStepPrev}
                onClick={onStepPrev}
                className="neo-btn p-1 disabled:opacity-35"
                title="Previous opportunity (↑)"
                aria-label="Previous opportunity"
              >
                <ChevronLeft size={11} />
              </button>
              <button
                type="button"
                disabled={!onStepNext}
                onClick={onStepNext}
                className="neo-btn p-1 disabled:opacity-35"
                title="Next opportunity (↓)"
                aria-label="Next opportunity"
              >
                <ChevronRight size={11} />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={onExpandModal}
            className="neo-btn py-0.5 px-2 text-[10px]"
            title="Open Full Source Audit Modal"
            aria-label="Expand full evidence dossier modal"
          >
            <Maximize2 size={10} aria-hidden="true" />
            <span>Full Audit</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="neo-btn p-1"
            title="Close proof pane (Esc)"
            aria-label="Close proof pane"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Scrollable Body: Title + Part 1 (Criteria) + Part 2 (Evidence Table/Meds/Quotes) */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-2.5 py-2.5 pr-0.5">
      {/* Title + Codes */}
      <div>
        <h3 className="text-sm font-bold text-bright leading-snug">{packet.title}</h3>
        <div className="flex items-center gap-1.5 flex-wrap mt-1">
          {packet.codes.map((c) => (
            <span key={c.label} className={`sig-chip ${c.tone} font-data`}>
              {c.label}
            </span>
          ))}
        </div>
      </div>

      {/* PART 1: Criteria Met Checklist ("Why we flagged this") */}
      <div className="neo-well p-2.5 space-y-1">
        <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
          1 · Why Flagged (Criteria Met)
        </div>
        <ul className="space-y-1 text-[11.5px] text-bright/95">
          {packet.criteriaChecklist.map((line, idx) => (
            <li key={idx} className="flex items-start gap-1.5 leading-snug">
              <CheckCircle2 size={12} className="text-emerald flex-shrink-0 mt-0.5" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* PART 2: Compact Flowsheet-Style Biomarker & Regimen Proof Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
            2 · Synthesized Source Evidence
          </span>
          {actions?.onJumpToFlowsheet && (
            <button
              type="button"
              onClick={actions.onJumpToFlowsheet}
              className="text-[10px] text-info hover:underline inline-flex items-center gap-1"
            >
              <span>Flowsheet</span>
              <ExternalLink size={9} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Compact Biomarker Mini-Table (1 crisp row per analyte — fits cleanly above the fold!) */}
        {packet.analytes.length > 0 && (
          <div className="neo-well p-0 overflow-hidden">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-edge/25 bg-[var(--bg-surface-elevated)] text-[9px] uppercase tracking-wider text-dim">
                  <th className="text-left px-2 py-1 font-extrabold">Analyte</th>
                  <th className="text-left px-1.5 py-1 font-extrabold">Recent Trend</th>
                  <th className="text-right px-1.5 py-1 font-extrabold">Latest</th>
                  <th className="text-right px-1.5 py-1 font-extrabold">Ref</th>
                  <th className="text-center px-1.5 py-1 font-extrabold">Spark</th>
                </tr>
              </thead>
              <tbody>
                {packet.analytes.map((a) => {
                  const isAbn = a.status !== 'normal';
                  const isCrit = a.status.includes('critical');
                  const recent = a.points.slice(-3);
                  return (
                    <tr
                      key={a.key}
                      className="border-b border-edge/15 last:border-0"
                      title={`${a.name} (LOINC ${a.loinc}) · ${a.deltaText}`}
                    >
                      <td className="px-2 py-1 font-semibold text-bright whitespace-nowrap">
                        {a.shortName}
                      </td>
                      <td className="px-1.5 py-1 font-data text-[10px] text-dim tabular-nums whitespace-nowrap">
                        {recent.map((p) => formatVal(p.value)).join(' → ')}
                      </td>
                      <td
                        className={`px-1.5 py-1 text-right font-data font-bold tabular-nums whitespace-nowrap ${
                          isCrit ? 'text-crimson' : isAbn ? 'text-amber' : 'text-bright'
                        }`}
                      >
                        {formatVal(a.latestValue)}
                        {a.status.includes('high') ? ' H' : a.status.includes('low') ? ' L' : ''}
                      </td>
                      <td className="px-1.5 py-1 text-right font-data text-[9.5px] text-ghost tabular-nums whitespace-nowrap">
                        {a.refLow}–{a.refHigh}
                      </td>
                      <td className="px-1.5 py-0.5 text-center">
                        <div className="inline-block scale-90 origin-center">
                          <MicroSparklineSVG analyte={a} projectedValue={null} hasSim={false} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Derived Indices Pills */}
        {packet.derivedChips.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {packet.derivedChips.map((d) => (
              <span key={d.label} className={`sig-chip ${d.tone} font-data`}>
                {d.label}: {d.value}
              </span>
            ))}
          </div>
        )}

        {/* Compact Implicated Regimen Rows */}
        {packet.medications.length > 0 && (
          <div className="neo-well p-2 space-y-1">
            <div className="text-[9px] font-extrabold uppercase tracking-[0.08em] text-crimson flex items-center gap-1">
              <Pill size={9} aria-hidden="true" />
              <span>Implicated Meds ({packet.medications.length})</span>
            </div>
            {packet.medications.map((m) => (
              <div key={m.medId} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-bright truncate" title={`${m.name} — ${m.doseText}`}>
                  {m.name}
                  {m.source === 'medgemma_extracted' && (
                    <span className="text-violet text-[9.5px] ml-1">(Note OTC)</span>
                  )}
                </span>
                {m.toxicityBadge && (
                  <span className={`sig-chip ${m.toxicityBadge.tone} text-[8.5px] flex-shrink-0`}>
                    {m.toxicityBadge.label}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* First Verbatim Quote Provenance */}
        {packet.facts[0] && (
          <div className="neo-well p-2 space-y-0.5">
            <div className="flex items-center justify-between text-[9px] font-bold uppercase text-info">
              <span className="inline-flex items-center gap-1">
                <Quote size={9} aria-hidden="true" />
                Note Quote · {packet.facts[0].sourceDocumentRef}
              </span>
              <span className="font-data text-emerald">
                chars {packet.facts[0].charStart}–{packet.facts[0].charEnd}
              </span>
            </div>
            <p className="text-[11px] italic text-bright/95 leading-snug">
              &ldquo;{packet.facts[0].quoteSpan}&rdquo;
            </p>
          </div>
        )}
      </div>

      </div>

      {/* PART 3 (Pinned Footer): Counterfactual Impact + Decision Controls */}
      <div className="pt-2.5 border-t border-edge/25 space-y-2 flex-shrink-0">
        {packet.counterfactualImpact && (
          <div className="neo-well px-2.5 py-2 border-emerald/35 space-y-0.5">
            <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-emerald">
              3 · Expected Clinical Impact
            </div>
            <p className="text-[11.5px] text-bright leading-snug">{packet.counterfactualImpact}</p>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {subject.kind === 'unlisted' && condId && actions?.onConditionDisposition && (
            <>
              <button
                type="button"
                onClick={() => actions.onConditionDisposition?.(condId, subject.item.name, 'accepted')}
                className="neo-btn neo-btn-optimal py-1 px-2.5 text-[11px]"
              >
                <Check size={11} aria-hidden="true" />
                <span>{condStaged ? '✓ Staged to Problem List' : 'Accept & Stage'}</span>
              </button>
              <button
                type="button"
                onClick={() => actions.onConditionDisposition?.(condId, subject.item.name, 'snoozed')}
                className={`neo-btn py-1 px-2 text-[11px] ${condDisp === 'snoozed' ? 'is-active' : ''}`}
              >
                <Clock size={11} aria-hidden="true" />
                <span>Snooze 90d</span>
              </button>
              <button
                type="button"
                onClick={() => setShowOverridePicker((v) => !v)}
                className={`neo-btn py-1 px-2 text-[11px] ${
                  condDisp === 'does_not_have' || showOverridePicker ? 'neo-btn-critical' : ''
                }`}
              >
                <XCircle size={11} aria-hidden="true" />
                <span>Does Not Have ▾</span>
              </button>
            </>
          )}

          {subject.kind === 'hazard' && actions?.onToggleIntervention && (
            <>
              {packet.matchingInterventions.slice(0, 1).map((inv) => {
                const active = Boolean(actions.isInterventionStaged?.(inv.id));
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => actions.onToggleIntervention?.(inv.id, inv.title)}
                    className={`neo-btn py-1 px-2.5 text-[11px] ${active ? 'neo-btn-optimal' : 'neo-btn-optimal'}`}
                  >
                    <Sparkles size={11} aria-hidden="true" />
                    <span>{active ? '✓ Order Staged' : `+ Stage: ${inv.title}`}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowOverridePicker((v) => !v)}
                className={`neo-btn py-1 px-2 text-[11px] ${showOverridePicker ? 'neo-btn-critical' : ''}`}
              >
                <XCircle size={11} aria-hidden="true" />
                <span>Override ▾</span>
              </button>
            </>
          )}

          {subject.kind === 'drift' && (
            <button
              type="button"
              onClick={() => setShowOverridePicker((v) => !v)}
              className="neo-btn py-1 px-2 text-[11px]"
            >
              <Check size={11} aria-hidden="true" />
              <span>Acknowledge / Defer ▾</span>
            </button>
          )}
        </div>

        {/* 1-Click Inline Override / Dismissal Reason Chips (CDS Hooks /feedback governance) */}
        {showOverridePicker && (
          <div className="neo-well p-2 space-y-1.5 border-crimson/35">
            <div className="text-[9px] font-extrabold uppercase tracking-[0.08em] text-dim">
              Select reason (logged to CDS audit trail):
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {CDS_OVERRIDE_REASONS.map((reason) => (
                <button
                  key={reason.id}
                  type="button"
                  onClick={() => {
                    setShowOverridePicker(false);
                    if (subject.kind === 'unlisted' && condId) {
                      actions?.onConditionDisposition?.(condId, subject.item.name, 'does_not_have', reason.label);
                    } else {
                      actions?.onDismissSubject?.(subject, reason.label);
                    }
                  }}
                  className="neo-btn py-0.5 px-2 text-[10px] hover:border-crimson/60"
                >
                  {reason.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 text-[9.5px] font-data text-emerald">
          <ShieldCheck size={10} aria-hidden="true" />
          <span className="truncate">{packet.verificationSummary}</span>
        </div>
      </div>
    </aside>
  );
}

// =============================================================================
// Full Source Audit Body (Level 3 Modal — 6-Point Raw Timestamps & Offsets)
// =============================================================================

interface EvidenceDossierPanelProps {
  subject: EvidenceSubject | null;
  cockpit: CockpitPatientResponse;
  actions?: EvidenceDossierActions;
  expanded?: boolean;
}

export function EvidenceDossierPanel({
  subject,
  cockpit,
  actions,
  expanded = false,
}: EvidenceDossierPanelProps) {
  const packet = useMemo(
    () => (subject ? synthesizeEvidencePacket(subject, cockpit) : null),
    [subject, cockpit],
  );

  if (!subject || !packet) return null;

  const condId = subject.kind === 'unlisted' ? subject.item.conditionId : null;
  const condStaged = condId ? Boolean(actions?.isConditionStaged?.(condId)) : false;
  const condDisp =
    subject.kind === 'unlisted'
      ? (actions?.getConditionDisposition?.(subject.item.conditionId) ?? subject.item.disposition)
      : 'pending';

  return (
    <div
      className={['space-y-3', expanded ? '' : 'neo-surface p-3.5 border-info/35'].join(' ')}
      aria-label="Synthesized Evidence Provenance Dossier"
    >
      {/* Header */}
      <div className="pb-2 border-b border-edge/25">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`beacon ${packet.tone}`} aria-hidden="true" />
          <span
            className={`text-[9.5px] font-extrabold uppercase tracking-[0.09em] ${
              packet.tone === 'critical'
                ? 'text-crimson'
                : packet.tone === 'caution'
                  ? 'text-amber'
                  : 'text-info'
            }`}
          >
            {packet.kindLabel}
          </span>
        </div>
        <h3 className="text-sm font-bold text-bright mt-0.5 leading-snug">{packet.title}</h3>
        <div className="flex items-center gap-1.5 flex-wrap mt-1">
          {packet.codes.map((c) => (
            <span key={c.label} className={`sig-chip ${c.tone} font-data`}>
              {c.label}
            </span>
          ))}
        </div>
      </div>

      {/* Criteria Checklist + Summary */}
      <div className="neo-well p-2.5 space-y-1.5">
        <p className="text-xs text-bright/95 leading-relaxed">{packet.summary}</p>
        <ul className="space-y-1 text-[11px] text-dim pt-1 border-t border-edge/20">
          {packet.criteriaChecklist.map((line, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <CheckCircle2 size={11} className="text-emerald flex-shrink-0 mt-0.5" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 1. Complete 6-Point Raw Longitudinal Biomarker Audit */}
      {packet.analytes.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-info">
              Raw Longitudinal Biomarker Audit ({packet.analytes.length})
            </span>
            {actions?.onJumpToFlowsheet && (
              <button
                type="button"
                onClick={actions.onJumpToFlowsheet}
                className="text-[10px] text-info hover:underline inline-flex items-center gap-1"
              >
                <span>Open Epic Flowsheet</span>
                <ExternalLink size={9} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {packet.analytes.map((a) => {
              const pts = a.points.slice(-6);
              const isAbn = a.status !== 'normal';
              return (
                <div key={a.key} className="neo-well p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-bright truncate">{a.name}</span>
                        <span className="font-data text-[9.5px] text-ghost">LOINC {a.loinc}</span>
                      </div>
                      <div className="font-data text-[10px] text-dim tabular-nums">
                        Latest:{' '}
                        <span
                          className={`font-bold ${
                            a.status.includes('critical')
                              ? 'text-crimson'
                              : isAbn
                                ? 'text-amber'
                                : 'text-bright'
                          }`}
                        >
                          {formatVal(a.latestValue)} {a.unit}
                        </span>{' '}
                        <span className="text-ghost">
                          (Ref {a.refLow}–{a.refHigh}) · {a.deltaText}
                        </span>
                      </div>
                    </div>
                    <MicroSparklineSVG analyte={a} projectedValue={null} hasSim={false} />
                  </div>

                  {pts.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-edge/20 font-data text-[10px] tabular-nums">
                      {pts.map((pt, i) => (
                        <span
                          key={`${a.key}-${pt.date}-${i}`}
                          className={`px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-edge/25 ${
                            i === pts.length - 1 && isAbn ? 'text-amber font-bold border-amber/40' : 'text-dim'
                          }`}
                          title={pt.sourceRef ? `Source: ${pt.sourceRef}` : pt.date}
                        >
                          <span className="text-ghost mr-1">{formatShortDate(pt.date)}</span>
                          <span>{formatVal(pt.value)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {packet.derivedChips.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {packet.derivedChips.map((d) => (
            <span key={d.label} className={`sig-chip ${d.tone} font-data`}>
              {d.label}: {d.value}
            </span>
          ))}
        </div>
      )}

      {/* 2. Implicated Active Medications */}
      {packet.medications.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-crimson flex items-center gap-1">
            <Pill size={10} aria-hidden="true" />
            <span>Implicated Regimen ({packet.medications.length})</span>
          </div>
          <div className="space-y-1">
            {packet.medications.map((m) => (
              <div key={m.medId} className="neo-well px-2.5 py-1.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-bright">{m.name}</div>
                  <div className="text-[10px] text-dim font-data">
                    {m.doseText} · {m.drugClass}
                    {m.source === 'medgemma_extracted' ? ' · Extracted from Note' : ''}
                  </div>
                  {m.quoteSpan && (
                    <div className="text-[10px] italic text-violet mt-0.5 border-l-2 border-violet pl-1.5">
                      &ldquo;{m.quoteSpan}&rdquo;
                    </div>
                  )}
                </div>
                {m.toxicityBadge && (
                  <span className={`sig-chip ${m.toxicityBadge.tone} flex-shrink-0`}>
                    {m.toxicityBadge.label}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Verbatim Note & Chart Provenance Spans */}
      {packet.facts.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-info flex items-center gap-1">
            <Quote size={10} aria-hidden="true" />
            <span>Verbatim Chart Provenance ({packet.facts.length})</span>
          </div>
          <div className="space-y-1.5">
            {packet.facts.map((f) => (
              <div key={f.factId} className="neo-well p-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold uppercase text-info">{f.category.replace(/_/g, ' ')}</span>
                  <span className="font-data text-emerald">{Math.round(f.confidence * 100)}% verified</span>
                </div>
                <blockquote className="text-[11px] italic text-bright border-l-2 border-info pl-2">
                  &ldquo;{f.quoteSpan}&rdquo;
                </blockquote>
                <div className="text-[9.5px] font-data text-ghost flex items-center gap-1">
                  <FileText size={9} aria-hidden="true" />
                  <span>
                    {f.sourceDocumentRef} (chars {f.charStart}–{f.charEnd})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Deterministic Provenance Stamp */}
      <div className="neo-well p-2.5 space-y-1">
        {packet.guideline && (
          <div className="text-[10.5px] text-dim">
            <span className="font-semibold text-bright">Rule / Guideline: </span>
            {packet.guideline}
          </div>
        )}
        <div className="flex items-center gap-1.5 text-[10px] font-data text-emerald">
          <ShieldCheck size={11} aria-hidden="true" />
          <span>{packet.verificationSummary}</span>
        </div>
      </div>

      {/* 5. Point-of-Decision Controls */}
      {subject.kind === 'unlisted' && condId && actions?.onConditionDisposition && (
        <div className="pt-2 border-t border-edge/25 flex items-center justify-between gap-2 flex-wrap">
          {packet.recommendedAction && (
            <span className="text-[11px] font-medium text-emerald">{packet.recommendedAction}</span>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => actions.onConditionDisposition?.(condId, subject.item.name, 'accepted')}
              className="neo-btn neo-btn-optimal"
            >
              <Check size={11} aria-hidden="true" />
              <span>{condStaged ? 'Staged to Problem List' : 'Accept & Stage'}</span>
            </button>
            <button
              type="button"
              onClick={() => actions.onConditionDisposition?.(condId, subject.item.name, 'snoozed')}
              className={`neo-btn ${condDisp === 'snoozed' ? 'is-active' : ''}`}
            >
              <Clock size={11} aria-hidden="true" />
              <span>Snooze 90d</span>
            </button>
            <button
              type="button"
              onClick={() =>
                actions.onConditionDisposition?.(condId, subject.item.name, 'does_not_have', 'Clinical judgment')
              }
              className={`neo-btn ${condDisp === 'does_not_have' ? 'neo-btn-critical' : ''}`}
            >
              <XCircle size={11} aria-hidden="true" />
              <span>Does Not Have</span>
            </button>
          </div>
        </div>
      )}

      {subject.kind === 'hazard' &&
        packet.matchingInterventions.length > 0 &&
        actions?.onToggleIntervention && (
          <div className="pt-2 border-t border-edge/25 flex items-center gap-2 flex-wrap">
            {packet.matchingInterventions.map((inv) => {
              const active = Boolean(actions.isInterventionStaged?.(inv.id));
              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => actions.onToggleIntervention?.(inv.id, inv.title)}
                  className="neo-btn neo-btn-optimal"
                >
                  <Sparkles size={11} aria-hidden="true" />
                  <span>{active ? `✓ Staged: ${inv.title}` : `+ Stage: ${inv.title}`}</span>
                </button>
              );
            })}
          </div>
        )}
    </div>
  );
}

// =============================================================================
// Level 3: Portalized Full-Transparency Source Audit Modal
// =============================================================================

interface EvidenceDossierModalProps {
  subject: EvidenceSubject | null;
  cockpit: CockpitPatientResponse;
  onClose: () => void;
  actions?: EvidenceDossierActions;
}

export function EvidenceDossierModal({
  subject,
  cockpit,
  onClose,
  actions,
}: EvidenceDossierModalProps) {
  useEffect(() => {
    if (!subject) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [subject, onClose]);

  if (!subject) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Full Clinical Evidence Provenance Modal"
      onClick={onClose}
    >
      <div
        className="neo-surface w-full max-w-2xl max-h-[86vh] overflow-y-auto scrollbar-thin p-4 shadow-2xl border-info/45"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-edge/25">
          <div className="flex items-center gap-2">
            {subject.kind === 'hazard' ? (
              <ShieldAlert size={14} className="text-crimson" aria-hidden="true" />
            ) : subject.kind === 'drift' ? (
              <Zap size={14} className="text-amber" aria-hidden="true" />
            ) : (
              <AlertTriangle size={14} className="text-info" aria-hidden="true" />
            )}
            <span className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              Full Source Audit &amp; Provenance Dossier
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="neo-btn p-1"
            aria-label="Close evidence dossier"
          >
            <X size={13} />
          </button>
        </div>

        <EvidenceDossierPanel
          subject={subject}
          cockpit={cockpit}
          actions={actions}
          expanded
        />
      </div>
    </div>,
    document.body,
  );
}

// =============================================================================
// Intent-Delayed Hover Evidence Peek Popover (used on Synthesis cards)
// =============================================================================

interface EvidencePeekTriggerProps {
  subject: EvidenceSubject;
  cockpit: CockpitPatientResponse;
  onOpenModal: (subject: EvidenceSubject) => void;
  children: ReactNode;
  align?: 'left' | 'right';
}

export function EvidencePeekTrigger({
  subject,
  cockpit,
  onOpenModal,
  children,
  align = 'left',
}: EvidencePeekTriggerProps) {
  const [open, setOpen] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (openTimer.current) clearTimeout(openTimer.current);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  const packet = useMemo(
    () => (open ? synthesizeEvidencePacket(subject, cockpit) : null),
    [open, subject, cockpit],
  );

  const handleEnter = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    openTimer.current = setTimeout(() => setOpen(true), 260);
  };

  const handleLeave = () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 160);
  };

  return (
    <div
      className="relative"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      {children}

      {open && packet && (
        <div
          className={[
            'absolute top-full pt-1.5 z-40 w-[380px] max-w-[90vw]',
            align === 'right' ? 'right-0' : 'left-0',
          ].join(' ')}
          onMouseEnter={handleEnter}
          onMouseLeave={handleLeave}
        >
          <div className="neo-surface p-3 shadow-2xl border-info/45 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
                  Synthesized Source Proof · {packet.kindLabel}
                </div>
                <div className="text-xs font-bold text-bright truncate">{packet.title}</div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  onOpenModal(subject);
                }}
                className="neo-btn px-2 py-0.5 text-[10px] flex-shrink-0"
              >
                <Maximize2 size={9} aria-hidden="true" />
                <span>Full Audit</span>
              </button>
            </div>

            {packet.analytes.length > 0 && (
              <div className="space-y-1">
                {packet.analytes.slice(0, 3).map((a) => (
                  <div
                    key={a.key}
                    className="neo-well px-2 py-1 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-bright">{a.shortName}</span>{' '}
                      <span className="font-data text-[11px] font-bold text-amber tabular-nums">
                        {formatVal(a.latestValue)} {a.unit}
                      </span>
                      <span className="font-data text-[9.5px] text-ghost ml-1.5">
                        {a.deltaText}
                      </span>
                    </div>
                    <MicroSparklineSVG analyte={a} projectedValue={null} hasSim={false} />
                  </div>
                ))}
              </div>
            )}

            {packet.medications.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[9.5px] font-bold uppercase text-crimson">Meds:</span>
                {packet.medications.slice(0, 3).map((m) => (
                  <span key={m.medId} className="sig-chip critical text-[9.5px]">
                    {m.name}
                  </span>
                ))}
              </div>
            )}

            {packet.facts[0] && (
              <div className="text-[10px] italic text-bright/90 border-l-2 border-info pl-2 line-clamp-2">
                &ldquo;{packet.facts[0].quoteSpan}&rdquo;
                <span className="not-italic text-ghost ml-1">
                  ({packet.facts[0].sourceDocumentRef})
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-edge/25 text-[9.5px] font-data text-emerald">
              <span className="truncate">{packet.guideline ?? packet.verificationSummary}</span>
              <span className="text-ghost flex-shrink-0">Click Audit →</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
