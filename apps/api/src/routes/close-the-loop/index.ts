// =============================================================================
// Medgnosis API — Close the Loop routes
// The abnormal-result safety net: open-loop worklist, documented resolution,
// and the "denominator is the deliverable" census.
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { sql } from '@medgnosis/db';
import { loopResolveSchema } from '@medgnosis/shared';
import { computeOutcomeMetrics, parseWindowDays } from '../../services/outcomeTracking.js';
import { requirePatientWrite, scopedProviderId } from '../../utils/authz.js';

function boundedInt(raw: string | undefined, fallback: number, max: number): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, max) : fallback;
}

export default async function closeTheLoopRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /close-the-loop?status=open — worklist ordered by urgency (due date)
  fastify.get('/', async (request, reply) => {
    const query = request.query as { status?: string; page?: string; per_page?: string };
    const status = query.status ?? 'open';
    const page = boundedInt(query.page, 1, 10_000);
    const perPage = boundedInt(query.per_page, 50, 200);
    const offset = (page - 1) * perPage;
    // Worklist rows carry patient names and abnormal results: providers see
    // only their own panel.
    const providerId = scopedProviderId(request);
    // A fresh fragment per query: the two statements below run concurrently.
    const panelFilter = () => (providerId !== undefined
      ? sql`AND p.pcp_provider_id = ${providerId}`
      : sql``);

    const [rows, [count]] = await Promise.all([
      sql`
        SELECT
          rl.loop_id, rl.result_id, rl.patient_id, rl.obligation, rl.severity,
          rl.identified_date, rl.due_date, rl.loop_status, rl.closure_type,
          (CURRENT_DATE - rl.due_date)::int AS days_overdue,
          p.first_name || ' ' || p.last_name AS patient_name,
          orr.abnormal_flag, orr.result_value, orr.critical_flag,
          co.order_name
        FROM phm_edw.result_loop rl
        JOIN phm_edw.patient p ON p.patient_id = rl.patient_id
        JOIN phm_edw.order_result orr ON orr.result_id = rl.result_id
        LEFT JOIN phm_edw.clinical_order co ON co.order_id = orr.order_id
        WHERE rl.loop_status = ${status}
          ${panelFilter()}
        ORDER BY
          CASE rl.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,
          rl.due_date ASC
        LIMIT ${perPage} OFFSET ${offset}
      `,
      sql<{ total: number }[]>`
        SELECT COUNT(*)::int AS total
        FROM phm_edw.result_loop rl
        JOIN phm_edw.patient p ON p.patient_id = rl.patient_id
        WHERE rl.loop_status = ${status}
          ${panelFilter()}
      `,
    ]);

    return reply.send({
      success: true,
      data: rows,
      meta: { page, per_page: perPage, total: count?.total ?? 0, total_pages: Math.ceil((count?.total ?? 0) / perPage) },
    });
  });

  // GET /close-the-loop/stats — the denominator is the deliverable
  fastify.get('/stats', async (request, reply) => {
    const providerId = scopedProviderId(request);
    const panelJoin = () => (providerId !== undefined
      ? sql`JOIN phm_edw.patient p ON p.patient_id = rl.patient_id AND p.pcp_provider_id = ${providerId}`
      : sql``);
    const [byStatus, byClosure] = await Promise.all([
      sql`SELECT rl.loop_status, count(*)::int AS n FROM phm_edw.result_loop rl ${panelJoin()} GROUP BY rl.loop_status`,
      sql`SELECT rl.closure_type, count(*)::int AS n FROM phm_edw.result_loop rl ${panelJoin()} WHERE rl.loop_status = 'closed' GROUP BY rl.closure_type`,
    ]);
    return reply.send({ success: true, data: { by_status: byStatus, by_closure: byClosure } });
  });

  // GET /close-the-loop/outcomes?window=30|60|90 — close-the-loop outcome rates.
  // Real numerator/denominator over an explicit look-back window across all five
  // outcome types (gap closure, order/referral completion, alert ack, outreach).
  // Provider-scoped to the caller's panel when the JWT carries a provider_id.
  // Aggregate-only response — no patient-level rows, no PHI.
  fastify.get('/outcomes', async (request, reply) => {
    const query = request.query as { window?: string };
    const windowDays = parseWindowDays(query.window);
    const providerId = scopedProviderId(request) ?? null;

    const report = await computeOutcomeMetrics({ windowDays, providerId });

    return reply.send({ success: true, data: report });
  });

  // POST /close-the-loop/:id/resolve — document a terminal disposition
  fastify.post<{ Params: { id: string } }>('/:id/resolve', { preHandler: requirePatientWrite }, async (request, reply) => {
    const parsed = loopResolveSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'closure_type must be appropriate_care | refused | unable_to_reach | reviewed' },
      });
    }
    const actor = request.user.email ?? request.user.sub;
    const providerId = scopedProviderId(request);
    // Out-of-panel loops are reported exactly like missing ones (404).
    const panelGuard = providerId !== undefined
      ? sql`AND EXISTS (
          SELECT 1 FROM phm_edw.patient p
          WHERE p.patient_id = result_loop.patient_id AND p.pcp_provider_id = ${providerId}
        )`
      : sql``;
    const [updated] = await sql<{ loop_id: number }[]>`
      UPDATE phm_edw.result_loop
      SET loop_status = 'closed',
          closure_type = ${parsed.data.closure_type},
          closure_evidence = COALESCE(closure_evidence, '{}'::jsonb)
            || ${sql.json({ manual_note: parsed.data.note ?? null, resolved_via: 'worklist' })},
          resolved_by = ${actor},
          resolved_at = NOW()
      WHERE loop_id = ${request.params.id}::int AND loop_status = 'open'
        ${panelGuard}
      RETURNING loop_id
    `;
    if (!updated) {
      return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Open loop not found' } });
    }
    await request.auditLog('resolve', 'result_loop', request.params.id, { closure_type: parsed.data.closure_type });
    return reply.send({ success: true, data: { loop_id: updated.loop_id, closure_type: parsed.data.closure_type } });
  });
}
