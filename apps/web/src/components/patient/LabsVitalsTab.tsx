// =============================================================================
// Medgnosis — Labs & Vitals Clinical Flowsheet Host
// Opens directly into the Epic/Cerner Flowsheet Grid by default with a 1-click
// Compact List toggle and expandable single-analyte ObservationTrendChart.
// =============================================================================

import { useState } from 'react';
import { usePatientObservations } from '../../hooks/useApi.js';
import { QueryError } from '../QueryError.js';
import { FlowsheetGrid } from './FlowsheetGrid.js';
import { ObservationTrendChart } from './ObservationTrendChart.js';
import { Beaker, Grid3x3, TrendingUp, List, AlertTriangle } from 'lucide-react';

interface LabsVitalsTabProps {
  patientId: string;
  /** When hosted inside Organ Labs, omit the duplicate mode header and dock Grid|List inside the flowsheet toolbar */
  embedded?: boolean;
}

type ViewMode = 'flowsheet' | 'list';
type AbnormalFilter = 'all' | 'abnormal';

function formatDate(dateStr: string) {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function LabsVitalsTab({ patientId, embedded = false }: LabsVitalsTabProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('flowsheet');
  const [abnormalFilter, setAbnormalFilter] = useState<AbnormalFilter>('all');
  const [trendingCode, setTrendingCode] = useState<string | null>(null);
  const [trendingLabel, setTrendingLabel] = useState<string>('');

  // Only query the flat observation list when the user switches to Compact List mode
  const { data, isLoading, isError, refetch } = usePatientObservations(patientId, {
    limit: 200,
    enabled: viewMode === 'list',
  });

  const observations = ((Array.isArray(data?.data) ? data.data : []) as Array<{
    id: number;
    code: string;
    description: string | null;
    value: string | null;
    value_numeric: number | null;
    unit: string | null;
    reference_range: string | null;
    abnormal_flag: string | null;
    date: string;
  }>).filter((o) => o.code !== 'AETHERIS-PROFILE');

  const handleTrend = (code: string, label: string) => {
    setTrendingCode(code);
    setTrendingLabel(label);
  };

  const abnormalCount = observations.filter((o) => o.abnormal_flag === 'Y').length;
  const filteredObs =
    abnormalFilter === 'abnormal'
      ? observations.filter((o) => o.abnormal_flag === 'Y')
      : observations;

  const grouped = new Map<string, typeof observations>();
  for (const obs of filteredObs) {
    if (!grouped.has(obs.code)) grouped.set(obs.code, []);
    grouped.get(obs.code)!.push(obs);
  }
  const sortedGroups = [...grouped.entries()].sort((a, b) => {
    return new Date(b[1][0].date).getTime() - new Date(a[1][0].date).getTime();
  });

  const modeSwitcher = (
    <div className="tier-switcher" role="tablist" aria-label="Flowsheet display mode">
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'flowsheet'}
        onClick={() => setViewMode('flowsheet')}
        className={`tier-tab text-[10px] py-0.5 px-2 ${viewMode === 'flowsheet' ? 'is-active' : ''}`}
      >
        <Grid3x3 size={10} aria-hidden="true" />
        <span>Grid</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'list'}
        onClick={() => setViewMode('list')}
        className={`tier-tab text-[10px] py-0.5 px-2 ${viewMode === 'list' ? 'is-active' : ''}`}
      >
        <List size={10} aria-hidden="true" />
        <span>List</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-2.5">
      {/* Slim Mode Header (shown standalone or in Compact List mode; merged into toolbar when embedded in Flowsheet Grid) */}
      {(!embedded || viewMode === 'list') && (
        <div className="neo-surface px-3 py-1.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <Beaker size={13} strokeWidth={1.7} className="text-info flex-shrink-0" aria-hidden="true" />
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
              Clinical Flowsheet
            </span>
            <span className="text-xs font-bold text-bright">Labs, Vitals &amp; Assessments</span>
            {viewMode === 'list' && abnormalCount > 0 && (
              <button
                type="button"
                onClick={() => setAbnormalFilter(abnormalFilter === 'abnormal' ? 'all' : 'abnormal')}
                className={`neo-btn py-0.5 px-2 text-[10px] ${
                  abnormalFilter === 'abnormal' ? 'neo-btn-critical' : ''
                }`}
              >
                <AlertTriangle size={10} aria-hidden="true" />
                <span>{abnormalCount} abnormal</span>
              </button>
            )}
          </div>

          {modeSwitcher}
        </div>
      )}

      {/* Expandable Single-Analyte Trend Chart */}
      {trendingCode && (
        <ObservationTrendChart
          patientId={patientId}
          code={trendingCode}
          label={trendingLabel}
          onClose={() => setTrendingCode(null)}
        />
      )}

      {/* Default: Epic / Cerner Nursing & Clinical Review Flowsheet Grid */}
      {viewMode === 'flowsheet' && (
        <FlowsheetGrid
          patientId={patientId}
          onTrend={handleTrend}
          rightSlot={embedded ? modeSwitcher : undefined}
        />
      )}

      {/* Optional 1-Click Compact List View */}
      {viewMode === 'list' && (
        <>
          {isLoading && (
            <div className="neo-surface p-3 space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton h-8 rounded" />
              ))}
            </div>
          )}
          {isError && (
            <div className="neo-surface p-3">
              <QueryError what="labs and vitals" onRetry={() => void refetch()} />
            </div>
          )}
          {!isLoading && !isError && sortedGroups.length === 0 && (
            <div className="neo-surface p-6 text-center text-xs text-dim">
              No lab results or vitals recorded.
            </div>
          )}
          {!isLoading && !isError && sortedGroups.length > 0 && (
            <div className="neo-surface p-3">
              <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-x-6">
                {sortedGroups.map(([code, obs]) => {
                  const latest = obs[0];
                  const label = latest.description || code;
                  const isAbnormal = latest.abnormal_flag === 'Y';
                  const hasMultiple = obs.length > 1;

                  return (
                    <div
                      key={code}
                      className="flex items-center justify-between gap-3 py-2 border-b border-edge/15 last:border-0"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-bright truncate">{label}</p>
                        <div className="flex items-center gap-2 mt-0.5 font-data text-[10px] text-ghost">
                          <span>{code}</span>
                          {latest.reference_range && <span>· Ref {latest.reference_range}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 flex-shrink-0">
                        <div className="text-right">
                          <div className="flex items-center gap-1 justify-end">
                            <span
                              className={`font-data text-xs tabular-nums ${
                                isAbnormal ? 'text-crimson font-semibold' : 'text-bright'
                              }`}
                            >
                              {latest.value}
                              {latest.unit && (
                                <span className="text-ghost text-[9.5px] ml-1">{latest.unit}</span>
                              )}
                            </span>
                            {isAbnormal && (
                              <span className="sig-chip critical text-[8.5px] py-0 px-1">ABN</span>
                            )}
                          </div>
                          <div className="font-data text-[9.5px] text-ghost tabular-nums">
                            {formatDate(latest.date)}
                          </div>
                        </div>

                        {hasMultiple && (
                          <button
                            type="button"
                            onClick={() => handleTrend(code, label)}
                            className={`neo-btn p-1 ${trendingCode === code ? 'is-active' : ''}`}
                            title={`Trend ${label}`}
                          >
                            <TrendingUp size={12} strokeWidth={1.6} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
