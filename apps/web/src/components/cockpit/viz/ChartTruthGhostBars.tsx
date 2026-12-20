// =============================================================================
// Medgnosis × Aetheris — Chart Truth vs. Clinical Reality Ghost-Bar Component
// Paired Documented EHR % vs. Evidence-Inferred True % across chronic diseases.
// =============================================================================

import type { CockpitChartTruthRow } from '@medgnosis/shared';

interface ChartTruthGhostBarsProps {
  rows: CockpitChartTruthRow[];
  activeConditionId: string | null;
  onHoverCondition: (id: string | null) => void;
  onSelectCondition: (id: string) => void;
}

export function ChartTruthGhostBars({
  rows,
  activeConditionId,
  onHoverCondition,
  onSelectCondition,
}: ChartTruthGhostBarsProps) {
  return (
    <div className="space-y-2.5">
      {rows.map((row) => {
        const isActive = activeConditionId === row.id;
        const ghostGap = Math.max(0, row.inferredTruePct - row.documentedPct);
        return (
          <button
            key={row.id}
            type="button"
            onMouseEnter={() => onHoverCondition(row.id)}
            onMouseLeave={() => onHoverCondition(null)}
            onClick={() => onSelectCondition(row.id)}
            className={[
              'w-full text-left neo-well p-3 transition-all',
              isActive ? 'border-info/60 shadow-[0_0_18px_var(--sig-info-glow)]' : 'hover:border-edge/70',
            ].join(' ')}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`beacon ${row.tone}`} aria-hidden="true" />
                <span className="text-xs font-semibold text-bright truncate">{row.condition}</span>
                <span className="text-[10px] font-data text-ghost">{row.icd10}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={`sig-chip ${row.tone} tabular-nums`}>
                  +{row.unlistedCount} Unlisted
                </span>
                <span className="text-[10.5px] font-data text-emerald tabular-nums">
                  +{row.rafDelta.toFixed(2)} RAF
                </span>
              </div>
            </div>

            {/* Paired Documented + Ghost Unlisted Bar */}
            <div className="relative h-3 rounded-full bg-[var(--bg-well-deep)] overflow-hidden border border-edge/30">
              {/* Documented EHR bar */}
              <div
                className="absolute inset-y-0 left-0 bg-[var(--sig-info)] opacity-80"
                style={{ width: `${row.documentedPct}%` }}
              />
              {/* Unlisted Ghost evidence bar */}
              <div
                className="absolute inset-y-0 border-r border-[var(--sig-critical)]"
                style={{
                  left: `${row.documentedPct}%`,
                  width: `${ghostGap}%`,
                  background:
                    'repeating-linear-gradient(45deg, rgba(255,90,114,0.42), rgba(255,90,114,0.42) 5px, rgba(255,90,114,0.16) 5px, rgba(255,90,114,0.16) 10px)',
                }}
              />
            </div>

            <div className="flex items-center justify-between mt-1 text-[10.5px] font-data text-dim tabular-nums">
              <span>EHR Coded: {row.documentedPct}%</span>
              <span className="text-crimson font-semibold">
                Evidence-Inferred True: {row.inferredTruePct}% (Gap {ghostGap}%)
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
