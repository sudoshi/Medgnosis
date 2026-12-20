// =============================================================================
// Medgnosis × Aetheris — Layer 1B Negation-Aware Unstructured Note Extractor
// Deterministic baseline extractor with verbatim character-span provenance.
// Augmented in Phase 5 by async MedGemma 1.5/2 extraction via Python sidecar.
// =============================================================================

import type { CockpitExtractedFact } from '@medgnosis/shared';

export interface ClinicalDocumentInput {
  docId: string;
  title: string;
  author: string;
  date: string;
  text: string;
}

const OTC_NSAID_PATTERNS: Array<{ drug: string; rxnorm: string; defaultMg: number; regex: RegExp }> = [
  { drug: 'ibuprofen', rxnorm: '5640', defaultMg: 400, regex: /\bibuprofen\b(?:[^.\n]{0,40}?(\d+)\s*mg)?/gi },
  { drug: 'naproxen', rxnorm: '7258', defaultMg: 500, regex: /\bnaproxen\b(?:[^.\n]{0,40}?(\d+)\s*mg)?/gi },
  { drug: 'meloxicam', rxnorm: '41493', defaultMg: 15, regex: /\bmeloxicam\b(?:[^.\n]{0,40}?(\d+)\s*mg)?/gi },
  { drug: 'celecoxib', rxnorm: '140587', defaultMg: 200, regex: /\bcelecoxib\b(?:[^.\n]{0,40}?(\d+)\s*mg)?/gi },
];

const NEGATION_PREFIX_RE = /\b(denies|denied|no|none|without|stopped|discontinued|avoid(?:s|ing)?|never)\b[^.\n]{0,35}$/i;
const AFIB_RE = /\b(paroxysmal\s+atrial\s+fibrillation|atrial\s+fibrillation|a-?fib)\b/gi;
const PACK_YEARS_RE = /(\d+(?:\.\d+)?)\s*pack[- ]?years?/i;

function sentenceBounds(text: string, idx: number, matchLen: number): { quote: string; start: number; end: number } {
  const start = Math.max(0, text.lastIndexOf('.', idx) + 1);
  const nextPeriod = text.indexOf('.', idx + matchLen);
  const end = nextPeriod === -1 ? Math.min(text.length, idx + matchLen + 60) : nextPeriod + 1;
  const raw = text.slice(start, end);
  const trimmed = raw.trim();
  const trimOffset = raw.indexOf(trimmed);
  return {
    quote: trimmed,
    start: start + trimOffset,
    end: start + trimOffset + trimmed.length,
  };
}

export function extractUnstructuredFacts(
  docs: ClinicalDocumentInput[],
): CockpitExtractedFact[] {
  const facts: CockpitExtractedFact[] = [];
  const seenKeys = new Set<string>();

  for (const doc of docs) {
    const text = doc.text || '';
    if (!text.trim()) continue;
    const sourceRef = doc.docId.startsWith('DocumentReference/')
      ? doc.docId
      : `DocumentReference/${doc.docId}`;

    // 1. OTC NSAID detection with strict negation guard
    for (const pat of OTC_NSAID_PATTERNS) {
      pat.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pat.regex.exec(text)) !== null) {
        const preWindow = text.slice(Math.max(0, match.index - 45), match.index);
        if (NEGATION_PREFIX_RE.test(preWindow)) continue;

        const key = `otc:${pat.drug}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const mg = match[1] ? Number(match[1]) : pat.defaultMg;
        const span = sentenceBounds(text, match.index, match[0].length);
        const verified = text.slice(span.start, span.end) === span.quote;

        facts.push({
          factId: `fact-otc-${pat.drug}-${facts.length}`,
          category: 'otc_medication',
          payload: {
            drug: pat.drug,
            rxnorm: pat.rxnorm,
            mg,
            freq: 'OTC PRN',
          },
          confidence: 0.96,
          sourceDocumentRef: sourceRef,
          quoteSpan: span.quote,
          charStart: span.start,
          charEnd: span.end,
          verifiedSpan: verified,
          clinicianStatus: 'unreviewed',
        });
      }
    }

    // 2. External / Urgent-Care ECG Atrial Fibrillation detection
    AFIB_RE.lastIndex = 0;
    let afibMatch: RegExpExecArray | null;
    while ((afibMatch = AFIB_RE.exec(text)) !== null) {
      const preWindow = text.slice(Math.max(0, afibMatch.index - 45), afibMatch.index);
      if (NEGATION_PREFIX_RE.test(preWindow)) continue;
      if (seenKeys.has('ecg:afib')) continue;
      seenKeys.add('ecg:afib');

      const span = sentenceBounds(text, afibMatch.index, afibMatch[0].length);
      facts.push({
        factId: `fact-ecg-afib-${facts.length}`,
        category: 'external_ecg_dx',
        payload: { diagnosis: 'Paroxysmal Atrial Fibrillation', icd10: 'I48.0', rhythm: 'afib' },
        confidence: 0.95,
        sourceDocumentRef: sourceRef,
        quoteSpan: span.quote,
        charStart: span.start,
        charEnd: span.end,
        verifiedSpan: text.slice(span.start, span.end) === span.quote,
        clinicianStatus: 'unreviewed',
      });
    }

    // 3. Smoking pack-years mention
    const pyMatch = PACK_YEARS_RE.exec(text);
    if (pyMatch && !seenKeys.has('smoke:py')) {
      seenKeys.add('smoke:py');
      const span = sentenceBounds(text, pyMatch.index, pyMatch[0].length);
      facts.push({
        factId: `fact-smoke-${facts.length}`,
        category: 'smoking_pack_years',
        payload: { packYears: Number(pyMatch[1]) },
        confidence: 0.94,
        sourceDocumentRef: sourceRef,
        quoteSpan: span.quote,
        charStart: span.start,
        charEnd: span.end,
        verifiedSpan: text.slice(span.start, span.end) === span.quote,
        clinicianStatus: 'unreviewed',
      });
    }
  }

  return facts;
}
