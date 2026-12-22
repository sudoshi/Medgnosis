// =============================================================================
// Medgnosis Web — Cohort Manager (25 Primary Care / Chronic / Prevention Cohorts)
// Phansalkar urgency-triaged registry with searchable 25-cohort directory,
// Table vs Priority Cards view toggle, immediate-attention filtering, and
// closed-loop PCP handoff log.
// =============================================================================

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UsersRound,
  Send,
  CheckCircle2,
  ExternalLink,
  Search,
  LayoutGrid,
  Table2,
  AlertTriangle,
  MessageSquare,
  ChevronRight,
} from 'lucide-react';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  useCohorts,
  useCohortMembers,
  useCohortMessages,
  useCohortActions,
  type CohortCategory,
  type CohortDefinition,
  type CohortMember,
  type UrgencyTier,
} from '../hooks/useCohorts.js';

type CategoryFilter = 'all' | CohortCategory;
type ViewMode = 'table' | 'cards';
type RightTab = 'members' | 'messages';
type UrgencyFilter = 'ALL' | 'IMMEDIATE' | 'HIGH';

const CATEGORY_META: Record<CohortCategory, { label: string; short: string; tone: string }> = {
  cardiometabolic: { label: 'Cardiometabolic & Renal', short: 'Cardio/Renal', tone: 'text-crimson' },
  chronic: { label: 'Chronic & Behavioral', short: 'Chronic', tone: 'text-amber' },
  prevention: { label: 'Preventive Screening', short: 'Prevention', tone: 'text-emerald' },
  complex: { label: 'Complex Care & Safety', short: 'Complex', tone: 'text-info' },
};

function urgencyChipClass(tier?: UrgencyTier): string {
  switch (tier) {
    case 'IMMEDIATE':
      return 'critical';
    case 'HIGH':
      return 'caution';
    case 'MODERATE':
      return 'info';
    default:
      return 'nominal';
  }
}

function urgencyScoreColor(score: number): string {
  if (score >= 68) return 'text-crimson';
  if (score >= 48) return 'text-amber';
  if (score >= 30) return 'text-info';
  return 'text-dim';
}

function cohortCategory(c: CohortDefinition): CohortCategory {
  return (c.category ?? c.criteria?.category ?? 'chronic') as CohortCategory;
}

function MemberTableRow({ m, cohortName }: { m: CohortMember; cohortName: string }) {
  const { sendMessage } = useCohortActions();
  const toast = useToast();
  const score = m.urgency_score ?? 25;
  const tier = m.urgency_tier ?? 'ROUTINE';
  const sexShort = m.gender ? m.gender.slice(0, 1).toUpperCase() : '';

  const onMessage = (): void => {
    sendMessage.mutate(
      {
        patient_id: m.patient_id,
        subject: `${cohortName} — ${tier.toLowerCase()} attention review`,
        required_disposition: 'Review clinical flags and document care plan within 7 days',
      },
      {
        onSuccess: () => toast.success('Closed-loop handoff sent to PCP'),
        onError: () => toast.error('Failed to send message'),
      },
    );
  };

  return (
    <tr className="border-b border-edge/20 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors">
      <td className="py-2 pl-3 pr-2 whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          <span className={`font-data text-xs font-extrabold tabular-nums w-6 ${urgencyScoreColor(score)}`}>
            {score}
          </span>
          <span className={`sig-chip text-[9px] ${urgencyChipClass(tier)}`}>{tier}</span>
        </div>
      </td>
      <td className="py-2 px-2">
        <Link
          to={`/patients/${m.patient_id}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors"
        >
          <span>{m.patient_name}</span>
          {(m.age != null || sexShort) && (
            <span className="font-data text-[10px] font-medium text-ghost">
              {m.age ?? '—'}
              {sexShort}
            </span>
          )}
          <ExternalLink size={10} className="text-ghost shrink-0" aria-hidden="true" />
        </Link>
        {m.urgency_reason && (
          <div className="text-[10px] text-dim truncate max-w-[290px] mt-0.5">{m.urgency_reason}</div>
        )}
      </td>
      <td className="py-2 px-2">
        <div className="flex items-center gap-1 flex-wrap">
          {m.flags.map((f) => (
            <span key={f} className="sig-chip critical text-[9px]">
              {f.replace(/_/g, ' ')}
            </span>
          ))}
          {m.conditions.slice(0, 3).map((c) => (
            <span key={c} className="font-data text-[10px] text-ghost bg-[var(--bg-well)] px-1.5 py-0.5 rounded">
              {c}
            </span>
          ))}
        </div>
      </td>
      <td className="py-2 px-2 text-right font-data text-[11px] tabular-nums whitespace-nowrap">
        <span className={(m.open_gaps ?? 0) >= 15 ? 'font-bold text-crimson' : 'font-semibold text-bright'}>
          {m.open_gaps ?? 0}
        </span>
        <span className="text-ghost text-[10px] ml-1">
          ({m.compliance_pct != null ? `${m.compliance_pct}%` : '—'})
        </span>
      </td>
      <td className="py-2 px-2 text-right font-data text-[10.5px] tabular-nums text-dim whitespace-nowrap">
        {m.days_since_visit != null ? `${m.days_since_visit}d` : '—'}
      </td>
      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={onMessage}
          disabled={sendMessage.isPending}
          className="neo-btn py-0.5 px-2 text-[10px] disabled:opacity-50"
        >
          <Send size={10} className="text-info" aria-hidden="true" />
          <span>Message PCP</span>
        </button>
      </td>
    </tr>
  );
}

function MemberPriorityCard({ m, cohortName }: { m: CohortMember; cohortName: string }) {
  const { sendMessage } = useCohortActions();
  const toast = useToast();
  const score = m.urgency_score ?? 25;
  const tier = m.urgency_tier ?? 'ROUTINE';
  const sexShort = m.gender ? m.gender.slice(0, 1).toUpperCase() : '';

  const onMessage = (): void => {
    sendMessage.mutate(
      {
        patient_id: m.patient_id,
        subject: `${cohortName} — ${tier.toLowerCase()} attention review`,
        required_disposition: 'Review clinical flags and document care plan within 7 days',
      },
      {
        onSuccess: () => toast.success('Closed-loop handoff sent to PCP'),
        onError: () => toast.error('Failed to send message'),
      },
    );
  };

  return (
    <div className="neo-well p-3 space-y-2 border border-edge/25 hover:border-info/40 transition-colors">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`/patients/${m.patient_id}`}
            className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors truncate"
          >
            <span className="truncate">{m.patient_name}</span>
            <ExternalLink size={10} className="text-ghost shrink-0" aria-hidden="true" />
          </Link>
          <div className="text-[10px] text-ghost font-data tabular-nums">
            {m.age ?? '—'}
            {sexShort} · {m.open_gaps ?? 0} open gaps ·{' '}
            {m.days_since_visit != null ? `${m.days_since_visit}d unseen` : 'recent'}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className={`font-data text-xs font-extrabold tabular-nums ${urgencyScoreColor(score)}`}>
            {score}
          </span>
          <span className={`sig-chip text-[9px] ${urgencyChipClass(tier)}`}>{tier}</span>
        </div>
      </div>

      {m.urgency_reason && (
        <div className="text-[10.5px] text-dim leading-snug">{m.urgency_reason}</div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-edge/15">
        <div className="flex items-center gap-1 flex-wrap min-w-0">
          {m.flags.slice(0, 2).map((f) => (
            <span key={f} className="sig-chip critical text-[8.5px]">
              {f.replace(/_/g, ' ')}
            </span>
          ))}
          {m.conditions.slice(0, 2).map((c) => (
            <span key={c} className="font-data text-[9.5px] text-ghost">
              {c}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={onMessage}
          disabled={sendMessage.isPending}
          className="neo-btn py-0.5 px-2 text-[10px] shrink-0"
        >
          <Send size={9} className="text-info" aria-hidden="true" />
          <span>Handoff</span>
        </button>
      </div>
    </div>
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
    return <div className="p-8 text-center text-xs text-dim">No closed-loop PCP messages yet.</div>;
  }

  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
          <th className="py-2 pl-3 pr-2">Patient &amp; Clinical Handoff</th>
          <th className="py-2 pl-2 pr-3 text-right w-[120px]">Disposition</th>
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
                <Link to={`/patients/${m.patient_id}`} className="text-info hover:underline">
                  {m.patient_name}
                </Link>{' '}
                · {m.required_disposition ?? 'Review'}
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
  const { data: messagesData } = useCohortMessages();
  const { createCohort, previewCohort } = useCohortActions();
  const toast = useToast();
  const cohorts = useMemo(() => cohortsData?.data ?? [], [cohortsData]);
  const openMessagesCount = (messagesData?.data ?? []).filter((m) => m.status !== 'resolved').length;

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [cohortSearch, setCohortSearch] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [rightTab, setRightTab] = useState<RightTab>('members');
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('ALL');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newConditionsText, setNewConditionsText] = useState('E11, N18');
  const [newFlagsText, setNewFlagsText] = useState('');
  const [previewMembers, setPreviewMembers] = useState<CohortMember[] | null>(null);

  const parseCriteria = () => {
    const conditions = newConditionsText
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const flags = newFlagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      ...(conditions.length > 0 ? { conditions } : {}),
      ...(flags.length > 0 ? { flags } : {}),
    };
  };

  const handlePreviewCohort = () => {
    const criteria = parseCriteria();
    previewCohort.mutate(criteria, {
      onSuccess: (res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        setPreviewMembers(list);
        toast.info(`Preview matched ${list.length} patients`);
      },
      onError: () => toast.error('Cohort preview failed'),
    });
  };

  const handleCreateCohort = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      toast.error('Cohort name is required');
      return;
    }
    const criteria = parseCriteria();
    createCohort.mutate(
      {
        name: newName.trim(),
        description: newDescription.trim() || undefined,
        criteria,
      },
      {
        onSuccess: (res) => {
          toast.success(`Created cohort "${newName.trim()}"`);
          setBuilderOpen(false);
          setNewName('');
          setNewDescription('');
          setPreviewMembers(null);
          if (res.data?.cohort_id) setSelected(res.data.cohort_id);
        },
        onError: () => toast.error('Failed to save cohort'),
      },
    );
  };

  const filteredCohorts = useMemo(() => {
    const q = cohortSearch.trim().toLowerCase();
    return cohorts.filter((c) => {
      if (categoryFilter !== 'all' && cohortCategory(c) !== categoryFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !(c.description ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cohorts, categoryFilter, cohortSearch]);

  const activeId =
    selected != null && cohorts.some((c) => c.cohort_id === selected)
      ? selected
      : filteredCohorts[0]?.cohort_id ?? cohorts[0]?.cohort_id ?? null;

  const activeCohort = cohorts.find((c) => c.cohort_id === activeId) ?? null;

  const { data: membersData, isLoading, isError, refetch } = useCohortMembers(activeId);
  const rawMembers = useMemo(() => membersData?.data ?? [], [membersData]);

  const immediateCount = rawMembers.filter((m) => m.urgency_tier === 'IMMEDIATE').length;
  const highCount = rawMembers.filter((m) => m.urgency_tier === 'HIGH').length;

  const visibleMembers = useMemo(() => {
    if (urgencyFilter === 'IMMEDIATE') {
      return rawMembers.filter((m) => m.urgency_tier === 'IMMEDIATE');
    }
    if (urgencyFilter === 'HIGH') {
      return rawMembers.filter((m) => m.urgency_tier === 'IMMEDIATE' || m.urgency_tier === 'HIGH');
    }
    return rawMembers;
  }, [rawMembers, urgencyFilter]);

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Primary Care & Chronic Disease Registries"
        title="Cohort Manager"
        icon={<UsersRound size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <>
            <span className="sig-chip info font-data tabular-nums">
              {cohorts.length} Standard Cohorts
            </span>
            {immediateCount > 0 && (
              <span className="sig-chip critical font-data tabular-nums">
                <AlertTriangle size={10} aria-hidden="true" />
                <span>{immediateCount} Immediate</span>
              </span>
            )}
            <span className="sig-chip nominal font-data tabular-nums">
              {rawMembers.length} Matched
            </span>
          </>
        }
        actions={
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setBuilderOpen((v) => !v)}
              className={`neo-btn py-1 px-2.5 text-[11px] ${builderOpen ? 'is-active' : 'neo-btn-optimal'}`}
            >
              {builderOpen ? 'Close Builder' : '+ New Cohort'}
            </button>
            <div className="inline-flex items-center rounded-md border border-edge/30 bg-[var(--bg-well)] p-0.5">
              <button
                type="button"
                onClick={() => setRightTab('members')}
                className={`px-2 py-0.5 text-[10.5px] font-semibold rounded transition-colors ${
                  rightTab === 'members'
                    ? 'bg-[var(--bg-surface)] text-bright shadow-xs'
                    : 'text-dim hover:text-bright'
                }`}
              >
                Triage Roster
              </button>
              <button
                type="button"
                onClick={() => setRightTab('messages')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold rounded transition-colors ${
                  rightTab === 'messages'
                    ? 'bg-[var(--bg-surface)] text-bright shadow-xs'
                    : 'text-dim hover:text-bright'
                }`}
              >
                <MessageSquare size={10} aria-hidden="true" />
                <span>PCP Feed</span>
                {openMessagesCount > 0 && (
                  <span className="font-data text-[9.5px] text-amber">({openMessagesCount})</span>
                )}
              </button>
            </div>
            {rightTab === 'members' && (
              <div className="inline-flex items-center rounded-md border border-edge/30 bg-[var(--bg-well)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  title="Tabular Triage View"
                  aria-label="Tabular view"
                  className={`p-1 rounded transition-colors ${
                    viewMode === 'table' ? 'bg-[var(--bg-surface)] text-info' : 'text-dim hover:text-bright'
                  }`}
                >
                  <Table2 size={12} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  title="Priority Cards View"
                  aria-label="Priority cards view"
                  className={`p-1 rounded transition-colors ${
                    viewMode === 'cards' ? 'bg-[var(--bg-surface)] text-info' : 'text-dim hover:text-bright'
                  }`}
                >
                  <LayoutGrid size={12} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        }
      />

      {cohortsError && (
        <div className="neo-surface p-4">
          <QueryError what="cohorts" onRetry={() => void refetchCohorts()} />
        </div>
      )}

      {builderOpen && (
        <form onSubmit={handleCreateCohort} className="neo-surface p-4 space-y-3" aria-label="Create custom cohort">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                Custom Registry Builder
              </div>
              <h2 className="text-xs font-bold text-bright">Create &amp; Preview Clinical Cohort</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePreviewCohort}
                disabled={previewCohort.isPending}
                className="neo-btn py-1 px-2.5 text-[11px]"
              >
                {previewCohort.isPending ? 'Previewing…' : 'Preview Members'}
              </button>
              <button
                type="submit"
                disabled={createCohort.isPending || !newName.trim()}
                className="neo-btn neo-btn-optimal py-1 px-3 text-[11px] disabled:opacity-50"
              >
                {createCohort.isPending ? 'Saving…' : 'Save Cohort'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold text-dim">Cohort Name *</span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. T2DM + CKD Stage 3 Outreach"
                required
                className="w-full rounded-md border border-edge/40 bg-[var(--bg-well)] px-2.5 py-1.5 text-xs text-bright"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold text-dim">Description</span>
              <input
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Registry focus or inclusion rationale"
                className="w-full rounded-md border border-edge/40 bg-[var(--bg-well)] px-2.5 py-1.5 text-xs text-bright"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold text-dim">ICD-10 Prefixes (comma-separated)</span>
              <input
                type="text"
                value={newConditionsText}
                onChange={(e) => setNewConditionsText(e.target.value)}
                placeholder="E11, N18, I50"
                className="w-full rounded-md border border-edge/40 bg-[var(--bg-well)] px-2.5 py-1.5 text-xs font-data text-bright"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold text-dim">Patient Flags (optional)</span>
              <input
                type="text"
                value={newFlagsText}
                onChange={(e) => setNewFlagsText(e.target.value)}
                placeholder="high_a1c, overdue_uacr"
                className="w-full rounded-md border border-edge/40 bg-[var(--bg-well)] px-2.5 py-1.5 text-xs font-data text-bright"
              />
            </label>
          </div>

          {previewMembers !== null && (
            <div className="neo-well p-2.5 space-y-1.5">
              <div className="text-[11px] font-semibold text-bright">
                Preview: {previewMembers.length} matched patient{previewMembers.length === 1 ? '' : 's'}
              </div>
              {previewMembers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {previewMembers.slice(0, 8).map((m) => (
                    <span key={m.patient_id} className="sig-chip nominal text-[10px]">
                      {m.patient_name}
                    </span>
                  ))}
                  {previewMembers.length > 8 && (
                    <span className="text-[10px] text-dim font-data">
                      +{previewMembers.length - 8} more
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Left 4 Cols: Categorized 25-Cohort Selector */}
        <aside className="lg:col-span-4 neo-surface p-0 overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-edge/25 space-y-2">
            <div className="relative">
              <Search
                size={12}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ghost"
                aria-hidden="true"
              />
              <input
                type="search"
                value={cohortSearch}
                onChange={(e) => setCohortSearch(e.target.value)}
                placeholder="Filter 25 primary care cohorts..."
                className="w-full pl-7 pr-2.5 py-1 text-xs rounded-md bg-[var(--bg-well)] border border-edge/25 text-bright placeholder:text-ghost focus:outline-none focus:border-info/60"
              />
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  ['all', 'All'],
                  ['cardiometabolic', 'Cardio/Renal'],
                  ['chronic', 'Chronic'],
                  ['prevention', 'Prevention'],
                  ['complex', 'Complex'],
                ] as [CategoryFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategoryFilter(key)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                    categoryFilter === key
                      ? 'bg-info/15 text-info border border-info/35'
                      : 'text-dim hover:text-bright border border-transparent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[640px] overflow-y-auto scrollbar-thin divide-y divide-edge/15">
            {filteredCohorts.length === 0 ? (
              <div className="p-6 text-center text-xs text-dim">No matching cohorts.</div>
            ) : (
              filteredCohorts.map((c) => {
                const isSelected = c.cohort_id === activeId;
                const cat = CATEGORY_META[cohortCategory(c)];
                return (
                  <button
                    key={c.cohort_id}
                    type="button"
                    onClick={() => {
                      setSelected(c.cohort_id);
                      setUrgencyFilter('ALL');
                      setRightTab('members');
                    }}
                    className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-info/10 border-l-2 border-l-info'
                        : 'hover:bg-[var(--bg-surface-hover)]/70 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[9px] font-extrabold uppercase tracking-[0.06em] ${cat.tone}`}>
                          {cat.short}
                        </span>
                        {(c.immediate_count ?? 0) > 0 && (
                          <span className="font-data text-[9px] font-bold text-crimson tabular-nums">
                            · {c.immediate_count} immediate
                          </span>
                        )}
                      </div>
                      <div className={`text-xs font-semibold truncate mt-0.5 ${isSelected ? 'text-bright' : 'text-soft'}`}>
                        {c.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-data text-[11px] font-bold tabular-nums text-bright bg-[var(--bg-well)] px-1.5 py-0.5 rounded">
                        {c.member_count ?? 0}
                      </span>
                      <ChevronRight
                        size={12}
                        className={isSelected ? 'text-info' : 'text-ghost'}
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right 8 Cols: Active Cohort Urgency Triage Roster OR Closed-Loop PCP Feed */}
        <section className="lg:col-span-8 neo-surface p-0 overflow-hidden">
          {rightTab === 'messages' ? (
            <>
              <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-emerald">
                    Closed-Loop PCP Feed
                  </span>
                  <h2 className="text-xs font-bold text-bright">Tracked Specialist Dispositions</h2>
                </div>
              </div>
              <MessagesPanel />
            </>
          ) : (
            <>
              <div className="px-3.5 py-2.5 border-b border-edge/25 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                        Urgency-Triaged Cohort
                      </span>
                      <h2 className="text-xs font-bold text-bright truncate">
                        {activeCohort ? activeCohort.name : 'Select a Cohort'}
                      </h2>
                    </div>
                    {(activeCohort?.care_focus ?? activeCohort?.criteria?.care_focus ?? activeCohort?.description) && (
                      <p className="text-[10.5px] text-dim mt-0.5 truncate">
                        {activeCohort?.care_focus ?? activeCohort?.criteria?.care_focus ?? activeCohort?.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['ALL', `All (${rawMembers.length})`],
                        ['IMMEDIATE', `Immediate (${immediateCount})`],
                        ['HIGH', `High+ (${immediateCount + highCount})`],
                      ] as [UrgencyFilter, string][]
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setUrgencyFilter(key)}
                        className={`neo-btn py-0.5 px-2 text-[10px] ${
                          urgencyFilter === key ? 'is-active' : ''
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {isLoading ? (
                <div className="p-3 space-y-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="skeleton h-10 rounded" />
                  ))}
                </div>
              ) : isError ? (
                <div className="p-4">
                  <QueryError what="cohort members" onRetry={() => void refetch()} />
                </div>
              ) : visibleMembers.length === 0 ? (
                <div className="p-8 text-center text-xs text-dim">
                  No patients match the selected urgency filter in this cohort.
                </div>
              ) : viewMode === 'cards' ? (
                <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[600px] overflow-y-auto scrollbar-thin">
                  {visibleMembers.map((m) => (
                    <MemberPriorityCard
                      key={m.patient_id}
                      m={m}
                      cohortName={activeCohort?.name ?? 'Cohort'}
                    />
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[600px] overflow-y-auto scrollbar-thin">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                        <th className="py-2 pl-3 pr-2 w-[112px]">Urgency ↓</th>
                        <th className="py-2 px-2">Patient &amp; Triage Rationale</th>
                        <th className="py-2 px-2">Safety Flags &amp; ICD-10</th>
                        <th className="py-2 px-2 text-right w-[86px]">Gaps</th>
                        <th className="py-2 px-2 text-right w-[68px]">Unseen</th>
                        <th className="py-2 pl-2 pr-3 text-right w-[116px]">Handoff</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleMembers.map((m) => (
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
            </>
          )}
        </section>
      </div>
    </div>
  );
}
