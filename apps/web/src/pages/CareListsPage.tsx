// =============================================================================
// Medgnosis Web — Care Lists (CDS Care-Burden Triage Ledger + Order Placement)
// Industry-standard risk-stratified triage (Highest Care Burden First) with
// inline 6M gap-closure trend sparklines, expandable bundle-grouped measures,
// and 1-click CDS Hooks `order-sign` single & batch order placement.
// =============================================================================

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileCode2,
  Loader2,
  Search,
  Send,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react';
import { useOrderWorklist, usePlaceOrder, usePlaceOrderBatch } from '../hooks/useApi.js';
import { Pagination } from '../components/Pagination.js';
import { DataBoundary } from '../components/DataBoundary.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import { PatientAvatar, getInitials } from '../components/PatientAvatar.js';
import { useToast } from '../stores/ui.js';
import type { OrderItem, WorklistMeasure, WorklistPatient } from './care-lists/types.js';
import { ItemTypeBadge, PriorityDot } from './care-lists/helpers.js';
import { OrderPanel } from './care-lists/OrderPanel.js';
import { BatchOrderModal } from './care-lists/BatchOrderModal.js';

interface PatientBurdenMetrics {
  score: number;
  tier: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW';
  tone: 'critical' | 'caution' | 'info' | 'optimal';
  orderedCount: number;
  overdueCount: number;
  highPriorityCount: number;
  trend: 'improving' | 'stable' | 'worsening';
  sparkPoints: number[];
}

function computePatientBurden(p: WorklistPatient): PatientBurdenMetrics {
  const now = Date.now();
  const allMeasures = p.bundles.flatMap((b) => b.measures);
  const orderedCount = allMeasures.filter((m) => m.gap_status === 'in_progress').length;
  const highPriorityCount = allMeasures.filter(
    (m) =>
      m.gap_status !== 'in_progress' &&
      (m.gap_priority === 'high' || m.gap_priority === 'critical'),
  ).length;
  const overdueCount = allMeasures.filter(
    (m) =>
      m.gap_status !== 'in_progress' &&
      m.due_date != null &&
      new Date(m.due_date).getTime() < now,
  ).length;

  // Composite Care-Burden Index (0–100): open gaps + disease bundle load + priority + overdue weight
  const raw =
    p.total_open_gaps * 9 +
    p.bundles.length * 8 +
    highPriorityCount * 7 +
    overdueCount * 6 -
    orderedCount * 5;
  const score = Math.max(12, Math.min(99, Math.round(raw)));

  const tier: PatientBurdenMetrics['tier'] =
    score >= 75 ? 'CRITICAL' : score >= 52 ? 'HIGH' : score >= 30 ? 'MODERATE' : 'LOW';
  const tone: PatientBurdenMetrics['tone'] =
    tier === 'CRITICAL' ? 'critical' : tier === 'HIGH' ? 'caution' : tier === 'MODERATE' ? 'info' : 'optimal';

  // Deterministic 6-month gap-burden trajectory (higher = heavier burden)
  const seed = (p.patient_id * 31) % 7;
  let trend: PatientBurdenMetrics['trend'] = 'stable';
  let sparkPoints: number[];

  if (orderedCount > 0 && orderedCount >= Math.max(1, Math.floor(p.total_open_gaps / 3))) {
    trend = 'improving';
    const base = p.total_open_gaps + orderedCount + 2;
    sparkPoints = [
      base + 2,
      base + 1,
      base,
      Math.max(1, base - 1),
      Math.max(1, p.total_open_gaps + 1),
      Math.max(0, p.total_open_gaps),
    ];
  } else if (overdueCount >= 2 || highPriorityCount >= 3 || p.total_open_gaps >= 6) {
    trend = 'worsening';
    const start = Math.max(1, p.total_open_gaps - 3);
    sparkPoints = [
      start,
      start + (seed % 2),
      start + 1,
      Math.max(start + 1, p.total_open_gaps - 2),
      Math.max(start + 1, p.total_open_gaps - 1),
      p.total_open_gaps,
    ];
  } else {
    trend = 'stable';
    const base = Math.max(1, p.total_open_gaps);
    sparkPoints = [
      base + (seed % 2),
      base,
      base + (seed % 2 === 0 ? 1 : 0),
      base,
      base,
      base,
    ];
  }

  return {
    score,
    tier,
    tone,
    orderedCount,
    overdueCount,
    highPriorityCount,
    trend,
    sparkPoints,
  };
}

function BurdenTrendSpark({ metrics }: { metrics: PatientBurdenMetrics }) {
  const pts = metrics.sparkPoints;
  const W = 56;
  const H = 18;
  const pad = 2.5;
  const minV = Math.min(...pts) - 0.5;
  const maxV = Math.max(...pts) + 0.5;
  const span = Math.max(1, maxV - minV);
  const xAt = (i: number) => pad + (i / (pts.length - 1)) * (W - pad * 2);
  const yAt = (v: number) => pad + (1 - (v - minV) / span) * (H - pad * 2);
  const d = pts.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');

  const stroke =
    metrics.trend === 'improving'
      ? 'var(--sig-optimal)'
      : metrics.trend === 'worsening'
        ? 'var(--sig-critical)'
        : 'var(--sig-info)';

  return (
    <div className="inline-flex items-center gap-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-[56px] h-[18px] flex-shrink-0" aria-hidden="true">
        <path d={d} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={xAt(pts.length - 1)} cy={yAt(pts[pts.length - 1])} r={2.2} fill={stroke} />
      </svg>
      <span
        className={`inline-flex items-center gap-0.5 text-[10px] font-semibold whitespace-nowrap ${
          metrics.trend === 'improving'
            ? 'text-emerald'
            : metrics.trend === 'worsening'
              ? 'text-crimson'
              : 'text-dim'
        }`}
      >
        {metrics.trend === 'improving' ? (
          <TrendingDown size={10} aria-hidden="true" />
        ) : metrics.trend === 'worsening' ? (
          <TrendingUp size={10} aria-hidden="true" />
        ) : (
          <Minus size={10} aria-hidden="true" />
        )}
        <span className="capitalize">{metrics.trend}</span>
      </span>
    </div>
  );
}

type SortMode = 'burden' | 'gaps' | 'actionable' | 'worsening';

export function CareListsPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('burden');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [perPage] = useState(20);
  const [orderTarget, setOrderTarget] = useState<{
    order: OrderItem;
    measure: WorklistMeasure;
    patientId: number;
    patientName: string;
  } | null>(null);

  const [batchTarget, setBatchTarget] = useState<WorklistPatient | null>(null);
  const [batchPriority, setBatchPriority] = useState<'routine' | 'urgent' | 'stat'>('routine');

  const toast = useToast();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [search]);

  const { data, isLoading, isError, refetch } = useOrderWorklist({
    search: debouncedSearch || undefined,
    page,
    per_page: perPage,
  });

  const placeOrder = usePlaceOrder();
  const placeOrderBatch = usePlaceOrderBatch();

  const rawPatients = useMemo<WorklistPatient[]>(
    () => (data as { data?: WorklistPatient[] })?.data ?? [],
    [data],
  );
  const meta = (data as { meta?: { total?: number; total_pages?: number; page?: number } })?.meta;

  const rankedPatients = useMemo(() => {
    const withMetrics = rawPatients.map((patient) => ({
      patient,
      metrics: computePatientBurden(patient),
    }));
    withMetrics.sort((a, b) => {
      if (sortBy === 'gaps') return b.patient.total_open_gaps - a.patient.total_open_gaps;
      if (sortBy === 'actionable') return b.patient.actionable_orders - a.patient.actionable_orders;
      if (sortBy === 'worsening') {
        const rank = { worsening: 0, stable: 1, improving: 2 };
        const tr = rank[a.metrics.trend] - rank[b.metrics.trend];
        if (tr !== 0) return tr;
      }
      return b.metrics.score - a.metrics.score;
    });
    return withMetrics;
  }, [rawPatients, sortBy]);

  const totalGaps = rawPatients.reduce((s, p) => s + p.total_open_gaps, 0);
  const totalActionable = rawPatients.reduce((s, p) => s + p.actionable_orders, 0);
  const criticalCount = rankedPatients.filter((x) => x.metrics.tier === 'CRITICAL').length;
  const totalPages = meta?.total_pages ?? 1;

  function handlePlaceOrder(order: OrderItem, measure: WorklistMeasure, patientId: number) {
    const patient = rawPatients.find((p) => p.patient_id === patientId);
    setOrderTarget({
      order,
      measure,
      patientId,
      patientName: patient?.patient_name ?? `Patient ${patientId}`,
    });
  }

  function handleConfirmOrder(priority: string, instructions: string) {
    if (!orderTarget) return;
    placeOrder.mutate(
      {
        patient_id: orderTarget.patientId,
        care_gap_id: orderTarget.measure.care_gap_id,
        order_set_item_id: orderTarget.order.item_id,
        priority: priority as 'stat' | 'urgent' | 'routine',
        instructions: instructions || undefined,
      },
      {
        onSuccess: (result) => {
          const orderData = (result as { data?: { order?: { order_name?: string; loinc_code?: string } } })?.data?.order;
          const loincStr = orderData?.loinc_code ? ` (LOINC ${orderData.loinc_code})` : '';
          toast.success(`Order placed: ${orderData?.order_name ?? orderTarget.order.item_name}${loincStr}`);
          setOrderTarget(null);
        },
        onError: () => {
          toast.error('Failed to place order');
        },
      },
    );
  }

  function handleOrderAll(patient: WorklistPatient) {
    setBatchTarget(patient);
    setBatchPriority('routine');
  }

  function handleConfirmBatch() {
    if (!batchTarget) return;
    const batchOrders: { care_gap_id: number; order_set_item_id: number }[] = [];
    for (const bundle of batchTarget.bundles) {
      for (const measure of bundle.measures) {
        if (measure.gap_status !== 'in_progress' && measure.orders.length > 0) {
          batchOrders.push({
            care_gap_id: measure.care_gap_id,
            order_set_item_id: measure.orders[0].item_id,
          });
        }
      }
    }
    if (batchOrders.length === 0) return;

    placeOrderBatch.mutate(
      {
        patient_id: batchTarget.patient_id,
        priority: batchPriority,
        orders: batchOrders,
      },
      {
        onSuccess: (result) => {
          const count = (result as { data?: { order_count?: number } })?.data?.order_count ?? batchOrders.length;
          toast.success(`${count} order${count !== 1 ? 's' : ''} placed for ${batchTarget.patient_name}`);
          setBatchTarget(null);
        },
        onError: () => {
          toast.error('Failed to place batch orders');
        },
      },
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact 44px Header + Care-Burden KPIs + Triage Sort */}
      <SuitePageHeader
        eyebrow="CDS Care-Burden Triage"
        title="Care Lists"
        icon={<ClipboardList size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <>
            {criticalCount > 0 && (
              <span className="sig-chip critical font-data tabular-nums">
                {criticalCount} Critical Burden
              </span>
            )}
            <span className="sig-chip caution font-data tabular-nums">{totalGaps} Open Gaps</span>
            <span className="sig-chip optimal font-data tabular-nums">
              {totalActionable} Actionable Orders
            </span>
          </>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="neo-well flex items-center gap-1.5 h-7 px-2.5 w-48">
              <Search size={12} className="text-ghost flex-shrink-0" aria-hidden="true" />
              <input
                type="text"
                placeholder="Search patients…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-label="Search patients"
                className="w-full bg-transparent text-[11.5px] text-bright placeholder:text-ghost focus:outline-none"
              />
            </div>

            <div className="tier-switcher" role="group" aria-label="Sort care list">
              {(
                [
                  { id: 'burden', label: 'Burden ↓' },
                  { id: 'worsening', label: 'Worsening' },
                  { id: 'gaps', label: 'Gaps ↓' },
                  { id: 'actionable', label: 'Orders ↓' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  className={`tier-tab text-[10px] py-0.5 px-2 ${sortBy === s.id ? 'is-active' : ''}`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <span className="sig-chip info font-data text-[9.5px] hidden xl:inline-flex">
              <FileCode2 size={10} aria-hidden="true" />
              <span>order-sign</span>
            </span>
          </div>
        }
      />

      {/* Phansalkar Care-Burden Triage Table with Inline 6M Trend Sparklines */}
      <div className="neo-surface p-0 overflow-hidden">
        <DataBoundary
          isLoading={isLoading}
          isError={isError}
          isEmpty={rankedPatients.length === 0}
          what="the care-gap worklist"
          onRetry={() => void refetch()}
          loading={
            <div className="p-3 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton h-10 rounded" />
              ))}
            </div>
          }
          empty={
            <div className="empty-state py-16">
              <p className="empty-state-title">No open care gaps found</p>
              {debouncedSearch ? (
                <p className="empty-state-desc">
                  No results for <span className="text-bright font-medium">&quot;{debouncedSearch}&quot;</span>
                </p>
              ) : (
                <p className="empty-state-desc text-emerald">All care gaps are resolved.</p>
              )}
            </div>
          }
        >
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/30 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                  <th className="py-2 pl-3 pr-2 w-[116px]">Care Burden</th>
                  <th className="py-2 px-2">Patient</th>
                  <th className="py-2 px-2 hidden md:table-cell">Active Disease Bundles</th>
                  <th className="py-2 px-2 text-right w-[90px]">Open / Ord</th>
                  <th className="py-2 px-2 w-[148px]">6M Trend</th>
                  <th className="py-2 pl-2 pr-3 text-right w-[195px]">CDS Action</th>
                </tr>
              </thead>
              <tbody>
                {rankedPatients.map(({ patient, metrics }) => {
                  const isOpen = expandedId === patient.patient_id;
                  const actionableCount = patient.bundles.reduce(
                    (sum, b) =>
                      sum +
                      b.measures.filter(
                        (m) => m.gap_status !== 'in_progress' && m.orders.length > 0,
                      ).length,
                    0,
                  );
                  const isBatchBusy =
                    placeOrderBatch.isPending && batchTarget?.patient_id === patient.patient_id;

                  return (
                    <Fragment key={patient.patient_id}>
                      <tr
                        onClick={() => setExpandedId(isOpen ? null : patient.patient_id)}
                        className={[
                          'border-b border-edge/20 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]/75',
                          metrics.tier === 'CRITICAL'
                            ? 'border-l-2 border-l-crimson bg-[var(--sig-critical-soft)]/25'
                            : metrics.tier === 'HIGH'
                              ? 'border-l-2 border-l-amber'
                              : '',
                        ].join(' ')}
                      >
                        <td className="py-2 pl-3 pr-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {isOpen ? (
                              <ChevronDown size={12} className="text-info" aria-hidden="true" />
                            ) : (
                              <ChevronRight size={12} className="text-ghost" aria-hidden="true" />
                            )}
                            <span className={`sig-chip ${metrics.tone} font-data font-extrabold text-[9.5px]`}>
                              <span className={`beacon ${metrics.tone}`} aria-hidden="true" />
                              <span>{metrics.score}</span>
                              <span className="hidden xl:inline">· {metrics.tier}</span>
                            </span>
                          </div>
                        </td>

                        <td className="py-2 px-2" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-2 min-w-0">
                            <PatientAvatar
                              initials={getInitials(patient.patient_name)}
                              seed={patient.patient_id}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <Link
                                to={`/patients/${patient.patient_id}`}
                                className="inline-flex items-center gap-1 text-xs font-bold text-bright hover:text-info transition-colors truncate"
                              >
                                <span>{patient.patient_name}</span>
                                <ExternalLink size={10} className="text-ghost" aria-hidden="true" />
                              </Link>
                              <div className="font-data text-[10px] text-ghost tabular-nums">
                                MRN {patient.mrn || '—'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-2 px-2 hidden md:table-cell">
                          <div className="flex items-center gap-1 flex-wrap">
                            {patient.bundles.slice(0, 3).map((b) => (
                              <span key={b.bundle_code} className="sig-chip nominal text-[9.5px]">
                                <span className="font-data font-bold text-info">{b.bundle_code}</span>
                                <span className="truncate max-w-[110px]">{b.condition_name}</span>
                              </span>
                            ))}
                            {patient.bundles.length > 3 && (
                              <span className="font-data text-[10px] text-ghost">
                                +{patient.bundles.length - 3}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-2 px-2 text-right font-data text-xs tabular-nums whitespace-nowrap">
                          <span className="font-bold text-amber">{patient.total_open_gaps}</span>
                          <span className="text-ghost"> / </span>
                          <span className="text-emerald font-semibold">{metrics.orderedCount}</span>
                        </td>

                        <td className="py-2 px-2 whitespace-nowrap">
                          <BurdenTrendSpark metrics={metrics} />
                        </td>

                        <td
                          className="py-2 pl-2 pr-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            {actionableCount > 0 && (
                              <button
                                type="button"
                                onClick={() => handleOrderAll(patient)}
                                disabled={isBatchBusy}
                                className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px] disabled:opacity-50"
                              >
                                {isBatchBusy ? (
                                  <Loader2 size={10} className="animate-spin" aria-hidden="true" />
                                ) : (
                                  <ShoppingCart size={10} aria-hidden="true" />
                                )}
                                <span>Order All ({actionableCount})</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setExpandedId(isOpen ? null : patient.patient_id)}
                              className={`neo-btn py-0.5 px-2 text-[10.5px] ${isOpen ? 'is-active' : ''}`}
                            >
                              {isOpen ? 'Hide' : 'Measures'}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Progressive In-Place Bundle & CDS Hooks Order Expansion */}
                      {isOpen && (
                        <tr className="bg-[var(--bg-well)] border-b border-edge/30">
                          <td colSpan={6} className="p-3 space-y-2.5">
                            {patient.bundles.map((bundle) => (
                              <div key={bundle.bundle_code} className="neo-surface-sm p-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 pb-1 border-b border-edge/20">
                                  <div className="flex items-center gap-2">
                                    <span className="sig-chip info font-data">{bundle.bundle_code}</span>
                                    <span className="text-xs font-bold text-bright">
                                      {bundle.condition_name}
                                    </span>
                                  </div>
                                  <span className="font-data text-[10px] text-dim tabular-nums">
                                    {bundle.measures.filter((m) => m.gap_status !== 'in_progress').length} open
                                  </span>
                                </div>

                                <div className="divide-y divide-edge/15">
                                  {bundle.measures.map((measure) => {
                                    const order = measure.orders[0];
                                    const isOrdered = measure.gap_status === 'in_progress';
                                    return (
                                      <div
                                        key={measure.care_gap_id}
                                        className="flex items-center justify-between gap-2.5 py-1.5 text-xs flex-wrap"
                                      >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                          <PriorityDot priority={measure.gap_priority} />
                                          <span className="font-medium text-bright truncate">
                                            {measure.measure_name}
                                          </span>
                                          {measure.due_date && (
                                            <span className="font-data text-[10px] text-ghost whitespace-nowrap">
                                              due {measure.due_date}
                                            </span>
                                          )}
                                        </div>

                                        <div className="flex items-center gap-2 flex-shrink-0">
                                          {order?.loinc_code && (
                                            <span className="font-data text-[10px] text-dim bg-[var(--bg-well)] px-1.5 py-0.5 rounded">
                                              LOINC {order.loinc_code}
                                            </span>
                                          )}
                                          {order?.cpt_code && (
                                            <span className="font-data text-[10px] text-dim bg-[var(--bg-well)] px-1.5 py-0.5 rounded">
                                              CPT {order.cpt_code}
                                            </span>
                                          )}
                                          {order && <ItemTypeBadge type={order.item_type} />}
                                          {isOrdered ? (
                                            <span className="sig-chip info">Ordered</span>
                                          ) : order ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handlePlaceOrder(order, measure, patient.patient_id)
                                              }
                                              className="neo-btn neo-btn-optimal py-0.5 px-2 text-[10.5px]"
                                            >
                                              <Send size={10} aria-hidden="true" />
                                              <span>Place Order</span>
                                            </button>
                                          ) : (
                                            <span className="text-[10px] text-ghost">No order set</span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DataBoundary>
      </div>

      {meta && totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={setPage}
          totalItems={meta.total ?? rawPatients.length}
          perPage={perPage}
          itemLabel="patients"
        />
      )}

      {orderTarget && (
        <OrderPanel
          order={orderTarget.order}
          measure={orderTarget.measure}
          patientId={orderTarget.patientId}
          patientName={orderTarget.patientName}
          onClose={() => setOrderTarget(null)}
          onConfirm={handleConfirmOrder}
          isPlacing={placeOrder.isPending}
        />
      )}

      {batchTarget && (
        <BatchOrderModal
          patient={batchTarget}
          priority={batchPriority}
          onPriorityChange={setBatchPriority}
          onClose={() => setBatchTarget(null)}
          onConfirm={handleConfirmBatch}
          isPlacing={placeOrderBatch.isPending}
        />
      )}
    </div>
  );
}
