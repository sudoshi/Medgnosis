// =============================================================================
// Medgnosis × Aetheris — Precision Patient-Tier SVG Visualizations
// 1. MicroSparklineSVG          (30m trajectory + reference corridor + What-If)
// 2. AggregatedOrganChartSVG    (Hover-morphed normalized Z_ref overlay)
// 3. KdigoMatrixSVG             (5x3 KDIGO 2024 G/A heat matrix + migration)
// 4. PreventGaugeSVG            (CKM 30Y/10Y risk-estimate dual-arc gauge)
// 5. PreventionRadarSVG         (Dual-ring General + Specific prevention radar)
// 6. LongitudinalVitalsChartSVG (BP + Weight + BMI with full 4-digit years)
// =============================================================================

import { CKM_RISK_LABEL, type CockpitCkmRisk } from '@medgnosis/shared';
import type {
  CockpitAnalyteSeries,
  CockpitOrganPanel,
  CockpitPreventionItem,
  CockpitVitalPoint,
} from '@medgnosis/shared';

const SERIES_COLORS = [
  'var(--sig-critical)',
  'var(--sig-info)',
  'var(--sig-caution)',
  'var(--sig-violet)',
  'var(--sig-optimal)',
  '#fb923c',
  '#34d399',
  '#60a5fa',
];

export function formatAnalyteValue(key: string, v: number): string {
  if (key === 'scr' || key === 'ft4') return v.toFixed(2);
  if (
    ['tbili', 'alb', 'tprot', 'hba1c', 'hgb', 'hct', 'rdw', 'k', 'ca', 'uric', 'hscrp', 'wbc', 'tsh'].includes(
      key,
    )
  ) {
    return v.toFixed(1);
  }
  return String(Math.round(v));
}

function approxZRef(analyte: CockpitAnalyteSeries, val: number): number {
  const mid = (analyte.refLow + analyte.refHigh) / 2;
  const half = Math.max(0.01, (analyte.refHigh - analyte.refLow) / 2);
  return Math.max(-2.5, Math.min(2.5, (val - mid) / half));
}

// ─── 1. Individual Analyte Micro-Sparkline ───────────────────────────────────

export function MicroSparklineSVG({
  analyte,
  projectedValue = null,
  hasSim = false,
}: {
  analyte: CockpitAnalyteSeries;
  projectedValue?: number | null;
  hasSim?: boolean;
}) {
  const w = 120;
  const h = 24;
  const padX = 4;
  const padY = 3.5;

  const vals = analyte.points.map((p) => p.value);
  if (vals.length === 0) return null;
  const latest = vals[vals.length - 1];
  const showProj =
    hasSim && projectedValue != null && Math.abs(projectedValue - latest) > 0.01;

  const allVals = [...vals, analyte.refLow, analyte.refHigh];
  if (showProj && projectedValue != null) allVals.push(projectedValue);

  let minV = Math.min(...allVals);
  let maxV = Math.max(...allVals);
  const span = Math.max(0.01, maxV - minV);
  minV -= span * 0.12;
  maxV += span * 0.12;

  const plotW = showProj ? w - padX * 2 - 18 : w - padX * 2;
  const xAt = (idx: number) =>
    vals.length === 1 ? padX + plotW / 2 : padX + (idx / (vals.length - 1)) * plotW;
  const yAt = (v: number) => padY + (1 - (v - minV) / (maxV - minV)) * (h - padY * 2);

  const refTop = Math.max(padY, Math.min(h - padY, yAt(analyte.refHigh)));
  const refBot = Math.max(padY, Math.min(h - padY, yAt(analyte.refLow)));
  const refY = Math.min(refTop, refBot);
  const refH = Math.max(2, Math.abs(refBot - refTop));

  const pts = vals.map((v, i) => [xAt(i), yAt(v)] as const);
  const pathD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
    .join(' ');
  const lastPt = pts[pts.length - 1];

  const isCrit = analyte.status === 'critical_high' || analyte.status === 'critical_low';
  const isWarn = analyte.status === 'high' || analyte.status === 'low';
  const strokeColor = isCrit
    ? 'var(--sig-critical)'
    : isWarn
      ? 'var(--sig-caution)'
      : 'var(--sig-nominal)';

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-[104px] h-[22px] flex-shrink-0" aria-hidden="true">
      <rect
        x={padX}
        y={refY}
        width={w - padX * 2}
        height={refH}
        rx={2}
        fill="var(--chart-corridor)"
        stroke="var(--chart-corridor-edge)"
        strokeWidth={0.5}
      />
      <path
        d={pathD}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts.slice(0, -1).map((p, idx) => (
        <circle key={idx} cx={p[0]} cy={p[1]} r={1.3} fill={strokeColor} opacity={0.65} />
      ))}
      <circle cx={lastPt[0]} cy={lastPt[1]} r={2.6} fill={strokeColor} />
      {isCrit && <circle cx={lastPt[0]} cy={lastPt[1]} r={5.2} fill={strokeColor} opacity={0.22} />}
      {showProj && projectedValue != null && (
        <>
          <line
            x1={lastPt[0]}
            y1={lastPt[1]}
            x2={w - padX - 2}
            y2={yAt(projectedValue)}
            stroke="var(--sig-optimal)"
            strokeWidth={1.8}
            strokeDasharray="2.5 2"
            strokeLinecap="round"
          />
          <circle cx={w - padX - 2} cy={yAt(projectedValue)} r={2.6} fill="var(--sig-optimal)" />
        </>
      )}
    </svg>
  );
}

// ─── 2. Hover-Aggregated Multi-Analyte Normalized Z_ref Organ Overlay Chart ──

export function AggregatedOrganChartSVG({
  panel,
  projectedAnalytes,
  hasSim = false,
}: {
  panel: CockpitOrganPanel;
  projectedAnalytes?: Record<string, number>;
  hasSim?: boolean;
}) {
  const W = 540;
  const H = 190;
  const padL = 42;
  const padR = 108;
  const padT = 14;
  const padB = 22;

  const plotW = W - padL - padR;
  const histW = hasSim ? plotW * 0.84 : plotW;
  const plotH = H - padT - padB;
  const zMin = -2.55;
  const zMax = 2.55;
  const yOfZ = (z: number) => padT + ((zMax - z) / (zMax - zMin)) * plotH;
  const xProj = padL + plotW;

  const maxPts = Math.max(2, ...panel.analytes.map((a) => a.points.length));
  const refSeries = panel.analytes.reduce<CockpitAnalyteSeries | null>(
    (best, cur) => (!best || cur.points.length > best.points.length ? cur : best),
    null,
  );
  const timeLabels = refSeries?.points.map((p) => p.label) ?? ['T-24m', 'Now'];
  const xOfIdx = (idx: number, len: number) =>
    len <= 1 ? padL + histW : padL + (idx / (len - 1)) * histW;

  const yPlus1 = yOfZ(1.0);
  const yMinus1 = yOfZ(-1.0);
  const yZero = yOfZ(0);

  const series = panel.analytes.map((a, idx) => {
    const color = SERIES_COLORS[idx % SERIES_COLORS.length];
    const projVal = projectedAnalytes?.[a.key];
    const hasShift = hasSim && projVal != null && Math.abs(projVal - a.latestValue) > 0.02;
    const projZ = hasShift && projVal != null ? approxZRef(a, projVal) : a.latestZRef;
    const isAbnormal = a.status !== 'normal';
    return { analyte: a, color, projVal, projZ, hasShift, isAbnormal };
  });

  // Non-overlapping vertical label relaxation for abnormal or top series
  const candidateLabels = (
    series.some((s) => s.isAbnormal) ? series.filter((s) => s.isAbnormal) : series.slice(0, 4)
  )
    .slice(0, 6)
    .map((s) => ({
      ...s,
      endY: yOfZ(s.hasShift ? s.projZ : s.analyte.latestZRef),
    }))
    .sort((a, b) => a.endY - b.endY);

  const minGap = 17.5;
  const topBound = padT + 8;
  const botBound = H - padB - 5;
  if (candidateLabels.length > 0) {
    for (const s of candidateLabels) s.endY = Math.max(topBound, Math.min(botBound, s.endY));
    for (let i = 1; i < candidateLabels.length; i++) {
      if (candidateLabels[i].endY < candidateLabels[i - 1].endY + minGap) {
        candidateLabels[i].endY = candidateLabels[i - 1].endY + minGap;
      }
    }
    if (candidateLabels[candidateLabels.length - 1].endY > botBound) {
      candidateLabels[candidateLabels.length - 1].endY = botBound;
      for (let i = candidateLabels.length - 2; i >= 0; i--) {
        if (candidateLabels[i].endY > candidateLabels[i + 1].endY - minGap) {
          candidateLabels[i].endY = candidateLabels[i + 1].endY - minGap;
        }
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto block"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Normalized Multi-Analyte ${panel.title} Telemetry`}
    >
      {/* Anomaly Zones */}
      <rect x={padL} y={padT} width={plotW} height={yPlus1 - padT} fill="var(--chart-anomaly-zone)" />
      <rect x={padL} y={yMinus1} width={plotW} height={H - padB - yMinus1} fill="var(--chart-anomaly-zone)" />

      {/* Normal Reference Corridor [-1, +1] */}
      <rect
        x={padL}
        y={yPlus1}
        width={plotW}
        height={yMinus1 - yPlus1}
        fill="var(--chart-corridor)"
        stroke="var(--chart-corridor-edge)"
        strokeWidth={0.9}
      />
      <line
        x1={padL}
        y1={yZero}
        x2={padL + plotW}
        y2={yZero}
        stroke="var(--chart-axis)"
        strokeWidth={0.7}
        strokeDasharray="3 3"
      />

      {/* Y-Axis labels */}
      <text x={padL - 5} y={yPlus1 - 4} textAnchor="end" fill="var(--sig-critical)" fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={700}>
        HIGH ↑
      </text>
      <text x={padL - 5} y={yZero + 3} textAnchor="end" fill="var(--sig-optimal)" fontFamily="var(--font-mono)" fontSize={8.2} fontWeight={700}>
        NORM
      </text>
      <text x={padL - 5} y={yMinus1 + 10} textAnchor="end" fill="var(--sig-critical)" fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={700}>
        LOW ↓
      </text>

      {/* Time Grid */}
      {timeLabels.map((lbl, i) => {
        const x = xOfIdx(i, timeLabels.length);
        const showLabel =
          timeLabels.length <= 6 || i === 0 || i === timeLabels.length - 1 || i % 2 === 0;
        return (
          <g key={`${lbl}-${i}`}>
            <line x1={x} y1={padT} x2={x} y2={H - padB} stroke="var(--chart-grid)" strokeWidth={1} />
            {showLabel && (
              <text x={x} y={H - 6} textAnchor="middle" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={8.2}>
                {lbl}
              </text>
            )}
          </g>
        );
      })}

      {hasSim && (
        <g>
          <line x1={xProj} y1={padT} x2={xProj} y2={H - padB} stroke="var(--sig-optimal)" strokeWidth={1} strokeDasharray="2 2" opacity={0.7} />
          <text x={xProj} y={H - 6} textAnchor="middle" fill="var(--sig-optimal)" fontFamily="var(--font-mono)" fontSize={8.6} fontWeight={700}>
            +6m SIM
          </text>
        </g>
      )}

      {/* Multi-Analyte Normalized Curves */}
      {series.map((s) => {
        if (s.analyte.points.length === 0) return null;
        const pts = s.analyte.points.map((pt, i) => [
          xOfIdx(i, Math.max(s.analyte.points.length, maxPts > 1 ? s.analyte.points.length : 1)),
          yOfZ(pt.zRef),
        ] as const);
        const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
        const lastPt = pts[pts.length - 1];
        return (
          <g key={s.analyte.key}>
            <path
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth={s.isAbnormal ? 2.15 : 1.15}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={s.isAbnormal ? 0.96 : 0.36}
            />
            {s.isAbnormal && <circle cx={lastPt[0]} cy={lastPt[1]} r={3.1} fill={s.color} />}
            {s.hasShift && (
              <>
                <line
                  x1={lastPt[0]}
                  y1={lastPt[1]}
                  x2={xProj}
                  y2={yOfZ(s.projZ)}
                  stroke="var(--sig-optimal)"
                  strokeWidth={2}
                  strokeDasharray="3.5 2.5"
                />
                <circle cx={xProj} cy={yOfZ(s.projZ)} r={3.1} fill="var(--sig-optimal)" />
              </>
            )}
          </g>
        );
      })}

      {/* Right-Edge Decluttered Callout Labels */}
      {candidateLabels.map((s) => {
        const anchorX = s.hasShift ? xProj : padL + histW;
        const anchorY = yOfZ(s.hasShift ? s.projZ : s.analyte.latestZRef);
        const val = s.hasShift && s.projVal != null ? s.projVal : s.analyte.latestValue;
        const lblColor = s.hasShift ? 'var(--sig-optimal)' : s.color;
        return (
          <g key={s.analyte.key}>
            <line
              x1={anchorX + 3}
              y1={anchorY}
              x2={W - padR + 8}
              y2={s.endY}
              stroke={lblColor}
              strokeWidth={0.85}
              opacity={0.6}
            />
            <text
              x={W - padR + 11}
              y={s.endY + 3.4}
              fill={lblColor}
              fontFamily="var(--font-mono)"
              fontSize={9.8}
              fontWeight={750}
            >
              {s.analyte.shortName} {formatAnalyteValue(s.analyte.key, val)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── 3. KDIGO 2024 5×3 Risk Heat Matrix ──────────────────────────────────────

export function KdigoMatrixSVG({
  base,
  projected,
  hasSim = false,
}: {
  base: { g: string; a: string } | null;
  projected?: { g: string; a: string } | null;
  hasSim?: boolean;
}) {
  const gRows = ['G1', 'G2', 'G3a', 'G3b', 'G4'];
  const aCols = ['A1', 'A2', 'A3'];
  const riskColors: Record<string, string> = {
    low: 'rgba(46, 230, 166, 0.24)',
    mod: 'rgba(245, 176, 65, 0.28)',
    high: 'rgba(251, 146, 60, 0.36)',
    vhi: 'rgba(255, 90, 114, 0.42)',
  };
  const gridTone = [
    ['low', 'mod', 'high'],
    ['low', 'mod', 'high'],
    ['mod', 'high', 'vhi'],
    ['high', 'vhi', 'vhi'],
    ['vhi', 'vhi', 'vhi'],
  ];

  const cellW = 42;
  const cellH = 20;
  const ox = 32;
  const oy = 18;

  return (
    <svg viewBox="0 0 168 136" className="w-full max-w-[180px] mx-auto block" role="img" aria-label="KDIGO CKD Risk Matrix">
      {aCols.map((lbl, c) => (
        <text
          key={lbl}
          x={ox + c * (cellW + 3) + cellW / 2}
          y={11}
          textAnchor="middle"
          fill="var(--text-muted)"
          fontFamily="var(--font-mono)"
          fontSize={9}
          fontWeight={700}
        >
          {lbl}
        </text>
      ))}
      {gRows.map((g, r) => (
        <g key={g}>
          <text
            x={ox - 6}
            y={oy + r * (cellH + 3) + 13}
            textAnchor="end"
            fill="var(--text-muted)"
            fontFamily="var(--font-mono)"
            fontSize={9}
            fontWeight={700}
          >
            {g}
          </text>
          {aCols.map((a, c) => {
            const x = ox + c * (cellW + 3);
            const y = oy + r * (cellH + 3);
            const isBase = base?.g === g && base?.a === a;
            // uACR not measured: the G stage is known, the A column is not. Outline the row.
            const isBaseRowUnknownA = base?.g === g && base?.a === 'A?';
            const isProj = hasSim && projected?.g === g && projected?.a === a;
            return (
              <g key={`${g}-${a}`}>
                <rect
                  x={x}
                  y={y}
                  width={cellW}
                  height={cellH}
                  rx={5}
                  fill={riskColors[gridTone[r][c]]}
                  stroke={
                    isBase || isBaseRowUnknownA
                      ? 'var(--sig-critical)'
                      : isProj
                        ? 'var(--sig-optimal)'
                        : 'var(--border-subtle)'
                  }
                  strokeWidth={isBase || isProj || isBaseRowUnknownA ? 1.8 : 0.7}
                  strokeDasharray={isBaseRowUnknownA ? '3 2' : undefined}
                >
                  {isBaseRowUnknownA && <title>{`${g}: albuminuria (uACR) not measured`}</title>}
                </rect>
                {isBase && (
                  <circle
                    cx={x + cellW / 2 - (isProj ? 7 : 0)}
                    cy={y + cellH / 2}
                    r={4.2}
                    fill="var(--sig-critical)"
                  />
                )}
                {isProj && (
                  <circle
                    cx={x + cellW / 2 + (isBase ? 7 : 0)}
                    cy={y + cellH / 2}
                    r={4.2}
                    fill="var(--sig-optimal)"
                  />
                )}
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

// ─── 4. CKM Risk Estimate Concentric Dual-Arc Gauge ───────────────────────────

export function PreventGaugeSVG({
  base,
  projected,
  hasSim = false,
}: {
  base: Pick<CockpitCkmRisk, 'total10' | 'total30' | 'inputStatus' | 'missingInputs' | 'assumedInputs' | 'model'>;
  projected?: Pick<CockpitCkmRisk, 'total10' | 'total30'>;
  hasSim?: boolean;
}) {
  const cx = 80;
  const cy = 80;
  const arcPath = (r: number, pct: number) => {
    const clamped = Math.max(0.02, Math.min(0.99, pct / 100));
    const startAngle = (-215 * Math.PI) / 180;
    const totalSweep = (250 * Math.PI) / 180;
    const endAngle = startAngle + totalSweep * clamped;
    const sx = cx + r * Math.cos(startAngle);
    const sy = cy + r * Math.sin(startAngle);
    const ex = cx + r * Math.cos(endAngle);
    const ey = cy + r * Math.sin(endAngle);
    const largeArc = totalSweep * clamped > Math.PI ? 1 : 0;
    return `M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  };

  const effProj = projected ?? base;
  const insufficient = base.inputStatus === 'insufficient';
  const assumedNote =
    base.inputStatus === 'assumed_optional' ? `Assumes reference values for: ${base.assumedInputs.join(', ')}` : '';
  const base30Pct = (base.total30 / 75) * 100;
  const proj30Pct = (effProj.total30 / 75) * 100;
  const base10Pct = (base.total10 / 35) * 100;
  const proj10Pct = (effProj.total10 / 35) * 100;
  const display10 = hasSim ? effProj.total10 : base.total10;
  const valColor =
    hasSim && effProj.total10 < base.total10 - 0.8 ? 'var(--sig-optimal)' : 'var(--sig-critical)';

  return (
    <svg viewBox="0 0 160 144" className="w-full max-w-[175px] mx-auto block" role="img" aria-label="CKM cardiovascular risk estimate gauge">
      <title>{`${CKM_RISK_LABEL}${assumedNote ? `. ${assumedNote}` : ''}`}</title>
      <path d={arcPath(64, 100)} fill="none" stroke="var(--bg-well-deep)" strokeWidth={9} strokeLinecap="round" />
      <path d={arcPath(48, 100)} fill="none" stroke="var(--bg-well-deep)" strokeWidth={9} strokeLinecap="round" />
      {!insufficient && (
        <>
          <path d={arcPath(64, base30Pct)} fill="none" stroke="var(--sig-caution)" strokeWidth={8.5} strokeLinecap="round" opacity={hasSim ? 0.3 : 0.85} />
          <path d={arcPath(48, base10Pct)} fill="none" stroke="var(--sig-critical)" strokeWidth={8.5} strokeLinecap="round" opacity={hasSim ? 0.3 : 0.92} />
        </>
      )}
      {!insufficient && hasSim && (
        <>
          <path d={arcPath(64, proj30Pct)} fill="none" stroke="var(--sig-info)" strokeWidth={8.5} strokeLinecap="round" />
          <path d={arcPath(48, proj10Pct)} fill="none" stroke="var(--sig-optimal)" strokeWidth={8.5} strokeLinecap="round" />
        </>
      )}
      <text x={cx} y={cy - 8} textAnchor="middle" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={700}>
        10-YR CVD
      </text>
      <text x={cx} y={cy + 13} textAnchor="middle" fill={valColor} fontFamily="var(--font-mono)" fontSize={22} fontWeight={800}>
        {insufficient ? '—' : `${display10}%`}
      </text>
      <text x={cx} y={cy + 28} textAnchor="middle" fill="var(--text-secondary)" fontFamily="var(--font-mono)" fontSize={8.8}>
        {insufficient ? 'Insufficient data' : `30Y: ${hasSim ? effProj.total30 : base.total30}%`}
      </text>
      <text x={cx} y={138} textAnchor="middle" fill="var(--text-muted)" fontFamily="var(--font-sans)" fontSize={8.6} fontWeight={600}>
        {insufficient
          ? `No ${base.missingInputs.join(', ')}`
          : hasSim
            ? `Baseline ${base.total10}% → Sim ${effProj.total10}%`
            : `AHA PREVENT 2024 (${base.model ?? 'base'})`}
      </text>
    </svg>
  );
}

// ─── 5. Patient Dual-Ring Prevention Radar ───────────────────────────────────

export function PreventionRadarSVG({
  items,
  stagedIds,
  hoveredId,
  onHover,
  onToggleStage,
}: {
  items: CockpitPreventionItem[];
  stagedIds: Set<string>;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onToggleStage: (id: string) => void;
}) {
  const cx = 84;
  const cy = 84;
  const general = items.filter((i) => i.category === 'general');
  const specific = items.filter((i) => i.category === 'specific');

  const wedge = (rIn: number, rOut: number, a0: number, a1: number) => {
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
  };

  const drawRing = (list: CockpitPreventionItem[], rIn: number, rOut: number) => {
    if (list.length === 0) return null;
    const step = (Math.PI * 2) / list.length;
    return list.map((item, idx) => {
      const a0 = -Math.PI / 2 + idx * step;
      const a1 = a0 + step;
      const isHov = hoveredId === item.id;
      const isStaged = stagedIds.has(item.id) || item.status === 'up_to_date';
      const fill = isStaged
        ? 'var(--sig-optimal)'
        : item.tone === 'critical'
          ? 'var(--sig-critical)'
          : item.tone === 'caution'
            ? 'var(--sig-caution)'
            : 'var(--sig-info)';
      return (
        <path
          key={item.id}
          d={wedge(rIn, isHov ? rOut + 3.5 : rOut, a0, a1)}
          fill={fill}
          fillOpacity={isHov ? 0.92 : isStaged ? 0.72 : 0.48}
          stroke={isHov ? 'var(--text-primary)' : fill}
          strokeWidth={isHov ? 1.5 : 0.85}
          style={{ cursor: 'pointer', transition: 'all 140ms ease' }}
          onMouseEnter={() => onHover(item.id)}
          onMouseLeave={() => onHover(null)}
          onClick={() => onToggleStage(item.id)}
        />
      );
    });
  };

  const openCount = items.filter((i) => i.status !== 'up_to_date' && !stagedIds.has(i.id)).length;

  return (
    <svg viewBox="0 0 168 168" className="w-full max-w-[180px] mx-auto block" role="img" aria-label="General and Specific Prevention Radar">
      <circle cx={cx} cy={cy} r={76} fill="var(--bg-well-deep)" stroke="var(--border-subtle)" strokeWidth={1} />
      <circle cx={cx} cy={cy} r={50} fill="none" stroke="var(--border-subtle)" strokeDasharray="2 3" />
      {drawRing(general, 53, 73)}
      {drawRing(specific, 29, 48)}
      <circle cx={cx} cy={cy} r={24} fill="var(--bg-surface)" stroke="var(--border-medium)" strokeWidth={1} />
      <text
        x={cx}
        y={cy - 2}
        textAnchor="middle"
        fill={openCount === 0 ? 'var(--sig-optimal)' : 'var(--sig-critical)'}
        fontFamily="var(--font-mono)"
        fontSize={15}
        fontWeight={800}
      >
        {openCount}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={7.5} fontWeight={700}>
        OPEN GAPS
      </text>
    </svg>
  );
}

// ─── 6. Longitudinal Vitals Telemetry Graph (Full 4-Digit Years) ─────────────

export function LongitudinalVitalsChartSVG({
  history,
  projectedVitals,
  hasSim = false,
}: {
  history: CockpitVitalPoint[];
  projectedVitals?: { sbp: number; dbp: number; weightKg: number; bmi: number } | null;
  hasSim?: boolean;
}) {
  if (history.length === 0) {
    return (
      <div className="neo-well p-4 text-center text-xs text-dim">
        No longitudinal vital-sign series recorded yet.
      </div>
    );
  }

  const W = 560;
  const H = 216;
  const padL = 44;
  const padR = 92;
  const padT = 16;
  const padB = 26;

  const sbpVals = history.map((h) => h.sbp ?? 125);
  const dbpVals = history.map((h) => h.dbp ?? 78);
  const wtVals = history.map((h) => h.weightKg ?? 80);
  const bmiVals = history.map((h) => h.bmi ?? 26);

  const plotW = W - padL - padR;
  const histW = hasSim && projectedVitals ? plotW * 0.84 : plotW;
  const xOfIdx = (i: number) =>
    history.length <= 1 ? padL + histW / 2 : padL + (i / (history.length - 1)) * histW;
  const xProj = padL + plotW;

  const bpTop = padT;
  const bpBot = 108;
  const allBp = [...sbpVals, ...dbpVals, 130, 80];
  if (hasSim && projectedVitals) allBp.push(projectedVitals.sbp, projectedVitals.dbp);
  const bpMin = Math.floor((Math.min(...allBp) - 8) / 5) * 5;
  const bpMax = Math.ceil((Math.max(...allBp) + 8) / 5) * 5;
  const yBp = (v: number) => bpTop + ((bpMax - v) / Math.max(1, bpMax - bpMin)) * (bpBot - bpTop);

  const wtTop = 126;
  const wtBot = H - padB;
  const allWt = [...wtVals];
  if (hasSim && projectedVitals) allWt.push(projectedVitals.weightKg);
  const wtMin = Math.min(...allWt) - 2.5;
  const wtMax = Math.max(...allWt) + 2.5;
  const yWt = (v: number) => wtTop + ((wtMax - v) / Math.max(1, wtMax - wtMin)) * (wtBot - wtTop);

  const allBmi = [...bmiVals];
  if (hasSim && projectedVitals) allBmi.push(projectedVitals.bmi);
  const bmiMin = Math.min(...allBmi) - 1.2;
  const bmiMax = Math.max(...allBmi) + 1.2;
  const yBmi = (v: number) => wtTop + ((bmiMax - v) / Math.max(0.5, bmiMax - bmiMin)) * (wtBot - wtTop);

  const line = (vals: number[], yFn: (v: number) => number) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOfIdx(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(' ');

  const lastX = xOfIdx(history.length - 1);
  const lastSbp = sbpVals[sbpVals.length - 1];
  const lastDbp = dbpVals[dbpVals.length - 1];
  const lastWt = wtVals[wtVals.length - 1];
  const lastBmi = bmiVals[bmiVals.length - 1];

  const sbpEnd = hasSim && projectedVitals ? projectedVitals.sbp : lastSbp;
  const dbpEnd = hasSim && projectedVitals ? projectedVitals.dbp : lastDbp;
  const wtEnd = hasSim && projectedVitals ? projectedVitals.weightKg : lastWt;
  const bmiEnd = hasSim && projectedVitals ? projectedVitals.bmi : lastBmi;

  let wtLblY = yWt(wtEnd);
  let bmiLblY = yBmi(bmiEnd);
  if (Math.abs(wtLblY - bmiLblY) < 14) {
    const mid = (wtLblY + bmiLblY) / 2;
    wtLblY = Math.max(wtTop + 7, mid - 8);
    bmiLblY = Math.min(wtBot - 3, mid + 8);
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto block"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Longitudinal Vitals Chart with 4-digit years"
    >
      <rect x={padL} y={bpTop} width={plotW} height={bpBot - bpTop} rx={6} fill="var(--bg-well-deep)" stroke="var(--border-subtle)" strokeWidth={0.8} />
      <rect x={padL} y={wtTop} width={plotW} height={wtBot - wtTop} rx={6} fill="var(--bg-well-deep)" stroke="var(--border-subtle)" strokeWidth={0.8} />

      <line x1={padL} y1={yBp(130)} x2={padL + plotW} y2={yBp(130)} stroke="var(--sig-optimal)" strokeWidth={0.9} strokeDasharray="3.5 3" opacity={0.65} />
      <line x1={padL} y1={yBp(80)} x2={padL + plotW} y2={yBp(80)} stroke="var(--sig-optimal)" strokeWidth={0.8} strokeDasharray="3.5 3" opacity={0.45} />

      {history.map((pt, i) => {
        const x = xOfIdx(i);
        const showLbl = history.length <= 6 || i === 0 || i === history.length - 1 || i % 2 === 0;
        return (
          <g key={`${pt.date}-${i}`}>
            <line x1={x} y1={bpTop} x2={x} y2={wtBot} stroke="var(--chart-grid)" strokeWidth={0.9} />
            {showLbl && (
              <text x={x} y={H - 8} textAnchor="middle" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={650}>
                {pt.label}
              </text>
            )}
          </g>
        );
      })}

      {hasSim && projectedVitals && (
        <g>
          <line x1={xProj} y1={bpTop} x2={xProj} y2={wtBot} stroke="var(--sig-optimal)" strokeWidth={1} strokeDasharray="2.5 2.5" opacity={0.65} />
          <text x={xProj} y={H - 8} textAnchor="middle" fill="var(--sig-optimal)" fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={750}>
            +6m SIM
          </text>
        </g>
      )}

      <text x={padL - 6} y={bpTop + 10} textAnchor="end" fill="var(--sig-critical)" fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={750}>BP</text>
      <text x={padL - 6} y={yBp(130) + 3} textAnchor="end" fill="var(--sig-optimal)" fontFamily="var(--font-mono)" fontSize={8}>130</text>
      <text x={padL - 6} y={yBp(80) + 3} textAnchor="end" fill="var(--sig-optimal)" fontFamily="var(--font-mono)" fontSize={8}>80</text>
      <text x={padL - 6} y={wtTop + 14} textAnchor="end" fill="var(--sig-info)" fontFamily="var(--font-mono)" fontSize={8.4} fontWeight={750}>WT</text>
      <text x={padL - 6} y={wtBot - 6} textAnchor="end" fill="var(--sig-violet)" fontFamily="var(--font-mono)" fontSize={8.4} fontWeight={750}>BMI</text>

      <path d={line(sbpVals, yBp)} fill="none" stroke="var(--sig-critical)" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
      <path d={line(dbpVals, yBp)} fill="none" stroke="var(--sig-caution)" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
      <path d={line(wtVals, yWt)} fill="none" stroke="var(--sig-info)" strokeWidth={2.0} strokeLinecap="round" strokeLinejoin="round" />
      <path d={line(bmiVals, yBmi)} fill="none" stroke="var(--sig-violet)" strokeWidth={1.7} strokeDasharray="4 2.5" strokeLinecap="round" strokeLinejoin="round" />

      {hasSim && projectedVitals && (
        <>
          <line x1={lastX} y1={yBp(lastSbp)} x2={xProj} y2={yBp(projectedVitals.sbp)} stroke="var(--sig-optimal)" strokeWidth={2} strokeDasharray="3.5 2.5" />
          <circle cx={xProj} cy={yBp(projectedVitals.sbp)} r={3.2} fill="var(--sig-optimal)" />
          <line x1={lastX} y1={yBp(lastDbp)} x2={xProj} y2={yBp(projectedVitals.dbp)} stroke="var(--sig-optimal)" strokeWidth={1.8} strokeDasharray="3.5 2.5" />
          <circle cx={xProj} cy={yBp(projectedVitals.dbp)} r={3} fill="var(--sig-optimal)" />
          <line x1={lastX} y1={yWt(lastWt)} x2={xProj} y2={yWt(projectedVitals.weightKg)} stroke="var(--sig-optimal)" strokeWidth={2} strokeDasharray="3.5 2.5" />
          <circle cx={xProj} cy={yWt(projectedVitals.weightKg)} r={3.1} fill="var(--sig-optimal)" />
        </>
      )}

      <text x={W - padR + 8} y={yBp(sbpEnd) + 3.5} fill={hasSim ? 'var(--sig-optimal)' : 'var(--sig-critical)'} fontFamily="var(--font-mono)" fontSize={9.6} fontWeight={750}>
        SBP {Math.round(sbpEnd)}
      </text>
      <text x={W - padR + 8} y={yBp(dbpEnd) + 3.5} fill={hasSim ? 'var(--sig-optimal)' : 'var(--sig-caution)'} fontFamily="var(--font-mono)" fontSize={9.6} fontWeight={750}>
        DBP {Math.round(dbpEnd)}
      </text>
      <text x={W - padR + 8} y={wtLblY + 3.5} fill={hasSim ? 'var(--sig-optimal)' : 'var(--sig-info)'} fontFamily="var(--font-mono)" fontSize={9.4} fontWeight={750}>
        Wt {wtEnd.toFixed(1)} kg
      </text>
      <text x={W - padR + 8} y={bmiLblY + 3.5} fill={hasSim ? 'var(--sig-optimal)' : 'var(--sig-violet)'} fontFamily="var(--font-mono)" fontSize={9.2} fontWeight={750}>
        BMI {bmiEnd.toFixed(1)}
      </text>
    </svg>
  );
}
