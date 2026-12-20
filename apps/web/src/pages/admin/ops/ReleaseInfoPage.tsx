// =============================================================================
// Admin Pillar III — Platform & Release Readiness Info
// Relocates the static Roadmap checklist cleanly out of core operational Admin
// into a dedicated Platform Capability & Release Info reference screen.
// =============================================================================

import { KanbanSquare } from 'lucide-react';
import { RoadmapTab } from '../RoadmapTab.js';

export function ReleaseInfoPage() {
  return (
    <div className="space-y-3.5">
      <div className="neo-surface px-4 py-3 flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
          <KanbanSquare size={16} strokeWidth={1.7} />
        </div>
        <div>
          <h2 className="text-sm font-bold text-bright">Platform Info &amp; Delivery Readiness</h2>
          <p className="text-[11px] text-dim">
            Non-operational capability ledger and release milestones — intentionally separated from clinical and security controls.
          </p>
        </div>
      </div>

      <RoadmapTab />
    </div>
  );
}
