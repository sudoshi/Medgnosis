// =============================================================================
// Unit tests — Wave 3 MedGemma 2 Tier C/D Verifier (span gate + negation gate)
// =============================================================================

import { describe, it, expect, vi, afterEach } from 'vitest';
vi.mock('../../config.js', () => ({
  config: {
    ollamaBaseUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'medgemma2:latest',
    aetherisEngineUrl: '',
    aetherisEngineTimeoutMs: 5000,
  },
}));
import { verifyTierCSuspectWithMedGemma, hasLocalNegation } from '../aetherisClient.js';

describe('hasLocalNegation', () => {
  it('flags negation terms inside preceding lookback window', () => {
    const s1 = 'CT shows no evidence of metastatic disease.';
    expect(hasLocalNegation(s1, s1.indexOf('metastatic'))).toBe(true);
    const s2 = 'CT confirms multiple metastatic lesions in liver.';
    expect(hasLocalNegation(s2, s2.indexOf('metastatic'))).toBe(false);
  });
});

describe('verifyTierCSuspectWithMedGemma', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('approves affirmative claim when verbatim_span exists in source note', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'medgemma2:latest',
        response: JSON.stringify({
          affirmed: true,
          confidence: 'high',
          verbatim_span: 'multiple metastatic hepatic lesions',
          rationale: 'Imaging confirms secondary liver malignancy.',
        }),
      }),
    }) as unknown as typeof fetch;

    const res = await verifyTierCSuspectWithMedGemma({
      conditionId: 'ON-03',
      conditionName: 'Secondary malignant neoplasm / metastatic disease',
      noteText: 'CT abdomen demonstrates multiple metastatic hepatic lesions requiring oncology staging.',
      complianceFlags: ['PATHOLOGY_CONFIRM_REQUIRED'],
    });

    expect(res.usedLlm).toBe(true);
    expect(res.affirmed).toBe(true);
    expect(res.spanVerified).toBe(true);
    expect(res.status).toBe('verified_llm');
    expect(res.complianceFlags).toContain('PATHOLOGY_CONFIRM_REQUIRED');
    expect(res.complianceFlags).toContain('F2F_MEAT_REQUIRED');
  });

  it('vetoes hallucinated verbatim_span not present in source note', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'medgemma2:latest',
        response: JSON.stringify({
          affirmed: true,
          confidence: 'high',
          verbatim_span: 'diffuse osseous metastases throughout spine',
          rationale: 'Claimed quote absent from note.',
        }),
      }),
    }) as unknown as typeof fetch;

    const res = await verifyTierCSuspectWithMedGemma({
      conditionId: 'ON-03',
      conditionName: 'Secondary malignant neoplasm',
      noteText: 'Routine chest x-ray is clear.',
      complianceFlags: ['PATHOLOGY_CONFIRM_REQUIRED'],
    });

    expect(res.affirmed).toBe(false);
    expect(res.spanVerified).toBe(false);
    expect(res.status).toBe('vetoed_unverified_span');
  });

  it('vetoes LLM affirmation when local negation precedes verbatim span', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'medgemma2:latest',
        response: JSON.stringify({
          affirmed: true,
          confidence: 'medium',
          verbatim_span: 'metastatic disease',
          rationale: 'Missed negation.',
        }),
      }),
    }) as unknown as typeof fetch;

    const res = await verifyTierCSuspectWithMedGemma({
      conditionId: 'ON-03',
      conditionName: 'Secondary malignant neoplasm',
      noteText: 'PET-CT demonstrates no evidence of metastatic disease.',
      complianceFlags: ['PATHOLOGY_CONFIRM_REQUIRED'],
    });

    expect(res.affirmed).toBe(false);
    expect(res.negatedByGuard).toBe(true);
    expect(res.status).toBe('vetoed_negation');
  });

  it('falls back deterministically when Ollama is unreachable', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;

    const res = await verifyTierCSuspectWithMedGemma({
      conditionId: 'ON-03',
      conditionName: 'Secondary malignant neoplasm',
      noteText: 'MRI brain shows metastatic nodule in right frontal lobe.',
      keywordHint: 'metastatic',
      complianceFlags: ['PATHOLOGY_CONFIRM_REQUIRED'],
    });

    expect(res.usedLlm).toBe(false);
    expect(res.affirmed).toBe(true);
    expect(res.spanVerified).toBe(true);
    expect(res.status).toBe('fallback_deterministic');
    expect(res.complianceFlags).toContain('F2F_MEAT_REQUIRED');
  });
});
