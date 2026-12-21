// =============================================================================
// Medgnosis API — Abby 2.0 Full Context Hydrator & Deterministic Clinical/Admin Engine
// Hydrates live, RBAC-scoped PostgreSQL context for BOTH Clinicians (Patient Cockpit,
// Panel Command, Care Gaps, Close-the-Loop, Measures) AND Administrators (System Health,
// Users/Invites, EHR/FHIR Tenants, Worker Queues, Scheduler, Migrations, Audit).
// Also powers the instant deterministic fallback when no external LLM is active.
// =============================================================================

import type { FastifyReply, FastifyRequest } from 'fastify';
import { sql } from '@medgnosis/db';
import { formatCkmRisk10 } from '@medgnosis/shared';
import type {
  AbbyAction,
  AbbyChatResponse,
  AbbyDraft,
  AbbyScreenContext,
  CockpitPanelCommandResponse,
  CockpitPatientResponse,
} from '@medgnosis/shared';
import { requirePatientAccess, scopedProviderId } from '../../utils/authz.js';
import {
  loadPatientCockpitFromDb,
  resolveCockpitPatientId,
} from '../clinicalCore/patientCockpit.js';
import { getPanelCommandFromDb } from '../clinicalCore/panelCommand.js';
import { getSystemHealth, type SystemHealth } from '../systemHealth.js';

export interface HydratedAbbyContext {
  userName: string;
  userRole: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  contextLabel: string;
  promptText: string;
  /**
   * Context safe for a cloud model without a BAA: aggregates only. No patient names,
   * ids, cockpit details, or free-text screen state (which can carry PHI).
   */
  deidentifiedPromptText: string;
  patientBound: boolean;
  adminBound: boolean;
  patientCockpit: CockpitPatientResponse | null;
  panelCommand: CockpitPanelCommandResponse | null;
  adminOps: AdminOpsSummary | null;
  screen: AbbyScreenContext;
}

export interface AdminOpsSummary {
  health: SystemHealth;
  users: {
    total: number;
    active: number;
    pendingInvites: number;
  };
  recentAudit24h: number;
}

async function fetchAdminOpsSummary(): Promise<AdminOpsSummary | null> {
  try {
    const [health, userRows, inviteRows, auditRows] = await Promise.all([
      getSystemHealth(),
      sql<Array<{ total: number; active: number }>>`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active
        FROM public.app_users
      `.catch(() => [{ total: 0, active: 0 }]),
      sql<Array<{ pending: number }>>`
        SELECT COUNT(*)::int AS pending
        FROM public.user_invites
        WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
      `.catch(() => [{ pending: 0 }]),
      sql<Array<{ n: number }>>`
        SELECT COUNT(*)::int AS n
        FROM public.audit_log
        WHERE created_at >= NOW() - INTERVAL '24 hours'
      `.catch(() => [{ n: 0 }]),
    ]);

    return {
      health,
      users: {
        total: Number(userRows[0]?.total ?? 0),
        active: Number(userRows[0]?.active ?? 0),
        pendingInvites: Number(inviteRows[0]?.pending ?? 0),
      },
      recentAudit24h: Number(auditRows[0]?.n ?? 0),
    };
  } catch {
    return null;
  }
}

function formatPatientCockpitContext(c: CockpitPatientResponse): string {
  const lines: string[] = [
    `## Active Patient Chart (Deterministic Layer 2 / 4 Canonical State)`,
    `- Patient: ${c.patient.name} (${c.patient.age}${c.patient.sex}, DOB ${c.patient.dob}, MRN ${c.patient.mrn})`,
    `- Visit Slot: ${c.patient.visitLabel} · CKM Stage: ${c.patient.ckmStage} · Clinical Leverage: ${c.leverage.score}/100`,
    `- Vitals: BP ${c.vitals.sbp ?? '—'}/${c.vitals.dbp ?? '—'} (Home ${c.vitals.homeSbp ?? '—'}/${c.vitals.homeDbp ?? '—'}), HR ${c.vitals.hr ?? '—'}, SpO2 ${c.vitals.spo2 ?? '—'}%, Weight ${c.vitals.weightKg ?? '—'} kg, BMI ${c.vitals.bmi ?? '—'}`,
    `- Derived Scores: CKD-EPI eGFR=${c.derived.ckdEpiEgfr ?? '—'} (slope ${c.derived.egfrSlope ?? '—'}/yr), KDIGO=${c.derived.kdigo?.code ?? 'N/A'} (${c.derived.kdigo?.risk ?? 'N/A'}), CKM CVD estimate (approximation, not AHA PREVENT) 10Y=${formatCkmRisk10(c.derived.prevent)}${c.derived.prevent.inputStatus === 'insufficient' ? '' : ` / 30Y=${c.derived.prevent.total30}%`}${c.derived.prevent.assumedInputs.length ? ` (assumed: ${c.derived.prevent.assumedInputs.join(', ')})` : ''}, FIB-4=${c.derived.fib4 ?? '—'}, Cockcroft-Gault=${c.derived.cockcroftGault ?? '—'}, CHA2DS2-VASc=${c.derived.cha2ds2Vasc ?? 'N/A'}`,
  ];

  if (c.safetyHazards.length > 0) {
    lines.push('### Active Safety Hazards (CRITICAL)');
    for (const h of c.safetyHazards) {
      lines.push(`- [${h.severity.toUpperCase()}] ${h.title}: ${h.detail} (Owner: ${h.owner})`);
    }
  }

  if (c.unlistedConditions.length > 0) {
    lines.push('### Unlisted "Ghost" Conditions Detected from Longitudinal Evidence');
    for (const u of c.unlistedConditions) {
      lines.push(
        `- [id=${u.conditionId}] ${u.name} (${u.icd10}, ${u.hcc}, ${u.confidence}% conf): ${u.summary} → Action: ${u.recommendedAction}`,
      );
    }
  }

  if (c.listedConditions.length > 0) {
    lines.push(
      `### EHR Listed Conditions: ${c.listedConditions.map((x) => `${x.name} (${x.icd10}, ${x.controlStatus})`).join('; ')}`,
    );
  }

  if (c.medications.length > 0) {
    lines.push('### Active Medications & Extracted OTC Agents');
    for (const m of c.medications) {
      const tox = m.toxicityBadge ? ` [TOXICITY: ${m.toxicityBadge.label}]` : '';
      const quote = m.quoteSpan ? ` (Note quote: "${m.quoteSpan}")` : '';
      lines.push(`- ${m.name} (${m.drugClass}, ${m.doseText}, source=${m.source})${tox}${quote}`);
    }
  }

  if (c.allergies.length > 0) {
    lines.push(
      `### Allergies: ${c.allergies.map((a) => `${a.substance} [${a.drugClass}, ${a.severity}, rxn=${a.reaction}]`).join('; ')}`,
    );
  } else {
    lines.push('### Allergies: NKDA');
  }

  const abnLabs = c.organPanels.flatMap((p) =>
    p.analytes
      .filter((a) => a.status !== 'normal')
      .map(
        (a) =>
          `${a.shortName}=${a.latestValue} ${a.unit} (${a.status}, ref ${a.refLow}-${a.refHigh}, Δ ${a.deltaText || '—'})`,
      ),
  );
  if (abnLabs.length > 0) {
    lines.push(`### Abnormal Longitudinal Labs: ${abnLabs.join('; ')}`);
  }

  const openPrev = c.preventionItems.filter((p) => p.status !== 'up_to_date');
  if (openPrev.length > 0) {
    lines.push('### Open Prevention & Disease-Modifying Gaps');
    for (const p of openPrev) {
      lines.push(`- [id=${p.id}] ${p.title} (${p.authority}, ${p.status}): ${p.recommendedOrder}`);
    }
  }

  if (c.interventions.length > 0) {
    lines.push('### Available What-If Interventions (for stage_clinical_action)');
    for (const i of c.interventions) {
      lines.push(`- [id=${i.id}] ${i.title} (${i.guideline}) — ${i.impactSummary}`);
    }
  }

  return lines.join('\n');
}

function formatPanelCommandContext(p: CockpitPanelCommandResponse, includePatientIdentifiers = true): string {
  const lines: string[] = [
    `## Active Provider / Population Panel Command (${p.provider.scopeLabel})`,
    `- Panel Size: ${p.provider.panelSize} patients · Today Scheduled: ${p.provider.todayScheduledTotal} (${p.provider.todayHighLeverage} high-leverage) · Async Deteriorators: ${p.provider.asyncDeteriorators}`,
    `- Evaluated sample: ${p.sample.evaluatedPatients} patients (harms, chart truth and leverage are counted over this sample, not the whole panel)`,
    `- Measured KPIs: Chart Truth=${p.kpis.chartTruthPct}% (${p.kpis.totalUnlistedDx} unlisted Dx), Open Harms=${p.kpis.openHarmsCount}, General Prev=${p.kpis.generalCoveragePct}%, Specific Pillars=${p.kpis.specificCoveragePct}% (sectors with care-gap data only)`,
    `- MODELED ESTIMATES (not measured; say so if you cite them): Modifiable 10Y Events=${p.kpis.modifiableEvents10Yr}, RAF delta=+${p.kpis.rafDelta}, Stars ${p.kpis.currentStars}→${p.kpis.projectedStars}`,
    `- Integrated Queues: Open Close-the-Loop=${p.legacyIntegrations.openLoopsCount}, AFib Anticoag Gaps=${p.legacyIntegrations.afibAnticoagGaps}, AMP T-14 Due=${p.legacyIntegrations.ampDueCount}, Auto-Orders Pending Co-Sign=${p.legacyIntegrations.autoOrdersPendingCosign}, MTM Referrals=${p.legacyIntegrations.mtmReferralsOpen}, Critical Surveillance Alerts=${p.legacyIntegrations.criticalSurveillanceAlerts}`,
  ];

  if (p.harmClusters.length > 0) {
    lines.push(
      `### Active Harm Clusters: ${p.harmClusters.map((h) => `${h.shortTitle} (${h.count} pts, ${h.owner})`).join('; ')}`,
    );
  }

  if (includePatientIdentifiers && p.leverageNodes.length > 0) {
    lines.push('### Top Priority Patients Ranked by Clinical Leverage');
    for (const n of p.leverageNodes.slice(0, 6)) {
      lines.push(
        `- [patientId=${n.patientId}] ${n.name} (${n.ageSex}, LEV ${n.leverageScore}, ${n.visitLabel}, 10Y CVD est. ${n.prevent10Yr == null ? 'n/a' : `${n.prevent10Yr}%`}, KDIGO ${n.kdigoCode}): ${n.headline}`,
      );
    }
  }

  if (p.batchProtocols.length > 0) {
    lines.push('### Care-Team Standing-Order Protocols (for stage_panel_protocol)');
    for (const b of p.batchProtocols) {
      lines.push(
        `- [id=${b.id}] ${b.title} (${b.ownerRole}, ${b.patientCount} pts, -${b.eventsAverted} events, +${b.starsBoost}★)`,
      );
    }
  }

  return lines.join('\n');
}

function formatAdminOpsContext(ops: AdminOpsSummary): string {
  const h = ops.health;
  const lines: string[] = [
    `## Live Medgnosis System Administration & Operations Telemetry (Admin-Only)`,
    `- Core Services: API=${h.api.status} (${h.api.node_env}), DB=${h.database.status}, Redis=${h.redis.status}, Solr=${h.solr.status} (enabled=${h.solr.enabled}), Auth=${h.auth.status} (local=${h.auth.local_enabled}, OIDC=${h.auth.oidc_enabled})`,
    `- Workers & Queues: status=${h.workers.status}, totalWorkers=${h.workers.total_workers}, waiting=${h.workers.counts.waiting}, active=${h.workers.counts.active}, delayed=${h.workers.counts.delayed}, failed=${h.workers.counts.failed}, stalledQueues=${h.workers.stalled_queues}`,
    `- Nightly Scheduler: status=${h.scheduler.status}, lastRun=${h.scheduler.last_run_at ?? 'none'}, missed=${h.scheduler.missed}, issues=${h.scheduler.issues.join('; ') || 'none'}`,
    `- Migrations & Matviews: status=${h.migrations.status}, applied=${h.migrations.migrations.applied}, pending=${h.migrations.migrations.pending}, unpopulatedMatviews=${h.migrations.materialized_views.unpopulated}`,
    `- CQL Engine: status=${h.cql_engine.status}, reachable=${h.cql_engine.reachable}, artifacts=${h.cql_engine.loaded.artifacts}`,
    `- Aetheris Neuro-Symbolic Sidecar: status=${h.aetheris_engine?.status ?? 'disabled'}, reachable=${h.aetheris_engine?.reachable ?? false}, model=${h.aetheris_engine?.synth_model ?? 'none'}`,
    `- EHR/FHIR Tenants: status=${h.ehr_tenants.status}, active=${h.ehr_tenants.tenants.active}, healthy=${h.ehr_tenants.tenants.healthy}, degraded=${h.ehr_tenants.tenants.degraded}, blocked=${h.ehr_tenants.tenants.blocked}`,
    `- Users & Governance: totalUsers=${ops.users.total}, activeUsers=${ops.users.active}, pendingInvites=${ops.users.pendingInvites}, auditEvents24h=${ops.recentAudit24h}`,
  ];

  const degradedQueues = h.workers.queues
    .filter((q) => q.status !== 'ok' || q.counts.failed > 0 || q.stalled)
    .slice(0, 5);
  if (degradedQueues.length > 0) {
    lines.push(
      `- Queues Needing Attention: ${degradedQueues.map((q) => `${q.label} (${q.status}, failed=${q.counts.failed}, workers=${q.workers})`).join('; ')}`,
    );
  }

  return lines.join('\n');
}

export async function hydrateAbbyContext(
  request: FastifyRequest,
  reply: FastifyReply,
  screenInput: AbbyScreenContext | undefined,
  message: string,
): Promise<HydratedAbbyContext | null> {
  const user = request.user as {
    sub: string;
    email?: string;
    role?: string;
    provider_id?: number | null;
  };
  const role = (user.role ?? 'provider').toLowerCase();
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isSuperAdmin = role === 'super_admin';
  const userName = user.email?.split('@')[0] ?? 'Clinician';

  const screen: AbbyScreenContext = screenInput ?? {
    route: '/dashboard',
    workspace: 'panel',
  };

  // Detect patientId either from explicit screen.patientId or route pattern /patients/:id
  let rawPatientId = screen.patientId ?? null;
  if (!rawPatientId && screen.route) {
    const match = screen.route.match(/^\/patients\/([^/]+)/);
    if (match?.[1]) rawPatientId = match[1];
  }

  let patientCockpit: CockpitPatientResponse | null = null;
  let panelCommand: CockpitPanelCommandResponse | null = null;
  let adminOps: AdminOpsSummary | null = null;

  // 1. Hydrate Patient Context (strictly RBAC-checked!)
  if (rawPatientId) {
    const resolvedId = await resolveCockpitPatientId(rawPatientId);
    if (resolvedId) {
      const allowed = await requirePatientAccess(request, reply, resolvedId);
      if (!allowed) return null; // reply already sent 403
      patientCockpit = await loadPatientCockpitFromDb(resolvedId).catch(() => null);
    }
  }

  // 2. Hydrate Panel Command (cached 30s in-memory — <1ms warm!)
  const providerId = scopedProviderId(request);
  const needsPanel =
    screen.workspace === 'panel' ||
    screen.workspace === 'analytics' ||
    !patientCockpit ||
    /\b(panel|huddle|cohort|population|measure|gap|loop|amp|mtm|stars|hcc|protocol|brief)\b/i.test(
      message,
    );

  // 3. Hydrate Admin Operations Context (strictly Admin-only!)
  const needsAdmin =
    isAdmin &&
    (screen.workspace === 'admin' ||
      /\b(admin|health|system|queue|worker|redis|solr|database|migration|scheduler|ehr|tenant|fhir|etl|user|invite|audit|oidc|auth|governance|sidecar|status|ops|error|degraded)\b/i.test(
        message,
      ));

  const [panelRes, adminRes] = await Promise.all([
    needsPanel ? getPanelCommandFromDb(providerId, userName).catch(() => null) : Promise.resolve(null),
    needsAdmin ? fetchAdminOpsSummary() : Promise.resolve(null),
  ]);
  panelCommand = panelRes;
  adminOps = adminRes;

  // Assemble concise, high-signal system context block
  const blocks: string[] = [
    `## Active Session & Screen Awareness`,
    `- User: ${userName} | Role: ${role}${isSuperAdmin ? ' (Super-Admin)' : isAdmin ? ' (Admin)' : ''}`,
    `- Current Route: ${screen.route} (Workspace: ${screen.workspace})`,
    ...(screen.panelSection ? [`- Active Tier 1 Panel Section: ${screen.panelSection}`] : []),
    ...(screen.patientSection ? [`- Active Tier 2 Patient Section: ${screen.patientSection}`] : []),
    ...(screen.adminTab && isAdmin ? [`- Active Admin Tab: ${screen.adminTab}`] : []),
    ...(screen.theme ? [`- Current UI Theme: ${screen.theme}`] : []),
    ...(screen.stagedSummary ? [`- Clinician Staging State: ${screen.stagedSummary}`] : []),
  ];

  if (screen.userTasks && screen.userTasks.length > 0) {
    blocks.push(`- User Follow-Up Tasks: ${screen.userTasks.slice(0, 10).join(' | ')}`);
  }
  if (screen.memoryFacts && screen.memoryFacts.length > 0) {
    blocks.push(`- User Saved Preferences & Workflow Facts: ${screen.memoryFacts.slice(0, 10).join(' | ')}`);
  }
  if (screen.extraContext) {
    blocks.push(`- Screen Summary: ${screen.extraContext.slice(0, 1200)}`);
  }

  if (patientCockpit) blocks.push(formatPatientCockpitContext(patientCockpit));
  if (panelCommand) blocks.push(formatPanelCommandContext(panelCommand));
  if (adminOps) blocks.push(formatAdminOpsContext(adminOps));

  const deidentifiedBlocks: string[] = [
    `## Active Session & Screen Awareness (de-identified)`,
    `- Role: ${role}${isSuperAdmin ? ' (Super-Admin)' : isAdmin ? ' (Admin)' : ''}`,
    `- Current Workspace: ${screen.workspace}`,
    ...(screen.panelSection ? [`- Active Tier 1 Panel Section: ${screen.panelSection}`] : []),
    ...(screen.patientSection ? [`- Active Tier 2 Patient Section: ${screen.patientSection}`] : []),
    `- PHI POLICY: the active AI provider has no BAA on file, so patient-level data is withheld. If asked about a specific patient, say that patient details are not available in this mode and point the clinician to the chart.`,
  ];
  if (panelCommand) deidentifiedBlocks.push(formatPanelCommandContext(panelCommand, false));
  if (adminOps) deidentifiedBlocks.push(formatAdminOpsContext(adminOps));

  const contextLabel = patientCockpit
    ? `Patient · ${patientCockpit.patient.name}${screen.patientSection ? ` · ${screen.patientSection.replace('pt-', '')}` : ''}`
    : screen.workspace === 'admin' && isAdmin
      ? `Admin Console${screen.adminTab ? ` · ${screen.adminTab}` : ''}`
      : screen.workspace === 'panel'
        ? `Panel Command${screen.panelSection ? ` · ${screen.panelSection.replace('pop-', '')}` : ''}`
        : `${screen.route}`;

  return {
    userName,
    userRole: role,
    isAdmin,
    isSuperAdmin,
    contextLabel,
    promptText: blocks.join('\n\n'),
    deidentifiedPromptText: deidentifiedBlocks.join('\n\n'),
    patientBound: Boolean(patientCockpit),
    adminBound: Boolean(adminOps),
    patientCockpit,
    panelCommand,
    adminOps,
    screen,
  };
}

/**
 * Built-in Deterministic Context-Aware Assistant Engine (Glance offline/fallback pattern).
 * Guarantees Abby ALWAYS answers accurately from live Medgnosis data & executes UI actions
 * even when no external cloud/local LLM is available or if an upstream LLM times out.
 */
export function runDeterministicAbbyFallback(
  message: string,
  ctx: HydratedAbbyContext,
): AbbyChatResponse {
  const q = message.trim();
  const lower = q.toLowerCase();
  const actions: AbbyAction[] = [];
  const drafts: AbbyDraft[] = [];
  const followUps: string[] = [];

  // ── Direct UI & Navigation Commands ────────────────────────────────────────
  if (/^\/dark\b|\bdark mode\b|\bobsidian\b/.test(lower)) {
    actions.push({ type: 'set_theme', target: 'dark' });
    return {
      reply: 'Switched Medgnosis to **Dark Obsidian** mode.',
      spoken: 'Switched Medgnosis to Dark Obsidian mode.',
      actions,
      provider: 'offline',
      model: 'medgnosis-clinical-core',
      followUps: ['Switch to Daylight Ceramic', 'Open Panel Command'],
      contextLabel: ctx.contextLabel,
      fdaPosture: 'Non-Device CDS (§3060 Compliant)',
    };
  }
  if (/^\/light\b|\blight mode\b|\bceramic\b/.test(lower)) {
    actions.push({ type: 'set_theme', target: 'light' });
    return {
      reply: 'Switched Medgnosis to **Daylight Ceramic** mode.',
      spoken: 'Switched Medgnosis to Daylight Ceramic mode.',
      actions,
      provider: 'offline',
      model: 'medgnosis-clinical-core',
      followUps: ['Switch to Dark Obsidian', 'Give me my daily briefing'],
      contextLabel: ctx.contextLabel,
      fdaPosture: 'Non-Device CDS (§3060 Compliant)',
    };
  }

  // Admin navigation shortcuts (strictly gated)
  if (ctx.isAdmin) {
    const adminTabMap: Array<[RegExp, string, string]> = [
      [/^\/health\b|\bsystem health\b|\bservice status\b|\bworkers?\b|\bqueues?\b|\bredis\b|\bruntime\b/, 'runtime', 'Runtime & Workers'],
      [/^\/users\b|\buser management\b|\binvites?\b|\bauth provider|\boidc\b|\brbac\b/, 'access', 'Users, RBAC & Auth'],
      [/^\/ehr\b|\behr integration|\btenants?\b|\binterop\b|\blis\b|\bpacs\b/, 'interop', 'Clinical Interop'],
      [/^\/etl\b|\betl status\b|\bpipeline\b|\bwarehouse\b|\bmigrations?\b/, 'warehouse', 'Warehouse & Pipelines'],
      [/^\/fhir\b|\bfhir tab\b/, 'fhir', 'Legacy FHIR Probes'],
      [/^\/audit\b|\baudit log\b|\bhipaa audit\b/, 'audit', 'HIPAA Audit Explorer'],
      [/\bmeasure governance\b|\bcql\b|\bdrift\b/, 'measures', 'Measures & CQL'],
      [/\bidentity review\b|\bempi\b|\bsantempi\b/, 'identity', 'EMPI Stewardship'],
      [/\bterminolog|\bvsac\b|\bvalue set|\bsnomed\b|\bloinc\b|\brxnorm\b/, 'terminologies', 'Terminologies & VSAC'],
      [/\brules?\b|\bbundles?\b|\brisk model|\bknowledge\b/, 'knowledge', 'Rules, Bundles & Models'],
      [/\bai governance\b|\bhti-1\b|\bfaves\b|\bcds burden\b|\blayer 4\b|\bbaa\b/, 'ai-cds', 'AI, DSI & CDS Burden'],
      [/\bsolr\b|\bomop\b|\bcdc\b/, 'search-omop', 'Search & OMOP CDM'],
      [/\bconformance\b|\bvalidator\b|\bdata quality\b/, 'conformance', 'Standards & Data Quality'],
      [/\bwebhook\b|\balerting\b|\brunbook\b/, 'alerts', 'Alerting & Runbooks'],
    ];
    for (const [re, tabId, label] of adminTabMap) {
      if (re.test(lower)) {
        actions.push({ type: 'navigate', target: '/admin' });
        actions.push({ type: 'open_admin_tab', target: tabId });
        if (ctx.adminOps) {
          const h = ctx.adminOps.health;
          const reply = [
            `### Admin ${label} Snapshot`,
            `- **Core Services:** API \`${h.api.status}\` · DB \`${h.database.status}\` · Redis \`${h.redis.status}\` · Solr \`${h.solr.status}\` · Auth \`${h.auth.status}\``,
            `- **Workers & Scheduler:** ${h.workers.total_workers} workers (${h.workers.counts.failed} failed jobs, ${h.workers.stalled_queues} stalled) · Nightly scheduler \`${h.scheduler.status}\``,
            `- **Migrations & Engines:** ${h.migrations.migrations.applied} applied (${h.migrations.migrations.pending} pending) · CQL \`${h.cql_engine.status}\` · Aetheris GPU sidecar \`${h.aetheris_engine?.status ?? 'disabled'}\``,
            `- **Users & EHR Tenants:** ${ctx.adminOps.users.active}/${ctx.adminOps.users.total} active users (${ctx.adminOps.users.pendingInvites} pending invites) · ${h.ehr_tenants.tenants.healthy}/${h.ehr_tenants.tenants.active} healthy EHR tenants · ${ctx.adminOps.recentAudit24h} audit events (24h)`,
            '',
            `Navigated directly to **Admin → ${label}**.`,
          ].join('\n');
          return {
            reply,
            spoken: `Opened Admin ${label}. Database is ${h.database.status}, workers have ${h.workers.counts.failed} failed jobs, and ${ctx.adminOps.users.active} users are active.`,
            actions,
            provider: 'offline',
            model: 'medgnosis-ops-core',
            followUps: ['Draft an Admin ops status report', 'Open Audit Log', 'Check EHR Integrations'],
            contextLabel: ctx.contextLabel,
          };
        }
      }
    }
  }

  // Clinical & Patient-Specific Deterministic Intelligence
  if (ctx.patientCockpit) {
    const c = ctx.patientCockpit;
    if (/^\/hazards?\b|\bhazard|\bsafety\b|\binteraction|\btoxicity/.test(lower)) {
      actions.push({ type: 'switch_patient_section', target: 'pt-deob' });
      const lines = [
        `### Safety & De-Obfuscation Review — ${c.patient.name} (${c.patient.age}${c.patient.sex})`,
        c.safetyHazards.length > 0
          ? c.safetyHazards.map((h) => `- **${h.title}** (${h.owner}): ${h.detail}`).join('\n')
          : '- No hard drug-organ contradictions detected.',
        c.unlistedConditions.length > 0
          ? `\n**Unlisted Conditions (${c.unlistedConditions.length}):**\n` +
            c.unlistedConditions
              .map((u) => `- **${u.name} (${u.icd10})** · ${u.hcc}: ${u.summary} → *${u.recommendedAction}*`)
              .join('\n')
          : '',
      ].filter(Boolean);
      return {
        reply: lines.join('\n'),
        spoken: `${c.patient.name} has ${c.safetyHazards.length} active safety hazards and ${c.unlistedConditions.length} unlisted conditions.`,
        actions,
        provider: 'offline',
        model: 'medgnosis-clinical-core',
        followUps: ['Stage optimal bundle for review', 'Open 2x2 Organ Labs', 'Draft A&P note'],
        contextLabel: ctx.contextLabel,
        fdaPosture: 'Non-Device CDS (§3060 Compliant)',
      };
    }

    if (/^\/stage\b|\bstage optimal\b|\bstage bundle\b/.test(lower)) {
      actions.push({ type: 'stage_optimal_bundle' });
      actions.push({ type: 'open_todo_drawer' });
      return {
        reply: `Staged **${c.unlistedConditions.length} unlisted condition(s)**, **${c.interventions.length} guideline intervention(s)**, and open preventive orders for **${c.patient.name}** in your Clinical To-Do Drawer for Layer 4 verification and sign-off.`,
        spoken: `Staged the optimal clinical bundle for ${c.patient.name} in your To-Do Drawer.`,
        actions,
        provider: 'offline',
        model: 'medgnosis-clinical-core',
        followUps: ['Draft plain-language Patient AVS', 'Review What-If simulation'],
        contextLabel: ctx.contextLabel,
        fdaPosture: 'Non-Device CDS (§3060 Compliant)',
      };
    }

    if (/^\/draft\b|\bdraft\b/.test(lower)) {
      const apBody = [
        `ASSESSMENT & PLAN — ${c.patient.name} (${c.patient.age}${c.patient.sex}, ${c.patient.ckmStage})`,
        `10Y CKM CVD estimate (not AHA PREVENT): ${formatCkmRisk10(c.derived.prevent)} · KDIGO: ${c.derived.kdigo?.code ?? 'N/A'} · eGFR: ${c.derived.ckdEpiEgfr ?? '—'}`,
        '',
        ...c.safetyHazards.map((h, i) => `${i + 1}. SAFETY — ${h.title}: ${h.detail}`),
        ...c.unlistedConditions.map(
          (u, i) => `${c.safetyHazards.length + i + 1}. ${u.name} (${u.icd10}): ${u.recommendedAction}`,
        ),
      ].join('\n');
      drafts.push({
        kind: 'ap_note',
        subject: `A&P Synthesis — ${c.patient.name}`,
        body: apBody,
      });
      return {
        reply: `Prepared a structured Assessment & Plan draft for **${c.patient.name}** grounded in deterministic Layer 2/4 clinical telemetry. Click **Copy** on the draft card below or open SuperNote.`,
        spoken: `Prepared your Assessment and Plan draft for ${c.patient.name}.`,
        actions,
        drafts,
        provider: 'offline',
        model: 'medgnosis-clinical-core',
        followUps: ['Open SuperNote', 'Stage optimal bundle'],
        contextLabel: ctx.contextLabel,
        fdaPosture: 'Non-Device CDS (§3060 Compliant)',
      };
    }

    // Default rich patient synthesis
    const abn = c.organPanels
      .flatMap((p) => p.analytes.filter((a) => a.status !== 'normal'))
      .slice(0, 6);
    const reply = [
      `### Clinical Context Summary — ${c.patient.name} (${c.patient.age}${c.patient.sex}, ${c.patient.ckmStage})`,
      `- **Leverage & Risk:** LEV **${c.leverage.score}/100** · 10Y CKM CVD estimate **${formatCkmRisk10(c.derived.prevent)}** (approximation) · KDIGO **${c.derived.kdigo?.code ?? 'N/A'}**`,
      `- **Safety Hazards (${c.safetyHazards.length}):** ${c.safetyHazards.map((h) => h.title).join('; ') || 'None detected'}`,
      `- **Unlisted Conditions (${c.unlistedConditions.length}):** ${c.unlistedConditions.map((u) => `${u.name} (${u.icd10})`).join('; ') || 'None detected'}`,
      `- **Key Abnormal Labs:** ${abn.map((a) => `${a.shortName} ${a.latestValue} ${a.unit}`).join(' · ') || 'Within reference ranges'}`,
      `- **Open Prevention Gaps:** ${c.preventionItems.filter((p) => p.status !== 'up_to_date').length}`,
      '',
      `> *Tip: Connect Gemini 2.5 Flash/Pro in **AI Setup** (top-right of Abby) or enable local Ollama for streaming natural-language reasoning, Google Search guideline grounding, and multimodal vision.*`,
    ].join('\n');
    return {
      reply,
      spoken: `${c.patient.name} has a leverage score of ${c.leverage.score}, ${c.safetyHazards.length} safety hazards, and ${c.unlistedConditions.length} unlisted conditions.`,
      actions,
      provider: 'offline',
      model: 'medgnosis-clinical-core',
      followUps: ['Review safety hazards', 'Stage optimal bundle', 'Draft A&P note'],
      contextLabel: ctx.contextLabel,
      fdaPosture: 'Non-Device CDS (§3060 Compliant)',
    };
  }

  // Panel / Briefing Fallback
  if (ctx.panelCommand) {
    const p = ctx.panelCommand;
    const top3 = p.leverageNodes.slice(0, 3);
    const reply = [
      `### Executive Panel Briefing — ${p.provider.scopeLabel}`,
      `- **Panel Telemetry:** ${p.provider.panelSize} patients · **${p.provider.todayHighLeverage}/${p.provider.todayScheduledTotal}** high-leverage visits today · **${p.kpis.openHarmsCount}** open safety harms`,
      `- **Chart Truth & Quality:** ${p.kpis.chartTruthPct}% documented (${p.kpis.totalUnlistedDx} unlisted Dx across ${p.sample.evaluatedPatients} evaluated patients) · Modeled estimate: **+${p.kpis.rafDelta} RAF**, Stars **${p.kpis.currentStars}★ → ${p.kpis.projectedStars}★**`,
      `- **Integrated Queues:** ${p.legacyIntegrations.openLoopsCount} open loops · ${p.legacyIntegrations.ampDueCount} AMP T-14 due · ${p.legacyIntegrations.autoOrdersPendingCosign} auto-orders pending co-sign · ${p.legacyIntegrations.mtmReferralsOpen} MTM referrals`,
      '',
      '**Top Priority Patients:**',
      ...top3.map(
        (n) => `- **${n.name}** (${n.ageSex}, LEV ${n.leverageScore}) — ${n.headline}`,
      ),
    ].join('\n');
    if (ctx.isAdmin) followUps.push('Check Admin System Health');
    followUps.push('Open Safety Hazards', 'Stage all care-team protocols', 'Open Quality Measures');
    return {
      reply,
      spoken: `You have ${p.provider.todayHighLeverage} high-leverage visits today and ${p.kpis.openHarmsCount} open safety harms across ${p.provider.panelSize} patients.`,
      actions,
      provider: 'offline',
      model: 'medgnosis-clinical-core',
      followUps,
      contextLabel: ctx.contextLabel,
      fdaPosture: 'Non-Device CDS (§3060 Compliant)',
    };
  }

  return {
    reply: `I'm **Abby**, your context-aware Medgnosis assistant. Ask about the active patient, your panel priorities, quality measures, care gaps${ctx.isAdmin ? ', or live system health, users, EHR integrations, and ETL operations' : ''}. Try \`/brief\`, \`/hazards\`, or \`/help\`.`,
    spoken: 'I am Abby, your Medgnosis assistant. How can I help you today?',
    actions,
    provider: 'offline',
    model: 'medgnosis-clinical-core',
    followUps: ctx.isAdmin
      ? ['Check System Health', 'Give me my daily briefing', 'Open Quality Measures']
      : ['Give me my daily briefing', 'Open Safety Hazards', 'Open Quality Measures'],
    contextLabel: ctx.contextLabel,
  };
}
