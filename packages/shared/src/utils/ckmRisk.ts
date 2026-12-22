import type { CockpitCkmRisk } from '../types/cockpit.js';

/** Short display text for the 10-year CKM risk estimate; never shows a number computed from missing inputs. */
export function formatCkmRisk10(risk: Pick<CockpitCkmRisk, 'total10' | 'inputStatus' | 'missingInputs'>): string {
  if (risk.inputStatus === 'insufficient') {
    return `insufficient data (no ${risk.missingInputs.join(', ')})`;
  }
  return `${risk.total10}%`;
}

export const CKM_RISK_LABEL = 'AHA PREVENT 2024 10-yr CVD risk (Khan et al., Circulation 2024)';
