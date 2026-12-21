// =============================================================================
// Medgnosis × Aetheris — Clinical Cockpit API Routes (/api/v1/cockpit)
// Powers Tier 1 (Panel Command) and Tier 2 (Patient Organ-Synthesis Cockpit)
// with provider/org scoping, Layer 4 safety verification, and PHI-safe audit.
// =============================================================================

import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { sql } from '@medgnosis/db';
import type {
  CockpitDelegateRequest,
  CockpitTodoCommitRequest,
} from '@medgnosis/shared';
import {
  NO_PANEL_PROVIDER_ID,
  requirePatientAccess,
  requirePatientWrite,
  scopedProviderId,
} from '../../utils/authz.js';
import {
  ARCHETYPE_MRN_BY_SLUG,
  loadPatientCockpitFromDb,
  resolveCockpitPatientId,
  simulatePatientInterventions,
} from '../../services/clinicalCore/patientCockpit.js';
import {
  getPanelCommandFromDb,
  simulatePanelBatch,
} from '../../services/clinicalCore/panelCommand.js';
import { checkProposedDrugSafety } from '../../services/clinicalCore/safety.js';
import {
  therapiesForInterventions,
  type ProposedTherapy,
} from '../../services/clinicalCore/interventionTherapies.js';
import {
  buildLocalDeterministicSynthesis,
  requestAetherisSnapshotSynthesis,
} from '../../services/aetherisClient.js';

export default async function cockpitRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /cockpit/archetypes — Quick lookup for seeded golden archetypes within caller's scope
  fastify.get('/archetypes', async (request) => {
    const providerId = scopedProviderId(request);
    const scoped = providerId !== undefined;

    const rows = await sql<
      Array<{
        patient_id: number;
        mrn: string;
        first_name: string;
        last_name: string;
        gender: string | null;
        date_of_birth: string;
      }>
    >`
      SELECT patient_id, mrn, first_name, last_name, gender,
             to_char(date_of_birth, 'YYYY-MM-DD') AS date_of_birth
      FROM phm_edw.patient
      WHERE mrn LIKE 'SYN-AETH-%' AND active_ind = 'Y'
        ${scoped ? sql`AND pcp_provider_id = ${providerId!}` : sql``}
      ORDER BY patient_id ASC
      LIMIT 8
    `.catch(() => []);

    const slugByMrn = Object.fromEntries(
      Object.entries(ARCHETYPE_MRN_BY_SLUG).map(([slug, mrn]) => [mrn, slug]),
    );

    return {
      success: true,
      data: rows.map((r) => ({
        patientId: String(r.patient_id),
        slug: slugByMrn[r.mrn] ?? String(r.patient_id),
        mrn: r.mrn,
        name: `${r.first_name} ${r.last_name}`.trim(),
        sex: (r.gender ?? '').toUpperCase().startsWith('F') ? 'F' : 'M',
        dob: r.date_of_birth,
      })),
    };
  });

  // GET /cockpit/panel/command — Tier 1 Panel Command roll-up
  fastify.get('/panel/command', async (request) => {
    const providerId = scopedProviderId(request);
    const user = request.user as { email?: string; role?: string } | undefined;
    const displayName = user?.email ? user.email.split('@')[0] : 'Primary Care Panel';

    const data = await getPanelCommandFromDb(providerId, displayName);
    return { success: true, data };
  });

  // POST /cockpit/panel/simulate-batch — Deterministic care-team batch simulation
  fastify.post('/panel/simulate-batch', async (request) => {
    const providerId = scopedProviderId(request);
    const body = (request.body ?? {}) as { protocolIds?: string[] };
    const protocolIds = Array.isArray(body.protocolIds)
      ? body.protocolIds.filter((x): x is string => typeof x === 'string')
      : [];

    const user = request.user as { email?: string } | undefined;
    const displayName = user?.email ? user.email.split('@')[0] : 'Primary Care Panel';
    const panel = await getPanelCommandFromDb(providerId, displayName);
    const simulation = simulatePanelBatch(panel, protocolIds);

    return { success: true, data: simulation };
  });

  // POST /cockpit/panel/delegate — Audited care-team delegation commit
  fastify.post('/panel/delegate', { preHandler: requirePatientWrite }, async (request, reply) => {
    const providerId = scopedProviderId(request);
    const body = (request.body ?? {}) as CockpitDelegateRequest;
    const protocolIds = Array.isArray(body.protocolIds)
      ? body.protocolIds.filter((x): x is string => typeof x === 'string')
      : [];

    if (protocolIds.length === 0) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'At least one protocolId is required.' },
      });
    }

    const user = request.user as { email?: string } | undefined;
    const displayName = user?.email ? user.email.split('@')[0] : 'Primary Care Panel';
    const panel = await getPanelCommandFromDb(providerId, displayName);
    const chosen = panel.batchProtocols.filter((p) => protocolIds.includes(p.id));
    const sim = simulatePanelBatch(panel, protocolIds);
    const impactedPatients = chosen.reduce((sum, p) => sum + p.patientCount, 0);
    const auditId = randomUUID();

    // PHI-safe aggregate audit only
    await request.auditLog('cockpit_panel_delegate', 'cockpit_panel', undefined, {
      protocol_count: chosen.length,
      impacted_patients: impactedPatients,
      events_averted: sim.eventsAverted,
      scoped: providerId !== undefined,
    });

    return {
      success: true,
      data: {
        delegated: true,
        auditId,
        protocolCount: chosen.length,
        impactedPatients,
        huddleBrief: sim.huddleBrief,
        handoffSummary: `Logged ${chosen.length} standing-order protocol${chosen.length === 1 ? '' : 's'} covering ${impactedPatients} patients for care-team follow-up (recorded in the Medgnosis audit log; no EHR tasks were created).`,
      },
    };
  });

  // GET /cockpit/patients/:id — Tier 2 Single-Patient Organ-Synthesis Cockpit
  fastify.get<{ Params: { id: string } }>('/patients/:id', async (request, reply) => {
    const resolvedId = await resolveCockpitPatientId(request.params.id);
    if (!resolvedId) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    if (!(await requirePatientAccess(request, reply, resolvedId))) {
      return reply;
    }

    const cockpit = await loadPatientCockpitFromDb(resolvedId);
    if (!cockpit) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    return { success: true, data: cockpit };
  });

  // POST /cockpit/patients/:id/simulate — Deterministic What-If therapy simulator
  fastify.post<{ Params: { id: string } }>('/patients/:id/simulate', async (request, reply) => {
    const resolvedId = await resolveCockpitPatientId(request.params.id);
    if (!resolvedId) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    if (!(await requirePatientAccess(request, reply, resolvedId))) {
      return reply;
    }

    const cockpit = await loadPatientCockpitFromDb(resolvedId);
    if (!cockpit) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    const body = (request.body ?? {}) as { activeInterventionIds?: string[] };
    const activeIds = Array.isArray(body.activeInterventionIds)
      ? body.activeInterventionIds.filter((x): x is string => typeof x === 'string')
      : [];

    const sim = simulatePatientInterventions(cockpit, activeIds);
    return { success: true, data: sim };
  });

  // POST /cockpit/patients/:id/commit-todo — Pre-commit Layer 4 Safety Gate + Audited EHR Commit
  fastify.post<{ Params: { id: string } }>('/patients/:id/commit-todo', { preHandler: requirePatientWrite }, async (request, reply) => {
    const resolvedId = await resolveCockpitPatientId(request.params.id);
    if (!resolvedId) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    if (!(await requirePatientAccess(request, reply, resolvedId))) {
      return reply;
    }

    const cockpit = await loadPatientCockpitFromDb(resolvedId);
    if (!cockpit) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    const body = (request.body ?? {}) as Partial<CockpitTodoCommitRequest>;
    const stagedConditions = Array.isArray(body.stagedConditions) ? body.stagedConditions : [];
    const activeInterventions = stringList(body.activeInterventions);
    const stagedPrevention = stringList(body.stagedPrevention);
    const clientTherapies = Array.isArray(body.proposedTherapies) ? body.proposedTherapies : [];

    // Everything committed must be something the server itself derived for this
    // patient. Client-supplied codes, names, or intervention ids are never trusted.
    const knownInterventions = new Set(cockpit.interventions.map((i) => i.id));
    const knownPrevention = new Set(cockpit.preventionItems.map((p) => p.id));
    const unlistedById = new Map(cockpit.unlistedConditions.map((c) => [c.conditionId, c]));
    const stagedConditionIds = [
      ...new Set(stagedConditions.map((c) => String((c as { conditionId?: unknown })?.conditionId ?? ''))),
    ];

    const unknownItems = [
      ...activeInterventions.filter((id) => !knownInterventions.has(id)),
      ...stagedPrevention.filter((id) => !knownPrevention.has(id)),
      ...stagedConditionIds.filter((id) => !unlistedById.has(id)),
    ];
    const { therapies: mappedTherapies, unmapped } = therapiesForInterventions(
      activeInterventions.filter((id) => knownInterventions.has(id)),
    );
    if (unknownItems.length > 0 || unmapped.length > 0) {
      return reply.status(422).send({
        success: false,
        error: {
          code: 'UNVERIFIABLE_ITEMS',
          message:
            'One or more staged items are not part of the current cockpit for this patient and cannot be safety-checked. Refresh the patient and stage again.',
        },
      });
    }

    // Layer 4 Hard Pharmacologic Safety Gate — NEVER bypassed. Runs on the
    // server-side therapy mapping of every staged intervention, plus any
    // therapies the client proposed explicitly.
    const latestObs: Record<string, number> = {};
    const obsSeries: Record<string, number[]> = {};
    for (const panel of cockpit.organPanels) {
      for (const a of panel.analytes) {
        latestObs[a.key] = a.latestValue;
        obsSeries[a.key] = a.points.map((p) => p.value);
      }
    }
    const safetyCtx = {
      age: cockpit.patient.age,
      sex: cockpit.patient.sex,
      latestObs,
      obsSeries,
      medications: cockpit.medications,
      allergies: cockpit.allergies,
      listedConditions: cockpit.listedConditions,
      extractedFacts: cockpit.extractedFacts,
      lastColonoscopyYears: null,
      knownEvidenceRefs: new Set<string>(),
    };

    const therapiesToCheck: ProposedTherapy[] = [
      ...mappedTherapies,
      ...clientTherapies
        .filter((rx): rx is { ingredient: string; dailyDoseMg?: number } =>
          typeof rx?.ingredient === 'string' && rx.ingredient.trim() !== '',
        )
        .map((rx) => ({ ingredient: rx.ingredient, dailyDoseMg: rx.dailyDoseMg })),
    ];
    const vetoReasons: string[] = [];
    for (const rx of therapiesToCheck) {
      vetoReasons.push(
        ...checkProposedDrugSafety(safetyCtx, rx.ingredient, rx.dailyDoseMg ?? 0, { route: rx.route }),
      );
    }

    const auditId = randomUUID();
    if (vetoReasons.length > 0) {
      await request.auditLog('cockpit_gate_veto', 'cockpit_patient', undefined, {
        veto_count: vetoReasons.length,
        therapies_checked: therapiesToCheck.length,
        has_allergy_veto: vetoReasons.some((v) => v.includes('ALLERGY_VETO')),
        has_renal_veto: vetoReasons.some((v) => v.includes('RENAL_CAP_VETO')),
        has_hyperkalemia_veto: vetoReasons.some((v) => v.includes('HYPERKALEMIA_VETO')),
      });

      return reply.status(422).send({
        success: false,
        error: {
          code: 'SAFETY_GATE_VETO',
          message: 'Layer 4 Deterministic Safety Gate vetoed one or more proposed therapies.',
        },
        data: {
          committed: false,
          auditId,
          conditionsAdded: 0,
          ordersStaged: 0,
          ehrSync: 'not_sent',
          verification: { status: 'vetoed', vetoReasons },
          apSynthesis: '',
          patientAvs: '',
          handoffSummary: 'Commit blocked by Layer 4 Safety Gate. Nothing was saved.',
        },
      });
    }

    // Persist accepted, server-derived unlisted conditions with provenance in one
    // transaction. Provider is recorded only when the user is bound to one.
    const scopedProvider = scopedProviderId(request);
    const providerId =
      scopedProvider !== undefined && scopedProvider !== NO_PANEL_PROVIDER_ID ? scopedProvider : null;
    const userId = request.user.sub;
    const accepted = stagedConditionIds.map((id) => unlistedById.get(id)!);

    const conditionsAdded = await sql.begin(async (transaction) => {
      // postgres.js TransactionSql drops the call signature in its types; same
      // cast as services/problemListService.ts.
      const tx = transaction as unknown as typeof sql;
      let added = 0;
      for (const cond of accepted) {
        const existingCond = await tx<Array<{ condition_id: number }>>`
          SELECT condition_id FROM phm_edw.condition
          WHERE condition_code = ${cond.icd10}
          LIMIT 1
        `;
        let conditionId = existingCond[0]?.condition_id;
        if (!conditionId) {
          const [created] = await tx<Array<{ condition_id: number }>>`
            INSERT INTO phm_edw.condition (
              condition_code, condition_name, code_system, description, active_ind, effective_start_date
            )
            VALUES (${cond.icd10}, ${cond.name}, 'ICD-10', ${cond.name}, 'Y', CURRENT_DATE)
            RETURNING condition_id
          `;
          conditionId = created.condition_id;
        }

        const alreadyOnList = await tx<Array<{ condition_diagnosis_id: number }>>`
          SELECT condition_diagnosis_id FROM phm_edw.condition_diagnosis
          WHERE patient_id = ${resolvedId} AND condition_id = ${conditionId} AND active_ind = 'Y'
          LIMIT 1
        `;
        if (alreadyOnList[0]) continue;

        const [dx] = await tx<Array<{ condition_diagnosis_id: number }>>`
          INSERT INTO phm_edw.condition_diagnosis (
            patient_id, provider_id, condition_id, diagnosis_type, diagnosis_status,
            onset_date, primary_indicator, active_ind, effective_start_date
          )
          VALUES (
            ${resolvedId}, ${providerId}, ${conditionId}, 'CHRONIC', 'ACTIVE',
            CURRENT_DATE, 'N', 'Y', CURRENT_DATE
          )
          RETURNING condition_diagnosis_id
        `;
        await tx`
          INSERT INTO public.cockpit_problem_list_provenance (
            condition_diagnosis_id, patient_id, derived_condition_id, icd10_code, snomed_code,
            confidence, evidence_tags, guideline, entered_by_user_id, entered_by_provider_id, audit_id
          )
          VALUES (
            ${dx.condition_diagnosis_id}, ${resolvedId}, ${cond.conditionId}, ${cond.icd10},
            ${cond.snomed || null}, ${cond.confidence}, ${tx.json(cond.evidenceTags)}, ${cond.guideline},
            ${userId}, ${providerId}, ${auditId}
          )
        `;
        added++;
      }
      return added;
    });

    const sim = simulatePatientInterventions(cockpit, activeInterventions);
    const ordersStaged = activeInterventions.length + stagedPrevention.length;

    // PHI-safe aggregate audit only
    await request.auditLog('cockpit_todo_commit', 'cockpit_patient', undefined, {
      audit_id: auditId,
      conditions_added: conditionsAdded,
      interventions_staged: activeInterventions.length,
      prevention_staged: stagedPrevention.length,
      therapies_checked: therapiesToCheck.length,
      verification_status: 'passed',
      ehr_sync: 'not_sent',
    });

    const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
    return {
      success: true,
      data: {
        committed: true,
        auditId,
        conditionsAdded,
        ordersStaged,
        ehrSync: 'not_sent',
        verification: { status: 'passed', vetoReasons: [] },
        apSynthesis: sim.apSynthesis,
        patientAvs: sim.patientAvs,
        handoffSummary:
          `Saved ${plural(conditionsAdded, 'problem-list addition')} to Medgnosis and carried ` +
          `${plural(ordersStaged, 'staged action')} into the encounter plan (Layer 4 checked ` +
          `${plural(therapiesToCheck.length, 'therapy')}). Not sent to the EHR — place orders there.`,
      },
    };
  });

  // POST /cockpit/patients/:id/synthesis — Grounded MedGemma Synthesis + Layer 4 Verification
  fastify.post<{ Params: { id: string } }>('/patients/:id/synthesis', async (request, reply) => {
    const resolvedId = await resolveCockpitPatientId(request.params.id);
    if (!resolvedId) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    if (!(await requirePatientAccess(request, reply, resolvedId))) {
      return reply;
    }

    const cockpit = await loadPatientCockpitFromDb(resolvedId);
    if (!cockpit) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    const result = await requestAetherisSnapshotSynthesis(cockpit);
    if (result.status === 'vetoed_fallback') {
      await request.auditLog('cockpit_gate_veto', 'cockpit_synthesis', undefined, {
        veto_count: result.verification.veto_reasons.length,
        used_llm: result.usedLlm,
        fallback_enforced: true,
      });
    }

    return { success: true, data: result };
  });

  // GET /cockpit/patients/:id/synthesis/stream — Two-frame SSE (Frame 1 deterministic <250ms, Frame 2 Layer 4 verified MedGemma)
  fastify.get<{ Params: { id: string } }>('/patients/:id/synthesis/stream', async (request, reply) => {
    const resolvedId = await resolveCockpitPatientId(request.params.id);
    if (!resolvedId) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    if (!(await requirePatientAccess(request, reply, resolvedId))) {
      return reply;
    }

    const cockpit = await loadPatientCockpitFromDb(resolvedId);
    if (!cockpit) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    const deterministic = buildLocalDeterministicSynthesis(cockpit);
    reply.raw.write(`event: deterministic\ndata: ${JSON.stringify(deterministic)}\n\n`);

    const verified = await requestAetherisSnapshotSynthesis(cockpit);
    if (verified.status === 'vetoed_fallback') {
      await request.auditLog('cockpit_gate_veto', 'cockpit_synthesis', undefined, {
        veto_count: verified.verification.veto_reasons.length,
        used_llm: verified.usedLlm,
        fallback_enforced: true,
      });
    }

    reply.raw.write(`event: synthesis\ndata: ${JSON.stringify(verified)}\n\n`);
    reply.raw.write('event: done\ndata: {}\n\n');
    reply.raw.end();
    return reply;
  });
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
}
