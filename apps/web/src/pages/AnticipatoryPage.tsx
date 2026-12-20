// =============================================================================
// Medgnosis Web — Anticipatory Care (AMP Outreach · Auto-Orders · MTM)
// Compact inline Capture-Rate ROI bar + Phansalkar tabular pre-visit worklists
// =============================================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  X,
  FileSignature,
  Pill,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  useAmpWorklist,
  useAmpRoi,
  useAmpDisposition,
  useEnrollments,
  useEnrollmentActions,
  useMtmReferrals,
  useMtmAdvance,
  type AmpDisposition,
  type AmpOutreach,
} from '../hooks/useAnticipatory.js';

const TIER_LABEL: Record<number, string> = {
  1: 'Pre-Visit (T-14)',
  2: 'Not Seen 1yr',
  3: 'Drifting Away',
};

const DISPOSITIONS: { key: AmpDisposition; label: string }[] = [
  { key: 'labs_completed', label: 'Labs' },
  { key: 'procedure', label: 'Proc' },
  { key: 'reminder', label: 'Remind' },
  { key: 'education', label: 'Edu' },
  { key: 'referral', label: 'Refer' },
  { key: 'declined', label: 'Declined' },
];

function currency(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

function CompactRoiBar() {
  const { data } = useAmpRoi();
  const [rate, setRate] = useState(30);
  const rows = data?.data ?? [];
  const total = rows.reduce((s, r) => s + r.opportunity, 0);
  const captured = (total * rate) / 100;

  return (
    <div className="neo-surface px-3.5 py-2.5 flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-3 min-w-[240px] flex-1">
        <div className="flex-shrink-0">
          <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-info">
            Capture-Rate ROI
          </div>
          <div className="font-data text-base font-extrabold text-gold tabular-nums leading-tight">
            {currency(captured)}
          </div>
        </div>
        <div className="flex-1 max-w-xs space-y-0.5">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="w-full accent-teal cursor-pointer"
            aria-label="Capture rate"
          />
          <div className="flex justify-between text-[10px] font-data text-dim tabular-nums">
            <span>{rate}% capture</span>
            <span className="text-ghost">100% = {currency(total)}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {rows.map((r) => (
          <div key={r.amp_tier} className="neo-well px-2.5 py-1 text-right">
            <div className="text-[9px] font-bold uppercase text-dim">
              {TIER_LABEL[r.amp_tier] ?? `Tier ${r.amp_tier}`}
            </div>
            <div className="font-data text-xs font-bold tabular-nums text-bright">
              {currency((r.opportunity * rate) / 100)}
              <span className="text-[9.5px] font-normal text-ghost ml-1">({r.pending_gaps})</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AmpTableRow({ o }: { o: AmpOutreach }) {
  const disposition = useAmpDisposition();
  const toast = useToast();
  const act = (d: AmpDisposition): void => {
    disposition.mutate(
      { id: o.outreach_id, disposition: d },
      {
        onSuccess: () => toast.success(`Recorded: ${d.replace(/_/g, ' ')}`),
        onError: () => toast.error('Failed'),
      },
    );
  };

  return (
    <tr className="border-b border-edge/20 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors">
      <td className="py-2 pl-3 pr-2 whitespace-nowrap">
        <Link
          to={`/patients/${o.patient_id}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
        >
          <span>{o.patient_name}</span>
          <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
        </Link>
      </td>
      <td className="py-2 px-2 text-xs text-dim max-w-[260px] truncate">
        {o.measure_name ?? 'Care gap'}
      </td>
      <td className="py-2 px-2 font-data text-[11px] text-info tabular-nums whitespace-nowrap">
        {o.appointment_date ?? '—'}
      </td>
      <td className="py-2 px-2 text-right font-data text-xs font-bold text-gold tabular-nums whitespace-nowrap">
        {o.net_revenue != null ? currency(o.net_revenue) : '—'}
      </td>
      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1">
          {DISPOSITIONS.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => act(d.key)}
              disabled={disposition.isPending}
              className={`neo-btn py-0.5 px-1.5 text-[10px] disabled:opacity-50 ${
                d.key === 'declined' ? 'hover:border-crimson/50 hover:text-crimson' : ''
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </td>
    </tr>
  );
}

function AmpSection({ tier, onTierChange }: { tier: number; onTierChange: (t: number) => void }) {
  const { data, isLoading, isError, refetch } = useAmpWorklist(tier);
  const rows = data?.data ?? [];

  return (
    <div className="neo-surface p-0 overflow-hidden">
      <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTierChange(t)}
              className={`neo-btn py-0.5 px-2.5 text-[10.5px] ${tier === t ? 'is-active' : ''}`}
            >
              {TIER_LABEL[t]}
            </button>
          ))}
        </div>
        <span className="sig-chip nominal font-data tabular-nums">{rows.length} Pending</span>
      </div>

      {isLoading ? (
        <div className="p-3 space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-9 rounded" />
          ))}
        </div>
      ) : isError ? (
        <div className="p-4">
          <QueryError what="the outreach worklist" onRetry={() => void refetch()} />
        </div>
      ) : rows.length === 0 ? (
        <div className="p-8 text-center text-xs text-dim">No pending outreach in this tier.</div>
      ) : (
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                <th className="py-2 pl-3 pr-2">Patient</th>
                <th className="py-2 px-2">Care Gap</th>
                <th className="py-2 px-2 w-[110px]">Appt Date</th>
                <th className="py-2 px-2 w-[90px] text-right">Net Rev</th>
                <th className="py-2 pl-2 pr-3 text-right w-[320px]">Outreach Disposition</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <AmpTableRow key={o.outreach_id} o={o} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function EnrollmentSection() {
  const { data, isError, refetch } = useEnrollments('pending');
  const { cosign, disenroll } = useEnrollmentActions();
  const toast = useToast();
  const rows = data?.data ?? [];

  if (isError) {
    return (
      <div className="neo-surface p-4">
        <QueryError what="the co-sign queue" onRetry={() => void refetch()} />
      </div>
    );
  }
  return (
    <div className="neo-surface p-0 overflow-hidden">
      {rows.length === 0 ? (
        <div className="p-8 text-center text-xs text-dim">No enrollments awaiting co-sign.</div>
      ) : (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              <th className="py-2 pl-3 pr-2">Patient</th>
              <th className="py-2 px-2">Standing Protocol</th>
              <th className="py-2 pl-2 pr-3 text-right w-[180px]">Decision</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr
                key={e.enrollment_id}
                className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
              >
                <td className="py-2 pl-3 pr-2">
                  <Link
                    to={`/patients/${e.patient_id}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
                  >
                    <span>{e.patient_name}</span>
                    <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
                  </Link>
                </td>
                <td className="py-2 px-2 text-xs text-dim">{e.protocol_name}</td>
                <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        cosign.mutate(e.enrollment_id, {
                          onSuccess: () => toast.success('Co-signed — protocol active'),
                          onError: () => toast.error('Failed'),
                        })
                      }
                      disabled={cosign.isPending}
                      className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px] disabled:opacity-50"
                    >
                      <FileSignature size={10} aria-hidden="true" />
                      <span>Co-sign</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        disenroll.mutate(e.enrollment_id, {
                          onSuccess: () => toast.success('Dis-enrolled'),
                          onError: () => toast.error('Failed'),
                        })
                      }
                      disabled={disenroll.isPending}
                      className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
                    >
                      <X size={10} aria-hidden="true" />
                      <span>Deny</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function MtmSection() {
  const { data, isError, refetch } = useMtmReferrals();
  const advance = useMtmAdvance();
  const toast = useToast();
  const rows = data?.data ?? [];

  if (isError) {
    return (
      <div className="neo-surface p-4">
        <QueryError what="MTM referrals" onRetry={() => void refetch()} />
      </div>
    );
  }
  return (
    <div className="neo-surface p-0 overflow-hidden">
      {rows.length === 0 ? (
        <div className="p-8 text-center text-xs text-dim">No active MTM referrals.</div>
      ) : (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              <th className="py-2 pl-3 pr-2">Patient</th>
              <th className="py-2 px-2">Condition &amp; Trigger</th>
              <th className="py-2 px-2 w-[130px]">MTM Status</th>
              <th className="py-2 pl-2 pr-3 text-right w-[120px]">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 25).map((m) => (
              <tr
                key={m.mtm_id}
                className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
              >
                <td className="py-2 pl-3 pr-2">
                  <Link
                    to={`/patients/${m.patient_id}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
                  >
                    <span>{m.patient_name}</span>
                    <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
                  </Link>
                </td>
                <td className="py-2 px-2 text-xs text-dim capitalize">
                  {m.condition} · {m.trigger_code}{' '}
                  <span className="font-data font-bold text-amber">{m.trigger_value}</span>
                </td>
                <td className="py-2 px-2">
                  <span className="sig-chip info capitalize">
                    {m.mtm_status.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() =>
                      advance.mutate(
                        { id: m.mtm_id, at_goal: true },
                        {
                          onSuccess: () => toast.success('Advanced — at goal'),
                          onError: () => toast.error('Failed'),
                        },
                      )
                    }
                    disabled={advance.isPending}
                    className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px] disabled:opacity-50"
                  >
                    <Check size={10} aria-hidden="true" />
                    <span>At goal</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function AnticipatoryPage() {
  const [tab, setTab] = useState<'amp' | 'cosign' | 'mtm'>('amp');
  const [tier, setTier] = useState(1);

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Pre-Visit Huddle Engine"
        title="Anticipatory Care"
        icon={<CalendarClock size={14} strokeWidth={1.7} aria-hidden="true" />}
        actions={
          <div className="tier-switcher" role="tablist" aria-label="Anticipatory care worklists">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'amp'}
              onClick={() => setTab('amp')}
              className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${tab === 'amp' ? 'is-active' : ''}`}
            >
              <CalendarClock size={11} aria-hidden="true" />
              <span>AMP Outreach</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'cosign'}
              onClick={() => setTab('cosign')}
              className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${tab === 'cosign' ? 'is-active' : ''}`}
            >
              <FileSignature size={11} aria-hidden="true" />
              <span>Auto-Orders Co-Sign</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mtm'}
              onClick={() => setTab('mtm')}
              className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${tab === 'mtm' ? 'is-active' : ''}`}
            >
              <Pill size={11} aria-hidden="true" />
              <span>MTM Referrals</span>
            </button>
          </div>
        }
      />

      <CompactRoiBar />

      {tab === 'amp' && <AmpSection tier={tier} onTierChange={setTier} />}
      {tab === 'cosign' && <EnrollmentSection />}
      {tab === 'mtm' && <MtmSection />}
    </div>
  );
}
