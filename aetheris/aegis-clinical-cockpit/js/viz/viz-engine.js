/**
 * AETHERIS // Precision Bespoke SVG Data Visualization Engine
 * 1. Longitudinal Micro-Sparklines with Reference Corridor & Live What-If Projection Cone
 * 2. Hover-Aggregated Multi-Analyte Normalized Physiological Overlay Chart (Z_ref)
 * 3. KDIGO 2D Chronic Kidney Disease Risk Heat Matrix
 * 4. 22nd-Century Dual-Ring General & Specific Prevention Radar
 * 5. AHA PREVENT 10-Yr & 30-Yr Concentric Arc Telemetry Gauge
 */

import { TIMEPOINTS, TIMEPOINTS_FULL, ORGAN_PANELS } from '../data/patient-data.js';
import {
  normalizeAnalyteValue,
  evaluateAnalyteStatus,
  getAnalyteMap
} from '../engine/clinical-engine.js';

/**
 * 1. INDIVIDUAL ANALYTE MICRO-SPARKLINE
 * Displays 30-month longitudinal trajectory, normal corridor shading,
 * anomaly endpoint glow, and live emerald What-If projected segment when simulated.
 */
export function renderMicroSparklineSVG(analyte, projectedValue = null, hasSim = false) {
  const w = 124;
  const h = 24;
  const padX = 4;
  const padY = 3.5;

  const vals = analyte.values;
  const showProj = hasSim && projectedValue !== null && Math.abs(projectedValue - vals[vals.length - 1]) > 0.005;
  const allVals = [...vals, analyte.low, analyte.high];
  if (showProj) allVals.push(projectedValue);

  let minV = Math.min(...allVals);
  let maxV = Math.max(...allVals);
  const span = Math.max(0.01, maxV - minV);
  minV -= span * 0.12;
  maxV += span * 0.12;

  const plotW = showProj ? w - padX * 2 - 20 : w - padX * 2;
  const xAt = (idx) => padX + (idx / (vals.length - 1)) * plotW;
  const yAt = (v) => padY + (1 - (v - minV) / (maxV - minV)) * (h - padY * 2);

  // Normal reference corridor rect
  const refTop = Math.max(padY, Math.min(h - padY, yAt(analyte.high)));
  const refBot = Math.max(padY, Math.min(h - padY, yAt(analyte.low)));
  const refY = Math.min(refTop, refBot);
  const refH = Math.max(2, Math.abs(refBot - refTop));

  const pts = vals.map((v, i) => [xAt(i), yAt(v)]);
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

  const currentVal = vals[vals.length - 1];
  const st = evaluateAnalyteStatus(analyte, currentVal);
  const strokeColor =
    st.status === 'critical' ? 'var(--sig-critical)' :
    st.status === 'caution'  ? 'var(--sig-caution)' :
    'var(--sig-nominal)';

  const lastPt = pts[pts.length - 1];

  let projMarkup = '';
  if (showProj) {
    const px = w - padX - 2;
    const py = yAt(projectedValue);
    projMarkup = `
      <line x1="${lastPt[0].toFixed(1)}" y1="${lastPt[1].toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}"
            stroke="var(--sig-optimal)" stroke-width="1.8" stroke-dasharray="2.5 2" stroke-linecap="round" />
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.7" fill="var(--sig-optimal)" />
    `;
  }

  return `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <rect x="${padX}" y="${refY.toFixed(1)}" width="${(w - padX * 2).toFixed(1)}" height="${refH.toFixed(1)}"
            rx="2" fill="var(--chart-corridor)" stroke="var(--chart-corridor-edge)" stroke-width="0.5" />
      <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
      ${pts.slice(0, -1).map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.35" fill="${strokeColor}" opacity="0.65" />`).join('')}
      <circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="2.7" fill="${strokeColor}" />
      ${st.status === 'critical' ? `<circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="5.5" fill="${strokeColor}" opacity="0.22" />` : ''}
      ${projMarkup}
    </svg>
  `;
}

/**
 * 2. HOVER-AGGREGATED MULTI-ANALYTE ORGAN OVERLAY CHART
 * Fuses EVERY analyte in an organ panel (plus optional cross-panel biomarkers like Platelets in LFT!)
 * onto one normalized Reference-Deviation coordinate space (Z_ref ∈ [-2.5, +2.5]).
 * - Green translucent corridor: [-1.0, +1.0] (Normal Physiological Envelope)
 * - Above +1.0: HIGH ↑ Anomaly Zone
 * - Below -1.0: LOW ↓ Anomaly Zone
 * - Right extension (+6m Proj): Live Emerald What-If trajectories!
 */
export function renderAggregatedOrganChartSVG(panel, sim, record = null) {
  const W = 540;
  const H = 186;
  const padL = 40;
  const padR = 104; // generous right margin for zero-collision direct labels
  const padT = 14;
  const padB = 22;

  const hasSim = sim.hasSimulation;
  const plotW = W - padL - padR;
  const histW = hasSim ? plotW * 0.84 : plotW;
  const plotH = H - padT - padB;

  const zMin = -2.55;
  const zMax = 2.55;
  const yOfZ = (z) => padT + ((zMax - z) / (zMax - zMin)) * plotH;
  const xOfIdx = (i) => padL + (i / (TIMEPOINTS.length - 1)) * histW;
  const xProj = padL + plotW;

  // Corridor & threshold coordinates
  const yPlus1 = yOfZ(1.0);
  const yMinus1 = yOfZ(-1.0);
  const yZero = yOfZ(0);

  // Build series list (panel analytes + optional cross-panel biomarker)
  const series = panel.analytes.map((a) => ({
    analyte: a,
    isCrossPanel: false,
    zVals: a.values.map((v) => normalizeAnalyteValue(a, v)),
    projVal: sim.proj[a.id],
    projZ: normalizeAnalyteValue(a, sim.proj[a.id]),
    status: evaluateAnalyteStatus(a, a.values[a.values.length - 1])
  }));

  if (panel.crossPanelOverlay) {
    const aMap = getAnalyteMap(record || undefined);
    const linked = aMap.get(panel.crossPanelOverlay.analyteId);
    if (linked) {
      series.push({
        analyte: { ...linked, short: 'Plt (CBC)' },
        isCrossPanel: true,
        zVals: linked.values.map((v) => normalizeAnalyteValue(linked, v)),
        projVal: sim.proj[linked.id],
        projZ: normalizeAnalyteValue(linked, sim.proj[linked.id]),
        status: { status: 'caution', flagText: 'FIB-4 LINK', dir: 'drift' }
      });
    }
  }

  // Prioritize abnormal/drift/cross-panel curves for crisp endpoint labels (avoid collisions)
  const labeledSeries = series
    .filter((s) => s.status.status !== 'nominal' || s.isCrossPanel)
    .map((s) => ({
      ...s,
      endY: yOfZ(hasSim && Math.abs(s.projZ - s.zVals[s.zVals.length - 1]) > 0.08 ? s.projZ : s.zVals[s.zVals.length - 1])
    }))
    .sort((a, b) => a.endY - b.endY);

  // Strict monotonic forward-backward vertical relaxation: mathematically guarantees >= minGap spacing
  const minGap = 17.5;
  const topBound = padT + 7;
  const botBound = H - padB - 5;
  if (labeledSeries.length > 0) {
    // Clamp initial positions
    for (const s of labeledSeries) {
      s.endY = Math.max(topBound, Math.min(botBound, s.endY));
    }
    // Forward pass: push down any colliding label
    for (let i = 1; i < labeledSeries.length; i++) {
      if (labeledSeries[i].endY < labeledSeries[i - 1].endY + minGap) {
        labeledSeries[i].endY = labeledSeries[i - 1].endY + minGap;
      }
    }
    // Backward pass: if bottom overflows, push chain cleanly upward
    if (labeledSeries[labeledSeries.length - 1].endY > botBound) {
      labeledSeries[labeledSeries.length - 1].endY = botBound;
      for (let i = labeledSeries.length - 2; i >= 0; i--) {
        if (labeledSeries[i].endY > labeledSeries[i + 1].endY - minGap) {
          labeledSeries[i].endY = labeledSeries[i + 1].endY - minGap;
        }
      }
    }
    // Final top clamp safeguard
    if (labeledSeries[0].endY < topBound) {
      labeledSeries[0].endY = topBound;
      for (let i = 1; i < labeledSeries.length; i++) {
        if (labeledSeries[i].endY < labeledSeries[i - 1].endY + minGap) {
          labeledSeries[i].endY = labeledSeries[i - 1].endY + minGap;
        }
      }
    }
  }

  // Build SVG smooth cubic-ish polyline paths
  const curvesMarkup = series.map((s) => {
    const isAbnormal = s.status.status !== 'nominal' || s.isCrossPanel;
    const strokeW = isAbnormal ? 2.15 : 1.1;
    const opacity = isAbnormal ? 0.96 : 0.34;
    const dash = s.isCrossPanel ? '4 3' : '';

    const pts = s.zVals.map((z, i) => [xOfIdx(i), yOfZ(z)]);
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const lastPt = pts[pts.length - 1];

    let simSegment = '';
    if (hasSim && Math.abs(s.projZ - s.zVals[s.zVals.length - 1]) > 0.05) {
      const py = yOfZ(s.projZ);
      simSegment = `
        <line x1="${lastPt[0].toFixed(1)}" y1="${lastPt[1].toFixed(1)}" x2="${xProj.toFixed(1)}" y2="${py.toFixed(1)}"
              stroke="var(--sig-optimal)" stroke-width="2" stroke-dasharray="3.5 2.5" stroke-linecap="round" />
        <circle cx="${xProj.toFixed(1)}" cy="${py.toFixed(1)}" r="3.2" fill="var(--sig-optimal)" />
      `;
    }

    return `
      <g class="agg-series" data-analyte="${s.analyte.id}">
        <path d="${d}" fill="none" stroke="${s.analyte.color}" stroke-width="${strokeW}"
              stroke-dasharray="${dash}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}" />
        ${isAbnormal ? `<circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="3.2" fill="${s.analyte.color}" />` : ''}
        ${simSegment}
      </g>
    `;
  }).join('');

  const labelsMarkup = labeledSeries.map((s) => {
    const lastZ = s.zVals[s.zVals.length - 1];
    const hasShift = hasSim && Math.abs(s.projZ - lastZ) > 0.08;
    const anchorX = hasShift ? xProj : xOfIdx(TIMEPOINTS.length - 1);
    const anchorY = yOfZ(hasShift ? s.projZ : lastZ);
    const valText = hasShift
      ? `${s.analyte.short} ${formatVal(s.analyte, s.projVal)}`
      : `${s.analyte.short} ${formatVal(s.analyte, s.analyte.values[s.analyte.values.length - 1])}`;
    const lblColor = hasShift ? 'var(--sig-optimal)' : s.analyte.color;

    return `
      <line x1="${(anchorX + 3).toFixed(1)}" y1="${anchorY.toFixed(1)}" x2="${(W - padR + 8).toFixed(1)}" y2="${s.endY.toFixed(1)}"
            stroke="${lblColor}" stroke-width="0.85" opacity="0.58" />
      <text x="${(W - padR + 11).toFixed(1)}" y="${(s.endY + 3.4).toFixed(1)}"
            fill="${lblColor}" font-family="var(--font-mono)" font-size="10.2" font-weight="750">
        ${valText}
      </text>
    `;
  }).join('');

  const xLabels = TIMEPOINTS_FULL.map((tp, i) => {
    const x = xOfIdx(i);
    return `
      <line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${H - padB}" stroke="var(--chart-grid)" stroke-width="1" />
      <text x="${x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="8.2">${tp}</text>
    `;
  }).join('');

  const projHeader = hasSim ? `
    <line x1="${xProj.toFixed(1)}" y1="${padT}" x2="${xProj.toFixed(1)}" y2="${H - padB}" stroke="var(--sig-optimal)" stroke-width="1" stroke-dasharray="2 2" opacity="0.65" />
    <text x="${xProj.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="var(--sig-optimal)" font-family="var(--font-mono)" font-size="8.8" font-weight="700">+6m SIM</text>
  ` : '';

  return `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Normalized Multi-Analyte Organ Telemetry">
      <!-- High / Low Anomaly Zones -->
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${(yPlus1 - padT).toFixed(1)}" fill="var(--chart-anomaly-zone)" />
      <rect x="${padL}" y="${yMinus1.toFixed(1)}" width="${plotW}" height="${(H - padB - yMinus1).toFixed(1)}" fill="var(--chart-anomaly-zone)" />

      <!-- Normal Physiological Reference Corridor (-1 to +1 Ref Band) -->
      <rect x="${padL}" y="${yPlus1.toFixed(1)}" width="${plotW}" height="${(yMinus1 - yPlus1).toFixed(1)}"
            fill="var(--chart-corridor)" stroke="var(--chart-corridor-edge)" stroke-width="0.9" />
      <line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${padL + plotW}" y2="${yZero.toFixed(1)}"
            stroke="var(--chart-axis)" stroke-width="0.7" stroke-dasharray="3 3" />

      <!-- Y Axis Threshold Annotations -->
      <text x="${padL - 5}" y="${(yPlus1 - 4).toFixed(1)}" text-anchor="end" fill="var(--sig-critical)" font-family="var(--font-mono)" font-size="8.5" font-weight="700">HIGH ↑</text>
      <text x="${padL - 5}" y="${(yZero + 3).toFixed(1)}" text-anchor="end" fill="var(--sig-optimal)" font-family="var(--font-mono)" font-size="8.2" font-weight="700">NORM</text>
      <text x="${padL - 5}" y="${(yMinus1 + 10).toFixed(1)}" text-anchor="end" fill="var(--sig-critical)" font-family="var(--font-mono)" font-size="8.5" font-weight="700">LOW ↓</text>

      <!-- Vertical Time Grid -->
      ${xLabels}
      ${projHeader}

      <!-- Normalized Multi-Analyte Curves -->
      ${curvesMarkup}

      <!-- Right-Edge Decluttered Callout Labels -->
      ${labelsMarkup}
    </svg>
  `;
}

/**
 * 3. KDIGO 2D CHRONIC KIDNEY DISEASE PROGNOSIS HEAT MATRIX
 * Visually plots current cell (G3a / A2) and simulated projected migration!
 */
export function renderKdigoMatrixSVG(kdigoBase, kdigoProj, hasSim) {
  const gRows = ['G1', 'G2', 'G3a', 'G3b', 'G4'];
  const aCols = ['A1', 'A2', 'A3'];
  const riskColors = {
    low:  'rgba(46, 230, 166, 0.24)',
    mod:  'rgba(245, 176, 65, 0.28)',
    high: 'rgba(251, 146, 60, 0.36)',
    vhi:  'rgba(255, 90, 114, 0.42)'
  };
  const gridTone = [
    ['low',  'mod',  'high'], // G1
    ['low',  'mod',  'high'], // G2
    ['mod',  'high', 'vhi'],  // G3a
    ['high', 'vhi',  'vhi'],  // G3b
    ['vhi',  'vhi',  'vhi']   // G4
  ];

  const cellW = 42;
  const cellH = 20;
  const ox = 32;
  const oy = 18;

  let cells = '';
  for (let r = 0; r < gRows.length; r++) {
    cells += `<text x="${ox - 6}" y="${oy + r * (cellH + 3) + 13}" text-anchor="end" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="9" font-weight="700">${gRows[r]}</text>`;
    for (let c = 0; c < aCols.length; c++) {
      const x = ox + c * (cellW + 3);
      const y = oy + r * (cellH + 3);
      const isBase = gRows[r] === kdigoBase.g && aCols[c] === kdigoBase.a;
      const isProj = hasSim && gRows[r] === kdigoProj.g && aCols[c] === kdigoProj.a;

      cells += `
        <rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="5"
              fill="${riskColors[gridTone[r][c]]}"
              stroke="${isBase ? 'var(--sig-critical)' : isProj ? 'var(--sig-optimal)' : 'var(--border-subtle)'}"
              stroke-width="${isBase || isProj ? 1.8 : 0.7}" />
      `;
      if (isBase) {
        cells += `<circle cx="${x + cellW / 2 - (isProj ? 7 : 0)}" cy="${y + cellH / 2}" r="4.2" fill="var(--sig-critical)" />`;
      }
      if (isProj) {
        cells += `<circle cx="${x + cellW / 2 + (isBase ? 7 : 0)}" cy="${y + cellH / 2}" r="4.2" fill="var(--sig-optimal)" />`;
      }
    }
  }

  const colHdrs = aCols.map((lbl, c) =>
    `<text x="${ox + c * (cellW + 3) + cellW / 2}" y="11" text-anchor="middle" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="9" font-weight="700">${lbl}</text>`
  ).join('');

  return `
    <svg viewBox="0 0 168 134" role="img" aria-label="KDIGO CKD Risk Matrix">
      ${colHdrs}
      ${cells}
    </svg>
  `;
}

/**
 * 4. AHA PREVENT™ CONCENTRIC DUAL-ARC RISK GAUGE
 * Outer arc: 30-Yr CVD Risk | Inner arc: 10-Yr Total CVD Risk
 * Shows translucent baseline shadow arc + live emerald simulated arc when What-If is active.
 */
export function renderPreventGaugeSVG(preventBase, preventProj, hasSim) {
  const cx = 80;
  const cy = 80;

  const arcPath = (r, pct) => {
    const clamped = Math.max(0.01, Math.min(0.99, pct / 100));
    const startAngle = -215 * (Math.PI / 180);
    const totalSweep = 250 * (Math.PI / 180);
    const endAngle = startAngle + totalSweep * clamped;
    const sx = cx + r * Math.cos(startAngle);
    const sy = cy + r * Math.sin(startAngle);
    const ex = cx + r * Math.cos(endAngle);
    const ey = cy + r * Math.sin(endAngle);
    const largeArc = totalSweep * clamped > Math.PI ? 1 : 0;
    return `M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  };

  const track30 = arcPath(64, 100);
  const track10 = arcPath(48, 100);

  // Scale 10-yr on 0–35% visual dial, 30-yr on 0–75% visual dial for high resolution
  const base30Pct = (preventBase.total30 / 75) * 100;
  const proj30Pct = (preventProj.total30 / 75) * 100;
  const base10Pct = (preventBase.total10 / 35) * 100;
  const proj10Pct = (preventProj.total10 / 35) * 100;

  const display10 = hasSim ? preventProj.total10 : preventBase.total10;
  const valColor = hasSim && preventProj.total10 < preventBase.total10 - 1.5
    ? 'var(--sig-optimal)' : 'var(--sig-critical)';

  return `
    <svg viewBox="0 0 160 144" role="img" aria-label="AHA PREVENT Risk Gauge">
      <!-- Recessed Tracks -->
      <path d="${track30}" fill="none" stroke="var(--bg-well-deep)" stroke-width="9" stroke-linecap="round" />
      <path d="${track10}" fill="none" stroke="var(--bg-well-deep)" stroke-width="9" stroke-linecap="round" />

      <!-- Baseline Risk Arcs -->
      <path d="${arcPath(64, base30Pct)}" fill="none" stroke="var(--sig-caution)" stroke-width="8.5" stroke-linecap="round" opacity="${hasSim ? 0.32 : 0.85}" />
      <path d="${arcPath(48, base10Pct)}" fill="none" stroke="var(--sig-critical)" stroke-width="8.5" stroke-linecap="round" opacity="${hasSim ? 0.30 : 0.92}" />

      <!-- Live Simulated Post-Guideline Arcs -->
      ${hasSim ? `
        <path d="${arcPath(64, proj30Pct)}" fill="none" stroke="var(--sig-info)" stroke-width="8.5" stroke-linecap="round" />
        <path d="${arcPath(48, proj10Pct)}" fill="none" stroke="var(--sig-optimal)" stroke-width="8.5" stroke-linecap="round" />
      ` : ''}

      <!-- Center Readout -->
      <text x="${cx}" y="${cy - 8}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="8.5" font-weight="700">10-YR CVD</text>
      <text x="${cx}" y="${cy + 13}" text-anchor="middle" fill="${valColor}" font-family="var(--font-mono)" font-size="22" font-weight="800">${display10}%</text>
      <text x="${cx}" y="${cy + 28}" text-anchor="middle" fill="var(--text-secondary)" font-family="var(--font-mono)" font-size="8.8">30Y: ${hasSim ? preventProj.total30 : preventBase.total30}%</text>
      <text x="${cx}" y="138" text-anchor="middle" fill="var(--text-muted)" font-family="var(--font-sans)" font-size="8.8" font-weight="600">
        ${hasSim ? `Baseline ${preventBase.total10}% → Sim ${preventProj.total10}%` : 'AHA PREVENT™ CKM Model'}
      </text>
    </svg>
  `;
}

/**
 * 5. 22ND-CENTURY DUAL-RING PREVENTION RADAR
 * Outer Ring: General Prevention (USPSTF / ACIP)
 * Inner Ring: Specific Disease Prevention (KDIGO / ADA / AASLD / AGA)
 * Every sector responds to hover & click!
 */
export function renderPreventionRadarSVG(items, stagedSet, hoveredId) {
  const cx = 84;
  const cy = 84;
  const general = items.filter((i) => i.ring === 'general');
  const specific = items.filter((i) => i.ring === 'specific');

  const wedgePath = (rIn, rOut, a0, a1) => {
    const gap = 0.045;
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

  const colorOf = (item) => {
    if (stagedSet.has(item.id)) return 'var(--sig-optimal)';
    if (item.status === 'critical') return 'var(--sig-critical)';
    if (item.status === 'caution') return 'var(--sig-caution)';
    return 'var(--sig-violet)';
  };

  const drawRing = (list, rIn, rOut) => {
    const step = (Math.PI * 2) / list.length;
    return list.map((item, idx) => {
      const a0 = -Math.PI / 2 + idx * step;
      const a1 = a0 + step;
      const isHov = hoveredId === item.id;
      const isStaged = stagedSet.has(item.id);
      const fill = colorOf(item);
      return `
        <path class="radar-sector" data-prev-id="${item.id}"
              d="${wedgePath(rIn, isHov ? rOut + 3.5 : rOut, a0, a1)}"
              fill="${fill}" fill-opacity="${isHov ? 0.92 : isStaged ? 0.72 : 0.45}"
              stroke="${isHov ? 'var(--text-primary)' : fill}"
              stroke-width="${isHov ? 1.5 : 0.85}"
              style="cursor:pointer; transition: all 140ms ease;" />
      `;
    }).join('');
  };

  const actionableCount = items.filter((i) => i.status !== 'horizon').length;
  const closedCount = items.filter((i) => i.status !== 'horizon' && stagedSet.has(i.id)).length;
  const openCount = actionableCount - closedCount;

  return `
    <svg viewBox="0 0 168 168" role="img" aria-label="General and Specific Prevention Radar">
      <circle cx="${cx}" cy="${cy}" r="76" fill="var(--bg-well-deep)" stroke="var(--border-subtle)" stroke-width="1" />
      <circle cx="${cx}" cy="${cy}" r="50" fill="none" stroke="var(--border-subtle)" stroke-dasharray="2 3" />
      ${drawRing(general, 53, 73)}
      ${drawRing(specific, 29, 48)}
      <circle cx="${cx}" cy="${cy}" r="24" fill="var(--bg-surface)" stroke="var(--border-medium)" stroke-width="1" />
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="${openCount === 0 ? 'var(--sig-optimal)' : 'var(--sig-critical)'}" font-family="var(--font-mono)" font-size="15" font-weight="800">${openCount}</text>
      <text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="7.5" font-weight="700">OPEN GAPS</text>
    </svg>
  `;
}

/** Smart precision formatting for lab values */
export function formatVal(analyte, v) {
  if (analyte.id === 'scr' || analyte.id === 'ft4') {
    return Number(v).toFixed(2);
  }
  if (analyte.id === 'tbili' || analyte.id === 'alb' || analyte.id === 'tprot' ||
      analyte.id === 'hba1c' || analyte.id === 'hgb' || analyte.id === 'hct' || analyte.id === 'rdw' ||
      analyte.id === 'k' || analyte.id === 'ca' || analyte.id === 'uric' || analyte.id === 'hscrp' ||
      analyte.id === 'wbc' || analyte.id === 'tsh') {
    return Number(v).toFixed(1);
  }
  return Math.round(v).toString();
}

/* ==========================================================================
   POPULATION COMMAND LAYER SVG VISUALIZATIONS (1,648 EMPANELED ADULTS)
   ========================================================================== */

/**
 * 6. ACTIONABLE LEVERAGE SCATTER MATRIX
 * X-axis: Modifiable Guideline Risk Leverage (Events Averted)
 * Y-axis: Physiological Deterioration & Safety Velocity
 * Zero-click hover previews patient; 1-click drills down directly into patient cockpit!
 */
export function renderLeverageMatrixSVG(allNodes, matchingIdSet, hoveredNodeId, clearedHarmIds = new Set(), dims = null) {
  const W = 640;
  const aspectH = (dims && dims.width > 120 && dims.height > 120)
    ? Math.round(W * (dims.height / dims.width))
    : 420;
  const H = Math.max(300, Math.min(760, aspectH));
  const padL = 44;
  const padR = 18;
  const padT = 16;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (val) => padL + (val / 100) * plotW;
  const yOf = (val) => padT + ((100 - val) / 100) * plotH;
  const midX = xOf(50);
  const midY = yOf(50);

  // Subtle ambient quadrant envelopes
  const quadrants = `
    <!-- Q1: Top-Right IMMEDIATE ACTION -->
    <rect x="${midX.toFixed(1)}" y="${padT}" width="${(padL + plotW - midX).toFixed(1)}" height="${(midY - padT).toFixed(1)}"
          fill="var(--sig-critical)" fill-opacity="0.065" />
    <!-- Q4: Bottom-Right HIGH-YIELD BATCH -->
    <rect x="${midX.toFixed(1)}" y="${midY.toFixed(1)}" width="${(padL + plotW - midX).toFixed(1)}" height="${(padT + plotH - midY).toFixed(1)}"
          fill="var(--sig-info)" fill-opacity="0.045" />
    <!-- Q2: Top-Left COMPLEX CO-MANAGEMENT -->
    <rect x="${padL}" y="${padT}" width="${(midX - padL).toFixed(1)}" height="${(midY - padT).toFixed(1)}"
          fill="var(--sig-violet)" fill-opacity="0.035" />
    <!-- Q3: Bottom-Left STABLE ROUTINE -->
    <rect x="${padL}" y="${midY.toFixed(1)}" width="${(midX - padL).toFixed(1)}" height="${(padT + plotH - midY).toFixed(1)}"
          fill="var(--sig-optimal)" fill-opacity="0.025" />

    <!-- Quadrant Headers (concise Q1 header in completely open upper-left Q1 zone, 0 text & 0 node collisions) -->
    <text x="${(midX + 8).toFixed(1)}" y="${padT + 14}" text-anchor="start" fill="var(--sig-critical)" font-family="var(--font-mono)" font-size="8.6" font-weight="750">Q1 · IMMEDIATE ACTION</text>
    <text x="${(padL + plotW - 8).toFixed(1)}" y="${(padT + plotH - 7).toFixed(1)}" text-anchor="end" fill="var(--sig-info)" font-family="var(--font-mono)" font-size="8.5" font-weight="700">Q4 · BATCH STANDING ORDERS (RN / PHARMD)</text>
    <text x="${padL + 8}" y="${padT + 14}" text-anchor="start" fill="var(--sig-violet)" font-family="var(--font-mono)" font-size="8.4" font-weight="700">Q2 · COMPLEX / SPECIALTY CO-MGT</text>
    <text x="${padL + 8}" y="${(padT + plotH - 7).toFixed(1)}" text-anchor="start" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="8.4" font-weight="650">Q3 · STABLE RECALL</text>
  `;

  // Gridlines
  const gridTicks = [25, 50, 75];
  const grid = gridTicks.map((t) => `
    <line x1="${xOf(t).toFixed(1)}" y1="${padT}" x2="${xOf(t).toFixed(1)}" y2="${padT + plotH}"
          stroke="var(--chart-grid)" stroke-width="${t === 50 ? 1.2 : 0.8}" stroke-dasharray="${t === 50 ? '4 3' : ''}" />
    <line x1="${padL}" y1="${yOf(t).toFixed(1)}" x2="${padL + plotW}" y2="${yOf(t).toFixed(1)}"
          stroke="var(--chart-grid)" stroke-width="${t === 50 ? 1.2 : 0.8}" stroke-dasharray="${t === 50 ? '4 3' : ''}" />
  `).join('');

  // Crosshair reticle for hovered node
  const hoveredNode = allNodes.find((n) => n.id === hoveredNodeId);
  const reticle = hoveredNode ? `
    <line x1="${xOf(hoveredNode.x).toFixed(1)}" y1="${padT}" x2="${xOf(hoveredNode.x).toFixed(1)}" y2="${padT + plotH}"
          stroke="var(--sig-info)" stroke-width="0.9" stroke-dasharray="2.5 2.5" opacity="0.6" />
    <line x1="${padL}" y1="${yOf(hoveredNode.y).toFixed(1)}" x2="${padL + plotW}" y2="${yOf(hoveredNode.y).toFixed(1)}"
          stroke="var(--sig-info)" stroke-width="0.9" stroke-dasharray="2.5 2.5" opacity="0.6" />
  ` : '';

  // Render patient telemetry nodes (sort so spotlight/hovered sit on top)
  const sorted = [...allNodes].sort((a, b) => {
    const score = (n) => (n.id === hoveredNodeId ? 100 : n.drilldownId ? 20 : matchingIdSet.has(n.id) ? 10 : 0);
    return score(a) - score(b);
  });

  // Fixed decluttered label offsets for the 4 full drill-down archetypes (zero overlap with Q1 header, rings, or cohort dots)
  const archetypeLabelOffsets = {
    'elena-morales': { dx: -17, dy: 3, anchor: 'end' },
    'marcus-vance':  { dx: -17, dy: 3, anchor: 'end' },
    'david-okafor':  { dx: -17, dy: 3, anchor: 'end' },
    'priya-nair':    { dx: -17, dy: 3, anchor: 'end' }
  };

  const nodesMarkup = sorted.map((n) => {
    const cx = xOf(n.x);
    const cy = yOf(n.y);
    const isMatch = matchingIdSet.has(n.id);
    const isHov = n.id === hoveredNodeId;
    const isDrill = Boolean(n.drilldownId);
    const allHarmsCleared = n.harmIds.length > 0 && n.harmIds.every((h) => clearedHarmIds.has(h));

    const fill =
      allHarmsCleared ? 'var(--sig-optimal)' :
      n.harmIds.length > 0 ? 'var(--sig-critical)' :
      n.tier === 'urgent' ? 'var(--sig-caution)' :
      n.tier === 'batch' ? 'var(--sig-info)' :
      n.tier === 'complex' ? 'var(--sig-violet)' :
      'var(--sig-nominal)';

    const baseR = isDrill ? 6.4 : n.tier === 'urgent' ? 4.8 : 3.8;
    const r = isHov ? baseR + 2.2 : baseR;
    const opacity = isMatch ? 1 : 0.16;

    const lblCfg = archetypeLabelOffsets[n.id];
    const showLabel = isDrill && isMatch;

    return `
      <g class="matrix-node" data-matrix-pt="${n.id}" style="cursor:pointer; opacity:${opacity}; transition: opacity 150ms ease;">
        ${isDrill ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 4.2).toFixed(1)}" fill="none" stroke="${n.cadence === 'today' ? 'var(--sig-info)' : 'var(--sig-critical)'}" stroke-width="${isHov ? 1.8 : 1.1}" stroke-dasharray="${n.cadence === 'today' ? '' : '2.5 2'}" opacity="0.88" />` : ''}
        ${isHov ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 7.5).toFixed(1)}" fill="${fill}" opacity="0.18" />` : ''}
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" stroke="var(--bg-well-deep)" stroke-width="1.2" />
        ${showLabel ? `
          <text x="${(cx + lblCfg.dx).toFixed(1)}" y="${(cy + lblCfg.dy).toFixed(1)}"
                text-anchor="${lblCfg.anchor}" fill="var(--text-primary)"
                stroke="var(--bg-well-deep)" stroke-width="3.2" paint-order="stroke"
                font-family="var(--font-mono)" font-size="9.2" font-weight="750">
            ${n.name.split(' ')[1]} (${n.ageSex})
          </text>
        ` : ''}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Actionable Leverage Matrix across 1648 patients">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" rx="8" fill="var(--bg-well-deep)" stroke="var(--border-subtle)" stroke-width="1" />
      ${quadrants}
      ${grid}
      ${reticle}
      ${nodesMarkup}

      <!-- Axes Labels -->
      <text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--text-secondary)" font-family="var(--font-mono)" font-size="9.5" font-weight="700">
        MODIFIABLE GUIDELINE LEVERAGE (EVENTS AVERTED) →
      </text>
      <text x="13" y="${(padT + plotH / 2).toFixed(1)}" text-anchor="middle" fill="var(--text-secondary)" font-family="var(--font-mono)" font-size="9.5" font-weight="700"
            transform="rotate(-90 13 ${(padT + plotH / 2).toFixed(1)})">
        DETERIORATION VELOCITY →
      </text>
      <text x="${padL}" y="${H - 20}" text-anchor="start" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="8.2">0</text>
      <text x="${padL + plotW}" y="${H - 20}" text-anchor="end" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="8.2">100</text>
    </svg>
  `;
}

/**
 * 7. ROLLED-UP PANEL DUAL-RING COVERAGE RADAR
 * Outer Ring: General Prevention (USPSTF/ACIP) % coverage
 * Inner Ring: Chronic Disease-Modifying Pillars % coverage
 * Shows live emerald simulated coverage expansion when care-team batch protocols are hovered/toggled!
 */
export function renderPanelCoverageRadarSVG(sectors, hoveredSectorId, sim) {
  const cx = 92;
  const cy = 92;
  const general = sectors.filter((s) => s.ring === 'general');
  const specific = sectors.filter((s) => s.ring === 'specific');

  const wedge = (rIn, rOut, a0, a1) => {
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

  const toneOf = (pct) => pct >= 75 ? 'var(--sig-optimal)' : pct >= 55 ? 'var(--sig-caution)' : 'var(--sig-critical)';

  const renderRing = (list, rBase, maxThickness) => {
    const step = (Math.PI * 2) / list.length;
    return list.map((sec, idx) => {
      const a0 = -Math.PI / 2 + idx * step;
      const a1 = a0 + step;
      const isHov = hoveredSectorId === sec.id;
      const rFull = rBase + maxThickness;
      const rActual = rBase + (sec.pct / 100) * maxThickness;
      const rSim = rBase + (sec.simPct / 100) * maxThickness;
      const baseColor = toneOf(sec.pct);

      return `
        <g class="panel-cov-sector" data-cov-id="${sec.id}" style="cursor:pointer;">
          <!-- Recessed full 100% track wedge -->
          <path d="${wedge(rBase, rFull, a0, a1)}" fill="var(--bg-well-deep)" stroke="${isHov ? 'var(--sig-info)' : 'var(--border-subtle)'}" stroke-width="${isHov ? 1.5 : 0.7}" />
          <!-- Simulated emerald boost band (if batch protocol active/hovered) -->
          ${sec.deltaPct > 0 ? `<path d="${wedge(rActual, rSim, a0, a1)}" fill="var(--sig-optimal)" fill-opacity="0.72" />` : ''}
          <!-- Current baseline coverage wedge -->
          <path d="${wedge(rBase, rActual, a0, a1)}" fill="${baseColor}" fill-opacity="${isHov ? 0.92 : 0.62}" stroke="${baseColor}" stroke-width="0.7" />
        </g>
      `;
    }).join('');
  };

  const starNow = sim.hasSimulation ? sim.metrics.projStars : 3.9;
  const starColor = sim.hasSimulation && sim.metrics.projStars >= 4.4 ? 'var(--sig-optimal)' : 'var(--sig-caution)';

  return `
    <svg viewBox="0 0 184 184" role="img" aria-label="Panel Dual-Ring Prevention and Chronic Pillar Coverage Radar">
      <circle cx="${cx}" cy="${cy}" r="86" fill="var(--bg-well)" stroke="var(--border-subtle)" stroke-width="1" />
      ${renderRing(general, 58, 25)}
      ${renderRing(specific, 30, 24)}
      <circle cx="${cx}" cy="${cy}" r="26" fill="var(--bg-surface)" stroke="var(--border-medium)" stroke-width="1" />
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="${starColor}" font-family="var(--font-mono)" font-size="14.5" font-weight="800">${starNow.toFixed(1)}★</text>
      <text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="7.2" font-weight="700">CMS STARS</text>
    </svg>
  `;
}

/**
 * 8. LONGITUDINAL VITALS TELEMETRY GRAPH (BP + WEIGHT + BMI WITH FULL 4-DIGIT YEARS)
 * Dual stacked physiological bands:
 *  - Upper Band: Clinic Systolic & Diastolic BP with <130 / <80 mmHg guideline target lines
 *  - Lower Band: Body Weight (kg) & BMI (kg/m²) trajectory
 * Includes live emerald +6m 2027 simulated trajectory when What-If interventions are active.
 */
export function renderLongitudinalVitalsChartSVG(vitals, sim = null) {
  const W = 560;
  const H = 222;
  const padL = 44;
  const padR = 92;
  const padT = 16;
  const padB = 26;

  const hasSim = Boolean(sim && sim.hasSimulation && (
    sim.proj.sbp !== vitals.sbp.current ||
    sim.proj.dbp !== vitals.dbp.current ||
    Math.abs(sim.proj.weight - vitals.weight.current) > 0.1
  ));

  const plotW = W - padL - padR;
  const histW = hasSim ? plotW * 0.84 : plotW;
  const xOfIdx = (i) => padL + (i / (TIMEPOINTS_FULL.length - 1)) * histW;
  const xProj = padL + plotW;

  // Upper band (BP): y in [padT, 114]
  const bpTop = padT;
  const bpBot = 112;
  const allBp = [...vitals.sbp.history, ...vitals.dbp.history, 130, 80];
  if (hasSim) allBp.push(sim.proj.sbp, sim.proj.dbp);
  const bpMin = Math.floor((Math.min(...allBp) - 8) / 5) * 5;
  const bpMax = Math.ceil((Math.max(...allBp) + 8) / 5) * 5;
  const yBp = (v) => bpTop + ((bpMax - v) / Math.max(1, bpMax - bpMin)) * (bpBot - bpTop);

  // Lower band (Weight & BMI): y in [132, H - padB]
  const wtTop = 130;
  const wtBot = H - padB;
  const allWt = [...vitals.weight.history];
  if (hasSim) allWt.push(sim.proj.weight);
  const wtMin = Math.min(...allWt) - 2.5;
  const wtMax = Math.max(...allWt) + 2.5;
  const yWt = (v) => wtTop + ((wtMax - v) / Math.max(1, wtMax - wtMin)) * (wtBot - wtTop);

  const allBmi = [...vitals.bmi.history];
  if (hasSim) allBmi.push(sim.proj.bmi);
  const bmiMin = Math.min(...allBmi) - 1.2;
  const bmiMax = Math.max(...allBmi) + 1.2;
  const yBmi = (v) => wtTop + ((bmiMax - v) / Math.max(0.5, bmiMax - bmiMin)) * (wtBot - wtTop);

  const polyline = (vals, yFn) => vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOfIdx(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(' ');

  const sbpPath = polyline(vitals.sbp.history, yBp);
  const dbpPath = polyline(vitals.dbp.history, yBp);
  const wtPath = polyline(vitals.weight.history, yWt);
  const bmiPath = polyline(vitals.bmi.history, yBmi);

  const lastX = xOfIdx(TIMEPOINTS_FULL.length - 1);
  const lastSbp = vitals.sbp.history[vitals.sbp.history.length - 1];
  const lastDbp = vitals.dbp.history[vitals.dbp.history.length - 1];
  const lastWt = vitals.weight.history[vitals.weight.history.length - 1];
  const lastBmi = vitals.bmi.history[vitals.bmi.history.length - 1];

  const endX = hasSim ? xProj : lastX;
  const sbpEndVal = hasSim ? sim.proj.sbp : lastSbp;
  const dbpEndVal = hasSim ? sim.proj.dbp : lastDbp;
  const wtEndVal = hasSim ? sim.proj.weight : lastWt;
  const bmiEndVal = hasSim ? sim.proj.bmi : lastBmi;

  // Ensure Weight and BMI labels on lower band never overlap
  let wtLblY = yWt(wtEndVal);
  let bmiLblY = yBmi(bmiEndVal);
  if (Math.abs(wtLblY - bmiLblY) < 14) {
    const mid = (wtLblY + bmiLblY) / 2;
    wtLblY = Math.max(wtTop + 7, mid - 8);
    bmiLblY = Math.min(wtBot - 3, mid + 8);
  }

  const timeGrid = TIMEPOINTS_FULL.map((tp, i) => {
    const x = xOfIdx(i);
    return `
      <line x1="${x.toFixed(1)}" y1="${bpTop}" x2="${x.toFixed(1)}" y2="${wtBot}" stroke="var(--chart-grid)" stroke-width="0.9" />
      <text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--font-mono)" font-size="8.6" font-weight="650">${tp}</text>
    `;
  }).join('');

  const simGrid = hasSim ? `
    <line x1="${xProj.toFixed(1)}" y1="${bpTop}" x2="${xProj.toFixed(1)}" y2="${wtBot}" stroke="var(--sig-optimal)" stroke-width="1" stroke-dasharray="2.5 2.5" opacity="0.65" />
    <text x="${xProj.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--sig-optimal)" font-family="var(--font-mono)" font-size="8.6" font-weight="750">+6m 2027</text>
  ` : '';

  const dots = (vals, yFn, color) => vals.map((v, i) =>
    `<circle cx="${xOfIdx(i).toFixed(1)}" cy="${yFn(v).toFixed(1)}" r="${i === vals.length - 1 ? 3.2 : 2.1}" fill="${color}" />`
  ).join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Longitudinal Vitals Chart with Full Years 2024 to 2026">
      <!-- Band Containers -->
      <rect x="${padL}" y="${bpTop}" width="${plotW}" height="${bpBot - bpTop}" rx="6" fill="var(--bg-well-deep)" stroke="var(--border-subtle)" stroke-width="0.8" />
      <rect x="${padL}" y="${wtTop}" width="${plotW}" height="${wtBot - wtTop}" rx="6" fill="var(--bg-well-deep)" stroke="var(--border-subtle)" stroke-width="0.8" />

      <!-- Optimal BP Target Corridor (<130 / <80 mmHg) -->
      <line x1="${padL}" y1="${yBp(130).toFixed(1)}" x2="${padL + plotW}" y2="${yBp(130).toFixed(1)}" stroke="var(--sig-optimal)" stroke-width="0.9" stroke-dasharray="3.5 3" opacity="0.65" />
      <line x1="${padL}" y1="${yBp(80).toFixed(1)}" x2="${padL + plotW}" y2="${yBp(80).toFixed(1)}" stroke="var(--sig-optimal)" stroke-width="0.8" stroke-dasharray="3.5 3" opacity="0.45" />

      <!-- Vertical Time Grid w/ Full 4-Digit Years -->
      ${timeGrid}
      ${simGrid}

      <!-- Band Axis Labels -->
      <text x="${padL - 6}" y="${(bpTop + 10).toFixed(1)}" text-anchor="end" fill="var(--sig-critical)" font-family="var(--font-mono)" font-size="8.5" font-weight="750">BP</text>
      <text x="${padL - 6}" y="${(yBp(130) + 3).toFixed(1)}" text-anchor="end" fill="var(--sig-optimal)" font-family="var(--font-mono)" font-size="8">130</text>
      <text x="${padL - 6}" y="${(yBp(80) + 3).toFixed(1)}" text-anchor="end" fill="var(--sig-optimal)" font-family="var(--font-mono)" font-size="8">80</text>
      <text x="${padL - 6}" y="${(wtTop + 14).toFixed(1)}" text-anchor="end" fill="var(--sig-info)" font-family="var(--font-mono)" font-size="8.4" font-weight="750">WT</text>
      <text x="${padL - 6}" y="${(wtBot - 6).toFixed(1)}" text-anchor="end" fill="var(--sig-violet)" font-family="var(--font-mono)" font-size="8.4" font-weight="750">BMI</text>

      <!-- BP Curves -->
      <path d="${sbpPath}" fill="none" stroke="var(--sig-critical)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${dbpPath}" fill="none" stroke="var(--sig-caution)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
      ${dots(vitals.sbp.history, yBp, 'var(--sig-critical)')}
      ${dots(vitals.dbp.history, yBp, 'var(--sig-caution)')}

      <!-- Weight & BMI Curves -->
      <path d="${wtPath}" fill="none" stroke="var(--sig-info)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${bmiPath}" fill="none" stroke="var(--sig-violet)" stroke-width="1.75" stroke-dasharray="4 2.5" stroke-linecap="round" stroke-linejoin="round" />
      ${dots(vitals.weight.history, yWt, 'var(--sig-info)')}
      ${dots(vitals.bmi.history, yBmi, 'var(--sig-violet)')}

      <!-- Live What-If Projected Segments -->
      ${hasSim ? `
        <line x1="${lastX.toFixed(1)}" y1="${yBp(lastSbp).toFixed(1)}" x2="${xProj.toFixed(1)}" y2="${yBp(sim.proj.sbp).toFixed(1)}" stroke="var(--sig-optimal)" stroke-width="2" stroke-dasharray="3.5 2.5" />
        <circle cx="${xProj.toFixed(1)}" cy="${yBp(sim.proj.sbp).toFixed(1)}" r="3.3" fill="var(--sig-optimal)" />
        <line x1="${lastX.toFixed(1)}" y1="${yBp(lastDbp).toFixed(1)}" x2="${xProj.toFixed(1)}" y2="${yBp(sim.proj.dbp).toFixed(1)}" stroke="var(--sig-optimal)" stroke-width="1.8" stroke-dasharray="3.5 2.5" />
        <circle cx="${xProj.toFixed(1)}" cy="${yBp(sim.proj.dbp).toFixed(1)}" r="3" fill="var(--sig-optimal)" />
        <line x1="${lastX.toFixed(1)}" y1="${yWt(lastWt).toFixed(1)}" x2="${xProj.toFixed(1)}" y2="${yWt(sim.proj.weight).toFixed(1)}" stroke="var(--sig-optimal)" stroke-width="2" stroke-dasharray="3.5 2.5" />
        <circle cx="${xProj.toFixed(1)}" cy="${yWt(sim.proj.weight).toFixed(1)}" r="3.2" fill="var(--sig-optimal)" />
      ` : ''}

      <!-- Right-Edge Direct Labels -->
      <text x="${(W - padR + 8).toFixed(1)}" y="${(yBp(sbpEndVal) + 3.5).toFixed(1)}" fill="${hasSim ? 'var(--sig-optimal)' : 'var(--sig-critical)'}" font-family="var(--font-mono)" font-size="9.8" font-weight="750">SBP ${sbpEndVal}</text>
      <text x="${(W - padR + 8).toFixed(1)}" y="${(yBp(dbpEndVal) + 3.5).toFixed(1)}" fill="${hasSim ? 'var(--sig-optimal)' : 'var(--sig-caution)'}" font-family="var(--font-mono)" font-size="9.8" font-weight="750">DBP ${dbpEndVal}</text>
      <text x="${(W - padR + 8).toFixed(1)}" y="${(wtLblY + 3.5).toFixed(1)}" fill="${hasSim ? 'var(--sig-optimal)' : 'var(--sig-info)'}" font-family="var(--font-mono)" font-size="9.6" font-weight="750">Wt ${wtEndVal} kg</text>
      <text x="${(W - padR + 8).toFixed(1)}" y="${(bmiLblY + 3.5).toFixed(1)}" fill="${hasSim ? 'var(--sig-optimal)' : 'var(--sig-violet)'}" font-family="var(--font-mono)" font-size="9.4" font-weight="750">BMI ${bmiEndVal}</text>
    </svg>
  `;
}


