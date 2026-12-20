// =============================================================================
// Medgnosis × Aetheris — Actionable Clinical Leverage Matrix SVG
// 2D Scatter: Modifiable Guideline Leverage (X) × Deterioration Velocity (Y)
// Zero-overlap monotonic label relaxation, crisp pill callouts, live hover
// crosshair reticle, and 1-click drill-down into Tier 2 Organ Cockpit.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CockpitLeverageNode } from '@medgnosis/shared';

interface LeverageMatrixSVGProps {
  nodes: CockpitLeverageNode[];
  matchingIds: Set<string>;
  hoveredId: string | null;
  clearedHarmIds: Set<string>;
  onHoverNode: (patientId: string | null) => void;
  onSelectNode: (patientId: string) => void;
}

interface PositionedNode {
  node: CockpitLeverageNode;
  cx: number;
  cy: number;
  r: number;
  fill: string;
  isMatch: boolean;
  isHov: boolean;
}

interface RelaxedLabel {
  patientId: string;
  text: string;
  anchorX: number;
  anchorY: number;
  nodeX: number;
  nodeY: number;
  nodeR: number;
  alignLeft: boolean; // true = pill sits to the LEFT of dot (text-anchor end)
  pillW: number;
  fill: string;
  isHov: boolean;
}

function relaxVerticalLabels(
  items: RelaxedLabel[],
  topBound: number,
  botBound: number,
  minGap: number,
): RelaxedLabel[] {
  if (items.length === 0) return items;
  const sorted = [...items].sort((a, b) => a.anchorY - b.anchorY);
  for (const item of sorted) {
    item.anchorY = Math.max(topBound, Math.min(botBound, item.anchorY));
  }
  // Forward pass: push down colliding labels
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].anchorY < sorted[i - 1].anchorY + minGap) {
      sorted[i].anchorY = sorted[i - 1].anchorY + minGap;
    }
  }
  // Backward pass: if bottom overflows, push chain cleanly upward
  if (sorted[sorted.length - 1].anchorY > botBound) {
    sorted[sorted.length - 1].anchorY = botBound;
    for (let i = sorted.length - 2; i >= 0; i -= 1) {
      if (sorted[i].anchorY > sorted[i + 1].anchorY - minGap) {
        sorted[i].anchorY = sorted[i + 1].anchorY - minGap;
      }
    }
  }
  // Final top clamp
  if (sorted[0].anchorY < topBound) {
    sorted[0].anchorY = topBound;
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].anchorY < sorted[i - 1].anchorY + minGap) {
        sorted[i].anchorY = sorted[i - 1].anchorY + minGap;
      }
    }
  }
  return sorted;
}

function nodeColor(
  n: CockpitLeverageNode,
  clearedHarmIds: Set<string>,
): string {
  const allCleared =
    n.harmClusterIds.length > 0 && n.harmClusterIds.every((h) => clearedHarmIds.has(h));
  if (allCleared) return 'var(--sig-optimal)';
  if (n.safetyHazardCount > 0) return 'var(--sig-critical)';
  if (n.tier === 'urgent' || (n.modifiableScore >= 50 && n.velocityScore >= 50)) {
    return 'var(--sig-caution)';
  }
  if (n.tier === 'batch' || n.modifiableScore >= 50) return 'var(--sig-info)';
  if (n.tier === 'complex' || n.velocityScore >= 50) return 'var(--sig-violet)';
  return 'var(--sig-nominal)';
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
  const [aspectBucket, setAspectBucket] = useState<{ w: number; h: number }>({
    w: 640,
    h: 410,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastKey = '';
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 160 || rect.height < 160) return;
      // Quantize to 12px buckets to prevent ResizeObserver feedback thrashing
      const bw = Math.round(rect.width / 12) * 12;
      const bh = Math.round(rect.height / 12) * 12;
      const key = `${bw}x${bh}`;
      if (key === lastKey) return;
      lastKey = key;
      const W = 640;
      const computedH = Math.max(290, Math.min(460, Math.round(W * (bh / bw))));
      setAspectBucket({ w: W, h: computedH });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = aspectBucket.w;
  const H = aspectBucket.h;
  const padL = 48;
  const padR = 20;
  const padT = 16;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // Keep points cleanly inside margins (5..95) so circles never clip walls or quadrant captions
  const xOf = (val: number) => padL + (Math.max(5, Math.min(95, val)) / 100) * plotW;
  const yOf = (val: number) => padT + ((100 - Math.max(6, Math.min(94, val))) / 100) * plotH;
  const midX = xOf(50);
  const midY = yOf(50);

  // Position nodes + run collision-free label relaxation
  const { positioned, labels, hoveredPositioned } = useMemo(() => {
    const xAt = (val: number) => padL + (Math.max(5, Math.min(95, val)) / 100) * plotW;
    const yAt = (val: number) => padT + ((100 - Math.max(6, Math.min(94, val))) / 100) * plotH;

    const sorted = [...nodes].sort((a, b) => {
      const rank = (n: CockpitLeverageNode) =>
        n.patientId === hoveredId
          ? 100
          : n.isArchetype
            ? 25
            : matchingIds.has(n.patientId)
              ? 10
              : 0;
      return rank(a) - rank(b);
    });

    const pos: PositionedNode[] = sorted.map((n) => {
      const isMatch = matchingIds.has(n.patientId);
      const isHov = n.patientId === hoveredId;
      const fill = nodeColor(n, clearedHarmIds);
      const baseR = n.isArchetype ? 6.4 : n.safetyHazardCount > 0 ? 5.2 : n.tier === 'urgent' ? 4.8 : 4.1;
      return {
        node: n,
        cx: xAt(n.modifiableScore),
        cy: yAt(n.velocityScore),
        r: isHov ? baseR + 2.0 : baseR,
        fill,
        isMatch,
        isHov,
      };
    });

    const leftSide: RelaxedLabel[] = [];
    const rightSide: RelaxedLabel[] = [];

    for (const p of pos) {
      const shouldLabel = p.isMatch && (p.node.isArchetype || p.isHov);
      if (!shouldLabel) continue;
      const parts = p.node.name.trim().split(/\s+/);
      const last = parts[parts.length - 1] ?? p.node.name;
      const text = `${last} (${p.node.ageSex})`;
      const pillW = Math.max(78, text.length * 6.0 + 14);
      const alignLeft = p.cx > midX + 20 || p.cx + 18 + pillW > padL + plotW - 6;
      const anchorX = alignLeft ? p.cx - 17 : p.cx + 17;

      const entry: RelaxedLabel = {
        patientId: p.node.patientId,
        text,
        anchorX,
        anchorY: p.cy,
        nodeX: p.cx,
        nodeY: p.cy,
        nodeR: p.r,
        alignLeft,
        pillW,
        fill: p.fill,
        isHov: p.isHov,
      };
      if (alignLeft) leftSide.push(entry);
      else rightSide.push(entry);
    }

    const topBound = padT + 30; // strictly below top quadrant headers
    const botBound = padT + plotH - 24; // strictly above bottom quadrant captions
    const relaxed = [
      ...relaxVerticalLabels(leftSide, topBound, botBound, 22),
      ...relaxVerticalLabels(rightSide, topBound, botBound, 22),
    ];

    const hovPos = pos.find((p) => p.isHov) ?? null;
    return { positioned: pos, labels: relaxed, hoveredPositioned: hovPos };
  }, [nodes, matchingIds, hoveredId, clearedHarmIds, padL, padT, plotW, plotH, midX]);

  return (
    <div ref={containerRef} className="w-full h-full min-h-[260px] flex items-stretch">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-full block select-none"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Actionable Clinical Leverage Matrix"
      >
        <defs>
          <clipPath id="leverage-plot-clip">
            <rect x={padL} y={padT} width={plotW} height={plotH} rx={9} />
          </clipPath>
        </defs>

        {/* Recessed Plot Container */}
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          rx={9}
          fill="var(--bg-well-deep)"
          stroke="var(--border-subtle)"
          strokeWidth={1}
        />

        {/* Ambient Quadrant Envelopes (clipped neatly to rounded frame) */}
        <g clipPath="url(#leverage-plot-clip)">
          <rect
            x={midX}
            y={padT}
            width={padL + plotW - midX}
            height={midY - padT}
            fill="var(--sig-critical)"
            fillOpacity={0.075}
          />
          <rect
            x={midX}
            y={midY}
            width={padL + plotW - midX}
            height={padT + plotH - midY}
            fill="var(--sig-info)"
            fillOpacity={0.048}
          />
          <rect
            x={padL}
            y={padT}
            width={midX - padL}
            height={midY - padT}
            fill="var(--sig-violet)"
            fillOpacity={0.04}
          />
          <rect
            x={padL}
            y={midY}
            width={midX - padL}
            height={padT + plotH - midY}
            fill="var(--sig-optimal)"
            fillOpacity={0.028}
          />
        </g>

        {/* Precision Gridlines (25 / 50 / 75) */}
        {[25, 50, 75].map((t) => (
          <g key={t}>
            <line
              x1={xOf(t)}
              y1={padT}
              x2={xOf(t)}
              y2={padT + plotH}
              stroke={t === 50 ? 'var(--chart-axis)' : 'var(--chart-grid)'}
              strokeWidth={t === 50 ? 1.15 : 0.8}
              strokeDasharray={t === 50 ? '4 3' : undefined}
            />
            <line
              x1={padL}
              y1={yOf(t)}
              x2={padL + plotW}
              y2={yOf(t)}
              stroke={t === 50 ? 'var(--chart-axis)' : 'var(--chart-grid)'}
              strokeWidth={t === 50 ? 1.15 : 0.8}
              strokeDasharray={t === 50 ? '4 3' : undefined}
            />
          </g>
        ))}

        {/* Quadrant Headers (Guaranteed clear of all relaxed labels & dots) */}
        <text
          x={midX + 10}
          y={padT + 15}
          textAnchor="start"
          fill="var(--sig-critical)"
          fontFamily="var(--font-mono)"
          fontSize={8.8}
          fontWeight={750}
          letterSpacing="0.03em"
        >
          Q1 · IMMEDIATE ACTION
        </text>
        <text
          x={padL + 10}
          y={padT + 15}
          textAnchor="start"
          fill="var(--sig-violet)"
          fontFamily="var(--font-mono)"
          fontSize={8.5}
          fontWeight={700}
          letterSpacing="0.02em"
        >
          Q2 · COMPLEX / SPECIALTY CO-MGT
        </text>
        <text
          x={padL + 10}
          y={padT + plotH - 8}
          textAnchor="start"
          fill="var(--text-muted)"
          fontFamily="var(--font-mono)"
          fontSize={8.4}
          fontWeight={650}
          letterSpacing="0.02em"
        >
          Q3 · STABLE RECALL
        </text>
        <text
          x={padL + plotW - 10}
          y={padT + plotH - 8}
          textAnchor="end"
          fill="var(--sig-info)"
          fontFamily="var(--font-mono)"
          fontSize={8.5}
          fontWeight={700}
          letterSpacing="0.02em"
        >
          Q4 · BATCH STANDING ORDERS (RN / PHARMD)
        </text>

        {/* Live Crosshair Reticle for Active / Hovered Patient */}
        {hoveredPositioned && (
          <g pointerEvents="none">
            <line
              x1={hoveredPositioned.cx}
              y1={padT}
              x2={hoveredPositioned.cx}
              y2={padT + plotH}
              stroke="var(--sig-info)"
              strokeWidth={0.95}
              strokeDasharray="2.5 2.5"
              opacity={0.62}
            />
            <line
              x1={padL}
              y1={hoveredPositioned.cy}
              x2={padL + plotW}
              y2={hoveredPositioned.cy}
              stroke="var(--sig-info)"
              strokeWidth={0.95}
              strokeDasharray="2.5 2.5"
              opacity={0.62}
            />
          </g>
        )}

        {/* Patient Scatter Dots */}
        {positioned.map((p) => {
          const { node: n, cx, cy, r, fill, isMatch, isHov } = p;
          return (
            <g
              key={n.patientId}
              style={{
                cursor: 'pointer',
                opacity: isMatch ? 1 : 0.14,
                transition: 'opacity 150ms ease',
              }}
              onMouseEnter={() => onHoverNode(n.patientId)}
              onClick={() => onSelectNode(n.patientId)}
            >
              {/* Generous invisible hit area for effortless zero-click hover */}
              <circle cx={cx} cy={cy} r={Math.max(12, r + 6)} fill="transparent" />

              {n.isArchetype && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 4.3}
                  fill="none"
                  stroke={n.cadence === 'today' ? 'var(--sig-info)' : 'var(--sig-critical)'}
                  strokeWidth={isHov ? 1.85 : 1.15}
                  strokeDasharray={n.cadence === 'today' ? undefined : '2.5 2'}
                  opacity={0.9}
                />
              )}
              {isHov && (
                <circle cx={cx} cy={cy} r={r + 8.5} fill={fill} opacity={0.18} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={fill}
                stroke="var(--bg-well-deep)"
                strokeWidth={1.3}
              />
            </g>
          );
        })}

        {/* Collision-Free Pill Callout Labels + Leader Lines (Rendered on Top Layer) */}
        {labels.map((lbl) => {
          const pillH = 16;
          const pillX = lbl.alignLeft ? lbl.anchorX - lbl.pillW : lbl.anchorX;
          const pillY = lbl.anchorY - pillH / 2;
          const edgeX = lbl.alignLeft ? lbl.anchorX : lbl.anchorX;
          const startX = lbl.alignLeft
            ? lbl.nodeX - (lbl.nodeR + 4.5)
            : lbl.nodeX + (lbl.nodeR + 4.5);

          return (
            <g
              key={`lbl-${lbl.patientId}`}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => onHoverNode(lbl.patientId)}
              onClick={() => onSelectNode(lbl.patientId)}
            >
              <line
                x1={startX}
                y1={lbl.nodeY}
                x2={edgeX}
                y2={lbl.anchorY}
                stroke={lbl.isHov ? 'var(--sig-info)' : lbl.fill}
                strokeWidth={lbl.isHov ? 1.15 : 0.85}
                opacity={lbl.isHov ? 0.9 : 0.55}
              />
              <rect
                x={pillX}
                y={pillY}
                width={lbl.pillW}
                height={pillH}
                rx={4.5}
                fill="var(--bg-surface)"
                fillOpacity={0.92}
                stroke={lbl.isHov ? 'var(--sig-info)' : 'var(--border-medium)'}
                strokeWidth={lbl.isHov ? 1.15 : 0.75}
              />
              <text
                x={lbl.alignLeft ? pillX + lbl.pillW - 6 : pillX + 6}
                y={lbl.anchorY + 3.2}
                textAnchor={lbl.alignLeft ? 'end' : 'start'}
                fill="var(--text-primary)"
                fontFamily="var(--font-mono)"
                fontSize={9.0}
                fontWeight={lbl.isHov ? 800 : 700}
              >
                {lbl.text}
              </text>
            </g>
          );
        })}

        {/* Numeric Axis Ticks */}
        {[0, 25, 50, 75, 100].map((t) => (
          <text
            key={`xt-${t}`}
            x={padL + (t / 100) * plotW}
            y={padT + plotH + 13}
            textAnchor={t === 0 ? 'start' : t === 100 ? 'end' : 'middle'}
            fill="var(--text-muted)"
            fontFamily="var(--font-mono)"
            fontSize={8.4}
          >
            {t}
          </text>
        ))}
        {[25, 50, 75, 100].map((t) => (
          <text
            key={`yt-${t}`}
            x={padL - 7}
            y={padT + ((100 - t) / 100) * plotH + 3}
            textAnchor="end"
            fill="var(--text-muted)"
            fontFamily="var(--font-mono)"
            fontSize={8.2}
          >
            {t}
          </text>
        ))}

        {/* Axis Titles */}
        <text
          x={padL + plotW / 2}
          y={H - 8}
          textAnchor="middle"
          fill="var(--text-secondary)"
          fontFamily="var(--font-mono)"
          fontSize={9.2}
          fontWeight={700}
          letterSpacing="0.04em"
        >
          MODIFIABLE GUIDELINE LEVERAGE (EVENTS AVERTED) →
        </text>
        <text
          x={13}
          y={padT + plotH / 2}
          textAnchor="middle"
          fill="var(--text-secondary)"
          fontFamily="var(--font-mono)"
          fontSize={9.2}
          fontWeight={700}
          letterSpacing="0.04em"
          transform={`rotate(-90 13 ${padT + plotH / 2})`}
        >
          DETERIORATION VELOCITY →
        </text>
      </svg>
    </div>
  );
}
