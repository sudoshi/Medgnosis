// =============================================================================
// CDC event planning — pure mapping from a PG change event (plus the row the
// listener could fetch for it) to the Solr operation to perform.
//
// A row that can no longer be fetched as active (hard-deleted, or soft-deleted
// via active_ind <> 'Y') must leave the index; otherwise soft-deleted clinical
// data stays searchable until the next full reindex.
// =============================================================================

export type SolrCore = 'search' | 'clinical';

export interface CdcEvent {
  table: string;
  id: number;
  op: 'INSERT' | 'UPDATE' | 'DELETE';
}

interface TableSpec {
  core: SolrCore;
  pk: string;
  docType: string;
}

export const CDC_TABLES: Readonly<Record<string, TableSpec>> = {
  patient: { core: 'search', pk: 'patient_id', docType: 'patient' },
  care_gap: { core: 'search', pk: 'care_gap_id', docType: 'care_gap' },
  encounter: { core: 'clinical', pk: 'encounter_id', docType: 'encounter' },
  condition_diagnosis: { core: 'clinical', pk: 'condition_diagnosis_id', docType: 'condition' },
  observation: { core: 'clinical', pk: 'observation_id', docType: 'observation' },
  medication_order: { core: 'clinical', pk: 'medication_order_id', docType: 'medication' },
};

export type CdcAction =
  | { kind: 'skip' }
  | { kind: 'delete'; core: SolrCore; solrId: string }
  | { kind: 'upsert'; core: SolrCore; doc: Record<string, unknown> };

/** True when the listener must fetch the current row before planning. */
export function needsRowFetch(event: CdcEvent): boolean {
  return event.op !== 'DELETE' && event.table in CDC_TABLES;
}

/**
 * @param fetchedDoc the mapped Solr doc for an active row, or null when the row
 *   is missing or inactive. Ignored for DELETE events.
 */
export function planCdcEvent(
  event: CdcEvent,
  fetchedDoc: Record<string, unknown> | null,
): CdcAction {
  const spec = CDC_TABLES[event.table];
  if (!spec) return { kind: 'skip' };

  const solrId = `${spec.docType}_${event.id}`;
  if (event.op === 'DELETE' || fetchedDoc === null) {
    return { kind: 'delete', core: spec.core, solrId };
  }
  return { kind: 'upsert', core: spec.core, doc: fetchedDoc };
}
