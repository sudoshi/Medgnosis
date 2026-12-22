// =============================================================================
// Medgnosis × Aetheris — Tier 1 Priority Panel Sections (Zero-Loss Legacy
// Integration): Safety + Close-the-Loop, Today's Huddle + Morning Briefing +
// AMP T-14, Chart Truth + Population Finder, Care Pillars + Measures/Bundles,
// Team Delegation + AMP ROI/Auto-Orders/MTM, and Stars & RAF + Coding/HCC.
// =============================================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeDollarSign,
  CalendarClock,
  Check,
  Clock,
  FileSignature,
  Layers,
  Pill,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { CockpitPanelCommandResponse } from '@medgnosis/shared';
import { ChartTruthGhostBars } from '../../components/cockpit/viz/ChartTruthGhostBars.js';
import { PanelCoverageRadarSVG } from '../../components/cockpit/viz/PanelCoverageRadarSVG.js';
import { ModeledChip } from '../../components/cockpit/ModeledChip.js';
import { QueryError } from '../../components/QueryError.js';
import { usePanelTasks, useUpdatePanelTask } from '../../hooks/useCockpit.js';
import { useCockpitStore } from '../../stores/cockpit.js';
import { useToast } from '../../stores/ui.js';
import { useMorningBriefing } from '../../hooks/useApi.js';
import {
  useOpenLoops,
  useResolveLoop,
  useRiskScores,
  type ClosureType,
} from '../../hooks/useCloseTheLoop.js';
import { usePopulationFinder, useFinderActions } from '../../hooks/usePopulationFinder.js';
import {
  useAmpWorklist,
  useAmpRoi,
  useAmpDisposition,
  useEnrollments,
  useEnrollmentActions,
  useMtmReferrals,
  useMtmAdvance,
  type AmpDisposition,
} from '../../hooks/useAnticipatory.js';
import {
  useHccCapture,
  useEmDistribution,
  useMissedOpportunities,
} from '../../hooks/useCoding.js';

interface SectionBaseProps {
  panel: CockpitPanelCommandResponse;
  onDrillDown: (patientId: string) => void;
}

// ─── 2. Active Safety Hazards + Close-the-Loop & AFib Anticoagulation ────────

export function SafetyHazardsSection({ panel, onDrillDown }: SectionBaseProps) {
  const toast = useToast();
  const { data: loopsResp, isError: loopsErr } = useOpenLoops('open');
  const { data: afibResp } = useRiskScores('cha2ds2vasc', true);
  const resolveLoop = useResolveLoop();

  const loops = Array.isArray(loopsResp?.data) ? loopsResp.data : [];
  const afibGaps = Array.isArray(afibResp?.data) ? afibResp.data : [];

  const handleResolve = (id: number, closure: ClosureType) => {
    resolveLoop.mutate(
      { id, closure_type: closure },
      {
        onSuccess: () => toast.success(`Loop #${id} closed (${closure.replace('_', ' ')})`),
        onError: () => toast.error('Could not close abnormal result loop'),
      },
    );
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {panel.harmClusters.map((c) => (
          <div key={c.id} className="neo-surface p-3.5 space-y-2 border-l-2 border-l-crimson">
            <div className="flex items-center justify-between gap-2">
              <span className={`sig-chip ${c.tone}`}>{c.owner}</span>
              <span className="font-data text-lg font-bold text-crimson tabular-nums">{c.count}</span>
            </div>
            <h3 className="text-xs font-bold text-bright">{c.title}</h3>
            <p className="text-[11px] text-dim leading-snug">{c.summary}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {c.patientIds.slice(0, 3).map((pid) => {
                const node = panel.leverageNodes.find((n) => n.patientId === pid);
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onDrillDown(pid)}
                    className="neo-btn text-[10.5px] py-0.5 px-2"
                  >
                    {node?.name ?? `Patient #${pid}`} →
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Preserved Legacy Close-the-Loop Worklist + CHA2DS2-VASc Gap Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="xl:col-span-2 neo-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-crimson" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-bright">
                Close the Loop — Open Abnormal Results ({loops.length})
              </h3>
            </div>
            <Link to="/close-the-loop" className="neo-btn text-[10.5px]">
              Full Worklist <ArrowUpRight size={11} />
            </Link>
          </div>
          {loopsErr && <QueryError what="open abnormal result loops" />}
          {loops.length === 0 ? (
            <p className="text-xs text-dim neo-well p-4">
              No overdue open abnormal result loops in current panel scope.
            </p>
          ) : (
            <div className="space-y-2 max-h-[300px] overflow-y-auto scrollbar-thin">
              {loops.slice(0, 10).map((l) => (
                <div
                  key={l.loop_id}
                  className="neo-well p-2.5 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`sig-chip ${l.severity === 'critical' ? 'critical' : 'caution'}`}
                      >
                        {l.severity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDrillDown(String(l.patient_id))}
                        className="text-xs font-semibold text-bright hover:text-info"
                      >
                        {l.patient_name}
                      </button>
                      <span className="text-[10.5px] font-data text-crimson tabular-nums">
                        {l.days_overdue}d overdue
                      </span>
                    </div>
                    <p className="text-[11px] text-dim mt-0.5">
                      {l.order_name ?? l.obligation}
                      {l.result_value ? ` · Value: ${l.result_value}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleResolve(l.loop_id, 'reviewed')}
                      className="neo-btn text-[10.5px] py-0.5 px-2"
                    >
                      Reviewed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolve(l.loop_id, 'appropriate_care')}
                      className="neo-btn neo-btn-optimal text-[10.5px] py-0.5 px-2"
                    >
                      Care Ordered
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="neo-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-bright">
              CHA₂DS₂-VASc Anticoag Gaps ({afibGaps.length})
            </h3>
            <Link to="/surveillance" className="neo-btn text-[10.5px]">
              MEWS/NEWS2 <ArrowUpRight size={11} />
            </Link>
          </div>
          {afibGaps.length === 0 ? (
            <p className="text-xs text-dim neo-well p-3">
              No unanticoagulated AFib gaps in current scope.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[300px] overflow-y-auto scrollbar-thin">
              {afibGaps.slice(0, 8).map((r) => (
                <button
                  key={r.patient_id}
                  type="button"
                  onClick={() => onDrillDown(String(r.patient_id))}
                  className="w-full text-left neo-well p-2.5 flex items-center justify-between hover:border-info/50"
                >
                  <span className="text-xs font-semibold text-bright">{r.patient_name}</span>
                  <span className="sig-chip critical tabular-nums">
                    Score {r.score_numeric ?? '≥2'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 3. Today's Pre-Visit Huddle + Morning Briefing + AMP T-14 ───────────────

export function TodaysHuddleSection({ panel, onDrillDown }: SectionBaseProps) {
  const toast = useToast();
  const { data: briefingData } = useMorningBriefing(true);
  const { data: ampResp } = useAmpWorklist(1);
  const ampMut = useAmpDisposition();

  const todayPatients = panel.leverageNodes.filter((n) => n.cadence === 'today');
  const ampItems = Array.isArray(ampResp?.data) ? ampResp.data : [];
  const briefingText =
    (briefingData as { data?: { briefing?: string; summary?: string } } | undefined)?.data
      ?.briefing ??
    (briefingData as { data?: { summary?: string } } | undefined)?.data?.summary ??
    null;

  const dispositions: Array<{ key: AmpDisposition; label: string }> = [
    { key: 'labs_completed', label: 'Labs done' },
    { key: 'reminder', label: 'Reminder' },
    { key: 'referral', label: 'Referral' },
  ];

  return (
    <div className="space-y-3">
      {briefingText && (
        <div className="neo-surface p-3.5 flex items-start gap-3">
          <Sparkles size={16} className="text-info mt-0.5 flex-shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-info">
              Morning Clinical Briefing
            </div>
            <p className="text-xs text-bright leading-relaxed">{briefingText}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <div className="neo-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-2">
              <CalendarClock size={14} className="text-info" aria-hidden="true" />
              Today&apos;s Scheduled Visits — Ranked by Leverage ({todayPatients.length})
            </h3>
          </div>
          <div className="space-y-2">
            {(todayPatients.length > 0 ? todayPatients : panel.leverageNodes.slice(0, 6)).map(
              (pt) => (
                <div
                  key={pt.patientId}
                  className="neo-well p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="sig-chip critical font-data tabular-nums">
                        LEV {pt.leverageScore}
                      </span>
                      <span className="text-xs font-bold text-bright">{pt.name}</span>
                      <span className="text-[11px] font-data text-dim">{pt.ageSex}</span>
                      <span className="text-[10.5px] font-data text-info">{pt.visitLabel}</span>
                    </div>
                    <p className="text-[11px] text-dim mt-1 truncate">{pt.headline}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDrillDown(pt.patientId)}
                    className="neo-btn neo-btn-optimal flex-shrink-0"
                  >
                    Open Cockpit →
                  </button>
                </div>
              ),
            )}
          </div>
        </div>

        {/* Preserved AMP T-14 Pre-Visit Outreach */}
        <div className="neo-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-bright">
              AMP Pre-Visit (T-14) Preparation ({ampItems.length})
            </h3>
            <Link to="/anticipatory" className="neo-btn text-[10.5px]">
              Full AMP Suite <ArrowUpRight size={11} />
            </Link>
          </div>
          {ampItems.length === 0 ? (
            <p className="text-xs text-dim neo-well p-4">
              No pending T-14 pre-visit outreach items right now.
            </p>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto scrollbar-thin">
              {ampItems.slice(0, 8).map((item) => (
                <div
                  key={item.outreach_id}
                  className="neo-well p-2.5 flex items-center justify-between gap-2 flex-wrap"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onDrillDown(String(item.patient_id))}
                      className="text-xs font-semibold text-bright hover:text-info"
                    >
                      {item.patient_name}
                    </button>
                    <p className="text-[11px] text-dim truncate">
                      {item.measure_name ?? 'Pre-visit gap closure'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {dispositions.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() =>
                          ampMut.mutate(
                            { id: item.outreach_id, disposition: d.key },
                            { onSuccess: () => toast.success(`Recorded: ${d.label}`) },
                          )
                        }
                        className="neo-btn text-[10px] py-0.5 px-2"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 4. Chart Truth & Unlisted Dx + Population Finder Dispositions ───────────

export function ChartTruthSection({ panel, onDrillDown }: SectionBaseProps) {
  const [activeCond, setActiveCond] = useState<string | null>(null);
  const toast = useToast();
  const { data: finderResp, isError: finderErr } = usePopulationFinder('pending');
  const finderActions = useFinderActions();
  const candidates = Array.isArray(finderResp?.data) ? finderResp.data : [];

  const matchingNodes = activeCond
    ? panel.leverageNodes.filter((n) => n.conditionIds.includes(activeCond))
    : panel.leverageNodes.filter((n) => n.unlistedCount > 0);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
      <div className="xl:col-span-6 neo-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-crimson">
              EHR Problem-List Completeness Audit
            </div>
            <h3 className="text-sm font-bold text-bright">
              Chart Truth vs. Evidence-Inferred Clinical Reality
            </h3>
          </div>
          <span className="sig-chip critical font-data tabular-nums">
            +{panel.kpis.totalUnlistedDx} Unlisted · +{panel.kpis.rafDelta.toFixed(2)} RAF
          </span>
          <ModeledChip />
        </div>

        <ChartTruthGhostBars
          rows={panel.chartTruthRows}
          activeConditionId={activeCond}
          onHoverCondition={setActiveCond}
          onSelectCondition={(id) => setActiveCond((cur) => (cur === id ? null : id))}
        />
      </div>

      {/* Preserved Legacy Population Finder Worklist (Accept / Does Not Have / Snooze) */}
      <div className="xl:col-span-6 space-y-3">
        <div className="neo-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-bright">
              Evidence-Detected Patients ({matchingNodes.length})
            </h3>
            <Link to="/population-finder" className="neo-btn text-[10.5px]">
              Full Finder Queue <ArrowUpRight size={11} />
            </Link>
          </div>
          <div className="space-y-1.5 max-h-[200px] overflow-y-auto scrollbar-thin">
            {matchingNodes.slice(0, 6).map((n) => (
              <button
                key={n.patientId}
                type="button"
                onClick={() => onDrillDown(n.patientId)}
                className="w-full text-left neo-well p-2.5 flex items-center justify-between gap-2 hover:border-info/50"
              >
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-bright">{n.name}</span>{' '}
                  <span className="text-[11px] font-data text-dim">{n.ageSex}</span>
                  <p className="text-[11px] text-dim truncate">{n.headline}</p>
                </div>
                <span className="sig-chip critical tabular-nums">{n.unlistedCount} hidden</span>
              </button>
            ))}
          </div>
        </div>

        <div className="neo-surface p-3.5 space-y-2.5">
          <div>
            <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
              Population Finder
            </div>
            <h3 className="text-xs font-bold text-bright">
              Pending Dispositions ({candidates.length})
            </h3>
          </div>
          {finderErr && <QueryError what="Population Finder candidates" />}
          {candidates.length === 0 ? (
            <p className="text-xs text-dim neo-well p-3">
              No pending Population Finder batch candidates in queue.
            </p>
          ) : (
            <div className="space-y-2 max-h-[240px] overflow-y-auto scrollbar-thin">
              {candidates.slice(0, 8).map((c) => (
                <div
                  key={c.candidate_id}
                  className="neo-well p-2.5 flex items-center justify-between gap-2 flex-wrap"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onDrillDown(String(c.patient_id))}
                      className="text-xs font-semibold text-bright hover:text-info"
                    >
                      {c.patient_name}
                    </button>
                    <p className="text-[11px] text-dim">
                      Suggest <span className="font-data text-bright">{c.suggested_icd10}</span> —{' '}
                      {c.suggested_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        finderActions.accept.mutate(c.candidate_id, {
                          onSuccess: () => toast.success(`Added ${c.suggested_icd10} via audited bulk load`),
                        })
                      }
                      className="neo-btn neo-btn-optimal text-[10px] py-0.5 px-2"
                    >
                      <Check size={11} /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        finderActions.dismiss.mutate(
                          { id: c.candidate_id, reason: 'does_not_have' },
                          { onSuccess: () => toast.info('Marked: Does not have') },
                        )
                      }
                      className="neo-btn text-[10px] py-0.5 px-2"
                    >
                      <X size={11} /> Does not have
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        finderActions.dismiss.mutate(
                          { id: c.candidate_id, reason: 'snooze' },
                          { onSuccess: () => toast.info('Snoozed candidate') },
                        )
                      }
                      className="neo-btn text-[10px] py-0.5 px-2"
                    >
                      <Clock size={11} /> Snooze
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 5. Prevention & Care Pillars (Dual-Ring Radar + Measures/Bundles Links) ─

export function CarePillarsSection({
  panel,
  starsValue,
  isSimulated,
}: {
  panel: CockpitPanelCommandResponse;
  starsValue: number;
  isSimulated: boolean;
}) {
  const [hoveredSector, setHoveredSector] = useState<string | null>(
    panel.coverageSectors[6]?.id ?? null,
  );
  const activeSector =
    panel.coverageSectors.find((s) => s.id === hoveredSector) ?? panel.coverageSectors[0];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
      <div className="xl:col-span-4 neo-surface p-3.5 flex flex-col items-center justify-between gap-2.5">
        <div className="w-full">
          <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
            Dual-Ring Coverage
          </div>
          <h3 className="text-xs font-bold text-bright">
            USPSTF Outer · Chronic Pillars Inner
          </h3>
        </div>

        <PanelCoverageRadarSVG
          sectors={panel.coverageSectors}
          hoveredSectorId={hoveredSector}
          simulatedBoostPct={isSimulated ? 14 : 0}
          starsValue={starsValue}
          isSimulated={isSimulated}
          onHoverSector={setHoveredSector}
        />

        {activeSector && (
          <div className="w-full neo-well p-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-bright">{activeSector.label}</span>
              <span className="sig-chip info">{activeSector.authority}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-data tabular-nums">
              {activeSector.source === 'no_data' ? (
                <span className="text-ghost">No measure data in the EDW</span>
              ) : (
                <>
                  <span className="text-dim">Current: {activeSector.currentPct}%</span>
                  <span className="text-crimson">{activeSector.openGapCount} open</span>
                </>
              )}
              <span className="text-emerald">Target: {activeSector.targetPct}%</span>
            </div>
          </div>
        )}
      </div>

      <div className="xl:col-span-8 space-y-3">
        <div className="neo-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-bright">
              12-Sector Preventive &amp; Disease-Modifying Breakdown
            </h3>
            <div className="flex items-center gap-2">
              <Link to="/measures" className="neo-btn text-[10.5px]">
                Quality Measures <ArrowUpRight size={11} />
              </Link>
              <Link to="/bundles" className="neo-btn text-[10.5px]">
                45 Disease Bundles <ArrowUpRight size={11} />
              </Link>
              <Link to="/care-lists" className="neo-btn neo-btn-optimal text-[10.5px]">
                <Layers size={11} /> Batch Order Worklist
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {panel.coverageSectors.map((s) => (
              <div
                key={s.id}
                onMouseEnter={() => setHoveredSector(s.id)}
                className={[
                  'neo-well p-2.5 space-y-1.5 cursor-pointer',
                  hoveredSector === s.id ? 'border-info/60' : '',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-bright truncate">{s.label}</span>
                  <span className="text-[9.5px] font-data text-ghost uppercase">{s.ring}</span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--bg-well-deep)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${s.currentPct}%`,
                      background:
                        s.currentPct >= 75
                          ? 'var(--sig-optimal)'
                          : s.currentPct >= 55
                            ? 'var(--sig-caution)'
                            : 'var(--sig-critical)',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-data text-dim tabular-nums">
                  {s.source === 'no_data' ? (
                    <span className="text-ghost" title="No care-gap measure covers this sector">No measure data</span>
                  ) : (
                    <>
                      <span title={s.measureCodes.join(', ')}>{s.currentPct}%</span>
                      <span>{s.openGapCount} gaps</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── 6. Async Outreach & Team Delegation + AMP ROI / Auto-Orders / MTM ───────

export function TeamDelegationSection({ panel, onDrillDown }: SectionBaseProps) {
  const { stagedProtocols, toggleProtocol, stageAllProtocols } = useCockpitStore();
  const [captureRate, setCaptureRate] = useState(55);
  const toast = useToast();

  const { data: ampRoiResp } = useAmpRoi();
  const { data: enrollmentsResp } = useEnrollments('pending');
  const enrollmentActions = useEnrollmentActions();
  const { data: mtmResp } = useMtmReferrals();
  const mtmAdvance = useMtmAdvance();
  const { data: tasksResp } = usePanelTasks();
  const updateTask = useUpdatePanelTask();
  const panelTasks = Array.isArray(tasksResp?.data) ? tasksResp.data : [];

  const ampRoiRows = Array.isArray(ampRoiResp?.data) ? ampRoiResp.data : [];
  const totalAmpOpp = ampRoiRows.reduce((s, r) => s + Number(r.opportunity ?? 0), 0);
  const totalAmpGaps = ampRoiRows.reduce((s, r) => s + Number(r.pending_gaps ?? 0), 0);
  const projectedRevenue = Math.round((totalAmpOpp * captureRate) / 100);
  const enrollments = Array.isArray(enrollmentsResp?.data) ? enrollmentsResp.data : [];
  const mtmList = Array.isArray(mtmResp?.data) ? mtmResp.data : [];

  return (
    <div className="space-y-3">
      {/* Standing-Order Care-Team Batch Protocols */}
      <div className="neo-surface p-3.5 space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-emerald">
              Standing-Order Delegation
            </div>
            <h3 className="text-xs font-bold text-bright">
              Care-Team Batch Protocols
            </h3>
          </div>
          <button
            type="button"
            onClick={() => stageAllProtocols(panel.batchProtocols.map((p) => p.id))}
            className="neo-btn neo-btn-optimal"
          >
            ⚡ Stage All {panel.batchProtocols.length}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {panel.batchProtocols.map((p) => {
            const active = stagedProtocols.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggleProtocol(p.id)}
                className={[
                  'text-left neo-well p-3 space-y-1.5 transition-all',
                  active ? 'border-emerald/60 shadow-[0_0_16px_var(--sig-optimal-glow)]' : '',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`sig-chip ${active ? 'optimal' : 'info'}`}>{p.ownerRole}</span>
                  <span className="font-data text-xs font-bold text-bright tabular-nums">
                    {p.patientCount} pts
                  </span>
                </div>
                <p className="text-xs font-bold text-bright leading-snug">{p.title}</p>
                <p className="text-[11px] text-dim leading-snug">{p.guardrail}</p>
                <div className="flex items-center justify-between pt-1 text-[10.5px] font-data tabular-nums">
                  <ModeledChip />
                  <span className="text-emerald">-{p.eventsAverted} 10Y events</span>
                  <span className="text-info">+{p.starsBoost.toFixed(2)}★</span>
                  <span className="text-ghost">{p.effortMinutes}m</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Persisted Medgnosis Care-Team Delegation Worklist (GC-12 / D3) */}
      <div className="neo-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
              Care-Team Worklist (Persisted in Medgnosis)
            </div>
            <h3 className="text-xs font-bold text-bright">
              Delegated Batch Tasks ({panelTasks.length})
            </h3>
          </div>
          <span className="sig-chip info text-[10px]">
            Saved to Medgnosis worklist (not sent to EHR)
          </span>
        </div>
        {panelTasks.length === 0 ? (
          <p className="text-xs text-dim neo-well p-3">
            No delegated batch tasks yet. Stage one or more protocols above and click Delegate in the Action Drawer to save them here.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin">
            {panelTasks.slice(0, 12).map((t) => (
              <div
                key={t.taskId}
                className="neo-well p-2.5 flex items-center justify-between gap-3 flex-wrap"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-bright truncate">{t.taskTitle}</span>
                    <span
                      className={`sig-chip ${
                        t.taskStatus === 'Completed'
                          ? 'optimal'
                          : t.taskStatus === 'In Progress'
                            ? 'info'
                            : t.taskStatus === 'Cancelled'
                              ? 'neutral'
                              : 'caution'
                      }`}
                    >
                      {t.taskStatus}
                    </span>
                  </div>
                  {t.taskDescription && (
                    <p className="text-[11px] text-dim truncate mt-0.5">{t.taskDescription}</p>
                  )}
                </div>
                {t.taskStatus !== 'Completed' && t.taskStatus !== 'Cancelled' && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {t.taskStatus === 'To-Do' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateTask.mutate(
                            { taskId: t.taskId, status: 'In Progress' },
                            { onSuccess: () => toast.info('Task started') },
                          )
                        }
                        className="neo-btn text-[10px] py-0.5 px-2"
                      >
                        Start
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateTask.mutate(
                          { taskId: t.taskId, status: 'Completed' },
                          { onSuccess: () => toast.success('Task marked Completed') },
                        )
                      }
                      className="neo-btn neo-btn-optimal text-[10px] py-0.5 px-2"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateTask.mutate(
                          { taskId: t.taskId, status: 'Cancelled' },
                          { onSuccess: () => toast.info('Task cancelled') },
                        )
                      }
                      className="neo-btn text-[10px] py-0.5 px-2"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preserved Legacy Anticipatory Care Trio: AMP ROI Slider + Auto-Orders + MTM */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="neo-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-bright">
              AMP Capture-Rate ROI Simulator
            </h3>
            <span className="font-data text-xs font-bold text-emerald tabular-nums">
              {captureRate}%
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={90}
            step={5}
            value={captureRate}
            onChange={(e) => setCaptureRate(Number(e.target.value))}
            aria-label="AMP capture rate percentage"
            className="w-full accent-[var(--sig-optimal)]"
          />
          <div className="grid grid-cols-2 gap-2">
            <div className="neo-well p-2.5">
              <div className="text-[9.5px] uppercase text-dim font-bold">Projected Closures</div>
              <div className="text-base font-bold font-data text-bright tabular-nums">
                {Math.round((totalAmpGaps * captureRate) / 100)}
              </div>
            </div>
            <div className="neo-well p-2.5">
              <div className="text-[9.5px] uppercase text-dim font-bold">Projected VBC Yield</div>
              <div className="text-base font-bold font-data text-emerald tabular-nums">
                ${projectedRevenue.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        <div className="neo-surface p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <FileSignature size={13} className="text-info" aria-hidden="true" />
            Auto-Orders Co-Sign Queue ({enrollments.length})
          </h3>
          {enrollments.length === 0 ? (
            <p className="text-xs text-dim neo-well p-3">No standing orders awaiting co-sign.</p>
          ) : (
            <div className="space-y-1.5 max-h-[180px] overflow-y-auto scrollbar-thin">
              {enrollments.slice(0, 6).map((e) => (
                <div
                  key={e.enrollment_id}
                  className="neo-well p-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onDrillDown(String(e.patient_id))}
                      className="text-xs font-semibold text-bright hover:text-info truncate block"
                    >
                      {e.patient_name}
                    </button>
                    <span className="text-[10.5px] text-dim truncate block">{e.protocol_name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      enrollmentActions.cosign.mutate(e.enrollment_id, {
                        onSuccess: () => toast.success('Standing order co-signed'),
                      })
                    }
                    className="neo-btn neo-btn-optimal text-[10px] py-0.5 px-2"
                  >
                    Co-sign
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="neo-surface p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <Pill size={13} className="text-emerald" aria-hidden="true" />
            MTM PharmD Auto-Referrals ({mtmList.length})
          </h3>
          {mtmList.length === 0 ? (
            <p className="text-xs text-dim neo-well p-3">No active MTM pharmacy referrals.</p>
          ) : (
            <div className="space-y-1.5 max-h-[180px] overflow-y-auto scrollbar-thin">
              {mtmList.slice(0, 6).map((m) => (
                <div
                  key={m.mtm_id}
                  className="neo-well p-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onDrillDown(String(m.patient_id))}
                      className="text-xs font-semibold text-bright hover:text-info truncate block"
                    >
                      {m.patient_name}
                    </button>
                    <span className="text-[10.5px] text-dim">
                      {m.condition} ({m.trigger_code}: {m.trigger_value})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      mtmAdvance.mutate(
                        { id: m.mtm_id, at_goal: true },
                        { onSuccess: () => toast.success('MTM referral advanced') },
                      )
                    }
                    className="neo-btn text-[10px] py-0.5 px-2"
                  >
                    At Goal
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 7. Value-Based Stars & RAF + Live Coding/HCC & E&M Distribution ─────────

export function ValueBasedVbcSection({
  panel,
  projectedStars,
}: {
  panel: CockpitPanelCommandResponse;
  projectedStars: number;
}) {
  const { data: hccResp, isError: hccErr } = useHccCapture();
  const { data: emResp } = useEmDistribution();
  const { data: missedResp } = useMissedOpportunities();

  const overallHcc = hccResp?.data?.overall;
  const overallEm = emResp?.data?.overall;
  const missed = missedResp?.data;

  return (
    <div className="space-y-3">
      {hccErr && <QueryError what="HCC capture & coding metrics" />}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
        <div className="neo-surface p-3.5">
          <div className="flex items-center gap-1.5">
            <div className="text-[9.5px] uppercase font-bold tracking-[0.07em] text-dim">CMS Quality Stars</div>
            <ModeledChip />
          </div>
          <div className="text-2xl font-bold font-data text-emerald tabular-nums mt-1">
            {panel.kpis.currentStars.toFixed(1)}★ → {projectedStars.toFixed(1)}★
          </div>
        </div>

        <div className="neo-surface p-3.5">
          <div className="text-[9.5px] uppercase font-bold tracking-[0.07em] text-dim">HCC Capture Rate</div>
          <div className="text-2xl font-bold font-data text-info tabular-nums mt-1">
            {overallHcc
              ? `${Math.round(overallHcc.capture_pct)}%`
              : panel.legacyIntegrations.hccCapturePct != null
                ? `${panel.legacyIntegrations.hccCapturePct}%`
                : '—'}
          </div>
          {overallHcc && (
            <p className="text-[10.5px] font-data text-dim mt-0.5 tabular-nums">
              {overallHcc.coded} / {overallHcc.evident} evident
            </p>
          )}
        </div>

        <div className="neo-surface p-3.5">
          <div className="text-[9.5px] uppercase font-bold tracking-[0.07em] text-dim">E&amp;M Level 4+</div>
          <div className="text-2xl font-bold font-data text-bright tabular-nums mt-1">
            {overallEm ? `${Math.round(overallEm.pct_level4plus)}%` : '—'}
          </div>
          {overallEm && (
            <p className="text-[10.5px] font-data text-dim mt-0.5 tabular-nums">
              L3 {overallEm.level3} · L4 {overallEm.level4} · L5 {overallEm.level5}
            </p>
          )}
        </div>

        <div className="neo-surface p-3.5">
          <div className="text-[9.5px] uppercase font-bold tracking-[0.07em] text-dim">Uncoded HCC Gap</div>
          <div className="text-2xl font-bold font-data text-crimson tabular-nums mt-1">
            {missed?.total_uncoded_hcc ?? panel.kpis.totalUnlistedDx}
          </div>
          <Link to="/coding" className="text-[10.5px] text-info hover:underline mt-0.5 inline-flex items-center gap-1">
            <BadgeDollarSign size={11} /> Coding &amp; HCC
          </Link>
        </div>
      </div>

      {missed && ((missed.uncoded_hcc?.length ?? 0) > 0 || (missed.lab_evident?.length ?? 0) > 0) && (
        <div className="neo-surface p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <AlertTriangle size={13} className="text-amber" aria-hidden="true" />
            Missed Documentation Opportunities
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {[...(missed.uncoded_hcc ?? []), ...(missed.lab_evident ?? [])].slice(0, 9).map((row) => (
              <div key={row.label} className="neo-well p-2.5 flex items-center justify-between">
                <span className="text-xs text-bright truncate">{row.label}</span>
                <span className="sig-chip caution tabular-nums">{row.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
