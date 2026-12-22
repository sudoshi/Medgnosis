// =============================================================================
// Medgnosis API — Data Quality routes
// The rogues' gallery + the five-tests feed board. Confirm → standing
// regression check; dismiss → documented.
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';

export default async function dataQualityRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /data-quality/findings?status=open — the rogues' gallery
  fastify.get('/findings', async (request, reply) => {
    const status = (request.query as { status?: string }).status ?? 'open';
    const rows = await sql`
      SELECT f.finding_id, f.detector, f.entity_table, f.entity_id, f.patient_id,
             f.field, f.observed, f.severity, f.detail, f.status, f.is_regression, f.created_date,
             CASE WHEN f.patient_id IS NOT NULL
                  THEN (SELECT first_name || ' ' || last_name FROM phm_edw.patient WHERE patient_id = f.patient_id)
             END AS patient_name
      FROM phm_edw.dq_finding f
      WHERE f.status = ${status}
      ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END, f.created_date DESC
      LIMIT 200
    `;
    return reply.send({ success: true, data: rows });
  });

  // GET /data-quality/feeds — the five tests per feed computed live from runDqScan() findings (GC-37 / F8)
  fastify.get('/feeds', async (_request, reply) => {
    const [findingAggs, latestEtl] = await Promise.all([
      sql<
        Array<{
          entity_table: string;
          open_critical: number;
          open_warning: number;
          open_code_contract: number;
          open_completeness: number;
          confirmed_regressions: number;
          last_scanned: string | null;
        }>
      >`
        SELECT
          entity_table,
          COUNT(*) FILTER (WHERE status = 'open' AND severity = 'critical')::int AS open_critical,
          COUNT(*) FILTER (WHERE status = 'open' AND severity = 'warning')::int AS open_warning,
          COUNT(*) FILTER (WHERE status = 'open' AND detector = 'code_system_contract')::int AS open_code_contract,
          COUNT(*) FILTER (WHERE status = 'open' AND detector IN ('missing_field', 'orphan_reference', 'stale_feed'))::int AS open_completeness,
          COUNT(*) FILTER (WHERE is_regression = TRUE)::int AS confirmed_regressions,
          MAX(created_date)::text AS last_scanned
        FROM phm_edw.dq_finding
        GROUP BY entity_table
        ORDER BY entity_table
      `.catch(() => []),
      sql<Array<{ last_etl: string | null }>>`
        SELECT MAX(created_date)::text AS last_etl
        FROM phm_edw.etl_log
        WHERE load_status = 'completed'
      `.catch(() => []),
    ]);

    if (findingAggs.length > 0) {
      const lastEtl = latestEtl[0]?.last_etl ?? null;
      const liveRows = findingAggs.map((row) => {
        const accurate = row.open_critical === 0;
        const timely = row.last_scanned !== null || lastEtl !== null;
        const complete = row.open_completeness === 0;
        const understood = row.open_code_contract === 0;
        const trusted = accurate && timely && complete && understood && row.confirmed_regressions === 0;
        return {
          feed_name: `EDW · ${row.entity_table}`,
          source: 'live_dq_scan',
          accurate,
          timely,
          complete,
          understood,
          trusted,
          latency: 'Nightly DQ scan',
          last_refreshed: row.last_scanned ?? lastEtl,
          notes: `${row.open_critical} critical, ${row.open_warning} warning, ${row.confirmed_regressions} confirmed regression(s)`,
        };
      });
      return reply.send({ success: true, data: liveRows });
    }

    // Fallback when no DQ scan findings have been recorded yet
    const rows = await sql`
      SELECT feed_name, source, accurate, timely, complete, understood, trusted, latency, last_refreshed, notes
      FROM phm_edw.dq_feed ORDER BY feed_name
    `;
    return reply.send({ success: true, data: rows });
  });

  // POST /data-quality/findings/:id/confirm — confirmed → standing regression check
  fastify.post<{ Params: { id: string } }>('/findings/:id/confirm', async (request, reply) => {
    const actor = request.user.email ?? request.user.sub;
    const [row] = await sql<{ finding_id: number }[]>`
      UPDATE phm_edw.dq_finding
      SET status = 'confirmed', is_regression = TRUE, resolved_by = ${actor}, resolved_at = NOW()
      WHERE finding_id = ${request.params.id}::int AND status = 'open'
      RETURNING finding_id
    `;
    if (!row) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Open finding not found' } });
    await request.auditLog('confirm', 'dq_finding', request.params.id);
    return reply.send({ success: true, data: { finding_id: row.finding_id, status: 'confirmed', is_regression: true } });
  });

  // POST /data-quality/findings/:id/dismiss
  fastify.post<{ Params: { id: string } }>('/findings/:id/dismiss', async (request, reply) => {
    const actor = request.user.email ?? request.user.sub;
    const [row] = await sql<{ finding_id: number }[]>`
      UPDATE phm_edw.dq_finding
      SET status = 'dismissed', resolved_by = ${actor}, resolved_at = NOW()
      WHERE finding_id = ${request.params.id}::int AND status = 'open'
      RETURNING finding_id
    `;
    if (!row) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Open finding not found' } });
    await request.auditLog('dismiss', 'dq_finding', request.params.id);
    return reply.send({ success: true, data: { finding_id: row.finding_id, status: 'dismissed' } });
  });
}
