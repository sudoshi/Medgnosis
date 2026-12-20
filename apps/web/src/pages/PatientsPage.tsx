// =============================================================================
// Medgnosis Web — Patient Management (Quiet-Precision Tabular Roster)
// Population directory with inline risk-tier filtering and 1-click drill-down
// straight into Tier 2 Patient Cockpit (/patients/:id).
// =============================================================================

import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Users,
  Search,
  ChevronRight,
  ArrowUpDown,
  X,
} from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '../services/api.js';
import { formatDate, calcAge } from '../utils/time.js';
import { PatientAvatar, getInitialsFromParts } from '../components/PatientAvatar.js';
import { Pagination } from '../components/Pagination.js';
import { QueryError } from '../components/QueryError.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';

interface PatientRow {
  id: number;
  first_name: string;
  last_name: string;
  mrn: string;
  date_of_birth: string;
  gender: string;
}

function formatGender(g: string): string {
  if (!g) return '—';
  if (g.toUpperCase().startsWith('M')) return 'Male';
  if (g.toUpperCase().startsWith('F')) return 'Female';
  return g;
}

type RiskFilter = 'low' | 'moderate' | 'high' | 'critical';
type CohortFilter = 'eligible' | 'compliant' | 'noncompliant';

const RISK_OPTIONS: Array<{ id: RiskFilter | 'all'; label: string; tone?: string }> = [
  { id: 'all', label: 'All' },
  { id: 'critical', label: 'Critical', tone: 'critical' },
  { id: 'high', label: 'High', tone: 'caution' },
  { id: 'moderate', label: 'Moderate', tone: 'info' },
  { id: 'low', label: 'Low', tone: 'optimal' },
];

function normalizeRiskParam(value: string | null): RiskFilter | undefined {
  const normalized = value?.toLowerCase();
  if (normalized === 'medium' || normalized === 'moderate') return 'moderate';
  if (normalized === 'low' || normalized === 'high' || normalized === 'critical') return normalized;
  return undefined;
}

function normalizeCohortParam(value: string | null): CohortFilter | undefined {
  const normalized = value?.toLowerCase();
  if (normalized === 'eligible' || normalized === 'compliant' || normalized === 'noncompliant') return normalized;
  return undefined;
}

function formatCohortFilter(cohort: CohortFilter): string {
  if (cohort === 'noncompliant') return 'Non-compliant';
  return `${cohort.charAt(0).toUpperCase()}${cohort.slice(1)}`;
}

export function PatientsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const riskLevel = normalizeRiskParam(searchParams.get('risk_level') ?? searchParams.get('risk'));
  const measure = searchParams.get('measure')?.trim() || undefined;
  const cohort = normalizeCohortParam(searchParams.get('cohort'));
  const hasUrlFilters = Boolean(riskLevel || measure);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [riskLevel, measure, cohort]);

  const setRiskParam = (nextRisk: RiskFilter | 'all') => {
    const next = new URLSearchParams(searchParams);
    next.delete('risk');
    if (nextRisk === 'all') {
      next.delete('risk_level');
    } else {
      next.set('risk_level', nextRisk);
    }
    setSearchParams(next);
    setPage(1);
  };

  const clearUrlFilter = (filter: 'risk' | 'measure') => {
    const next = new URLSearchParams(searchParams);
    if (filter === 'risk') {
      next.delete('risk');
      next.delete('risk_level');
    } else {
      next.delete('measure');
      next.delete('cohort');
    }
    setSearchParams(next);
    setPage(1);
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['patients', debouncedSearch, page, riskLevel, measure, cohort],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), per_page: '20' });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (riskLevel) params.set('risk_level', riskLevel);
      if (measure) params.set('measure', measure);
      if (measure && cohort) params.set('cohort', cohort);
      return api.get<PatientRow[]>(`/patients?${params}`);
    },
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const patients = data?.data ?? [];
  const meta = data?.meta;
  const totalPages = meta?.total_pages ?? 1;
  const from = meta ? (meta.page - 1) * meta.per_page + 1 : 1;
  const to = meta ? Math.min(meta.page * meta.per_page, meta.total) : patients.length;

  return (
    <div className="space-y-3">
      {/* Compact 44px Suite Header with Inline Population KPIs */}
      <SuitePageHeader
        eyebrow="Population Registry"
        title="Patient Management"
        icon={<Users size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <>
            <span className="sig-chip info font-data tabular-nums">
              {isLoading ? '…' : `${(meta?.total ?? 0).toLocaleString()} Patients`}
            </span>
            {!isLoading && meta && meta.total > 0 && (
              <span className="sig-chip nominal font-data tabular-nums hidden md:inline-flex">
                {from.toLocaleString()}–{to.toLocaleString()} · Pg {meta.page}/{totalPages.toLocaleString()}
              </span>
            )}
          </>
        }
        actions={
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Compact Search Well */}
            <div className="neo-well flex items-center gap-1.5 h-7 px-2.5 w-52">
              <Search size={12} className="text-ghost flex-shrink-0" aria-hidden="true" />
              <input
                type="text"
                placeholder="Search name or MRN…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                autoComplete="off"
                spellCheck={false}
                aria-label="Search patients"
                className="w-full bg-transparent text-[11.5px] text-bright placeholder:text-ghost focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  className="text-ghost hover:text-bright"
                  aria-label="Clear search"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* 1-Click Risk Band Filter Pills */}
            <div className="tier-switcher" role="group" aria-label="Filter by risk level">
              {RISK_OPTIONS.map((opt) => {
                const active = opt.id === 'all' ? !riskLevel : riskLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRiskParam(opt.id)}
                    className={`tier-tab text-[10.5px] py-0.5 px-2 ${active ? 'is-active' : ''}`}
                  >
                    {opt.tone && <span className={`beacon ${opt.tone}`} aria-hidden="true" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {measure && (
              <button
                type="button"
                onClick={() => clearUrlFilter('measure')}
                className="neo-btn py-0.5 px-2 text-[10.5px] is-active"
                aria-label="Clear measure filter"
              >
                <span className="max-w-[180px] truncate">
                  {measure}
                  {cohort ? ` · ${formatCohortFilter(cohort)}` : ''}
                </span>
                <X size={11} aria-hidden="true" />
              </button>
            )}
          </div>
        }
      />

      {/* High-Density Clinical Patient Roster */}
      <div className="neo-surface p-0 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent bg-[var(--bg-surface-elevated)] border-edge/30">
              <TableHead className="text-[10px] font-extrabold uppercase tracking-[0.07em]">
                <span className="inline-flex items-center gap-1.5">
                  Patient
                  <ArrowUpDown size={10} strokeWidth={2} className="text-ghost/50" aria-hidden="true" />
                </span>
              </TableHead>
              <TableHead className="text-[10px] font-extrabold uppercase tracking-[0.07em]">MRN</TableHead>
              <TableHead className="text-[10px] font-extrabold uppercase tracking-[0.07em]">
                <span className="inline-flex items-center gap-1.5">
                  DOB
                  <ArrowUpDown size={10} strokeWidth={2} className="text-ghost/50" aria-hidden="true" />
                </span>
              </TableHead>
              <TableHead className="text-right text-[10px] font-extrabold uppercase tracking-[0.07em]">Age</TableHead>
              <TableHead className="text-[10px] font-extrabold uppercase tracking-[0.07em]">Sex</TableHead>
              <TableHead className="w-8" aria-label="Open" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {isLoading &&
              Array.from({ length: 12 }).map((_, i) => (
                <TableRow key={`sk-${i}`} className="hover:bg-transparent">
                  <TableCell className="py-2">
                    <div className="flex items-center gap-2.5">
                      <div className="skeleton w-6 h-6 rounded-full flex-shrink-0" />
                      <div className="skeleton h-3 w-40 rounded" />
                    </div>
                  </TableCell>
                  <TableCell className="py-2"><div className="skeleton h-3 w-20 rounded" /></TableCell>
                  <TableCell className="py-2"><div className="skeleton h-3 w-24 rounded" /></TableCell>
                  <TableCell className="py-2"><div className="skeleton h-3 w-8 rounded ml-auto" /></TableCell>
                  <TableCell className="py-2"><div className="skeleton h-3 w-12 rounded" /></TableCell>
                  <TableCell className="py-2" />
                </TableRow>
              ))}

            {!isLoading &&
              !isError &&
              patients.map((p) => {
                const age = calcAge(p.date_of_birth);
                const dob = formatDate(p.date_of_birth);
                const gender = formatGender(p.gender);

                return (
                  <TableRow
                    key={p.id}
                    onClick={() => navigate(`/patients/${p.id}`)}
                    className="cursor-pointer border-l-2 border-l-transparent hover:border-l-info group"
                  >
                    <TableCell className="py-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PatientAvatar
                          initials={getInitialsFromParts(p.first_name, p.last_name)}
                          seed={p.id}
                          size="xs"
                        />
                        <span className="text-xs font-semibold text-bright whitespace-nowrap group-hover:text-info transition-colors">
                          {p.last_name}, {p.first_name}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="py-2 font-data text-[11px] text-dim tabular-nums whitespace-nowrap">
                      {p.mrn || '—'}
                    </TableCell>

                    <TableCell className="py-2 font-data text-[11px] text-bright tabular-nums whitespace-nowrap">
                      {dob}
                    </TableCell>

                    <TableCell className="py-2 font-data text-[11px] text-dim tabular-nums text-right whitespace-nowrap">
                      {age !== null ? `${age}` : '—'}
                    </TableCell>

                    <TableCell className="py-2 text-[11px] text-dim whitespace-nowrap">
                      {gender}
                    </TableCell>

                    <TableCell className="py-2 w-8 text-right">
                      <ChevronRight
                        size={14}
                        strokeWidth={1.6}
                        className="text-ghost group-hover:text-info transition-colors"
                        aria-hidden="true"
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
          </TableBody>
        </Table>

        {!isLoading && isError && (
          <div className="p-4">
            <QueryError what="the patient population" onRetry={() => void refetch()} />
          </div>
        )}

        {!isLoading && !isError && patients.length === 0 && (
          <div className="empty-state py-14">
            <p className="empty-state-title">No patients found</p>
            {search ? (
              <p className="empty-state-desc">
                No results for <span className="text-bright font-medium">&quot;{search}&quot;</span>.
              </p>
            ) : hasUrlFilters ? (
              <p className="empty-state-desc">No patients match the active filters.</p>
            ) : (
              <p className="empty-state-desc">No patients are available in the system.</p>
            )}
          </div>
        )}
      </div>

      {meta && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={setPage}
          totalItems={meta.total}
          perPage={meta.per_page}
          itemLabel="patients"
        />
      )}
    </div>
  );
}
