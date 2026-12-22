// =============================================================================
// Admin Pillar III — Platform & Release Readiness Info (GC-38 & GC-41)
// Renders the evidence-backed Global Completion Ledger alongside Known
// Limitations and Operator Guide references.
// =============================================================================

import { useState } from 'react';
import { AlertCircle, BookOpen, KanbanSquare } from 'lucide-react';
import { KNOWN_LIMITATIONS_SUMMARY } from '@medgnosis/shared';
import { RoadmapLedger } from './RoadmapLedger.js';

export function ReleaseInfoPage() {
  const [showLimitations, setShowLimitations] = useState(false);

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <KanbanSquare size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">
              Platform Info, Evidence Ledger &amp; Known Limitations
            </h2>
            <p className="text-[10.5px] text-dim truncate">
              Evidence-backed completion ledger (99 migrations, SQL-only measures, 0 high advisories) &amp; operator boundaries.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowLimitations((v) => !v)}
          className={`neo-btn py-1 px-2.5 text-[10.5px] shrink-0 ${showLimitations ? 'is-active' : ''}`}
        >
          <AlertCircle size={11} aria-hidden="true" />
          <span>{showLimitations ? 'View Evidence Ledger' : `Known Limitations (${KNOWN_LIMITATIONS_SUMMARY.length})`}</span>
        </button>
      </div>

      {showLimitations ? (
        <section className="neo-surface p-4 space-y-3 overflow-y-auto scrollbar-thin lg:flex-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <BookOpen size={13} className="text-info" aria-hidden="true" />
              <h3 className="text-xs font-bold text-bright">
                Known Limitations &amp; Operator Guide References
              </h3>
            </div>
            <span className="font-data text-[10px] text-ghost">
              Docs: docs/KNOWN-LIMITATIONS.md · docs/ADMIN-OPERATOR-GUIDE.md · docs/SQL-MEASURE-GOVERNANCE.md
            </span>
          </div>

          <div className="space-y-2">
            {KNOWN_LIMITATIONS_SUMMARY.map((item) => (
              <div key={item.area} className="neo-well p-3 space-y-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-bright">{item.area}</span>
                  <span className="sig-chip caution font-data text-[9.5px]">{item.workaroundOrGate}</span>
                </div>
                <p className="text-[11px] text-dim leading-snug">{item.posture}</p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <RoadmapLedger />
      )}
    </div>
  );
}
