// =============================================================================
// Medgnosis Web — Cohort Manager (Specialist Population & Closed-Loop PCP Feed)
// Phansalkar tabular member roster + tracked closed-loop PCP disposition log
// =============================================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UsersRound, Send, CheckCircle2, ExternalLink } from 'lucide-react';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  useCohorts,
  useCohortMembers,
  useCohortMessages,
  useCohortActions,
  type CohortMember,
} from '../hooks/useCohorts.js';

function MemberTableRow({ m, cohortName }: { m: CohortMember; cohortName: string }) {
  const { sendMessage } = useCohortActions();
  const toast = useToast();

  const onMessage = (): void => {
    sendMessage.mutate(
      {
        patient_id: m.patient_id,
        subject: `${cohortName} — specialist review`,
        required_disposition: 'Review and document plan within 2 weeks',
      },
      {
        onSuccess: () => toast.success('Closed-loop message sent to PCP'),
        onError: () => toast.error('Send failed'),
      },
    );
  };

  return (
    <tr className="border-b border-edge/20 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors">
      <td className="py-2 pl-3 pr-2 whitespace-nowrap">
        <Link
          to={`/patients/${m.patient_id}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
        >
          <span>{m.patient_name}</span>
          <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
        </Link>
      </td>
      <td className="py-2 px-2">
        <div className="flex items-center gap-1 flex-wrap">
          {m.flags.map((f) => (
            <span key={f} className="sig-chip caution text-[9.5px]">
              {f.replace(/_/g, ' ')}
            </span>
          ))}
          {m.conditions.slice(0, 3).map((c) => (
            <span key={c} className="font-data text-[10px] text-ghost">
              {c}
            </span>
          ))}
        </div>
      </td>
      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={onMessage}
          disabled={sendMessage.isPending}
          className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
        >
          <Send size={10} className="text-info" aria-hidden="true" />
          <span>Message PCP</span>
        </button>
      </td>
    </tr>
  );
}

function MessagesPanel() {
  const { data, isError, refetch } = useCohortMessages();
  const { resolveMessage } = useCohortActions();
  const toast = useToast();
  const messages = data?.data ?? [];

  if (isError) {
    return (
      <div className="p-4">
        <QueryError what="closed-loop messages" onRetry={() => void refetch()} />
      </div>
    );
  }
  if (messages.length === 0) {
    return <div className="p-8 text-center text-xs text-dim">No closed-loop messages yet.</div>;
  }

  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
          <th className="py-2 pl-3 pr-2">Patient &amp; Guidance</th>
          <th className="py-2 pl-2 pr-3 text-right w-[110px]">Status</th>
        </tr>
      </thead>
      <tbody>
        {messages.map((m) => (
          <tr
            key={m.message_id}
            className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
          >
            <td className="py-2 pl-3 pr-2">
              <div className="text-xs font-bold text-bright truncate">{m.subject}</div>
              <div className="text-[10.5px] text-dim mt-0.5">
                {m.patient_name} · {m.required_disposition ?? 'Review'}
              </div>
              {m.disposition && (
                <div className="text-[10.5px] text-emerald mt-0.5">✓ {m.disposition}</div>
              )}
            </td>
            <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap align-middle">
              {m.status === 'resolved' ? (
                <span className="sig-chip optimal text-[9.5px]">
                  <CheckCircle2 size={10} aria-hidden="true" />
                  <span>Resolved</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    resolveMessage.mutate(
                      { id: m.message_id, disposition: 'Reviewed; plan documented' },
                      {
                        onSuccess: () => toast.success('Loop closed'),
                        onError: () => toast.error('Failed'),
                      },
                    )
                  }
                  disabled={resolveMessage.isPending}
                  className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px] disabled:opacity-50"
                >
                  <CheckCircle2 size={10} aria-hidden="true" />
                  <span>Resolve</span>
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CohortManagerPage() {
  const { data: cohortsData, isError: cohortsError, refetch: refetchCohorts } = useCohorts();
  const cohorts = cohortsData?.data ?? [];
  const [selected, setSelected] = useState<number | null>(null);
  const activeId = selected ?? cohorts[0]?.cohort_id ?? null;
  const { data: membersData, isLoading, isError, refetch } = useCohortMembers(activeId);
  const members = membersData?.data ?? [];
  const activeCohort = cohorts.find((c) => c.cohort_id === activeId);

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Specialist Registries"
        title="Cohort Manager"
        icon={<UsersRound size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <span className="sig-chip info font-data tabular-nums">
            {cohorts.length} Cohorts · {members.length} Members
          </span>
        }
        actions={
          cohorts.length > 0 ? (
            <div className="flex items-center gap-1 flex-wrap">
              {cohorts.map((c) => (
                <button
                  key={c.cohort_id}
                  type="button"
                  onClick={() => setSelected(c.cohort_id)}
                  className={`neo-btn py-0.5 px-2.5 text-[10.5px] ${
                    activeId === c.cohort_id ? 'is-active' : ''
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />

      {cohortsError && (
        <div className="neo-surface p-4">
          <QueryError what="cohorts" onRetry={() => void refetchCohorts()} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Left 7 Cols: Cohort Member Roster */}
        <section className="lg:col-span-7 neo-surface p-0 overflow-hidden">
          <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                Active Cohort
              </span>
              <h2 className="text-xs font-bold text-bright">
                {activeCohort ? activeCohort.name : 'Members'}
              </h2>
            </div>
            <span className="sig-chip nominal font-data tabular-nums">{members.length}</span>
          </div>

          {isLoading ? (
            <div className="p-3 space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-9 rounded" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-4">
              <QueryError what="cohort members" onRetry={() => void refetch()} />
            </div>
          ) : members.length === 0 ? (
            <div className="p-8 text-center text-xs text-dim">No matching patients in this cohort.</div>
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    <th className="py-2 pl-3 pr-2">Patient</th>
                    <th className="py-2 px-2">Risk Flags &amp; Conditions</th>
                    <th className="py-2 pl-2 pr-3 text-right w-[136px]">Handoff</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <MemberTableRow
                      key={m.patient_id}
                      m={m}
                      cohortName={activeCohort?.name ?? 'Cohort'}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right 5 Cols: Closed-Loop PCP Messages */}
        <section className="lg:col-span-5 neo-surface p-0 overflow-hidden">
          <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-emerald">
                Closed-Loop PCP Feed
              </span>
              <h2 className="text-xs font-bold text-bright">Tracked Dispositions</h2>
            </div>
          </div>
          <MessagesPanel />
        </section>
      </div>
    </div>
  );
}
