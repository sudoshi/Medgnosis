// =============================================================================
// Medgnosis Web — Real-Time Surveillance (MEWS/NEWS2 + Glucometrics)
// Phansalkar tabular inpatient census with progressive bedside drill-down
// and 1-click jump into Tier 2 Patient Cockpit.
// =============================================================================

import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Droplet,
  ExternalLink,
  HeartPulse,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '../stores/ui.js';
import { QueryError } from '../components/QueryError.js';
import { SeverityBadge, type Severity } from '../components/SeverityBadge.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import {
  useSurveillanceCensus,
  useSurveillanceDetail,
  useGlucoCensus,
  useGlucoDetail,
  useSurveillanceSourceStatus,
  useTick,
  type CensusRow,
} from '../hooks/useSurveillance.js';
import { useAuthStore } from '../stores/auth.js';
import { apiErrorMessage } from '../services/api.js';

function scoreClass(scoreType: string, score: number | null): string {
  if (score == null) return 'text-ghost';
  const high = scoreType === 'MEWS' ? score >= 5 : score >= 7;
  const med = scoreType === 'MEWS' ? score >= 4 : score >= 5;
  const low = scoreType === 'MEWS' ? score >= 3 : score >= 1;
  if (high) return 'text-crimson';
  if (med) return 'text-amber';
  if (low) return 'text-gold';
  return 'text-emerald';
}

function scoreSeverity(scoreType: string, score: number | null): Severity | null {
  if (score == null) return null;
  if (scoreType === 'MEWS' ? score >= 5 : score >= 7) return 'critical';
  if (scoreType === 'MEWS' ? score >= 4 : score >= 5) return 'high';
  if (scoreType === 'MEWS' ? score >= 3 : score >= 1) return 'moderate';
  return null;
}

function ScoreBand({ scoreType, score, band }: { scoreType: string; score: number | null; band?: string | null }) {
  const sev = scoreSeverity(scoreType, score);
  if (sev) return <SeverityBadge severity={sev} label={band ?? undefined} className="text-[10px]" />;
  return band ? <span className="sig-chip optimal text-[10px]">{band}</span> : <span className="text-xs text-ghost">—</span>;
}

function Drilldown({ admissionId, patientId, scoreType }: { admissionId: number; patientId: number; scoreType: 'MEWS' | 'NEWS2' }) {
  const { data } = useSurveillanceDetail(admissionId);
  const vitals = data?.data?.vitals ?? [];
  const scores = (data?.data?.scores ?? []).filter((s) => s.score_type === scoreType);
  const latest = scores[0];
  const latestVital = vitals[0];

  return (
    <div className="p-3 bg-[var(--bg-well)] space-y-2.5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        {latest && (
          <div className="flex items-start gap-3">
            <span className={`font-data text-2xl font-bold tabular-nums leading-none ${scoreClass(scoreType, latest.score)}`}>
              {latest.score}
            </span>
            <div>
              <div className="text-xs font-bold text-bright">
                {scoreType} · {latest.band}
              </div>
              {latest.action && <div className="text-[11px] text-dim">{latest.action}</div>}
              <div className="font-data text-[10px] text-ghost mt-0.5">
                {Object.entries(latest.components)
                  .map(([k, v]) => `${k}:${v}`)
                  .join('  ')}
              </div>
            </div>
          </div>
        )}
        <Link to={`/patients/${patientId}`} className="neo-btn py-1 px-2.5 text-[10.5px]">
          <span>Open Cockpit</span>
          <ExternalLink size={10} aria-hidden="true" />
        </Link>
      </div>

      {latestVital && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
          {[
            ['Temp °C', latestVital.temp_c],
            ['HR', latestVital.heart_rate],
            ['SBP', latestVital.systolic_bp],
            ['RR', latestVital.resp_rate],
            ['SpO₂', latestVital.spo2],
            ['GCS', latestVital.gcs],
          ].map(([label, val]) => (
            <div key={String(label)} className="neo-surface-sm p-2 text-center">
              <div className="text-ghost text-[9.5px] uppercase font-bold">{label}</div>
              <div className="font-data text-xs font-bold tabular-nums text-bright mt-0.5">
                {val ?? '—'}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="text-[10px] font-data text-ghost">
        {vitals.length} readings · telemetry stream
      </div>
    </div>
  );
}

function SurveillanceTab({ scoreType }: { scoreType: 'MEWS' | 'NEWS2' }) {
  const [open, setOpen] = useState<number | null>(null);
  const { data, isLoading, isError, refetch } = useSurveillanceCensus(scoreType);
  const census = data?.data?.census ?? [];

  if (isLoading) {
    return (
      <div className="neo-surface p-3 space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton h-10 rounded" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div className="neo-surface p-4">
        <QueryError what="the unit census" onRetry={() => void refetch()} />
      </div>
    );
  }
  if (census.length === 0) {
    return (
      <div className="neo-surface p-10 text-center text-xs text-dim">
        No active admissions on the census.
      </div>
    );
  }

  return (
    <div className="neo-surface p-0 overflow-hidden">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              <th className="py-2 pl-3 pr-2 w-[110px]">Unit / Bed</th>
              <th className="py-2 px-2">Patient</th>
              <th className="py-2 px-2 hidden md:table-cell">Admitting Diagnosis</th>
              <th className="py-2 px-2 w-[160px]">Escalation Band</th>
              <th className="py-2 pl-2 pr-3 w-[88px] text-right">{scoreType}</th>
            </tr>
          </thead>
          <tbody>
            {census.map((r: CensusRow) => {
              const isOpen = open === r.admission_id;
              return (
                <Fragment key={r.admission_id}>
                  <tr
                    onClick={() => setOpen(isOpen ? null : r.admission_id)}
                    className="border-b border-edge/20 cursor-pointer hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
                  >
                    <td className="py-2 pl-3 pr-2 font-data text-[11px] text-dim whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {isOpen ? (
                          <ChevronDown size={12} className="text-info" aria-hidden="true" />
                        ) : (
                          <ChevronRight size={12} className="text-ghost" aria-hidden="true" />
                        )}
                        <span>
                          {r.unit}/{r.bed}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 px-2" onClick={(e) => e.stopPropagation()}>
                      <Link
                        to={`/patients/${r.patient_id}`}
                        className="text-xs font-bold text-bright hover:text-info transition-colors"
                      >
                        {r.patient_name}
                      </Link>
                    </td>
                    <td className="py-2 px-2 text-xs text-dim truncate max-w-[300px] hidden md:table-cell">
                      {r.admitting_dx}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <ScoreBand scoreType={scoreType} score={r.score} band={r.band} />
                    </td>
                    <td
                      className={`py-2 pl-2 pr-3 text-right font-data text-base font-extrabold tabular-nums ${scoreClass(scoreType, r.score)}`}
                    >
                      {r.score ?? '—'}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-edge/25">
                      <td colSpan={5} className="p-0">
                        <Drilldown admissionId={r.admission_id} patientId={r.patient_id} scoreType={scoreType} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GlucoDrilldown({ admissionId, patientId }: { admissionId: number; patientId: number }) {
  const { data } = useGlucoDetail(admissionId);
  const d = data?.data;
  if (!d) return <div className="p-3 bg-[var(--bg-well)] text-xs text-dim">Loading…</div>;
  return (
    <div className="p-3 bg-[var(--bg-well)] space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5">
          <span className={`sig-chip ${d.context.has_diabetes ? 'info' : 'nominal'}`}>
            {d.context.has_diabetes ? 'DM on Problem List' : 'No DM Dx'}
          </span>
          <span className={`sig-chip ${d.context.on_insulin ? 'info' : 'nominal'}`}>
            {d.context.on_insulin ? 'On Insulin' : 'No Insulin'}
          </span>
        </div>
        <Link to={`/patients/${patientId}`} className="neo-btn py-1 px-2.5 text-[10.5px]">
          <span>Open Cockpit</span>
          <ExternalLink size={10} aria-hidden="true" />
        </Link>
      </div>
      <div>
        <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-dim mb-1">
          Recent Glucose Readings (mg/dL)
        </div>
        <div className="flex gap-1 flex-wrap">
          {d.glucose.slice(0, 14).map((g, i) => (
            <span
              key={i}
              className={`font-data tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded border border-edge/20 ${
                g.glucose_mgdl >= 300
                  ? 'bg-[var(--sig-critical-soft)] text-crimson'
                  : g.glucose_mgdl >= 180
                    ? 'bg-[var(--sig-caution-soft)] text-amber'
                    : 'bg-[var(--bg-surface)] text-dim'
              }`}
            >
              {g.glucose_mgdl}
            </span>
          ))}
        </div>
      </div>
      {d.insulin.length > 0 && (
        <div>
          <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-dim mb-1">
            Insulin Administration Ledger
          </div>
          <div className="space-y-0.5">
            {d.insulin.slice(0, 5).map((ins, i) => (
              <div key={i} className="text-[11px] text-dim font-data tabular-nums">
                {ins.admin_datetime.slice(0, 16).replace('T', ' ')} ·{' '}
                <span className="text-bright font-semibold">{ins.dose_units}u</span> ·{' '}
                {ins.product.split(' ').slice(0, 2).join(' ')}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function GlucometricsTab() {
  const [open, setOpen] = useState<number | null>(null);
  const { data, isLoading, isError, refetch } = useGlucoCensus();
  const census = [...(data?.data?.census ?? [])].sort((a, b) => {
    if (a.high_risk !== b.high_risk) return a.high_risk ? -1 : 1;
    if ((b.max_24h ?? -1) !== (a.max_24h ?? -1)) return (b.max_24h ?? -1) - (a.max_24h ?? -1);
    return (b.avg_24h ?? -1) - (a.avg_24h ?? -1);
  });

  if (isLoading) {
    return (
      <div className="neo-surface p-3 space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton h-10 rounded" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div className="neo-surface p-4">
        <QueryError what="the glucometrics census" onRetry={() => void refetch()} />
      </div>
    );
  }
  if (census.length === 0) {
    return (
      <div className="neo-surface p-10 text-center text-xs text-dim">
        No active admissions on the census.
      </div>
    );
  }

  return (
    <div className="neo-surface p-0 overflow-hidden">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
              <th className="py-2 pl-3 pr-2 w-[110px]">Unit / Bed</th>
              <th className="py-2 px-2">Patient</th>
              <th className="py-2 px-2">Glycemic Risk Triggers</th>
              <th className="py-2 px-2 w-[100px] text-right">24h Avg</th>
              <th className="py-2 pl-2 pr-3 w-[100px] text-right">24h Peak</th>
            </tr>
          </thead>
          <tbody>
            {census.map((r) => {
              const isOpen = open === r.admission_id;
              return (
                <Fragment key={r.admission_id}>
                  <tr
                    onClick={() => setOpen(isOpen ? null : r.admission_id)}
                    className={`border-b border-edge/20 cursor-pointer hover:bg-[var(--bg-surface-hover)]/75 transition-colors ${
                      r.high_risk ? 'border-l-2 border-l-amber' : ''
                    }`}
                  >
                    <td className="py-2 pl-3 pr-2 font-data text-[11px] text-dim whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {isOpen ? (
                          <ChevronDown size={12} className="text-info" aria-hidden="true" />
                        ) : (
                          <ChevronRight size={12} className="text-ghost" aria-hidden="true" />
                        )}
                        <span>
                          {r.unit}/{r.bed}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 px-2" onClick={(e) => e.stopPropagation()}>
                      <Link
                        to={`/patients/${r.patient_id}`}
                        className="text-xs font-bold text-bright hover:text-info transition-colors"
                      >
                        {r.patient_name}
                      </Link>
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        {r.reasons.length === 0 ? (
                          <span className="text-[11px] text-ghost">Nominal</span>
                        ) : (
                          r.reasons.map((reason) => (
                            <span key={reason} className="sig-chip caution text-[9.5px]">
                              {reason.replace(/_/g, ' ')}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td
                      className={`py-2 px-2 text-right font-data text-xs font-bold tabular-nums ${
                        (r.avg_24h ?? 0) >= 180 ? 'text-amber' : 'text-bright'
                      }`}
                    >
                      {r.avg_24h ?? '—'}
                    </td>
                    <td
                      className={`py-2 pl-2 pr-3 text-right font-data text-xs font-bold tabular-nums ${
                        (r.max_24h ?? 0) >= 300 ? 'text-crimson' : 'text-bright'
                      }`}
                    >
                      {r.max_24h ?? '—'}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-edge/25">
                      <td colSpan={5} className="p-0">
                        <GlucoDrilldown admissionId={r.admission_id} patientId={r.patient_id} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SurveillancePage() {
  const [tab, setTab] = useState<'ews' | 'gluco'>('ews');
  const [scoreType, setScoreType] = useState<'MEWS' | 'NEWS2'>('MEWS');
  const tick = useTick();
  const toast = useToast();
  const sourceStatus = useSurveillanceSourceStatus();
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const source = sourceStatus.data?.data;
  // Only a confirmed real feed gets the live dot; unknown or synthetic is never "live".
  const isRealFeed = source?.synthetic === false;

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Inpatient Telemetry"
        title="Real-Time Surveillance"
        icon={<Activity size={14} strokeWidth={1.7} aria-hidden="true" />}
        liveDot={isRealFeed}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {!isRealFeed && (
              <span
                className="sig-chip caution text-[10px] font-extrabold uppercase tracking-[0.08em]"
                title={
                  source
                    ? `Source: ${source.mode}. Vitals and scores are generated by the demo streamer, not a monitor feed.`
                    : 'Surveillance source status unavailable'
                }
              >
                {source ? 'Simulated data' : 'Source unknown'}
              </span>
            )}
            <div className="tier-switcher" role="tablist" aria-label="Surveillance stream">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'ews'}
                onClick={() => setTab('ews')}
                className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${tab === 'ews' ? 'is-active' : ''}`}
              >
                <HeartPulse size={11} aria-hidden="true" />
                <span>Early Warning</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'gluco'}
                onClick={() => setTab('gluco')}
                className={`tier-tab text-[10.5px] py-0.5 px-2.5 ${tab === 'gluco' ? 'is-active' : ''}`}
              >
                <Droplet size={11} aria-hidden="true" />
                <span>Glucometrics</span>
              </button>
            </div>

            {tab === 'ews' && (
              <div className="tier-switcher" role="group" aria-label="Early warning score system">
                {(['MEWS', 'NEWS2'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setScoreType(t)}
                    className={`tier-tab text-[10.5px] py-0.5 px-2 ${scoreType === t ? 'is-active' : ''}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            {isAdmin && source?.tickAllowed && (
              <button
                type="button"
                onClick={() =>
                  tick.mutate(undefined, {
                    onSuccess: () => toast.success('Simulated stream advanced'),
                    onError: (err) => toast.error(apiErrorMessage(err, 'Tick failed')),
                  })
                }
                disabled={tick.isPending}
                className="neo-btn py-1 px-2.5 text-[10.5px] disabled:opacity-50"
                title="Generates synthetic vitals for the demo streamer"
              >
                <RefreshCw
                  size={11}
                  strokeWidth={2}
                  className={tick.isPending ? 'animate-spin' : ''}
                  aria-hidden="true"
                />
                <span>Advance simulated stream</span>
              </button>
            )}
          </div>
        }
      />

      {tab === 'ews' ? <SurveillanceTab scoreType={scoreType} /> : <GlucometricsTab />}
    </div>
  );
}
