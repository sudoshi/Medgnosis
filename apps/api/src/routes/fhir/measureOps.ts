// =============================================================================
// Medgnosis API — FHIR measure operations (Medgnosis-facing)
// Mounted inside the FHIR routes. Exposes the standard Clinical Reasoning
// operations over Medgnosis' own measures:
//   GET /Measure/:id/$evaluate-measure  -> a summary MeasureReport built from
//      the SQL evaluator's authoritative results (the only measure evaluator).
//   GET /Measure/$care-gaps             -> Da Vinci DEQM Gaps-in-Care bundle.
//
// :id is the EDW measure_code (e.g. CMS122v12). Reuses app.authenticate (the
// protected app-user flow is untouched).
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';
import { buildSqlMeasureReport, MeasureExportError } from '../../services/measureExports.js';
import { buildGapsInCareBundle, type CareGapInput, type GapStatus } from '../../services/deqm/careGaps.js';

function operationOutcome(code: string, diagnostics: string): Record<string, unknown> {
  return {
    resourceType: 'OperationOutcome',
    issue: [{ severity: 'error', code, diagnostics }],
  };
}

export default async function measureOps(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { id: string }; Querystring: { periodStart?: string; periodEnd?: string } }>(
    '/Measure/:id/$evaluate-measure',
    { preHandler: [app.authenticate] },
    async (req, reply) => {
      const { id } = req.params;
      const { periodStart, periodEnd } = req.query;
      try {
        const result = await buildSqlMeasureReport(id, { start: periodStart, end: periodEnd });
        reply.header('X-Measure-Source', 'sql');
        return result.report;
      } catch (err) {
        if (err instanceof MeasureExportError) {
          return reply.status(err.statusCode).send(operationOutcome('not-found', err.message));
        }
        throw err;
      }
    },
  );

  // GET /Measure/$care-gaps?subject=Patient/:id[&status=open|closed|prospective]
  // Da Vinci DEQM Gaps-in-Care over the existing care_gap engine (the 45-bundle
  // care-gap detector remains the source of truth; this is an additional,
  // payer-exchangeable emission). "prospective" = an open gap whose due date is
  // still in the future (closable within the period).
  app.get<{
    Querystring: { subject?: string; status?: GapStatus; periodStart?: string; periodEnd?: string };
  }>('/Measure/$care-gaps', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { subject, status, periodStart, periodEnd } = req.query;
    if (!subject) {
      return reply.status(400).send(operationOutcome('required', 'subject parameter is required'));
    }
    const patientId = subject.replace(/^Patient\//, '');
    // Provider scoping mirrors /care-gaps: a scoped user only sees their panel.
    const providerId = (req.user as { provider_id?: number } | undefined)?.provider_id ?? null;

    const rows = await sql<
      { gap_status: string; due_date: string | null; measure_code: string; fhir_measure_url: string | null }[]
    >`
      SELECT cg.gap_status,
             cg.due_date::text AS due_date,
             md.measure_code,
             ma.fhir_measure_url
      FROM phm_edw.care_gap cg
      JOIN phm_edw.patient p ON p.patient_id = cg.patient_id
      JOIN phm_edw.measure_definition md ON md.measure_id = cg.measure_id
      LEFT JOIN phm_edw.measure_artifact ma ON ma.measure_code = md.measure_code
      WHERE cg.patient_id = ${patientId}::int
        AND cg.active_ind = 'Y'
        AND p.active_ind = 'Y'
        AND (${providerId}::int IS NULL OR p.pcp_provider_id = ${providerId}::int)
    `;

    const today = new Date().toISOString().slice(0, 10);
    let gaps: CareGapInput[] = rows.map((r) => {
      const closed = r.gap_status === 'closed' || r.gap_status === 'resolved';
      const prospective = !closed && r.due_date != null && r.due_date > today;
      const gapStatus: GapStatus = closed ? 'closed' : prospective ? 'prospective' : 'open';
      return {
        measureCode: r.measure_code,
        measureUrl: r.fhir_measure_url ?? undefined,
        gapStatus,
        prospective,
      };
    });
    if (status) gaps = gaps.filter((g) => g.gapStatus === status);

    const period =
      periodStart && periodEnd ? { start: periodStart, end: periodEnd } : undefined;
    return buildGapsInCareBundle(subject, gaps, period ? { period } : {});
  });
}
