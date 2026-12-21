// =============================================================================
// Medgnosis API — AI-Augmented SuperNote FHIR R4 Augmentation Builder
// Produces standards-conformant FHIR R4 (4.0.1) + US Core 7.0.0 + CPG-on-FHIR
// + HL7 AI Transparency on FHIR (AIAST) payloads for EHR write-back:
//   1. US Core DocumentReference (vendor-adapted for Epic, Oracle Health, HAPI)
//   2. Full FHIR R4 Clinical Augmentation Transaction Bundle:
//      DocumentReference + Composition + GuidanceResponse + RequestGroup
//      + CarePlan (intent=proposal) + Condition (accepted unlisted)
//      + DetectedIssue (safety mitigations) + Provenance (AI + Clinician verifier)
// =============================================================================

import { Buffer } from 'node:buffer';
import type {
  SuperNoteCuratedActionInput,
  SuperNoteDocStatus,
  SuperNoteFhirResourceSummaryItem,
  SuperNoteLoincCode,
  SuperNoteSubmissionMode,
} from '@medgnosis/shared';
import {
  CONDITION_CATEGORY_SYSTEM,
  CONDITION_VER_STATUS_SYSTEM,
  HL7_AI_TRANSPARENCY,
  US_CORE,
  US_CORE_DOC_CATEGORY,
} from './profiles.js';

export const SUPERNOTE_LOINC_TYPES: Record<
  SuperNoteLoincCode,
  { code: SuperNoteLoincCode; display: string; description: string }
> = {
  '51847-2': {
    code: '51847-2',
    display: 'Evaluation + Plan note',
    description: 'APSO+EBM Clinical Decision Synthesis (recommended default)',
  },
  '11506-3': {
    code: '11506-3',
    display: 'Progress note',
    description: 'Outpatient / longitudinal clinical progress synthesis',
  },
  '11488-4': {
    code: '11488-4',
    display: 'Consult note',
    description: 'Specialist or multi-condition CDS consultation synthesis',
  },
  '18776-5': {
    code: '18776-5',
    display: 'Plan of care note',
    description: 'Structured longitudinal EBM care plan & gap-closure summary',
  },
};

export interface VendorWritePolicy {
  vendor: 'epic' | 'oracle_cerner' | 'hapi' | 'smart_generic' | 'medgnosis_ehr';
  contentType: 'text/plain' | 'text/html';
  allowedDocStatuses: SuperNoteDocStatus[];
  supportedModes: SuperNoteSubmissionMode[];
  strictLoincOnly: boolean;
  requirePeriodEnd: boolean;
  notes: string;
}

export function resolveVendorWritePolicy(vendorRaw: string): VendorWritePolicy {
  const vendor = vendorRaw.toLowerCase();
  if (vendor === 'epic') {
    return {
      vendor: 'epic',
      contentType: 'text/plain',
      allowedDocStatuses: ['preliminary', 'final'],
      supportedModes: ['document_reference', 'fhir_transaction_bundle'],
      strictLoincOnly: true,
      requirePeriodEnd: true,
      notes:
        'Epic DocumentReference.Create accepts text/plain with US Core LOINC note type and active Encounter context.',
    };
  }
  if (vendor === 'oracle_cerner') {
    return {
      vendor: 'oracle_cerner',
      contentType: 'text/plain',
      allowedDocStatuses: ['final'],
      supportedModes: ['document_reference', 'fhir_transaction_bundle'],
      strictLoincOnly: true,
      requirePeriodEnd: true,
      notes:
        'Oracle Health Millennium user-context write-back requires docStatus=final, LOINC-only coding (never mixed with Code Set 72), and full ISO timestamps including context.period.end.',
    };
  }
  if (vendor === 'hapi') {
    return {
      vendor: 'hapi',
      contentType: 'text/plain',
      allowedDocStatuses: ['preliminary', 'final'],
      supportedModes: ['fhir_transaction_bundle', 'document_reference'],
      strictLoincOnly: true,
      requirePeriodEnd: true,
      notes:
        'HAPI FHIR R4 supports full Transaction Bundle commit (DocumentReference, Composition, GuidanceResponse, RequestGroup, CarePlan, Condition, DetectedIssue, Provenance).',
    };
  }
  if (vendor === 'smart_generic') {
    return {
      vendor: 'smart_generic',
      contentType: 'text/plain',
      allowedDocStatuses: ['preliminary', 'final'],
      supportedModes: ['fhir_transaction_bundle', 'document_reference'],
      strictLoincOnly: true,
      requirePeriodEnd: true,
      notes:
        'SMART on FHIR R4 server using US Core 7.0.0 DocumentReference and CPG-on-FHIR Transaction Bundle.',
    };
  }
  return {
    vendor: 'medgnosis_ehr',
    contentType: 'text/plain',
    allowedDocStatuses: ['preliminary', 'final'],
    supportedModes: ['fhir_transaction_bundle', 'document_reference'],
    strictLoincOnly: true,
    requirePeriodEnd: true,
    notes:
      'Medgnosis internal FHIR R4 Legal Health Record repository — stores complete US Core 7.0.0 DocumentReference + CPG-on-FHIR Augmentation Bundle.',
  };
}

export interface SuperNoteFhirBuildInput {
  submissionId: string;
  noteId: string;
  patientId: number;
  fhirPatientId: string;
  patientName: string;
  patientMrn: string;
  patientAgeSex: string;
  ckmStage?: string | null;
  leverageScore?: number | null;
  prevent10YrPct?: number | null;
  kdigoCode?: string | null;
  bpDisplay?: string | null;
  egfrDisplay?: string | null;
  authorUserId: string;
  authorName: string;
  encounterRef?: string | null;
  targetVendor: string;
  loincCode: SuperNoteLoincCode;
  docStatus: SuperNoteDocStatus;
  chiefComplaint?: string | null;
  executiveSynthesis: string;
  curatedActions: SuperNoteCuratedActionInput[];
  apEntries: Array<{ icd10_code: string; diagnosis_name?: string; plan: string }>;
  labSummaryLines: string[];
  patientAvs?: string | null;
  includePatientAvs: boolean;
  aiAugmented: boolean;
  aiModel?: string | null;
  layer4ChecksRun: number;
  layer4Status: string;
  attestationStatement: string;
  attestedAtIso: string;
}

export interface SuperNoteFhirBuildOutput {
  effectiveDocStatus: SuperNoteDocStatus;
  loincCode: SuperNoteLoincCode;
  loincDisplay: string;
  plainTextNote: string;
  documentReference: Record<string, unknown>;
  transactionBundle: Record<string, unknown>;
  resourceSummary: SuperNoteFhirResourceSummaryItem[];
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function narrativeDiv(title: string, lines: string[]): { status: 'generated'; div: string } {
  const safeLines = lines.length > 0 ? lines : ['None recorded.'];
  const items = safeLines.map((l) => `<p>${escapeXml(l)}</p>`).join('');
  return {
    status: 'generated',
    div: `<div xmlns="http://www.w3.org/1999/xhtml"><h3>${escapeXml(title)}</h3>${items}</div>`,
  };
}

/**
 * Renders the clinician-readable APSO+EBM clinical synthesis document for EHR
 * chart viewers (Epic DocumentReference.Create text/plain, Oracle Health, HAPI).
 */
export function renderSuperNotePlainText(
  input: SuperNoteFhirBuildInput,
  effectiveDocStatus: SuperNoteDocStatus,
): string {
  const loinc = SUPERNOTE_LOINC_TYPES[input.loincCode];
  const accepted = input.curatedActions.filter((a) => a.disposition === 'accept');
  const deferred = input.curatedActions.filter((a) => a.disposition === 'defer');
  const declined = input.curatedActions.filter((a) => a.disposition === 'decline');
  const safetyActions = input.curatedActions.filter((a) => a.domain === 'safety_reconciliation');

  const lines: string[] = [
    `MEDGNOSIS CLINICAL DECISION SYNTHESIS — ${loinc.display.toUpperCase()} (LOINC ${loinc.code})`,
    '================================================================================',
    `Patient: ${input.patientName} (${input.patientAgeSex}) | MRN: ${input.patientMrn}`,
    `Document Status: ${effectiveDocStatus.toUpperCase()} | Attested: ${input.attestedAtIso}`,
    `Author / Verifier: ${input.authorName}`,
    input.chiefComplaint ? `Visit Focus: ${input.chiefComplaint}` : null,
    `Provenance: ${
      input.aiAugmented
        ? `AI-Augmented Clinical Synthesis [HL7 AIAST · ${input.aiModel ?? 'MedGemma'}] — Layer 4 Deterministic Core Verified (${input.layer4ChecksRun} checks) & Clinician Attested`
        : `Deterministic Layer 2/4 Clinical Core Synthesis (${input.layer4ChecksRun} checks) — Clinician Attested`
    }`,
    '',
    '1. EXECUTIVE CLINICAL SYNTHESIS (APSO-FIRST)',
    '--------------------------------------------------------------------------------',
    input.executiveSynthesis.trim(),
  ].filter((x): x is string => x !== null);

  const metrics: string[] = [];
  if (input.ckmStage) metrics.push(`CKM Stage: ${input.ckmStage}`);
  if (input.leverageScore != null) metrics.push(`Clinical Leverage: ${input.leverageScore}/100`);
  if (input.prevent10YrPct != null) metrics.push(`10Y AHA PREVENT CVD: ${input.prevent10YrPct}%`);
  if (input.kdigoCode) metrics.push(`KDIGO: ${input.kdigoCode}`);
  if (input.bpDisplay) metrics.push(`BP: ${input.bpDisplay}`);
  if (input.egfrDisplay) metrics.push(`eGFR: ${input.egfrDisplay}`);
  if (metrics.length > 0) {
    lines.push('', `Clinical Indices: ${metrics.join(' | ')}`);
  }

  if (safetyActions.length > 0) {
    lines.push(
      '',
      '2. MEDICATION & ORGAN SAFETY RECONCILIATION (LAYER 4 VERIFIED)',
      '--------------------------------------------------------------------------------',
    );
    for (const s of safetyActions) {
      const disp = s.disposition.toUpperCase();
      const detail =
        s.disposition === 'accept'
          ? s.planText?.trim() || s.recommendedOrder || 'Accepted for safety mitigation'
          : `Override/Disposition: ${s.overrideReason ?? disp}${s.overrideNote ? ` — ${s.overrideNote}` : ''}`;
      lines.push(
        `- [${disp}] ${s.title}${s.authority ? ` (${s.authority}${s.evidenceGrade ? ` ${s.evidenceGrade}` : ''})` : ''}`,
      );
      lines.push(`    Action/Rationale: ${detail}`);
    }
  }

  lines.push(
    '',
    '3. EVIDENCE-BASED RECOMMENDED ACTIONS — CLINICIAN CURATED',
    '--------------------------------------------------------------------------------',
  );
  if (accepted.length > 0) {
    lines.push(`Accepted Actions (${accepted.length}):`);
    for (const a of accepted) {
      const codes = [a.icd10Code, a.hccTag].filter(Boolean).join(' · ');
      const evidence = [a.authority, a.evidenceGrade].filter(Boolean).join(' ');
      lines.push(
        `  [ACCEPT] ${a.title}${codes ? ` [${codes}]` : ''}${evidence ? ` — Evidence: ${evidence}` : ''}`,
      );
      lines.push(
        `    Plan: ${a.planText?.trim() || a.recommendedOrder || 'Proceed per EBM guideline'}${
          a.ownerRole ? ` (Owner: ${a.ownerRole})` : ''
        }`,
      );
    }
  } else {
    lines.push('Accepted Actions: None.');
  }

  if (deferred.length > 0) {
    lines.push('', `Deferred Actions (${deferred.length}):`);
    for (const d of deferred) {
      lines.push(
        `  [DEFER] ${d.title} — Reason: ${d.overrideReason ?? 'deferred_next_visit'}${
          d.overrideNote ? ` (${d.overrideNote})` : ''
        }`,
      );
    }
  }

  if (declined.length > 0) {
    lines.push('', `Declined Actions (${declined.length}):`);
    for (const d of declined) {
      lines.push(
        `  [DECLINE] ${d.title} — Override Reason: ${d.overrideReason ?? 'clinician_judgment'}${
          d.overrideNote ? ` (${d.overrideNote})` : ''
        }`,
      );
    }
  }

  if (input.apEntries.length > 0) {
    lines.push(
      '',
      '4. RECONCILED PROBLEM-ORIENTED ASSESSMENT & CODING',
      '--------------------------------------------------------------------------------',
    );
    for (const entry of input.apEntries) {
      lines.push(
        `- ${entry.diagnosis_name ?? entry.icd10_code} (${entry.icd10_code}): ${entry.plan.trim()}`,
      );
    }
  }

  if (input.labSummaryLines.length > 0) {
    lines.push(
      '',
      '5. LONGITUDINAL OBJECTIVE PROOF',
      '--------------------------------------------------------------------------------',
      ...input.labSummaryLines.map((l) => `- ${l}`),
    );
  }

  if (input.includePatientAvs && input.patientAvs?.trim()) {
    lines.push(
      '',
      '6. PATIENT AFTER-VISIT SUMMARY (AVS)',
      '--------------------------------------------------------------------------------',
      input.patientAvs.trim(),
    );
  }

  lines.push(
    '',
    '7. CLINICIAN ATTESTATION & REGULATORY GOVERNANCE',
    '--------------------------------------------------------------------------------',
    `Attestation: ${input.attestationStatement.trim()}`,
    `Signed / Verified By: ${input.authorName} at ${input.attestedAtIso}`,
    `Regulatory Posture: FDA §3060 Non-Device CDS (Criterion 4 Basis Exposed) | ONC HTI-1 45 CFR 170.315(b)(11) DSI Transparency`,
    `Submission Reference: urn:medgnosis:supernote:${input.submissionId}`,
  );

  return lines.join('\n');
}

/**
 * Builds a US Core 7.0.0 conforming DocumentReference AND a full FHIR R4 4.0.1
 * clinical augmentation Transaction Bundle for EHR submission.
 */
export function buildSuperNoteFhirPackage(
  input: SuperNoteFhirBuildInput,
): SuperNoteFhirBuildOutput {
  const policy = resolveVendorWritePolicy(input.targetVendor);
  const loinc = SUPERNOTE_LOINC_TYPES[input.loincCode];
  const effectiveDocStatus: SuperNoteDocStatus = policy.allowedDocStatuses.includes(input.docStatus)
    ? input.docStatus
    : 'final';

  const plainTextNote = renderSuperNotePlainText(input, effectiveDocStatus);
  const base64Data = Buffer.from(plainTextNote, 'utf8').toString('base64');

  const patientRef = input.fhirPatientId.startsWith('Patient/')
    ? input.fhirPatientId
    : `Patient/${input.fhirPatientId}`;
  const practitionerRef = `Practitioner/medgnosis-user-${input.authorUserId}`;
  const coreDeviceRef = 'Device/medgnosis-deterministic-core';
  const aiDeviceRef = 'Device/medgnosis-ai-synthesis';

  const aiSecurityMeta = input.aiAugmented
    ? [
        {
          system: HL7_AI_TRANSPARENCY.securitySystem,
          code: HL7_AI_TRANSPARENCY.aiAssertedCode,
          display: HL7_AI_TRANSPARENCY.aiAssertedDisplay,
        },
      ]
    : undefined;

  const docRefId = `supernote-doc-${input.submissionId}`;
  const compId = `supernote-comp-${input.submissionId}`;
  const guidanceId = `supernote-guidance-${input.submissionId}`;
  const reqGroupId = `supernote-reqgroup-${input.submissionId}`;
  const carePlanId = `supernote-careplan-${input.submissionId}`;
  const provenanceId = `supernote-prov-${input.submissionId}`;

  // 1. US Core 7.0.0 DocumentReference (vendor-adapted for Epic, Oracle Health, HAPI)
  const documentReference: Record<string, unknown> = {
    resourceType: 'DocumentReference',
    id: docRefId,
    meta: {
      profile: [US_CORE.documentReference],
      ...(aiSecurityMeta ? { security: aiSecurityMeta } : {}),
    },
    identifier: [
      {
        system: 'urn:medgnosis:supernote:submission',
        value: input.submissionId,
      },
    ],
    status: 'current',
    docStatus: effectiveDocStatus,
    // Strict LOINC-only coding satisfies both US Core 7.0.0 and Oracle Health mutual-exclusivity rule
    type: {
      coding: [
        {
          system: 'http://loinc.org',
          code: loinc.code,
          display: loinc.display,
        },
      ],
      text: `Medgnosis EBM Clinical Synthesis — ${loinc.display}`,
    },
    category: [
      {
        coding: [
          {
            system: US_CORE_DOC_CATEGORY.system,
            code: US_CORE_DOC_CATEGORY.clinicalNoteCode,
            display: US_CORE_DOC_CATEGORY.clinicalNoteDisplay,
          },
        ],
        text: 'Clinical Note',
      },
    ],
    subject: {
      reference: patientRef,
      display: input.patientName,
    },
    date: input.attestedAtIso,
    author: [
      {
        reference: practitionerRef,
        display: input.authorName,
      },
    ],
    ...(effectiveDocStatus === 'final'
      ? {
          authenticator: {
            reference: practitionerRef,
            display: input.authorName,
          },
        }
      : {}),
    description:
      input.chiefComplaint?.trim() ||
      `AI-Augmented EBM Clinical Decision Synthesis (${loinc.display})`,
    content: [
      {
        attachment: {
          contentType: policy.contentType,
          language: 'en-US',
          data: base64Data,
          title: `Medgnosis SuperNote — ${loinc.display}`,
          creation: input.attestedAtIso,
        },
      },
    ],
    context: {
      ...(input.encounterRef
        ? {
            encounter: [
              {
                reference: input.encounterRef.startsWith('Encounter/')
                  ? input.encounterRef
                  : `Encounter/${input.encounterRef}`,
              },
            ],
          }
        : {}),
      period: {
        start: input.attestedAtIso,
        end: input.attestedAtIso,
      },
    },
  };

  // 2. US Core 7.0.0 Conditions (for clinician-accepted unlisted diagnosis de-obfuscations)
  const conditionRefByActionId = new Map<string, string>();
  const acceptedConditions = input.curatedActions
    .filter((a) => a.domain === 'diagnosis_deobfuscation' && a.disposition === 'accept' && a.icd10Code)
    .map((a, idx) => {
      const condId = `supernote-cond-${input.submissionId}-${idx + 1}`;
      conditionRefByActionId.set(a.actionId, `Condition/${condId}`);
      const codings: Array<{ system: string; code: string; display: string }> = [
        {
          system: 'http://hl7.org/fhir/sid/icd-10-cm',
          code: a.icd10Code!,
          display: a.diagnosisName ?? a.title,
        },
      ];
      if (a.snomedCode) {
        codings.push({
          system: 'http://snomed.info/sct',
          code: a.snomedCode,
          display: a.diagnosisName ?? a.title,
        });
      }
      return {
        resourceType: 'Condition',
        id: condId,
        meta: {
          profile: [US_CORE.conditionProblems],
        },
        clinicalStatus: {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
              code: 'active',
              display: 'Active',
            },
          ],
        },
        verificationStatus: {
          coding: [
            {
              system: CONDITION_VER_STATUS_SYSTEM,
              code: 'confirmed',
              display: 'Confirmed',
            },
          ],
        },
        category: [
          {
            coding: [
              {
                system: CONDITION_CATEGORY_SYSTEM,
                code: 'problem-list-item',
                display: 'Problem List Item',
              },
            ],
          },
        ],
        code: {
          coding: codings,
          text: a.diagnosisName ?? a.title,
        },
        subject: {
          reference: patientRef,
          display: input.patientName,
        },
        recordedDate: input.attestedAtIso,
        recorder: {
          reference: practitionerRef,
          display: input.authorName,
        },
        note: [
          {
            text: `Reconciled via Medgnosis AI-Augmented SuperNote.${
              a.authority ? ` Basis: ${a.authority}.` : ''
            }`,
          },
        ],
      };
    });

  // 3. FHIR R4 DetectedIssues (safety hazards & clinician mitigation / override records)
  const detectedIssueRefByActionId = new Map<string, string>();
  const detectedIssues = input.curatedActions
    .filter((a) => a.domain === 'safety_reconciliation')
    .map((s, idx) => {
      const issueId = `supernote-issue-${input.submissionId}-${idx + 1}`;
      detectedIssueRefByActionId.set(s.actionId, `DetectedIssue/${issueId}`);
      return {
        resourceType: 'DetectedIssue',
        id: issueId,
        status: 'final',
        severity: s.priority === 'critical' ? 'high' : 'moderate',
        code: {
          text: s.title,
        },
        patient: {
          reference: patientRef,
          display: input.patientName,
        },
        identifiedDateTime: input.attestedAtIso,
        author: {
          reference: coreDeviceRef,
          display: 'Medgnosis Layer 4 Safety Gate',
        },
        detail: `${s.title}${s.recommendedOrder ? ` — ${s.recommendedOrder}` : ''}`,
        mitigation: [
          {
            action: {
              text:
                s.disposition === 'accept'
                  ? s.planText?.trim() || 'Clinician accepted safety reconciliation plan'
                  : `Clinician ${s.disposition}: ${s.overrideReason ?? 'clinical_judgment'}${
                      s.overrideNote ? ` — ${s.overrideNote}` : ''
                    }`,
            },
            date: input.attestedAtIso,
            author: {
              reference: practitionerRef,
              display: input.authorName,
            },
          },
        ],
      };
    });

  // 4. FHIR R4 RequestGroup (CPG-on-FHIR ordered recommended actions — ALWAYS intent=proposal;
  //    each leaf action links its concrete resource to satisfy FHIR R4 rqg-1 invariant)
  const requestGroupActions = input.curatedActions.map((a, idx) => {
    const linkedResourceRef =
      detectedIssueRefByActionId.get(a.actionId) ??
      conditionRefByActionId.get(a.actionId) ??
      `CarePlan/${carePlanId}`;
    return {
      prefix: `${idx + 1}`,
      title: a.title,
      description: `[${a.disposition.toUpperCase()}] ${
        a.planText?.trim() || a.recommendedOrder || a.title
      }${a.overrideReason ? ` (Override: ${a.overrideReason})` : ''}`,
      priority:
        a.priority === 'critical'
          ? 'stat'
          : a.priority === 'high'
            ? 'urgent'
            : a.priority === 'moderate'
              ? 'asap'
              : 'routine',
      ...(a.icd10Code
        ? {
            code: [
              {
                coding: [
                  {
                    system: 'http://hl7.org/fhir/sid/icd-10-cm',
                    code: a.icd10Code,
                    display: a.diagnosisName ?? a.title,
                  },
                ],
                text: a.title,
              },
            ],
          }
        : {}),
      ...(a.authority
        ? {
            documentation: [
              {
                type: 'justification',
                label: [a.authority, a.evidenceGrade].filter(Boolean).join(' · '),
                display: `${a.authority}${a.evidenceGrade ? ` (${a.evidenceGrade})` : ''}`,
              },
            ],
          }
        : {}),
      resource: {
        reference: linkedResourceRef,
      },
    };
  });

  const requestGroup: Record<string, unknown> = {
    resourceType: 'RequestGroup',
    id: reqGroupId,
    identifier: [
      {
        system: 'urn:medgnosis:supernote:requestgroup',
        value: input.submissionId,
      },
    ],
    status: 'active',
    intent: 'proposal',
    priority: input.curatedActions.some((a) => a.priority === 'critical') ? 'urgent' : 'routine',
    subject: {
      reference: patientRef,
      display: input.patientName,
    },
    authoredOn: input.attestedAtIso,
    author: {
      reference: practitionerRef,
      display: input.authorName,
    },
    action: requestGroupActions,
  };

  // 5. FHIR R4 GuidanceResponse (CDS Clinical Reasoning evaluation envelope)
  const guidanceResponse: Record<string, unknown> = {
    resourceType: 'GuidanceResponse',
    id: guidanceId,
    moduleUri: 'urn:medgnosis:cpg:ebm-supernote-synthesis:v1',
    status: 'success',
    subject: {
      reference: patientRef,
      display: input.patientName,
    },
    occurrenceDateTime: input.attestedAtIso,
    performer: {
      reference: coreDeviceRef,
      display: 'Medgnosis Layer 2/4 Deterministic Clinical Core',
    },
    reasonCode: [
      {
        text:
          input.chiefComplaint?.trim() ||
          'Evidence-Based Clinical Decision Synthesis & Record Augmentation',
      },
    ],
    note: [
      {
        text: `Layer 4 Verification: ${input.layer4Status} (${input.layer4ChecksRun} deterministic safety/numeric checks). FDA §3060 Non-Device CDS Criterion 4 compliant.`,
      },
    ],
    result: {
      reference: `RequestGroup/${reqGroupId}`,
    },
  };

  // 6. US Core 7.0.0 CarePlan (clinician-accepted longitudinal EBM actions)
  const acceptedActions = input.curatedActions.filter((a) => a.disposition === 'accept');
  const carePlan: Record<string, unknown> = {
    resourceType: 'CarePlan',
    id: carePlanId,
    meta: {
      profile: [US_CORE.carePlan],
      ...(aiSecurityMeta ? { security: aiSecurityMeta } : {}),
    },
    text: narrativeDiv(
      'EBM Clinical Decision Synthesis Care Plan',
      acceptedActions.length > 0
        ? acceptedActions.map(
            (a) =>
              `${a.title}: ${a.planText?.trim() || a.recommendedOrder || 'Accepted per guideline'}`,
          )
        : ['Continue longitudinal clinical monitoring and surveillance.'],
    ),
    status: 'active',
    intent: 'proposal',
    category: [
      {
        coding: [
          {
            system: 'http://hl7.org/fhir/us/core/CodeSystem/careplan-category',
            code: 'assess-plan',
            display: 'Assessment and Plan of Treatment',
          },
        ],
        text: 'Assessment and Plan of Treatment',
      },
    ],
    title: `Medgnosis EBM Care Plan — ${input.patientName}`,
    description: input.executiveSynthesis.slice(0, 1000),
    subject: {
      reference: patientRef,
      display: input.patientName,
    },
    period: {
      start: input.attestedAtIso,
    },
    created: input.attestedAtIso,
    author: {
      reference: practitionerRef,
      display: input.authorName,
    },
    activity: acceptedActions.map((a) => ({
      detail: {
        status: 'not-started',
        description: `${a.title}${a.recommendedOrder ? ` — ${a.recommendedOrder}` : ''}${
          a.planText?.trim() ? ` | Plan: ${a.planText.trim()}` : ''
        }`,
        ...(a.authority
          ? {
              reasonCode: [
                {
                  text: `${a.authority}${a.evidenceGrade ? ` ${a.evidenceGrade}` : ''}`,
                },
              ],
            }
          : {}),
      },
    })),
  };

  // 7. FHIR R4 Composition (structured APSO+EBM clinical synthesis document)
  const compositionSections: Array<Record<string, unknown>> = [
    {
      title: 'Executive Clinical Synthesis',
      code: {
        coding: [{ system: 'http://loinc.org', code: '51847-2', display: 'Evaluation + Plan note' }],
      },
      text: narrativeDiv('Executive Clinical Synthesis', [input.executiveSynthesis]),
    },
    {
      title: 'Evidence-Based Recommended Actions',
      code: {
        coding: [{ system: 'http://loinc.org', code: '18776-5', display: 'Plan of care note' }],
      },
      text: narrativeDiv(
        'Evidence-Based Recommended Actions',
        input.curatedActions.map(
          (a) => `[${a.disposition.toUpperCase()}] ${a.title}: ${a.planText?.trim() || a.recommendedOrder || 'Documented'}`,
        ),
      ),
      entry: [{ reference: `CarePlan/${carePlanId}` }, { reference: `GuidanceResponse/${guidanceId}` }],
    },
  ];
  if (detectedIssues.length > 0) {
    compositionSections.push({
      title: 'Medication & Organ Safety Reconciliation',
      code: {
        coding: [{ system: 'http://loinc.org', code: '10160-0', display: 'History of Medication use Narrative' }],
      },
      text: narrativeDiv(
        'Medication & Organ Safety Reconciliation',
        detectedIssues.map((d) => String(d.detail)),
      ),
      entry: detectedIssues.map((d) => ({ reference: `DetectedIssue/${d.id}` })),
    });
  }
  if (acceptedConditions.length > 0 || input.apEntries.length > 0) {
    compositionSections.push({
      title: 'Reconciled Problem List & Coding',
      code: {
        coding: [{ system: 'http://loinc.org', code: '11450-4', display: 'Problem list - Reported' }],
      },
      text: narrativeDiv(
        'Reconciled Problem List & Coding',
        input.apEntries.map((e) => `${e.diagnosis_name ?? e.icd10_code} (${e.icd10_code}): ${e.plan}`),
      ),
      ...(acceptedConditions.length > 0
        ? { entry: acceptedConditions.map((c) => ({ reference: `Condition/${c.id}` })) }
        : {}),
    });
  }
  if (input.labSummaryLines.length > 0) {
    compositionSections.push({
      title: 'Longitudinal Objective Proof',
      code: {
        coding: [{ system: 'http://loinc.org', code: '30954-2', display: 'Relevant diagnostic tests/laboratory data Narrative' }],
      },
      text: narrativeDiv('Longitudinal Objective Proof', input.labSummaryLines),
    });
  }
  if (input.includePatientAvs && input.patientAvs?.trim()) {
    compositionSections.push({
      title: 'Patient After-Visit Summary',
      code: {
        coding: [{ system: 'http://loinc.org', code: '69730-0', display: 'Instructions' }],
      },
      text: narrativeDiv('Patient After-Visit Summary', [input.patientAvs.trim()]),
    });
  }

  const composition: Record<string, unknown> = {
    resourceType: 'Composition',
    id: compId,
    meta: {
      ...(aiSecurityMeta ? { security: aiSecurityMeta } : {}),
    },
    status: effectiveDocStatus,
    type: {
      coding: [
        {
          system: 'http://loinc.org',
          code: loinc.code,
          display: loinc.display,
        },
      ],
      text: `Medgnosis EBM Clinical Synthesis — ${loinc.display}`,
    },
    subject: {
      reference: patientRef,
      display: input.patientName,
    },
    date: input.attestedAtIso,
    author: [
      {
        reference: practitionerRef,
        display: input.authorName,
      },
    ],
    title: `Medgnosis AI-Augmented SuperNote — ${input.patientName}`,
    attester: [
      {
        mode: 'legal',
        time: input.attestedAtIso,
        party: {
          reference: practitionerRef,
          display: input.authorName,
        },
      },
    ],
    section: compositionSections,
  };

  // 8. US Core 7.0.0 Provenance (+ HL7 AI Transparency agents & human verifier)
  const provenanceTargets = [
    { reference: `DocumentReference/${docRefId}` },
    { reference: `Composition/${compId}` },
    { reference: `GuidanceResponse/${guidanceId}` },
    { reference: `CarePlan/${carePlanId}` },
    ...acceptedConditions.map((c) => ({ reference: `Condition/${c.id}` })),
    ...detectedIssues.map((d) => ({ reference: `DetectedIssue/${d.id}` })),
  ];

  const provenanceAgents: Array<Record<string, unknown>> = [
    {
      type: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/provenance-participant-type',
            code: 'assembler',
            display: 'Assembler',
          },
        ],
      },
      who: {
        reference: coreDeviceRef,
        display: 'Medgnosis Layer 2/4 Deterministic Clinical Core',
      },
    },
    {
      type: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/provenance-participant-type',
            code: 'verifier',
            display: 'Verifier',
          },
        ],
      },
      who: {
        reference: practitionerRef,
        display: input.authorName,
      },
    },
  ];

  if (input.aiAugmented) {
    provenanceAgents.splice(1, 0, {
      type: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/provenance-participant-type',
            code: 'author',
            display: 'Author',
          },
        ],
      },
      who: {
        reference: aiDeviceRef,
        display: `AI Clinical Synthesis Model (${input.aiModel ?? 'MedGemma'}) [HL7 AIAST]`,
      },
    });
  }

  const provenance: Record<string, unknown> = {
    resourceType: 'Provenance',
    id: provenanceId,
    meta: {
      profile: [US_CORE.provenance],
    },
    target: provenanceTargets,
    recorded: input.attestedAtIso,
    reason: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason',
            code: 'TREAT',
            display: 'treatment',
          },
        ],
        text: input.attestationStatement,
      },
    ],
    activity: {
      coding: [
        {
          system: 'http://terminology.hl7.org/CodeSystem/v3-DataOperation',
          code: 'CREATE',
          display: 'create',
        },
      ],
    },
    agent: provenanceAgents,
    entity: [
      {
        role: 'source',
        what: {
          reference: patientRef,
          display: `Longitudinal EDW/FHIR Record (${input.patientMrn})`,
        },
      },
      {
        role: 'derivation',
        what: {
          reference: `GuidanceResponse/${guidanceId}`,
          display: 'Medgnosis CPG-on-FHIR EBM Synthesis Evaluation',
        },
      },
    ],
  };

  // Assemble FHIR R4 Transaction Bundle
  const allResources: Array<Record<string, unknown>> = [
    documentReference,
    composition,
    guidanceResponse,
    requestGroup,
    carePlan,
    ...acceptedConditions,
    ...detectedIssues,
    provenance,
  ];

  const transactionBundle: Record<string, unknown> = {
    resourceType: 'Bundle',
    id: `supernote-bundle-${input.submissionId}`,
    meta: {
      lastUpdated: input.attestedAtIso,
      ...(aiSecurityMeta ? { security: aiSecurityMeta } : {}),
    },
    type: 'transaction',
    entry: allResources.map((res) => ({
      fullUrl: `urn:medgnosis:${String(res.resourceType)}:${String(res.id)}`,
      resource: res,
      request: {
        method: 'POST',
        url: String(res.resourceType),
      },
    })),
  };

  // Human-readable semantic resource manifest (for clinician UI — zero raw JSON!)
  const resourceSummary: SuperNoteFhirResourceSummaryItem[] = [
    {
      resourceType: 'DocumentReference',
      count: 1,
      profile: 'US Core 7.0.0 Clinical Note',
      purpose: `${loinc.display} (LOINC ${loinc.code} · ${effectiveDocStatus})`,
      ids: [docRefId],
    },
    {
      resourceType: 'Composition',
      count: 1,
      profile: 'FHIR R4 Clinical Document',
      purpose: `${compositionSections.length} structured APSO+EBM clinical sections`,
      ids: [compId],
    },
    {
      resourceType: 'GuidanceResponse',
      count: 1,
      profile: 'FHIR Clinical Reasoning / CPG-on-FHIR',
      purpose: `CDS evaluation + Layer 4 verification (${input.layer4ChecksRun} checks)`,
      ids: [guidanceId],
    },
    {
      resourceType: 'RequestGroup',
      count: 1,
      profile: 'CPG-on-FHIR 2.0.0 (intent: proposal)',
      purpose: `${requestGroupActions.length} evidence-graded EBM action recommendations`,
      ids: [reqGroupId],
    },
    {
      resourceType: 'CarePlan',
      count: 1,
      profile: 'US Core 7.0.0 / MCC eCarePlan',
      purpose: `${acceptedActions.length} clinician-accepted EBM care activities`,
      ids: [carePlanId],
    },
    ...(acceptedConditions.length > 0
      ? [
          {
            resourceType: 'Condition',
            count: acceptedConditions.length,
            profile: 'US Core 7.0.0 Problem List',
            purpose: `${acceptedConditions.length} reconciled unlisted diagnosis additions (ICD-10)`,
            ids: acceptedConditions.map((c) => String(c.id)),
          },
        ]
      : []),
    ...(detectedIssues.length > 0
      ? [
          {
            resourceType: 'DetectedIssue',
            count: detectedIssues.length,
            profile: 'FHIR R4 Clinical Safety',
            purpose: `${detectedIssues.length} drug-organ safety hazard mitigations`,
            ids: detectedIssues.map((d) => String(d.id)),
          },
        ]
      : []),
    {
      resourceType: 'Provenance',
      count: 1,
      profile: input.aiAugmented
        ? 'US Core 7.0.0 + HL7 AI-Provenance (AIAST)'
        : 'US Core 7.0.0 Provenance',
      purpose: input.aiAugmented
        ? 'Deterministic core + AI author (AIAST) + clinician legal verifier'
        : 'Deterministic core assembler + clinician legal verifier',
      ids: [provenanceId],
    },
  ];

  return {
    effectiveDocStatus,
    loincCode: input.loincCode,
    loincDisplay: loinc.display,
    plainTextNote,
    documentReference,
    transactionBundle,
    resourceSummary,
  };
}
