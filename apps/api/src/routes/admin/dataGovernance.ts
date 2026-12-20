// =============================================================================
// Medgnosis API — Admin Data Models, Terminologies, Knowledge & OMOP Governance
// Mounted under /api/v1/admin (inherits authenticate + requireRole(['admin']))
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';
import { listIntegrations } from '../../services/integrations/index.js';

// Mirrors the OMOP v5.4 static lookup tables in services/omopExport.ts
const MAPPED_OMOP_SNOMED = [
  '44054006', '73211009', '59621000', '38341003',
  '13645005', '195662009', '40055000', '162864005',
  '15777000', '230690007', '22298006', '53741008',
  '233604007', '68496003', '126906006', '254837009',
];
const MAPPED_OMOP_LOINC = [
  '8302-2', '29463-7', '39156-5', '8480-6', '8462-4', '2093-3',
  '2571-8', '2085-9', '4548-4', '6299-2', '2160-0', '2345-7',
  '6690-2', '718-7', '4544-3', '777-3',
];

export default async function adminDataGovernanceRoutes(app: FastifyInstance) {
  // ── Standard Clinical Terminologies & VSAC Summary ────────────────────────
  app.get('/terminologies/summary', async () => {
    const [totalsRow, codeSystems, measureBridges, unbridgedRows] = await Promise.all([
      sql<{
        value_sets: string;
        codes: string;
        bridged_measures: string;
        expansion_cache: string;
        crosswalk_entries: string;
        unmapped_crosswalks: string;
        dx_ontology_entries: string;
        latest_ingested_at: string | null;
      }[]>`
        SELECT
          (SELECT COUNT(*) FROM phm_edw.vsac_value_set)::text AS value_sets,
          (SELECT COUNT(*) FROM phm_edw.vsac_value_set_code)::text AS codes,
          (SELECT COUNT(DISTINCT measure_id) FROM phm_edw.measure_value_set)::text AS bridged_measures,
          (SELECT COUNT(*) FROM phm_edw.vsac_expansion_cache)::text AS expansion_cache,
          (SELECT COUNT(*) FROM phm_edw.code_crosswalk WHERE active_ind = 'Y')::text AS crosswalk_entries,
          (SELECT COUNT(*) FROM phm_edw.code_crosswalk WHERE active_ind = 'Y' AND (target_code IS NULL OR target_code = ''))::text AS unmapped_crosswalks,
          (SELECT COUNT(*) FROM phm_edw.dx_ontology WHERE active_ind = 'Y')::text AS dx_ontology_entries,
          (SELECT MAX(ingested_at)::text FROM phm_edw.vsac_value_set) AS latest_ingested_at
      `,
      sql<{
        code_system: string;
        code_count: string;
        value_set_count: string;
        latest_version: string | null;
      }[]>`
        SELECT
          code_system,
          COUNT(*)::text AS code_count,
          COUNT(DISTINCT value_set_oid)::text AS value_set_count,
          MAX(code_system_version) AS latest_version
        FROM phm_edw.vsac_value_set_code
        GROUP BY code_system
        ORDER BY COUNT(*) DESC
        LIMIT 20
      `,
      sql<{
        measure_code: string;
        measure_name: string;
        vsac_cms_id: string | null;
        total_value_sets: string;
        unclassified_count: string;
        measure_version: string | null;
        vsac_expansion_version: string | null;
      }[]>`
        SELECT
          md.measure_code,
          md.measure_name,
          MIN(mvs.vsac_cms_id) AS vsac_cms_id,
          COUNT(mvs.value_set_oid)::text AS total_value_sets,
          COUNT(*) FILTER (WHERE COALESCE(mvs.population_role, 'unclassified') = 'unclassified')::text AS unclassified_count,
          md.measure_code AS measure_version,
          MAX(vs.expansion_version) AS vsac_expansion_version
        FROM phm_edw.measure_definition md
        JOIN phm_edw.measure_value_set mvs ON mvs.measure_id = md.measure_id
        LEFT JOIN phm_edw.vsac_value_set vs ON vs.value_set_oid = mvs.value_set_oid
        WHERE md.active_ind = 'Y'
        GROUP BY md.measure_id, md.measure_code, md.measure_name
        ORDER BY md.measure_code ASC
      `.catch(async () => {
        // Fallback if role column differs in minimal test schema
        return sql<{
          measure_code: string;
          measure_name: string;
          vsac_cms_id: string | null;
          total_value_sets: string;
          unclassified_count: string;
          measure_version: string | null;
          vsac_expansion_version: string | null;
        }[]>`
          SELECT
            md.measure_code,
            md.measure_name,
            MIN(mvs.vsac_cms_id) AS vsac_cms_id,
            COUNT(mvs.value_set_oid)::text AS total_value_sets,
            '0'::text AS unclassified_count,
            md.measure_code AS measure_version,
            MAX(vs.expansion_version) AS vsac_expansion_version
          FROM phm_edw.measure_definition md
          JOIN phm_edw.measure_value_set mvs ON mvs.measure_id = md.measure_id
          LEFT JOIN phm_edw.vsac_value_set vs ON vs.value_set_oid = mvs.value_set_oid
          WHERE md.active_ind = 'Y'
          GROUP BY md.measure_id, md.measure_code, md.measure_name
          ORDER BY md.measure_code ASC
        `;
      }),
      sql<{ measure_code: string }[]>`
        SELECT md.measure_code
        FROM phm_edw.measure_definition md
        WHERE md.measure_code ~ '^CMS'
          AND md.active_ind = 'Y'
          AND NOT EXISTS (
            SELECT 1 FROM phm_edw.measure_value_set b WHERE b.measure_id = md.measure_id
          )
        ORDER BY md.measure_code
      `,
    ]);

    const t = totalsRow[0];
    const bridges = measureBridges.map((row) => ({
      measureCode: row.measure_code,
      measureName: row.measure_name,
      vsacCmsId: row.vsac_cms_id,
      totalValueSets: Number(row.total_value_sets),
      unclassifiedCount: Number(row.unclassified_count),
      versionDrift: Boolean(row.vsac_cms_id && row.vsac_cms_id !== row.measure_code),
      measureVersion: row.measure_version,
      vsacExpansionVersion: row.vsac_expansion_version,
    }));

    return {
      success: true,
      data: {
        totals: {
          valueSets: Number(t?.value_sets ?? 0),
          codes: Number(t?.codes ?? 0),
          bridgedMeasures: Number(t?.bridged_measures ?? 0),
          unbridgedCmsMeasures: unbridgedRows.length,
          expansionCacheEntries: Number(t?.expansion_cache ?? 0),
          crosswalkEntries: Number(t?.crosswalk_entries ?? 0),
          unmappedCrosswalks: Number(t?.unmapped_crosswalks ?? 0),
          dxOntologyEntries: Number(t?.dx_ontology_entries ?? 0),
          measuresWithDrift: bridges.filter((b) => b.versionDrift).length,
          totalUnclassifiedValueSets: bridges.reduce((sum, b) => sum + b.unclassifiedCount, 0),
        },
        codeSystems: codeSystems.map((cs) => ({
          codeSystem: cs.code_system,
          codeCount: Number(cs.code_count),
          valueSetCount: Number(cs.value_set_count),
          latestVersion: cs.latest_version,
        })),
        measureBridges: bridges,
        unbridgedCmsMeasures: unbridgedRows.map((r) => r.measure_code),
        latestIngestedAt: t?.latest_ingested_at ?? null,
      },
    };
  });

  // ── Clinical Knowledge & Proprietary Logic Summary ────────────────────────
  app.get('/knowledge/summary', async () => {
    const [rules, bundles, riskModels, cohorts, protocols, countsRow] = await Promise.all([
      sql<{
        rule_id: number;
        entity: string;
        attribute: string;
        value_text: string | null;
        value_numeric: string | null;
        unit: string | null;
        effective_date: string | null;
        expiration_date: string | null;
        source: string | null;
        active_ind: string;
      }[]>`
        SELECT
          rule_id, entity, attribute, value_text, value_numeric::text AS value_numeric,
          unit, effective_date::text, expiration_date::text, source, active_ind
        FROM phm_edw.clinical_rule
        ORDER BY entity ASC, attribute ASC, effective_date DESC
        LIMIT 250
      `,
      sql<{
        bundle_code: string;
        condition_name: string;
        icd10_pattern: string | null;
        bundle_size: number;
        active_ind: string;
        measure_count: string;
      }[]>`
        SELECT
          cb.bundle_code,
          cb.condition_name,
          cb.icd10_pattern,
          cb.bundle_size,
          cb.active_ind,
          COUNT(bm.measure_id)::text AS measure_count
        FROM phm_edw.condition_bundle cb
        LEFT JOIN phm_edw.bundle_measure bm ON bm.bundle_id = cb.bundle_id AND bm.active_ind = 'Y'
        GROUP BY cb.bundle_id, cb.bundle_code, cb.condition_name, cb.icd10_pattern, cb.bundle_size, cb.active_ind
        ORDER BY cb.bundle_code ASC
      `,
      sql<{
        model_code: string;
        model_name: string;
        model_version: string | null;
        model_type: string | null;
        description: string | null;
        is_active: boolean;
        scored_patients: string;
        open_care_gaps: string;
        last_computed: string | null;
      }[]>`
        SELECT
          rm.model_code,
          rm.model_name,
          rm.model_version,
          rm.model_type,
          rm.description,
          rm.is_active,
          COUNT(prs.patient_id)::text AS scored_patients,
          COUNT(*) FILTER (WHERE prs.care_gap = TRUE)::text AS open_care_gaps,
          MAX(prs.computed_date)::text AS last_computed
        FROM phm_star.dim_risk_model rm
        LEFT JOIN phm_edw.population_risk_score prs ON prs.model_code = rm.model_code
        GROUP BY rm.model_code, rm.model_name, rm.model_version, rm.model_type, rm.description, rm.is_active
        ORDER BY rm.model_name ASC
      `,
      sql<{
        cohort_id: number;
        name: string;
        description: string | null;
        created_by: string | null;
        active_ind: string;
      }[]>`
        SELECT cohort_id, name, description, created_by, active_ind
        FROM phm_edw.cohort_definition
        WHERE active_ind = 'Y'
        ORDER BY cohort_id ASC
        LIMIT 100
      `,
      sql<{
        protocol_id: number;
        protocol_code: string;
        protocol_name: string;
        active_ind: string;
        item_count: string;
        enrolled_patients: string;
      }[]>`
        SELECT
          op.protocol_id,
          op.protocol_code,
          op.protocol_name,
          op.active_ind,
          (SELECT COUNT(*) FROM phm_edw.order_protocol_item opi WHERE opi.protocol_id = op.protocol_id AND opi.active_ind = 'Y')::text AS item_count,
          (SELECT COUNT(*) FROM phm_edw.protocol_enrollment pe WHERE pe.protocol_id = op.protocol_id AND pe.status = 'active')::text AS enrolled_patients
        FROM phm_edw.order_protocol op
        ORDER BY op.protocol_name ASC
      `,
      sql<{ overlap_rules: string; cms_benchmarks: string }[]>`
        SELECT
          (SELECT COUNT(*) FROM phm_edw.bundle_overlap_rule WHERE active_ind = 'Y')::text AS overlap_rules,
          (SELECT COUNT(*) FROM phm_edw.cms_benchmark)::text AS cms_benchmarks
      `,
    ]);

    const mappedRules = rules.map((r) => ({
      rule_id: r.rule_id,
      entity: r.entity,
      attribute: r.attribute,
      rule_name: `${r.entity} · ${r.attribute}`,
      operator: r.unit ? `(${r.unit})` : null,
      threshold_value: r.value_numeric ?? r.value_text,
      effective_from: r.effective_date,
      effective_to: r.expiration_date,
      is_active: r.active_ind === 'Y',
      source_citation: r.source,
    }));

    const mappedBundles = bundles.map((b) => ({
      bundle_code: b.bundle_code,
      bundle_name: b.condition_name,
      category: b.bundle_code.split('-')[0] ?? null,
      icd10_pattern: b.icd10_pattern,
      measure_count: Number(b.measure_count || b.bundle_size || 0),
      overlap_rule_count: 0,
      is_active: b.active_ind === 'Y',
    }));

    return {
      success: true,
      data: {
        totals: {
          activeRules: mappedRules.filter((r) => r.is_active).length,
          totalRules: mappedRules.length,
          activeBundles: mappedBundles.filter((b) => b.is_active).length,
          totalBundles: mappedBundles.length,
          overlapRules: Number(countsRow[0]?.overlap_rules ?? 0),
          orderProtocols: protocols.length,
          cohorts: cohorts.length,
          riskModels: riskModels.length,
          cmsBenchmarks: Number(countsRow[0]?.cms_benchmarks ?? 0),
        },
        rules: mappedRules,
        bundles: mappedBundles,
        riskModels: riskModels.map((m) => ({
          ...m,
          scored_patients: Number(m.scored_patients),
          open_care_gaps: Number(m.open_care_gaps),
        })),
        cohorts: cohorts.map((c) => ({
          cohort_id: c.cohort_id,
          cohort_code: `COH-${c.cohort_id}`,
          cohort_name: c.name,
          category: c.created_by === 'system' ? 'Standard' : 'Custom',
          is_standard: c.created_by === 'system',
          member_count: 0,
        })),
        orderProtocols: protocols.map((p) => ({
          protocol_id: p.protocol_id,
          protocol_code: p.protocol_code,
          protocol_name: p.protocol_name,
          item_count: Number(p.item_count),
          enrolled_patients: Number(p.enrolled_patients),
          is_active: p.active_ind === 'Y',
        })),
      },
    };
  });

  // ── Audited Lifecycle Toggle: Care-Gap Bundle ─────────────────────────────
  app.patch<{
    Params: { bundleCode: string };
    Body: { active?: boolean; reason?: string };
  }>('/knowledge/bundles/:bundleCode/status', async (req, reply) => {
    const { bundleCode } = req.params;
    const active = req.body?.active;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (typeof active !== 'boolean') {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'active (boolean) is required' },
      });
    }
    const [updated] = await sql<{ bundle_code: string; active_ind: string }[]>`
      UPDATE phm_edw.condition_bundle
      SET active_ind = ${active ? 'Y' : 'N'}, updated_date = NOW()
      WHERE bundle_code = ${bundleCode}
      RETURNING bundle_code, active_ind
    `;
    if (!updated) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Condition bundle not found' },
      });
    }
    await req.auditLog('clinical_bundle_status_update', 'condition_bundle', bundleCode, {
      active,
      reason_provided: reason.length > 0,
    });
    return { success: true, data: { bundle_code: updated.bundle_code, is_active: updated.active_ind === 'Y' } };
  });

  // ── Audited Lifecycle Toggle: Clinical Rule ───────────────────────────────
  app.patch<{
    Params: { ruleId: string };
    Body: { active?: boolean; reason?: string };
  }>('/knowledge/rules/:ruleId/status', async (req, reply) => {
    const ruleId = Number(req.params.ruleId);
    const active = req.body?.active;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!Number.isInteger(ruleId) || ruleId <= 0 || typeof active !== 'boolean') {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Valid ruleId and active (boolean) are required' },
      });
    }
    const [updated] = await sql<{ rule_id: number; entity: string; attribute: string; active_ind: string }[]>`
      UPDATE phm_edw.clinical_rule
      SET active_ind = ${active ? 'Y' : 'N'}, updated_date = NOW()
      WHERE rule_id = ${ruleId}
      RETURNING rule_id, entity, attribute, active_ind
    `;
    if (!updated) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Clinical rule not found' },
      });
    }
    await req.auditLog('clinical_rule_status_update', 'clinical_rule', String(ruleId), {
      entity: updated.entity,
      attribute: updated.attribute,
      active,
      reason_provided: reason.length > 0,
    });
    return { success: true, data: { rule_id: updated.rule_id, is_active: updated.active_ind === 'Y' } };
  });

  // ── OMOP CDM v5.4 Mapping Coverage Audit ──────────────────────────────────
  app.get('/omop/coverage', async () => {
    const [patientStats, condStats, obsStats, topUnmappedConds, topUnmappedObs] = await Promise.all([
      sql<{ total: string; mapped: string }[]>`
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE LOWER(COALESCE(race, '')) IN ('white', 'black', 'asian', 'native', 'other'))::text AS mapped
        FROM phm_edw.patient
      `,
      sql<{ total: string; mapped: string }[]>`
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE c.condition_code = ANY(${MAPPED_OMOP_SNOMED}))::text AS mapped
        FROM phm_edw.condition_diagnosis cd
        JOIN phm_edw.condition c ON c.condition_id = cd.condition_id
      `.catch(() => [{ total: '0', mapped: '0' }]),
      sql<{ total: string; mapped: string }[]>`
        SELECT
          GREATEST(0, COALESCE(c.reltuples, 0))::bigint::text AS total,
          '0'::text AS mapped
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'phm_edw'
        WHERE c.relname = 'observation'
      `,
      sql<{ code: string; label: string | null; row_count: string }[]>`
        SELECT
          c.condition_code AS code,
          c.condition_name AS label,
          COUNT(*)::text AS row_count
        FROM phm_edw.condition_diagnosis cd
        JOIN phm_edw.condition c ON c.condition_id = cd.condition_id
        WHERE NOT (c.condition_code = ANY(${MAPPED_OMOP_SNOMED}))
        GROUP BY c.condition_code, c.condition_name
        ORDER BY COUNT(*) DESC
        LIMIT 8
      `.catch(() => [] as { code: string; label: string | null; row_count: string }[]),
      sql<{ code: string; label: string | null; row_count: string }[]>`
        SELECT
          observation_code AS code,
          observation_desc AS label,
          COUNT(*)::text AS row_count
        FROM (
          SELECT observation_code, observation_desc
          FROM phm_edw.observation
          LIMIT 25000
        ) sample_obs
        WHERE NOT (observation_code = ANY(${MAPPED_OMOP_LOINC}))
        GROUP BY observation_code, observation_desc
        ORDER BY COUNT(*) DESC
        LIMIT 8
      `.catch(() => [] as { code: string; label: string | null; row_count: string }[]),
    ]);

    const pTotal = Number(patientStats[0]?.total ?? 0);
    const pMapped = Number(patientStats[0]?.mapped ?? 0);
    const cTotal = Number(condStats[0]?.total ?? 0);
    const cMapped = Number(condStats[0]?.mapped ?? 0);
    const oTotal = Number(obsStats[0]?.total ?? 0);

    return {
      success: true,
      data: {
        cdmVersion: 'OMOP CDM v5.4',
        vocabularyMode: 'Curated SNOMED/LOINC Static Map (services/omopExport.ts)',
        domains: [
          {
            domain: 'person',
            sourceTable: 'phm_edw.patient',
            totalSourceRows: pTotal,
            mappedConceptRows: pMapped,
            unmappedRows: Math.max(0, pTotal - pMapped),
            coveragePct: pTotal > 0 ? Math.round((pMapped / pTotal) * 1000) / 10 : 100,
            mappedCodeCount: 7,
          },
          {
            domain: 'condition_occurrence',
            sourceTable: 'phm_edw.condition_diagnosis',
            totalSourceRows: cTotal,
            mappedConceptRows: cMapped,
            unmappedRows: Math.max(0, cTotal - cMapped),
            coveragePct: cTotal > 0 ? Math.round((cMapped / cTotal) * 1000) / 10 : 0,
            mappedCodeCount: MAPPED_OMOP_SNOMED.length,
          },
          {
            domain: 'measurement',
            sourceTable: 'phm_edw.observation',
            totalSourceRows: oTotal,
            mappedConceptRows: 0,
            unmappedRows: oTotal,
            coveragePct: 0,
            mappedCodeCount: MAPPED_OMOP_LOINC.length,
          },
        ],
        topUnmappedCodes: [
          ...topUnmappedConds.map((u) => ({
            domain: 'condition_occurrence',
            codeSystem: 'SNOMED / ICD-10',
            code: u.code,
            label: u.label,
            rowCount: Number(u.row_count),
          })),
          ...topUnmappedObs.map((u) => ({
            domain: 'measurement',
            codeSystem: 'LOINC (25k sample)',
            code: u.code,
            label: u.label,
            rowCount: Number(u.row_count),
          })),
        ],
      },
    };
  });

  // ── 4-Schema Warehouse Health & Real-Time Lane Posture ────────────────────
  app.get('/warehouse/schema-health', async () => {
    const [schemas, edwTop, starMvs, rtStats, tombstones, migSummary] = await Promise.all([
      sql<{
        schema_name: string;
        table_count: string;
        approx_rows: string;
        size_bytes: string;
      }[]>`
        SELECT
          n.nspname AS schema_name,
          COUNT(*)::text AS table_count,
          COALESCE(SUM(GREATEST(0, c.reltuples)), 0)::bigint::text AS approx_rows,
          COALESCE(SUM(pg_total_relation_size(c.oid)), 0)::bigint::text AS size_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('phm_edw', 'phm_star', 'phm_rt', 'public')
          AND c.relkind IN ('r', 'p')
        GROUP BY n.nspname
        ORDER BY n.nspname
      `,
      sql<{
        schema_name: string;
        table_name: string;
        approx_rows: string;
        size_bytes: string;
      }[]>`
        SELECT
          n.nspname AS schema_name,
          c.relname AS table_name,
          GREATEST(0, COALESCE(c.reltuples, 0))::bigint::text AS approx_rows,
          pg_total_relation_size(c.oid)::bigint::text AS size_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'phm_edw' AND c.relkind IN ('r', 'p')
        ORDER BY GREATEST(0, COALESCE(c.reltuples, 0)) DESC
        LIMIT 12
      `,
      sql<{
        view_name: string;
        is_populated: boolean;
        approx_rows: string;
        size_bytes: string;
      }[]>`
        SELECT
          m.matviewname AS view_name,
          m.ispopulated AS is_populated,
          GREATEST(0, COALESCE(c.reltuples, 0))::bigint::text AS approx_rows,
          COALESCE(pg_total_relation_size(c.oid), 0)::bigint::text AS size_bytes
        FROM pg_matviews m
        LEFT JOIN pg_namespace n ON n.nspname = m.schemaname
        LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = m.matviewname
        WHERE m.schemaname = 'phm_star'
        ORDER BY m.matviewname
      `,
      sql<{
        admissions: string;
        vital_streams: string;
        ews_scores: string;
        glucose_streams: string;
        latest_vital_at: string | null;
      }[]>`
        SELECT
          (SELECT COUNT(*) FROM phm_rt.admission)::text AS admissions,
          (SELECT COUNT(*) FROM phm_rt.vital_stream)::text AS vital_streams,
          (SELECT COUNT(*) FROM phm_rt.ews_score)::text AS ews_scores,
          (SELECT COUNT(*) FROM phm_rt.glucose_stream)::text AS glucose_streams,
          (SELECT MAX(recorded_at)::text FROM phm_rt.vital_stream) AS latest_vital_at
      `.catch(() => [
        { admissions: '0', vital_streams: '0', ews_scores: '0', glucose_streams: '0', latest_vital_at: null },
      ]),
      sql<{ deleted_count: string; active_count: string }[]>`
        SELECT
          COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::text AS deleted_count,
          COUNT(*) FILTER (WHERE deleted_at IS NULL)::text AS active_count
        FROM phm_edw.ehr_resource_crosswalk
      `.catch(() => [{ deleted_count: '0', active_count: '0' }]),
      sql<{ applied: string; latest_name: string | null; latest_applied_at: string | null }[]>`
        SELECT
          COUNT(*)::text AS applied,
          (SELECT name FROM public._migrations ORDER BY applied_at DESC LIMIT 1) AS latest_name,
          (SELECT applied_at::text FROM public._migrations ORDER BY applied_at DESC LIMIT 1) AS latest_applied_at
        FROM public._migrations
      `,
    ]);

    const SCHEMA_LABELS: Record<string, string> = {
      phm_edw: 'Enterprise Data Warehouse (3NF)',
      phm_star: 'Analytics Star Schema (Kimball)',
      phm_rt: 'Real-Time Acute Surveillance',
      public: 'Auth, Security & Audit Platform',
    };

    const rt = rtStats[0];
    const tb = tombstones[0];
    const mig = migSummary[0];

    return {
      success: true,
      data: {
        schemas: schemas.map((s) => ({
          schema: s.schema_name,
          label: SCHEMA_LABELS[s.schema_name] ?? s.schema_name,
          tableCount: Number(s.table_count),
          approxTotalRows: Number(s.approx_rows),
          totalSizeBytes: Number(s.size_bytes),
        })),
        edwTopTables: edwTop.map((t) => ({
          schema_name: t.schema_name,
          table_name: t.table_name,
          approx_rows: Number(t.approx_rows),
          size_bytes: Number(t.size_bytes),
        })),
        starMatViews: starMvs.map((mv) => ({
          view_name: mv.view_name,
          is_populated: mv.is_populated,
          approx_rows: Number(mv.approx_rows),
          size_bytes: Number(mv.size_bytes),
        })),
        realtimeLane: {
          sourceMode: (process.env['SURVEILLANCE_SOURCE'] ?? 'simulated').toLowerCase(),
          admissions: Number(rt?.admissions ?? 0),
          vitalStreams: Number(rt?.vital_streams ?? 0),
          ewsScores: Number(rt?.ews_scores ?? 0),
          glucoseStreams: Number(rt?.glucose_streams ?? 0),
          latestVitalAt: rt?.latest_vital_at ?? null,
        },
        tombstones: {
          softDeletedCrosswalkRows: Number(tb?.deleted_count ?? 0),
          activeCrosswalkRows: Number(tb?.active_count ?? 0),
        },
        migrations: {
          applied: Number(mig?.applied ?? 0),
          latestName: mig?.latest_name ?? null,
          latestAppliedAt: mig?.latest_applied_at ?? null,
        },
      },
    };
  });

  // ── External Clinical Feeds Registry (Epic, LIS, RIS/PACS + Surveillance) ──
  app.get('/integrations/registry', async () => {
    return {
      success: true,
      data: {
        integrations: listIntegrations(),
        surveillanceSource: (process.env['SURVEILLANCE_SOURCE'] ?? 'simulated').toLowerCase(),
      },
    };
  });

  // ── Complete Quality Measures Library (All CMS eCQMs & Chronic Bundles) ───
  app.get<{
    Querystring: {
      category?: string;
      status?: string;
      evaluated_only?: string;
      search?: string;
    };
  }>('/measures/library', async (req) => {
    const category = (req.query.category ?? 'all').toLowerCase();
    const status = (req.query.status ?? 'active').toLowerCase();
    const evaluatedOnly = req.query.evaluated_only === 'true';
    const search = (req.query.search ?? '').trim().toLowerCase();

    const rows = await sql<{
      measure_id: number;
      measure_code: string;
      measure_name: string;
      measure_type: string | null;
      description: string | null;
      denominator_criteria: string | null;
      numerator_criteria: string | null;
      exclusion_criteria: string | null;
      denominator_exception: string | null;
      active_ind: string;
      effective_start_date: string | null;
      effective_end_date: string | null;
      bundle_code: string | null;
      bundle_name: string | null;
      frequency: string | null;
      guideline_source: string | null;
      loinc_code: string | null;
      target_text: string | null;
      value_set_count: string;
      vsac_cms_id: string | null;
      denominator_count: string;
      numerator_count: string;
      exclusion_count: string;
    }[]>`
      WITH eval_stats AS (
        SELECT
          dm.measure_id,
          dm.measure_code,
          dm.frequency,
          dm.guideline_source,
          dm.loinc_code,
          dm.target_text,
          COUNT(*) FILTER (WHERE fmr.denominator_flag = TRUE)::text AS denominator_count,
          COUNT(*) FILTER (WHERE fmr.denominator_flag = TRUE AND fmr.numerator_flag = TRUE)::text AS numerator_count,
          COUNT(*) FILTER (WHERE fmr.exclusion_flag = TRUE)::text AS exclusion_count
        FROM phm_star.dim_measure dm
        LEFT JOIN phm_star.fact_measure_result fmr
          ON fmr.measure_key = dm.measure_key
          AND fmr.evaluation_scope = 'full_population'
          AND fmr.reconciliation_status = 'authoritative'
        GROUP BY dm.measure_id, dm.measure_code, dm.frequency, dm.guideline_source, dm.loinc_code, dm.target_text
      ),
      bundle_links AS (
        SELECT DISTINCT ON (bm.measure_id)
          bm.measure_id,
          cb.bundle_code,
          cb.condition_name AS bundle_name
        FROM phm_edw.bundle_measure bm
        JOIN phm_edw.condition_bundle cb ON cb.bundle_id = bm.bundle_id
        WHERE bm.active_ind = 'Y'
        ORDER BY bm.measure_id, bm.ordinal ASC
      ),
      vsac_links AS (
        SELECT
          measure_id,
          COUNT(*)::text AS value_set_count,
          MIN(vsac_cms_id) AS vsac_cms_id
        FROM phm_edw.measure_value_set
        GROUP BY measure_id
      )
      SELECT
        md.measure_id,
        md.measure_code,
        md.measure_name,
        md.measure_type,
        md.description,
        md.denominator_criteria,
        md.numerator_criteria,
        md.exclusion_criteria,
        md.denominator_exception,
        md.active_ind,
        md.effective_start_date::text,
        md.effective_end_date::text,
        bl.bundle_code,
        bl.bundle_name,
        es.frequency,
        es.guideline_source,
        es.loinc_code,
        es.target_text,
        COALESCE(vl.value_set_count, '0') AS value_set_count,
        vl.vsac_cms_id,
        COALESCE(es.denominator_count, '0') AS denominator_count,
        COALESCE(es.numerator_count, '0') AS numerator_count,
        COALESCE(es.exclusion_count, '0') AS exclusion_count
      FROM phm_edw.measure_definition md
      LEFT JOIN eval_stats es ON es.measure_id = md.measure_id
      LEFT JOIN bundle_links bl ON bl.measure_id = md.measure_id
      LEFT JOIN vsac_links vl ON vl.measure_id = md.measure_id
      ORDER BY
        CASE WHEN md.measure_code ~ '^CMS' THEN 0 ELSE 1 END,
        md.measure_code ASC,
        md.active_ind DESC
    `;

    const mapped = rows.map((r) => {
      const denom = Number(r.denominator_count);
      const num = Number(r.numerator_count);
      const excl = Number(r.exclusion_count);
      const isCms = /^CMS/i.test(r.measure_code);
      return {
        measureId: r.measure_id,
        measureCode: r.measure_code,
        measureName: r.measure_name,
        measureType: r.measure_type ?? (isCms ? 'Process' : 'chronic'),
        category: isCms ? ('cms' as const) : ('chronic' as const),
        description: r.description,
        denominatorCriteria: r.denominator_criteria,
        numeratorCriteria: r.numerator_criteria,
        exclusionCriteria: r.exclusion_criteria,
        denominatorException: r.denominator_exception,
        isActive: r.active_ind === 'Y',
        effectiveStartDate: r.effective_start_date,
        effectiveEndDate: r.effective_end_date,
        bundleCode: r.bundle_code,
        bundleName: r.bundle_name,
        frequency: r.frequency,
        guidelineSource: r.guideline_source,
        loincCode: r.loinc_code,
        targetText: r.target_text,
        valueSetCount: Number(r.value_set_count),
        vsacCmsId: r.vsac_cms_id,
        denominator: denom,
        numerator: num,
        exclusion: excl,
        compliancePct: denom > 0 ? Math.round((num / denom) * 1000) / 10 : null,
      };
    });

    const activeList = mapped.filter((m) => m.isActive);
    const evaluatedActive = activeList.filter((m) => m.denominator > 0);
    const avgCompliancePct =
      evaluatedActive.length > 0
        ? Math.round(
            (evaluatedActive.reduce((acc, m) => acc + (m.compliancePct ?? 0), 0) / evaluatedActive.length) * 10,
          ) / 10
        : 0;

    const filtered = mapped.filter((m) => {
      if (status === 'active' && !m.isActive) return false;
      if (status === 'inactive' && m.isActive) return false;
      if (category === 'cms' && m.category !== 'cms') return false;
      if (category === 'chronic' && m.category !== 'chronic') return false;
      if (category === 'process' && m.measureType.toLowerCase() !== 'process') return false;
      if (category === 'outcome' && m.measureType.toLowerCase() !== 'outcome') return false;
      if (evaluatedOnly && m.denominator === 0) return false;
      if (search) {
        const hay = `${m.measureCode} ${m.measureName} ${m.bundleCode ?? ''} ${m.bundleName ?? ''} ${m.description ?? ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return {
      success: true,
      data: {
        totals: {
          totalActive: activeList.length,
          totalInactive: mapped.length - activeList.length,
          cmsCount: activeList.filter((m) => m.category === 'cms').length,
          chronicCount: activeList.filter((m) => m.category === 'chronic').length,
          evaluatedCount: evaluatedActive.length,
          avgCompliancePct,
          totalValueSetLinks: activeList.reduce((acc, m) => acc + m.valueSetCount, 0),
        },
        measures: filtered,
      },
    };
  });

  // ── Audited Lifecycle Toggle: Quality Measure ─────────────────────────────
  app.patch<{
    Params: { measureId: string };
    Body: { active?: boolean; reason?: string };
  }>('/measures/:measureId/status', async (req, reply) => {
    const measureId = Number(req.params.measureId);
    const active = req.body?.active;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!Number.isInteger(measureId) || measureId <= 0 || typeof active !== 'boolean') {
      return reply.status(400).send({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Valid measureId and active (boolean) are required' },
      });
    }
    const [updated] = await sql<{ measure_id: number; measure_code: string; active_ind: string }[]>`
      UPDATE phm_edw.measure_definition
      SET active_ind = ${active ? 'Y' : 'N'}, updated_date = NOW()
      WHERE measure_id = ${measureId}
      RETURNING measure_id, measure_code, active_ind
    `;
    if (!updated) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Quality measure not found' },
      });
    }
    await req.auditLog('quality_measure_status_update', 'measure_definition', String(measureId), {
      measure_code: updated.measure_code,
      active,
      reason_provided: reason.length > 0,
    });
    return {
      success: true,
      data: {
        measureId: updated.measure_id,
        measureCode: updated.measure_code,
        isActive: updated.active_ind === 'Y',
      },
    };
  });
}
