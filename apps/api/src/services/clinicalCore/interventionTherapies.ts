// =============================================================================
// What-If intervention -> drug therapies it initiates or escalates.
//
// The Layer 4 pharmacologic safety gate runs on these server-side mappings, so a
// commit cannot skip the gate by omitting therapies from the request. Every
// intervention id emitted by buildInterventions() must appear here; an unmapped
// id is refused at commit (fail closed). Discontinuations carry no therapy.
// =============================================================================

import type { ProposedRoute } from './safety.js';

export interface ProposedTherapy {
  ingredient: string;
  dailyDoseMg?: number;
  route?: ProposedRoute;
}

export const INTERVENTION_THERAPIES: Readonly<Record<string, readonly ProposedTherapy[]>> = {
  // Stop oral NSAID; substitute topical diclofenac.
  'int-stop-nsaid': [{ ingredient: 'diclofenac', route: 'topical' }],
  // Metformin reduced to 1000 mg/d; spironolactone held (no initiation).
  'int-metformin-cap': [{ ingredient: 'metformin', dailyDoseMg: 1000, route: 'oral' }],
  'int-sglt2i': [{ ingredient: 'empagliflozin', dailyDoseMg: 10, route: 'oral' }],
  // RAAS titration (losartan 50 -> 100 mg) is the escalation the gate must judge.
  'int-bp-opt': [{ ingredient: 'losartan', dailyDoseMg: 100, route: 'oral' }],
  'int-levothyroxine': [{ ingredient: 'levothyroxine', dailyDoseMg: 0.075, route: 'oral' }],
  'int-high-statin': [{ ingredient: 'rosuvastatin', dailyDoseMg: 20, route: 'oral' }],
  'int-doac': [{ ingredient: 'apixaban', dailyDoseMg: 10, route: 'oral' }],
  'int-glp1': [{ ingredient: 'semaglutide', route: 'subcutaneous' }],
};

export function therapiesForInterventions(ids: readonly string[]): {
  therapies: ProposedTherapy[];
  unmapped: string[];
} {
  const therapies: ProposedTherapy[] = [];
  const unmapped: string[] = [];
  for (const id of ids) {
    const mapped = INTERVENTION_THERAPIES[id];
    if (mapped === undefined) unmapped.push(id);
    else therapies.push(...mapped);
  }
  return { therapies, unmapped };
}
