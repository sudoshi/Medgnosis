// =============================================================================
// Medgnosis Web — Population Finder hooks (TanStack Query)
// Supports 81-condition domain/tier filters, V28 RAF metadata, compliance flags,
// and on-demand cohort-scoped 4-tier scans.
// =============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api.js';

export interface FinderCandidate {
  candidate_id: number;
  patient_id: number;
  patient_name: string;
  pass: number;
  finding_type: string;
  current_icd10: string | null;
  suggested_icd10: string;
  suggested_name: string;
  evidence: Record<string, unknown> & { egfr?: number; bmi?: number; observed_at?: string | null };
  confidence: string;
  status: string;
  created_date: string;
  condition_id?: string | null;
  evidence_tier?: string | null;
  incremental_raf?: number | string | null;
  compliance_flags?: string[] | null;
  domain?: string | null;
  primary_hcc?: string | null;
  detector_tier?: 'A' | 'B' | 'C' | 'D' | null;
  oig_audit_risk?: boolean | null;
  requires_pathology_conf?: boolean | null;
  non_mapping_correction?: boolean | null;
}

export interface FinderFilterParams {
  status?: string;
  domain?: string;
  tier?: string;
}

export function usePopulationFinder(params: string | FinderFilterParams = 'pending') {
  const opts: FinderFilterParams = typeof params === 'string' ? { status: params } : params;
  const qs = new URLSearchParams({
    status: opts.status ?? 'pending',
    per_page: '100',
  });
  if (opts.domain && opts.domain !== 'all') qs.set('domain', opts.domain);
  if (opts.tier && opts.tier !== 'all') qs.set('tier', opts.tier);
  const queryStr = qs.toString();

  return useQuery({
    queryKey: ['population-finder', queryStr],
    queryFn: () => api.get<FinderCandidate[]>(`/population-finder?${queryStr}`),
    staleTime: 60_000,
  });
}

type DismissReason = 'does_not_have' | 'snooze';

export interface TierCVerifyResult {
  candidatePairsFound: number;
  verifiedCount: number;
  llmVerified: number;
  affirmed: number;
  vetoedUnverifiedSpan: number;
  vetoedNegation: number;
  fallbackDeterministic: number;
  inserted: number;
  dryRun: boolean;
  elapsedMs: number;
}

export interface ExpandedScanResult {
  scanned: number;
  detected: number;
  inserted: number;
  byDomain: Record<string, number>;
  byTier: Record<string, number>;
}

export function useFinderActions() {
  const queryClient = useQueryClient();
  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['population-finder'] });
  };

  const accept = useMutation({
    mutationFn: (id: number) => api.post(`/population-finder/${id}/accept`),
    onSuccess: invalidate,
  });

  const reject = useMutation({
    mutationFn: (id: number) => api.post(`/population-finder/${id}/reject`),
    onSuccess: invalidate,
  });

  const dismiss = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: DismissReason }) =>
      api.post(`/population-finder/${id}/dismiss`, { reason }),
    onSuccess: invalidate,
  });

  const runExpanded = useMutation({
    mutationFn: (limit: number) => api.post<ExpandedScanResult>('/population-finder/run-expanded', { limit }),
    onSuccess: invalidate,
  });

  const verifyTierC = useMutation({
    mutationFn: (opts?: { maxVerifications?: number; dryRun?: boolean }) =>
      api.post<TierCVerifyResult>('/population-finder/verify-tier-c', opts ?? { maxVerifications: 20 }),
    onSuccess: invalidate,
  });

  return { accept, reject, dismiss, runExpanded, verifyTierC };
}
