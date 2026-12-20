// =============================================================================
// Medgnosis Web — Data Quality (Five-Tests Feed Matrix + Anomaly Ledger)
// Quiet-precision tabular governance with 1-click standing regression checks
// =============================================================================

import { Link } from 'react-router-dom';
import { ShieldAlert, Check, X, CheckCircle2, XCircle, ExternalLink } from 'lucide-react';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  useDqFindings,
  useDqFeeds,
  useDqActions,
  type DqFinding,
  type DqFeed,
} from '../hooks/useDataQuality.js';

const DETECTOR_LABEL: Record<string, string> = {
  impossible_height: 'Impossible Height',
  impossible_temp: 'Impossible Temp',
  impossible_weight: 'Impossible Weight',
  weight_jump: 'Implausible Weight Δ',
  provider_trailing_space: 'Trailing-Space Identity',
};

function sevTone(sev: string): 'critical' | 'caution' | 'nominal' {
  if (sev === 'critical') return 'critical';
  if (sev === 'warning') return 'caution';
  return 'nominal';
}

function TestCell({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="text-ghost font-data">—</span>;
  return ok ? (
    <CheckCircle2 size={13} className="text-emerald mx-auto" aria-label="pass" />
  ) : (
    <XCircle size={13} className="text-crimson mx-auto" aria-label="fail" />
  );
}

function FeedBoard() {
  const { data } = useDqFeeds();
  const feeds = data?.data ?? [];
  if (feeds.length === 0) return null;

  return (
    <section className="neo-surface p-0 overflow-hidden">
      <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
            Pipeline Governance
          </span>
          <h2 className="text-xs font-bold text-bright">Five-Test Feed Scorecard</h2>
        </div>
        <span className="sig-chip nominal font-data tabular-nums">{feeds.length} Feeds</span>
      </div>

      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              <th className="py-2 pl-3 pr-2">Feed &amp; Source</th>
              <th className="py-2 px-2 text-center w-[84px]">Accurate</th>
              <th className="py-2 px-2 text-center w-[84px]">Timely</th>
              <th className="py-2 px-2 text-center w-[84px]">Complete</th>
              <th className="py-2 px-2 text-center w-[92px]">Understood</th>
              <th className="py-2 px-2 text-center w-[84px]">Trusted</th>
              <th className="py-2 pl-2 pr-3 text-right w-[110px]">Latency</th>
            </tr>
          </thead>
          <tbody>
            {feeds.map((f: DqFeed) => (
              <tr
                key={f.feed_name}
                className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/65 transition-colors"
              >
                <td className="py-2 pl-3 pr-2">
                  <div className="text-xs font-semibold text-bright">{f.feed_name}</div>
                  <div className="text-[10px] font-data text-ghost">{f.source}</div>
                </td>
                <td className="py-2 px-2 text-center"><TestCell ok={f.accurate} /></td>
                <td className="py-2 px-2 text-center"><TestCell ok={f.timely} /></td>
                <td className="py-2 px-2 text-center"><TestCell ok={f.complete} /></td>
                <td className="py-2 px-2 text-center"><TestCell ok={f.understood} /></td>
                <td className="py-2 px-2 text-center"><TestCell ok={f.trusted} /></td>
                <td className="py-2 pl-2 pr-3 text-right font-data text-[11px] text-dim tabular-nums">
                  {f.latency}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FindingTableRow({ f }: { f: DqFinding }) {
  const { confirm, dismiss } = useDqActions();
  const toast = useToast();
  const busy = confirm.isPending || dismiss.isPending;
  const tone = sevTone(f.severity);

  return (
    <tr className="border-b border-edge/20 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors">
      <td className="py-2 pl-3 pr-2 whitespace-nowrap">
        <span className={`sig-chip ${tone} uppercase font-extrabold text-[9.5px]`}>
          <span className={`beacon ${tone}`} aria-hidden="true" />
          <span>{f.severity}</span>
        </span>
      </td>
      <td className="py-2 px-2 text-xs font-bold text-bright whitespace-nowrap">
        {DETECTOR_LABEL[f.detector] ?? f.detector}
      </td>
      <td className="py-2 px-2 font-data text-xs font-semibold text-amber tabular-nums">
        {f.observed}
      </td>
      <td className="py-2 px-2 text-[11px] text-dim whitespace-nowrap">
        <span className="font-data text-ghost">
          {f.entity_table}
          {f.entity_id ? ` #${f.entity_id}` : ''}
        </span>
        {f.patient_id && (
          <>
            <span className="mx-1.5 text-ghost">·</span>
            <Link
              to={`/patients/${f.patient_id}`}
              className="inline-flex items-center gap-1 font-semibold text-info hover:underline"
            >
              <span>{f.patient_name ?? `Patient #${f.patient_id}`}</span>
              <ExternalLink size={9} aria-hidden="true" />
            </Link>
          </>
        )}
      </td>
      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              confirm.mutate(f.finding_id, {
                onSuccess: () => toast.success('Confirmed — now a standing check'),
                onError: () => toast.error('Failed'),
              })
            }
            disabled={busy}
            title="Confirm → standing regression check"
            className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px] disabled:opacity-50"
          >
            <Check size={10} aria-hidden="true" />
            <span>Confirm</span>
          </button>
          <button
            type="button"
            onClick={() =>
              dismiss.mutate(f.finding_id, {
                onSuccess: () => toast.success('Dismissed'),
                onError: () => toast.error('Failed'),
              })
            }
            disabled={busy}
            className="neo-btn py-0.5 px-2 text-[10.5px] disabled:opacity-50"
          >
            <X size={10} aria-hidden="true" />
            <span>Dismiss</span>
          </button>
        </div>
      </td>
    </tr>
  );
}

export function DataQualityPage() {
  const { data, isLoading, isError, refetch } = useDqFindings('open');
  const findings = data?.data ?? [];

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Data Integrity"
        title="Data Quality"
        icon={<ShieldAlert size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <span className={`sig-chip font-data tabular-nums ${findings.length > 0 ? 'caution' : 'optimal'}`}>
            {findings.length} Open Anomalies
          </span>
        }
      />

      <FeedBoard />

      <section className="neo-surface p-0 overflow-hidden">
        <div className="px-3 py-2 border-b border-edge/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-amber">
              Anomaly Triage
            </span>
            <h2 className="text-xs font-bold text-bright">Rogues&apos; Gallery</h2>
          </div>
          <span className="sig-chip nominal font-data tabular-nums">{findings.length}</span>
        </div>

        {isLoading ? (
          <div className="p-3 space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-9 rounded" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-4">
            <QueryError what="data-quality findings" onRetry={() => void refetch()} />
          </div>
        ) : findings.length === 0 ? (
          <div className="p-8 text-center text-xs text-emerald font-medium">
            No open anomalies detected.
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  <th className="py-2 pl-3 pr-2 w-[96px]">Severity</th>
                  <th className="py-2 px-2">Detector</th>
                  <th className="py-2 px-2">Observed Value</th>
                  <th className="py-2 px-2">Record &amp; Patient</th>
                  <th className="py-2 pl-2 pr-3 text-right w-[180px]">Decision</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((f) => (
                  <FindingTableRow key={f.finding_id} f={f} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
