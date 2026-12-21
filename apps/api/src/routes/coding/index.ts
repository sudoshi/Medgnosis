// =============================================================================
// Medgnosis API — Coding, HCC V28 & 81-Condition Register Routes
// =============================================================================

import type { FastifyInstance } from 'fastify';
import {
  hccCaptureByProvider,
  emDistribution,
  missedOpportunities,
  vbcScenarios,
} from '../../services/hccAnalytics.js';
import {
  getConditionRegisterData,
  getPanelModelData,
  getV28ReferenceData,
} from '../../services/conditionRegisterService.js';

export default async function codingRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /coding/hcc-capture — capture % per provider + overall
  fastify.get('/hcc-capture', async (_request, reply) => {
    const data = await hccCaptureByProvider();
    return reply.send({ success: true, data });
  });

  // GET /coding/em-distribution — E&M visit-level distribution per provider + overall
  fastify.get('/em-distribution', async (_request, reply) => {
    const data = await emDistribution();
    return reply.send({ success: true, data });
  });

  // GET /coding/missed-opportunities — lab-evident-uncoded + uncoded HCC residue
  fastify.get('/missed-opportunities', async (_request, reply) => {
    const data = await missedOpportunities();
    return reply.send({ success: true, data });
  });

  // GET /coding/vbc-scenarios — CMS-HCC V28 revenue enhancement & quality scenarios
  fastify.get('/vbc-scenarios', async (_request, reply) => {
    const data = await vbcScenarios();
    return reply.send({ success: true, data });
  });

  // GET /coding/condition-register — 81-condition register with live suspect counts & NNT x CPI economics
  fastify.get('/condition-register', async (request, reply) => {
    const q = request.query as {
      domain?: string;
      tier?: string;
      hcc_only?: string;
      oig_only?: string;
      net_saving_only?: string;
      q?: string;
    };
    const data = await getConditionRegisterData({
      domain: q.domain,
      tier: q.tier,
      hccOnly: q.hcc_only === 'true',
      oigOnly: q.oig_only === 'true',
      netSavingOnly: q.net_saving_only === 'true',
      q: q.q,
    });
    return reply.send({ success: true, data });
  });

  // GET /coding/panel-model — interactive CY2027 Panel Model scaling
  fastify.get('/panel-model', async (request, reply) => {
    const q = request.query as {
      panel_size?: string;
      confirm_pct?: string;
      treat_pct?: string;
      base_rate_pmpm?: string;
      normalization?: string;
      coding_adj?: string;
      use_live?: string;
    };
    const num = (v?: string) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);
    const data = await getPanelModelData({
      panelSize: num(q.panel_size),
      confirmPct: num(q.confirm_pct),
      treatPct: num(q.treat_pct),
      baseRatePmpm: num(q.base_rate_pmpm),
      normalizationFactor: num(q.normalization),
      codingAdjustmentPct: num(q.coding_adj),
      useLiveCounts: q.use_live === 'true',
    });
    return reply.send({ success: true, data });
  });

  // GET /coding/v28-reference — official 115 V28 CNA HCCs + 17 interactions/count terms + CPI index
  fastify.get('/v28-reference', async (_request, reply) => {
    const data = await getV28ReferenceData();
    return reply.send({ success: true, data });
  });
}
