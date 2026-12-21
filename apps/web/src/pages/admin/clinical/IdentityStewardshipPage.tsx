// =============================================================================
// Admin Pillar I — EMPI Patient Identity Stewardship Workstation
// HFE Gold Standard: side-by-side discrepancy diff highlighting, ad-hoc person
// lookup, survivor preview, Tier-2 typed confirmation on Merge & Un-merge.
// =============================================================================

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Fingerprint,
  GitMerge,
  Search,
  ShieldQuestion,
  Undo2,
  X,
} from 'lucide-react';
import { useToast } from '../../../stores/ui.js';
import { api, apiErrorMessage } from '../../../services/api.js';
import { fmtDate } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type {
  EmpiMetrics,
  IdentityReview,
  IdentityReviewPerson,
  MergeLogEntry,
} from '../IdentityReviewTab.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const REASON_LABELS: Record<string, string> = {
  all: 'All reasons',
  identifier_conflict: 'Identifier conflict',
  probabilistic_match: 'Probabilistic (SanteMPI)',
  demographic_only_match: 'Demographic match',
};

function hasMismatch(persons: IdentityReviewPerson[], getter: (p: IdentityReviewPerson) => string): boolean {
  if (persons.length < 2) return false;
  const vals = new Set(persons.map((p) => getter(p).trim().toLowerCase()));
  return vals.size > 1;
}

export function IdentityStewardshipPage() {
  const toast = useToast();
  const qc = useQueryClient();

  const [subTab, setSubTab] = useState<'queue' | 'merges'>('queue');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [lookupId, setLookupId] = useState('');
  const [lookupActiveId, setLookupActiveId] = useState<number | null>(null);
  const [selectedSurvivors, setSelectedSurvivors] = useState<Record<number, number>>({});
  const [guardTarget, setGuardTarget] = useState<
    | { kind: 'merge'; review: IdentityReview; survivor: IdentityReviewPerson }
    | { kind: 'dismiss'; review: IdentityReview }
    | { kind: 'unmerge'; entry: MergeLogEntry }
    | null
  >(null);

  const reviewsQ = useQuery({
    queryKey: ['admin', 'identity', 'reviews'],
    queryFn: () => api.get<{ reviews: IdentityReview[] }>('/admin/identity/reviews'),
    staleTime: 15_000,
  });

  const metricsQ = useQuery({
    queryKey: ['admin', 'identity', 'metrics'],
    queryFn: () => api.get<{ metrics: EmpiMetrics }>('/admin/identity/metrics'),
    staleTime: 30_000,
  });

  const mergesQ = useQuery({
    queryKey: ['admin', 'identity', 'merges'],
    queryFn: () => api.get<{ merges: MergeLogEntry[] }>('/admin/identity/merges'),
    staleTime: 15_000,
  });

  const personLookupQ = useQuery({
    queryKey: ['admin', 'identity', 'person', lookupActiveId],
    queryFn: () => api.get<{ person: IdentityReviewPerson }>(`/admin/identity/persons/${lookupActiveId}`),
    enabled: Boolean(lookupActiveId),
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'identity'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'command-summary'] });
  };

  const mergeMut = useMutation({
    mutationFn: (vars: { reviewId: number; survivorPersonId: number }) =>
      api.post(`/admin/identity/reviews/${vars.reviewId}/merge`, {
        survivorPersonId: vars.survivorPersonId,
      }),
    onSuccess: () => {
      toast.success('Persons merged into survivor record');
      setGuardTarget(null);
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Merge failed')),
  });

  const dismissMut = useMutation({
    mutationFn: (reviewId: number) => api.post(`/admin/identity/reviews/${reviewId}/dismiss`),
    onSuccess: () => {
      toast.success('Identity review dismissed as non-match');
      setGuardTarget(null);
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Dismiss failed')),
  });

  const unmergeMut = useMutation({
    mutationFn: (mergeId: number) => api.post(`/admin/identity/merges/${mergeId}/unmerge`),
    onSuccess: () => {
      toast.success('Prior merge reversed; person links restored');
      setGuardTarget(null);
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Un-merge failed')),
  });

  const reviews = useMemo(() => reviewsQ.data?.data?.reviews ?? [], [reviewsQ.data]);
  const metrics = metricsQ.data?.data?.metrics;
  const merges = mergesQ.data?.data?.merges ?? [];

  const filteredReviews = useMemo(
    () => (reasonFilter === 'all' ? reviews : reviews.filter((r) => r.reason === reasonFilter)),
    [reviews, reasonFilter],
  );

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <Fingerprint size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">EMPI Patient Identity Stewardship</h2>
            <p className="text-[10.5px] text-dim truncate">
              HIM duplicate review, survivor preview &amp; Tier-2 guarded merge / un-merge
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30">
            {([
              ['queue', `Review Queue (${filteredReviews.length})`],
              ['merges', `Merge Ledger (${merges.length})`],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={[
                  'px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors whitespace-nowrap',
                  subTab === id
                    ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                    : 'text-dim hover:text-bright border border-transparent',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>

          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(lookupId.trim());
              if (Number.isInteger(parsed) && parsed > 0) setLookupActiveId(parsed);
            }}
          >
            <div className="relative w-36">
              <Search size={11} className="absolute left-2 top-2 text-ghost" />
              <Input
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="Person ID..."
                className="pl-6 h-7 font-data text-xs"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary" className="h-7 px-2 text-[11px]">
              Inspect
            </Button>
          </form>
        </div>
      </div>

      {/* Metrics Strip */}
      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { label: 'Active Persons', val: metrics.persons.active, sub: `${metrics.persons.total.toLocaleString()} total` },
            { label: 'Patient Links', val: metrics.patientLinks, sub: `${metrics.persons.provisional} provisional` },
            { label: 'SanteMPI Mastered', val: metrics.mpiCoverage.personsWithMaster, sub: 'Probabilistic MDM' },
            { label: 'Open Reviews', val: metrics.reviewQueue.open, sub: 'Awaiting steward', tone: metrics.reviewQueue.open > 0 ? 'text-amber' : 'text-emerald' },
            { label: 'Potential Dups', val: metrics.potentialDuplicates, sub: 'Flagged pairs' },
            { label: 'Merges / Unmerged', val: `${metrics.merges.merged} / ${metrics.merges.unmerged}`, sub: 'Audit history' },
          ].map((m) => (
            <div key={m.label} className="neo-surface px-2.5 py-2 min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-[0.07em] text-dim truncate">{m.label}</div>
              <div className={`font-data text-base font-extrabold tabular-nums leading-tight mt-0.5 ${m.tone ?? 'text-bright'}`}>
                {typeof m.val === 'number' ? m.val.toLocaleString() : m.val}
              </div>
              <div className="text-[10px] text-ghost truncate">{m.sub}</div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'queue' && (
        <div className="flex flex-col gap-2.5 lg:flex-1 lg:min-h-0">
          {/* Reason Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {Object.entries(REASON_LABELS).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setReasonFilter(key)}
                  className={`neo-btn py-0.5 px-2 text-[10.5px] ${reasonFilter === key ? 'is-active' : ''}`}
                >
                  <span>{label}</span>
                  {key !== 'all' && metrics?.reviewQueue.byReason[key] ? (
                    <span className="font-data text-[10px] text-amber">{metrics.reviewQueue.byReason[key]}</span>
                  ) : null}
                </button>
              ))}
            </div>
            <span className={`sig-chip font-data tabular-nums text-[9px] ${filteredReviews.length > 0 ? 'caution' : 'optimal'}`}>
              {filteredReviews.length} open
            </span>
          </div>

          {reviewsQ.isError && (
            <QueryError what="identity review queue" onRetry={() => void reviewsQ.refetch()} />
          )}

          {!reviewsQ.isLoading && !reviewsQ.isError && filteredReviews.length === 0 && (
            <div className="neo-surface flex flex-col items-center gap-1.5 p-6 text-center">
              <ShieldQuestion className="h-6 w-6 text-ghost" />
              <p className="text-xs font-semibold text-bright">No open identity reviews</p>
              <p className="text-[11px] text-dim">All candidate matches in this queue have been adjudicated.</p>
            </div>
          )}

          {/* Side-by-Side Diff Adjudication Cards */}
          <div className="space-y-2.5 min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin pr-0.5">
        {filteredReviews.map((review) => {
          const nameDiff = hasMismatch(review.persons, (p) => `${p.firstName} ${p.lastName}`);
          const dobDiff = hasMismatch(review.persons, (p) => p.dateOfBirth);
          const sexDiff = hasMismatch(review.persons, (p) => p.sex ?? '');
          const chosenId = selectedSurvivors[review.id] ?? review.persons[0]?.personId;
          const survivor = review.persons.find((p) => p.personId === chosenId) ?? review.persons[0];

          return (
            <div key={review.id} className="neo-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge/25 pb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="sig-chip caution text-[9.5px]">
                    {REASON_LABELS[review.reason] ?? review.reason}
                  </span>
                  <span className="font-data text-xs text-bright font-bold">Case #{review.id}</span>
                  {review.sourceSystem && (
                    <span className="text-[11px] text-dim">Source: {review.sourceSystem}</span>
                  )}
                  {(nameDiff || dobDiff || sexDiff) && (
                    <span className="sig-chip critical text-[9px]">
                      <AlertTriangle size={10} />
                      <span>
                        Discrepancies:{' '}
                        {[nameDiff && 'Name', dobDiff && 'DOB', sexDiff && 'Sex'].filter(Boolean).join(', ')}
                      </span>
                    </span>
                  )}
                </div>
                <span className="font-data text-[11px] text-ghost">Opened {fmtDate(review.createdAt)}</span>
              </div>

              {/* Side-by-Side Candidate Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {review.persons.map((person) => {
                  const isSurvivor = person.personId === chosenId;
                  return (
                    <button
                      key={person.personId}
                      type="button"
                      onClick={() => setSelectedSurvivors((prev) => ({ ...prev, [review.id]: person.personId }))}
                      className={[
                        'text-left neo-well p-3 space-y-2 border transition-colors',
                        isSurvivor ? 'border-info bg-info/5' : 'border-edge/30 hover:border-edge/60',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-data text-xs font-bold text-bright">
                          Person #{person.personId}
                        </span>
                        <span className={`sig-chip text-[9px] ${isSurvivor ? 'optimal' : 'nominal'}`}>
                          {isSurvivor ? 'Selected Survivor' : 'Merge Into Survivor'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className={nameDiff ? 'rounded bg-amber/10 px-1.5 py-0.5' : ''}>
                          <div className="text-[9.5px] text-ghost">Legal Name</div>
                          <div className="font-semibold text-bright">
                            {person.firstName} {person.lastName}
                          </div>
                        </div>
                        <div className={dobDiff ? 'rounded bg-amber/10 px-1.5 py-0.5' : ''}>
                          <div className="text-[9.5px] text-ghost">DOB</div>
                          <div className="font-data text-bright">{fmtDate(person.dateOfBirth)}</div>
                        </div>
                        <div className={sexDiff ? 'rounded bg-amber/10 px-1.5 py-0.5' : ''}>
                          <div className="text-[9.5px] text-ghost">Sex / Links</div>
                          <div className="font-data text-bright">
                            {person.sex ?? '—'} · {person.linkedPatientCount} chart(s)
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1 pt-1 border-t border-edge/20">
                        <div className="text-[9.5px] uppercase font-bold text-ghost">Source Identifiers</div>
                        {person.identifiers.length === 0 ? (
                          <div className="text-[11px] text-ghost">No external identifiers</div>
                        ) : (
                          person.identifiers.map((id, idx) => (
                            <div key={idx} className="font-data text-[10.5px] text-dim flex justify-between gap-2">
                              <span className="truncate">{id.sourceSystem ?? id.system}</span>
                              <span className="text-bright font-semibold shrink-0">{id.value}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-dim">
                  Survivor preview: <strong className="text-bright">Person #{survivor?.personId}</strong> ({survivor?.firstName} {survivor?.lastName}) retains all linked charts.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setGuardTarget({ kind: 'dismiss', review })}
                    className="gap-1"
                  >
                    <X size={13} />
                    <span>Not a Match</span>
                  </Button>
                  {survivor && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setGuardTarget({ kind: 'merge', review, survivor })}
                      className="gap-1.5"
                    >
                      <GitMerge size={13} />
                      <span>Merge into #{survivor.personId}</span>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
          </div>
        </div>
      )}

      {/* Recent Merge Audit Ledger with Safe Un-Merge */}
      {subTab === 'merges' && (
        <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
          <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
              Recent Merge Ledger &amp; Reversibility
            </h3>
            <span className="font-data text-[10px] text-ghost">{merges.length} entries</span>
          </div>
          {merges.length === 0 ? (
            <p className="p-6 text-center text-xs text-ghost">No merges recorded yet.</p>
          ) : (
            <div className="divide-y divide-edge/15 min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
              {merges.map((entry) => (
                <div key={entry.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-data text-bright font-semibold">
                      Person #{entry.sourcePersonId} → Survivor #{entry.targetPersonId}
                    </div>
                    <div className="text-[10.5px] text-dim truncate">
                      By {entry.performedBy} · {fmtDate(entry.createdAt)}
                      {entry.reason ? ` · ${entry.reason}` : ''}
                    </div>
                  </div>
                  {entry.reverted ? (
                    <span className="sig-chip nominal text-[9px]">Reverted</span>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-6 px-2 text-[11px] gap-1"
                      onClick={() => setGuardTarget({ kind: 'unmerge', entry })}
                    >
                      <Undo2 size={11} />
                      <span>Un-merge</span>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Ad-Hoc Person Lookup Drawer */}
      <InspectorDrawer
        open={Boolean(lookupActiveId)}
        onClose={() => setLookupActiveId(null)}
        eyebrow="EMPI Person Lookup"
        title={lookupActiveId ? `Person #${lookupActiveId}` : ''}
      >
        {personLookupQ.isLoading ? (
          <p className="text-xs text-ghost">Loading person summary...</p>
        ) : personLookupQ.isError ? (
          <QueryError what="person summary" onRetry={() => void personLookupQ.refetch()} />
        ) : personLookupQ.data?.data?.person ? (
          <pre className="neo-well p-3 font-data text-[11px] overflow-x-auto text-dim">
            {JSON.stringify(personLookupQ.data.data.person, null, 2)}
          </pre>
        ) : null}
      </InspectorDrawer>

      {/* Tier-2 Guard for Merge / Unmerge, Tier-1 for Dismiss */}
      <AdminActionGuard
        open={Boolean(guardTarget)}
        onOpenChange={(o) => { if (!o) setGuardTarget(null); }}
        tier={guardTarget?.kind === 'dismiss' ? 1 : 2}
        title={
          guardTarget?.kind === 'merge'
            ? `Merge Duplicate Persons into Survivor #${guardTarget.survivor.personId}`
            : guardTarget?.kind === 'unmerge'
              ? `Reverse Merge #${guardTarget.entry.id} (Split Overlay)`
              : `Dismiss Identity Review #${guardTarget?.review.id ?? ''}`
        }
        description={
          guardTarget?.kind === 'merge'
            ? 'False-positive merges create dangerous clinical chart overlays. Confirm all demographic and identifier evidence before merging.'
            : guardTarget?.kind === 'unmerge'
              ? 'Reverses a prior merge and restores original patient links. Notify clinical risk management if cross-contaminated data was acted upon.'
              : 'Marks this candidate pair as distinct individuals and closes the review case.'
        }
        confirmPhrase={
          guardTarget?.kind === 'merge'
            ? `MERGE-PERSON-${guardTarget.survivor.personId}`
            : guardTarget?.kind === 'unmerge'
              ? `UNMERGE-${guardTarget.entry.id}`
              : undefined
        }
        confirmLabel={
          guardTarget?.kind === 'merge'
            ? 'Execute Merge'
            : guardTarget?.kind === 'unmerge'
              ? 'Execute Un-merge'
              : 'Dismiss Match'
        }
        pending={mergeMut.isPending || dismissMut.isPending || unmergeMut.isPending}
        onConfirm={() => {
          if (!guardTarget) return;
          if (guardTarget.kind === 'merge') {
            mergeMut.mutate({
              reviewId: guardTarget.review.id,
              survivorPersonId: guardTarget.survivor.personId,
            });
          } else if (guardTarget.kind === 'unmerge') {
            unmergeMut.mutate(guardTarget.entry.id);
          } else {
            dismissMut.mutate(guardTarget.review.id);
          }
        }}
      />
    </div>
  );
}
