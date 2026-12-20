import { sql } from '@medgnosis/db';

export const NIGHTLY_PATIENT_CURSOR_KEY = 'medgnosis:nightly:patient-cursor';
export const DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE = 10_000;
const MAX_NIGHTLY_PATIENT_BATCH_SIZE = 250_000;

export interface NightlyPatient {
  patient_id: number;
  org_id: number | null;
}

export interface NightlyPatientBatch {
  patients: NightlyPatient[];
  /** Persist this and pass it back next night to continue the rotation. */
  nextCursor: number;
  /** True when this batch reached the end of the population and restarted. */
  wrapped: boolean;
}

export function nightlyPatientBatchSize(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return DEFAULT_NIGHTLY_PATIENT_BATCH_SIZE;
  return Math.min(parsed, MAX_NIGHTLY_PATIENT_BATCH_SIZE);
}

export function parseNightlyPatientCursor(raw: string | null | undefined): number {
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * The active population (~1M in production) is far larger than one night's
 * evaluation budget, so the nightly run walks it in patient_id order and
 * resumes from the previous night's cursor, wrapping at the end. Every active
 * patient is therefore evaluated once per full rotation instead of the same
 * arbitrary subset every night. Org comes from the patient's PCP provider —
 * phm_edw.patient carries no org of its own.
 */
export async function selectNightlyPatientBatch(
  afterPatientId: number,
  batchSize: number,
): Promise<NightlyPatientBatch> {
  const head = await selectPatientsAfter(afterPatientId, null, batchSize);
  if (head.length === batchSize || afterPatientId === 0) {
    return {
      patients: head,
      nextCursor: head.at(-1)?.patient_id ?? 0,
      wrapped: head.length < batchSize,
    };
  }

  const tail = await selectPatientsAfter(0, afterPatientId, batchSize - head.length);
  const patients = [...head, ...tail];
  return {
    patients,
    nextCursor: tail.at(-1)?.patient_id ?? 0,
    wrapped: true,
  };
}

function selectPatientsAfter(
  afterPatientId: number,
  throughPatientId: number | null,
  limit: number,
): Promise<NightlyPatient[]> {
  return sql<NightlyPatient[]>`
    SELECT p.patient_id, pr.org_id
    FROM phm_edw.patient p
    LEFT JOIN phm_edw.provider pr ON pr.provider_id = p.pcp_provider_id
    WHERE p.active_ind = 'Y'
      AND p.patient_id > ${afterPatientId}
      AND (${throughPatientId}::int IS NULL OR p.patient_id <= ${throughPatientId}::int)
    ORDER BY p.patient_id
    LIMIT ${limit}
  `;
}
