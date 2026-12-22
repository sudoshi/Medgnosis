// =============================================================================
// Route tests — SuperNote (assemble is read-only + provenance-stamped; finalize
// is an explicit clinician action that never auto-signs during assembly)
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyRequest } from 'fastify';

const {
  mockAuditLog,
  mockAssemble,
  mockFinalize,
  mockAugment,
  mockSubmitFhir,
  mockGetArtifact,
  mockAmendSubmission,
  mockDeleteDraft,
  mockRequirePatientAccess,
} = vi.hoisted(() => ({
  mockAuditLog: vi.fn(),
  mockAssemble: vi.fn(),
  mockFinalize: vi.fn(),
  mockAugment: vi.fn(),
  mockSubmitFhir: vi.fn(),
  mockGetArtifact: vi.fn(),
  mockAmendSubmission: vi.fn(),
  mockDeleteDraft: vi.fn(),
  mockRequirePatientAccess: vi.fn(),
}));

// requirePatientWrite lives in utils/authz.js, which imports the db client.
vi.mock('@medgnosis/db', () => ({ sql: vi.fn(async () => []) }));

vi.mock('../../services/superNote.js', () => ({
  assembleSuperNote: mockAssemble,
  finalizeSuperNote: mockFinalize,
  augmentSuperNoteWithAi: mockAugment,
  submitSuperNoteToFhir: mockSubmitFhir,
  getSuperNoteSubmissionArtifact: mockGetArtifact,
  amendSuperNoteSubmission: mockAmendSubmission,
  deleteSuperNoteDraft: mockDeleteDraft,
}));

vi.mock('../../utils/authz.js', async () => {
  const actual = await vi.importActual<typeof import('../../utils/authz.js')>('../../utils/authz.js');
  return {
    ...actual,
    requirePatientAccess: mockRequirePatientAccess,
    scopedProviderId: vi.fn().mockReturnValue(7),
  };
});

import superNoteRoutes from './index.js';
import type { JwtPayload } from '../../plugins/auth.js';

const PROVIDER_USER: JwtPayload = {
  sub: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  email: 'provider@example.test',
  role: 'provider',
  org_id: 'org-1',
  provider_id: 7,
};

async function buildApp(user: JwtPayload = PROVIDER_USER) {
  const app = Fastify();
  app.decorate('authenticate', async (request: FastifyRequest) => {
    request.user = user;
  });
  app.decorateRequest('auditLog', mockAuditLog);
  await app.register(superNoteRoutes);
  await app.ready();
  return app;
}

function assembledNoteFixture() {
  return {
    patient: { patient_id: 42, first_name: 'Super', last_name: 'Bean', age: 72, gender: 'male' },
    last_seen: '2025-05-14',
    brief_history: 'Super Bean is a 72 year old male...',
    whats_due: 'Due for: HbA1c.',
    problems_by_system: [],
    interval_events: [],
    care_gaps: [],
    lab_review: [],
    assessment_plan: [],
    provenance: {
      brief_history: { sources: ['demographics', 'problem_list', 'measures', 'encounter'], deterministic: true, ai_generated: false },
      whats_due: { sources: ['measures'], deterministic: true, ai_generated: false },
      problems_by_system: { sources: ['problem_list'], deterministic: true, ai_generated: false },
      interval_events: { sources: ['encounter'], deterministic: true, ai_generated: false },
      care_gaps: { sources: ['measures'], deterministic: true, ai_generated: false },
      lab_review: { sources: ['labs'], deterministic: true, ai_generated: false },
      assessment_plan: { sources: ['problem_list'], deterministic: true, ai_generated: false },
    },
    assembly: { deterministic: true, ai_generated: false, assembled_by: 'supernote' },
    review: { review_status: 'unsigned', signed: false, last_edited_by: null, last_edited_at: null },
  };
}

beforeEach(() => {
  mockAuditLog.mockReset();
  mockAssemble.mockReset();
  mockFinalize.mockReset();
  mockAugment.mockReset();
  mockSubmitFhir.mockReset();
  mockGetArtifact.mockReset();
  mockAmendSubmission.mockReset();
  mockDeleteDraft.mockReset();
  mockRequirePatientAccess.mockReset().mockResolvedValue(true);
});

describe('GET /supernote/:patientId — deterministic, provenance-stamped, never finalized', () => {
  it('returns per-section provenance and a whole-note deterministic / non-AI flag', async () => {
    mockAssemble.mockResolvedValue(assembledNoteFixture());
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/42' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data.assembly).toEqual({ deterministic: true, ai_generated: false, assembled_by: 'supernote' });
    expect(body.data.provenance.brief_history.sources).toContain('problem_list');
    expect(body.data.provenance.lab_review.sources).toContain('labs');
    // Every section affirms deterministic, non-AI assembly.
    for (const section of Object.values(body.data.provenance) as Array<{ deterministic: boolean; ai_generated: boolean }>) {
      expect(section.deterministic).toBe(true);
      expect(section.ai_generated).toBe(false);
    }
    await app.close();
  });

  it('returns an unsigned/draft review state — assembly never auto-signs', async () => {
    mockAssemble.mockResolvedValue(assembledNoteFixture());
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/42' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.review.review_status).toBe('unsigned');
    expect(body.data.review.signed).toBe(false);
    // Assembling a note must NEVER finalize/sign anything.
    expect(mockFinalize).not.toHaveBeenCalled();
    await app.close();
  });

  it('does not leak deferred "AI narrative coming soon" / LLM claims in the response', async () => {
    mockAssemble.mockResolvedValue(assembledNoteFixture());
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/42' });

    expect(res.payload).not.toMatch(/AI narrative coming soon/i);
    expect(res.payload).not.toMatch(/llm[-_ ]generated/i);
    expect(res.payload).not.toMatch(/"ai_generated":true/);
    await app.close();
  });

  it('404s when the patient does not resolve, without finalizing', async () => {
    mockAssemble.mockResolvedValue(null);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/999999' });

    expect(res.statusCode).toBe(404);
    expect(mockFinalize).not.toHaveBeenCalled();
    await app.close();
  });
});

describe('POST /supernote/:patientId/finalize — explicit clinician action', () => {
  it('finalizes via the explicit route and audits a deterministic, clinician-finalized, non-AI note', async () => {
    mockFinalize.mockResolvedValue({ note_id: '11111111-1111-4111-8111-111111111111', coded: 2 });
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/42/finalize',
      payload: {
        chief_complaint: 'Follow-up',
        ap: [{ icd10_code: 'E11.9', diagnosis_name: 'Type 2 diabetes', plan: 'Continue metformin' }],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(mockFinalize).toHaveBeenCalledTimes(1);
    // Author identity is the JWT sub claim (explicit clinician).
    expect(mockFinalize).toHaveBeenCalledWith(42, PROVIDER_USER.sub, 'Follow-up', expect.any(Array));
    expect(mockAuditLog).toHaveBeenCalledWith(
      'finalize',
      'supernote',
      '11111111-1111-4111-8111-111111111111',
      expect.objectContaining({
        coded: 2,
        deterministic: true,
        ai_generated: false,
        finalized_by: 'clinician',
      }),
    );
    // PHI (the plan text / chief complaint) must not appear in the audit details.
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('Continue metformin');
    await app.close();
  });

  it('rejects an empty A&P payload (no finalize, no audit)', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/42/finalize',
      payload: { ap: [] },
    });

    expect(res.statusCode).toBe(400);
    expect(mockFinalize).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('amends a finalized submission with explicit clinician attestation and PHI-safe audit', async () => {
    const subId = '11111111-2222-4333-8444-555555555555';
    mockAmendSubmission.mockResolvedValue({
      submissionId: subId,
      noteId: '22222222-2222-4333-8444-555555555555',
      patientId: 42,
      targetVendor: 'medgnosis_ehr',
      targetName: 'Medgnosis FHIR R4 Repository',
      submissionMode: 'local_fhir_repository',
      deliveryStatus: 'amended',
      loincCode: '51847-2',
      loincDisplay: 'Evaluation + Plan note',
      docStatus: 'amended',
      aiAugmented: false,
      aiModel: null,
      aiSecurityTag: null,
      layer4Status: 'passed',
      acceptedActionsCount: 2,
      deferredActionsCount: 0,
      declinedActionsCount: 0,
      codedDiagnosesCount: 2,
      externalDocumentRefId: null,
      externalBundleId: null,
      fhirResourceSummary: [],
      attestedBy: 'Dr. Provider',
      attestedAt: '2026-12-22T09:00:00Z',
      submittedAt: '2026-12-22T09:00:00Z',
      amendedAt: '2026-12-22T10:00:00Z',
      amendedBy: 'provider@example.test',
      amendmentReason: 'Corrected potassium value from repeat BMP',
      amendmentAddendum: 'Repeat serum K+ 4.4 mEq/L on 2026-12-22.',
    });
    const app = await buildApp(PROVIDER_USER);

    const badRes = await app.inject({
      method: 'POST',
      url: `/42/submissions/${subId}/amend`,
      payload: { reason: 'Corrected lab', attested: false },
    });
    expect(badRes.statusCode).toBe(400);

    const okRes = await app.inject({
      method: 'POST',
      url: `/42/submissions/${subId}/amend`,
      payload: {
        reason: 'Corrected potassium value from repeat BMP',
        addendum: 'Repeat serum K+ 4.4 mEq/L on 2026-12-22.',
        attested: true,
      },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json().data.deliveryStatus).toBe('amended');
    expect(okRes.json().data.docStatus).toBe('amended');
    expect(mockAuditLog).toHaveBeenCalledWith(
      'supernote_fhir_amend',
      'supernote',
      subId,
      expect.objectContaining({
        patient_bound: true,
        attested: true,
        delivery_status: 'amended',
        doc_status: 'amended',
        has_addendum: true,
      }),
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('potassium');
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('4.4 mEq/L');
    await app.close();
  });

  it('soft-deletes an unfinalized SuperNote draft for an authorized clinician', async () => {
    const noteId = '33333333-2222-4333-8444-555555555555';
    mockDeleteDraft.mockResolvedValue({ deleted: true, noteId });
    const app = await buildApp(PROVIDER_USER);

    const res = await app.inject({
      method: 'DELETE',
      url: `/42/drafts/${noteId}`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({ deleted: true, noteId });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'supernote_draft_delete',
      'supernote',
      noteId,
      expect.objectContaining({ patient_bound: true, deleted: true }),
    );
    await app.close();
  });
});

describe('POST /supernote/:patientId/augment — Layer 4 verified AI augmentation', () => {
  it('returns AI-augmented synthesis with AIAST security tag and emits PHI-safe audit', async () => {
    mockAugment.mockResolvedValue({
      available: true,
      provider: 'ollama',
      model: 'medgemma2:latest',
      usedLlm: true,
      status: 'verified_llm',
      aiSecurityTag: 'AIAST',
      executiveNarrative: '62M with CKM Stage 3 requiring OTC NSAID discontinuation and SGLT2i initiation.',
      clinicalTradeoffs: ['NSAID nephrotoxicity vs analgesia'],
      actionRationales: { 'safety-1': 'Stop ibuprofen to protect eGFR.' },
      patientAvs: 'Please stop ibuprofen.',
      generatedAt: '2026-12-20T19:00:00.000Z',
      latencyMs: 412,
      layer4Verification: { status: 'passed', checksRun: 12, vetoReasons: [] },
    });
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/42/augment',
      payload: { include_patient_avs: true },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.aiSecurityTag).toBe('AIAST');
    expect(body.data.status).toBe('verified_llm');
    expect(mockAuditLog).toHaveBeenCalledWith(
      'supernote_ai_augment',
      'supernote',
      undefined,
      expect.objectContaining({
        patient_bound: true,
        used_llm: true,
        ai_security_tag: 'AIAST',
        layer4_status: 'passed',
      }),
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('ibuprofen');
    await app.close();
  });
});

describe('POST /supernote/:patientId/submit-fhir — attested FHIR R4 EHR submission', () => {
  it('rejects submission without explicit clinician attestation (attested: true)', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/42/submit-fhir',
      payload: {
        executive_synthesis: 'Valid synthesis narrative for review.',
        curated_actions: [
          {
            actionId: 'a1',
            domain: 'gdmt_therapy',
            priority: 'high',
            title: 'Start Empagliflozin',
            disposition: 'accept',
          },
        ],
        attested: false,
        attestation_statement: 'Reviewed clinical basis.',
      },
    });

    expect(res.statusCode).toBe(400);
    expect(mockSubmitFhir).not.toHaveBeenCalled();
    await app.close();
  });

  it('submits clinician-attested synthesis via FHIR and emits PHI-safe audit', async () => {
    mockSubmitFhir.mockResolvedValue({
      receipt: {
        submissionId: '11111111-2222-4333-8444-555555555555',
        noteId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        patientId: 42,
        targetVendor: 'medgnosis_ehr',
        targetName: 'Medgnosis FHIR R4 Repository (Internal LHR)',
        submissionMode: 'local_fhir_repository',
        deliveryStatus: 'staged_local_fhir',
        loincCode: '51847-2',
        loincDisplay: 'Evaluation + Plan note',
        docStatus: 'final',
        aiAugmented: true,
        aiModel: 'medgemma2:latest',
        aiSecurityTag: 'AIAST',
        layer4Status: 'passed',
        acceptedActionsCount: 2,
        deferredActionsCount: 0,
        declinedActionsCount: 0,
        codedDiagnosesCount: 1,
        externalDocumentRefId: 'supernote-doc-11111111-2222-4333-8444-555555555555',
        externalBundleId: 'supernote-bundle-11111111-2222-4333-8444-555555555555',
        fhirResourceSummary: [],
        attestedBy: 'provider@example.test',
        attestedAt: '2026-12-20T19:00:00.000Z',
        submittedAt: '2026-12-20T19:00:00.000Z',
      },
      fhirDocumentReference: { resourceType: 'DocumentReference' },
      fhirBundle: { resourceType: 'Bundle' },
    });
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/42/submit-fhir',
      payload: {
        executive_synthesis: '62M CKM Stage 3 clinical synthesis with NSAID discontinuation.',
        curated_actions: [
          {
            actionId: 'safety-nsaid',
            domain: 'safety_reconciliation',
            priority: 'critical',
            title: 'Discontinue OTC Ibuprofen',
            disposition: 'accept',
            planText: 'Stop OTC ibuprofen immediately',
          },
          {
            actionId: 'dx-ckd3a',
            domain: 'diagnosis_deobfuscation',
            priority: 'high',
            title: 'CKD Stage 3a',
            disposition: 'accept',
            icd10Code: 'N18.31',
          },
        ],
        loinc_code: '51847-2',
        doc_status: 'final',
        submission_mode: 'fhir_transaction_bundle',
        ai_augmented: true,
        ai_model: 'medgemma2:latest',
        attested: true,
        attestation_statement: 'I independently reviewed all clinical data and evidence citations.',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.aiSecurityTag).toBe('AIAST');
    expect(mockAuditLog).toHaveBeenCalledWith(
      'supernote_fhir_submit',
      'supernote',
      '11111111-2222-4333-8444-555555555555',
      expect.objectContaining({
        patient_bound: true,
        loinc_code: '51847-2',
        ai_augmented: true,
        ai_security_tag: 'AIAST',
        attested: true,
      }),
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('Stop OTC ibuprofen');
    await app.close();
  });

  it('returns 422 when Layer 4 safety gate vetoes a submitted action', async () => {
    const vetoErr = new Error('Layer 4 veto: allergy');
    (vetoErr as Error & { code?: string; vetoReasons?: string[] }).code = 'SAFETY_GATE_VETO';
    (vetoErr as Error & { code?: string; vetoReasons?: string[] }).vetoReasons = ['ALLERGY_VETO'];
    mockSubmitFhir.mockRejectedValue(vetoErr);
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/42/submit-fhir',
      payload: {
        executive_synthesis: '62M synthesis attempting contraindicated medication.',
        curated_actions: [
          {
            actionId: 'gdmt-1',
            domain: 'gdmt_therapy',
            priority: 'high',
            title: 'Start Lisinopril',
            disposition: 'accept',
          },
        ],
        attested: true,
        attestation_statement: 'Reviewed clinical basis.',
      },
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('SAFETY_GATE_VETO');
    await app.close();
  });

  it('refuses read-only analyst role (403) on clinical write routes (augment, submit-fhir, finalize)', async () => {
    const analystUser: JwtPayload = {
      sub: 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff',
      email: 'analyst@example.test',
      role: 'analyst',
      org_id: 'org-1',
    };
    const app = await buildApp(analystUser);

    const augRes = await app.inject({ method: 'POST', url: '/42/augment', payload: {} });
    expect(augRes.statusCode).toBe(403);

    const subRes = await app.inject({
      method: 'POST',
      url: '/42/submit-fhir',
      payload: {
        executive_synthesis: 'Read-only analyst attempt.',
        curated_actions: [],
        attested: true,
        attestation_statement: 'N/A',
      },
    });
    expect(subRes.statusCode).toBe(403);

    const finRes = await app.inject({
      method: 'POST',
      url: '/42/finalize',
      payload: { ap: [{ icd10_code: 'I10', plan: 'Continue' }] },
    });
    expect(finRes.statusCode).toBe(403);

    expect(mockAugment).not.toHaveBeenCalled();
    expect(mockSubmitFhir).not.toHaveBeenCalled();
    expect(mockFinalize).not.toHaveBeenCalled();
    await app.close();
  });

  it('enforces requirePatientAccess (403) across all SuperNote read and write routes for out-of-panel providers', async () => {
    mockRequirePatientAccess.mockImplementation(async (_req, reply) => {
      reply.status(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Patient is outside your assigned panel' },
      });
      return false;
    });

    const app = await buildApp(PROVIDER_USER);

    const getRes = await app.inject({ method: 'GET', url: '/999' });
    expect(getRes.statusCode).toBe(403);

    const augRes = await app.inject({ method: 'POST', url: '/999/augment', payload: {} });
    expect(augRes.statusCode).toBe(403);

    const subRes = await app.inject({
      method: 'POST',
      url: '/999/submit-fhir',
      payload: {
        executive_synthesis: 'Out-of-panel attempt.',
        curated_actions: [],
        attested: true,
        attestation_statement: 'Reviewed.',
      },
    });
    expect(subRes.statusCode).toBe(403);

    const bundleRes = await app.inject({
      method: 'GET',
      url: '/999/submissions/11111111-2222-4333-8444-555555555555/bundle',
    });
    expect(bundleRes.statusCode).toBe(403);

    const finRes = await app.inject({
      method: 'POST',
      url: '/999/finalize',
      payload: { ap: [{ icd10_code: 'I10', plan: 'Continue' }] },
    });
    expect(finRes.statusCode).toBe(403);

    expect(mockRequirePatientAccess).toHaveBeenCalledTimes(5);
    expect(mockAssemble).not.toHaveBeenCalled();
    expect(mockAugment).not.toHaveBeenCalled();
    expect(mockSubmitFhir).not.toHaveBeenCalled();
    expect(mockGetArtifact).not.toHaveBeenCalled();
    expect(mockFinalize).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
    await app.close();
  });

  it('amends a finalized submission with explicit clinician attestation and PHI-safe audit', async () => {
    const subId = '11111111-2222-4333-8444-555555555555';
    mockAmendSubmission.mockResolvedValue({
      submissionId: subId,
      noteId: '22222222-2222-4333-8444-555555555555',
      patientId: 42,
      targetVendor: 'medgnosis_ehr',
      targetName: 'Medgnosis FHIR R4 Repository',
      submissionMode: 'local_fhir_repository',
      deliveryStatus: 'amended',
      loincCode: '51847-2',
      loincDisplay: 'Evaluation + Plan note',
      docStatus: 'amended',
      aiAugmented: false,
      aiModel: null,
      aiSecurityTag: null,
      layer4Status: 'passed',
      acceptedActionsCount: 2,
      deferredActionsCount: 0,
      declinedActionsCount: 0,
      codedDiagnosesCount: 2,
      externalDocumentRefId: null,
      externalBundleId: null,
      fhirResourceSummary: [],
      attestedBy: 'Dr. Provider',
      attestedAt: '2026-12-22T09:00:00Z',
      submittedAt: '2026-12-22T09:00:00Z',
      amendedAt: '2026-12-22T10:00:00Z',
      amendedBy: 'provider@example.test',
      amendmentReason: 'Corrected potassium value from repeat BMP',
      amendmentAddendum: 'Repeat serum K+ 4.4 mEq/L on 2026-12-22.',
    });
    const app = await buildApp(PROVIDER_USER);

    const badRes = await app.inject({
      method: 'POST',
      url: `/42/submissions/${subId}/amend`,
      payload: { reason: 'Corrected lab', attested: false },
    });
    expect(badRes.statusCode).toBe(400);

    const okRes = await app.inject({
      method: 'POST',
      url: `/42/submissions/${subId}/amend`,
      payload: {
        reason: 'Corrected potassium value from repeat BMP',
        addendum: 'Repeat serum K+ 4.4 mEq/L on 2026-12-22.',
        attested: true,
      },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json().data.deliveryStatus).toBe('amended');
    expect(okRes.json().data.docStatus).toBe('amended');
    expect(mockAuditLog).toHaveBeenCalledWith(
      'supernote_fhir_amend',
      'supernote',
      subId,
      expect.objectContaining({
        patient_bound: true,
        attested: true,
        delivery_status: 'amended',
        doc_status: 'amended',
        has_addendum: true,
      }),
    );
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('potassium');
    expect(JSON.stringify(mockAuditLog.mock.calls)).not.toContain('4.4 mEq/L');
    await app.close();
  });

  it('soft-deletes an unfinalized SuperNote draft for an authorized clinician', async () => {
    const noteId = '33333333-2222-4333-8444-555555555555';
    mockDeleteDraft.mockResolvedValue({ deleted: true, noteId });
    const app = await buildApp(PROVIDER_USER);

    const res = await app.inject({
      method: 'DELETE',
      url: `/42/drafts/${noteId}`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({ deleted: true, noteId });
    expect(mockAuditLog).toHaveBeenCalledWith(
      'supernote_draft_delete',
      'supernote',
      noteId,
      expect.objectContaining({ patient_bound: true, deleted: true }),
    );
    await app.close();
  });
});
