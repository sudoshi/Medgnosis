// =============================================================================
// Medgnosis API — Patient routes
// Clinical workspace: patient detail, medications, allergies, observations,
// encounters, flowsheet, trending
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';
import { patientSearchSchema, patientCreateSchema } from '@medgnosis/shared';
import { getSolrClient } from '../../plugins/solr.js';
import { buildSearchCoreQuery } from '@medgnosis/solr';
import { requirePatientAccess, requirePatientWrite, scopedProviderId } from '../../utils/authz.js';

export default async function patientRoutes(fastify: FastifyInstance): Promise<void> {
  // All patient routes require authentication
  fastify.addHook('preHandler', fastify.authenticate);
  fastify.addHook('preHandler', async (request, reply) => {
    const params = request.params as { id?: string } | undefined;
    if (params?.id && !(await requirePatientAccess(request, reply, params.id))) {
      return reply;
    }
    return undefined;
  });

  // GET /patients — List patients with search and pagination
  fastify.get('/', async (request, reply) => {
    const startedAt = process.hrtime.bigint();
    const params = patientSearchSchema.parse(request.query);
    const { search, page, per_page, sort_by, sort_order, risk_level, measure, cohort } = params;
    const offset = (page - 1) * per_page;
    const normalizedRiskLevel = risk_level === 'medium' ? 'moderate' : risk_level;
    const hasStructuredFilters = Boolean(normalizedRiskLevel || measure);

    // Provider scoping: restrict to the logged-in provider's PCP panel.
    // Admin users (no provider_id) see all patients.
    const providerId = scopedProviderId(request);
    const scoped = providerId !== undefined;

    let patients: Record<string, unknown>[];
    let total: number;
    let source: 'solr' | 'pg' = 'pg';

    const solr = getSolrClient();

    // Use Solr for search queries (the main performance win)
    if (solr && search && !hasStructuredFilters) {
      try {
        const solrQuery = buildSearchCoreQuery({
          searchTerm: search,
          docType: 'patient',
          providerId,
          sortBy: sort_by,
          sortOrder: sort_order,
          limit: per_page,
          offset,
        });

        const result = await solr.query<{
          patient_id: number;
          first_name: string;
          last_name: string;
          mrn: string;
          date_of_birth: string;
          gender: string;
        }>('search', solrQuery);

        patients = result.response.docs.map((d) => ({
          id: d.patient_id,
          first_name: d.first_name,
          last_name: d.last_name,
          mrn: d.mrn,
          date_of_birth: d.date_of_birth,
          gender: d.gender,
          active_ind: 'Y',
        }));
        total = result.response.numFound;
        source = 'solr';
      } catch (err) {
        request.log.warn({ err }, '[patients] Solr search failed — falling back to PG');
        ({ patients, total } = await pgPatientList(
          search,
          scoped,
          providerId,
          sort_by,
          sort_order,
          per_page,
          offset,
          normalizedRiskLevel,
          measure,
          cohort,
        ));
      }
    } else {
      ({ patients, total } = await pgPatientList(
        search,
        scoped,
        providerId,
        sort_by,
        sort_order,
        per_page,
        offset,
        normalizedRiskLevel,
        measure,
        cohort,
      ));
    }

    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    request.log.info(
      {
        route: '/patients',
        source,
        provider_id: providerId ?? null,
        search: search ?? null,
        risk_level: normalizedRiskLevel ?? null,
        measure: measure ?? null,
        cohort: cohort ?? null,
        page,
        per_page,
        result_count: patients.length,
        duration_ms: Math.round(durationMs * 100) / 100,
      },
      'Route timing',
    );
    reply.header('X-Query-Source', source);
    return reply.send({
      success: true,
      data: patients,
      meta: { page, per_page, total, total_pages: Math.ceil(total / per_page) },
    });
  });

  // GET /patients/:id/conditions — Problem list with status/type metadata
  fastify.get<{ Params: { id: string }; Querystring: { limit?: string; offset?: string } }>(
    '/:id/conditions',
    async (request, reply) => {
      const { id } = request.params;
      const limit = Math.min(parseInt(request.query.limit || '100', 10), 500);
      const offset = parseInt(request.query.offset || '0', 10);

      const [countResult] = await sql<{ total: number }[]>`
        SELECT COUNT(*)::int AS total
        FROM phm_edw.condition_diagnosis cd
        WHERE cd.patient_id = ${id}::int AND cd.active_ind = 'Y'
      `;

      const conditions = await sql`
        SELECT
          cd.condition_diagnosis_id AS id,
          c.condition_code AS code,
          c.condition_name AS name,
          cd.diagnosis_status AS status,
          cd.diagnosis_type AS type,
          cd.onset_date,
          cd.resolution_date,
          cd.primary_indicator,
          cd.active_ind
        FROM phm_edw.condition_diagnosis cd
        JOIN phm_edw.condition c ON c.condition_id = cd.condition_id
        WHERE cd.patient_id = ${id}::int AND cd.active_ind = 'Y'
        ORDER BY cd.onset_date DESC NULLS LAST
        LIMIT ${limit} OFFSET ${offset}
      `;

      return reply.send({
        success: true,
        data: conditions,
        meta: {
          limit,
          offset,
          total: countResult?.total ?? 0,
        },
      });
    },
  );

  // GET /patients/:id — Lightweight patient header payload for initial page load
  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const { id } = request.params;
    const [patientResult, pcpInfo, insurance, address, allergySummary, countsResult] = await Promise.all([
      sql`
        SELECT
          p.patient_id AS id,
          p.first_name,
          p.last_name,
          p.mrn,
          p.date_of_birth,
          p.gender,
          p.race,
          p.ethnicity,
          p.marital_status,
          p.primary_language,
          p.primary_phone,
          p.email,
          p.active_ind
        FROM phm_edw.patient p
        WHERE p.patient_id = ${id}::int AND p.active_ind = 'Y'
      `,
      // PCP info
      sql`
        SELECT prov.display_name AS name, prov.specialty, prov.primary_phone AS phone
        FROM phm_edw.provider prov
        JOIN phm_edw.patient p ON p.pcp_provider_id = prov.provider_id
        WHERE p.patient_id = ${id}::int
      `.catch(() => []),
      // Insurance
      sql`
        SELECT pay.payer_name, pic.policy_number, pic.primary_indicator
        FROM phm_edw.patient_insurance_coverage pic
        JOIN phm_edw.payer pay ON pay.payer_id = pic.payer_id
        WHERE pic.patient_id = ${id}::int AND pic.active_ind = 'Y'
        ORDER BY pic.primary_indicator DESC
        LIMIT 1
      `.catch(() => []),
      // Address
      sql`
        SELECT a.address_line1, a.city, a.state, a.zip
        FROM phm_edw.address a
        JOIN phm_edw.patient p ON p.address_id = a.address_id
        WHERE p.patient_id = ${id}::int
      `.catch(() => []),
      // Allergy summary for banner
      sql`
        SELECT a.allergy_name AS name, pa.severity
        FROM phm_edw.patient_allergy pa
        JOIN phm_edw.allergy a ON a.allergy_id = pa.allergy_id
        WHERE pa.patient_id = ${id}::int AND pa.active_ind = 'Y'
        ORDER BY pa.severity DESC NULLS LAST
      `.catch(() => []),
      sql<{
        conditions_count: number;
        encounters_count: number;
        allergies_count: number;
        open_care_gaps_count: number;
      }[]>`
        SELECT
          (SELECT COUNT(*)::int
             FROM phm_edw.condition_diagnosis cd
            WHERE cd.patient_id = ${id}::int
              AND cd.active_ind = 'Y') AS conditions_count,
          (SELECT COUNT(*)::int
             FROM phm_edw.encounter e
            WHERE e.patient_id = ${id}::int
              AND e.active_ind = 'Y') AS encounters_count,
          (SELECT COUNT(*)::int
             FROM phm_edw.patient_allergy pa
            WHERE pa.patient_id = ${id}::int
              AND pa.active_ind = 'Y') AS allergies_count,
          (SELECT COUNT(*)::int
             FROM phm_edw.care_gap cg
            WHERE cg.patient_id = ${id}::int
              AND cg.active_ind = 'Y'
              AND cg.gap_status IN ('open', 'identified')) AS open_care_gaps_count
      `.catch(() => [{ conditions_count: 0, encounters_count: 0, allergies_count: 0, open_care_gaps_count: 0 }]),
    ]);

    const patient = patientResult[0];
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found' },
      });
    }

    const pcp = pcpInfo[0] || null;
    const ins = insurance[0] || null;
    const addr = address[0] || null;

    await request.auditLog('view', 'patient', id);

    return reply.send({
      success: true,
      data: {
        ...patient,
        pcp: pcp ? { name: pcp.name, specialty: pcp.specialty, phone: pcp.phone } : null,
        insurance: ins ? { payer: ins.payer_name, policy: ins.policy_number } : null,
        address: addr ? { line1: addr.address_line1, city: addr.city, state: addr.state, zip: addr.zip } : null,
        allergies: allergySummary,
        summary: countsResult[0] ?? {
          conditions_count: 0,
          encounters_count: 0,
          allergies_count: 0,
          open_care_gaps_count: 0,
        },
      },
    });
  });

  // GET /patients/:id/medications — Active medication orders
  fastify.get<{ Params: { id: string } }>('/:id/medications', async (request, reply) => {
    const { id } = request.params;

    const medications = await sql`
      SELECT
        mo.medication_order_id AS id,
        m.medication_name AS name,
        m.medication_code AS code,
        m.code_system,
        m.form,
        m.strength,
        mo.dosage,
        mo.frequency,
        mo.route,
        mo.prescription_status AS status,
        mo.start_datetime,
        mo.end_datetime,
        mo.refill_count,
        prov.display_name AS prescriber
      FROM phm_edw.medication_order mo
      JOIN phm_edw.medication m ON m.medication_id = mo.medication_id
      LEFT JOIN phm_edw.provider prov ON prov.provider_id = mo.provider_id
      WHERE mo.patient_id = ${id}::int AND mo.active_ind = 'Y'
      ORDER BY mo.start_datetime DESC
    `;

    return reply.send({ success: true, data: medications });
  });

  // GET /patients/:id/allergies — Patient allergies with reactions/severity
  fastify.get<{ Params: { id: string } }>('/:id/allergies', async (request, reply) => {
    const { id } = request.params;

    const allergies = await sql`
      SELECT
        pa.patient_allergy_id AS id,
        a.allergy_name AS name,
        a.allergy_code AS code,
        a.category,
        pa.reaction,
        pa.severity,
        pa.onset_date,
        pa.status
      FROM phm_edw.patient_allergy pa
      JOIN phm_edw.allergy a ON a.allergy_id = pa.allergy_id
      WHERE pa.patient_id = ${id}::int AND pa.active_ind = 'Y'
      ORDER BY pa.severity DESC NULLS LAST, a.allergy_name ASC
    `;

    return reply.send({ success: true, data: allergies });
  });

  // GET /patients/:id/diagnostic-reports — Diagnostic reports (labs/imaging/etc.)
  fastify.get<{ Params: { id: string } }>('/:id/diagnostic-reports', async (request, reply) => {
    const { id } = request.params;

    const reports = await sql`
      SELECT
        dr.report_id AS id,
        dr.report_code AS code,
        dr.report_name AS name,
        dr.code_system,
        dr.category,
        dr.status,
        dr.effective_datetime,
        dr.issued_datetime,
        dr.performer,
        dr.conclusion,
        dr.encounter_id
      FROM phm_edw.diagnostic_report dr
      WHERE dr.patient_id = ${id}::int AND dr.active_ind = 'Y'
      ORDER BY COALESCE(dr.effective_datetime, dr.issued_datetime) DESC NULLS LAST
    `;

    return reply.send({ success: true, data: reports });
  });

  // GET /patients/:id/documents — Document references (notes, summaries, attachments)
  fastify.get<{ Params: { id: string } }>('/:id/documents', async (request, reply) => {
    const { id } = request.params;

    const documents = await sql`
      SELECT
        d.document_id AS id,
        d.doc_type_code AS code,
        d.doc_type_name AS name,
        d.code_system,
        d.category,
        d.status,
        d.doc_status,
        d.content_type,
        d.content_url,
        d.content_title,
        d.author_display,
        d.document_datetime,
        d.encounter_id
      FROM phm_edw.document_reference d
      WHERE d.patient_id = ${id}::int AND d.active_ind = 'Y'
      ORDER BY d.document_datetime DESC NULLS LAST
    `;

    return reply.send({ success: true, data: documents });
  });

  // GET /patients/:id/ehr-extended — Surface all hydrated EHR resource families (GC-13 / D4)
  // Immunizations, Care Plans, Goals (care_plan_item), Care Team, Med Dispense,
  // Med Administration, and Service Requests (clinical_order). Zero raw FHIR JSON.
  fastify.get<{ Params: { id: string } }>('/:id/ehr-extended', async (request, reply) => {
    const patientId = Number(request.params.id);
    if (!Number.isInteger(patientId) || patientId <= 0) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid patient id' },
      });
    }

    const [
      immunizations,
      carePlans,
      goals,
      careTeam,
      medicationDispenses,
      medicationAdministrations,
      serviceRequests,
    ] = await Promise.all([
      sql`
        SELECT
          immunization_id AS id,
          vaccine_code AS code,
          vaccine_name AS name,
          administration_datetime AS administered_at,
          status,
          lot_number
        FROM phm_edw.immunization
        WHERE patient_id = ${patientId} AND active_ind = 'Y'
        ORDER BY administration_datetime DESC NULLS LAST
        LIMIT 100
      `.catch(() => []),
      sql`
        SELECT
          care_plan_id AS id,
          plan_title AS title,
          plan_status AS status,
          start_date::text AS start_date,
          end_date::text AS end_date,
          description
        FROM phm_edw.care_plan
        WHERE patient_id = ${patientId} AND active_ind = 'Y'
        ORDER BY start_date DESC NULLS LAST
        LIMIT 50
      `.catch(() => []),
      sql`
        SELECT
          cpi.item_id AS id,
          cpi.care_plan_id,
          cpi.item_type,
          cpi.item_description AS description,
          cpi.target_date::text AS target_date,
          cpi.item_status AS status
        FROM phm_edw.care_plan_item cpi
        JOIN phm_edw.care_plan cp ON cp.care_plan_id = cpi.care_plan_id
        WHERE cp.patient_id = ${patientId} AND cpi.active_ind = 'Y'
        ORDER BY cpi.target_date DESC NULLS LAST
        LIMIT 100
      `.catch(() => []),
      sql`
        SELECT
          ctm.member_id AS id,
          ct.team_name,
          ct.team_type,
          ctm.member_name AS name,
          ctm.member_role AS role,
          ctm.is_lead,
          ctm.joined_date::text AS joined_date
        FROM phm_edw.care_team_member ctm
        JOIN phm_edw.care_team ct ON ct.care_team_id = ctm.care_team_id
        WHERE ctm.active_ind = 'Y'
          AND ct.care_team_id IN (
            SELECT DISTINCT care_team_id FROM phm_edw.care_team_task WHERE patient_id = ${patientId} AND care_team_id IS NOT NULL
            UNION
            SELECT DISTINCT care_team_id FROM phm_edw.care_plan WHERE patient_id = ${patientId} AND care_team_id IS NOT NULL
          )
        ORDER BY ctm.is_lead DESC, ctm.member_name ASC
        LIMIT 50
      `.catch(() => []),
      sql`
        SELECT
          dispense_id AS id,
          medication_name AS name,
          medication_code AS code,
          status,
          quantity_value,
          quantity_unit,
          days_supply,
          when_handed_over AS dispensed_at,
          performer_display AS performer
        FROM phm_edw.medication_dispense
        WHERE patient_id = ${patientId} AND active_ind = 'Y'
        ORDER BY when_handed_over DESC NULLS LAST
        LIMIT 100
      `.catch(() => []),
      sql`
        SELECT
          administration_id AS id,
          medication_name AS name,
          medication_code AS code,
          status,
          dosage_text,
          effective_datetime AS administered_at,
          performer_display AS performer
        FROM phm_edw.medication_administration
        WHERE patient_id = ${patientId} AND active_ind = 'Y'
        ORDER BY effective_datetime DESC NULLS LAST
        LIMIT 100
      `.catch(() => []),
      sql`
        SELECT
          order_id AS id,
          order_type,
          order_name AS name,
          loinc_code,
          cpt_code,
          priority,
          status,
          ordered_at::text AS ordered_at
        FROM phm_edw.clinical_order
        WHERE patient_id = ${patientId} AND active_ind = 'Y'
        ORDER BY ordered_at DESC NULLS LAST
        LIMIT 100
      `.catch(() => []),
    ]);

    return reply.send({
      success: true,
      data: {
        immunizations,
        carePlans,
        goals,
        careTeam,
        medicationDispenses,
        medicationAdministrations,
        serviceRequests,
      },
    });
  });

  // GET /patients/:id/observations — Paginated observations with full metadata
  fastify.get<{ Params: { id: string }; Querystring: { category?: string; limit?: string; offset?: string } }>(
    '/:id/observations',
    async (request, reply) => {
      const { id } = request.params;
      const limit = Math.min(parseInt(request.query.limit || '100', 10), 500);
      const offset = parseInt(request.query.offset || '0', 10);

      const observations = await sql`
        SELECT
          o.observation_id AS id,
          o.observation_code AS code,
          o.observation_desc AS description,
          COALESCE(o.value_numeric::text, o.value_text) AS value,
          o.value_numeric,
          o.units AS unit,
          o.reference_range,
          o.abnormal_flag,
          o.status,
          o.observation_datetime AS date,
          o.encounter_id
        FROM phm_edw.observation o
        WHERE o.patient_id = ${id}::int AND o.active_ind = 'Y'
        ORDER BY o.observation_datetime DESC
        LIMIT ${limit} OFFSET ${offset}
      `;

      return reply.send({ success: true, data: observations });
    },
  );

  // GET /patients/:id/observations/trending — Time-series for a specific observation code
  fastify.get<{ Params: { id: string }; Querystring: { code: string } }>(
    '/:id/observations/trending',
    async (request, reply) => {
      const { id } = request.params;
      const { code } = request.query;

      if (!code) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Query parameter "code" is required' },
        });
      }

      const data = await sql`
        SELECT
          o.observation_datetime AS date,
          o.value_numeric AS value,
          o.units AS unit,
          o.reference_range,
          o.abnormal_flag
        FROM phm_edw.observation o
        WHERE o.patient_id = ${id}::int
          AND o.observation_code = ${code}
          AND o.active_ind = 'Y'
          AND o.value_numeric IS NOT NULL
        ORDER BY o.observation_datetime ASC
      `;

      return reply.send({ success: true, data });
    },
  );

  // GET /patients/:id/encounters — Enhanced encounters with provider/facility
  fastify.get<{ Params: { id: string }; Querystring: { limit?: string; page?: string } }>(
    '/:id/encounters',
    async (request, reply) => {
      const { id } = request.params;
      const limit = Math.min(parseInt(request.query.limit || '50', 10), 200);
      const page = parseInt(request.query.page || '1', 10);
      const offset = (page - 1) * limit;

      const [countResult] = await sql<{ total: number }[]>`
        SELECT COUNT(*)::int AS total
        FROM phm_edw.encounter e
        WHERE e.patient_id = ${id}::int AND e.active_ind = 'Y'
      `;

      const encounters = await sql`
        SELECT
          e.encounter_id AS id,
          e.encounter_datetime AS date,
          e.encounter_type AS type,
          e.encounter_reason AS reason,
          e.status,
          e.disposition,
          prov.display_name AS provider_name,
          prov.specialty AS provider_specialty,
          org.organization_name AS facility
        FROM phm_edw.encounter e
        LEFT JOIN phm_edw.provider prov ON prov.provider_id = e.provider_id
        LEFT JOIN phm_edw.organization org ON org.org_id = e.org_id
        WHERE e.patient_id = ${id}::int AND e.active_ind = 'Y'
        ORDER BY e.encounter_datetime DESC
        LIMIT ${limit} OFFSET ${offset}
      `;

      return reply.send({
        success: true,
        data: encounters,
        meta: {
          page,
          limit,
          total: countResult?.total ?? 0,
          total_pages: Math.ceil((countResult?.total ?? 0) / limit),
        },
      });
    },
  );

  // GET /patients/:id/flowsheet — Observations for dense grid view
  fastify.get<{ Params: { id: string }; Querystring: { category?: string } }>(
    '/:id/flowsheet',
    async (request, reply) => {
      const { id } = request.params;
      const { category } = request.query;

      // LOINC code sets by category (covers both standard clinical + Synthea variants)
      const CATEGORY_CODES: Record<string, string[]> = {
        vitals: [
          '8310-5', '8867-4', '9279-1', '85354-9', '29463-7', '39156-5',
          '8480-6', '8462-4', '8302-2', '2708-6', '59408-5', '72514-3', '74006-8',
        ],
        bmp: [
          '2345-7', '2339-0', '1558-6', '6299-2', '3094-0', '2160-0', '38483-4',
          '2951-2', '2947-0', '2823-3', '6298-4', '2075-0', '2069-3',
          '2028-9', '20565-8', '17861-6', '49765-1', '33914-3', '98979-8', '62238-1', '14959-1',
        ],
        cbc: ['6690-2', '789-8', '718-7', '4544-3', '787-2', '785-6', '786-4', '788-0', '777-3', '32623-1'],
        lipids: ['2093-3', '2571-8', '2085-9', '13457-7', '18262-6', '43396-1', '4548-4'],
        hepatic: ['1920-8', '1742-6', '6768-6', '2324-2', '1975-2', '1751-7', '2885-2'],
      };

      const codes = category && CATEGORY_CODES[category] ? CATEGORY_CODES[category] : null;

      const data = await sql`
        SELECT
          o.observation_code AS code,
          COALESCE(o.observation_desc, o.observation_code) AS name,
          NULLIF(NULLIF(TRIM(o.units), '\\N'), '') AS unit,
          o.reference_range,
          o.observation_datetime AS date,
          o.value_numeric,
          o.value_text,
          o.abnormal_flag
        FROM phm_edw.observation o
        WHERE o.patient_id = ${id}::int
          AND o.active_ind = 'Y'
          AND o.observation_code <> 'AETHERIS-PROFILE'
          ${codes ? sql`AND o.observation_code = ANY(${codes})` : sql``}
        ORDER BY o.observation_datetime DESC
        LIMIT 1500
      `;

      return reply.send({ success: true, data });
    },
  );

  // GET /patients/:id/care-bundle — Bundle-grouped care gaps with deduplication
  fastify.get<{ Params: { id: string } }>('/:id/care-bundle', async (request, reply) => {
    const startedAt = process.hrtime.bigint();
    const { id } = request.params;

    // 1. Verify patient exists
    const [patient] = await sql<{ patient_id: number }[]>`
      SELECT patient_id FROM phm_edw.patient
      WHERE patient_id = ${id}::int AND active_ind = 'Y'
    `;
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found' },
      });
    }

    // 2. Get patient's active ICD-10 codes
    const patientConditions = await sql<{ condition_code: string }[]>`
      SELECT DISTINCT c.condition_code
      FROM phm_edw.condition_diagnosis cd
      JOIN phm_edw.condition c ON c.condition_id = cd.condition_id
      WHERE cd.patient_id = ${id}::int
        AND cd.active_ind = 'Y'
        AND cd.diagnosis_status = 'active'
    `;

    const icdCodes = patientConditions.map((c) => c.condition_code);

    if (icdCodes.length === 0) {
      return reply.send({
        success: true,
        data: {
          patient_id: patient.patient_id,
          total_measures: 0,
          deduplicated_measures: 0,
          overall_compliance_pct: 0,
          bundles: [],
          overlap_deductions: [],
        },
      });
    }

    // 3. Find matching condition bundles via icd10_pattern LIKE matching
    const matchedBundles = await sql<{
      bundle_id: number;
      bundle_code: string;
      condition_name: string;
      bundle_size: number;
      icd10_pattern: string;
    }[]>`
      SELECT cb.bundle_id, cb.bundle_code, cb.condition_name,
             cb.bundle_size, cb.icd10_pattern
      FROM phm_edw.condition_bundle cb
      WHERE cb.active_ind = 'Y'
        AND EXISTS (
          SELECT 1
          FROM unnest(string_to_array(cb.icd10_pattern, ',')) AS pat
          WHERE EXISTS (
            SELECT 1
            FROM unnest(${icdCodes}::text[]) AS code
            WHERE code LIKE trim(pat)
          )
        )
      ORDER BY cb.condition_name
    `;

    if (matchedBundles.length === 0) {
      return reply.send({
        success: true,
        data: {
          patient_id: patient.patient_id,
          total_measures: 0,
          deduplicated_measures: 0,
          overall_compliance_pct: 0,
          bundles: [],
          overlap_deductions: [],
        },
      });
    }

    const bundleIds = matchedBundles.map((b) => b.bundle_id);
    const bundleCodes = matchedBundles.map((b) => b.bundle_code);
    const bundleIdByCode = new Map(matchedBundles.map((b) => [b.bundle_code, b.bundle_id]));

    // 4. Fetch all measures for matched bundles
    const bundleMeasures = await sql<{
      bundle_id: number;
      measure_id: number;
      measure_code: string;
      measure_name: string;
      description: string | null;
      frequency: string | null;
      ecqm_reference: string | null;
      ordinal: number;
    }[]>`
      SELECT bm.bundle_id, md.measure_id, md.measure_code, md.measure_name,
             md.description, bm.frequency, bm.ecqm_reference, bm.ordinal
      FROM phm_edw.bundle_measure bm
      JOIN phm_edw.measure_definition md ON md.measure_id = bm.measure_id
      WHERE bm.bundle_id = ANY(${bundleIds})
        AND bm.active_ind = 'Y'
      ORDER BY bm.bundle_id, bm.ordinal
    `;

    // 5. Fetch existing care gap statuses for this patient
    const existingGaps = await sql<{
      care_gap_id: number;
      measure_id: number;
      gap_status: string;
      identified_date: string | null;
      resolved_date: string | null;
      due_date: string | null;
    }[]>`
      SELECT cg.care_gap_id, cg.measure_id, cg.gap_status,
             cg.identified_date::text, cg.resolved_date::text, cg.due_date::text
      FROM phm_edw.care_gap cg
      WHERE cg.patient_id = ${id}::int AND cg.active_ind = 'Y'
    `;

    const gapByMeasure = new Map(existingGaps.map((g) => [g.measure_id, g]));

    // 6. Load and apply overlap rules
    const overlapRules = await sql<{
      rule_code: string;
      shared_domain: string;
      applicable_bundles: string;
      canonical_measure_code: string | null;
      dedup_rule: string;
    }[]>`
      SELECT rule_code, shared_domain, applicable_bundles,
             canonical_measure_code, dedup_rule
      FROM phm_edw.bundle_overlap_rule
      WHERE active_ind = 'Y'
    `;

    // Build set of deduplicated measure codes
    const dedupSet = new Map<string, string>(); // measure_code → dedup_source
    const overlapDeductions: { domain: string; canonical: string; satisfied_for: string[] }[] = [];
    const bundleMeasuresById = new Map<number, Array<(typeof bundleMeasures)[number]>>();
    for (const bm of bundleMeasures) {
      const existing = bundleMeasuresById.get(bm.bundle_id);
      if (existing) {
        existing.push(bm);
      } else {
        bundleMeasuresById.set(bm.bundle_id, [bm]);
      }
    }

    for (const rule of overlapRules) {
      const applicableCodes = rule.applicable_bundles.split(',').map((s) => s.trim());
      const patientApplicable = applicableCodes.filter((c) => bundleCodes.includes(c));

      // Rule only applies if patient has 2+ applicable bundles
      if (patientApplicable.length < 2 || !rule.canonical_measure_code) continue;

      // Find all measures in applicable bundles that share this domain
      // The canonical measure stays; duplicates get marked
      const canonicalCode = rule.canonical_measure_code;
      const satisfiedFor: string[] = [];

      for (const bundleCode of patientApplicable) {
        const bundleId = bundleIdByCode.get(bundleCode);
        if (!bundleId) continue;
        const measuresForBundle = bundleMeasuresById.get(bundleId) ?? [];
        for (const bm of measuresForBundle) {

          // If this measure is in the shared domain but is NOT the canonical, dedup it
          if (
            bm.measure_code !== canonicalCode &&
            bm.measure_name.toLowerCase().includes(rule.shared_domain.toLowerCase().split(' ')[0].toLowerCase())
          ) {
            dedupSet.set(bm.measure_code, canonicalCode);
            satisfiedFor.push(bm.measure_code);
          }
        }
      }

      if (satisfiedFor.length > 0) {
        overlapDeductions.push({
          domain: rule.shared_domain,
          canonical: canonicalCode,
          satisfied_for: satisfiedFor,
        });
      }
    }

    // 7. Build response bundles
    let totalMeasures = 0;
    let totalDeduped = 0;
    let totalMet = 0;

    const bundles = matchedBundles.map((bundle) => {
      const measures = (bundleMeasuresById.get(bundle.bundle_id) ?? [])
        .map((bm) => {
          const gap = gapByMeasure.get(bm.measure_id);
          const isDeduplicated = dedupSet.has(bm.measure_code);
          const status = gap?.gap_status ?? 'not_met';

          return {
            measure_code: bm.measure_code,
            measure_name: bm.measure_name,
            description: bm.description,
            frequency: bm.frequency,
            ecqm_reference: bm.ecqm_reference,
            status,
            due_date: gap?.due_date ?? null,
            identified_date: gap?.identified_date ?? null,
            resolved_date: gap?.resolved_date ?? null,
            care_gap_id: gap?.care_gap_id ?? null,
            is_deduplicated: isDeduplicated,
            dedup_source: isDeduplicated ? dedupSet.get(bm.measure_code)! : null,
          };
        });

      const metCount = measures.filter(
        (m) => !m.is_deduplicated && (m.status === 'met' || m.status === 'closed'),
      ).length;
      const activeCount = measures.filter((m) => !m.is_deduplicated).length;
      const compliancePct = activeCount > 0 ? Math.round((metCount / activeCount) * 100) : 0;

      totalMeasures += measures.length;
      totalDeduped += measures.filter((m) => m.is_deduplicated).length;
      totalMet += metCount;

      return {
        bundle_code: bundle.bundle_code,
        condition_name: bundle.condition_name,
        bundle_size: bundle.bundle_size,
        compliance_pct: compliancePct,
        met_count: metCount,
        measures,
      };
    });

    const activeMeasures = totalMeasures - totalDeduped;
    const overallCompliance = activeMeasures > 0 ? Math.round((totalMet / activeMeasures) * 100) : 0;

    const response = {
      success: true,
      data: {
        patient_id: patient.patient_id,
        total_measures: totalMeasures,
        deduplicated_measures: totalDeduped,
        overall_compliance_pct: overallCompliance,
        bundles,
        overlap_deductions: overlapDeductions,
      },
    };
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    request.log.info(
      {
        route: '/patients/:id/care-bundle',
        patient_id: patient.patient_id,
        bundles_count: bundles.length,
        measures_count: totalMeasures,
        deduplicated_measures: totalDeduped,
        duration_ms: Math.round(durationMs * 100) / 100,
      },
      'Route timing',
    );
    return reply.send(response);
  });

  // GET /patients/:id/notes — Clinical notes for a patient
  fastify.get<{ Params: { id: string }; Querystring: { status?: string } }>(
    '/:id/notes',
    async (request, reply) => {
      const { id } = request.params;
      const { status } = request.query;

      const notes = await sql`
        SELECT cn.note_id, cn.visit_type, cn.status, cn.chief_complaint,
               cn.finalized_at, cn.created_date, cn.updated_date,
               au.first_name || ' ' || au.last_name AS author_name
        FROM phm_edw.clinical_note cn
        JOIN public.app_users au ON au.id = cn.author_user_id
        WHERE cn.patient_id = ${id}::int
          AND cn.active_ind = 'Y'
          ${status ? sql`AND cn.status = ${status}` : sql``}
        ORDER BY cn.created_date DESC
      `;

      return reply.send({ success: true, data: notes });
    },
  );

  // POST /patients — Create patient
  fastify.post('/', { preHandler: requirePatientWrite }, async (request, reply) => {
    const parseResult = patientCreateSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: parseResult.error.flatten().fieldErrors,
        },
      });
    }

    const data = parseResult.data;

    const [patient] = await sql`
      INSERT INTO phm_edw.patient (
        first_name, last_name, mrn,
        date_of_birth, gender, active_ind, created_date, updated_date
      )
      VALUES (
        ${data.first_name}, ${data.last_name}, ${data.mrn},
        ${data.date_of_birth}, ${data.gender}, 'Y', NOW(), NOW()
      )
      RETURNING patient_id AS id, first_name, last_name, mrn
    `;

    await request.auditLog('create', 'patient', String(patient.id));

    return reply.status(201).send({
      success: true,
      data: patient,
    });
  });
}

// --- PG fallback for patient list ---
async function pgPatientList(
  search: string | undefined,
  scoped: boolean,
  providerId: number | undefined,
  sort_by: string,
  sort_order: string,
  per_page: number,
  offset: number,
  risk_level?: 'low' | 'moderate' | 'high' | 'critical',
  measure?: string,
  cohort?: 'eligible' | 'compliant' | 'noncompliant',
): Promise<{ patients: Record<string, unknown>[]; total: number }> {
  const riskLevels = risk_level === 'moderate' ? ['moderate', 'medium'] : risk_level ? [risk_level] : [];
  const measureCohort = measure ? (cohort ?? 'eligible') : undefined;

  const [[countResult], patients] = await Promise.all([
    sql<{ total: number }[]>`
      SELECT COUNT(*)::int AS total
      FROM phm_edw.patient p
      WHERE p.active_ind = 'Y'
        ${scoped ? sql`AND p.pcp_provider_id = ${providerId!}` : sql``}
        ${search ? sql`AND (p.first_name || ' ' || p.last_name) ILIKE ${`%${search}%`}` : sql``}
        ${risk_level ? sql`AND EXISTS (
          SELECT 1
          FROM phm_star.dim_patient dp
          JOIN phm_star.fact_patient_composite fpc ON fpc.patient_key = dp.patient_key
          WHERE dp.patient_id = p.patient_id
            AND LOWER(fpc.risk_tier) = ANY(${riskLevels})
        )` : sql``}
        ${measure ? sql`AND EXISTS (
          SELECT 1
          FROM phm_star.dim_patient dp
          JOIN phm_star.fact_measure_result fmr ON fmr.patient_key = dp.patient_key
          JOIN phm_star.dim_measure dm ON dm.measure_key = fmr.measure_key
          WHERE dp.patient_id = p.patient_id
            AND LOWER(dm.measure_code) = LOWER(${measure})
            AND fmr.source = 'sql_bundle'
            AND fmr.evaluation_scope = 'full_population'
            AND fmr.reconciliation_status = 'authoritative'
            ${measureCohort === 'eligible' ? sql`AND fmr.denominator_flag = TRUE` : sql``}
            ${measureCohort === 'compliant' ? sql`AND fmr.numerator_flag = TRUE` : sql``}
            ${measureCohort === 'noncompliant' ? sql`AND fmr.denominator_flag = TRUE AND fmr.numerator_flag = FALSE` : sql``}
        )` : sql``}
    `,
    sql`
      SELECT
        p.patient_id AS id,
        p.first_name,
        p.last_name,
        p.mrn,
        p.date_of_birth,
        p.gender,
        p.active_ind
      FROM phm_edw.patient p
      WHERE p.active_ind = 'Y'
        ${scoped ? sql`AND p.pcp_provider_id = ${providerId!}` : sql``}
        ${search ? sql`AND (p.first_name || ' ' || p.last_name) ILIKE ${`%${search}%`}` : sql``}
        ${risk_level ? sql`AND EXISTS (
          SELECT 1
          FROM phm_star.dim_patient dp
          JOIN phm_star.fact_patient_composite fpc ON fpc.patient_key = dp.patient_key
          WHERE dp.patient_id = p.patient_id
            AND LOWER(fpc.risk_tier) = ANY(${riskLevels})
        )` : sql``}
        ${measure ? sql`AND EXISTS (
          SELECT 1
          FROM phm_star.dim_patient dp
          JOIN phm_star.fact_measure_result fmr ON fmr.patient_key = dp.patient_key
          JOIN phm_star.dim_measure dm ON dm.measure_key = fmr.measure_key
          WHERE dp.patient_id = p.patient_id
            AND LOWER(dm.measure_code) = LOWER(${measure})
            AND fmr.source = 'sql_bundle'
            AND fmr.evaluation_scope = 'full_population'
            AND fmr.reconciliation_status = 'authoritative'
            ${measureCohort === 'eligible' ? sql`AND fmr.denominator_flag = TRUE` : sql``}
            ${measureCohort === 'compliant' ? sql`AND fmr.numerator_flag = TRUE` : sql``}
            ${measureCohort === 'noncompliant' ? sql`AND fmr.denominator_flag = TRUE AND fmr.numerator_flag = FALSE` : sql``}
        )` : sql``}
      ORDER BY
        ${sort_by === 'name' ? sql`p.last_name` : sql`p.patient_id`}
        ${sort_order === 'desc' ? sql`DESC` : sql`ASC`}
      LIMIT ${per_page}
      OFFSET ${offset}
    `,
  ]);

  return { patients, total: countResult?.total ?? 0 };
}
