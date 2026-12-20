// =============================================================================
// Medgnosis DB — Aetheris Curated Patient Archetypes Seeder (Idempotent)
// Seeds the 4 golden Aetheris FHIR R4 archetypes (Marcus Vance 62M,
// Elena Morales 58F, David Okafor 71M, Priya Nair 51F) into phm_edw under the
// dedicated MRN namespace `SYN-AETH-*` attributed to the primary demo PCP.
// Safe to re-run repeatedly: updates existing archetype rows cleanly without
// creating duplicates or touching any non-archetype rows.
// =============================================================================

import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface FhirBundle {
  resourceType: 'Bundle';
  id: string;
  entry: Array<{ resource: Record<string, unknown> }>;
}

const ARCHETYPE_FILES = [
  'marcus-vance.json',
  'elena-morales.json',
  'david-okafor.json',
  'priya-nair.json',
];

function extractString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asArray<T = Record<string, unknown>>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

async function resolveTargetProvider(): Promise<{
  providerId: number;
  orgId: number | null;
  authorUserId: string | null;
}> {
  // Prefer Dr. Udoshi (primary demo provider) if present, else first active provider
  const preferred = await sql<
    Array<{ provider_id: number; org_id: number | null }>
  >`
    SELECT provider_id, org_id
    FROM phm_edw.provider
    WHERE active_ind = 'Y'
      AND (email = 'dr.udoshi@medgnosis.app' OR last_name ILIKE 'Udoshi')
    ORDER BY provider_id ASC
    LIMIT 1
  `;

  let provider = preferred[0];
  if (!provider) {
    const fallback = await sql<
      Array<{ provider_id: number; org_id: number | null }>
    >`
      SELECT provider_id, org_id
      FROM phm_edw.provider
      WHERE active_ind = 'Y'
      ORDER BY provider_id ASC
      LIMIT 1
    `;
    provider = fallback[0];
  }

  if (!provider) {
    throw new Error('No active provider found in phm_edw.provider.');
  }

  const users = await sql<Array<{ id: string }>>`
    SELECT id::text AS id
    FROM app_users
    WHERE email IN ('dr.udoshi@medgnosis.app', 'admin@acumenus.net')
    ORDER BY CASE WHEN email = 'dr.udoshi@medgnosis.app' THEN 0 ELSE 1 END
    LIMIT 1
  `;

  return {
    providerId: provider.provider_id,
    orgId: provider.org_id,
    authorUserId: users[0]?.id ?? null,
  };
}

async function ensureConditionId(
  code: string,
  name: string,
  codeSystem: string,
): Promise<number> {
  const existing = await sql<Array<{ condition_id: number }>>`
    SELECT condition_id
    FROM phm_edw.condition
    WHERE condition_code = ${code}
    ORDER BY condition_id ASC
    LIMIT 1
  `;
  if (existing[0]) return existing[0].condition_id;

  const [created] = await sql<Array<{ condition_id: number }>>`
    INSERT INTO phm_edw.condition (
      condition_code, condition_name, code_system, description, active_ind, effective_start_date
    )
    VALUES (${code}, ${name}, ${codeSystem}, ${name}, 'Y', CURRENT_DATE)
    RETURNING condition_id
  `;
  return created.condition_id;
}

async function ensureMedicationId(
  code: string,
  name: string,
  strength: string,
): Promise<number> {
  const existing = await sql<Array<{ medication_id: number }>>`
    SELECT medication_id
    FROM phm_edw.medication
    WHERE medication_code = ${code} OR medication_name = ${name}
    ORDER BY medication_id ASC
    LIMIT 1
  `;
  if (existing[0]) return existing[0].medication_id;

  const [created] = await sql<Array<{ medication_id: number }>>`
    INSERT INTO phm_edw.medication (
      medication_code, medication_name, code_system, strength, active_ind, effective_start_date
    )
    VALUES (${code}, ${name}, 'RxNorm', ${strength}, 'Y', CURRENT_DATE)
    RETURNING medication_id
  `;
  return created.medication_id;
}

async function ensureAllergyId(name: string): Promise<number> {
  const code = `AETH-ALG-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
  const existing = await sql<Array<{ allergy_id: number }>>`
    SELECT allergy_id
    FROM phm_edw.allergy
    WHERE allergy_code = ${code} OR allergy_name = ${name}
    ORDER BY allergy_id ASC
    LIMIT 1
  `;
  if (existing[0]) return existing[0].allergy_id;

  const [created] = await sql<Array<{ allergy_id: number }>>`
    INSERT INTO phm_edw.allergy (
      allergy_code, allergy_name, code_system, category, active_ind, effective_start_date
    )
    VALUES (${code}, ${name}, 'RxNorm', 'medication', 'Y', CURRENT_DATE)
    RETURNING allergy_id
  `;
  return created.allergy_id;
}

async function seedSingleArchetype(
  bundle: FhirBundle,
  slug: string,
  providerId: number,
  orgId: number | null,
  authorUserId: string | null,
): Promise<{ patientId: number; mrn: string; name: string; observations: number }> {
  const resources = bundle.entry.map((e) => e.resource);
  const ptRes = resources.find((r) => r['resourceType'] === 'Patient');
  if (!ptRes) throw new Error(`Missing Patient resource in ${slug}`);

  const rawMrn = extractString(
    asArray(ptRes['identifier'])[0]?.['value'],
    slug.toUpperCase(),
  );
  // Namespace under SYN-AETH-* so golden archetypes are cleanly distinguishable
  const mrn = rawMrn.startsWith('SYN-AETH-')
    ? rawMrn
    : rawMrn.replace(/^SYN-/, 'SYN-AETH-');

  const nameObj = asArray(ptRes['name'])[0] ?? {};
  const firstName = extractString(asArray<string>(nameObj['given'])[0], 'Unknown');
  const lastName = extractString(nameObj['family'], 'Patient');
  const birthDate = extractString(ptRes['birthDate'], '1965-01-01');
  const genderRaw = extractString(ptRes['gender'], 'male').toLowerCase();
  const gender = genderRaw === 'female' ? 'Female' : 'Male';

  const profileExt = asArray(ptRes['extension']).find(
    (e) => e['url'] === 'https://aetheris.clinical/ext/clinical-profile',
  );
  const profileJsonStr = extractString(profileExt?.['valueString'], '{}');
  let profileObj: Record<string, unknown> = {};
  try {
    profileObj = JSON.parse(profileJsonStr) as Record<string, unknown>;
  } catch {
    profileObj = {};
  }
  const enrichedProfile = JSON.stringify({ ...profileObj, slug });

  // 1. Upsert Patient by MRN
  const existingPt = await sql<Array<{ patient_id: number }>>`
    SELECT patient_id
    FROM phm_edw.patient
    WHERE mrn = ${mrn}
    LIMIT 1
  `;

  let patientId: number;
  if (existingPt[0]) {
    patientId = existingPt[0].patient_id;
    await sql`
      UPDATE phm_edw.patient
      SET first_name = ${firstName},
          last_name = ${lastName},
          date_of_birth = ${birthDate}::date,
          gender = ${gender},
          pcp_provider_id = ${providerId},
          active_ind = 'Y',
          updated_date = NOW(),
          updated_at = NOW()
      WHERE patient_id = ${patientId}
    `;
  } else {
    const [inserted] = await sql<Array<{ patient_id: number }>>`
      INSERT INTO phm_edw.patient (
        mrn, first_name, last_name, date_of_birth, gender, pcp_provider_id,
        active_ind, effective_start_date
      )
      VALUES (
        ${mrn}, ${firstName}, ${lastName}, ${birthDate}::date, ${gender}, ${providerId},
        'Y', CURRENT_DATE
      )
      RETURNING patient_id
    `;
    patientId = inserted.patient_id;
  }

  // 2. Clean previous seeded leaf rows ONLY when re-seeding an existing archetype.
  // CRITICAL: include active_ind = 'Y' for partial indexes, and NEVER DELETE from
  // phm_edw.encounter (unindexed FK from 100M-row observation.encounter_id would seq-scan!).
  if (existingPt[0]) {
    await sql`DELETE FROM phm_edw.observation WHERE patient_id = ${patientId} AND active_ind = 'Y'`;
    await sql`DELETE FROM phm_edw.vital_sign WHERE patient_id = ${patientId}`;
    await sql`DELETE FROM phm_edw.condition_diagnosis WHERE patient_id = ${patientId} AND active_ind = 'Y'`;
    await sql`DELETE FROM phm_edw.medication_order WHERE patient_id = ${patientId} AND active_ind = 'Y'`;
    await sql`DELETE FROM phm_edw.patient_allergy WHERE patient_id = ${patientId} AND active_ind = 'Y'`;
    await sql`DELETE FROM phm_edw.document_reference WHERE patient_id = ${patientId}`;
    await sql`DELETE FROM phm_edw.clinical_note WHERE patient_id = ${patientId}`;
  }

  // 3. Upsert/reuse primary ambulatory anchor encounter (avoids FK scan on DELETE)
  const encNumber = `AETH-${slug.toUpperCase()}-2026`;
  const existingEnc = await sql<Array<{ encounter_id: number }>>`
    SELECT encounter_id
    FROM phm_edw.encounter
    WHERE patient_id = ${patientId}
      AND active_ind = 'Y'
      AND encounter_number = ${encNumber}
    LIMIT 1
  `;
  let encounterId: number;
  if (existingEnc[0]) {
    encounterId = existingEnc[0].encounter_id;
    await sql`
      UPDATE phm_edw.encounter
      SET provider_id = ${providerId}, org_id = ${orgId}, encounter_datetime = NOW(), updated_at = NOW()
      WHERE encounter_id = ${encounterId}
    `;
  } else {
    const [enc] = await sql<Array<{ encounter_id: number }>>`
      INSERT INTO phm_edw.encounter (
        patient_id, provider_id, org_id, encounter_number, encounter_type,
        encounter_reason, encounter_datetime, status, active_ind, effective_start_date
      )
      VALUES (
        ${patientId}, ${providerId}, ${orgId}, ${encNumber}, 'ambulatory',
        'Primary Care Comprehensive Evaluation', NOW(), 'finished', 'Y', CURRENT_DATE
      )
      RETURNING encounter_id
    `;
    encounterId = enc.encounter_id;
  }

  // 4. Store Aetheris clinical profile observation (structured metadata for cadence/social/prevention)
  await sql`
    INSERT INTO phm_edw.observation (
      patient_id, encounter_id, provider_id, observation_datetime,
      observation_code, observation_desc, value_text, status, active_ind, effective_start_date
    )
    VALUES (
      ${patientId}, ${encounterId}, ${providerId}, NOW(),
      'AETHERIS-PROFILE', 'Aetheris Clinical Profile Metadata', ${enrichedProfile},
      'final', 'Y', CURRENT_DATE
    )
  `;

  // 5. Insert all longitudinal Observations (labs + vitals)
  const observations = resources.filter((r) => r['resourceType'] === 'Observation');
  const latestVitals: Record<string, number> = {};
  for (const obs of observations) {
    const codeObj = (obs['code'] ?? {}) as Record<string, unknown>;
    const coding = asArray(codeObj['coding'])[0] ?? {};
    const loinc = extractString(coding['code']);
    const desc = extractString(coding['display'], extractString(codeObj['text'], loinc));
    const dt = extractString(obs['effectiveDateTime'], new Date().toISOString());
    const vq = (obs['valueQuantity'] ?? {}) as Record<string, unknown>;
    const numVal = typeof vq['value'] === 'number' ? vq['value'] : null;
    const unit = extractString(vq['unit']);
    const obsFhirId = extractString(obs['id']);

    if (!loinc || numVal === null) continue;

    await sql`
      INSERT INTO phm_edw.observation (
        patient_id, encounter_id, provider_id, observation_datetime,
        observation_code, observation_desc, value_numeric, units,
        status, comments, active_ind, effective_start_date
      )
      VALUES (
        ${patientId}, ${encounterId}, ${providerId}, ${dt}::timestamp,
        ${loinc}, ${desc}, ${numVal}, ${unit},
        'final', ${obsFhirId ? `Observation/${obsFhirId}` : null}, 'Y', ${dt}::date
      )
    `;

    // Track latest vitals for vital_sign table
    if (loinc === '8480-6') latestVitals['sbp'] = numVal;
    if (loinc === '8462-4') latestVitals['dbp'] = numVal;
    if (loinc === '29463-7') latestVitals['weightKg'] = numVal;
    if (loinc === '39156-5') latestVitals['bmi'] = numVal;
  }

  // Insert latest vital_sign record so legacy Medgnosis Vitals tab also renders cleanly
  const weightLbs =
    latestVitals['weightKg'] != null
      ? Math.round(latestVitals['weightKg'] * 2.20462 * 10) / 10
      : null;
  const heightIn =
    typeof profileObj['heightCm'] === 'number'
      ? Math.round((profileObj['heightCm'] / 2.54) * 10) / 10
      : null;
  await sql`
    INSERT INTO phm_edw.vital_sign (
      patient_id, encounter_id, recorded_by, recorded_datetime,
      bp_systolic, bp_diastolic, heart_rate, spo2_percent,
      weight_lbs, height_in, bmi, notes, active_ind
    )
    VALUES (
      ${patientId}, ${encounterId}, ${providerId}, NOW(),
      ${latestVitals['sbp'] != null ? Math.round(latestVitals['sbp']) : null},
      ${latestVitals['dbp'] != null ? Math.round(latestVitals['dbp']) : null},
      ${typeof profileObj['hrBpm'] === 'number' ? Math.round(profileObj['hrBpm']) : null},
      ${typeof profileObj['spo2Pct'] === 'number' ? profileObj['spo2Pct'] : null},
      ${weightLbs},
      ${heightIn},
      ${latestVitals['bmi'] ?? null},
      ${profileObj['homeSbp'] ? `Home 14d avg BP: ${String(profileObj['homeSbp'])}/${String(profileObj['homeDbp'] ?? '')}` : null},
      'Y'
    )
  `;

  // 6. Insert EHR-Documented (Listed) Conditions ONLY
  const conditions = resources.filter((r) => r['resourceType'] === 'Condition');
  for (let idx = 0; idx < conditions.length; idx++) {
    const c = conditions[idx];
    const codeObj = (c['code'] ?? {}) as Record<string, unknown>;
    const codings = asArray(codeObj['coding']);
    const icdCoding =
      codings.find((x) => extractString(x['system']).includes('icd')) ?? codings[0] ?? {};
    const icd10 = extractString(icdCoding['code'], `AETH-C${idx}`);
    const cname = extractString(codeObj['text'], extractString(icdCoding['display'], icd10));
    const conditionId = await ensureConditionId(icd10, cname, 'ICD-10');

    await sql`
      INSERT INTO phm_edw.condition_diagnosis (
        patient_id, encounter_id, provider_id, condition_id,
        diagnosis_type, diagnosis_status, onset_date, primary_indicator,
        active_ind, effective_start_date
      )
      VALUES (
        ${patientId}, ${encounterId}, ${providerId}, ${conditionId},
        'CHRONIC', 'ACTIVE', (CURRENT_DATE - INTERVAL '3 years')::date, ${idx === 0 ? 'Y' : 'N'},
        'Y', CURRENT_DATE
      )
    `;
  }

  // 7. Insert EHR-Prescribed Medications ONLY (OTC meds live strictly in DocumentReference notes!)
  const meds = resources.filter((r) => r['resourceType'] === 'MedicationRequest');
  for (let idx = 0; idx < meds.length; idx++) {
    const m = meds[idx];
    const medConcept = (m['medicationCodeableConcept'] ?? {}) as Record<string, unknown>;
    const coding = asArray(medConcept['coding'])[0] ?? {};
    const rxnorm = extractString(coding['code'], `AETH-M${idx}`);
    const medName = extractString(medConcept['text'], rxnorm);
    const dosageText = extractString(asArray(m['dosageInstruction'])[0]?.['text'], 'PO daily');
    const doseExt = asArray(m['extension']).find(
      (e) => e['url'] === 'https://aetheris.clinical/ext/daily-dose-mg',
    );
    const dailyDoseMg = typeof doseExt?.['valueDecimal'] === 'number' ? doseExt['valueDecimal'] : null;

    const medicationId = await ensureMedicationId(
      rxnorm,
      medName,
      dailyDoseMg != null ? `${dailyDoseMg} mg` : '',
    );

    await sql`
      INSERT INTO phm_edw.medication_order (
        patient_id, encounter_id, provider_id, medication_id,
        dosage, frequency, route, start_datetime, prescription_status,
        comments, active_ind, effective_start_date
      )
      VALUES (
        ${patientId}, ${encounterId}, ${providerId}, ${medicationId},
        ${dosageText}, 'daily', 'PO', (NOW() - INTERVAL '18 months'), 'active',
        ${dailyDoseMg != null ? `daily_dose_mg=${dailyDoseMg}` : null},
        'Y', CURRENT_DATE
      )
    `;
  }

  // 8. Insert Allergies & Intolerances
  const allergies = resources.filter((r) => r['resourceType'] === 'AllergyIntolerance');
  for (const alg of allergies) {
    const codeObj = (alg['code'] ?? {}) as Record<string, unknown>;
    const text = extractString(codeObj['text'], 'Unknown Allergy');
    const allergyId = await ensureAllergyId(text);
    const reactionMatch = /\(([^)]+)\)/.exec(text);
    const reaction = reactionMatch ? reactionMatch[1] : 'Documented intolerance';

    await sql`
      INSERT INTO phm_edw.patient_allergy (
        patient_id, allergy_id, reaction, severity, onset_date,
        status, active_ind, effective_start_date
      )
      VALUES (
        ${patientId}, ${allergyId}, ${reaction}, 'moderate', (CURRENT_DATE - INTERVAL '4 years')::date,
        'active', 'Y', CURRENT_DATE
      )
    `;
  }

  // 9. Insert Unstructured Notes into BOTH document_reference AND clinical_note
  const docs = resources.filter((r) => r['resourceType'] === 'DocumentReference');
  for (const doc of docs) {
    const docFhirId = extractString(doc['id']);
    const typeObj = (doc['type'] ?? {}) as Record<string, unknown>;
    const title = extractString(typeObj['text'], 'Clinical Note');
    const dt = extractString(doc['date'], new Date().toISOString());
    const author = extractString(asArray(doc['author'])[0]?.['display'], 'Care Team');
    const contentEntry = asArray(doc['content'])[0] ?? {};
    const attachment = (contentEntry['attachment'] ?? {}) as Record<string, unknown>;
    const b64 = extractString(attachment['data']);
    const decodedText = b64 ? Buffer.from(b64, 'base64').toString('utf-8') : '';

    await sql`
      INSERT INTO phm_edw.document_reference (
        patient_id, encounter_id, doc_type_code, doc_type_name, code_system,
        category, status, doc_status, content_type, content_url, content_title,
        author_display, document_datetime, active_ind
      )
      VALUES (
        ${patientId}, ${encounterId}, ${docFhirId || '34117-2'}, ${title}, 'LOINC',
        'clinical-note', 'current', 'final', 'text/plain',
        ${b64 ? `data:text/plain;base64,${b64}` : null},
        ${title}, ${author}, ${dt}::timestamp, 'Y'
      )
    `;

    if (authorUserId && decodedText) {
      await sql`
        INSERT INTO phm_edw.clinical_note (
          patient_id, author_user_id, encounter_id, visit_type, status,
          chief_complaint, subjective, finalized_at, active_ind
        )
        VALUES (
          ${patientId}, ${authorUserId}::uuid, ${encounterId}, 'followup', 'final',
          ${title}, ${decodedText}, ${dt}::timestamp, 'Y'
        )
      `;
    }
  }

  return {
    patientId,
    mrn,
    name: `${firstName} ${lastName}`,
    observations: observations.length,
  };
}

async function main(): Promise<void> {
  const seedDir = resolve(
    __dirname,
    '../../../aetheris/aegis-clinical-engine/data/fhir_seed/patients',
  );
  const files = readdirSync(seedDir).filter((f) => ARCHETYPE_FILES.includes(f));
  if (files.length === 0) {
    throw new Error(`No Aetheris archetype FHIR seed files found in ${seedDir}`);
  }

  const { providerId, orgId, authorUserId } = await resolveTargetProvider();
  console.info(
    `[seed-aetheris] Seeding ${files.length} Aetheris golden archetypes into phm_edw (provider_id=${providerId}, org_id=${String(orgId)})...`,
  );

  for (const file of ARCHETYPE_FILES) {
    const raw = readFileSync(resolve(seedDir, file), 'utf-8');
    const bundle = JSON.parse(raw) as FhirBundle;
    const slug = file.replace(/\.json$/, '');
    const res = await seedSingleArchetype(bundle, slug, providerId, orgId, authorUserId);
    console.info(
      `  ✓ ${res.name} (${res.mrn}) -> patient_id=${res.patientId} (${res.observations} longitudinal observations)`,
    );
  }

  console.info('[seed-aetheris] Done (idempotent).');
  await sql.end();
}

main().catch(async (err) => {
  console.error('[seed-aetheris] Failed:', err);
  await sql.end().catch(() => undefined);
  process.exit(1);
});
