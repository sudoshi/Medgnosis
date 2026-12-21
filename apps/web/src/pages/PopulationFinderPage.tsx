// =============================================================================
// Medgnosis Web — Population Finder (Chart-Truth Reconciliation Ledger)
// Generalized 81-condition 4-tier suspect review worklist with V28 +RAF weights,
// domain/tier filtering, and explicit F2F MEAT / OIG / Pathology compliance tags.
// =============================================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  Clock,
  ExternalLink,
  FlaskConical,
  Play,
  Search,
  ShieldAlert,
  Sparkles,
  X,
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

const DOMAINS = [
  'Renal',
  'Metabolic & endocrine',
  'Cardiovascular',
  'Pulmonary',
  'Hepatic & GI',
  'Behavioral & neurologic',
  'Immunologic, MSK & heme',
  'Oncology & status',
] as const;

const FINDING_META: Record<string, { label: string; tone: 'caution' | 'critical' | 'info' | 'optimal' }> = {
  ckd_restage: { label: 'Re-Stage CKD', tone: 'caution' },
  ckd_unlabeled: { label: 'Unlabeled CKD', tone: 'critical' },
  obesity_unlabeled: { label: 'Unlabeled Obesity', tone: 'info' },
};

function tierTone(tier: string | null | undefined): 'optimal' | 'info' | 'caution' | 'critical' {
  if (tier === 'A') return 'optimal';
  if (tier === 'B') return 'info';
  if (tier === 'C') return 'caution';
  return 'critical';
}

function EvidenceCell({ c }: { c: FinderCandidate }) {
  const ev = c.evidence ?? {};
  const when = typeof ev.observed_at === 'string' && ev.observed_at
    ? new Date(ev.observed_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: '2-digit',
      })
    : null;

  if (ev.egfr != null) {
    return (
      <span className="inline-flex items-center gap-1.5 font-data text-[11px] tabular-nums">
        <FlaskConical size={11} className="text-info flex-shrink-0" aria-hidden="true" />
        <span className="text-dim">eGFR</span>
        <span className="font-bold text-amber">{String(ev.egfr)}</span>
        {when && <span className="text-ghost text-[10px]">· {when}</span>}
      </span>
    );
  }
  if (ev.bmi != null) {
    return (
      <span className="inline-flex items-center gap-1.5 font-data text-[11px] tabular-nums">
        <Activity size={11} className="text-info flex-shrink-0" aria-hidden="true" />
        <span className="text-dim">BMI</span>
        <span className="font-bold text-amber">{String(ev.bmi)}</span>
        {when && <span className="text-ghost text-[10px]">· {when}</span>}
      </span>
    );
  }
  if (ev.fib4 != null) {
    return (
      <span className="inline-flex items-center gap-1.5 font-data text-[11px] tabular-nums">
        <FlaskConical size={11} className="text-amber flex-shrink-0" aria-hidden="true" />
        <span className="text-dim">FIB-4</span>
        <span className="font-bold text-crimson">{String(ev.fib4)}</span>
      </span>
    );
  }
  if (typeof ev.keyword === 'string') {
    return (
      <span className="text-[10.5px] text-dim truncate max-w-[200px] inline-block" title={String(ev.span ?? ev.keyword)}>
        Note match: <strong className="text-bright">&ldquo;{ev.keyword}&rdquo;</strong>
      </span>
    );
  }
  if (typeof ev.medication === 'string') {
    return (
      <span className="text-[10.5px] text-dim truncate max-w-[200px] inline-block">
        Rx: <strong className="text-bright">{ev.medication}</strong>
      </span>
    );
  }
  if (Array.isArray(ev.matchedPrefixes) && ev.matchedPrefixes.length > 0) {
    return (
      <span className="font-data text-[10.5px] text-dim">
        Link: <strong className="text-bright">{ev.matchedPrefixes.join(' + ')}</strong>
      </span>
    );
  }
  const summary = Object.entries(ev)
    .filter(([k]) => k !== 'span' && k !== 'observed_at')
    .slice(0, 2)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' · ');
  return <span className="font-data text-[10.5px] text-ghost">{summary || '—'}</span>;
}

function CandidateTableRow({ c, showActions }: { c: FinderCandidate; showActions: boolean }) {
  const { accept, reject, dismiss } = useFinderActions();
  const toast = useToast();
  const busy = accept.isPending || reject.isPending || dismiss.isPending;
  const [confirmDismiss, setConfirmDismiss] = useState(false);

  const meta = FINDING_META[c.finding_type] ?? {
    label: c.condition_id ?? c.finding_type,
    tone: tierTone(c.detector_tier),
  };
  const raf = c.incremental_raf != null ? Number(c.incremental_raf) : 0;
  const flags = c.compliance_flags ?? [];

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
          <div className="flex flex-col gap-0.5">
            <span className={`sig-chip ${meta.tone} text-[9.5px] font-extrabold uppercase w-fit`}>
              <span className={`beacon ${meta.tone}`} aria-hidden="true" />
              <span>{meta.label}</span>
            </span>
            {(c.domain || c.detector_tier) && (
              <span className="text-[9.5px] text-ghost">
                {c.detector_tier ? `Tier ${c.detector_tier}` : ''}{c.detector_tier && c.domain ? ' · ' : ''}{c.domain ?? ''}
              </span>
            )}
          </div>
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
            <span className="text-bright font-medium truncate max-w-[230px]">{c.suggested_name}</span>
            {c.primary_hcc && (
              <span className="font-data text-[9.5px] text-dim">HCC {c.primary_hcc}</span>
            )}
            {raf > 0 && (
              <span className="font-data text-[9.5px] font-bold text-info tabular-nums">+{raf.toFixed(3)} RAF</span>
            )}
          </div>
          {(flags.length > 0 || c.oig_audit_risk || c.requires_pathology_conf || c.non_mapping_correction) && (
            <div className="flex flex-wrap items-center gap-1 mt-1">
              {(c.oig_audit_risk || flags.includes('OIG_HIGH_RISK')) && (
                <span className="sig-chip critical text-[8.5px] font-extrabold uppercase">
                  <AlertTriangle size={8} /> OIG Risk
                </span>
              )}
              {(c.requires_pathology_conf || flags.includes('PATHOLOGY_CONFIRM_REQUIRED')) && (
                <span className="sig-chip caution text-[8.5px] font-extrabold uppercase">
                  Pathology Req
                </span>
              )}
              {(c.non_mapping_correction || flags.includes('NON_MAPPING_SAFETY_ONLY')) && (
                <span className="sig-chip info text-[8.5px] font-extrabold uppercase">
                  Safety Only
                </span>
              )}
              {flags.includes('F2F_MEAT_REQUIRED') && (
                <span className="text-[8.5px] font-semibold text-ghost uppercase">F2F/Video MEAT</span>
              )}
            </div>
          )}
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
  const [domain, setDomain] = useState<string>('all');
  const [tier, setTier] = useState<string>('all');
  const { data, isLoading, isError, refetch } = usePopulationFinder({ status, domain, tier });
  const { runExpanded, verifyTierC } = useFinderActions();
  const toast = useToast();

  const candidates = data?.data ?? [];

  const tabs: Array<{ key: typeof status; label: string }> = [
    { key: 'pending', label: 'Pending' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'rejected', label: 'Dismissed' },
  ];

  const handleVerifyTierC = (): void => {
    verifyTierC.mutate(
      { maxVerifications: 20, dryRun: false },
      {
        onSuccess: (res) => {
          const d = res?.data;
          toast.success(
            `MedGemma 2 reviewed ${d?.verifiedCount ?? 0} notes · ${d?.affirmed ?? 0} affirmed · ${d?.vetoedNegation ?? 0} neg-vetoed · ${d?.inserted ?? 0} new`,
          );
        },
        onError: () => toast.error('Tier C MedGemma batch failed or unauthorized'),
      },
    );
  };

  const handleScan = (): void => {
    runExpanded.mutate(150, {
      onSuccess: (res) => {
        const d = res?.data;
        toast.success(
          `Scanned ${d?.scanned ?? 0} patients · ${d?.detected ?? 0} signals · ${d?.inserted ?? 0} new candidates`,
        );
      },
      onError: () => toast.error('Expanded scan requires migration 097 & write access'),
    });
  };

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Chart Truth Registry · 81-Condition V28"
        title="Population Finder"
        icon={<Search size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          status === 'pending' && candidates.length > 0 ? (
            <span className="sig-chip info font-data tabular-nums">
              {candidates.length} To Review
            </span>
          ) : undefined
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="neo-input py-0.5 px-2 text-[10.5px]"
              aria-label="Filter by clinical domain"
            >
              <option value="all">All 8 Domains</option>
              {DOMAINS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className="neo-input py-0.5 px-2 text-[10.5px]"
              aria-label="Filter by evidence tier"
            >
              <option value="all">All Tiers (A–D)</option>
              <option value="A">Tier A · Lab/Vital</option>
              <option value="B">Tier B · Med/Link</option>
              <option value="C">Tier C · Note NLP</option>
              <option value="D">Tier D · Composite</option>
            </select>

            <button
              type="button"
              onClick={handleScan}
              disabled={runExpanded.isPending}
              className="neo-btn neo-btn-optimal py-0.5 px-2.5 text-[10.5px] disabled:opacity-50"
            >
              <Play size={10} aria-hidden="true" />
              <span>{runExpanded.isPending ? 'Scanning...' : 'Run 81-Condition Scan'}</span>
            </button>

            <button
              type="button"
              onClick={handleVerifyTierC}
              disabled={verifyTierC.isPending}
              title="Run local MedGemma 2 Tier C/D verification across clinical, consult & diagnostic notes"
              className="neo-btn py-0.5 px-2.5 text-[10.5px] disabled:opacity-50"
            >
              <Sparkles size={10} aria-hidden="true" />
              <span>{verifyTierC.isPending ? 'Verifying...' : 'Verify Tier C (MedGemma)'}</span>
            </button>

            <Link to="/coding" className="neo-btn py-0.5 px-2 text-[10.5px]">
              <span>V28 Register</span>
              <ExternalLink size={10} aria-hidden="true" />
            </Link>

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

      <div className="flex items-start gap-2 rounded-lg border border-amber/30 bg-amber/5 px-3 py-1.5 text-[10.5px] text-dim">
        <ShieldAlert size={13} className="text-amber mt-0.5 flex-shrink-0" aria-hidden="true" />
        <span>
          Review prompts only — never auto-coded. CY2027 CMS-HCC V28 submissions require{' '}
          <strong className="text-bright">face-to-face or video clinician MEAT documentation</strong> (no unlinked chart reviews or audio-only visits).
        </span>
      </div>

      <div className="neo-surface p-0 overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-ghost">Loading candidates...</div>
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
              Nightly sweeps or &ldquo;Run 81-Condition Scan&rdquo; populate this chart-truth ledger automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  <th className="py-2 pl-3 pr-2 w-[150px]">Finding / Tier</th>
                  <th className="py-2 px-2">Patient</th>
                  <th className="py-2 px-2">ICD-10, V28 RAF &amp; Compliance</th>
                  <th className="py-2 px-2">Evidence Proof</th>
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
