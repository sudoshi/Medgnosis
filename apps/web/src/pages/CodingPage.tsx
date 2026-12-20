// =============================================================================
// Medgnosis Web — Coding & HCC Capture (Value-Based Care Telemetry)
// Executive 2-column HCC capture leaderboard, E&M shift, and missed-opportunity
// worklist linking directly into Population Finder.
// =============================================================================

import { Link } from 'react-router-dom';
import { BadgeDollarSign, TrendingUp, Search, ExternalLink } from 'lucide-react';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  useHccCapture,
  useEmDistribution,
  useMissedOpportunities,
  findingLabel,
  type ProviderCapture,
} from '../hooks/useCoding.js';

function captureClass(pct: number): string {
  if (pct >= 70) return 'text-emerald';
  if (pct >= 50) return 'text-amber';
  return 'text-crimson';
}

function captureBarBg(pct: number): string {
  if (pct >= 70) return 'bg-emerald';
  if (pct >= 50) return 'bg-amber';
  return 'bg-crimson';
}

export function CodingPage() {
  const hccQuery = useHccCapture();
  const emQuery = useEmDistribution();
  const missedQuery = useMissedOpportunities();

  const overall = hccQuery.data?.data?.overall;
  const providers = hccQuery.data?.data?.byProvider ?? [];
  const emOverall = emQuery.data?.data?.overall;
  const missed = missedQuery.data?.data;

  const emBar = (n: number | undefined, total: number | undefined, color: string, label: string) => {
    const safeN = Number(n ?? 0);
    const safeTotal = Number(total ?? 0);
    return (
      <div className="flex items-center gap-2.5">
        <span className="w-14 text-[11px] font-medium text-dim">{label}</span>
        <div className="flex-1 h-2.5 bg-[var(--bg-well)] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${color}`}
            style={{ width: `${safeTotal ? Math.round((safeN / safeTotal) * 100) : 0}%` }}
          />
        </div>
        <span className="w-12 text-right font-data tabular-nums text-xs font-semibold text-bright">
          {safeN.toLocaleString()}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Value-Based Care"
        title="Coding & HCC Capture"
        icon={<BadgeDollarSign size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <>
            {overall && (
              <span
                className={`sig-chip font-data tabular-nums ${
                  overall.capture_pct >= 70 ? 'optimal' : overall.capture_pct >= 50 ? 'caution' : 'critical'
                }`}
              >
                {overall.capture_pct}% Capture ({overall.coded}/{overall.evident})
              </span>
            )}
            {emOverall && (
              <span className="sig-chip info font-data tabular-nums">
                {emOverall.pct_level4plus ?? 0}% E&amp;M L4+ ({emOverall.total ?? 0} visits)
              </span>
            )}
            {missed && (missed.total_uncoded_hcc ?? 0) > 0 && (
              <span className="sig-chip caution font-data tabular-nums">
                {missed.total_uncoded_hcc} Uncoded HCCs
              </span>
            )}
          </>
        }
        actions={
          <Link to="/population-finder" className="neo-btn py-1 px-2.5 text-[10.5px]">
            <Search size={11} aria-hidden="true" />
            <span>Open Population Finder</span>
            <ExternalLink size={10} aria-hidden="true" />
          </Link>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        {/* Left 7 Cols: Provider HCC Capture Leaderboard */}
        <section className="xl:col-span-7 neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-edge/25 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BadgeDollarSign size={13} className="text-info" aria-hidden="true" />
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                Risk Adjustment Integrity
              </span>
              <h2 className="text-xs font-bold text-bright">HCC Capture by Provider</h2>
            </div>
            {overall && (
              <span className={`font-data text-sm font-extrabold tabular-nums ${captureClass(overall.capture_pct)}`}>
                {overall.capture_pct}% Overall
              </span>
            )}
          </div>

          {hccQuery.isError ? (
            <div className="p-4">
              <QueryError what="HCC capture metrics" onRetry={() => void hccQuery.refetch()} />
            </div>
          ) : providers.length === 0 ? (
            <div className="p-8 text-center text-xs text-dim">No provider HCC capture records yet.</div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  <th className="py-2 pl-3.5 pr-2">Provider</th>
                  <th className="py-2 px-2 w-[140px]">Capture Progress</th>
                  <th className="py-2 px-2 text-right w-[90px]">Coded</th>
                  <th className="py-2 pl-2 pr-3.5 text-right w-[80px]">Rate</th>
                </tr>
              </thead>
              <tbody>
                {providers.map((p: ProviderCapture) => (
                  <tr
                    key={p.provider_id ?? 'none'}
                    className="border-b border-edge/15 last:border-0 hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
                  >
                    <td className="py-2 pl-3.5 pr-2 text-xs font-semibold text-bright truncate">
                      {p.provider_name?.trim() || 'Unattributed'}
                    </td>
                    <td className="py-2 px-2">
                      <div className="h-2 bg-[var(--bg-well)] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${captureBarBg(p.capture_pct)}`}
                          style={{ width: `${Math.min(100, Math.max(2, p.capture_pct))}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right font-data text-[11px] text-dim tabular-nums">
                      {p.coded}/{p.evident}
                    </td>
                    <td
                      className={`py-2 pl-2 pr-3.5 text-right font-data text-xs font-extrabold tabular-nums ${captureClass(p.capture_pct)}`}
                    >
                      {p.capture_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Right 5 Cols: E&M Visit Distribution + Missed Opportunities */}
        <div className="xl:col-span-5 space-y-3.5">
          {/* E&M Shift */}
          <section className="neo-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <TrendingUp size={13} className="text-info" aria-hidden="true" />
                <h2 className="text-xs font-bold text-bright">E&amp;M Visit-Level Distribution</h2>
              </div>
              {emOverall && (
                <span className="sig-chip info font-data tabular-nums">
                  {emOverall.pct_level4plus}% L4/L5
                </span>
              )}
            </div>

            {emQuery.isError ? (
              <QueryError what="E&M distribution" onRetry={() => void emQuery.refetch()} />
            ) : emOverall ? (
              <div className="space-y-2">
                {emBar(emOverall.level3, emOverall.total, 'bg-dim', 'Level 3')}
                {emBar(emOverall.level4, emOverall.total, 'bg-info', 'Level 4')}
                {emBar(emOverall.level5, emOverall.total, 'bg-amber', 'Level 5')}
              </div>
            ) : (
              <p className="text-xs text-dim">No E&amp;M visit telemetry recorded.</p>
            )}
          </section>

          {/* Missed Opportunities */}
          <section className="neo-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Search size={13} className="text-amber" aria-hidden="true" />
                <h2 className="text-xs font-bold text-bright">Missed Capture Opportunities</h2>
              </div>
              <Link to="/population-finder" className="text-[11px] font-semibold text-info hover:underline">
                Reconcile →
              </Link>
            </div>

            {missedQuery.isError ? (
              <QueryError what="missed opportunities" onRetry={() => void missedQuery.refetch()} />
            ) : missed ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="neo-well p-2.5 space-y-1">
                  <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    Lab / Vitals-Evident
                  </div>
                  {(missed.lab_evident ?? []).length === 0 ? (
                    <div className="text-[11px] text-ghost">None pending</div>
                  ) : (
                    (missed.lab_evident ?? []).map((r) => (
                      <div key={r.label} className="flex justify-between gap-2 text-xs py-0.5">
                        <span className="text-dim truncate">{findingLabel(r.label)}</span>
                        <span className="font-data font-bold tabular-nums text-bright">{r.count}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="neo-well p-2.5 space-y-1">
                  <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                    Uncoded HCCs ({missed.total_uncoded_hcc ?? 0})
                  </div>
                  {(missed.uncoded_hcc ?? []).length === 0 ? (
                    <div className="text-[11px] text-ghost">None pending</div>
                  ) : (
                    (missed.uncoded_hcc ?? []).slice(0, 8).map((r) => (
                      <div key={r.label} className="flex justify-between gap-2 text-xs py-0.5">
                        <span className="font-data text-dim truncate">{r.label}</span>
                        <span className="font-data font-bold tabular-nums text-bright">{r.count}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
