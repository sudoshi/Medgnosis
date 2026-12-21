import { describe, expect, it } from 'vitest';
import { phiModeFor, providerMayReceivePhi } from './phiGate.js';

const NONE = { anthropicBaaSigned: false, geminiBaaSigned: false, openaiBaaSigned: false };

describe('Abby PHI gate', () => {
  it('lets local providers receive PHI without a BAA', () => {
    expect(providerMayReceivePhi('ollama', NONE)).toBe(true);
    expect(providerMayReceivePhi('offline', NONE)).toBe(true);
  });

  it('withholds PHI from every cloud provider without its own BAA', () => {
    for (const p of ['gemini', 'openai', 'anthropic']) {
      expect(phiModeFor(p, NONE)).toBe('deidentified');
    }
  });

  it('does not let one vendor BAA cover another vendor', () => {
    const anthropicOnly = { ...NONE, anthropicBaaSigned: true };

    expect(phiModeFor('anthropic', anthropicOnly)).toBe('full');
    expect(phiModeFor('gemini', anthropicOnly)).toBe('deidentified');
  });

  it('treats an unknown provider as not BAA-covered', () => {
    expect(providerMayReceivePhi('somecloud', { anthropicBaaSigned: true, geminiBaaSigned: true, openaiBaaSigned: true })).toBe(false);
  });
});
