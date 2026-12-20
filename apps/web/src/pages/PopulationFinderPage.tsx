// =============================================================================
// Medgnosis Web — Population Finder (Chart-Truth Reconciliation Ledger)
// Phansalkar tabular worklist for lab/vitals-evident unlisted & generic diagnoses
// =============================================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Check,
  X,
  Ban,
  Clock,
  FlaskConical,
  Activity,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { ConfirmModal } from '../components/ConfirmModal.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  usePopulationFinder,
  useFinderActions,
  type FinderCandidate,
} from '../hooks/usePopulationFinder.js';

const FINDING_META: Record<string, { label: string; tone: 'caution' | 'critical' | 'info' }> = {
  ckd_restage: { label: 'Re-Stage CKD', tone: 'caution' },
  ckd_unlabeled: { label: 'Unlabeled CKD', tone: 'critical' },
  obesity_unlabeled: { label: 'Unlabeled Obesity', tone: 'info' },
};

function EvidenceCell({ c }: { c: FinderCandidate }) {
  const when = c.evidence.observed_at
    ? new Date(c.evidence.observed_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: '2-digit',
      })
    : '—';
  if (c.evidence.egfr != null) {
    return (
      <span className="inline-flex items-center gap-1.5 font-data text-[11px] tabular-nums">
        <FlaskConical size={11} className="text-info flex-shrink-0" aria-hidden="true" />
        <span className="text-dim">eGFR</span>
        <span className="font-bold text-amber">{c.evidence.egfr}</span>
        <span className="text-ghost text-[10px]">· {when}</span>
      </span>
    );
  }
  if (c.evidence.bmi != null) {
    return (
      <span className="inline-flex items-center gap-1.5 font-data text-[11px] tabular-nums">
        <Activity size={11} className="text-info flex-shrink-0" aria-hidden="true" />
        <span className="text-dim">BMI</span>
        <span className="font-bold text-amber">{c.evidence.bmi}</span>
        <span className="text-ghost text-[10px]">· {when}</span>
      </span>
    );
  }
  return <span className="text-xs text-ghost">—</span>;
}

function CandidateTableRow({ c, showActions }: { c: FinderCandidate; showActions: boolean }) {
  const { accept, reject, dismiss } = useFinderActions();
  const toast = useToast();
  const busy = accept.isPending || reject.isPending || dismiss.isPending;
  const [confirmDismiss, setConfirmDismiss] = useState(false);

  const meta = FINDING_META[c.finding_type] ?? { label: c.finding_type, tone: 'info' as const };

  const act = (
    fn: { mutate: (v: never, opts?: { onSuccess?: () => void; onError?: () => void }) => void },
    arg: unknown,
    okMsg: string,
  ): void => {
    fn.mutate(arg as never, {
      onSuccess: () => toast.success(okMsg),
      onError: () => toast.error('Action failed'),
    });
  };

  return (
    <>
      <tr className="border-b border-edge/20 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors">
        <td className="py-2 pl-3 pr-2 whitespace-nowrap">
          <span className={`sig-chip ${meta.tone} text-[9.5px] font-extrabold uppercase`}>
            <span className={`beacon ${meta.tone}`} aria-hidden="true" />
            <span>{meta.label}</span>
          </span>
        </td>

        <td className="py-2 px-2 whitespace-nowrap">
          <Link
            to={`/patients/${c.patient_id}`}
            className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
          >
            <span>{c.patient_name}</span>
            <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
          </Link>
        </td>

        <td className="py-2 px-2">
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            {c.current_icd10 && (
              <>
                <span className="font-data text-[11px] text-dim line-through">{c.current_icd10}</span>
                <span className="text-ghost">→</span>
              </>
            )}
            <span className="sig-chip info font-data">{c.suggested_icd10}</span>
            <span className="text-bright font-medium truncate max-w-[240px]">{c.suggested_name}</span>
          </div>
        </td>

        <td className="py-2 px-2 whitespace-nowrap">
          <EvidenceCell c={c} />
        </td>

        {showActions && (
          <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => act(accept, c.candidate_id, `Added ${c.suggested_icd10} to problem list`)}
                disabled={busy}
                className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px] disabled:opacity-50"
              >
                <Check size={10} aria-hidden="true" />
                <span>Accept</span>
              </button>
              <button
                type="button"
                onClick={() => act(reject, c.candidate_id, 'Rejected')}
                disabled={busy}
                className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
              >
                <X size={10} aria-hidden="true" />
                <span>Reject</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDismiss(true)}
                disabled={busy}
                title="Patient does not have this condition (permanent dismissal)"
                className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50 hover:border-crimson/50 hover:text-crimson"
              >
                <Ban size={10} aria-hidden="true" />
                <span>Does not have</span>
              </button>
              <button
                type="button"
                onClick={() => act(dismiss, { id: c.candidate_id, reason: 'snooze' }, 'Snoozed 12 months')}
                disabled={busy}
                title="Snooze for 12 months"
                className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
              >
                <Clock size={10} aria-hidden="true" />
                <span>12mo</span>
              </button>
            </div>
          </td>
        )}
      </tr>

      <ConfirmModal
        open={confirmDismiss}
        title="Permanently dismiss this suggestion?"
        body={`Marks ${c.suggested_name} as not present for ${c.patient_name}. It won't resurface for this patient.`}
        confirmLabel="Does not have"
        confirmVariant="danger"
        onConfirm={() => {
          act(dismiss, { id: c.candidate_id, reason: 'does_not_have' }, 'Marked: does not have');
          setConfirmDismiss(false);
        }}
        onCancel={() => setConfirmDismiss(false)}
      />
    </>
  );
}

export function PopulationFinderPage() {
  const [status, setStatus] = useState<'pending' | 'accepted' | 'rejected'>('pending');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const { data, isLoading, isError, refetch } = usePopulationFinder(status);
  const allCandidates = data?.data ?? [];
  const candidates =
    typeFilter === 'all'
      ? allCandidates
      : allCandidates.filter((c) => c.finding_type === typeFilter);

  const tabs: Array<{ key: typeof status; label: string }> = [
    { key: 'pending', label: 'Pending' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'rejected', label: 'Dismissed' },
  ];

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Chart Truth Registry"
        title="Population Finder"
        icon={<Search size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          status === 'pending' && allCandidates.length > 0 ? (
            <span className="sig-chip info font-data tabular-nums">
              {allCandidates.length} To Review
            </span>
          ) : undefined
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {allCandidates.length > 0 && (
              <div className="flex items-center gap-1">
                {(['all', 'ckd_unlabeled', 'ckd_restage', 'obesity_unlabeled'] as const).map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setTypeFilter(ft)}
                    className={`neo-btn py-0.5 px-2 text-[10.5px] ${typeFilter === ft ? 'is-active' : ''}`}
                  >
                    {ft === 'all' ? 'All' : FINDING_META[ft].label}
                  </button>
                ))}
              </div>
            )}

            <div className="tier-switcher" role="tablist" aria-label="Population finder status">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={status === t.key}
                  onClick={() => setStatus(t.key)}
                  className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${status === t.key ? 'is-active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div className="neo-surface p-0 overflow-hidden">
        {isLoading ? (
          <div className="p-3 space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton h-10 rounded" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-4">
            <QueryError what="the review worklist" onRetry={() => void refetch()} />
          </div>
        ) : candidates.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <Search size={22} className="text-ghost mx-auto" aria-hidden="true" />
            <p className="text-xs font-bold text-bright">
              Nothing {status === 'pending' ? 'to review' : `in ${status}`}
            </p>
            <p className="text-[11px] text-dim">
              Nightly biomarker sweeps populate this chart-truth ledger automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  <th className="py-2 pl-3 pr-2 w-[140px]">Finding</th>
                  <th className="py-2 px-2">Patient</th>
                  <th className="py-2 px-2">ICD-10 Reconciliation</th>
                  <th className="py-2 px-2">Biomarker Proof</th>
                  {status === 'pending' && (
                    <th className="py-2 pl-2 pr-3 text-right w-[300px]">Decision</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <CandidateTableRow
                    key={c.candidate_id}
                    c={c}
                    showActions={status === 'pending'}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
