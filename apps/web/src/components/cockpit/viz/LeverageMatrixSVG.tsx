// =============================================================================
// Medgnosis × Aetheris — Actionable Clinical Leverage Matrix SVG
// 2D Scatter: Modifiable Guideline Leverage (X) × Deterioration Velocity (Y)
// Zero-click hover previews patient & illuminates crosshair; 1-click drills down.
// =============================================================================

import { useEffect, useRef, useState } from 'react';
import type { CockpitLeverageNode } from '@medgnosis/shared';

interface LeverageMatrixSVGProps {
  nodes: CockpitLeverageNode[];
  matchingIds: Set<string>;
  hoveredId: string | null;
  clearedHarmIds: Set<string>;
  onHoverNode: (patientId: string | null) => void;
  onSelectNode: (patientId: string) => void;
}

export function LeverageMatrixSVG({
  nodes,
  matchingIds,
  hoveredId,
  clearedHarmIds,
  onHoverNode,
  onSelectNode,
}: LeverageMatrixSVGProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState<{ width: number; height: number }>({ width: 640, height: 380 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 120 && rect.height > 120) {
        setDims({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = 640;
  const aspectH = Math.round(W * (dims.height / Math.max(120, dims.width)));
  const H = Math.max(290, Math.min(620, aspectH));
  const padL = 44;
  const padR = 20;
  const padT = 16;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (val: number) => padL + (Math.max(4, Math.min(96, val)) / 100) * plotW;
  const yOf = (val: number) => padT + ((100 - Math.max(4, Math.min(96, val))) / 100) * plotH;
  const midX = xOf(50);
  const midY = yOf(50);

  const hoveredNode = nodes.find((n) => n.patientId === hoveredId);

  // Sort so hovered & archetypes render cleanly on top
  const sorted = [...nodes].sort((a, b) => {
    const rank = (n: CockpitLeverageNode) =>
      n.patientId === hoveredId ? 100 : n.isArchetype ? 25 : matchingIds.has(n.patientId) ? 10 : 0;
    return rank(a) - rank(b);
  });

  return (
    <div ref={containerRef} className="w-full h-full min-h-[290px]">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Actionable Clinical Leverage Matrix"
      >
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          rx={8}
          fill="var(--bg-well-deep)"
          stroke="var(--border-subtle)"
          strokeWidth={1}
        />

        {/* Quadrant envelopes */}
        <rect x={midX} y={padT} width={padL + plotW - midX} height={midY - padT} fill="var(--sig-critical)" fillOpacity={0.065} />
        <rect x={midX} y={midY} width={padL + plotW - midX} height={padT + plotH - midY} fill="var(--sig-info)" fillOpacity={0.045} />
        <rect x={padL} y={padT} width={midX - padL} height={midY - padT} fill="var(--sig-violet)" fillOpacity={0.035} />
        <rect x={padL} y={midY} width={midX - padL} height={padT + plotH - midY} fill="var(--sig-optimal)" fillOpacity={0.025} />

        {/* Quadrant labels */}
        <text x={midX + 8} y={padT + 14} textAnchor="start" fill="var(--sig-critical)" fontFamily="var(--font-mono)" fontSize={8.6} fontWeight={750}>
          Q1 · IMMEDIATE ACTION
        </text>
        <text x={padL + plotW - 8} y={padT + plotH - 7} textAnchor="end" fill="var(--sig-info)" fontFamily="var(--font-mono)" fontSize={8.4} fontWeight={700}>
          Q4 · BATCH STANDING ORDERS (RN / PHARMD)
        </text>
        <text x={padL + 8} y={padT + 14} textAnchor="start" fill="var(--sig-violet)" fontFamily="var(--font-mono)" fontSize={8.4} fontWeight={700}>
          Q2 · COMPLEX / SPECIALTY CO-MGT
        </text>
        <text x={padL + 8} y={padT + plotH - 7} textAnchor="start" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={8.4} fontWeight={650}>
          Q3 · STABLE RECALL
        </text>

        {/* Gridlines */}
        {[25, 50, 75].map((t) => (
          <g key={t}>
            <line
              x1={xOf(t)}
              y1={padT}
              x2={xOf(t)}
              y2={padT + plotH}
              stroke="var(--chart-grid)"
              strokeWidth={t === 50 ? 1.2 : 0.8}
              strokeDasharray={t === 50 ? '4 3' : undefined}
            />
            <line
              x1={padL}
              y1={yOf(t)}
              x2={padL + plotW}
              y2={yOf(t)}
              stroke="var(--chart-grid)"
              strokeWidth={t === 50 ? 1.2 : 0.8}
              strokeDasharray={t === 50 ? '4 3' : undefined}
            />
          </g>
        ))}

        {/* Hover reticle */}
        {hoveredNode && (
          <g>
            <line
              x1={xOf(hoveredNode.modifiableScore)}
              y1={padT}
              x2={xOf(hoveredNode.modifiableScore)}
              y2={padT + plotH}
              stroke="var(--sig-info)"
              strokeWidth={0.9}
              strokeDasharray="2.5 2.5"
              opacity={0.65}
            />
            <line
              x1={padL}
              y1={yOf(hoveredNode.velocityScore)}
              x2={padL + plotW}
              y2={yOf(hoveredNode.velocityScore)}
              stroke="var(--sig-info)"
              strokeWidth={0.9}
              strokeDasharray="2.5 2.5"
              opacity={0.65}
            />
          </g>
        )}

        {/* Patient Nodes */}
        {sorted.map((n, idx) => {
          // Slight deterministic jitter when multiple points share coordinates
          const cx = xOf(n.modifiableScore + ((idx % 3) - 1) * 1.1);
          const cy = yOf(n.velocityScore + (((idx + 1) % 3) - 1) * 1.1);
          const isMatch = matchingIds.has(n.patientId);
          const isHov = n.patientId === hoveredId;
          const allCleared =
            n.harmClusterIds.length > 0 && n.harmClusterIds.every((h) => clearedHarmIds.has(h));

          const fill = allCleared
            ? 'var(--sig-optimal)'
            : n.safetyHazardCount > 0
              ? 'var(--sig-critical)'
              : n.leverageScore >= 70
                ? 'var(--sig-caution)'
                : n.leverageScore >= 45
                  ? 'var(--sig-info)'
                  : 'var(--sig-nominal)';

          const baseR = n.isArchetype ? 6.5 : n.leverageScore >= 70 ? 5.0 : 4.0;
          const r = isHov ? baseR + 2.2 : baseR;
          const shortLast = n.name.split(' ').slice(-1)[0] ?? n.name;
          const labelLeft = cx > midX + 50;

          return (
            <g
              key={n.patientId}
              style={{ cursor: 'pointer', opacity: isMatch ? 1 : 0.16, transition: 'opacity 150ms ease' }}
              onMouseEnter={() => onHoverNode(n.patientId)}
              onMouseLeave={() => onHoverNode(null)}
              onClick={() => onSelectNode(n.patientId)}
            >
              {n.isArchetype && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 4.2}
                  fill="none"
                  stroke={n.cadence === 'today' ? 'var(--sig-info)' : 'var(--sig-critical)'}
                  strokeWidth={isHov ? 1.8 : 1.1}
                  strokeDasharray={n.cadence === 'today' ? undefined : '2.5 2'}
                  opacity={0.88}
                />
              )}
              {isHov && <circle cx={cx} cy={cy} r={r + 7.5} fill={fill} opacity={0.18} />}
              <circle cx={cx} cy={cy} r={r} fill={fill} stroke="var(--bg-well-deep)" strokeWidth={1.2} />
              {(n.isArchetype || isHov) && isMatch && (
                <text
                  x={labelLeft ? cx - 14 : cx + 14}
                  y={cy + 3.2}
                  textAnchor={labelLeft ? 'end' : 'start'}
                  fill="var(--text-primary)"
                  stroke="var(--bg-well-deep)"
                  strokeWidth={3.2}
                  paintOrder="stroke"
                  fontFamily="var(--font-mono)"
                  fontSize={9.2}
                  fontWeight={750}
                >
                  {shortLast} ({n.ageSex})
                </text>
              )}
            </g>
          );
        })}

        {/* Axis labels */}
        <text x={padL + plotW / 2} y={H - 8} textAnchor="middle" fill="var(--text-secondary)" fontFamily="var(--font-mono)" fontSize={9.4} fontWeight={700}>
          MODIFIABLE GUIDELINE LEVERAGE (EVENTS AVERTED) →
        </text>
        <text
          x={13}
          y={padT + plotH / 2}
          textAnchor="middle"
          fill="var(--text-secondary)"
          fontFamily="var(--font-mono)"
          fontSize={9.4}
          fontWeight={700}
          transform={`rotate(-90 13 ${padT + plotH / 2})`}
        >
          DETERIORATION VELOCITY →
        </text>
        <text x={padL} y={H - 20} textAnchor="start" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={8.2}>
          0
        </text>
        <text x={padL + plotW} y={H - 20} textAnchor="end" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={8.2}>
          100
        </text>
      </svg>
    </div>
  );
}
