// =============================================================================
// Admin Pillar III — Platform & Release Readiness Info
// Relocates the static Roadmap checklist cleanly out of core operational Admin
// into a dedicated Platform Capability & Release Info reference screen.
// =============================================================================

import { KanbanSquare } from 'lucide-react';
import { RoadmapLedger } from './RoadmapLedger.js';

export function ReleaseInfoPage() {
  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex items-center gap-2 shrink-0">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
          <KanbanSquare size={14} strokeWidth={1.7} />
        </div>
        <div className="min-w-0">
          <h2 className="text-xs font-bold text-bright truncate">Platform Info &amp; Delivery Readiness</h2>
          <p className="text-[10.5px] text-dim truncate">
            Non-operational capability ledger and release milestones — intentionally separated from clinical and security controls.
          </p>
        </div>
      </div>

      <RoadmapLedger />
    </div>
  );
}
