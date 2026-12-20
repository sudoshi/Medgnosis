// =============================================================================
// Admin Pillar III — Standards Conformance & Data Quality Governance
// Unifies HL7 US Core / QI-Core / Da Vinci DEQM / QRDA / QPP validator readiness
// with the 5-Test Data Quality Feed Board & Rogues' Gallery triage.
// =============================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { fmtDateTime } from '../helpers.js';
import { QueryError } from '../../../components/QueryError.js';
import type { SystemHealth } from '../types.js';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface DqFeed {
  feed_name: string;
  source: string | null;
  accurate: boolean | null;
  timely: boolean | null;
  complete: boolean | null;
  understood: boolean | null;
  trusted: boolean | null;
  latency: string | null;
  last_refreshed: string | null;
}

interface DqFinding {
  finding_id: number;
  detector: string;
  entity_table: string;
  field: string | null;
  observed: string | null;
  severity: string;
  status: string;
  created_date: string;
}

function BoolDot({ val }: { val: boolean | null }) {
  if (val === true) return <CheckCircle2 size={13} className="text-emerald mx-auto" />;
  if (val === false) return <XCircle size={13} className="text-crimson mx-auto" />;
  return <span className="text-ghost">—</span>;
}

export function ConformanceDqPage() {
  const toast = useToast();
  const qc = useQueryClient();

  const healthQ = useQuery({
    queryKey: ['admin', 'system-health'],
    queryFn: () => api.get<SystemHealth>('/admin/system-health'),
    staleTime: 60_000,
  });

  const feedsQ = useQuery({
    queryKey: ['admin', 'dq', 'feeds'],
    queryFn: () => api.get<DqFeed[]>('/data-quality/feeds'),
    staleTime: 45_000,
  });

  const findingsQ = useQuery({
    queryKey: ['admin', 'dq', 'findings', 'open'],
    queryFn: () => api.get<DqFinding[]>('/data-quality/findings?status=open'),
    staleTime: 30_000,
  });

  const actionMut = useMutation({
    mutationFn: (vars: { id: number; action: 'confirm' | 'dismiss' }) =>
      api.post(`/data-quality/findings/${vars.id}/${vars.action}`, {}),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.action === 'confirm'
          ? 'Anomaly promoted to standing regression check'
          : 'Data quality finding dismissed',
      );
      void qc.invalidateQueries({ queryKey: ['admin', 'dq'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'command-summary'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'DQ action failed')),
  });

  const standards = healthQ.data?.data?.standards;
  const checkByKey = (key: 'cql' | 'fhir' | 'deqm') =>
    standards?.checks.find((c) => c.key === key);
  const feeds = feedsQ.data?.data ?? [];
  const findings = findingsQ.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="neo-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
            <ShieldCheck size={16} strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-bright">Standards Conformance &amp; Data Quality Assurance</h2>
            <p className="text-[11px] text-dim">
              HL7 FHIR US Core / QI-Core, Da Vinci DEQM, QRDA/QPP validator gates and the 5-Test Data Quality Scorecard
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void healthQ.refetch();
            void feedsQ.refetch();
            void findingsQ.refetch();
          }}
          className="gap-1.5"
        >
          <RefreshCw size={13} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Standards Readiness Matrix */}
      <section className="neo-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
            Standards Readiness &amp; Validator Gates
          </h3>
          <span className={`sig-chip text-[9px] ${standards?.status === 'ok' ? 'optimal' : 'caution'}`}>
            {standards?.status ?? 'checking'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              title: 'HL7 FHIR US Core 7.0 & QI-Core 7.0.2',
              status: checkByKey('fhir')?.status ?? 'degraded',
              cmd: './scripts/fhir-validate.sh',
              note: checkByKey('fhir')?.detail ?? 'Offline-by-default profile & structure validation in CI.',
            },
            {
              title: 'Da Vinci DEQM 5.0.0 Gaps-in-Care',
              status: checkByKey('deqm')?.status ?? 'degraded',
              cmd: './scripts/deqm-validate.sh',
              note: checkByKey('deqm')?.detail ?? 'Validated against Da Vinci DEQM fixture bundles.',
            },
            {
              title: 'HAPI CQL + QRDA Cat I/III + QPP JSON',
              status: checkByKey('cql')?.status ?? 'degraded',
              cmd: './scripts/qrda-validate.sh && ./scripts/qpp-validate.sh',
              note: checkByKey('cql')?.detail ?? 'Local structural checks green; Cypress CVU+ & QPP sandbox opt-in.',
            },
          ].map((gate) => (
            <div key={gate.title} className="neo-well p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-bright">{gate.title}</span>
                <span className={`sig-chip text-[8.5px] ${gate.status === 'ok' ? 'optimal' : 'caution'}`}>
                  {gate.status}
                </span>
              </div>
              <p className="text-[11px] text-dim">{gate.note}</p>
              <code className="block font-data text-[10px] text-info bg-s0/60 px-2 py-1 rounded">
                {gate.cmd}
              </code>
            </div>
          ))}
        </div>
      </section>

      {/* Five-Tests Data Quality Feed Scorecard */}
      <section className="neo-surface p-0 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
            Five-Tests Feed Scorecard (`phm_edw.dq_feed`)
          </h3>
          <span className="font-data text-[10px] text-ghost">{feeds.length} clinical feeds</span>
        </div>
        {feedsQ.isError ? (
          <div className="p-4"><QueryError what="DQ feed board" onRetry={() => void feedsQ.refetch()} /></div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Feed</TableHead>
                <TableHead className="text-center">Accurate</TableHead>
                <TableHead className="text-center">Timely</TableHead>
                <TableHead className="text-center">Complete</TableHead>
                <TableHead className="text-center">Understood</TableHead>
                <TableHead className="text-center">Trusted</TableHead>
                <TableHead>Last Refresh</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {feeds.map((f) => (
                <TableRow key={f.feed_name}>
                  <TableCell>
                    <div className="text-xs font-semibold text-bright">{f.feed_name}</div>
                    <div className="text-[10.5px] text-ghost">{f.source ?? f.latency ?? '—'}</div>
                  </TableCell>
                  <TableCell><BoolDot val={f.accurate} /></TableCell>
                  <TableCell><BoolDot val={f.timely} /></TableCell>
                  <TableCell><BoolDot val={f.complete} /></TableCell>
                  <TableCell><BoolDot val={f.understood} /></TableCell>
                  <TableCell><BoolDot val={f.trusted} /></TableCell>
                  <TableCell className="font-data text-[11px] text-ghost">{fmtDateTime(f.last_refreshed)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Open DQ Anomalies (Rogues' Gallery) */}
      <section className="neo-surface p-0 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
            Open Data Quality Anomalies (`phm_edw.dq_finding`)
          </h3>
          <span className={`sig-chip text-[9px] font-data tabular-nums ${findings.length > 0 ? 'caution' : 'optimal'}`}>
            {findings.length} open
          </span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Severity</TableHead>
              <TableHead>Detector / Table</TableHead>
              <TableHead>Field / Observed</TableHead>
              <TableHead className="text-right">Triage</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {findings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-6 text-center text-xs text-ghost">
                  No open data quality findings
                </TableCell>
              </TableRow>
            ) : (
              findings.slice(0, 30).map((item) => (
                <TableRow key={item.finding_id}>
                  <TableCell>
                    <span className={`sig-chip text-[9px] ${item.severity === 'critical' ? 'critical' : 'caution'}`}>
                      {item.severity}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="font-data text-xs font-semibold text-bright">{item.detector}</div>
                    <div className="font-data text-[10.5px] text-ghost">{item.entity_table}</div>
                  </TableCell>
                  <TableCell className="text-xs text-dim">
                    {item.field ?? '—'}: <span className="font-data text-bright">{item.observed ?? '—'}</span>
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 px-2 text-[11px]"
                      disabled={actionMut.isPending}
                      onClick={() => actionMut.mutate({ id: item.finding_id, action: 'confirm' })}
                    >
                      Confirm Regression
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px]"
                      disabled={actionMut.isPending}
                      onClick={() => actionMut.mutate({ id: item.finding_id, action: 'dismiss' })}
                    >
                      Dismiss
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
