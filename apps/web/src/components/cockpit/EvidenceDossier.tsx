// =============================================================================
// Medgnosis × Aetheris — 100% Transparent Clinical Evidence Synthesis Dossier
// Aggregates raw longitudinal lab series, implicated medications, verbatim note
// spans, derived indices, and deterministic rule provenance for any Safety
// Hazard, Unlisted Condition, or Silent Drift — zero tab-hopping required.
//
// Exports:
//   - synthesizeEvidencePacket()  Pure evidence aggregator from cockpit state
//   - EvidenceDossierPanel        Sticky right-pane live dossier (#1)
//   - EvidenceDossierModal        Centered full-transparency provenance modal (#2)
//   - EvidencePeekWrapper         260ms intent-delayed hover peek + modal trigger (#2)
// =============================================================================

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  Maximize2,
  Pill,
  Quote,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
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

export interface SynthesizedEvidencePacket {
  id: string;
  kindLabel: string;
  tone: CockpitTone;
  title: string;
  summary: string;
  guideline: string | null;
  codes: Array<{ label: string; tone: CockpitTone }>;
  evidenceTags: string[];
  evidenceRefs: string[];
  recommendedAction: string | null;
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
  let tone: CockpitTone = 'critical';
  const codes: Array<{ label: string; tone: CockpitTone }> = [];

  if (subject.kind === 'hazard') {
    const h = subject.item;
    kindLabel = 'Drug-Organ Safety Hazard';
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

  // Match implicated medications (direct ID match OR text/toxicity correlation)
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

  // Match actionable What-If / safety interventions relevant to this subject
  const matchingInterventions = cockpit.interventions.filter((inv) => {
    if (subject.kind === 'hazard' && inv.category === 'safety') return true;
    return inv.linkedAnalytes.some((a) => keySet.has(a.toLowerCase()));
  }).slice(0, 2);

  return {
    id: getSubjectId(subject),
    kindLabel,
    tone,
    title,
    summary,
    guideline,
    codes,
    evidenceTags,
    evidenceRefs,
    recommendedAction,
    analytes,
    medications,
    facts,
    derivedChips,
    matchingInterventions,
    verificationSummary: `Layer 4 Deterministic Gate · ${cockpit.verification.checksRun} checks passed · ${cockpit.verification.fdaPosture}`,
  };
}

// =============================================================================
// Shared Dossier Body (used in both Sticky Right Pane #1 and Full Modal #2)
// =============================================================================

export interface EvidenceDossierActions {
  isConditionStaged?: (conditionId: string) => boolean;
  getConditionDisposition?: (conditionId: string) => 'pending' | 'accepted' | 'does_not_have' | 'snoozed';
  onConditionDisposition?: (
    conditionId: string,
    name: string,
    next: 'accepted' | 'does_not_have' | 'snoozed',
  ) => void;
  isInterventionStaged?: (interventionId: string) => boolean;
  onToggleIntervention?: (interventionId: string, title: string) => void;
  onJumpToFlowsheet?: () => void;
}

interface EvidenceDossierPanelProps {
  subject: EvidenceSubject | null;
  cockpit: CockpitPatientResponse;
  pinned?: boolean;
  onTogglePin?: () => void;
  onExpandModal?: () => void;
  actions?: EvidenceDossierActions;
  expanded?: boolean;
}

export function EvidenceDossierPanel({
  subject,
  cockpit,
  pinned = false,
  onTogglePin,
  onExpandModal,
  actions,
  expanded = false,
}: EvidenceDossierPanelProps) {
  const packet = useMemo(
    () => (subject ? synthesizeEvidencePacket(subject, cockpit) : null),
    [subject, cockpit],
  );

  if (!subject || !packet) {
    return (
      <div className="neo-surface p-5 text-center space-y-2">
        <ShieldCheck size={20} className="text-emerald mx-auto" aria-hidden="true" />
        <p className="text-xs font-semibold text-bright">No Active Signals Selected</p>
        <p className="text-[11px] text-dim">
          Hover or select any safety hazard, drift, or unlisted condition to inspect synthesized source evidence.
        </p>
      </div>
    );
  }

  const condId = subject.kind === 'unlisted' ? subject.item.conditionId : null;
  const condStaged = condId ? Boolean(actions?.isConditionStaged?.(condId)) : false;
  const condDisp =
    subject.kind === 'unlisted'
      ? (actions?.getConditionDisposition?.(subject.item.conditionId) ?? subject.item.disposition)
      : 'pending';

  return (
    <div
      className={[
        'space-y-3',
        expanded ? '' : 'neo-surface p-3.5 border-info/35',
      ].join(' ')}
      aria-label="Synthesized Evidence Provenance Dossier"
    >
      {/* Header: Category Eyebrow + Pin/Expand Controls */}
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-edge/25">
        <div className="min-w-0">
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

        {!expanded && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {onTogglePin && (
              <button
                type="button"
                onClick={onTogglePin}
                className={`neo-btn px-2 py-1 text-[10px] ${pinned ? 'is-active' : ''}`}
                title={pinned ? 'Unpin dossier (resume hover preview)' : 'Pin dossier'}
              >
                {pinned ? <Lock size={10} /> : <Unlock size={10} />}
                <span>{pinned ? 'Pinned' : 'Live'}</span>
              </button>
            )}
            {onExpandModal && (
              <button
                type="button"
                onClick={onExpandModal}
                className="neo-btn px-2 py-1 text-[10px]"
                title="Open full evidence dossier modal"
                aria-label="Expand full evidence dossier modal"
              >
                <Maximize2 size={10} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Clinical Synthesis Summary */}
      <p className="text-xs text-bright/90 leading-relaxed">{packet.summary}</p>

      {/* 1. Longitudinal Biomarker Proof */}
      {packet.analytes.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-info">
              Longitudinal Biomarker Proof ({packet.analytes.length})
            </span>
            {actions?.onJumpToFlowsheet && (
              <button
                type="button"
                onClick={actions.onJumpToFlowsheet}
                className="text-[10px] text-info hover:underline inline-flex items-center gap-1"
              >
                <span>Open Flowsheet</span>
                <ExternalLink size={9} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className={expanded ? 'grid grid-cols-1 md:grid-cols-2 gap-2' : 'space-y-1.5'}>
            {packet.analytes.map((a) => {
              const pts = a.points.slice(expanded ? -6 : -4);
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

                  {/* Exact Raw Chronological Readings (100% Transparent Source Trail) */}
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

      {/* Derived Clinical Indices */}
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
              <div
                key={m.medId}
                className="neo-well px-2.5 py-1.5 flex items-start justify-between gap-2"
              >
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
                  <span className="font-bold uppercase text-info">
                    {f.category.replace(/_/g, ' ')}
                  </span>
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

      {/* 4. Criteria Tags & Deterministic Provenance Stamp */}
      <div className="neo-well p-2.5 space-y-1.5">
        {packet.evidenceTags.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {packet.evidenceTags.map((tag) => (
              <span key={tag} className="sig-chip caution font-data">
                {tag}
              </span>
            ))}
          </div>
        )}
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

      {/* 5. Point-of-Decision Actions */}
      {subject.kind === 'unlisted' && condId && actions?.onConditionDisposition && (
        <div className="pt-2 border-t border-edge/25 space-y-2">
          {packet.recommendedAction && (
            <div className="text-[11px] font-medium text-emerald">
              Recommended: {packet.recommendedAction}
            </div>
          )}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => actions.onConditionDisposition?.(condId, subject.item.name, 'accepted')}
              className={`neo-btn ${condStaged ? 'neo-btn-optimal' : 'neo-btn-optimal'}`}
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
              onClick={() => actions.onConditionDisposition?.(condId, subject.item.name, 'does_not_have')}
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
          <div className="pt-2 border-t border-edge/25 space-y-1.5">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-emerald">
              Immediate Remediation Orders
            </span>
            <div className="flex flex-col gap-1.5">
              {packet.matchingInterventions.map((inv) => {
                const active = Boolean(actions.isInterventionStaged?.(inv.id));
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => actions.onToggleIntervention?.(inv.id, inv.title)}
                    className={`neo-btn justify-between text-left ${active ? 'neo-btn-optimal' : ''}`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Sparkles size={11} className="text-emerald flex-shrink-0" aria-hidden="true" />
                      <span className="truncate">{inv.title}</span>
                    </span>
                    <span className="font-data text-[10px] flex-shrink-0">
                      {active ? '✓ Staged' : '+ Stage'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
    </div>
  );
}

// =============================================================================
// Centered Full-Transparency Evidence Dossier Modal (#2)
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
              Full Evidence &amp; Source Provenance Dossier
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
// Intent-Delayed Hover Evidence Peek Popover (#2 — used on Synthesis cards)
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
                <span>Full Dossier</span>
              </button>
            </div>

            {/* Compact Biomarker Proof Rows */}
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

            {/* Compact Implicated Meds */}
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

            {/* First Verbatim Quote if present */}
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
              <span className="text-ghost flex-shrink-0">Click Dossier →</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
