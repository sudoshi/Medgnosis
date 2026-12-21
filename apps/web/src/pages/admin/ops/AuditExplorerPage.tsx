// =============================================================================
// Admin Pillar III — Forensic HIPAA Audit Trail Explorer
// Replaces the 6-chip AuditTab with dynamic action & resource facets, actor &
// date-range filtering, slide-over JSON/IP inspector, and audited CSV/JSON export.
// =============================================================================

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Eye, ScrollText, Search } from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { fmtDateTime } from '../helpers.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type { AuditLog } from '../types.js';
import type { AuditFacets } from '../types/platform.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type AuditLogRow = AuditLog;

function formatJsonDetails(raw: string | null): string {
  if (!raw) return '{}';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function AuditExplorerPage() {
  const toast = useToast();
  const LIMIT = 25;

  const [actionFilter, setActionFilter] = useState('all');
  const [resourceFilter, setResourceFilter] = useState('all');
  const [actorFilter, setActorFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [offset, setOffset] = useState(0);
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);

  const facetsQ = useQuery({
    queryKey: ['admin', 'audit-log', 'facets'],
    queryFn: () => api.get<AuditFacets>('/admin/audit-log/facets'),
    staleTime: 60_000,
  });

  const auditQ = useQuery({
    queryKey: ['admin', 'audit-log', actionFilter, resourceFilter, actorFilter, searchFilter, fromDate, toDate, offset],
    queryFn: () => {
      const params = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
      if (actionFilter !== 'all') params.set('event_type', actionFilter);
      if (resourceFilter !== 'all') params.set('resource_type', resourceFilter);
      if (actorFilter.trim()) params.set('actor', actorFilter.trim());
      if (searchFilter.trim()) params.set('search', searchFilter.trim());
      if (fromDate) params.set('from', `${fromDate}T00:00:00Z`);
      if (toDate) params.set('to', `${toDate}T23:59:59Z`);
      return api.get<{ logs: AuditLogRow[]; total: number }>(`/admin/audit-log?${params}`);
    },
    staleTime: 20_000,
  });

  const exportMut = useMutation({
    mutationFn: (format: 'csv' | 'json') => {
      const params = new URLSearchParams({ format });
      if (actionFilter !== 'all') params.set('event_type', actionFilter);
      if (resourceFilter !== 'all') params.set('resource_type', resourceFilter);
      if (actorFilter.trim()) params.set('actor', actorFilter.trim());
      if (fromDate) params.set('from', `${fromDate}T00:00:00Z`);
      if (toDate) params.set('to', `${toDate}T23:59:59Z`);
      return api.get<{ filename: string; contentType: string; rowCount: number; content: string }>(
        `/admin/audit-log/export?${params}`,
      );
    },
    onSuccess: (res) => {
      const data = res.data;
      if (!data) return;
      const blob = new Blob([data.content], { type: data.contentType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${data.rowCount.toLocaleString()} audit events (${data.filename})`);
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Audit export failed')),
  });

  const facets = facetsQ.data?.data;
  const logs = auditQ.data?.data?.logs ?? [];
  const total = auditQ.data?.data?.total ?? 0;

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <ScrollText size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-xs font-bold text-bright truncate">Immutable HIPAA Audit Explorer</h2>
              <span className={`sig-chip text-[8.5px] shrink-0 ${facets?.isGlobalScope ? 'caution' : 'info'}`}>
                {facets?.isGlobalScope ? 'Global Scope' : `Org #${facets?.orgId ?? 'Scoped'}`}
              </span>
            </div>
            <p className="font-data text-[10.5px] text-dim tabular-nums truncate">
              {total.toLocaleString()} matching events · PHI-redacted aggregate details
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            disabled={exportMut.isPending}
            onClick={() => exportMut.mutate('csv')}
            className="h-7 px-2.5 text-[11px] gap-1"
          >
            <Download size={11} />
            <span>Export CSV</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={exportMut.isPending}
            onClick={() => exportMut.mutate('json')}
            className="h-7 px-2.5 text-[11px] gap-1"
          >
            <Download size={11} />
            <span>Export JSON</span>
          </Button>
        </div>
      </div>

      {/* Multi-Facet Forensic Filter Bar */}
      <div className="neo-surface p-2.5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        <Select value={actionFilter} onValueChange={(v) => { setActionFilter(v); setOffset(0); }}>
          <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="All actions" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actions</SelectItem>
            {(facets?.actions ?? []).map((a) => (
              <SelectItem key={a.action} value={a.action}>
                {a.action} ({a.count})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={resourceFilter} onValueChange={(v) => { setResourceFilter(v); setOffset(0); }}>
          <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="All resources" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All resources</SelectItem>
            {(facets?.resourceTypes ?? []).map((r) => (
              <SelectItem key={r.resourceType} value={r.resourceType}>
                {r.resourceType} ({r.count})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          value={actorFilter}
          onChange={(e) => { setActorFilter(e.target.value); setOffset(0); }}
          placeholder="Actor email or name..."
          className="h-7 text-xs"
        />

        <div className="relative">
          <Search size={11} className="absolute left-2 top-2 text-ghost" />
          <Input
            value={searchFilter}
            onChange={(e) => { setSearchFilter(e.target.value); setOffset(0); }}
            placeholder="Search details..."
            className="pl-6 h-7 text-xs"
          />
        </div>

        <Input
          type="date"
          value={fromDate}
          onChange={(e) => { setFromDate(e.target.value); setOffset(0); }}
          aria-label="From date"
          className="h-7 font-data text-xs"
        />

        <Input
          type="date"
          value={toDate}
          onChange={(e) => { setToDate(e.target.value); setOffset(0); }}
          aria-label="To date"
          className="h-7 font-data text-xs"
        />
      </div>

      {/* Forensic Ledger Table */}
      <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
        <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Resource</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Timestamp</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
            {auditQ.isLoading && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-xs text-ghost">
                  Loading audit ledger...
                </TableCell>
              </TableRow>
            )}
            {!auditQ.isLoading && auditQ.isError && (
              <TableRow>
                <TableCell colSpan={6} className="py-4">
                  <QueryError what="the audit log" onRetry={() => void auditQ.refetch()} />
                </TableCell>
              </TableRow>
            )}
            {!auditQ.isLoading && !auditQ.isError && logs.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-xs text-ghost">
                  No audit events match the active filters
                </TableCell>
              </TableRow>
            )}
            {!auditQ.isError &&
              logs.map((log) => {
                const actorName = log.user_first_name
                  ? `${log.user_first_name} ${log.user_last_name ?? ''}`.trim()
                  : log.user_email ?? 'System';
                return (
                  <TableRow
                    key={log.audit_id}
                    className="cursor-pointer hover:bg-[var(--bg-surface-hover)]/70"
                    onClick={() => setSelectedLog(log)}
                  >
                    <TableCell>
                      <span className="sig-chip info text-[9px] font-data">{log.event_type}</span>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-semibold text-bright">{actorName}</div>
                      {log.user_email && <div className="font-data text-[10px] text-ghost">{log.user_email}</div>}
                    </TableCell>
                    <TableCell className="font-data text-xs text-dim">
                      {log.target_type ?? '—'}
                      {log.target_id ? ` · ${log.target_id}` : ''}
                    </TableCell>
                    <TableCell className="font-data text-[11px] text-ghost">
                      {log.ip_address ?? '—'}
                    </TableCell>
                    <TableCell className="font-data text-[11px] text-ghost whitespace-nowrap tabular-nums">
                      {fmtDateTime(log.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs gap-1">
                        <Eye size={12} />
                        <span>Inspect</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {total > LIMIT && (
        <div className="flex items-center justify-between text-xs text-ghost shrink-0 pb-0.5">
          <span className="tabular-nums">
            {offset + 1}–{Math.min(offset + LIMIT, total)} of {total.toLocaleString()}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={offset + LIMIT >= total} onClick={() => setOffset(offset + LIMIT)}>
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Audit Event Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        eyebrow="Forensic Audit Record"
        title={selectedLog?.event_type ?? ''}
        subtitle={selectedLog ? `${selectedLog.user_email ?? 'System'} · ${fmtDateTime(selectedLog.created_at)}` : undefined}
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 neo-well p-3">
              <div>
                <div className="text-[10px] text-ghost">Audit ID</div>
                <div className="font-data text-bright break-all">{selectedLog.audit_id}</div>
              </div>
              <div>
                <div className="text-[10px] text-ghost">Source IP</div>
                <div className="font-data text-bright">{selectedLog.ip_address ?? '—'}</div>
              </div>
              <div>
                <div className="text-[10px] text-ghost">Resource Type</div>
                <div className="font-data text-bright">{selectedLog.target_type ?? '—'}</div>
              </div>
              <div>
                <div className="text-[10px] text-ghost">Resource ID</div>
                <div className="font-data text-bright break-all">{selectedLog.target_id ?? '—'}</div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-info">
                Sanitized JSON Payload
              </div>
              <pre className="neo-well p-3 font-data text-[11px] overflow-x-auto text-dim">
                {formatJsonDetails(selectedLog.description)}
              </pre>
            </div>
          </div>
        )}
      </InspectorDrawer>
    </div>
  );
}
