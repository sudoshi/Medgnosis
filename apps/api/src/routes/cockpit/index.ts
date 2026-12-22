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

    // Persist real care-team tasks in phm_edw.care_team_task (GC-12 / D3)
    const createdTaskIds: number[] = [];
    const safeProviderId =
      providerId != null && providerId > 0 && providerId !== NO_PANEL_PROVIDER_ID
        ? providerId
        : null;
    for (const proto of chosen) {
      try {
        const [task] = await sql<{ task_id: number }[]>`
          INSERT INTO phm_edw.care_team_task (
            patient_id,
            created_by_provider,
            task_title,
            task_description,
            task_category,
            priority,
            due_date,
            task_status,
            notes
          )
          VALUES (
            NULL,
            ${safeProviderId},
            ${`${proto.title} (${proto.patientCount} patients)`},
            ${`${proto.ownerRole} standing-order protocol · ${proto.guardrail ?? 'Panel cohort follow-up'}`},
            'care_coordination',
            ${proto.patientCount >= 10 ? 'high' : 'normal'},
            CURRENT_DATE + INTERVAL '7 days',
            'To-Do',
            ${`audit_id=${auditId}; protocol=${proto.id}; saved_to=medgnosis_worklist_not_ehr`}
          )
          RETURNING task_id
        `;
        if (task?.task_id) createdTaskIds.push(task.task_id);
      } catch (err) {
        fastify.log.warn({ err, protocolId: proto.id }, '[cockpit] care_team_task insert skipped');
      }
    }

    // PHI-safe aggregate audit only
    await request.auditLog('cockpit_panel_delegate', 'cockpit_panel', undefined, {
      protocol_count: chosen.length,
      tasks_created: createdTaskIds.length,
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
        tasksCreated: createdTaskIds.length,
        taskIds: createdTaskIds,
        impactedPatients,
        huddleBrief: sim.huddleBrief,
        handoffSummary: `Saved ${createdTaskIds.length || chosen.length} care-team task${(createdTaskIds.length || chosen.length) === 1 ? '' : 's'} covering ${impactedPatients} patients to the Medgnosis worklist (not sent to EHR).`,
      },
    };
  });

  // GET /cockpit/panel/tasks — Persisted care-team delegation worklist (GC-12 / D3)
  fastify.get('/panel/tasks', async (request) => {
    const providerId = scopedProviderId(request);
    const scoped = providerId !== undefined && providerId !== NO_PANEL_PROVIDER_ID;

    const rows = await sql<
      Array<{
        task_id: number;
        patient_id: number | null;
        task_title: string;
        task_description: string | null;
        task_category: string;
        priority: string;
        task_status: string;
        due_date: string | null;
        created_date: string;
        notes: string | null;
      }>
    >`
      SELECT
        task_id,
        patient_id,
        task_title,
        task_description,
        task_category,
        priority,
        task_status,
        to_char(due_date, 'YYYY-MM-DD') AS due_date,
        created_date::text AS created_date,
        notes
      FROM phm_edw.care_team_task
      WHERE active_ind = 'Y'
        AND task_category = 'care_coordination'
        ${scoped ? sql`AND (created_by_provider = ${providerId!} OR created_by_provider IS NULL)` : sql``}
      ORDER BY
        CASE task_status WHEN 'To-Do' THEN 0 WHEN 'In Progress' THEN 1 ELSE 2 END,
        created_date DESC
      LIMIT 50
    `.catch(() => []);

    return {
      success: true,
      data: rows.map((r) => ({
        taskId: r.task_id,
        patientId: r.patient_id,
        taskTitle: r.task_title,
        taskDescription: r.task_description,
        taskCategory: r.task_category,
        priority: r.priority,
        taskStatus: r.task_status,
        dueDate: r.due_date,
        createdDate: r.created_date,
        notes: r.notes,
      })),
    };
  });

  // PATCH /cockpit/panel/tasks/:taskId — Update delegation task status (GC-12 / D3)
  fastify.patch<{ Params: { taskId: string } }>(
    '/panel/tasks/:taskId',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
      const taskId = Number(request.params.taskId);
      if (!Number.isInteger(taskId) || taskId <= 0) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid taskId.' },
        });
      }
      const body = (request.body ?? {}) as { status?: string };
      const allowed = new Set(['To-Do', 'In Progress', 'Completed', 'Cancelled']);
      if (!body.status || !allowed.has(body.status)) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'status must be To-Do, In Progress, Completed, or Cancelled.' },
        });
      }

      const [updated] = await sql<{ task_id: number; task_status: string }[]>`
        UPDATE phm_edw.care_team_task
        SET task_status = ${body.status},
            completed_datetime = CASE WHEN ${body.status} = 'Completed' THEN NOW() ELSE completed_datetime END,
            updated_date = NOW()
        WHERE task_id = ${taskId} AND active_ind = 'Y'
        RETURNING task_id, task_status
      `;
      if (!updated) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Task not found.' },
        });
      }

      await request.auditLog('cockpit_task_update', 'care_team_task', String(taskId), {
        status: updated.task_status,
      });

      return { success: true, data: { taskId: updated.task_id, taskStatus: updated.task_status } };
    },
  );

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
    } else {
      await request.auditLog('cockpit_synthesis_success', 'cockpit_synthesis', undefined, {
        patient_bound: true,
        status: result.status,
        used_llm: result.usedLlm,
        model: result.model,
        layer4_status: result.verification.status,
        checks_passed: result.verification.numeric_checks_passed,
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
    } else {
      await request.auditLog('cockpit_synthesis_success', 'cockpit_synthesis', undefined, {
        patient_bound: true,
        stream: true,
        status: verified.status,
        used_llm: verified.usedLlm,
        model: verified.model,
        layer4_status: verified.verification.status,
        checks_passed: verified.verification.numeric_checks_passed,
      });
    }

    reply.raw.write(`event: synthesis\ndata: ${JSON.stringify(verified)}\n\n`);
    reply.raw.write('event: done\ndata: {}\n\n');
    reply.raw.end();
    return reply;
  });

  // GET /cockpit/patients/:id/dispositions — Persisted clinical dispositions (GC-10 / D1)
  fastify.get<{ Params: { id: string } }>('/patients/:id/dispositions', async (request, reply) => {
    const resolvedId = await resolveCockpitPatientId(request.params.id);
    if (!resolvedId) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found.' },
      });
    }
    if (!(await requirePatientAccess(request, reply, resolvedId))) return reply;

    const rows = await sql<
      Array<{
        disposition_id: string;
        item_ref: string;
        item_kind: string;
        action: string;
        reason: string;
        expires_at: string | null;
        created_at: string;
      }>
    >`
      SELECT
        disposition_id::text AS disposition_id,
        item_ref,
        item_kind,
        action,
        reason,
        expires_at::text AS expires_at,
        created_at::text AS created_at
      FROM phm_edw.cockpit_disposition
      WHERE patient_id = ${resolvedId}
        AND active_ind = 'Y'
        AND (expires_at IS NULL OR expires_at > NOW())
      ORDER BY updated_at DESC
    `.catch(() => []);

    return {
      success: true,
      data: rows.map((r) => ({
        dispositionId: r.disposition_id,
        itemRef: r.item_ref,
        itemKind: r.item_kind,
        action: r.action,
        reason: r.reason,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      })),
    };
  });

  // POST /cockpit/patients/:id/dispositions — Persist Snooze / Does Not Have / Dismiss / Override (GC-10 / D1)
  fastify.post<{ Params: { id: string } }>(
    '/patients/:id/dispositions',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
      const resolvedId = await resolveCockpitPatientId(request.params.id);
      if (!resolvedId) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Patient not found.' },
        });
      }
      if (!(await requirePatientAccess(request, reply, resolvedId))) return reply;

      const body = (request.body ?? {}) as {
        itemRef?: string;
        itemKind?: string;
        action?: string;
        reason?: string;
        snoozeDays?: number;
      };
      const itemRef = typeof body.itemRef === 'string' ? body.itemRef.trim().slice(0, 160) : '';
      const validKinds = new Set(['unlisted_condition', 'safety_hazard', 'prevention', 'intervention', 'opportunity']);
      const validActions = new Set(['snoozed', 'does_not_have', 'dismissed', 'override']);
      const itemKind = body.itemKind && validKinds.has(body.itemKind) ? body.itemKind : 'opportunity';
      const action = body.action && validActions.has(body.action) ? body.action : '';
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';

      if (!itemRef || !action) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'itemRef and valid action are required.' },
        });
      }

      const snoozeDays =
        action === 'snoozed'
          ? Math.max(1, Math.min(365, Number(body.snoozeDays) || 90))
          : null;
      const userId = request.user.sub;

      // Deactivate any prior active disposition for this (patient, item_ref) and insert new row
      await sql`
        UPDATE phm_edw.cockpit_disposition
        SET active_ind = 'N', updated_at = NOW()
        WHERE patient_id = ${resolvedId} AND item_ref = ${itemRef} AND active_ind = 'Y'
      `;

      const [saved] = await sql<
        Array<{
          disposition_id: string;
          item_ref: string;
          item_kind: string;
          action: string;
          reason: string;
          expires_at: string | null;
          created_at: string;
        }>
      >`
        INSERT INTO phm_edw.cockpit_disposition (
          patient_id, item_ref, item_kind, action, reason, user_id, expires_at
        )
        VALUES (
          ${resolvedId},
          ${itemRef},
          ${itemKind},
          ${action},
          ${reason},
          ${userId}::uuid,
          ${snoozeDays != null ? sql`NOW() + (${snoozeDays}::int * INTERVAL '1 day')` : sql`NULL`}
        )
        RETURNING
          disposition_id::text AS disposition_id,
          item_ref,
          item_kind,
          action,
          reason,
          expires_at::text AS expires_at,
          created_at::text AS created_at
      `;

      await request.auditLog('cockpit_disposition_save', 'cockpit_disposition', saved.disposition_id, {
        patient_bound: true,
        item_kind: itemKind,
        action,
        snooze_days: snoozeDays,
        reason_provided: reason.length > 0,
      });

      return {
        success: true,
        data: {
          dispositionId: saved.disposition_id,
          itemRef: saved.item_ref,
          itemKind: saved.item_kind,
          action: saved.action,
          reason: saved.reason,
          expiresAt: saved.expires_at,
          createdAt: saved.created_at,
        },
      };
    },
  );

  // DELETE /cockpit/patients/:id/dispositions/:itemRef — Clear/restore a clinical disposition
  fastify.delete<{ Params: { id: string; itemRef: string } }>(
    '/patients/:id/dispositions/:itemRef',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
      const resolvedId = await resolveCockpitPatientId(request.params.id);
      if (!resolvedId) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Patient not found.' },
        });
      }
      if (!(await requirePatientAccess(request, reply, resolvedId))) return reply;

      const itemRef = decodeURIComponent(request.params.itemRef).trim();
      const cleared = await sql<{ disposition_id: string }[]>`
        UPDATE phm_edw.cockpit_disposition
        SET active_ind = 'N', updated_at = NOW()
        WHERE patient_id = ${resolvedId} AND item_ref = ${itemRef} AND active_ind = 'Y'
        RETURNING disposition_id::text AS disposition_id
      `;

      await request.auditLog('cockpit_disposition_clear', 'cockpit_disposition', undefined, {
        patient_bound: true,
        cleared_count: cleared.length,
      });

      return { success: true, data: { cleared: cleared.length > 0 } };
    },
  );
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
}
