// =============================================================================
// Admin — EHR ingest run summary (inspector body)
// Labelled, PHI-light view of one ingest run. Replaces the raw JSON dump: the
// operator sees counts, timing, hydration outcome and the next action, never
// the run's metadata blob or per-resource error payloads.
// =============================================================================

import type { EhrIngestRun } from '../types.js';
import { fmtDateTime } from '../helpers.js';

function fmtCount(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toLocaleString();
}

function fmtDuration(ms: number | null): string {
  if (ms === null) return '—';
  if (ms < 1000) return `${ms} ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min ${seconds % 60} s`;
}

function fmtRatio(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`;
}

const TONE_CLASS = {
  bright: 'text-bright',
  amber: 'text-amber',
  crimson: 'text-crimson',
} as const;

interface FieldProps {
  label: string;
  value: string;
  tone?: keyof typeof TONE_CLASS;
}

function Field({ label, value, tone = 'bright' }: FieldProps) {
  return (
    <div className="neo-well px-2.5 py-2 min-w-0">
      <dt className="text-[10px] text-ghost">{label}</dt>
      <dd className={`font-data text-xs font-semibold tabular-nums mt-0.5 truncate ${TONE_CLASS[tone]}`} title={value}>
        {value}
      </dd>
    </div>
  );
}

export function IngestRunSummary({ run }: { run: EhrIngestRun }) {
  const s = run.operationalSummary;
  const errorTotal = run.errorCount + (s.edwResourcesFailed ?? 0);

  return (
    <div className="space-y-3" data-testid="ingest-run-summary">
      <div className="neo-well px-3 py-2 text-xs text-bright" role="note">
        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-info">Next action</span>
        <p className="mt-0.5">{s.recommendedAction}</p>
      </div>

      <section>
        <h4 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-dim mb-1.5">Run</h4>
        <dl className="grid grid-cols-2 gap-1.5">
          <Field label="Status" value={run.status} tone={run.status === 'failed' ? 'crimson' : 'bright'} />
          <Field label="Mode" value={run.mode} />
          <Field label="Resource type" value={run.resourceType ?? 'All'} />
          <Field label="Source" value={s.source} />
          <Field label="Started" value={fmtDateTime(run.startedAt)} />
          <Field label="Finished" value={run.finishedAt ? fmtDateTime(run.finishedAt) : 'Running'} />
          <Field label="Duration" value={fmtDuration(s.durationMs)} />
          {s.bulkJobId && <Field label="Bulk job" value={s.bulkJobId} />}
        </dl>
      </section>

      <section>
        <h4 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-dim mb-1.5">Resources</h4>
        <dl className="grid grid-cols-2 gap-1.5">
          <Field label="Received" value={fmtCount(run.resourcesReceived)} />
          <Field label="Staged" value={`${fmtCount(run.resourcesStaged)} (${fmtRatio(s.completionRatio)})`} />
          <Field label="Written to warehouse" value={fmtCount(s.edwResourcesHydrated)} />
          <Field
            label="Warehouse failures"
            value={fmtCount(s.edwResourcesFailed)}
            tone={(s.edwResourcesFailed ?? 0) > 0 ? 'amber' : 'bright'}
          />
          {s.contextResourceTypesAttempted.length > 0 && (
            <Field label="Context types attempted" value={s.contextResourceTypesAttempted.join(', ')} />
          )}
          {s.contextResourceTypesSkipped > 0 && (
            <Field label="Context types skipped" value={fmtCount(s.contextResourceTypesSkipped)} tone="amber" />
          )}
          {(s.continuationPagesRemaining ?? 0) > 0 && (
            <Field label="Pages not yet fetched" value={fmtCount(s.continuationPagesRemaining)} tone="amber" />
          )}
          {s.bulkOutputCount !== null && <Field label="Bulk output files" value={fmtCount(s.bulkOutputCount)} />}
        </dl>
      </section>

      <section>
        <h4 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-dim mb-1.5">Errors</h4>
        <dl className="grid grid-cols-2 gap-1.5">
          <Field label="Error count" value={fmtCount(errorTotal)} tone={errorTotal > 0 ? 'crimson' : 'bright'} />
        </dl>
        {run.errorMessage && (
          <p className="neo-well mt-1.5 px-2.5 py-2 text-xs text-crimson break-words">{run.errorMessage}</p>
        )}
      </section>
    </div>
  );
}
