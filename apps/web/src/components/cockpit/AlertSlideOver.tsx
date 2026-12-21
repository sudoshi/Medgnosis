// =============================================================================
// Medgnosis × Aetheris — Non-Interruptive Clinical Alerts Slide-Over
// Surfaces live WebSocket/API clinical alerts from the top-bar bell without
// breaking clinical focus; links directly to patient charts or full /alerts.
// =============================================================================

import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, ExternalLink, X, AlertTriangle, Info } from 'lucide-react';
import { api, apiErrorMessage } from '../../services/api.js';
import { useToast } from '../../stores/ui.js';
import { relativeTime } from '../../utils/time.js';
import { useCockpitStore } from '../../stores/cockpit.js';
import { QueryError } from '../QueryError.js';

interface AlertItem {
  id: string;
  patient_id: number | null;
  alert_type: string;
  severity: string;
  title: string;
  body: string | null;
  acknowledged_at: string | null;
  created_at: string;
}

function toneForSeverity(severity: string): 'critical' | 'caution' | 'info' {
  const s = severity.toLowerCase();
  if (s === 'critical') return 'critical';
  if (s === 'high' || s === 'medium') return 'caution';
  return 'info';
}

export function AlertSlideOver() {
  const open = useCockpitStore((s) => s.alertDrawerOpen);
  const setOpen = useCockpitStore((s) => s.setAlertDrawerOpen);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['alerts', 'slide-over'],
    queryFn: () => api.get<AlertItem[]>('/alerts?acknowledged=false&per_page=15'),
    enabled: open,
    staleTime: 15_000,
  });

  const acknowledge = useMutation({
    mutationFn: (id: string) => api.post(`/alerts/${id}/acknowledge`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to acknowledge alert')),
  });

  if (!open) return null;

  const alerts = (data?.data ?? []) as AlertItem[];

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Clinical Alerts">
      <div
        className="fixed inset-0 overlay-backdrop"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col neo-surface rounded-none border-l border-edge/50">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-edge/35">
          <div className="flex items-center gap-2">
            <span className="beacon critical pulse" aria-hidden="true" />
            <Bell size={15} className="text-bright" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-bright">Active Clinical Alerts</h2>
            <span className="rail-badge critical">{alerts.length}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/alerts"
              onClick={() => setOpen(false)}
              className="neo-btn text-[11px]"
            >
              <span>All Alerts</span>
              <ExternalLink size={11} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="neo-btn px-2 py-1"
              aria-label="Close alerts drawer"
            >
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 scrollbar-thin">
          {isError && <QueryError what="clinical alerts" onRetry={() => void refetch()} />}
          {isLoading && (
            <div className="space-y-2">
              <div className="skeleton h-16 w-full" />
              <div className="skeleton h-16 w-full" />
              <div className="skeleton h-16 w-full" />
            </div>
          )}
          {!isLoading && !isError && alerts.length === 0 && (
            <div className="neo-well p-6 text-center">
              <CheckCircle2 size={24} className="mx-auto mb-2 text-emerald" aria-hidden="true" />
              <p className="text-xs font-semibold text-bright">All clinical alerts acknowledged</p>
              <p className="text-[11px] text-dim mt-1">Real-time surveillance continues in the background.</p>
            </div>
          )}
          {alerts.map((alert) => {
            const tone = toneForSeverity(alert.severity);
            return (
              <div key={alert.id} className="neo-well p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {tone === 'critical' ? (
                      <AlertTriangle size={13} className="text-crimson flex-shrink-0" aria-hidden="true" />
                    ) : (
                      <Info size={13} className="text-info flex-shrink-0" aria-hidden="true" />
                    )}
                    <span className={`sig-chip ${tone}`}>{alert.severity}</span>
                    <span className="text-[10.5px] font-data text-ghost tabular-nums">
                      {relativeTime(alert.created_at)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={acknowledge.isPending}
                    onClick={() => acknowledge.mutate(alert.id)}
                    className="neo-btn px-2 py-0.5 text-[10px]"
                    title="Acknowledge alert"
                  >
                    Ack
                  </button>
                </div>
                <p className="text-xs font-semibold text-bright leading-snug">{alert.title}</p>
                {alert.body && (
                  <p className="text-[11px] text-dim leading-snug line-clamp-2">{alert.body}</p>
                )}
                {alert.patient_id != null && (
                  <div className="pt-1">
                    <Link
                      to={`/patients/${alert.patient_id}`}
                      onClick={() => setOpen(false)}
                      className="text-[11px] font-medium text-teal hover:underline"
                    >
                      Open Patient Cockpit →
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
