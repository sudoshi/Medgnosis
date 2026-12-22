// =============================================================================
// Medgnosis API — AI-Augmented SuperNote routes
//   GET  /supernote/:patientId                             — EBM synthesis assembly
//   POST /supernote/:patientId/augment                     — Layer 4 verified AI synthesis
//   POST /supernote/:patientId/submit-fhir                 — Clinician-attested FHIR EHR submission
//   GET  /supernote/:patientId/submissions/:id/bundle      — Interop FHIR JSON export (audit/EHR)
//   POST /supernote/:patientId/finalize                    — Legacy-compatible clinician finalize
// =============================================================================

import type { FastifyInstance } from 'fastify';
import {
  superNoteAmendSchema,
  superNoteAugmentSchema,
  superNoteFhirSubmitSchema,
  superNoteFinalizeSchema,
} from '@medgnosis/shared';
import {
  amendSuperNoteSubmission,
  assembleSuperNote,
  augmentSuperNoteWithAi,
  deleteSuperNoteDraft,
  finalizeSuperNote,
  getSuperNoteSubmissionArtifact,
  submitSuperNoteToFhir,
  type ApEntry,
} from '../../services/superNote.js';
import {
  requirePatientAccess,
  requirePatientWrite,
  scopedProviderId,
} from '../../utils/authz.js';

export default async function superNoteRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /supernote/:patientId — Deterministic EBM Clinical Synthesis + FHIR Readiness
  fastify.get<{ Params: { patientId: string } }>('/:patientId', async (request, reply) => {
    const patientId = parseInt(request.params.patientId, 10);
    if (!Number.isFinite(patientId) || patientId <= 0) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid patientId' },
      });
    }
    if (!(await requirePatientAccess(request, reply, patientId))) return reply;

    const note = await assembleSuperNote(patientId);
    if (!note) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Patient not found' },
      });
    }
    return reply.send({ success: true, data: note });
  });

  // POST /supernote/:patientId/augment — On-demand AI augmentation (MedGemma / Ollama) + Layer 4 Gate
  fastify.post<{ Params: { patientId: string } }>(
    '/:patientId/augment',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
      const patientId = parseInt(request.params.patientId, 10);
      if (!Number.isFinite(patientId) || patientId <= 0) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid patientId' },
        });
      }
      if (!(await requirePatientAccess(request, reply, patientId))) return reply;

      const parsed = superNoteAugmentSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid AI augmentation request',
            details: parsed.error.flatten().fieldErrors,
          },
        });
      }

      const result = await augmentSuperNoteWithAi(patientId, parsed.data);
      if (!result) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Patient not found' },
        });
      }

      await request.auditLog('supernote_ai_augment', 'supernote', undefined, {
        patient_bound: true,
        used_llm: result.usedLlm,
        status: result.status,
        ai_security_tag: result.aiSecurityTag,
        layer4_status: result.layer4Verification.status,
        veto_count: result.layer4Verification.vetoReasons.length,
      });

      return reply.send({ success: true, data: result });
    },
  );

  // POST /supernote/:patientId/submit-fhir — Explicit clinician attestation + FHIR R4 EHR Submission
  fastify.post<{ Params: { patientId: string } }>(
    '/:patientId/submit-fhir',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
      const patientId = parseInt(request.params.patientId, 10);
      if (!Number.isFinite(patientId) || patientId <= 0) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid patientId' },
        });
      }
      if (!(await requirePatientAccess(request, reply, patientId))) return reply;

      const parsed = superNoteFhirSubmitSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid SuperNote FHIR submission payload',
            details: parsed.error.flatten().fieldErrors,
          },
        });
      }

      const user = request.user as {
        sub: string;
        email?: string;
        first_name?: string;
        last_name?: string;
      };
      const authorName =
        [user.first_name, user.last_name].filter(Boolean).join(' ').trim() ||
        user.email ||
        'Attesting Clinician';

      try {
        const submitted = await submitSuperNoteToFhir(patientId, parsed.data, {
          authorUserId: user.sub,
          authorName,
          providerId: scopedProviderId(request),
        });

        if (!submitted) {
          return reply.status(404).send({
            success: false,
            error: { code: 'NOT_FOUND', message: 'Patient not found' },
          });
        }

        // PHI-safe aggregate audit — NEVER logs clinical narrative, diagnosis text, or patient identifiers
        await request.auditLog(
          'supernote_fhir_submit',
          'supernote',
          submitted.receipt.submissionId,
          {
            patient_bound: true,
            target_vendor: submitted.receipt.targetVendor,
            submission_mode: submitted.receipt.submissionMode,
            delivery_status: submitted.receipt.deliveryStatus,
            loinc_code: submitted.receipt.loincCode,
            doc_status: submitted.receipt.docStatus,
            ai_augmented: submitted.receipt.aiAugmented,
            ai_security_tag: submitted.receipt.aiSecurityTag,
            layer4_status: submitted.receipt.layer4Status,
            accepted_actions: submitted.receipt.acceptedActionsCount,
            deferred_actions: submitted.receipt.deferredActionsCount,
            declined_actions: submitted.receipt.declinedActionsCount,
            coded_diagnoses: submitted.receipt.codedDiagnosesCount,
            attested: true,
          },
        );

        return reply.send({ success: true, data: submitted.receipt });
      } catch (err) {
        const vetoErr = err as Error & { code?: string; vetoReasons?: string[] };
        if (vetoErr.code === 'SAFETY_GATE_VETO') {
          await request.auditLog('supernote_safety_veto', 'supernote', undefined, {
            patient_bound: true,
            veto_count: vetoErr.vetoReasons?.length ?? 1,
          });
          return reply.status(422).send({
            success: false,
            error: {
              code: 'SAFETY_GATE_VETO',
              message: vetoErr.message,
              details: { vetoReasons: vetoErr.vetoReasons ?? [] },
            },
          });
        }
        throw err;
      }
    },
  );

  // GET /supernote/:patientId/submissions/:submissionId/bundle — Explicit interop export
  fastify.get<{
    Params: { patientId: string; submissionId: string };
    Querystring: { format?: string };
  }>('/:patientId/submissions/:submissionId/bundle', async (request, reply) => {
    const patientId = parseInt(request.params.patientId, 10);
    if (!Number.isFinite(patientId) || patientId <= 0) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid patientId' },
      });
    }
    if (!(await requirePatientAccess(request, reply, patientId))) return reply;

    const format =
      request.query.format === 'document_reference' ? 'document_reference' : 'bundle';
    const artifact = await getSuperNoteSubmissionArtifact(
      patientId,
      request.params.submissionId,
      format,
    );
    if (!artifact) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'FHIR submission artifact not found' },
      });
    }

    return reply
      .header('content-type', 'application/fhir+json; charset=utf-8')
      .header(
        'content-disposition',
        `attachment; filename="medgnosis-supernote-${request.params.submissionId}-${format}.json"`,
      )
      .send(artifact);
  });

  // POST /supernote/:patientId/submissions/:submissionId/amend — Attested LHR amendment
  fastify.post<{ Params: { patientId: string; submissionId: string } }>(
    '/:patientId/submissions/:submissionId/amend',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
      const patientId = parseInt(request.params.patientId, 10);
      if (!Number.isFinite(patientId) || patientId <= 0) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid patientId' },
        });
      }
      if (!(await requirePatientAccess(request, reply, patientId))) return reply;

      const parsed = superNoteAmendSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid SuperNote amendment payload',
            details: parsed.error.flatten().fieldErrors,
          },
        });
      }

      const user = request.user as {
        sub: string;
        email?: string;
        first_name?: string;
        last_name?: string;
      };
      const authorName =
        [user.first_name, user.last_name].filter(Boolean).join(' ').trim() ||
        user.email ||
        'Attesting Clinician';

      const updated = await amendSuperNoteSubmission(
        patientId,
        request.params.submissionId,
        { reason: parsed.data.reason, addendum: parsed.data.addendum },
        { authorUserId: user.sub, authorName },
      );

      if (!updated) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'SuperNote submission not found' },
        });
      }

      // PHI-safe aggregate audit — NEVER logs reason or addendum free text
      await request.auditLog('supernote_fhir_amend', 'supernote', updated.submissionId, {
        patient_bound: true,
        attested: true,
        delivery_status: updated.deliveryStatus,
        doc_status: updated.docStatus,
        has_addendum: Boolean(parsed.data.addendum && parsed.data.addendum.length > 0),
      });

      return reply.send({ success: true, data: updated });
    },
  );

  // DELETE /supernote/:patientId/drafts/:noteId — Soft-delete an unfinalized SuperNote draft
  fastify.delete<{ Params: { patientId: string; noteId: string } }>(
    '/:patientId/drafts/:noteId',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
      const patientId = parseInt(request.params.patientId, 10);
      if (!Number.isFinite(patientId) || patientId <= 0) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid patientId' },
        });
      }
      if (!(await requirePatientAccess(request, reply, patientId))) return reply;

      const deleted = await deleteSuperNoteDraft(patientId, request.params.noteId);
      if (!deleted) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Draft SuperNote not found' },
        });
      }

      await request.auditLog('supernote_draft_delete', 'supernote', deleted.noteId, {
        patient_bound: true,
        deleted: true,
      });

      return reply.send({ success: true, data: deleted });
    },
  );

  // POST /supernote/:patientId/finalize — Legacy-compatible clinician finalize
  fastify.post<{ Params: { patientId: string } }>(
    '/:patientId/finalize',
    { preHandler: requirePatientWrite },
    async (request, reply) => {
    const patientId = parseInt(request.params.patientId, 10);
    if (!Number.isFinite(patientId) || patientId <= 0) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid patientId' },
      });
    }
    if (!(await requirePatientAccess(request, reply, patientId))) return reply;

    const parsed = superNoteFinalizeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid SuperNote payload',
          details: parsed.error.flatten().fieldErrors,
        },
      });
    }
    const authorUserId = request.user.sub;

    const result = await finalizeSuperNote(
      patientId,
      authorUserId,
      parsed.data.chief_complaint ?? null,
      parsed.data.ap as ApEntry[],
    );

    await request.auditLog('finalize', 'supernote', result.note_id, {
      coded: result.coded,
      patient_bound: true,
      deterministic: true,
      ai_generated: false,
      finalized_by: 'clinician',
    });
    return reply.send({ success: true, data: result });
  });
}
