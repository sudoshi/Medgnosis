// =============================================================================
// Medgnosis API — Admin Command Center Route (/api/v1/admin/command-summary)
// Inherits parent authenticate + requireRole(['admin']) hooks.
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { buildAdminCommandSummary } from '../../services/admin/commandSummary.js';

export default async function commandRoutes(app: FastifyInstance) {
  app.get('/command-summary', async (req) => {
    const rawOrg = req.user.org_id;
    const parsedOrg =
      typeof rawOrg === 'number'
        ? rawOrg
        : typeof rawOrg === 'string' && /^\d+$/.test(rawOrg)
          ? Number(rawOrg)
          : null;
    const isGlobal = req.user.role === 'super_admin' || parsedOrg === null;
    const data = await buildAdminCommandSummary({
      role: req.user.role,
      isGlobal,
      orgId: parsedOrg,
    });
    return { success: true, data };
  });
}
