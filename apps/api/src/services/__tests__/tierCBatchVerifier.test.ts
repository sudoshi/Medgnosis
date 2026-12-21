// =============================================================================
// Unit tests — Tier C/D MedGemma 2 Batch Note Verification Service
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockSql, mockVerify } = vi.hoisted(() => {
  const fn = vi.fn();
  const verify = vi.fn();
  return { mockSql: fn, mockVerify: verify };
});

vi.mock('@medgnosis/db', () => ({
  sql: Object.assign(mockSql, { unsafe: vi.fn(), json: (v: unknown) => v, array: (v: unknown) => v }),
}));

vi.mock('../aetherisClient.js', () => ({
  verifyTierCSuspectWithMedGemma: mockVerify,
}));

import { extractKeywordWindow, runTierCMedGemmaBatch } from '../tierCBatchVerifier.js';

describe('extractKeywordWindow', () => {
  it('centers excerpt around matched keyword', () => {
    const text = 'A'.repeat(500) + ' multiple metastatic hepatic lesions ' + 'B'.repeat(500);
    const excerpt = extractKeywordWindow(text, 'metastatic', 40);
    expect(excerpt).toContain('metastatic');
    expect(excerpt.length).toBeLessThan(120);
  });
});

describe('runTierCMedGemmaBatch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('verifies affirmative note hit, skips already-coded patient, respects dryRun', async () => {
    let call = 0;
    mockSql.mockImplementation(() => {
      call += 1;
      if (call === 1) {
        return Promise.resolve([
          {
            note_id: 'n1',
            patient_id: 10,
            note_date: '2026-06-01',
            text: 'CT demonstrates multiple metastatic liver lesions consistent with stage IV spread.',
          },
          {
            note_id: 'n2',
            patient_id: 11,
            note_date: '2026-06-02',
            text: 'Follow-up for known metastatic disease.',
          },
        ]);
      }
      if (call === 2 || call === 3) return Promise.resolve([]); // consult + diagnostic_report
      if (call === 4) return Promise.resolve([{ icd10_code: 'I10' }]); // pt 10 not coded for C77-C79
      if (call === 5) return Promise.resolve([]); // pt 10 not dismissed
      if (call === 6) return Promise.resolve([{ icd10_code: 'C78.7' }]); // pt 11 already coded
      return Promise.resolve([]);
    });

    mockVerify.mockResolvedValue({
      conditionId: 'ON-03',
      affirmed: true,
      confidence: 'high',
      verbatimSpan: 'multiple metastatic liver lesions',
      spanStartOffset: 16,
      spanVerified: true,
      negatedByGuard: false,
      rationale: 'Imaging confirms metastasis.',
      model: 'medgemma2:latest',
      usedLlm: true,
      status: 'verified_llm',
      complianceFlags: ['F2F_MEAT_REQUIRED', 'PATHOLOGY_CONFIRM_REQUIRED'],
      fdaPosture: 'Non-Device CDS',
    });

    const res = await runTierCMedGemmaBatch({ dryRun: true, conditionIds: ['ON-03'] });
    expect(res.rulesEvaluated).toBe(1);
    expect(res.candidatePairsFound).toBe(2);
    expect(res.skippedAlreadyCoded).toBe(1);
    expect(res.verifiedCount).toBe(1);
    expect(res.llmVerified).toBe(1);
    expect(res.affirmed).toBe(1);
    expect(res.inserted).toBe(0); // dryRun
    expect(res.samples[0].complianceFlags).toContain('PATHOLOGY_CONFIRM_REQUIRED');
  });

  it('persists affirmed hit when dryRun is false and counts negation veto', async () => {
    let call = 0;
    mockSql.mockImplementation(() => {
      call += 1;
      if (call === 1) {
        return Promise.resolve([
          {
            note_id: 'n1',
            patient_id: 20,
            note_date: '2026-06-05',
            text: 'No evidence of metastatic disease on CT.',
          },
          {
            note_id: 'n2',
            patient_id: 21,
            note_date: '2026-06-06',
            text: 'PET confirms metastatic hepatic lesion.',
          },
        ]);
      }
      if (call === 2 || call === 3) return Promise.resolve([]);
      if (call === 4 || call === 6) return Promise.resolve([{ icd10_code: 'I10' }]); // problems
      if (call === 5 || call === 7) return Promise.resolve([]); // dismissals
      if (call === 8) return Promise.resolve([{ candidate_id: 99 }]); // INSERT RETURNING
      return Promise.resolve([]);
    });

    mockVerify
      .mockResolvedValueOnce({
        conditionId: 'ON-03',
        affirmed: false,
        confidence: 'low',
        verbatimSpan: 'metastatic disease',
        spanStartOffset: 15,
        spanVerified: true,
        negatedByGuard: true,
        rationale: 'Negation vetoed.',
        model: 'medgemma2:latest',
        usedLlm: true,
        status: 'vetoed_negation',
        complianceFlags: ['F2F_MEAT_REQUIRED', 'PATHOLOGY_CONFIRM_REQUIRED'],
        fdaPosture: 'Non-Device CDS',
      })
      .mockResolvedValueOnce({
        conditionId: 'ON-03',
        affirmed: true,
        confidence: 'high',
        verbatimSpan: 'metastatic hepatic lesion',
        spanStartOffset: 13,
        spanVerified: true,
        negatedByGuard: false,
        rationale: 'PET affirmed.',
        model: 'medgemma2:latest',
        usedLlm: true,
        status: 'verified_llm',
        complianceFlags: ['F2F_MEAT_REQUIRED', 'PATHOLOGY_CONFIRM_REQUIRED'],
        fdaPosture: 'Non-Device CDS',
      });

    const res = await runTierCMedGemmaBatch({ dryRun: false, conditionIds: ['ON-03'] });
    expect(res.vetoedNegation).toBe(1);
    expect(res.affirmed).toBe(1);
    expect(res.inserted).toBe(1);
  });
});
