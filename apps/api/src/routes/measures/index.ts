// =============================================================================
// Medgnosis API — Quality Measure routes
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';
import { measureFilterSchema } from '@medgnosis/shared';
import { wilsonCI } from '../../services/wilsonCI.js';

export default async function measureRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /measures — List quality measures
  fastify.get('/', async (request, reply) => {
    measureFilterSchema.parse(request.query);

    const measures = await sql`
      SELECT
        md.measure_id AS id,
        md.measure_name AS title,
        md.measure_code AS code,
        md.description,
        md.active_ind
      FROM phm_edw.measure_definition md
      WHERE md.active_ind = 'Y'
      ORDER BY md.measure_code ASC
    `;

    return reply.send({
      success: true,
      data: measures,
    });
  });

  // GET /measures/:id — Measure detail with population analysis
  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const { id } = request.params;

    const [measure] = await sql`
      SELECT
        md.measure_id AS id,
        md.measure_name AS title,
        md.measure_code AS code,
        md.description,
        md.active_ind
      FROM phm_edw.measure_definition md
      WHERE md.measure_id = ${id}::int
    `;

    if (!measure) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Measure not found' },
      });
    }

    // Get population analysis from star schema
    // measure_id (from measure_definition) != measure_key (from dim_measure)
    // so we must join through dim_measure to resolve the correct key
    const populationStats = await sql`
      SELECT
        COUNT(*)::int AS total_patients,
        COUNT(*) FILTER (WHERE fmr.numerator_flag = TRUE)::int AS compliant,
        COUNT(*) FILTER (WHERE fmr.denominator_flag = TRUE)::int AS eligible
      FROM phm_star.fact_measure_result fmr
      JOIN phm_star.dim_measure dm ON dm.measure_key = fmr.measure_key
      WHERE dm.measure_id = ${id}::int
        AND fmr.source = 'sql_bundle'
        AND fmr.evaluation_scope = 'full_population'
        AND fmr.reconciliation_status = 'authoritative'
    `.catch((err) => {
      fastify.log.error({ err, measureId: id }, 'Measures: population stats query failed');
      return [{ total_patients: 0, compliant: 0, eligible: 0 }];
    });

    // Real historical period delta from fact_measure_result (GC-18 / D9)
    // Returns null when fewer than 2 distinct periods exist (never fabricates 0%).
    const periodHistory = await sql<
      Array<{ period_date: string; compliant: number; eligible: number }>
    >`
      SELECT
        COALESCE(fmr.period_end_date, fmr.calculated_at::date)::text AS period_date,
        COUNT(*) FILTER (WHERE fmr.numerator_flag = TRUE)::int AS compliant,
        COUNT(*) FILTER (WHERE fmr.denominator_flag = TRUE)::int AS eligible
      FROM phm_star.fact_measure_result fmr
      JOIN phm_star.dim_measure dm ON dm.measure_key = fmr.measure_key
      WHERE dm.measure_id = ${id}::int
        AND fmr.source = 'sql_bundle'
        AND fmr.evaluation_scope = 'full_population'
        AND fmr.reconciliation_status = 'authoritative'
      GROUP BY COALESCE(fmr.period_end_date, fmr.calculated_at::date)
      ORDER BY period_date DESC
      LIMIT 2
    `.catch(() => []);

    let trendDelta: number | null = null;
    if (periodHistory.length >= 2 && periodHistory[0].eligible > 0 && periodHistory[1].eligible > 0) {
      const currRate = (periodHistory[0].compliant / periodHistory[0].eligible) * 100;
      const prevRate = (periodHistory[1].compliant / periodHistory[1].eligible) * 100;
      trendDelta = Math.round((currRate - prevRate) * 10) / 10;
    }

    return reply.send({
      success: true,
      data: {
        ...measure,
        population: {
          ...populationStats[0],
          trend_delta: trendDelta,
        },
      },
    });
  });

  // GET /measures/:id/patients — Highest care-burden patients for this measure
  fastify.get<{
    Params: { id: string };
    Querystring: { cohort?: string; limit?: string };
  }>('/:id/patients', async (request, reply) => {
    const { id } = request.params;
    const cohort = (request.query.cohort || 'noncompliant').toLowerCase();
    const limit = Math.min(Math.max(parseInt(request.query.limit || '15', 10) || 15, 1), 50);

    const cohortFilter =
      cohort === 'compliant'
        ? sql`AND fmr.denominator_flag = TRUE AND fmr.numerator_flag = TRUE`
        : cohort === 'eligible'
          ? sql`AND fmr.denominator_flag = TRUE`
          : sql`AND fmr.denominator_flag = TRUE AND COALESCE(fmr.numerator_flag, FALSE) = FALSE`;

    const rows = await sql`
      SELECT
        dp.patient_id,
        COALESCE(NULLIF(TRIM(dp.full_name), ''), TRIM(p.first_name || ' ' || p.last_name)) AS patient_name,
        p.mrn,
        COALESCE(fpc.age, EXTRACT(YEAR FROM AGE(CURRENT_DATE, p.date_of_birth))::int) AS age,
        COALESCE(fpc.gender, p.gender) AS gender,
        COALESCE(fpc.risk_tier, 'moderate') AS risk_tier,
        COALESCE(fpc.total_measures_open, 1)::int AS open_gaps,
        COALESCE(fpc.overall_compliance_pct, 0)::numeric(5,1) AS compliance_pct,
        COALESCE(fpc.chronic_condition_count, 0)::int AS chronic_count,
        COALESCE(fpc.hcc_risk_score, 1.0)::numeric(5,2) AS hcc_risk_score,
        COALESCE(fpc.abigail_priority_score, 50)::int AS care_burden_score,
        COALESCE(fpc.ed_visits_last_12mo, 0)::int AS ed_visits_12mo,
        COALESCE(fmr.numerator_flag, FALSE) AS is_compliant
      FROM phm_star.fact_measure_result fmr
      JOIN phm_star.dim_measure dm ON dm.measure_key = fmr.measure_key
      JOIN phm_star.dim_patient dp ON dp.patient_key = fmr.patient_key
      JOIN phm_edw.patient p ON p.patient_id = dp.patient_id AND p.active_ind = 'Y'
      LEFT JOIN phm_star.fact_patient_composite fpc ON fpc.patient_key = fmr.patient_key
      WHERE dm.measure_id = ${id}::int
        AND fmr.source = 'sql_bundle'
        AND fmr.evaluation_scope = 'full_population'
        AND fmr.reconciliation_status = 'authoritative'
        ${cohortFilter}
      ORDER BY
        COALESCE(fpc.abigail_priority_score, 0) DESC,
        COALESCE(fpc.total_measures_open, 0) DESC,
        COALESCE(fpc.chronic_condition_count, 0) DESC,
        COALESCE(fpc.hcc_risk_score, 0) DESC
      LIMIT ${limit}
    `.catch((err) => {
      fastify.log.error({ err, measureId: id }, 'Measures: patient burden query failed');
      return [];
    });

    return reply.send({ success: true, data: rows });
  });

  // GET /measures/:id/strata — age/sex strata with Wilson 95% CIs.
  // measure_id != measure_key: resolve through dim_measure (see GET /:id).
  fastify.get<{ Params: { id: string } }>('/:id/strata', async (request, reply) => {
    const { id } = request.params;

    const rows = await sql<
      { dimension: string; stratum: string; denominator: number; numerator: number; excluded: number }[]
    >`
      SELECT fms.dimension, fms.stratum,
             fms.denominator::int, fms.numerator::int, fms.excluded::int
      FROM phm_star.fact_measure_strata fms
      JOIN phm_star.dim_measure dm ON dm.measure_key = fms.measure_key
      WHERE dm.measure_id = ${id}::int
      ORDER BY fms.dimension, fms.stratum
    `;

    if (rows.length === 0) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'No strata for this measure (run a measure refresh first)' },
      });
    }

    const data = rows.map((row) => {
      // small_cell: display guidance for wide-CI / small-n strata (denominator
      // 1–10). NOT suppression — this is an internal clinical tool; raw n stays
      // visible. Consumers may render a warning indicator alongside the rate.
      const small_cell = row.denominator > 0 && row.denominator < 11;
      if (row.denominator <= 0) {
        return { ...row, rate: null, ci_lower: null, ci_upper: null, small_cell };
      }
      const ci = wilsonCI(row.numerator, row.denominator);
      return {
        ...row,
        rate: Math.round((row.numerator / row.denominator) * 1000) / 10,
        ci_lower: Math.round(ci.lower * 1000) / 10,
        ci_upper: Math.round(ci.upper * 1000) / 10,
        small_cell,
      };
    });

    return reply.send({ success: true, data });
  });
}
