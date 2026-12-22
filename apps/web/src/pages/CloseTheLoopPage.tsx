// =============================================================================
// Medgnosis Web — Close the Loop (Abnormal Result Safety-Net Ledger)
// Phansalkar tabular disposition worklist + CHA2DS2-VASc anticoagulation gap tab
// =============================================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  PhoneOff,
  FileCheck,
  Eye,
  HeartPulse,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  useOpenLoops,
  useLoopStats,
  useLoopOutcomes,
  useResolveLoop,
  useRiskScores,
  type OpenLoop,
  type ClosureType,
  type OutcomeWindowDays,
} from '../hooks/useCloseTheLoop.js';

function severityTone(sev: string): 'critical' | 'caution' | 'nominal' {
  if (sev === 'critical') return 'critical';
  if (sev === 'high') return 'caution';
  return 'nominal';
}

function LoopTableRow({ loop, showActions }: { loop: OpenLoop; showActions: boolean }) {
  const resolve = useResolveLoop();
  const toast = useToast();
  const tone = severityTone(loop.severity);

  const act = (closure_type: ClosureType, msg: string): void => {
    resolve.mutate(
      { id: loop.loop_id, closure_type },
      { onSuccess: () => toast.success(msg), onError: () => toast.error('Resolve failed') },
    );
  };

  return (
    <tr
      className={`border-b border-edge/20 hover:bg-[var(--bg-surface-hover)]/75 transition-colors ${
        loop.severity === 'critical' && showActions
          ? 'border-l-2 border-l-crimson bg-[var(--sig-critical-soft)]/30'
          : ''
      }`}
    >
      <td className="py-2 pl-3 pr-2 whitespace-nowrap">
        <span className={`sig-chip ${tone} uppercase font-extrabold text-[9.5px]`}>
          <span className={`beacon ${tone}`} aria-hidden="true" />
          <span>{loop.severity}</span>
        </span>
      </td>

      <td className="py-2 px-2 whitespace-nowrap">
        <Link
          to={`/patients/${loop.patient_id}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
        >
          <span>{loop.patient_name}</span>
          <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
        </Link>
      </td>

      <td className="py-2 px-2 min-w-[200px]">
        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          <span className="font-medium text-bright">{loop.order_name ?? 'Result'}</span>
          {loop.result_value && (
            <span className="font-data font-bold tabular-nums text-amber">{loop.result_value}</span>
          )}
          {loop.abnormal_flag && (
            <span className="sig-chip caution font-data text-[9px]">{loop.abnormal_flag}</span>
          )}
        </div>
      </td>

      <td className="py-2 px-2 text-[11px] text-dim whitespace-nowrap">
        <span className="capitalize">{loop.obligation.replace(/_/g, ' ')}</span>
        <span className="font-data text-ghost ml-1.5">· due {loop.due_date}</span>
      </td>

      <td className="py-2 px-2 text-right font-data text-[11px] tabular-nums whitespace-nowrap">
        {loop.days_overdue > 0 ? (
          <span className="text-crimson font-bold">{loop.days_overdue}d overdue</span>
        ) : (
          <span className="text-ghost">On time</span>
        )}
      </td>

      {showActions && (
        <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => act('appropriate_care', 'Documented: appropriate care')}
              disabled={resolve.isPending}
              className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px] disabled:opacity-50"
            >
              <FileCheck size={10} aria-hidden="true" />
              <span>Appropriate</span>
            </button>
            <button
              type="button"
              onClick={() => act('reviewed', 'Reviewed / resolved')}
              disabled={resolve.isPending}
              className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
            >
              <Eye size={10} aria-hidden="true" />
              <span>Reviewed</span>
            </button>
            <button
              type="button"
              onClick={() => act('refused', 'Documented refusal')}
              disabled={resolve.isPending}
              className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
            >
              <span>Refused</span>
            </button>
            <button
              type="button"
              onClick={() => act('unable_to_reach', 'Documented: unable to reach')}
              disabled={resolve.isPending}
              className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
              title="Document unable to reach"
            >
              <PhoneOff size={10} aria-hidden="true" />
              <span>UTR</span>
            </button>
          </div>
        </td>
      )}
    </tr>
  );
}

function RiskPanel() {
  const { data, isError, refetch } = useRiskScores('CHA2DS2_VASC', false);
  if (isError) {
    return (
      <div className="neo-surface p-4">
        <QueryError what="CHA₂DS₂-VASc stroke risk scores" onRetry={() => void refetch()} />
      </div>
    );
  }
  const scores = (data?.data ?? []).slice().sort((a, b) => (b.score_numeric ?? 0) - (a.score_numeric ?? 0));

  return (
    <div className="neo-surface p-0 overflow-hidden">
      <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HeartPulse size={13} className="text-info" aria-hidden="true" />
          <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
            Atrial Fibrillation Stroke Prevention
          </span>
          <h2 className="text-xs font-bold text-bright">CHA₂DS₂-VASc Anticoagulation Gaps</h2>
        </div>
        <span className="sig-chip critical font-data tabular-nums">
          {scores.filter((s) => s.care_gap).length} Gaps / {scores.length} Total
        </span>
      </div>

      {scores.length === 0 ? (
        <div className="p-8 text-center text-xs text-dim">No AFib CHA₂DS₂-VASc scores available.</div>
      ) : (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              <th className="py-2 pl-3 pr-2">Patient</th>
              <th className="py-2 px-2 w-[90px] text-right">Score</th>
              <th className="py-2 px-2 w-[120px]">Risk Band</th>
              <th className="py-2 pl-2 pr-3 w-[150px] text-right">Anticoagulation</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((s) => (
              <tr
                key={s.patient_id}
                className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
              >
                <td className="py-2 pl-3 pr-2">
                  <Link
                    to={`/patients/${s.patient_id}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
                  >
                    <span>{s.patient_name}</span>
                    <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
                  </Link>
                </td>
                <td className="py-2 px-2 text-right font-data text-xs font-bold tabular-nums text-bright">
                  {s.score_numeric}
                </td>
                <td className="py-2 px-2">
                  <span
                    className={`sig-chip capitalize ${
                      s.risk_category === 'high' ? 'caution' : 'nominal'
                    }`}
                  >
                    {s.risk_category}
                  </span>
                </td>
                <td className="py-2 pl-2 pr-3 text-right">
                  {s.care_gap ? (
                    <span className="sig-chip critical">Anticoag Gap</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald">
                      <CheckCircle2 size={11} aria-hidden="true" />
                      <span>Managed</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const OUTCOME_LABELS: Record<string, string> = {
  gap_closure: 'Gap Closure',
  order_completion: 'Orders Completed',
  referral_completion: 'Referrals Completed',
  alert_acknowledgment: 'Alerts Ack’d',
  patient_outreach: 'Patient Outreach',
};

export function CloseTheLoopPage() {
  const [view, setView] = useState<'open' | 'closed' | 'afib'>('open');
  const [windowDays, setWindowDays] = useState<OutcomeWindowDays>(90);
  const [page, setPage] = useState(1);
  const perPage = 50;

  const statsQuery = useLoopStats();
  const outcomesQuery = useLoopOutcomes(windowDays);
  const outcomes = outcomesQuery.data?.data;
  const byStatus = statsQuery.data?.data?.by_status ?? [];
  const openCount = byStatus.find((s) => s.loop_status === 'open')?.n ?? 0;
  const closedCount = byStatus.find((s) => s.loop_status === 'closed')?.n ?? 0;
  const trackedTotal = openCount + closedCount;

  const loopStatus = view === 'closed' ? 'closed' : 'open';
  const { data, isLoading, isError, refetch } = useOpenLoops(loopStatus, page, perPage);
  const loops = data?.data ?? [];
  const total = (data?.meta as { total?: number } | undefined)?.total ?? loops.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Result Safety Net"
        title="Close the Loop"
        icon={<ShieldCheck size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <>
            <span className="sig-chip nominal font-data tabular-nums">{trackedTotal} Tracked</span>
            <span className="sig-chip caution font-data tabular-nums">{openCount} Open</span>
            <span className="sig-chip optimal font-data tabular-nums">{closedCount} Closed</span>
          </>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="tier-switcher" role="tablist" aria-label="Close the loop views">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'open'}
                onClick={() => {
                  setView('open');
                  setPage(1);
                }}
                className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${view === 'open' ? 'is-active' : ''}`}
              >
                Open Loops ({openCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'closed'}
                onClick={() => {
                  setView('closed');
                  setPage(1);
                }}
                className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${view === 'closed' ? 'is-active' : ''}`}
              >
                Closed ({closedCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'afib'}
                onClick={() => setView('afib')}
                className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${view === 'afib' ? 'is-active' : ''}`}
              >
                CHA₂DS₂-VASc Gaps
              </button>
            </div>

            {view !== 'afib' && total > perPage && (
              <div className="flex items-center gap-1.5 text-[11px] text-dim font-data tabular-nums">
                <span>
                  Pg {page}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        }
      />

      {/* Outcome Rates Strip (GC-14 / D5 — real numerator/denominator over 30/60/90d) */}
      <section className="neo-surface p-3 space-y-2.5" aria-label="Close-the-loop outcome metrics">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
              Closed-Loop Outcomes
            </span>
            {outcomes && (
              <span className="text-[10.5px] font-data text-ghost tabular-nums">
                {outcomes.window_start} → {outcomes.as_of}
                {outcomes.provider_scoped ? ' · Panel-scoped' : ' · Population'}
              </span>
            )}
          </div>
          <div className="inline-flex items-center gap-1" role="group" aria-label="Outcome window">
            {([30, 60, 90] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                aria-pressed={windowDays === days}
                className={`neo-btn py-0.5 px-2 text-[10px] font-data ${
                  windowDays === days ? 'is-active' : ''
                }`}
              >
                {days}d
              </button>
            ))}
          </div>
        </div>

        {outcomesQuery.isError ? (
          <QueryError what="outcome metrics" onRetry={() => void outcomesQuery.refetch()} />
        ) : outcomes ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <div className="neo-well p-2.5">
              <div className="text-[9.5px] uppercase font-bold text-info">Overall Rate</div>
              <div className="text-base font-bold font-data text-bright tabular-nums mt-0.5">
                {outcomes.overall.rate != null ? `${Math.round(outcomes.overall.rate * 100)}%` : '—'}
              </div>
              <div className="text-[10px] font-data text-dim tabular-nums">
                {outcomes.overall.met.toLocaleString()} / {outcomes.overall.eligible.toLocaleString()}
              </div>
            </div>
            {outcomes.metrics.map((m) => (
              <div key={m.outcome} className="neo-well p-2.5">
                <div className="text-[9.5px] uppercase font-bold text-dim truncate">
                  {OUTCOME_LABELS[m.outcome] ?? m.outcome}
                </div>
                <div className="text-base font-bold font-data text-bright tabular-nums mt-0.5">
                  {m.rate != null ? `${Math.round(m.rate * 100)}%` : '—'}
                </div>
                <div className="text-[10px] font-data text-ghost tabular-nums truncate">
                  {m.met.toLocaleString()} / {m.eligible.toLocaleString()} {m.numerator_label}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="skeleton h-14 rounded" />
            ))}
          </div>
        )}
      </section>

      {view === 'afib' ? (
        <RiskPanel />
      ) : (
        <div className="neo-surface p-0 overflow-hidden">
          {isLoading ? (
            <div className="p-3 space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton h-10 rounded" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-4">
              <QueryError what={`${loopStatus} loops`} onRetry={() => void refetch()} />
            </div>
          ) : loops.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <ShieldCheck size={22} className="text-emerald mx-auto" aria-hidden="true" />
              <p className="text-xs font-bold text-bright">No {loopStatus} loops</p>
              <p className="text-[11px] text-dim">All tracked abnormal results have a documented disposition.</p>
            </div>
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    <th className="py-2 pl-3 pr-2 w-[96px]">Severity</th>
                    <th className="py-2 px-2">Patient</th>
                    <th className="py-2 px-2">Abnormal Result</th>
                    <th className="py-2 px-2">Obligation &amp; Due</th>
                    <th className="py-2 px-2 text-right w-[100px]">Status</th>
                    {view === 'open' && (
                      <th className="py-2 pl-2 pr-3 text-right w-[290px]">Disposition</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {loops.map((loop) => (
                    <LoopTableRow key={loop.loop_id} loop={loop} showActions={view === 'open'} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
