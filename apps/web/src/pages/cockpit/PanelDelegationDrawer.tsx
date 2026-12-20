// =============================================================================
// Medgnosis × Aetheris — Tier 1 Care-Team Delegation Dock & To-Do Drawer (S)
// Clinician-first 3-column layout with ZERO raw FHIR JSON clutter:
//   Col 1: Grouped Care-Team Delegation Queue (PharmD / RN / Pre-Visit MD)
//   Col 2: Formatted Morning Huddle Clinical Action Brief (+ 1-click Copy)
//   Col 3: Workload Estimate, Standing-Order Guardrails & Clinical Yield
// =============================================================================

import { useState } from 'react';
import { CheckCircle2, ClipboardCopy, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import type {
  CockpitBatchProtocol,
  CockpitPanelCommandResponse,
} from '@medgnosis/shared';
import { useCockpitStore } from '../../stores/cockpit.js';
import { useDelegatePanelBatch } from '../../hooks/useCockpit.js';
import { useToast } from '../../stores/ui.js';

interface PanelDelegationDrawerProps {
  panel: CockpitPanelCommandResponse;
  huddleBrief: string;
  eventsAverted: number;
  projectedStars: number;
  totalEffortMinutes: number;
  harmsCleared: number;
}

export function PanelDelegationDrawer({
  panel,
  huddleBrief,
  eventsAverted,
  projectedStars,
  totalEffortMinutes,
  harmsCleared,
}: PanelDelegationDrawerProps) {
  const {
    stagedProtocols,
    toggleProtocol,
    stageAllProtocols,
    clearProtocols,
    drawerOpen,
    setDrawerOpen,
    toggleDrawerOpen,
  } = useCockpitStore();
  const delegateMut = useDelegatePanelBatch();
  const toast = useToast();
  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);

  const chosen: CockpitBatchProtocol[] = panel.batchProtocols.filter((p) =>
    stagedProtocols.includes(p.id),
  );
  const totalPatients = chosen.reduce((sum, p) => sum + p.patientCount, 0);

  const byRole = {
    PharmD: chosen.filter((p) => p.ownerRole === 'PharmD'),
    'RN Care Manager': chosen.filter((p) => p.ownerRole === 'RN Care Manager'),
    'Pre-Visit MD': chosen.filter((p) => p.ownerRole === 'Pre-Visit MD'),
  };

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(huddleBrief);
      toast.success('Morning Huddle Brief copied to clipboard');
    } catch {
      toast.info('Select and copy the brief from column 2');
    }
  };

  const handleDispatch = () => {
    if (stagedProtocols.length === 0) {
      toast.warning('Stage at least one standing-order protocol first');
      return;
    }
    delegateMut.mutate(stagedProtocols, {
      onSuccess: (resp) => {
        const msg =
          resp.data?.handoffSummary ??
          `Dispatched ${stagedProtocols.length} protocols across ${totalPatients} patients.`;
        setHandoffBanner(msg);
        toast.success('Care-team standing protocols dispatched');
      },
      onError: () => {
        toast.error('Failed to dispatch care-team protocols');
      },
    });
  };

  return (
    <>
      {/* Clinician-First Slide-Up Delegation Drawer (Zero Raw JSON) */}
      {drawerOpen && (
        <section
          className="staging-drawer space-y-3"
          aria-label="Care-Team To-Do and Delegation Inspector"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="beacon optimal pulse" aria-hidden="true" />
              <div>
                <div className="text-[9.5px] font-extrabold tracking-[0.09em] uppercase text-info">
                  Care-Team Delegation Queue · Automated Host EHR Sync
                </div>
                <h2 className="text-sm font-bold text-bright">
                  Population Action To-Do &amp; Morning Huddle Brief
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="fhir-silent-pill">
                <span className="beacon optimal" aria-hidden="true" />
                <span>Host EHR Connected · FHIR R4 Auto-Mapped</span>
              </span>
              <button type="button" onClick={handleCopyBrief} className="neo-btn">
                <ClipboardCopy size={12} aria-hidden="true" />
                <span>Copy Huddle Brief</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="neo-btn"
              >
                <X size={12} aria-hidden="true" />
                <span>Close</span>
                <span className="neo-kbd">Esc</span>
              </button>
            </div>
          </div>

          {handoffBanner && (
            <div className="neo-well p-2.5 border-emerald/40 flex items-center justify-between gap-2 text-xs text-emerald">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={14} className="flex-shrink-0" aria-hidden="true" />
                <span className="font-medium">{handoffBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setHandoffBanner(null)}
                className="text-dim hover:text-bright text-[11px]"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Col 1: Grouped Care-Team Delegation Queue */}
            <div className="neo-well p-3 flex flex-col gap-2 max-h-[300px] overflow-y-auto scrollbar-thin">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
                <span>Delegated Care-Team To-Do List</span>
                <span className="font-data text-info tabular-nums">{chosen.length} PROTOCOLS</span>
              </div>

              {chosen.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-dim">No standing protocols staged yet.</p>
                  <button
                    type="button"
                    onClick={() => stageAllProtocols(panel.batchProtocols.map((p) => p.id))}
                    className="neo-btn neo-btn-optimal"
                  >
                    ⚡ Stage Optimal Care-Team Bundle
                  </button>
                </div>
              ) : (
                Object.entries(byRole).map(([role, items]) =>
                  items.length === 0 ? null : (
                    <div key={role} className="space-y-1.5">
                      <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-info">
                        {role} ({items.reduce((s, x) => s + x.patientCount, 0)} pts)
                      </div>
                      {items.map((p) => (
                        <div
                          key={p.id}
                          className="neo-surface-sm px-2.5 py-2 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-bright leading-tight">
                              {p.title}
                            </p>
                            <p className="text-[10.5px] text-dim mt-0.5">
                              {p.standingOrderTag} ·{' '}
                              <span className="font-data tabular-nums text-emerald">
                                -{p.eventsAverted} events
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleProtocol(p.id)}
                            className="text-ghost hover:text-crimson p-1"
                            title="Remove from queue"
                            aria-label={`Remove ${p.title}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ),
                )
              )}
            </div>

            {/* Col 2: Formatted Morning Huddle Clinical Action Brief */}
            <div className="neo-well p-3 flex flex-col gap-2 max-h-[300px] overflow-y-auto scrollbar-thin">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
                <span>Morning Huddle Clinical Action Brief</span>
                <span className="text-emerald font-data">READY TO SHARE</span>
              </div>
              <pre className="whitespace-pre-wrap font-ui text-xs text-bright leading-relaxed bg-transparent border-0 p-0">
                {huddleBrief}
              </pre>
            </div>

            {/* Col 3: Safety Guardrails, Workload Estimate & Projected Yield */}
            <div className="neo-well p-3 flex flex-col justify-between gap-3 max-h-[300px] overflow-y-auto scrollbar-thin">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-dim">
                  <span>Safety Guardrails &amp; Clinical Yield</span>
                  <ShieldCheck size={13} className="text-emerald" aria-hidden="true" />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="neo-surface-sm p-2 text-center">
                    <div className="text-[9px] uppercase text-dim font-bold">Averted</div>
                    <div className="text-sm font-bold font-data text-emerald tabular-nums">
                      {eventsAverted.toFixed(1)}
                    </div>
                  </div>
                  <div className="neo-surface-sm p-2 text-center">
                    <div className="text-[9px] uppercase text-dim font-bold">Proj Stars</div>
                    <div className="text-sm font-bold font-data text-info tabular-nums">
                      {projectedStars.toFixed(1)}★
                    </div>
                  </div>
                  <div className="neo-surface-sm p-2 text-center">
                    <div className="text-[9px] uppercase text-dim font-bold">Effort</div>
                    <div className="text-sm font-bold font-data text-bright tabular-nums">
                      {totalEffortMinutes}m
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {(chosen.length > 0 ? chosen : panel.batchProtocols.slice(0, 2)).map((p) => (
                    <div
                      key={p.id}
                      className="text-[11px] text-dim bg-[var(--bg-well-deep)] rounded-lg px-2.5 py-1.5 border border-edge/25"
                    >
                      <span className="font-semibold text-bright">{p.ownerRole}:</span> {p.guardrail}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-edge/25">
                {chosen.length > 0 && (
                  <button type="button" onClick={clearProtocols} className="neo-btn">
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  disabled={delegateMut.isPending || chosen.length === 0}
                  onClick={handleDispatch}
                  className="neo-btn neo-btn-optimal"
                >
                  <Send size={12} aria-hidden="true" />
                  <span>
                    {delegateMut.isPending
                      ? 'Dispatching…'
                      : `Dispatch ${chosen.length} Protocol${chosen.length === 1 ? '' : 's'} (${totalPatients} pts)`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Persistent Bottom Care-Team Staging Dock (Fixed to Viewport Bottom) */}
      <footer className="staging-dock" aria-label="Care-Team Batch Action Dock">
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          <span className="fhir-silent-pill">
            <span className="beacon optimal" aria-hidden="true" />
            <span>Care-Team Queue</span>
          </span>
          <span className="text-xs text-dim tabular-nums">
            <strong className="text-bright font-data">{chosen.length}</strong> protocols staged ·{' '}
            <strong className="text-emerald font-data">-{eventsAverted.toFixed(1)}</strong> 10Y events ·{' '}
            <strong className="text-info font-data">{harmsCleared}</strong> harms cleared
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => stageAllProtocols(panel.batchProtocols.map((p) => p.id))}
            className="neo-btn"
          >
            ⚡ Apply Optimal Bundle
          </button>
          <button
            type="button"
            onClick={toggleDrawerOpen}
            className="neo-btn neo-btn-optimal"
          >
            <span>Inspect Delegation To-Do</span>
            <span className="neo-kbd">S</span>
          </button>
        </div>
      </footer>
    </>
  );
}
