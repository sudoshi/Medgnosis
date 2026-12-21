import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import {
  buildSuperNoteFhirPackage,
  renderSuperNotePlainText,
  resolveVendorWritePolicy,
  type SuperNoteFhirBuildInput,
} from './superNoteFhirBuilder.js';

function makeInput(overrides: Partial<SuperNoteFhirBuildInput> = {}): SuperNoteFhirBuildInput {
  return {
    submissionId: '11111111-2222-4333-8444-555555555555',
    noteId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    patientId: 42,
    fhirPatientId: '42',
    patientName: 'Marcus Vance',
    patientMrn: 'SYN-AETH-001',
    patientAgeSex: '62M',
    ckmStage: 'CKM Stage 3',
    leverageScore: 91,
    prevent10YrPct: 24.8,
    kdigoCode: 'G3aA2',
    bpDisplay: '148/88 mmHg',
    egfrDisplay: '52 mL/min (-4.1/yr)',
    authorUserId: '99999999-8888-4777-8666-555555555555',
    authorName: 'Dr. Jane Clinician',
    encounterRef: 'Encounter/enc-101',
    targetVendor: 'hapi',
    loincCode: '51847-2',
    docStatus: 'final',
    chiefComplaint: 'CKM Stage 3 & renal protection synthesis',
    executiveSynthesis:
      '62M with CKM Stage 3, declining eGFR (52 mL/min, -4.1/yr), KDIGO G3aA2, and OTC ibuprofen exposure.',
    curatedActions: [
      {
        actionId: 'safety-nsaid',
        domain: 'safety_reconciliation',
        priority: 'critical',
        title: 'Discontinue OTC Ibuprofen (Nephrotoxin + ACEi Triple-Whammy Risk)',
        disposition: 'accept',
        planText: 'Counsel patient to stop OTC ibuprofen immediately; transition to topical diclofenac PRN.',
        recommendedOrder: 'Stop OTC Ibuprofen 400mg TID; recheck BMP in 14 days',
        ownerRole: 'PCP / PharmD',
        authority: 'KDIGO 2024',
        evidenceGrade: 'Grade 1A',
        fhirResourceTarget: 'DetectedIssue',
      },
      {
        actionId: 'dx-ckd3a',
        domain: 'diagnosis_deobfuscation',
        priority: 'high',
        title: 'Add Chronic Kidney Disease Stage 3a (N18.31)',
        disposition: 'accept',
        planText: 'Codify CKD Stage 3a (G3aA2) on problem list and initiate renal protection bundle.',
        icd10Code: 'N18.31',
        snomedCode: '700378005',
        diagnosisName: 'Chronic kidney disease, stage 3a',
        hccTag: 'HCC 329',
        ownerRole: 'PCP',
        authority: 'KDIGO 2024',
        evidenceGrade: 'Grade 1A',
        fhirResourceTarget: 'Condition',
      },
      {
        actionId: 'gdmt-sglt2',
        domain: 'gdmt_therapy',
        priority: 'high',
        title: 'Initiate SGLT2 Inhibitor (Empagliflozin 10 mg daily)',
        disposition: 'accept',
        planText: 'Start empagliflozin 10 mg PO daily; educate on sick-day rules and expected eGFR dip.',
        recommendedOrder: 'Empagliflozin 10 mg PO daily',
        ownerRole: 'PCP',
        authority: 'KDIGO 2024 / ADA 2026',
        evidenceGrade: 'Grade 1A',
        fhirResourceTarget: 'MedicationRequest',
      },
      {
        actionId: 'prev-colon',
        domain: 'preventive_care_gap',
        priority: 'moderate',
        title: 'Colorectal Cancer Screening',
        disposition: 'defer',
        overrideReason: 'deferred_next_visit',
        overrideNote: 'Will order FIT kit at 4-week follow-up after renal stabilization.',
        authority: 'USPSTF 2021',
        evidenceGrade: 'Grade A',
        fhirResourceTarget: 'ServiceRequest',
      },
    ],
    apEntries: [
      {
        icd10_code: 'N18.31',
        diagnosis_name: 'Chronic kidney disease, stage 3a',
        plan: 'Stop OTC ibuprofen, start empagliflozin 10 mg daily, recheck BMP in 2 weeks.',
      },
    ],
    labSummaryLines: ['eGFR: 64 -> 58 -> 52 mL/min', 'UACR: 45 -> 112 mg/g'],
    patientAvs: 'Stop taking over-the-counter ibuprofen to protect your kidneys and start empagliflozin.',
    includePatientAvs: true,
    aiAugmented: true,
    aiModel: 'medgemma2:latest',
    layer4ChecksRun: 14,
    layer4Status: 'passed',
    attestationStatement:
      'I have independently reviewed the underlying clinical data, evidence citations, and recommended actions.',
    attestedAtIso: '2026-12-20T18:55:00.000Z',
    ...overrides,
  };
}

describe('superNoteFhirBuilder', () => {
  it('builds a US Core 7.0.0 DocumentReference with HL7 AIAST security tag when AI-augmented', () => {
    const pkg = buildSuperNoteFhirPackage(makeInput());
    const doc = pkg.documentReference as Record<string, unknown>;
    const meta = doc.meta as { profile: string[]; security?: Array<{ system: string; code: string }> };

    expect(doc.resourceType).toBe('DocumentReference');
    expect(doc.status).toBe('current');
    expect(doc.docStatus).toBe('final');
    expect(meta.profile).toContain(
      'http://hl7.org/fhir/us/core/StructureDefinition/us-core-documentreference',
    );
    expect(meta.security).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          system: 'http://terminology.hl7.org/CodeSystem/v3-ObservationValue',
          code: 'AIAST',
        }),
      ]),
    );

    const content = doc.content as Array<{ attachment: { contentType: string; data: string } }>;
    expect(content[0]?.attachment.contentType).toBe('text/plain');
    const decoded = Buffer.from(content[0]!.attachment.data, 'base64').toString('utf8');
    expect(decoded).toContain('HL7 AIAST');
    expect(decoded).toContain('Discontinue OTC Ibuprofen');
    expect(decoded).toContain('N18.31');
  });

  it('omits HL7 AIAST security tag and AI author agent when purely deterministic', () => {
    const pkg = buildSuperNoteFhirPackage(makeInput({ aiAugmented: false, aiModel: null }));
    const doc = pkg.documentReference as { meta: { security?: unknown } };
    expect(doc.meta.security).toBeUndefined();

    const bundle = pkg.transactionBundle as { entry: Array<{ resource: Record<string, unknown> }> };
    const prov = bundle.entry.find((e) => e.resource.resourceType === 'Provenance')?.resource;
    const agents = prov?.agent as Array<{ type: { coding: Array<{ code: string }> } }>;
    expect(agents.map((a) => a.type.coding[0]?.code)).toEqual(['assembler', 'verifier']);
  });

  it('enforces Oracle Health vendor policy (docStatus=final, strict LOINC-only, period.end)', () => {
    const policy = resolveVendorWritePolicy('oracle_cerner');
    expect(policy.allowedDocStatuses).toEqual(['final']);

    const pkg = buildSuperNoteFhirPackage(
      makeInput({ targetVendor: 'oracle_cerner', docStatus: 'preliminary' }),
    );
    expect(pkg.effectiveDocStatus).toBe('final');
    const doc = pkg.documentReference as {
      docStatus: string;
      type: { coding: Array<{ system: string; code: string }> };
      context: { period: { start: string; end: string } };
    };
    expect(doc.docStatus).toBe('final');
    expect(doc.type.coding).toHaveLength(1);
    expect(doc.type.coding[0]?.system).toBe('http://loinc.org');
    expect(doc.context.period.end).toBe('2026-12-20T18:55:00.000Z');
  });

  it('assembles a complete 8-resource-type FHIR R4 Transaction Bundle with intent=proposal on RequestGroup and CarePlan', () => {
    const pkg = buildSuperNoteFhirPackage(makeInput());
    const bundle = pkg.transactionBundle as {
      resourceType: string;
      type: string;
      entry: Array<{ resource: Record<string, unknown>; request: { method: string; url: string } }>;
    };

    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.type).toBe('transaction');
    const types = bundle.entry.map((e) => e.resource.resourceType);
    expect(types).toEqual([
      'DocumentReference',
      'Composition',
      'GuidanceResponse',
      'RequestGroup',
      'CarePlan',
      'Condition',
      'DetectedIssue',
      'Provenance',
    ]);

    const rg = bundle.entry.find((e) => e.resource.resourceType === 'RequestGroup')?.resource;
    const cp = bundle.entry.find((e) => e.resource.resourceType === 'CarePlan')?.resource;
    // FDA §3060 / clinical safety invariant: never emit autonomous 'order' intent
    expect(rg?.intent).toBe('proposal');
    expect(cp?.intent).toBe('proposal');

    const prov = bundle.entry.find((e) => e.resource.resourceType === 'Provenance')?.resource;
    const agents = prov?.agent as Array<{ type: { coding: Array<{ code: string }> } }>;
    expect(agents.map((a) => a.type.coding[0]?.code)).toEqual(['assembler', 'author', 'verifier']);

    expect(pkg.resourceSummary.map((r) => r.resourceType)).toEqual([
      'DocumentReference',
      'Composition',
      'GuidanceResponse',
      'RequestGroup',
      'CarePlan',
      'Condition',
      'DetectedIssue',
      'Provenance',
    ]);
  });

  it('renders deferred/declined override rationale cleanly in plain-text note', () => {
    const text = renderSuperNotePlainText(makeInput(), 'final');
    expect(text).toContain('[DEFER] Colorectal Cancer Screening');
    expect(text).toContain('deferred_next_visit');
    expect(text).toContain('FDA §3060 Non-Device CDS');
  });
});
