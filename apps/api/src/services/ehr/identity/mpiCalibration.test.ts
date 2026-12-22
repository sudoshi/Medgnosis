// =============================================================================
// Unit tests — SanteMPI Phase 1 MatchConfiguration Calibration Harness (GC-22)
// Evaluates probabilistic match policy across a labeled benchmark set covering:
//   - True matches (exact & minor typo/transposition)
//   - Twin / same-household near-misses (MUST NOT auto-attach -> overlay safety!)
//   - Unrelated patients (MUST reject cleanly)
// Keeps live auto-attach disabled unless score >= 0.90 AND grade === 'certain'.
// =============================================================================

import { describe, expect, it } from 'vitest';
import { decideProbabilisticMatch, type ProbabilisticThresholds } from './probabilisticMatch.js';
import type { MpiCandidate } from './mpiClient.js';

interface LabeledPair {
  id: string;
  category: 'true_match_certain' | 'true_match_typo' | 'twin_near_miss' | 'household_near_miss' | 'unrelated';
  candidate: MpiCandidate;
  expectedAction: 'attach' | 'review' | 'none';
}

const DEFAULT_THRESHOLDS: ProbabilisticThresholds = {
  autoThreshold: 0.9,
  reviewThreshold: 0.6,
  requireCertainGradeForAuto: true,
};

const CALIBRATION_SET: readonly LabeledPair[] = [
  {
    id: 'pair-01-exact-multi-attr',
    category: 'true_match_certain',
    candidate: { masterIdentifier: 'MPI-1001', score: 0.98, grade: 'certain' },
    expectedAction: 'attach',
  },
  {
    id: 'pair-02-minor-address-change',
    category: 'true_match_certain',
    candidate: { masterIdentifier: 'MPI-1002', score: 0.92, grade: 'certain' },
    expectedAction: 'attach',
  },
  {
    id: 'pair-03-name-transposition',
    category: 'true_match_typo',
    candidate: { masterIdentifier: 'MPI-1003', score: 0.84, grade: 'probable' },
    expectedAction: 'review',
  },
  {
    id: 'pair-04-twin-same-dob-address-diff-given',
    category: 'twin_near_miss',
    // Even if demographic score is high (0.91), SanteMPI grades twins 'probable' (never 'certain')
    candidate: { masterIdentifier: 'MPI-2001', score: 0.91, grade: 'probable' },
    expectedAction: 'review',
  },
  {
    id: 'pair-05-household-parent-child-jr-sr',
    category: 'household_near_miss',
    candidate: { masterIdentifier: 'MPI-2002', score: 0.72, grade: 'possible' },
    expectedAction: 'review',
  },
  {
    id: 'pair-06-unrelated-low-score',
    category: 'unrelated',
    candidate: { masterIdentifier: 'MPI-3001', score: 0.28, grade: 'certainly-not' },
    expectedAction: 'none',
  },
  {
    id: 'pair-07-unrelated-borderline',
    category: 'unrelated',
    candidate: { masterIdentifier: 'MPI-3002', score: 0.59, grade: 'possible' },
    expectedAction: 'none',
  },
];

describe('SanteMPI Phase 1 MatchConfiguration calibration benchmark (GC-22)', () => {
  it('achieves 0% false auto-merge (overlay) rate and 100% expected routing across the labeled calibration set', () => {
    let falseAutoMerges = 0;

    for (const pair of CALIBRATION_SET) {
      const decision = decideProbabilisticMatch([pair.candidate], DEFAULT_THRESHOLDS);
      expect(decision.action, `${pair.id} (${pair.category})`).toBe(pair.expectedAction);

      if (
        decision.action === 'attach' &&
        pair.category !== 'true_match_certain' &&
        pair.category !== 'true_match_typo'
      ) {
        falseAutoMerges += 1;
      }
    }

    expect(falseAutoMerges).toBe(0);
  });

  it('never auto-merges twins or high-score probable candidates when requireCertainGradeForAuto is true', () => {
    const decision = decideProbabilisticMatch(
      [{ masterIdentifier: 'MPI-TWIN', score: 0.96, grade: 'probable' }],
      DEFAULT_THRESHOLDS,
    );
    expect(decision.action).toBe('review');
  });
});
