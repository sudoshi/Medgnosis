// =============================================================================
// Medgnosis × Aetheris — Dual-Ring Panel Coverage Radar SVG
// Outer Ring: General Prevention (USPSTF/ACIP) % coverage
// Inner Ring: Chronic Disease-Modifying Pillars % coverage
// =============================================================================

import type { CockpitCoverageSector } from '@medgnosis/shared';

interface PanelCoverageRadarSVGProps {
  sectors: CockpitCoverageSector[];
  hoveredSectorId: string | null;
  simulatedBoostPct?: number;
  starsValue: number;
  isSimulated?: boolean;
  onHoverSector: (id: string | null) => void;
}

function wedgePath(cx: number, cy: number, rIn: number, rOut: number, a0: number, a1: number): string {
  const gap = 0.048;
  const s = a0 + gap;
  const e = a1 - gap;
  const x1 = cx + rOut * Math.cos(s);
  const y1 = cy + rOut * Math.sin(s);
  const x2 = cx + rOut * Math.cos(e);
  const y2 = cy + rOut * Math.sin(e);
  const x3 = cx + rIn * Math.cos(e);
  const y3 = cy + rIn * Math.sin(e);
  const x4 = cx + rIn * Math.cos(s);
  const y4 = cy + rIn * Math.sin(s);
  const large = e - s > Math.PI ? 1 : 0;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOut} ${rOut} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rIn} ${rIn} 0 ${large} 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`;
}

function toneColor(pct: number): string {
  if (pct >= 75) return 'var(--sig-optimal)';
  if (pct >= 55) return 'var(--sig-caution)';
  return 'var(--sig-critical)';
}

export function PanelCoverageRadarSVG({
  sectors,
  hoveredSectorId,
  simulatedBoostPct = 0,
  starsValue,
  isSimulated = false,
  onHoverSector,
}: PanelCoverageRadarSVGProps) {
  const cx = 92;
  const cy = 92;
  const general = sectors.filter((s) => s.ring === 'general');
  const specific = sectors.filter((s) => s.ring === 'specific');

  const renderRing = (list: CockpitCoverageSector[], rBase: number, maxThickness: number) => {
    if (list.length === 0) return null;
    const step = (Math.PI * 2) / list.length;
    return list.map((sec, idx) => {
      const a0 = -Math.PI / 2 + idx * step;
      const a1 = a0 + step;
      const isHov = hoveredSectorId === sec.id;
      const rFull = rBase + maxThickness;
      const rActual = rBase + (sec.currentPct / 100) * maxThickness;
      const simPct = Math.min(98, sec.currentPct + (isSimulated ? simulatedBoostPct : 0));
      const rSim = rBase + (simPct / 100) * maxThickness;
      // A sector with no EDW measure is drawn as an empty, dashed wedge, never as 0% coverage.
      const noData = sec.source === 'no_data';
      const baseColor = toneColor(sec.currentPct);

      return (
        <g
          key={sec.id}
          style={{ cursor: 'pointer' }}
          onMouseEnter={() => onHoverSector(sec.id)}
          onMouseLeave={() => onHoverSector(null)}
        >
          <path
            d={wedgePath(cx, cy, rBase, rFull, a0, a1)}
            fill="var(--bg-well-deep)"
            stroke={isHov ? 'var(--sig-info)' : 'var(--border-subtle)'}
            strokeWidth={isHov ? 1.5 : 0.7}
            strokeDasharray={noData ? '2 2' : undefined}
          >
            {noData && <title>{`${sec.label}: no measure data`}</title>}
          </path>
          {!noData && isSimulated && simPct > sec.currentPct && (
            <path
              d={wedgePath(cx, cy, rActual, rSim, a0, a1)}
              fill="var(--sig-optimal)"
              fillOpacity={0.72}
            />
          )}
          {!noData && (
            <path
              d={wedgePath(cx, cy, rBase, rActual, a0, a1)}
              fill={baseColor}
              fillOpacity={isHov ? 0.92 : 0.65}
              stroke={baseColor}
              strokeWidth={0.7}
            />
          )}
        </g>
      );
    });
  };

  const starColor = isSimulated && starsValue >= 4.4 ? 'var(--sig-optimal)' : 'var(--sig-caution)';

  return (
    <svg
      viewBox="0 0 184 184"
      className="w-full max-w-[200px] mx-auto block"
      role="img"
      aria-label="Panel Dual-Ring Prevention and Chronic Pillar Coverage Radar"
    >
      <circle cx={cx} cy={cy} r={86} fill="var(--bg-well)" stroke="var(--border-subtle)" strokeWidth={1} />
      {renderRing(general, 58, 25)}
      {renderRing(specific, 30, 24)}
      <circle cx={cx} cy={cy} r={26} fill="var(--bg-surface)" stroke="var(--border-medium)" strokeWidth={1} />
      <text x={cx} y={cy - 2} textAnchor="middle" fill={starColor} fontFamily="var(--font-mono)" fontSize={14.5} fontWeight={800}>
        {starsValue.toFixed(1)}★
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={7.2} fontWeight={700}>
        CMS STARS
      </text>
    </svg>
  );
}
