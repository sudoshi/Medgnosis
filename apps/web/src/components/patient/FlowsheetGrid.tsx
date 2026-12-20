// =============================================================================
// Medgnosis — Epic Doc Flowsheets × Cerner iView Clinical Review Grid
// High-density spreadsheet matrix with:
//   - Collapsible left Cerner iView Band Navigator (with abnormal counters)
//   - 3 frozen left columns: Parameter | Units & Ref Range | Micro-Sparkline
//   - Sticky dual-row Date / Time headers (Reverse-chrono default + Flip toggle)
//   - Combined Blood Pressure (Sys/Dia + MAP) & standardized ref ranges
//   - ONC/NIST redundant H / L / HH / LL flags + row/column hover crosshair
//   - Arrow-key cell navigation + Epic-style Row Info / Cell Inspector strip
// =============================================================================

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  TrendingUp,
} from 'lucide-react';
import { usePatientFlowsheet } from '../../hooks/useApi.js';
import { QueryError } from '../QueryError.js';
import {
  FLOWSHEET_BANDS,
  buildClinicalFlowsheet,
  type CellSeverity,
  type FlowsheetBandId,
  type FlowsheetCell,
  type FlowsheetGranularity,
  type FlowsheetRow,
  type RawFlowsheetPoint,
} from './flowsheetCatalog.js';

interface FlowsheetGridProps {
  patientId: string;
  onTrend?: (code: string, label: string) => void;
  rightSlot?: ReactNode;
}

const TIMEFRAMES: Array<{ id: string; label: string; days: number | null }> = [
  { id: 'all', label: 'All', days: null },
  { id: '1y', label: '1Y', days: 365 },
  { id: '90d', label: '90d', days: 90 },
  { id: '30d', label: '30d', days: 30 },
];

function MiniTrendSpark({ row }: { row: FlowsheetRow }) {
  const pts = row.sparkPoints;
  if (pts.length < 2) {
    return <span className="text-[10px] text-ghost font-data">—</span>;
  }
  const W = 54;
  const H = 18;
  const pad = 2.5;
  const vals = pts.map((p) => p.value);
  const all = [...vals];
  if (row.low !== undefined) all.push(row.low);
  if (row.high !== undefined) all.push(row.high);
  let minV = Math.min(...all);
  let maxV = Math.max(...all);
  const span = Math.max(0.01, maxV - minV);
  minV -= span * 0.1;
  maxV += span * 0.1;

  const xAt = (i: number) => pad + (i / (pts.length - 1)) * (W - pad * 2);
  const yAt = (v: number) => pad + (1 - (v - minV) / (maxV - minV)) * (H - pad * 2);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.value).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const color =
    last.severity === 'critical_high' || last.severity === 'critical_low'
      ? 'var(--sig-critical)'
      : last.severity !== 'normal'
        ? 'var(--sig-caution)'
        : 'var(--sig-info)';

  const hasCorridor = row.low !== undefined && row.high !== undefined;
  const refTop = hasCorridor ? Math.max(pad, Math.min(H - pad, yAt(row.high!))) : 0;
  const refBot = hasCorridor ? Math.max(pad, Math.min(H - pad, yAt(row.low!))) : 0;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-[54px] h-[18px] block mx-auto" aria-hidden="true">
      {hasCorridor && (
        <rect
          x={pad}
          y={Math.min(refTop, refBot)}
          width={W - pad * 2}
          height={Math.max(2, Math.abs(refBot - refTop))}
          rx={1.5}
          fill="var(--chart-corridor)"
        />
      )}
      <path d={d} fill="none" stroke={color} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={xAt(pts.length - 1)} cy={yAt(last.value)} r={2.2} fill={color} />
    </svg>
  );
}

function cellToneClasses(sev: CellSeverity): string {
  switch (sev) {
    case 'critical_high':
    case 'critical_low':
      return 'bg-[var(--sig-critical-soft)] text-crimson font-bold border-l-2 border-l-crimson';
    case 'high':
      return 'bg-[var(--sig-caution-soft)] text-amber font-semibold';
    case 'low':
      return 'bg-[var(--sig-info-soft)] text-info font-semibold';
    default:
      return 'text-bright';
  }
}

export function FlowsheetGrid({ patientId, onTrend, rightSlot }: FlowsheetGridProps) {
  const { data, isLoading, isError, refetch } = usePatientFlowsheet(patientId);
  const rawPoints = useMemo<RawFlowsheetPoint[]>(
    () => (Array.isArray(data?.data) ? (data.data as RawFlowsheetPoint[]) : []),
    [data],
  );

  const [showBandsNav, setShowBandsNav] = useState(true);
  const [reverseChrono, setReverseChrono] = useState(true); // Epic/Cerner acute-care default: newest left
  const [granularity, setGranularity] = useState<FlowsheetGranularity>('day'); // Dense By-Day default; 1-click Exact Time for shift/Q15m
  const [timeframeId, setTimeframeId] = useState('all');
  const [abnormalOnly, setAbnormalOnly] = useState(false);
  const [includeSdoh, setIncludeSdoh] = useState(false);
  const [rowFilter, setRowFilter] = useState('');
  const [collapsedBands, setCollapsedBands] = useState<Record<string, boolean>>({});
  const [activeBand, setActiveBand] = useState<FlowsheetBandId | null>(null);

  // Crosshair hover & keyboard cell focus
  const [hoveredCoord, setHoveredCoord] = useState<{ rowKey: string; colKey: string } | null>(null);
  const [focusedCell, setFocusedCell] = useState<{ rowKey: string; colKey: string } | null>(null);
  const bandRowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  const tfDays = TIMEFRAMES.find((t) => t.id === timeframeId)?.days ?? null;

  const model = useMemo(
    () => buildClinicalFlowsheet(rawPoints, { includeSdoh, timeframeDays: tfDays, granularity }),
    [rawPoints, includeSdoh, tfDays, granularity],
  );

  // Columns ordered per chronology toggle
  const orderedColumns = useMemo(
    () => (reverseChrono ? model.columns : [...model.columns].reverse()),
    [model.columns, reverseChrono],
  );

  // Group consecutive columns by dateKey for sticky dual-row Epic/Cerner headers
  const dateHeaderGroups = useMemo(() => {
    const groups: Array<{ dateKey: string; shortDate: string; yearLabel: string; span: number; isNewest: boolean }> = [];
    const newestDateKey = model.columns[0]?.dateKey;
    for (const col of orderedColumns) {
      const prev = groups[groups.length - 1];
      if (prev && prev.dateKey === col.dateKey) {
        prev.span += 1;
      } else {
        groups.push({
          dateKey: col.dateKey,
          shortDate: col.shortDate,
          yearLabel: col.yearLabel,
          span: 1,
          isNewest: col.dateKey === newestDateKey,
        });
      }
    }
    return groups;
  }, [orderedColumns, model.columns]);

  // Filter rows by search query & Abnormal Only toggle
  const filteredRows = useMemo(() => {
    const q = rowFilter.trim().toLowerCase();
    return model.rows.filter((r) => {
      if (abnormalOnly && r.abnormalCount === 0) return false;
      if (q && !r.label.toLowerCase().includes(q) && !r.primaryLoinc.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [model.rows, abnormalOnly, rowFilter]);

  // Group filtered rows by band
  const bandsWithRows = useMemo(() => {
    const grouped = new Map<FlowsheetBandId, FlowsheetRow[]>();
    for (const r of filteredRows) {
      if (!grouped.has(r.band)) grouped.set(r.band, []);
      grouped.get(r.band)!.push(r);
    }
    return FLOWSHEET_BANDS.filter((b) => (grouped.get(b.id)?.length ?? 0) > 0).map((b) => ({
      meta: b,
      rows: grouped.get(b.id)!,
    }));
  }, [filteredRows]);

  // Flat list of visible rows (excluding collapsed bands) for arrow-key keyboard navigation
  const visibleFlatRows = useMemo(() => {
    const out: FlowsheetRow[] = [];
    for (const b of bandsWithRows) {
      if (collapsedBands[b.meta.id]) continue;
      out.push(...b.rows);
    }
    return out;
  }, [bandsWithRows, collapsedBands]);

  // Auto-select first populated cell in newest column so Row Info bar is immediately helpful
  useEffect(() => {
    if (visibleFlatRows.length === 0 || orderedColumns.length === 0) return;
    if (
      focusedCell &&
      visibleFlatRows.some((r) => r.rowKey === focusedCell.rowKey) &&
      orderedColumns.some((c) => c.colKey === focusedCell.colKey)
    ) {
      return;
    }
    const firstRow = visibleFlatRows[0];
    const newestCol = model.columns.find((c) => firstRow.cells.has(c.colKey)) ?? orderedColumns[0];
    if (firstRow && newestCol) {
      setFocusedCell({ rowKey: firstRow.rowKey, colKey: newestCol.colKey });
    }
  }, [visibleFlatRows, orderedColumns, model.columns, focusedCell]);

  const totalAbnormalRows = useMemo(
    () => model.rows.filter((r) => r.abnormalCount > 0).length,
    [model.rows],
  );

  const toggleBand = (id: FlowsheetBandId) => {
    setCollapsedBands((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpToBand = (id: FlowsheetBandId) => {
    setActiveBand(id);
    setCollapsedBands((prev) => ({ ...prev, [id]: false }));
    requestAnimationFrame(() => {
      bandRowRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const allCollapsed =
    bandsWithRows.length > 0 && bandsWithRows.every((b) => Boolean(collapsedBands[b.meta.id]));

  const toggleExpandAll = () => {
    if (allCollapsed) {
      setCollapsedBands({});
    } else {
      const next: Record<string, boolean> = {};
      for (const b of bandsWithRows) next[b.meta.id] = true;
      setCollapsedBands(next);
    }
  };

  const handleGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!focusedCell || visibleFlatRows.length === 0 || orderedColumns.length === 0) return;
    const rIdx = visibleFlatRows.findIndex((r) => r.rowKey === focusedCell.rowKey);
    const cIdx = orderedColumns.findIndex((c) => c.colKey === focusedCell.colKey);
    if (rIdx < 0 || cIdx < 0) return;

    if (e.key === 'ArrowDown' && rIdx < visibleFlatRows.length - 1) {
      e.preventDefault();
      setFocusedCell({ rowKey: visibleFlatRows[rIdx + 1].rowKey, colKey: focusedCell.colKey });
    } else if (e.key === 'ArrowUp' && rIdx > 0) {
      e.preventDefault();
      setFocusedCell({ rowKey: visibleFlatRows[rIdx - 1].rowKey, colKey: focusedCell.colKey });
    } else if (e.key === 'ArrowRight' && cIdx < orderedColumns.length - 1) {
      e.preventDefault();
      setFocusedCell({ rowKey: focusedCell.rowKey, colKey: orderedColumns[cIdx + 1].colKey });
    } else if (e.key === 'ArrowLeft' && cIdx > 0) {
      e.preventDefault();
      setFocusedCell({ rowKey: focusedCell.rowKey, colKey: orderedColumns[cIdx - 1].colKey });
    } else if (e.key === 'Enter' && onTrend) {
      const row = visibleFlatRows[rIdx];
      if (row) onTrend(row.primaryLoinc, row.label);
    }
  };

  // Resolve inspected cell metadata for bottom Epic Row Info strip
  const inspectedRow = focusedCell
    ? model.rows.find((r) => r.rowKey === focusedCell.rowKey) ?? null
    : null;
  const inspectedCol = focusedCell
    ? orderedColumns.find((c) => c.colKey === focusedCell.colKey) ?? null
    : null;
  const inspectedCell: FlowsheetCell | null =
    inspectedRow && inspectedCol ? inspectedRow.cells.get(inspectedCol.colKey) ?? null : null;

  if (isLoading) {
    return (
      <div className="neo-surface p-3 space-y-2">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="skeleton h-7 rounded" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="neo-surface p-3">
        <QueryError what="clinical flowsheet" onRetry={() => void refetch()} />
      </div>
    );
  }

  if (model.rows.length === 0) {
    return (
      <div className="neo-surface p-6 text-center space-y-2">
        <p className="text-xs text-dim">No flowsheet observations in this timeframe.</p>
        {timeframeId !== 'all' && (
          <button type="button" onClick={() => setTimeframeId('all')} className="neo-btn">
            Show All Visits
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* ── Compact Epic/Cerner Flowsheet Toolbar ─────────────────────────── */}
      <div className="neo-surface px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowBandsNav((v) => !v)}
            className={`neo-btn py-1 px-2 text-[10.5px] ${showBandsNav ? 'is-active' : ''}`}
            title={showBandsNav ? 'Hide band navigator' : 'Show band navigator'}
          >
            {showBandsNav ? <PanelLeftClose size={12} /> : <PanelLeftOpen size={12} />}
            <span>Bands</span>
          </button>

          <div className="neo-well flex items-center gap-1.5 h-7 px-2 w-40">
            <Search size={11} className="text-ghost flex-shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={rowFilter}
              onChange={(e) => setRowFilter(e.target.value)}
              placeholder="Filter rows…"
              aria-label="Filter flowsheet rows"
              className="w-full bg-transparent text-[11px] text-bright placeholder:text-ghost focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setAbnormalOnly((v) => !v)}
            className={`neo-btn py-1 px-2 text-[10.5px] ${
              abnormalOnly ? 'neo-btn-critical' : ''
            }`}
          >
            <span className={`beacon ${totalAbnormalRows > 0 ? 'critical' : 'optimal'}`} />
            <span>Abnormal ({totalAbnormalRows})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Column Granularity: By Day (outpatient/longitudinal) vs Exact Time (shift/Q15m) */}
          <div className="tier-switcher" role="group" aria-label="Flowsheet column granularity">
            <button
              type="button"
              onClick={() => setGranularity('day')}
              title="Group same-day labs and vitals into one column per visit day"
              className={`tier-tab text-[10px] py-0.5 px-2 ${granularity === 'day' ? 'is-active' : ''}`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setGranularity('time')}
              title="Show individual 15-minute timestamp columns for acute shift review"
              className={`tier-tab text-[10px] py-0.5 px-2 ${granularity === 'time' ? 'is-active' : ''}`}
            >
              Time
            </button>
          </div>

          {/* Timeframe Switcher */}
          <div className="tier-switcher" role="group" aria-label="Flowsheet timeframe">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframeId(tf.id)}
                className={`tier-tab text-[10px] py-0.5 px-2 ${timeframeId === tf.id ? 'is-active' : ''}`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Chronology Flip Toggle (Reverse-Chronological Default) */}
          <button
            type="button"
            onClick={() => setReverseChrono((v) => !v)}
            className="neo-btn py-1 px-2 text-[10.5px]"
            title="Toggle column chronology (Newest on left vs Oldest on left)"
          >
            <ArrowLeftRight size={11} className="text-info" aria-hidden="true" />
            <span>{reverseChrono ? 'Newest → Oldest' : 'Oldest → Newest'}</span>
          </button>

          <button
            type="button"
            onClick={toggleExpandAll}
            className="neo-btn py-1 px-2 text-[10.5px]"
          >
            {allCollapsed ? 'Expand All' : 'Collapse All'}
          </button>

          {model.hiddenSdohCount > 0 && (
            <button
              type="button"
              onClick={() => setIncludeSdoh((v) => !v)}
              className={`neo-btn py-1 px-2 text-[10.5px] ${includeSdoh ? 'is-active' : ''}`}
            >
              {includeSdoh ? 'Hide SDOH' : `+ SDOH (${model.hiddenSdohCount})`}
            </button>
          )}
          {rightSlot}
        </div>
      </div>

      {/* ── Two-Pane Epic/Cerner Matrix Frame ─────────────────────────────── */}
      <div className="flex gap-2 items-stretch min-h-0">
        {/* Left Cerner iView / Epic Band Navigator */}
        {showBandsNav && (
          <nav
            aria-label="Flowsheet clinical bands"
            className="hidden lg:flex flex-col gap-1 w-[166px] flex-shrink-0 neo-surface p-2 max-h-[calc(100vh-265px)] min-h-[300px] overflow-y-auto scrollbar-thin"
          >
            <div className="px-1.5 pb-1 text-[9px] font-extrabold uppercase tracking-[0.09em] text-info border-b border-edge/25">
              Clinical Bands
            </div>
            {bandsWithRows.map(({ meta, rows }) => {
              const bc = model.bandCounts[meta.id];
              const isAct = activeBand === meta.id;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => jumpToBand(meta.id)}
                  className={[
                    'w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between gap-1.5 text-[11px] font-semibold transition-colors',
                    isAct
                      ? 'bg-[var(--bg-surface-elevated)] text-bright border border-info/40'
                      : 'text-dim hover:text-bright hover:bg-[var(--bg-well)] border border-transparent',
                  ].join(' ')}
                >
                  <span className="truncate">{meta.shortLabel}</span>
                  <span className="flex items-center gap-1 flex-shrink-0 font-data text-[9.5px] tabular-nums">
                    {bc.abnormals > 0 && (
                      <span
                        className={`px-1 rounded ${
                          bc.criticals > 0
                            ? 'bg-[var(--sig-critical-soft)] text-crimson font-bold'
                            : 'bg-[var(--sig-caution-soft)] text-amber font-bold'
                        }`}
                      >
                        {bc.abnormals}
                      </span>
                    )}
                    <span className="text-ghost">{rows.length}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Right High-Density Flowsheet Spreadsheet Grid */}
        <div
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
          aria-label="Clinical review flowsheet matrix"
          className="flex-1 min-w-0 neo-surface p-0 overflow-auto max-h-[calc(100vh-265px)] min-h-[300px] scrollbar-thin focus:outline-none focus-visible:ring-1 focus-visible:ring-info"
        >
          <table className="table-fixed w-max border-separate border-spacing-0 text-[11px]">
            <colgroup>
              <col className="w-[178px]" />
              <col className="w-[96px]" />
              <col className="w-[66px]" />
              {orderedColumns.map((col) => (
                <col key={col.colKey} className="w-[94px]" />
              ))}
            </colgroup>
            {/* Sticky Dual-Row Date / Time Header */}
            <thead className="sticky top-0 z-20">
              {/* Header Row 1: Date Groups */}
              <tr className="bg-[var(--bg-surface-elevated)]">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-30 bg-[var(--bg-surface-elevated)] w-[178px] min-w-[178px] max-w-[178px] px-2.5 py-1.5 text-left text-[10px] font-extrabold uppercase tracking-[0.07em] text-dim border-b border-r border-edge/35"
                >
                  Parameter
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[178px] z-30 bg-[var(--bg-surface-elevated)] w-[96px] min-w-[96px] max-w-[96px] px-2 py-1.5 text-right text-[10px] font-extrabold uppercase tracking-[0.07em] text-dim border-b border-r border-edge/35"
                >
                  Units / Ref
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[274px] z-30 bg-[var(--bg-surface-elevated)] w-[66px] min-w-[66px] max-w-[66px] px-1.5 py-1.5 text-center text-[10px] font-extrabold uppercase tracking-[0.07em] text-dim border-b border-r border-edge/50 shadow-[2px_0_6px_rgba(0,0,0,0.12)]"
                >
                  Trend
                </th>
                {dateHeaderGroups.map((grp) => (
                  <th
                    key={grp.dateKey}
                    colSpan={grp.span}
                    className={[
                      'px-2 py-1 text-center font-data text-[10.5px] font-bold border-b border-r border-edge/30 whitespace-nowrap',
                      grp.isNewest
                        ? 'bg-[var(--sig-info-soft)] text-info border-t-2 border-t-info'
                        : 'text-bright',
                    ].join(' ')}
                  >
                    {grp.shortDate}{' '}
                    <span className="text-[9px] font-normal text-dim">{grp.yearLabel}</span>
                  </th>
                ))}
              </tr>

              {/* Header Row 2: Exact Timestamps */}
              <tr className="bg-[var(--bg-surface)]">
                {orderedColumns.map((col, idx) => {
                  const isColHov = hoveredCoord?.colKey === col.colKey;
                  const isNewestCol = idx === 0 && reverseChrono;
                  return (
                    <th
                      key={col.colKey}
                      className={[
                        'px-2 py-1 text-center font-data text-[9.5px] font-semibold border-b border-r border-edge/30 w-[94px] min-w-[94px] max-w-[94px] whitespace-nowrap transition-colors',
                        isColHov
                          ? 'bg-[var(--sig-info-soft)] text-info'
                          : isNewestCol
                            ? 'bg-[var(--sig-info-soft)]/50 text-bright'
                            : 'text-dim',
                      ].join(' ')}
                    >
                      {col.timeLabel}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {bandsWithRows.map(({ meta, rows }) => {
                const isCollapsed = Boolean(collapsedBands[meta.id]);
                const bc = model.bandCounts[meta.id];
                return (
                  <Fragment key={meta.id}>
                    {/* Collapsible Clinical Band Header Row */}
                    <tr
                      ref={(el) => {
                        bandRowRefs.current[meta.id] = el;
                      }}
                      className="bg-[var(--bg-well)] cursor-pointer select-none"
                      onClick={() => toggleBand(meta.id)}
                    >
                      <td
                        colSpan={3}
                        className="sticky left-0 z-10 bg-[var(--bg-well)] px-2.5 py-1.5 border-b border-r border-edge/40 shadow-[2px_0_6px_rgba(0,0,0,0.08)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-info">
                            {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                            {meta.label}
                          </span>
                          <span className="font-data text-[9.5px] text-dim tabular-nums">
                            {rows.length}
                            {bc.abnormals > 0 && (
                              <span className={bc.criticals > 0 ? 'text-crimson ml-1.5 font-bold' : 'text-amber ml-1.5 font-bold'}>
                                · {bc.abnormals} abn
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td
                        colSpan={orderedColumns.length}
                        className="bg-[var(--bg-well)] border-b border-edge/30"
                      />
                    </tr>

                    {/* Data Rows inside Band */}
                    {!isCollapsed &&
                      rows.map((row, rowIdx) => {
                        const isRowHov = hoveredCoord?.rowKey === row.rowKey;
                        const isRowFocused = focusedCell?.rowKey === row.rowKey;
                        const zebraBg =
                          rowIdx % 2 === 1
                            ? 'bg-[var(--bg-surface-elevated)]/45'
                            : 'bg-[var(--bg-surface)]';
                        const frozenBg = isRowHov || isRowFocused
                          ? 'bg-[var(--bg-surface-hover)]'
                          : rowIdx % 2 === 1
                            ? 'bg-[var(--bg-surface-elevated)]'
                            : 'bg-[var(--bg-surface)]';

                        return (
                          <tr key={row.rowKey} className={zebraBg}>
                            {/* Frozen Col 1: Clinical Parameter Name */}
                            <td
                              title={`${row.label} (LOINC ${row.primaryLoinc})`}
                              className={`sticky left-0 z-10 ${frozenBg} w-[178px] min-w-[178px] max-w-[178px] px-2.5 py-1.5 border-b border-r border-edge/25 transition-colors`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`truncate ${
                                    row.hasCritical
                                      ? 'font-bold text-crimson'
                                      : row.abnormalCount > 0
                                        ? 'font-semibold text-bright'
                                        : 'font-medium text-bright/90'
                                  }`}
                                >
                                  {row.label}
                                </span>
                              </div>
                            </td>

                            {/* Frozen Col 2: Units & Reference Range (NIST spatial proximity) */}
                            <td
                              className={`sticky left-[178px] z-10 ${frozenBg} w-[96px] min-w-[96px] max-w-[96px] px-2 py-1.5 text-right font-data text-[9.5px] text-dim border-b border-r border-edge/25 whitespace-nowrap overflow-hidden text-ellipsis transition-colors`}
                              title={`${row.unit ? `${row.unit} · ` : ''}Ref ${row.refText}`}
                            >
                              <div className="leading-tight truncate">{row.refText}</div>
                              {row.unit && (
                                <div className="text-[8.5px] text-ghost leading-tight truncate">
                                  {row.unit}
                                </div>
                              )}
                            </td>

                            {/* Frozen Col 3: Micro-Sparkline & Trend Trigger */}
                            <td
                              className={`sticky left-[274px] z-10 ${frozenBg} w-[66px] min-w-[66px] max-w-[66px] px-1 py-1 text-center border-b border-r border-edge/45 shadow-[2px_0_6px_rgba(0,0,0,0.10)] transition-colors`}
                            >
                              <button
                                type="button"
                                onClick={() => onTrend?.(row.primaryLoinc, row.label)}
                                className="w-full flex items-center justify-center rounded hover:bg-[var(--sig-info-soft)] py-0.5 transition-colors"
                                title={`Open ${row.label} trend graph`}
                                aria-label={`Trend ${row.label}`}
                              >
                                <MiniTrendSpark row={row} />
                              </button>
                            </td>

                            {/* Timestamp Value Cells */}
                            {orderedColumns.map((col) => {
                              const cell = row.cells.get(col.colKey);
                              const isColHov = hoveredCoord?.colKey === col.colKey;
                              const isFocused =
                                focusedCell?.rowKey === row.rowKey &&
                                focusedCell?.colKey === col.colKey;

                              if (!cell) {
                                return (
                                  <td
                                    key={col.colKey}
                                    onMouseEnter={() =>
                                      setHoveredCoord({ rowKey: row.rowKey, colKey: col.colKey })
                                    }
                                    onMouseLeave={() => setHoveredCoord(null)}
                                    onClick={() =>
                                      setFocusedCell({ rowKey: row.rowKey, colKey: col.colKey })
                                    }
                                    className={[
                                      'w-[94px] min-w-[94px] max-w-[94px] px-1.5 py-1.5 text-center font-data text-ghost/35 border-b border-r border-edge/20 cursor-pointer select-none transition-colors',
                                      isFocused
                                        ? 'ring-2 ring-inset ring-info bg-[var(--sig-info-soft)]/40'
                                        : isRowHov || isColHov
                                          ? 'bg-[var(--bg-surface-hover)]/65'
                                          : '',
                                    ].join(' ')}
                                  >
                                    ·
                                  </td>
                                );
                              }

                              const deltaStr =
                                cell.deltaFromPrior != null && Math.abs(cell.deltaFromPrior) >= 0.05
                                  ? ` (${cell.deltaFromPrior > 0 ? '+' : ''}${cell.deltaFromPrior})`
                                  : '';
                              const tooltip = `${row.label}: ${cell.display} ${row.unit}${cell.flagLabel ? ` [${cell.flagLabel}]` : ''}${cell.secondaryNote ? ` · ${cell.secondaryNote}` : ''}${deltaStr} · Ref ${row.refText} · ${col.dateLabel} ${col.timeLabel}`;

                              return (
                                <td
                                  key={col.colKey}
                                  title={tooltip}
                                  onMouseEnter={() =>
                                    setHoveredCoord({ rowKey: row.rowKey, colKey: col.colKey })
                                  }
                                  onMouseLeave={() => setHoveredCoord(null)}
                                  onClick={() =>
                                    setFocusedCell({ rowKey: row.rowKey, colKey: col.colKey })
                                  }
                                  onDoubleClick={() => onTrend?.(row.primaryLoinc, row.label)}
                                  aria-label={
                                    cell.flagLabel
                                      ? `${row.label} ${cell.display} ${cell.flagLabel}`
                                      : undefined
                                  }
                                  className={[
                                    'w-[94px] min-w-[94px] max-w-[94px] px-1.5 py-1.5 text-center font-data tabular-nums border-b border-r border-edge/20 cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transition-colors',
                                    cellToneClasses(cell.severity),
                                    isFocused
                                      ? 'ring-2 ring-inset ring-info'
                                      : isRowHov || isColHov
                                        ? 'brightness-110'
                                        : '',
                                  ].join(' ')}
                                >
                                  <span className="inline-flex items-center justify-center gap-1 max-w-full overflow-hidden">
                                    <span className="truncate">{cell.display}</span>
                                    {cell.flagLabel && (
                                      <span
                                        className={`text-[8.5px] font-extrabold leading-none px-1 py-[1px] rounded ${
                                          cell.severity === 'critical_high' ||
                                          cell.severity === 'critical_low'
                                            ? 'bg-crimson text-white'
                                            : cell.severity === 'high'
                                              ? 'bg-amber/25 text-amber'
                                              : 'bg-info/25 text-info'
                                        }`}
                                      >
                                        {cell.flagLabel}
                                      </span>
                                    )}
                                  </span>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Epic-Style Row Info & Focused Cell Inspector Bar ──────────────── */}
      {inspectedRow && inspectedCol && (
        <div className="neo-well px-3 py-1.5 flex items-center justify-between gap-3 flex-wrap text-[11px]">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-info">
              Row Info
            </span>
            <span className="font-bold text-bright">{inspectedRow.label}</span>
            <span className="font-data text-[10px] text-ghost">
              LOINC {inspectedRow.primaryLoinc}
            </span>
            <span className="text-ghost">·</span>
            <span className="font-data text-dim">
              {inspectedCol.dateLabel} {inspectedCol.timeLabel}
            </span>
            {inspectedCell ? (
              <>
                <span className="text-ghost">·</span>
                <span
                  className={`font-data font-bold tabular-nums ${
                    inspectedCell.severity === 'critical_high' ||
                    inspectedCell.severity === 'critical_low'
                      ? 'text-crimson'
                      : inspectedCell.severity === 'high'
                        ? 'text-amber'
                        : inspectedCell.severity === 'low'
                          ? 'text-info'
                          : 'text-bright'
                  }`}
                >
                  {inspectedCell.display} {inspectedRow.unit}
                  {inspectedCell.flagLabel ? ` (${inspectedCell.flagLabel})` : ''}
                </span>
                {inspectedCell.secondaryNote && (
                  <span className="sig-chip info font-data text-[9.5px]">
                    {inspectedCell.secondaryNote}
                  </span>
                )}
                {inspectedCell.deltaFromPrior != null &&
                  Math.abs(inspectedCell.deltaFromPrior) >= 0.05 && (
                    <span className="font-data text-[10px] text-dim tabular-nums">
                      Δ {inspectedCell.deltaFromPrior > 0 ? '+' : ''}
                      {inspectedCell.deltaFromPrior} vs prior
                    </span>
                  )}
              </>
            ) : (
              <span className="text-ghost">No value recorded at this timestamp</span>
            )}
            <span className="font-data text-[10px] text-ghost">
              Ref: {inspectedRow.refText}
            </span>
          </div>

          {onTrend && inspectedRow.sparkPoints.length >= 2 && (
            <button
              type="button"
              onClick={() => onTrend(inspectedRow.primaryLoinc, inspectedRow.label)}
              className="neo-btn py-0.5 px-2.5 text-[10.5px] flex-shrink-0"
            >
              <TrendingUp size={11} className="text-info" aria-hidden="true" />
              <span>Trend Graph</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
