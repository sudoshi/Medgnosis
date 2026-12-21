// =============================================================================
// Abby PHI gate: patient data may only reach a model whose operator has a signed
// BAA, mirroring ANTHROPIC_BAA_SIGNED. Local providers never send data off-host.
// =============================================================================

export interface BaaFlags {
  anthropicBaaSigned: boolean;
  geminiBaaSigned: boolean;
  openaiBaaSigned: boolean;
}

export type AbbyPhiMode = 'full' | 'deidentified';

/** True when the provider may receive PHI: local inference, or a cloud provider with a BAA. */
export function providerMayReceivePhi(provider: string, flags: BaaFlags): boolean {
  switch (provider) {
    case 'ollama':
    case 'offline':
      return true;
    case 'anthropic':
      return flags.anthropicBaaSigned;
    case 'gemini':
      return flags.geminiBaaSigned;
    case 'openai':
      return flags.openaiBaaSigned;
    default:
      return false;
  }
}

export function phiModeFor(provider: string, flags: BaaFlags): AbbyPhiMode {
  return providerMayReceivePhi(provider, flags) ? 'full' : 'deidentified';
}

export function baaEnvVarFor(provider: string): string {
  return `${provider.toUpperCase()}_BAA_SIGNED`;
}
