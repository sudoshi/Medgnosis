// =============================================================================
// Admin — Identity Review Tab (EMPI steward queue)
// Quiet-precision steward adjudication queue with side-by-side survivor merge
// and audit-tracked un-merge controls.
// =============================================================================

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitMerge, X, Users, ShieldQuestion, Undo2 } from 'lucide-react';
import { useToast } from '../../stores/ui.js';
import { api, apiErrorMessage } from '../../services/api.js';
import { fmtDate } from './helpers.js';
import { QueryError } from '../../components/QueryError.js';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface IdentityReviewPerson {
  personId: number;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  sex: string | null;
  status: string;
  linkedPatientCount: number;
  identifiers: Array<{ system: string; value: string; sourceSystem: string | null }>;
}

export interface IdentityReview {
  id: number;
  reason: string;
  sourceSystem: string | null;
  demographicKey: string | null;
  createdAt: string;
  persons: IdentityReviewPerson[];
}

export interface MergeLogEntry {
  id: number;
  sourcePersonId: number;
  targetPersonId: number;
  reason: string | null;
  performedBy: string;
  createdAt: string;
  reverted: boolean;
}

export interface EmpiMetrics {
  persons: { total: number; active: number; provisional: number; merged: number };
  patientLinks: number;
  reviewQueue: { open: number; byReason: Record<string, number>; oldestOpenAt: string | null };
  merges: { merged: number; unmerged: number };
  mpiCoverage: { personsWithMaster: number };
  potentialDuplicates: number;
}

const REASON_LABEL: Record<string, string> = {
  demographic_only_match: 'Demographic match',
  identifier_conflict: 'Identifier conflict',
  probabilistic_match: 'Probabilistic (MPI) match',
};

export function IdentityReviewTab() {
  const toast = useToast();
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'identity', 'reviews'],
    queryFn: () => api.get<{ reviews: IdentityReview[] }>('/admin/identity/reviews'),
    staleTime: 15_000,
  });
  const reviews = data?.data?.reviews ?? [];

  const { data: metricsData } = useQuery({
    queryKey: ['admin', 'identity', 'metrics'],
    queryFn: () => api.get<{ metrics: EmpiMetrics }>('/admin/identity/metrics'),
    staleTime: 30_000,
  });
  const metrics = metricsData?.data?.metrics;

  const merge = useMutation({
    mutationFn: (vars: { reviewId: number; survivorPersonId: number }) =>
      api.post(`/admin/identity/reviews/${vars.reviewId}/merge`, { survivorPersonId: vars.survivorPersonId }),
    onSuccess: () => {
      toast.success('Persons merged');
      qc.invalidateQueries({ queryKey: ['admin', 'identity', 'reviews'] });
      qc.invalidateQueries({ queryKey: ['admin', 'identity', 'merges'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Merge failed')),
  });

  const dismiss = useMutation({
    mutationFn: (reviewId: number) => api.post(`/admin/identity/reviews/${reviewId}/dismiss`),
    onSuccess: () => {
      toast.success('Review dismissed');
      qc.invalidateQueries({ queryKey: ['admin', 'identity', 'reviews'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Dismiss failed')),
  });

  const { data: mergesData } = useQuery({
    queryKey: ['admin', 'identity', 'merges'],
    queryFn: () => api.get<{ merges: MergeLogEntry[] }>('/admin/identity/merges'),
    staleTime: 15_000,
  });
  const merges = mergesData?.data?.merges ?? [];

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'identity', 'reviews'] });
    qc.invalidateQueries({ queryKey: ['admin', 'identity', 'merges'] });
  };

  const unmerge = useMutation({
    mutationFn: (mergeId: number) => api.post(`/admin/identity/merges/${mergeId}/unmerge`),
    onSuccess: () => {
      toast.success('Merge reversed');
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Un-merge failed')),
  });

  return (
    <div className="space-y-3.5 animate-fade-up">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-bright">Identity Review</h2>
          <p className="text-xs text-dim">
            Possible-match and identifier-conflict cases awaiting steward adjudication.
          </p>
        </div>
        <span className={`sig-chip font-data tabular-nums ${reviews.length > 0 ? 'caution' : 'nominal'}`}>
          {reviews.length} open
        </span>
      </div>

      {metrics && <MetricsPanel metrics={metrics} />}

      {isLoading && <p className="text-xs text-dim">Loading…</p>}

      {!isLoading && isError && (
        <QueryError what="the identity review queue" onRetry={() => void refetch()} />
      )}

      {!isLoading && !isError && reviews.length === 0 && (
        <div className="neo-surface flex flex-col items-center gap-2 p-8 text-center">
          <ShieldQuestion className="h-7 w-7 text-ghost" />
          <p className="text-sm font-semibold text-bright">No open reviews</p>
          <p className="text-xs text-dim">Identity resolution has nothing pending adjudication.</p>
        </div>
      )}

      <div className="space-y-3">
        {!isError && reviews.map((review) => (
          <ReviewCard
            key={review.id}
            review={review}
            busy={merge.isPending || dismiss.isPending}
            onMerge={(survivorPersonId) => merge.mutate({ reviewId: review.id, survivorPersonId })}
            onDismiss={() => dismiss.mutate(review.id)}
          />
        ))}
      </div>

      {merges.length > 0 && (
        <div className="neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25">
            <h3 className="text-xs font-bold text-bright">Recent merges</h3>
          </div>
          <table className="w-full border-collapse text-left text-xs">
            <tbody>
              {merges.map((m) => (
                <tr
                  key={m.id}
                  className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75"
                >
                  <td className="px-3.5 py-2 font-data text-bright">
                    person #{m.sourcePersonId} → #{m.targetPersonId}
                  </td>
                  <td className="px-3 py-2 text-dim">{m.performedBy}</td>
                  <td className="px-3 py-2 font-data text-[11px] text-ghost">{fmtDate(m.createdAt)}</td>
                  <td className="px-3.5 py-2 text-right">
                    {m.reverted ? (
                      <Badge variant="dim">reversed</Badge>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={unmerge.isPending}
                        onClick={() => unmerge.mutate(m.id)}
                      >
                        <Undo2 className="mr-1 h-3.5 w-3.5" /> Un-merge
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'warn' | 'default' }) {
  return (
    <div className="neo-surface px-3 py-2.5">
      <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">{label}</div>
      <div className={`font-data text-lg font-extrabold tabular-nums mt-0.5 ${tone === 'warn' ? 'text-amber' : 'text-bright'}`}>
        {value}
      </div>
    </div>
  );
}

function MetricsPanel({ metrics }: { metrics: EmpiMetrics }) {
  const reviewByReason = Object.entries(metrics.reviewQueue.byReason)
    .map(([reason, n]) => `${REASON_LABEL[reason] ?? reason}: ${n}`)
    .join(' · ');
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Persons" value={metrics.persons.total.toLocaleString()} />
        <Stat label="MPI coverage" value={metrics.mpiCoverage.personsWithMaster.toLocaleString()} />
        <Stat label="Open reviews" value={metrics.reviewQueue.open} tone={metrics.reviewQueue.open > 0 ? 'warn' : 'default'} />
        <Stat label="Provisional" value={metrics.persons.provisional} tone={metrics.persons.provisional > 0 ? 'warn' : 'default'} />
        <Stat label="Merges / un-merges" value={`${metrics.merges.merged} / ${metrics.merges.unmerged}`} />
        <Stat label="Potential dups" value={metrics.potentialDuplicates} tone={metrics.potentialDuplicates > 0 ? 'warn' : 'default'} />
      </div>
      {metrics.reviewQueue.open > 0 && (
        <p className="text-xs text-dim">Queue: {reviewByReason}</p>
      )}
    </div>
  );
}

function ReviewCard({
  review,
  busy,
  onMerge,
  onDismiss,
}: {
  review: IdentityReview;
  busy: boolean;
  onMerge: (survivorPersonId: number) => void;
  onDismiss: () => void;
}) {
  const [survivor, setSurvivor] = useState<number | null>(review.persons[0]?.personId ?? null);

  return (
    <div className="neo-surface p-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge>{REASON_LABEL[review.reason] ?? review.reason}</Badge>
          {review.sourceSystem && <span className="text-xs text-dim">via {review.sourceSystem}</span>}
        </div>
        <span className="font-data text-[11px] text-ghost">{fmtDate(review.createdAt)}</span>
      </div>

      <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
        {review.persons.map((person) => (
          <PersonCard
            key={person.personId}
            person={person}
            selected={survivor === person.personId}
            onSelect={() => setSurvivor(person.personId)}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onDismiss}>
          <X className="mr-1 h-3.5 w-3.5" /> Not a match
        </Button>
        <Button
          size="sm"
          disabled={busy || survivor === null || review.persons.length < 2}
          onClick={() => survivor !== null && onMerge(survivor)}
        >
          <GitMerge className="mr-1 h-3.5 w-3.5" /> Merge into selected
        </Button>
      </div>
    </div>
  );
}

function PersonCard({
  person,
  selected,
  onSelect,
}: {
  person: IdentityReviewPerson;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex flex-col gap-1.5 rounded-md border p-3 text-left transition ${
        selected
          ? 'border-[var(--primary)] bg-[var(--primary-bg)]'
          : 'border-edge/25 bg-[var(--bg-well)] hover:border-info/45'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-bright">
          {person.lastName}, {person.firstName}
        </span>
        {selected && <Badge variant="teal">survivor</Badge>}
      </div>
      <div className="font-data text-[11px] text-dim">
        DOB {person.dateOfBirth}{person.sex ? ` · ${person.sex}` : ''} · person #{person.personId}
        {person.status !== 'active' ? ` · ${person.status}` : ''}
      </div>
      <div className="flex items-center gap-1 text-[11px] text-dim">
        <Users className="h-3 w-3 text-ghost" /> {person.linkedPatientCount} linked record{person.linkedPatientCount === 1 ? '' : 's'}
      </div>
      {person.identifiers.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {person.identifiers.slice(0, 4).map((id) => (
            <span
              key={`${id.system}|${id.value}`}
              className="rounded bg-[var(--bg-surface)] border border-edge/20 px-1.5 py-0.5 font-data text-[10px] text-dim"
            >
              {id.value}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}
