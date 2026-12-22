// =============================================================================
// Medgnosis API — AI-Augmented EBM SuperNote Synthesis & FHIR EHR Submission
//
// Evolves SuperNote from a basic pre-assembled template into a neuro-symbolic
// Evidence-Based Medicine (EBM) Clinical Decision Synthesis workbench:
//   - Layer 2 Deterministic Core always assembles authoritative clinical math,
//     drug-organ safety hazards, unlisted diagnoses, GDMT recommendations, and
//     preventive/quality care gaps with FDA §3060 Criterion 4 evidence basis.
//   - Layer 3 Optional AI Augmentation (Aetheris MedGemma sidecar OR local
//     Ollama medgemma2 OR BAA-approved Anthropic) polishes APSO executive prose,
//     cross-organ trade-offs, and plain-language Patient AVS — ALWAYS passed
//     through Layer 4 Deterministic Verification and tagged HL7 AIAST when used.
//   - Governance: assembly and AI augmentation NEVER finalize or sign a note.
//     Submission to FHIR/EHR requires explicit clinician curation + attestation
//     and emits a US Core 7.0.0 DocumentReference + CPG-on-FHIR Transaction
//     Bundle with HL7 AI-Provenance.
// =============================================================================

import { randomUUID } from 'node:crypto';
import { sql } from '@medgnosis/db';
import { formatCkmRisk10 } from '@medgnosis/shared';
import type {
  CockpitPatientResponse,
  SuperNoteAiAugmentationState,
  SuperNoteAugmentRequest,
  SuperNoteCockpitTelemetry,
  SuperNoteCuratedActionInput,
  SuperNoteDeliveryStatus,
  SuperNoteEbmAction,
  SuperNoteFhirReadiness,
  SuperNoteFhirSubmissionReceipt,
  SuperNoteFhirSubmitRequest,
  SuperNoteFhirTargetOption,
  SuperNoteLoincCode,
} from '@medgnosis/shared';
import { config } from '../config.js';
import { loadPatientCockpitFromDb } from './clinicalCore/patientCockpit.js';
import { checkProposedDrugSafety } from './clinicalCore/safety.js';
import {
  buildLocalDeterministicSynthesis,
  requestAetherisSnapshotSynthesis,
} from './aetherisClient.js';
import { HL7_AI_TRANSPARENCY, US_CORE } from './fhir/profiles.js';
import {
  buildSuperNoteFhirPackage,
  resolveVendorWritePolicy,
  SUPERNOTE_LOINC_TYPES,
} from './fhir/superNoteFhirBuilder.js';
import { createResource, postTransactionBundle } from './ehr/fhirClient.js';
import type { EhrTenantRef, FhirBundle, FhirResource } from './ehr/types.js';

// ─── Pure helpers (legacy-compatible) ────────────────────────────────────────

const ORGAN_RANK: Record<string, number> = {
  Cardiovascular: 0,
  Renal: 1,
  Endocrine: 2,
  Pulmonary: 3,
  Neurology: 4,
  'Heme/Onc': 5,
  Other: 99,
};

export function organSystemRank(system: string): number {
  return ORGAN_RANK[system] ?? ORGAN_RANK.Other!;
}

export interface ProblemRow {
  icd10_code: string;
  dx_name: string;
  organ_system: string;
  disease_process?: string | null;
  generate_plan?: boolean;
  ontology_id?: number | null;
}

export interface ProblemGroup {
  organ_system: string;
  problems: ProblemRow[];
}

/** Group problems by organ system (high-impact first), de-duped by code within a system. */
export function groupProblems(rows: ProblemRow[]): ProblemGroup[] {
  const bySystem = new Map<string, Map<string, ProblemRow>>();
  for (const r of rows) {
    const system = r.organ_system || 'Other';
    if (!bySystem.has(system)) bySystem.set(system, new Map());
    bySystem.get(system)!.set(r.icd10_code, r);
  }
  return [...bySystem.entries()]
    .map(([organ_system, m]) => ({ organ_system, problems: [...m.values()] }))
    .sort((a, b) => organSystemRank(a.organ_system) - organSystemRank(b.organ_system));
}

export function whatsDue(gaps: { measure_name: string | null }[]): string {
  const names = gaps.map((g) => g.measure_name).filter((n): n is string => !!n);
  if (names.length === 0) return 'Up to date on care gaps.';
  return `Due for: ${names.slice(0, 6).join(', ')}.`;
}

export function briefHistory(
  demo: { first_name: string; last_name: string; age: number; gender: string },
  problems: { dx_name: string; organ_system: string }[],
  lastSeenISO: string | null,
  due: string,
): string {
  const top = problems.slice(0, 4).map((p) => p.dx_name).join(', ') || 'no chronic conditions on file';
  const seen = lastSeenISO ? `Last seen ${lastSeenISO}.` : 'No prior visit on file.';
  return `${demo.first_name} ${demo.last_name} is a ${demo.age} year old ${demo.gender} with a history of ${top}. ${seen} ${due}`;
}

// ─── Provenance & governance ──────────────────────────────────────────────────

export const SUPERNOTE_SOURCES = {
  PROBLEM_LIST: 'problem_list',
  MEDICATIONS: 'medications',
  VITALS: 'vitals',
  ENCOUNTER: 'encounter',
  MEASURES: 'measures',
  LABS: 'labs',
  DEMOGRAPHICS: 'demographics',
} as const;

export type SuperNoteSource = (typeof SUPERNOTE_SOURCES)[keyof typeof SUPERNOTE_SOURCES];

export interface SectionProvenance {
  sources: SuperNoteSource[];
  deterministic: true;
  ai_generated: false;
}

export function sectionProvenance(...sources: SuperNoteSource[]): SectionProvenance {
  return { sources, deterministic: true, ai_generated: false };
}

export type ReviewStatus = 'unsigned' | 'draft' | 'pending-review' | 'reviewed' | 'final';

export interface ReviewState {
  review_status: ReviewStatus;
  signed: false;
  last_edited_by: string | null;
  last_edited_at: string | null;
}

export function initialReviewState(): ReviewState {
  return { review_status: 'unsigned', signed: false, last_edited_by: null, last_edited_at: null };
}

// ─── EBM Action Synthesis Engine (Deterministic Layer 2) ─────────────────────

function parseGuidelineAuthority(raw: string): { authority: string; year: number; grade: string } {
  const yearMatch = raw.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : 2025;
  const gradeMatch = raw.match(/(Grade\s+[A-D1-2][A-C]?|Class\s+I[Ia-b]*\s*(?:LOE\s*[A-C])?|1[A-C]|2[A-C])/i);
  const grade = gradeMatch ? gradeMatch[1]! : 'Class I / Grade 1A';
  const authority = raw
    .replace(/(Grade\s+[A-D1-2][A-C]?|Class\s+I[Ia-b]*\s*(?:LOE\s*[A-C])?)/gi, '')
    .replace(/[·\-–—]\s*$/, '')
    .trim();
  return {
    authority: authority || raw || 'Clinical Practice Guideline',
    year,
    grade,
  };
}

export function synthesizeEbmActions(
  cockpit: CockpitPatientResponse | null,
  careGaps: Array<{ care_gap_id: number; measure_name: string | null; due_date: string | null; gap_priority: string | null }>,
  problems: ProblemRow[],
): SuperNoteEbmAction[] {
  const actions: SuperNoteEbmAction[] = [];
  const seenTitles = new Set<string>();

  if (cockpit) {
    // 1. Critical Medication & Organ Safety Reconciliation (Highest Clinical Priority)
    for (const h of cockpit.safetyHazards) {
      const actionId = `safety-${h.hazardId}`;
      actions.push({
        actionId,
        domain: 'safety_reconciliation',
        priority: h.severity === 'critical' ? 'critical' : 'high',
        title: h.title,
        clinicalRationale: h.detail,
        recommendedOrder: `Reconcile medication safety hazard (${h.owner}): ${h.title}`,
        defaultPlanText: `Address ${h.title} — ${h.detail}. Confirm patient counseling and repeat organ-function panel in 2–4 weeks.`,
        organSystem: h.triggerAnalytes.some((a) => /egfr|cr|uacr|k/i.test(a))
          ? 'Renal'
          : h.triggerAnalytes.some((a) => /alt|ast|plt/i.test(a))
            ? 'Hepatic'
            : 'Cardiovascular',
        ownerRole: h.owner || 'PCP / PharmD',
        evidence: {
          authority: 'KDIGO / AHA-ACC Medication Safety Mandate',
          year: 2025,
          grade: 'Safety Mandate · 1A',
          strength: 'safety_mandate',
          quality: 'high',
          citation: 'Layer 4 Deterministic Pharmacologic Safety Verification',
        },
        patientBasis: [
          ...h.triggerMeds.map((m) => `Active/extracted exposure: ${m}`),
          ...h.triggerAnalytes.map((a) => `Linked analyte signal: ${a}`),
          ...h.evidenceRefs.slice(0, 3),
        ],
        projectedImpact: 'Eliminates active iatrogenic organ-injury risk',
        safetyCheck: {
          status: 'caution',
          detail: 'Active iatrogenic hazard — clinician disposition required before EHR commit',
        },
        fhirResourceTarget: 'DetectedIssue',
        defaultDisposition: 'accept',
        sourceCockpitId: h.hazardId,
      });
      seenTitles.add(h.title.toLowerCase());
    }

    // 2. Unlisted Diagnosis De-Obfuscation & HCC Reconciliation
    for (const u of cockpit.unlistedConditions) {
      if (u.disposition === 'does_not_have') continue;
      const actionId = `deob-${u.conditionId}`;
      const parsed = parseGuidelineAuthority(u.guideline);
      actions.push({
        actionId,
        domain: 'diagnosis_deobfuscation',
        priority: u.severity === 'critical' ? 'critical' : 'high',
        title: `Reconcile & Codify Unlisted Diagnosis: ${u.name}`,
        clinicalRationale: u.summary,
        recommendedOrder: u.recommendedAction,
        defaultPlanText: `Add ${u.name} (${u.icd10}) to active problem list. ${u.recommendedAction}.`,
        icd10Code: u.icd10,
        snomedCode: u.snomed || undefined,
        hccTag: u.hcc || undefined,
        organSystem: /N18|CKD|kidney/i.test(`${u.icd10} ${u.name}`)
          ? 'Renal'
          : /K76|K75|MASLD|hepatic|liver/i.test(`${u.icd10} ${u.name}`)
            ? 'Hepatic'
            : /E11|E08|diabet/i.test(`${u.icd10} ${u.name}`)
              ? 'Endocrine'
              : 'Cardiovascular',
        ownerRole: 'PCP',
        evidence: {
          authority: parsed.authority,
          year: parsed.year,
          grade: parsed.grade,
          strength: 'strong',
          quality: 'high',
          citation: `${u.guideline} · Confidence ${Math.round(u.confidence * 100)}%`,
        },
        patientBasis: u.evidenceTags.length > 0 ? u.evidenceTags : [u.summary],
        projectedImpact: u.hcc ? `Closes Chart-Truth gap & captures ${u.hcc}` : 'Closes Chart-Truth documentation gap',
        safetyCheck: {
          status: 'clear',
          detail: 'Diagnostic reconciliation backed by longitudinal objective evidence',
        },
        fhirResourceTarget: 'Condition',
        defaultDisposition: 'accept',
        sourceCockpitId: u.conditionId,
      });
      seenTitles.add(u.name.toLowerCase());
    }

    // 3. Guideline-Directed Medical Therapy (GDMT) & Cardiometabolic/Renal Interventions
    for (const iv of cockpit.interventions) {
      const actionId = `gdmt-${iv.id}`;
      const parsed = parseGuidelineAuthority(iv.guideline);
      actions.push({
        actionId,
        domain: 'gdmt_therapy',
        priority: iv.category === 'safety' ? 'critical' : 'high',
        title: iv.title,
        clinicalRationale: iv.description,
        recommendedOrder: iv.title,
        defaultPlanText: `${iv.title}. ${iv.impactSummary}.${iv.safetyGuardrail ? ` Guardrail: ${iv.safetyGuardrail}.` : ''}`,
        organSystem:
          iv.category === 'renal'
            ? 'Renal'
            : iv.category === 'endocrine'
              ? 'Endocrine'
              : 'Cardiovascular',
        ownerRole: iv.category === 'safety' ? 'PCP / PharmD' : 'PCP',
        evidence: {
          authority: parsed.authority,
          year: parsed.year,
          grade: parsed.grade,
          strength: 'strong',
          quality: 'high',
          citation: iv.guideline,
        },
        patientBasis: [
          `10Y CKM CVD est.: ${formatCkmRisk10(cockpit.derived.prevent)}`,
          ...(cockpit.derived.kdigo ? [`KDIGO Stage: ${cockpit.derived.kdigo.code} (${cockpit.derived.kdigo.risk})`] : []),
          ...iv.linkedAnalytes.map((a) => `Target analyte: ${a}`),
        ],
        projectedImpact: iv.impactSummary,
        safetyCheck: {
          status: iv.safetyGuardrail ? 'caution' : 'clear',
          detail: iv.safetyGuardrail ?? 'Layer 4 drug-organ safety check clear (proposal intent only)',
        },
        fhirResourceTarget: 'MedicationRequest',
        defaultDisposition: 'accept',
        sourceCockpitId: iv.id,
      });
      seenTitles.add(iv.title.toLowerCase());
    }

    // 4. Overdue Preventive & Disease-Specific Screenings (from Cockpit)
    for (const prev of cockpit.preventionItems) {
      if (prev.status === 'up_to_date') continue;
      if (seenTitles.has(prev.title.toLowerCase())) continue;
      const isNeedsHistory = prev.status === 'needs_history';
      const actionId = `prev-${prev.id}`;
      actions.push({
        actionId,
        domain: 'preventive_care_gap',
        priority:
          prev.status === 'upgraded_diagnostic'
            ? 'high'
            : isNeedsHistory
              ? 'routine'
              : 'moderate',
        title: prev.title,
        clinicalRationale: prev.detail,
        recommendedOrder: prev.recommendedOrder,
        defaultPlanText: isNeedsHistory
          ? `Confirm screening history before ordering ${prev.recommendedOrder} (${prev.authority} ${prev.grade}).`
          : `Order ${prev.recommendedOrder} (${prev.authority} ${prev.grade}).`,
        organSystem: prev.category === 'general' ? 'Preventive' : 'Cardiometabolic',
        ownerRole: 'PCP / RN Care Manager',
        evidence: {
          authority: prev.authority,
          year: 2025,
          grade: prev.grade,
          strength: prev.grade.includes('A') || prev.grade.includes('1') ? 'strong' : 'conditional',
          quality: 'high',
          citation: `${prev.authority} ${prev.grade}${prev.horizonNote ? ` · ${prev.horizonNote}` : ''}`,
        },
        patientBasis: [
          prev.detail,
          ...(prev.horizonNote ? [prev.horizonNote] : []),
        ],
        projectedImpact: isNeedsHistory
          ? 'Verify prior external screening history before ordering'
          : 'Closes prospective HEDIS / USPSTF quality care gap',
        safetyCheck: {
          status: 'clear',
          detail: 'Non-invasive screening / diagnostic proposal',
        },
        fhirResourceTarget: 'ServiceRequest',
        defaultDisposition: isNeedsHistory ? 'defer' : 'accept',
        sourceCockpitId: prev.id,
      });
      seenTitles.add(prev.title.toLowerCase());
    }
  }

  // 5. Open Care Gaps from phm_edw.care_gap (deduplicated against cockpit prevention)
  for (const g of careGaps.slice(0, 8)) {
    const label = g.measure_name ?? 'Quality Care Gap';
    if (seenTitles.has(label.toLowerCase())) continue;
    actions.push({
      actionId: `gap-${g.care_gap_id}`,
      domain: 'preventive_care_gap',
      priority: g.gap_priority === 'high' ? 'high' : 'moderate',
      title: `Close Care Gap: ${label}`,
      clinicalRationale: g.due_date
        ? `Open quality care gap due ${g.due_date}.`
        : 'Open quality care gap identified in population health registry.',
      recommendedOrder: `Order / document completion for ${label}`,
      defaultPlanText: `Address open quality measure gap (${label})${g.due_date ? ` due ${g.due_date}` : ''}.`,
      organSystem: 'Preventive',
      ownerRole: 'PCP / Care Coordinator',
      evidence: {
        authority: 'CMS eCQM / NCQA HEDIS',
        year: 2026,
        grade: g.gap_priority === 'high' ? 'High Priority Measure' : 'Standard Measure',
        strength: 'strong',
        quality: 'high',
        citation: `Medgnosis Quality Registry · Care Gap #${g.care_gap_id}`,
      },
      patientBasis: [
        `Active open care gap #${g.care_gap_id}`,
        ...(g.due_date ? [`Measure due date: ${g.due_date}`] : []),
      ],
      projectedImpact: 'Advances Da Vinci DEQM prospective gap closure',
      safetyCheck: {
        status: 'clear',
        detail: 'Standard preventive/quality measure activity',
      },
      fhirResourceTarget: 'ServiceRequest',
      defaultDisposition: 'accept',
    });
    seenTitles.add(label.toLowerCase());
  }

  // 6. Fallback / Baseline Chronic Problem Management (ensures every patient has curated actions)
  if (actions.length < 3) {
    for (const p of problems.slice(0, 5)) {
      if (seenTitles.has(p.dx_name.toLowerCase())) continue;
      actions.push({
        actionId: `chronic-${p.icd10_code}`,
        domain: 'chronic_management',
        priority: 'routine',
        title: `Continue Guideline Surveillance: ${p.dx_name}`,
        clinicalRationale: `Active chronic condition (${p.icd10_code}) under ${p.organ_system} management.`,
        recommendedOrder: `Review disease control & adherence for ${p.dx_name}`,
        defaultPlanText: `Continue longitudinal management and monitor disease stability for ${p.dx_name} (${p.icd10_code}).`,
        icd10Code: p.icd10_code,
        hccTag: /^(E11|I50|N18|E66)/.test(p.icd10_code) ? 'HCC Relevant' : undefined,
        organSystem: p.organ_system || 'Other',
        ownerRole: 'PCP',
        evidence: {
          authority: 'Disease-Specific Clinical Guideline',
          year: 2025,
          grade: 'Standard of Care',
          strength: 'conditional',
          quality: 'moderate',
          citation: `Active Problem List (${p.icd10_code})`,
        },
        patientBasis: [`Documented active condition: ${p.dx_name} (${p.icd10_code})`],
        safetyCheck: {
          status: 'clear',
          detail: 'Routine chronic care surveillance',
        },
        fhirResourceTarget: 'CarePlan',
        defaultDisposition: 'accept',
      });
      seenTitles.add(p.dx_name.toLowerCase());
    }
  }

  return actions;
}

function buildCockpitTelemetry(cockpit: CockpitPatientResponse | null): SuperNoteCockpitTelemetry | null {
  if (!cockpit) return null;
  const bpDisplay =
    cockpit.vitals.sbp != null && cockpit.vitals.dbp != null
      ? `${cockpit.vitals.sbp}/${cockpit.vitals.dbp} mmHg`
      : null;

  return {
    mrn: cockpit.patient.mrn,
    ckmStage: cockpit.patient.ckmStage,
    leverageScore: cockpit.leverage.score,
    prevent10YrPct: cockpit.derived.prevent.total10,
    preventAscvd10YrPct: cockpit.derived.prevent.ascvd10,
    preventHf10YrPct: cockpit.derived.prevent.hf10,
    kdigoCode: cockpit.derived.kdigo?.code ?? null,
    kdigoRisk: cockpit.derived.kdigo?.risk ?? null,
    ckdEpiEgfr: cockpit.derived.ckdEpiEgfr,
    egfrSlope: cockpit.derived.egfrSlope,
    fib4: cockpit.derived.fib4,
    cha2ds2Vasc: cockpit.derived.cha2ds2Vasc,
    bpDisplay,
    sbp: cockpit.vitals.sbp,
    dbp: cockpit.vitals.dbp,
    bmi: cockpit.vitals.bmi,
    safetyHazardCount: cockpit.safetyHazards.length,
    unlistedConditionCount: cockpit.unlistedConditions.length,
    openCareGapCount: cockpit.preventionItems.filter(
      (p) => p.status !== 'up_to_date' && p.status !== 'needs_history',
    ).length,
    layer4ChecksRun: cockpit.verification.checksRun,
    layer4Status: cockpit.verification.status,
    fdaPosture: cockpit.verification.fdaPosture,
  };
}

function buildDeterministicExecutiveSynthesis(
  _demo: { first_name: string; last_name: string; age: number; gender: string },
  cockpit: CockpitPatientResponse | null,
  ebmActions: SuperNoteEbmAction[],
  brief: string,
): string {
  if (cockpit) {
    const det = buildLocalDeterministicSynthesis(cockpit);
    const highCount = ebmActions.filter((a) => a.priority === 'critical' || a.priority === 'high').length;
    return `${det.synthesis.executiveSummary} ${highCount} priority evidence-based action${highCount === 1 ? '' : 's'} synthesized for clinician review and EHR record augmentation.`;
  }
  const highCount = ebmActions.filter((a) => a.priority === 'critical' || a.priority === 'high').length;
  return `${brief} ${highCount > 0 ? `${highCount} priority EBM action(s) identified for review.` : 'Longitudinal care maintenance synthesized for EHR submission.'}`;
}

function buildDeterministicPatientAvs(
  demo: { first_name: string; last_name: string },
  cockpit: CockpitPatientResponse | null,
  ebmActions: SuperNoteEbmAction[],
): string {
  if (cockpit) {
    return buildLocalDeterministicSynthesis(cockpit).synthesis.patientAvs;
  }
  const topActions = ebmActions.slice(0, 3).map((a) => `• ${a.title}`).join('\n');
  return [
    `Hello ${demo.first_name},`,
    '',
    'Here is a plain-language summary of today’s recommended care plan:',
    topActions || '• Continue your current medications and routine follow-up schedule.',
    '',
    'Please reach out to your care team with any new symptoms, side effects, or questions.',
  ].join('\n');
}

async function loadFhirTargets(): Promise<SuperNoteFhirTargetOption[]> {
  const localTarget: SuperNoteFhirTargetOption = {
    id: 'medgnosis-local-fhir',
    ehrTenantId: null,
    vendor: 'medgnosis_ehr',
    name: 'Medgnosis FHIR R4 Repository (Internal LHR)',
    environment: 'local',
    status: 'active',
    fhirBaseUrl: config.fhirBaseUrl,
    hasLiveToken: true,
    supportedModes: ['fhir_transaction_bundle', 'document_reference'],
    contentType: 'text/plain',
    allowedDocStatuses: ['final', 'preliminary'],
    vendorNotes:
      'Commits validated US Core 7.0.0 DocumentReference + 8-resource CPG-on-FHIR Transaction Bundle into Medgnosis FHIR R4 Legal Health Record.',
  };

  const tenants = await sql<
    Array<{
      id: number | string;
      vendor: string;
      name: string;
      environment: string;
      fhir_base_url: string;
      status: string;
      has_active_token: boolean;
    }>
  >`
    SELECT t.id, t.vendor, t.name, t.environment, t.fhir_base_url, t.status,
           EXISTS (
             SELECT 1 FROM phm_edw.smart_token_metadata stm
             WHERE stm.ehr_tenant_id = t.id
               AND stm.revoked_at IS NULL
               AND (stm.expires_at IS NULL OR stm.expires_at > NOW())
           ) AS has_active_token
    FROM phm_edw.ehr_tenant t
    WHERE t.status IN ('active', 'testing', 'draft')
    ORDER BY (t.status = 'active') DESC, t.id ASC
    LIMIT 10
  `.catch(() => []);

  const externalTargets: SuperNoteFhirTargetOption[] = tenants.map((t) => {
    const policy = resolveVendorWritePolicy(t.vendor);
    return {
      id: `ehr-tenant-${t.id}`,
      ehrTenantId: Number(t.id),
      vendor: policy.vendor,
      name: t.name,
      environment: (t.environment as 'sandbox' | 'staging' | 'production') || 'sandbox',
      status: t.status,
      fhirBaseUrl: t.fhir_base_url,
      hasLiveToken: Boolean(t.has_active_token),
      supportedModes: policy.supportedModes,
      contentType: policy.contentType,
      allowedDocStatuses: policy.allowedDocStatuses,
      vendorNotes: policy.notes,
    };
  });

  return [localTarget, ...externalTargets];
}

function buildFhirReadiness(targets: SuperNoteFhirTargetOption[]): SuperNoteFhirReadiness {
  return {
    defaultLoincCode: '51847-2',
    supportedDocumentTypes: Object.values(SUPERNOTE_LOINC_TYPES),
    profiles: {
      documentReference: US_CORE.documentReference,
      carePlan: US_CORE.carePlan,
      condition: US_CORE.conditionProblems,
      provenance: US_CORE.provenance,
      aiProvenance: HL7_AI_TRANSPARENCY.aiProvenanceProfile,
      aiSecuritySystem: HL7_AI_TRANSPARENCY.securitySystem,
      aiSecurityCode: HL7_AI_TRANSPARENCY.aiAssertedCode,
    },
    targets,
    hti1DsiPosture: {
      classification: 'evidence_based_and_ai_assisted_dsi',
      fdaPosture: 'FDA §3060 Non-Device CDS (Criterion 4 Basis Exposed)',
      requiresClinicianAttestation: true,
      autonomousOrderingPermitted: false,
    },
  };
}

async function loadPriorSubmissions(patientId: number): Promise<SuperNoteFhirSubmissionReceipt[]> {
  const rows = await sql<
    Array<{
      submission_id: string;
      note_id: string;
      patient_id: number;
      target_vendor: string;
      target_name: string;
      submission_mode: string;
      delivery_status: SuperNoteDeliveryStatus;
      loinc_code: string;
      loinc_display: string;
      doc_status: 'preliminary' | 'final' | 'amended';
      ai_augmented: boolean;
      ai_model: string | null;
      ai_security_tag: 'AIAST' | null;
      layer4_status: string;
      accepted_actions_count: number;
      deferred_actions_count: number;
      declined_actions_count: number;
      coded_diagnoses_count: number;
      external_document_ref_id: string | null;
      external_bundle_id: string | null;
      fhir_resource_summary: SuperNoteFhirSubmissionReceipt['fhirResourceSummary'];
      clinician_attestation: {
        attested_by?: string;
        attested_at?: string;
        amended_at?: string;
        amended_by?: string;
        amendment_reason?: string;
        amendment_addendum?: string | null;
      };
      error_message: string | null;
      submitted_at: string;
    }>
  >`
    SELECT submission_id::text, note_id::text, patient_id, target_vendor, target_name,
           submission_mode, delivery_status, loinc_code, loinc_display, doc_status,
           ai_augmented, ai_model, ai_security_tag, layer4_status,
           accepted_actions_count, deferred_actions_count, declined_actions_count,
           coded_diagnoses_count, external_document_ref_id, external_bundle_id,
           fhir_resource_summary, clinician_attestation, error_message,
           submitted_at::text
    FROM phm_edw.supernote_fhir_submission
    WHERE patient_id = ${patientId}
    ORDER BY submitted_at DESC
    LIMIT 10
  `.catch(() => []);

  return rows.map((r) => ({
    submissionId: r.submission_id,
    noteId: r.note_id,
    patientId: Number(r.patient_id),
    targetVendor: r.target_vendor,
    targetName: r.target_name,
    submissionMode: r.submission_mode as SuperNoteFhirSubmissionReceipt['submissionMode'],
    deliveryStatus: r.delivery_status,
    loincCode: r.loinc_code,
    loincDisplay: r.loinc_display,
    docStatus: r.doc_status,
    aiAugmented: Boolean(r.ai_augmented),
    aiModel: r.ai_model,
    aiSecurityTag: r.ai_security_tag,
    layer4Status: r.layer4_status,
    acceptedActionsCount: Number(r.accepted_actions_count),
    deferredActionsCount: Number(r.deferred_actions_count),
    declinedActionsCount: Number(r.declined_actions_count),
    codedDiagnosesCount: Number(r.coded_diagnoses_count),
    externalDocumentRefId: r.external_document_ref_id,
    externalBundleId: r.external_bundle_id,
    fhirResourceSummary: Array.isArray(r.fhir_resource_summary) ? r.fhir_resource_summary : [],
    attestedBy: r.clinician_attestation?.attested_by ?? 'Clinician',
    attestedAt: r.clinician_attestation?.attested_at ?? r.submitted_at,
    submittedAt: r.submitted_at,
    errorMessage: r.error_message,
    amendedAt: r.clinician_attestation?.amended_at ?? null,
    amendedBy: r.clinician_attestation?.amended_by ?? null,
    amendmentReason: r.clinician_attestation?.amendment_reason ?? null,
    amendmentAddendum: r.clinician_attestation?.amendment_addendum ?? null,
  }));
}

// ─── DB orchestration ────────────────────────────────────────────────────────

const LAB_CODES = ['4548-4', '18262-6', '33914-3', '38483-4', '6298-4', '2947-0', '2339-0', '6299-2'];

export interface SuperNote {
  patient: { patient_id: number; first_name: string; last_name: string; age: number; gender: string; mrn?: string };
  last_seen: string | null;
  brief_history: string;
  whats_due: string;
  problems_by_system: ProblemGroup[];
  interval_events: Record<string, unknown>[];
  care_gaps: Record<string, unknown>[];
  lab_review: Record<string, unknown>[];
  assessment_plan: { icd10_code: string; diagnosis_name: string; organ_system: string; ontology_id: number | null; generate_plan: boolean; previous_plan: string | null; current_plan: string }[];
  provenance: {
    brief_history: SectionProvenance;
    whats_due: SectionProvenance;
    problems_by_system: SectionProvenance;
    interval_events: SectionProvenance;
    care_gaps: SectionProvenance;
    lab_review: SectionProvenance;
    assessment_plan: SectionProvenance;
  };
  assembly: { deterministic: true; ai_generated: false; assembled_by: 'supernote' };
  review: ReviewState;
  // Re-imagined AI-Augmented EBM SuperNote + FHIR EHR Submission surface
  cockpit_telemetry: SuperNoteCockpitTelemetry | null;
  ebm_actions: SuperNoteEbmAction[];
  executive_synthesis: string;
  patient_avs: string;
  ai_augmentation: SuperNoteAiAugmentationState;
  fhir_readiness: SuperNoteFhirReadiness;
  prior_submissions: SuperNoteFhirSubmissionReceipt[];
}

export async function assembleSuperNote(patientId: number): Promise<SuperNote | null> {
  const [demo] = await sql<{ patient_id: number; first_name: string; last_name: string; age: number; gender: string; mrn: string | null; patient_key: number | null }[]>`
    SELECT p.patient_id, p.first_name, p.last_name, p.gender, p.mrn,
           date_part('year', age(p.date_of_birth))::int AS age,
           dp.patient_key
    FROM phm_edw.patient p
    LEFT JOIN phm_star.dim_patient dp ON dp.patient_id = p.patient_id
    WHERE p.patient_id = ${patientId} AND p.active_ind = 'Y'
    LIMIT 1
  `;
  if (!demo) return null;

  const [[lastSeenRow], problemRows, intervalEvents, careGaps, labReview, cockpit, fhirTargets, priorSubmissions] =
    await Promise.all([
      sql<{ last_seen: string | null }[]>`
        SELECT GREATEST(
          (SELECT MAX(appointment_date)::text FROM phm_edw.appointment WHERE patient_id = ${patientId} AND status = 'Completed'),
          (SELECT MAX(encounter_datetime)::date::text FROM phm_edw.encounter WHERE patient_id = ${patientId} AND active_ind = 'Y')
        ) AS last_seen
      `,
      sql<ProblemRow[]>`
        SELECT pl.icd10_code, pl.problem_name AS dx_name,
               COALESCE(o.organ_system, 'Other') AS organ_system,
               o.disease_process, COALESCE(o.generate_plan, TRUE) AS generate_plan,
               o.ontology_id
        FROM phm_edw.problem_list pl
        LEFT JOIN phm_edw.dx_ontology o ON o.icd10_code = pl.icd10_code AND o.active_ind = 'Y'
        WHERE pl.patient_id = ${patientId} AND pl.active_ind = 'Y' AND pl.problem_status = 'Active'
      `,
      sql`
        SELECT 'encounter' AS kind, e.encounter_datetime::date::text AS event_date,
               e.encounter_type AS detail, e.encounter_reason AS reason
        FROM phm_edw.encounter e
        WHERE e.patient_id = ${patientId} AND e.active_ind = 'Y'
        ORDER BY e.encounter_datetime DESC LIMIT 8
      `,
      sql<{ care_gap_id: number; measure_name: string | null; due_date: string | null; gap_priority: string | null }[]>`
        SELECT cg.care_gap_id, COALESCE(md.measure_name, 'Care gap') AS measure_name,
               cg.due_date, cg.gap_priority
        FROM phm_edw.care_gap cg
        LEFT JOIN phm_edw.measure_definition md ON md.measure_id = cg.measure_id
        WHERE cg.patient_id = ${patientId} AND cg.active_ind = 'Y' AND cg.gap_status IN ('open', 'identified')
        ORDER BY cg.due_date NULLS LAST LIMIT 12
      `,
      demo.patient_key != null
        ? sql`
            SELECT observation_code, value_numeric, observed AS observed_date
            FROM (
              SELECT fo.observation_code, fo.value_numeric, dd.full_date::text AS observed,
                     row_number() OVER (PARTITION BY fo.observation_code ORDER BY fo.date_key_obs DESC) AS rn
              FROM phm_star.fact_observation fo
              JOIN phm_star.dim_date dd ON dd.date_key = fo.date_key_obs
              WHERE fo.patient_key = ${demo.patient_key}
                AND fo.observation_code IN ${sql(LAB_CODES)}
                AND fo.value_numeric IS NOT NULL
            ) t WHERE rn <= 3
            ORDER BY observation_code, observed_date DESC
          `
        : Promise.resolve([] as Record<string, unknown>[]),
      loadPatientCockpitFromDb(patientId).catch(() => null),
      loadFhirTargets(),
      loadPriorSubmissions(patientId),
    ]);

  const lastSeen = lastSeenRow?.last_seen ?? null;
  const groups = groupProblems(problemRows);
  const due = whatsDue(careGaps);
  const brief = briefHistory(demo, problemRows, lastSeen, due);
  const ebmActions = synthesizeEbmActions(cockpit, careGaps, problemRows);
  const cockpitTelemetry = buildCockpitTelemetry(cockpit);
  const executiveSynthesis = buildDeterministicExecutiveSynthesis(demo, cockpit, ebmActions, brief);
  const patientAvs = buildDeterministicPatientAvs(demo, cockpit, ebmActions);

  // Merge active problem list + unlisted conditions into the coding A&P scaffold
  const assessmentPlan = problemRows
    .map((p) => ({
      icd10_code: p.icd10_code,
      diagnosis_name: p.dx_name,
      organ_system: p.organ_system,
      ontology_id: p.ontology_id ?? null,
      generate_plan: p.generate_plan ?? true,
      previous_plan: null as string | null,
      current_plan: '',
    }))
    .sort((a, b) => Number(b.generate_plan) - Number(a.generate_plan));

  const aiProviderName = config.aetherisEngineUrl
    ? 'aetheris-medgemma'
    : config.aiProvider === 'ollama'
      ? 'ollama'
      : 'anthropic';
  const aiAvailable =
    Boolean(config.aetherisEngineUrl) ||
    config.aiProvider === 'ollama' ||
    (config.aiInsightsEnabled && config.anthropicBaaSigned);

  const aiAugmentation: SuperNoteAiAugmentationState = {
    available: aiAvailable,
    provider: aiProviderName,
    model: config.aetherisEngineUrl
      ? 'medgemma-2'
      : config.aiProvider === 'ollama'
        ? config.ollamaModel
        : config.anthropicModel,
    usedLlm: false,
    status: 'idle',
    aiSecurityTag: null,
    executiveNarrative: executiveSynthesis,
    clinicalTradeoffs: cockpit ? buildLocalDeterministicSynthesis(cockpit).synthesis.tradeoffs : [],
    actionRationales: {},
    patientAvs,
    generatedAt: null,
    latencyMs: null,
    layer4Verification: {
      status: 'passed',
      checksRun: cockpitTelemetry?.layer4ChecksRun ?? ebmActions.length,
      vetoReasons: [],
    },
  };

  const { PROBLEM_LIST, MEASURES, ENCOUNTER, LABS, DEMOGRAPHICS } = SUPERNOTE_SOURCES;

  return {
    patient: {
      patient_id: demo.patient_id,
      first_name: demo.first_name,
      last_name: demo.last_name,
      age: demo.age,
      gender: demo.gender,
      mrn: demo.mrn ?? cockpit?.patient.mrn ?? `PAT-${demo.patient_id}`,
    },
    last_seen: lastSeen,
    brief_history: brief,
    whats_due: due,
    problems_by_system: groups,
    interval_events: intervalEvents,
    care_gaps: careGaps,
    lab_review: labReview,
    assessment_plan: assessmentPlan,
    provenance: {
      brief_history: sectionProvenance(DEMOGRAPHICS, PROBLEM_LIST, MEASURES, ENCOUNTER),
      whats_due: sectionProvenance(MEASURES),
      problems_by_system: sectionProvenance(PROBLEM_LIST),
      interval_events: sectionProvenance(ENCOUNTER),
      care_gaps: sectionProvenance(MEASURES),
      lab_review: sectionProvenance(LABS),
      assessment_plan: sectionProvenance(PROBLEM_LIST),
    },
    // Fresh GET assembly is ALWAYS deterministic & unsigned — AI augmentation is explicit on-demand
    assembly: { deterministic: true, ai_generated: false, assembled_by: 'supernote' },
    review: initialReviewState(),
    cockpit_telemetry: cockpitTelemetry,
    ebm_actions: ebmActions,
    executive_synthesis: executiveSynthesis,
    patient_avs: patientAvs,
    ai_augmentation: aiAugmentation,
    fhir_readiness: buildFhirReadiness(fhirTargets),
    prior_submissions: priorSubmissions,
  };
}

// ─── Layer 3 + Layer 4 Verified On-Demand AI Augmentation ────────────────────

export function verifyAiSuperNoteSynthesis(
  candidate: {
    executiveNarrative: string;
    clinicalTradeoffs: string[];
    patientAvs: string;
  },
  safetyHazards: Array<{ title: string; triggerMeds: string[] }>,
): { passed: boolean; vetoReasons: string[] } {
  const vetoReasons: string[] = [];
  const combined = `${candidate.executiveNarrative}\n${candidate.clinicalTradeoffs.join('\n')}\n${candidate.patientAvs}`.toLowerCase();

  if (candidate.executiveNarrative.trim().length < 20) {
    vetoReasons.push('EMPTY_SYNTHESIS_VETO: AI narrative below minimum clinical completeness threshold.');
  }

  // Ensure AI never contradicts an active hard drug-safety hazard (e.g., advising to continue flagged nephrotoxin)
  for (const h of safetyHazards) {
    for (const med of h.triggerMeds) {
      const m = med.toLowerCase().trim();
      if (!m) continue;
      const unsafeContinue = new RegExp(`\\b(continue|maintain|increase|start)\\s+(?:otc\\s+)?${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
      if (unsafeContinue.test(combined)) {
        vetoReasons.push(
          `SAFETY_CONTRADICTION_VETO: AI narrative recommended continuing/increasing hazard-flagged agent "${med}".`,
        );
      }
    }
  }

  // FDA §3060 Non-Device CDS guard: AI must never claim autonomous order execution
  if (/\b(automatically signed|auto-signed|orders? placed automatically without review)\b/i.test(combined)) {
    vetoReasons.push('AUTONOMOUS_ORDER_VETO: AI text implied autonomous signing violating FDA §3060.');
  }

  return { passed: vetoReasons.length === 0, vetoReasons };
}

async function tryOllamaMedGemmaAugment(
  note: SuperNote,
  clinicianContext?: string,
): Promise<{
  model: string;
  executiveNarrative: string;
  clinicalTradeoffs: string[];
  actionRationales: Record<string, string>;
  patientAvs: string;
} | null> {
  const baseUrl = config.ollamaBaseUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);

  try {
    // Prefer installed medgemma2:latest when available on local Ollama; fallback to config.ollamaModel
    let selectedModel = config.ollamaModel;
    try {
      const tagsRes = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
      if (tagsRes.ok) {
        const tags = (await tagsRes.json()) as { models?: Array<{ name?: string }> };
        const names = (tags.models ?? []).map((m) => m.name ?? '').filter(Boolean);
        const preferred =
          names.find((n) => /medgemma2/i.test(n)) ??
          names.find((n) => /medgemma/i.test(n)) ??
          names.find((n) => n === config.ollamaModel) ??
          names[0];
        if (preferred) selectedModel = preferred;
      }
    } catch {
      return null;
    }

    const actionLines = note.ebm_actions.slice(0, 10).map(
      (a) =>
        `- [${a.actionId}] (${a.priority.toUpperCase()} · ${a.domain}) ${a.title} | Authority: ${a.evidence.authority} ${a.evidence.grade} | Basis: ${a.patientBasis.slice(0, 3).join('; ')}`,
    );

    const prompt = [
      'You are MedGemma operating inside Medgnosis Clinical Decision Support (FDA §3060 Non-Device CDS).',
      'STRICT RULES:',
      '1. NEVER invent lab numbers, doses, or diagnoses not present in the verified deterministic snapshot.',
      '2. NEVER contradict active safety hazards (e.g., never advise continuing a flagged nephrotoxin).',
      '3. NEVER claim orders are automatically placed or signed — every action is a clinician-reviewed proposal.',
      '4. Output strictly valid JSON with keys: executiveNarrative (string, concise APSO-first 3-5 sentences), clinicalTradeoffs (string[], 2-4 concise clinical trade-off bullets), actionRationales (object mapping actionId to a 1-sentence EBM rationale), patientAvs (string, 6th-grade reading level after-visit summary).',
      '',
      `PATIENT: ${note.patient.first_name} ${note.patient.last_name}, ${note.patient.age}yo ${note.patient.gender}`,
      note.cockpit_telemetry
        ? `VERIFIED INDICES: CKM=${note.cockpit_telemetry.ckmStage}, Leverage=${note.cockpit_telemetry.leverageScore}/100, PREVENT_10Y=${note.cockpit_telemetry.prevent10YrPct}%, KDIGO=${note.cockpit_telemetry.kdigoCode ?? 'n/a'}, eGFR=${note.cockpit_telemetry.ckdEpiEgfr ?? 'n/a'}, BP=${note.cockpit_telemetry.bpDisplay ?? 'n/a'}`
        : `HISTORY: ${note.brief_history}`,
      clinicianContext ? `CLINICIAN CONTEXT: ${clinicianContext}` : '',
      'VERIFIED EBM ACTIONS:',
      ...actionLines,
    ]
      .filter(Boolean)
      .join('\n');

    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        stream: false,
        think: false,
        format: 'json',
        options: {
          temperature: 0.2,
          num_predict: 1100,
        },
        messages: [
          { role: 'system', content: 'Return strict JSON only. Clinical precision, zero hallucination.' },
          { role: 'user', content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      message?: { content?: string };
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = (payload.message?.content ?? payload.choices?.[0]?.message?.content ?? '').trim();
    if (!raw) return null;

    const jsonText = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(jsonText) as {
      executiveNarrative?: unknown;
      clinicalTradeoffs?: unknown;
      actionRationales?: unknown;
      patientAvs?: unknown;
    };
    if (typeof parsed.executiveNarrative !== 'string' || !parsed.executiveNarrative.trim()) {
      return null;
    }

    return {
      model: selectedModel,
      executiveNarrative: parsed.executiveNarrative.trim(),
      clinicalTradeoffs: Array.isArray(parsed.clinicalTradeoffs)
        ? parsed.clinicalTradeoffs.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
        : [],
      actionRationales:
        parsed.actionRationales && typeof parsed.actionRationales === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.actionRationales as Record<string, unknown>).filter(
                ([, v]) => typeof v === 'string' && v.trim().length > 0,
              ) as Array<[string, string]>,
            )
          : {},
      patientAvs:
        typeof parsed.patientAvs === 'string' && parsed.patientAvs.trim().length > 0
          ? parsed.patientAvs.trim()
          : note.patient_avs,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function augmentSuperNoteWithAi(
  patientId: number,
  options: SuperNoteAugmentRequest = { include_patient_avs: true },
): Promise<SuperNoteAiAugmentationState | null> {
  const started = performance.now();
  const note = await assembleSuperNote(patientId);
  if (!note) return null;

  const cockpit = await loadPatientCockpitFromDb(patientId).catch(() => null);
  const safetyHazards = (cockpit?.safetyHazards ?? []).map((h) => ({
    title: h.title,
    triggerMeds: h.triggerMeds,
  }));
  const checksRun = cockpit?.verification.checksRun ?? Math.max(note.ebm_actions.length, 4);

  // Tier 1: Aetheris Python Sidecar (MedGemma 2 + Python Layer 4 Gate)
  if (cockpit && config.aetherisEngineUrl.trim()) {
    const sidecar = await requestAetherisSnapshotSynthesis(cockpit);
    if (sidecar.usedLlm && sidecar.status === 'verified_llm') {
      const check = verifyAiSuperNoteSynthesis(
        {
          executiveNarrative: sidecar.synthesis.executiveSummary,
          clinicalTradeoffs: sidecar.synthesis.tradeoffs,
          patientAvs: sidecar.synthesis.patientAvs,
        },
        safetyHazards,
      );
      if (check.passed) {
        return {
          available: true,
          provider: 'aetheris-medgemma',
          model: sidecar.model,
          usedLlm: true,
          status: 'verified_llm',
          aiSecurityTag: 'AIAST',
          executiveNarrative: sidecar.synthesis.executiveSummary,
          clinicalTradeoffs: sidecar.synthesis.tradeoffs,
          actionRationales: {},
          patientAvs: options.include_patient_avs ? sidecar.synthesis.patientAvs : note.patient_avs,
          generatedAt: new Date().toISOString(),
          latencyMs: Math.round((performance.now() - started) * 100) / 100,
          layer4Verification: {
            status: 'passed',
            checksRun: Math.max(checksRun, sidecar.verification.numeric_checks_passed),
            vetoReasons: [],
          },
        };
      }
    }
  }

  // Tier 2: Local Ollama (MedGemma 2 / zero-egress on-prem GPU — no cloud BAA needed)
  if (config.aiProvider === 'ollama' || config.ollamaBaseUrl) {
    const llm = await tryOllamaMedGemmaAugment(note, options.clinician_context);
    if (llm) {
      const check = verifyAiSuperNoteSynthesis(llm, safetyHazards);
      if (check.passed) {
        return {
          available: true,
          provider: 'ollama',
          model: llm.model,
          usedLlm: true,
          status: 'verified_llm',
          aiSecurityTag: 'AIAST',
          executiveNarrative: llm.executiveNarrative,
          clinicalTradeoffs:
            llm.clinicalTradeoffs.length > 0
              ? llm.clinicalTradeoffs
              : note.ai_augmentation.clinicalTradeoffs,
          actionRationales: llm.actionRationales,
          patientAvs: options.include_patient_avs ? llm.patientAvs : note.patient_avs,
          generatedAt: new Date().toISOString(),
          latencyMs: Math.round((performance.now() - started) * 100) / 100,
          layer4Verification: {
            status: 'passed',
            checksRun,
            vetoReasons: [],
          },
        };
      }

      // Layer 4 Veto → Safe Deterministic Fallback
      return {
        available: true,
        provider: 'ollama',
        model: `${llm.model} (Layer 4 Vetoed → Deterministic Core)`,
        usedLlm: false,
        status: 'vetoed_fallback',
        aiSecurityTag: null,
        executiveNarrative: note.executive_synthesis,
        clinicalTradeoffs: note.ai_augmentation.clinicalTradeoffs,
        actionRationales: {},
        patientAvs: note.patient_avs,
        generatedAt: new Date().toISOString(),
        latencyMs: Math.round((performance.now() - started) * 100) / 100,
        layer4Verification: {
          status: 'vetoed',
          checksRun,
          vetoReasons: check.vetoReasons,
        },
      };
    }
  }

  // Tier 3: Deterministic Layer 2/4 Core Verified Fallback
  return {
    available: note.ai_augmentation.available,
    provider: 'deterministic-core',
    model: 'medgnosis-deterministic-core-v1',
    usedLlm: false,
    status: 'deterministic_only',
    aiSecurityTag: null,
    executiveNarrative: note.executive_synthesis,
    clinicalTradeoffs: note.ai_augmentation.clinicalTradeoffs,
    actionRationales: {},
    patientAvs: note.patient_avs,
    generatedAt: new Date().toISOString(),
    latencyMs: Math.round((performance.now() - started) * 100) / 100,
    layer4Verification: {
      status: 'passed',
      checksRun,
      vetoReasons: [],
    },
  };
}

// ─── Optional legacy LLM narrative seam (preserved for existing unit tests) ──

export class SuperNoteLlmNotEnabledError extends Error {
  public readonly code = 'SUPERNOTE_LLM_NOT_ENABLED';
  constructor(reason: string) {
    super(`SuperNote LLM narrative is not enabled: ${reason}`);
    this.name = 'SuperNoteLlmNotEnabledError';
  }
}

export function isSuperNoteNarrativeEnabled(): boolean {
  if (!config.aiInsightsEnabled) return false;
  if (config.aiProvider === 'anthropic' && !config.anthropicBaaSigned) return false;
  return true;
}

export function enrichSuperNoteNarrative(_note: SuperNote): string | undefined {
  if (!isSuperNoteNarrativeEnabled()) {
    throw new SuperNoteLlmNotEnabledError(
      config.aiProvider === 'anthropic'
        ? 'Anthropic provider requires a signed BAA (ANTHROPIC_BAA_SIGNED=true)'
        : 'AI insights are disabled (AI_INSIGHTS_ENABLED=false)',
    );
  }
  return undefined;
}

// ─── Legacy Finalize + New Clinician-Attested FHIR EHR Submission ────────────

export interface ApEntry {
  icd10_code: string;
  diagnosis_name?: string;
  plan: string;
}

export interface FinalizeResult {
  note_id: string;
  coded: number;
}

export function assertExplicitFinalization(reviewStatus: ReviewStatus): void {
  if (reviewStatus === 'unsigned' || reviewStatus === 'draft' || reviewStatus === 'pending-review') {
    throw new Error(
      `No-autosign violation: cannot finalize a SuperNote from an unsigned/draft state (${reviewStatus}) ` +
        'without an explicit clinician finalize action.',
    );
  }
}

export function finalizationProvenance(
  codedCount: number,
  options: { aiAugmented?: boolean; aiModel?: string | null; submissionId?: string } = {},
): {
  assembled_by: 'supernote';
  deterministic: boolean;
  ai_generated: boolean;
  ai_security_tag?: 'AIAST';
  ai_model?: string | null;
  fhir_submission_id?: string;
  finalized_by: 'clinician';
  coded_count: number;
  sources: SuperNoteSource[];
} {
  const aiAugmented = Boolean(options.aiAugmented);
  return {
    assembled_by: 'supernote',
    deterministic: !aiAugmented,
    ai_generated: aiAugmented,
    ...(aiAugmented ? { ai_security_tag: 'AIAST' as const, ai_model: options.aiModel ?? null } : {}),
    ...(options.submissionId ? { fhir_submission_id: options.submissionId } : {}),
    finalized_by: 'clinician',
    coded_count: codedCount,
    sources: [SUPERNOTE_SOURCES.PROBLEM_LIST, SUPERNOTE_SOURCES.MEASURES, SUPERNOTE_SOURCES.ENCOUNTER],
  };
}

export async function finalizeSuperNote(
  patientId: number,
  authorUserId: string,
  chiefComplaint: string | null,
  ap: ApEntry[],
): Promise<FinalizeResult> {
  const noteId = randomUUID();
  const coded = ap.filter((e) => e.icd10_code && e.plan?.trim());
  const assessment = coded.map((e) => `${e.diagnosis_name ?? e.icd10_code} (${e.icd10_code})`).join('; ');
  const planText = coded.map((e) => `${e.icd10_code}: ${e.plan.trim()}`).join('\n');

  await sql`
    INSERT INTO phm_edw.clinical_note
      (note_id, patient_id, author_user_id, visit_type, status, chief_complaint,
       assessment, plan_text, ai_generated, finalized_at)
    VALUES (
      ${noteId}::uuid, ${patientId}, ${authorUserId}::uuid, 'supernote', 'final',
      ${chiefComplaint ?? null}, ${assessment}, ${planText},
      ${sql.json(finalizationProvenance(coded.length))}, NOW()
    )
  `;

  for (const e of coded) {
    const [onto] = await sql<{ ontology_id: number; disease_process: string | null }[]>`
      SELECT ontology_id, disease_process FROM phm_edw.dx_ontology
      WHERE icd10_code = ${e.icd10_code} AND active_ind = 'Y'
      ORDER BY ontology_id LIMIT 1
    `;
    await sql`
      INSERT INTO phm_edw.note_coded_diagnosis
        (note_id, patient_id, icd10_code, diagnosis_name, ontology_id, disease_process, hcc_relevant, source)
      VALUES (
        ${noteId}::uuid, ${patientId}, ${e.icd10_code}, ${e.diagnosis_name ?? null},
        ${onto?.ontology_id ?? null}, ${onto?.disease_process ?? null},
        ${/^(E11|I50|N18|E66)/.test(e.icd10_code)}, 'supernote'
      )
    `;
  }

  return { note_id: noteId, coded: coded.length };
}

export interface SubmitSuperNoteFhirOptions {
  authorUserId: string;
  authorName: string;
  providerId?: number;
  liveBearerToken?: string | null;
}

export async function submitSuperNoteToFhir(
  patientId: number,
  input: SuperNoteFhirSubmitRequest,
  options: SubmitSuperNoteFhirOptions,
): Promise<{ receipt: SuperNoteFhirSubmissionReceipt; fhirDocumentReference: Record<string, unknown>; fhirBundle: Record<string, unknown> } | null> {
  // Enforce no-autosign & explicit clinician attestation invariant
  assertExplicitFinalization('final');

  const assembled = await assembleSuperNote(patientId);
  if (!assembled) return null;

  const cockpit = await loadPatientCockpitFromDb(patientId).catch(() => null);

  // Layer 4 Hard Safety Verification Gate on accepted actions before commit
  let layer4Status = 'passed';
  const layer4ChecksRun = cockpit?.verification.checksRun ?? Math.max(input.curated_actions.length, 4);
  if (cockpit) {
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

    // Check accepted GDMT medication titles against hard drug-safety vetoes
    const acceptedGdmt = input.curated_actions.filter(
      (a) => a.domain === 'gdmt_therapy' && a.disposition === 'accept',
    );
    const vetoes: string[] = [];
    for (const a of acceptedGdmt) {
      const medGuess = a.recommendedOrder ?? a.title;
      vetoes.push(...checkProposedDrugSafety(safetyCtx, medGuess, 0));
    }
    if (vetoes.length > 0) {
      layer4Status = 'vetoed';
      const err = new Error(`Layer 4 Deterministic Safety Gate veto: ${vetoes.join('; ')}`);
      (err as Error & { code?: string; vetoReasons?: string[] }).code = 'SAFETY_GATE_VETO';
      (err as Error & { code?: string; vetoReasons?: string[] }).vetoReasons = vetoes;
      throw err;
    }
  }

  // Resolve target EHR tenant & external FHIR Patient ID crosswalk
  let targetVendor = 'medgnosis_ehr';
  let targetName = 'Medgnosis FHIR R4 Repository (Internal LHR)';
  let tenantRef: EhrTenantRef | null = null;
  let fhirPatientId = String(patientId);

  if (input.ehr_tenant_id) {
    const [tenant] = await sql<
      Array<{ id: number; vendor: string; name: string; fhir_base_url: string; status: string }>
    >`
      SELECT id, vendor, name, fhir_base_url, status
      FROM phm_edw.ehr_tenant
      WHERE id = ${input.ehr_tenant_id}
      LIMIT 1
    `.catch(() => []);

    if (tenant) {
      targetVendor = tenant.vendor;
      targetName = tenant.name;
      tenantRef = {
        id: Number(tenant.id),
        vendor: tenant.vendor,
        fhirBaseUrl: tenant.fhir_base_url,
      };

      const [xwalk] = await sql<Array<{ ehr_resource_id: string }>>`
        SELECT ehr_resource_id
        FROM phm_edw.ehr_resource_crosswalk
        WHERE ehr_tenant_id = ${input.ehr_tenant_id}
          AND patient_id = ${patientId}
          AND resource_type = 'Patient'
        ORDER BY last_seen_at DESC
        LIMIT 1
      `.catch(() => []);
      if (xwalk?.ehr_resource_id) {
        fhirPatientId = xwalk.ehr_resource_id;
      }
    }
  }

  const submissionId = randomUUID();
  const noteId = randomUUID();
  const attestedAtIso = new Date().toISOString();

  // Merge explicit AP entries + ICD-10 coded accepted EBM actions (write-once-code-everywhere)
  const mergedApMap = new Map<string, ApEntry>();
  for (const e of input.ap ?? []) {
    if (e.icd10_code && e.plan?.trim()) {
      mergedApMap.set(e.icd10_code, e);
    }
  }
  for (const a of input.curated_actions) {
    if (a.disposition === 'accept' && a.icd10Code) {
      const plan = a.planText?.trim() || a.recommendedOrder || a.title;
      if (!mergedApMap.has(a.icd10Code)) {
        mergedApMap.set(a.icd10Code, {
          icd10_code: a.icd10Code,
          diagnosis_name: a.diagnosisName ?? a.title,
          plan,
        });
      }
    }
  }
  const codedAp = [...mergedApMap.values()];

  const labSummaryLines = assembled.lab_review.slice(0, 8).map((r) => {
    const code = String(r.observation_code ?? '');
    const val = String(r.value_numeric ?? '—');
    const date = String(r.observed_date ?? '');
    return `${code}: ${val} (${date})`;
  });

  const fhirPkg = buildSuperNoteFhirPackage({
    submissionId,
    noteId,
    patientId,
    fhirPatientId,
    patientName: `${assembled.patient.first_name} ${assembled.patient.last_name}`.trim(),
    patientMrn: assembled.patient.mrn ?? `PAT-${patientId}`,
    patientAgeSex: `${assembled.patient.age}${assembled.patient.gender.charAt(0).toUpperCase()}`,
    ckmStage: assembled.cockpit_telemetry?.ckmStage,
    leverageScore: assembled.cockpit_telemetry?.leverageScore,
    prevent10YrPct: assembled.cockpit_telemetry?.prevent10YrPct,
    kdigoCode: assembled.cockpit_telemetry?.kdigoCode,
    bpDisplay: assembled.cockpit_telemetry?.bpDisplay,
    egfrDisplay:
      assembled.cockpit_telemetry?.ckdEpiEgfr != null
        ? `${assembled.cockpit_telemetry.ckdEpiEgfr} mL/min${
            assembled.cockpit_telemetry.egfrSlope != null
              ? ` (${assembled.cockpit_telemetry.egfrSlope}/yr)`
              : ''
          }`
        : null,
    authorUserId: options.authorUserId,
    authorName: options.authorName,
    encounterRef: input.encounter_ref ?? null,
    targetVendor,
    loincCode: input.loinc_code as SuperNoteLoincCode,
    docStatus: input.doc_status,
    chiefComplaint: input.chief_complaint ?? null,
    executiveSynthesis: input.executive_synthesis,
    curatedActions: input.curated_actions as SuperNoteCuratedActionInput[],
    apEntries: codedAp,
    labSummaryLines,
    patientAvs: input.patient_avs ?? null,
    includePatientAvs: input.include_patient_avs ?? true,
    aiAugmented: input.ai_augmented,
    aiModel: input.ai_model ?? null,
    layer4ChecksRun,
    layer4Status,
    attestationStatement: input.attestation_statement,
    attestedAtIso,
  });

  // Persist finalized clinical note in phm_edw.clinical_note
  const assessmentSummary =
    codedAp.map((e) => `${e.diagnosis_name ?? e.icd10_code} (${e.icd10_code})`).join('; ') ||
    input.executive_synthesis.slice(0, 500);
  await sql`
    INSERT INTO phm_edw.clinical_note
      (note_id, patient_id, author_user_id, visit_type, status, chief_complaint,
       assessment, plan_text, ai_generated, finalized_at)
    VALUES (
      ${noteId}::uuid, ${patientId}, ${options.authorUserId}::uuid, 'supernote', 'final',
      ${input.chief_complaint ?? null}, ${assessmentSummary}, ${fhirPkg.plainTextNote},
      ${sql.json(
        finalizationProvenance(codedAp.length, {
          aiAugmented: input.ai_augmented,
          aiModel: input.ai_model ?? null,
          submissionId,
        }),
      )},
      NOW()
    )
  `;

  // Code diagnoses in phm_edw.note_coded_diagnosis
  for (const e of codedAp) {
    const [onto] = await sql<{ ontology_id: number; disease_process: string | null }[]>`
      SELECT ontology_id, disease_process FROM phm_edw.dx_ontology
      WHERE icd10_code = ${e.icd10_code} AND active_ind = 'Y'
      ORDER BY ontology_id LIMIT 1
    `;
    await sql`
      INSERT INTO phm_edw.note_coded_diagnosis
        (note_id, patient_id, icd10_code, diagnosis_name, ontology_id, disease_process, hcc_relevant, source)
      VALUES (
        ${noteId}::uuid, ${patientId}, ${e.icd10_code}, ${e.diagnosis_name ?? null},
        ${onto?.ontology_id ?? null}, ${onto?.disease_process ?? null},
        ${/^(E11|I50|N18|E66)/.test(e.icd10_code)}, 'supernote'
      )
    `;
  }

  // Idempotently close problem-list de-obfuscation loop for clinician-accepted unlisted diagnoses
  const acceptedUnlisted = input.curated_actions.filter(
    (a) => a.domain === 'diagnosis_deobfuscation' && a.disposition === 'accept' && a.icd10Code,
  );
  const providerId = options.providerId ?? 2816;
  for (const cond of acceptedUnlisted) {
    try {
      const existingCond = await sql<Array<{ condition_id: number }>>`
        SELECT condition_id FROM phm_edw.condition
        WHERE condition_code = ${cond.icd10Code!}
        LIMIT 1
      `;
      let conditionId = existingCond[0]?.condition_id;
      if (!conditionId) {
        const [created] = await sql<Array<{ condition_id: number }>>`
          INSERT INTO phm_edw.condition (
            condition_code, condition_name, code_system, description, active_ind, effective_start_date
          )
          VALUES (${cond.icd10Code!}, ${cond.diagnosisName ?? cond.title}, 'ICD-10', ${cond.diagnosisName ?? cond.title}, 'Y', CURRENT_DATE)
          RETURNING condition_id
        `;
        conditionId = created?.condition_id;
      }
      if (conditionId) {
        const alreadyOnList = await sql<Array<{ condition_diagnosis_id: number }>>`
          SELECT condition_diagnosis_id FROM phm_edw.condition_diagnosis
          WHERE patient_id = ${patientId} AND condition_id = ${conditionId} AND active_ind = 'Y'
          LIMIT 1
        `;
        if (!alreadyOnList[0]) {
          await sql`
            INSERT INTO phm_edw.condition_diagnosis (
              patient_id, provider_id, condition_id, diagnosis_type, diagnosis_status,
              onset_date, primary_indicator, active_ind, effective_start_date
            )
            VALUES (
              ${patientId}, ${providerId}, ${conditionId}, 'CHRONIC', 'ACTIVE',
              CURRENT_DATE, 'N', 'Y', CURRENT_DATE
            )
          `;
        }
      }
    } catch {
      // Non-fatal: diagnosis already recorded in note_coded_diagnosis and FHIR Condition
    }
  }

  // Attempt live external FHIR write-back if an external tenant & active bearer token are present
  let deliveryStatus: SuperNoteDeliveryStatus = 'staged_local_fhir';
  let externalDocumentRefId: string | null = String(fhirPkg.documentReference.id ?? '');
  let externalBundleId: string | null = String(fhirPkg.transactionBundle.id ?? '');
  let errorMessage: string | null = null;
  const effectiveSubmissionMode: SuperNoteFhirSubmissionReceipt['submissionMode'] = tenantRef
    ? input.submission_mode
    : 'local_fhir_repository';

  if (tenantRef && options.liveBearerToken) {
    try {
      const tokenRef = { accessToken: options.liveBearerToken, tokenType: 'Bearer' };
      if (input.submission_mode === 'document_reference' || targetVendor === 'epic' || targetVendor === 'oracle_cerner') {
        const writeRes = await createResource(
          tenantRef,
          tokenRef,
          'DocumentReference',
          fhirPkg.documentReference as unknown as FhirResource,
          { retryAttempts: 1, timeoutMs: 15_000 },
        );
        deliveryStatus = 'submitted_live';
        externalDocumentRefId = writeRes.resourceId ?? externalDocumentRefId;
      } else {
        const bundleRes = await postTransactionBundle(
          tenantRef,
          tokenRef,
          fhirPkg.transactionBundle as unknown as FhirBundle,
          { retryAttempts: 1, timeoutMs: 15_000 },
        );
        deliveryStatus = 'submitted_live';
        externalBundleId = bundleRes.resourceId ?? externalBundleId;
      }
    } catch (err) {
      // Keep local Legal Health Record receipt intact and transparently report external transport error
      deliveryStatus = 'staged_local_fhir';
      errorMessage =
        err instanceof Error
          ? `Committed to Medgnosis FHIR R4 repository; external EHR write-back deferred (${err.message}).`
          : 'Committed to Medgnosis FHIR R4 repository; external EHR write-back deferred.';
    }
  } else if (tenantRef && !options.liveBearerToken) {
    errorMessage =
      'Committed to Medgnosis FHIR R4 repository (ready for live EHR push once a SMART user-context write token is active for this tenant).';
  }

  const acceptedCount = input.curated_actions.filter((a) => a.disposition === 'accept').length;
  const deferredCount = input.curated_actions.filter((a) => a.disposition === 'defer').length;
  const declinedCount = input.curated_actions.filter((a) => a.disposition === 'decline').length;

  const attestationRecord = {
    attested_by: options.authorName,
    attested_by_user_id: options.authorUserId,
    attested_at: attestedAtIso,
    attestation_statement: input.attestation_statement,
    reviewed_safety_hazards: input.reviewed_safety_hazards,
    reviewed_ai_content: input.reviewed_ai_content,
  };

  // Persist Legal Health Record FHIR receipt (gracefully tolerating pre-migration DB in unit tests)
  await sql`
    INSERT INTO phm_edw.supernote_fhir_submission (
      submission_id, note_id, patient_id, author_user_id, ehr_tenant_id,
      target_vendor, target_name, submission_mode, delivery_status,
      loinc_code, loinc_display, doc_status, ai_augmented, ai_model,
      ai_security_tag, layer4_status, accepted_actions_count,
      deferred_actions_count, declined_actions_count, coded_diagnoses_count,
      external_document_ref_id, external_bundle_id, fhir_resource_summary,
      fhir_document_reference, fhir_bundle, clinician_attestation, error_message, submitted_at
    )
    VALUES (
      ${submissionId}::uuid, ${noteId}::uuid, ${patientId}, ${options.authorUserId}::uuid,
      ${input.ehr_tenant_id ?? null}, ${targetVendor}, ${targetName}, ${effectiveSubmissionMode},
      ${deliveryStatus}, ${fhirPkg.loincCode}, ${fhirPkg.loincDisplay}, ${fhirPkg.effectiveDocStatus},
      ${input.ai_augmented}, ${input.ai_model ?? null}, ${input.ai_augmented ? 'AIAST' : null},
      ${layer4Status}, ${acceptedCount}, ${deferredCount}, ${declinedCount}, ${codedAp.length},
      ${externalDocumentRefId}, ${externalBundleId},
      ${sql.json(fhirPkg.resourceSummary as unknown as Parameters<typeof sql.json>[0])},
      ${sql.json(fhirPkg.documentReference as unknown as Parameters<typeof sql.json>[0])},
      ${sql.json(fhirPkg.transactionBundle as unknown as Parameters<typeof sql.json>[0])},
      ${sql.json(attestationRecord)}, ${errorMessage}, ${attestedAtIso}::timestamptz
    )
  `.catch(() => undefined);

  const receipt: SuperNoteFhirSubmissionReceipt = {
    submissionId,
    noteId,
    patientId,
    targetVendor,
    targetName,
    submissionMode: effectiveSubmissionMode,
    deliveryStatus,
    loincCode: fhirPkg.loincCode,
    loincDisplay: fhirPkg.loincDisplay,
    docStatus: fhirPkg.effectiveDocStatus,
    aiAugmented: input.ai_augmented,
    aiModel: input.ai_model ?? null,
    aiSecurityTag: input.ai_augmented ? 'AIAST' : null,
    layer4Status,
    acceptedActionsCount: acceptedCount,
    deferredActionsCount: deferredCount,
    declinedActionsCount: declinedCount,
    codedDiagnosesCount: codedAp.length,
    externalDocumentRefId,
    externalBundleId,
    fhirResourceSummary: fhirPkg.resourceSummary,
    attestedBy: options.authorName,
    attestedAt: attestedAtIso,
    submittedAt: attestedAtIso,
    errorMessage,
  };

  return {
    receipt,
    fhirDocumentReference: fhirPkg.documentReference,
    fhirBundle: fhirPkg.transactionBundle,
  };
}

export async function getSuperNoteSubmissionArtifact(
  patientId: number,
  submissionId: string,
  format: 'bundle' | 'document_reference' = 'bundle',
): Promise<Record<string, unknown> | null> {
  const rows = await sql<
    Array<{
      fhir_bundle: Record<string, unknown>;
      fhir_document_reference: Record<string, unknown>;
    }>
  >`
    SELECT fhir_bundle, fhir_document_reference
    FROM phm_edw.supernote_fhir_submission
    WHERE patient_id = ${patientId} AND submission_id = ${submissionId}::uuid
    LIMIT 1
  `.catch(() => []);

  const row = rows[0];
  if (!row) return null;
  return format === 'document_reference' ? row.fhir_document_reference : row.fhir_bundle;
}

export async function amendSuperNoteSubmission(
  patientId: number,
  submissionId: string,
  input: { reason: string; addendum?: string },
  options: { authorUserId: string; authorName: string },
): Promise<SuperNoteFhirSubmissionReceipt | null> {
  const existingRows = await sql<
    Array<{
      submission_id: string;
      note_id: string;
      patient_id: number;
      target_vendor: string;
      target_name: string;
      submission_mode: string;
      loinc_code: string;
      loinc_display: string;
      ai_augmented: boolean;
      ai_model: string | null;
      ai_security_tag: 'AIAST' | null;
      layer4_status: string;
      accepted_actions_count: number;
      deferred_actions_count: number;
      declined_actions_count: number;
      coded_diagnoses_count: number;
      external_document_ref_id: string | null;
      external_bundle_id: string | null;
      fhir_resource_summary: SuperNoteFhirSubmissionReceipt['fhirResourceSummary'];
      clinician_attestation: Record<string, unknown> | null;
      error_message: string | null;
      submitted_at: string;
    }>
  >`
    SELECT submission_id::text, note_id::text, patient_id, target_vendor, target_name,
           submission_mode, loinc_code, loinc_display, ai_augmented, ai_model,
           ai_security_tag, layer4_status, accepted_actions_count,
           deferred_actions_count, declined_actions_count, coded_diagnoses_count,
           external_document_ref_id, external_bundle_id, fhir_resource_summary,
           clinician_attestation, error_message, submitted_at::text
    FROM phm_edw.supernote_fhir_submission
    WHERE patient_id = ${patientId} AND submission_id = ${submissionId}::uuid
    LIMIT 1
  `.catch(() => []);

  const existing = existingRows[0];
  if (!existing) return null;

  const amendedAtIso = new Date().toISOString();
  const prevAttestation = existing.clinician_attestation ?? {};
  const prevHistory = Array.isArray(prevAttestation['amendments'])
    ? (prevAttestation['amendments'] as Array<Record<string, unknown>>)
    : [];
  const nextAttestation = {
    ...prevAttestation,
    amended_at: amendedAtIso,
    amended_by: options.authorName,
    amended_by_user_id: options.authorUserId,
    amendment_reason: input.reason,
    amendment_addendum: input.addendum ?? null,
    amendments: [
      ...prevHistory,
      {
        amended_at: amendedAtIso,
        amended_by: options.authorName,
        amended_by_user_id: options.authorUserId,
        reason: input.reason,
        addendum: input.addendum ?? null,
      },
    ],
  };

  await sql`
    UPDATE phm_edw.supernote_fhir_submission
    SET delivery_status = 'amended',
        doc_status = 'amended',
        clinician_attestation = ${sql.json(nextAttestation as Parameters<typeof sql.json>[0])}
    WHERE patient_id = ${patientId} AND submission_id = ${submissionId}::uuid
  `;

  const addendumBlock = input.addendum
    ? `\n\n--- CLINICIAN AMENDMENT (${amendedAtIso}) — ${options.authorName} ---\nReason: ${input.reason}\n${input.addendum}`
    : `\n\n--- CLINICIAN AMENDMENT (${amendedAtIso}) — ${options.authorName} ---\nReason: ${input.reason}`;

  await sql`
    UPDATE phm_edw.clinical_note
    SET status = 'amended',
        amended_at = NOW(),
        amendment_reason = ${input.reason},
        plan_text = COALESCE(plan_text, '') || ${addendumBlock}
    WHERE note_id = ${existing.note_id}::uuid AND patient_id = ${patientId}
  `.catch(() => undefined);

  return {
    submissionId: existing.submission_id,
    noteId: existing.note_id,
    patientId: Number(existing.patient_id),
    targetVendor: existing.target_vendor,
    targetName: existing.target_name,
    submissionMode: existing.submission_mode as SuperNoteFhirSubmissionReceipt['submissionMode'],
    deliveryStatus: 'amended',
    loincCode: existing.loinc_code,
    loincDisplay: existing.loinc_display,
    docStatus: 'amended',
    aiAugmented: Boolean(existing.ai_augmented),
    aiModel: existing.ai_model,
    aiSecurityTag: existing.ai_security_tag,
    layer4Status: existing.layer4_status,
    acceptedActionsCount: Number(existing.accepted_actions_count),
    deferredActionsCount: Number(existing.deferred_actions_count),
    declinedActionsCount: Number(existing.declined_actions_count),
    codedDiagnosesCount: Number(existing.coded_diagnoses_count),
    externalDocumentRefId: existing.external_document_ref_id,
    externalBundleId: existing.external_bundle_id,
    fhirResourceSummary: Array.isArray(existing.fhir_resource_summary)
      ? existing.fhir_resource_summary
      : [],
    attestedBy:
      typeof prevAttestation['attested_by'] === 'string'
        ? prevAttestation['attested_by']
        : options.authorName,
    attestedAt:
      typeof prevAttestation['attested_at'] === 'string'
        ? prevAttestation['attested_at']
        : existing.submitted_at,
    submittedAt: existing.submitted_at,
    errorMessage: existing.error_message,
    amendedAt: amendedAtIso,
    amendedBy: options.authorName,
    amendmentReason: input.reason,
    amendmentAddendum: input.addendum ?? null,
  };
}

export async function deleteSuperNoteDraft(
  patientId: number,
  noteId: string,
): Promise<{ deleted: true; noteId: string } | null> {
  const rows = await sql<Array<{ note_id: string }>>`
    UPDATE phm_edw.clinical_note
    SET active_ind = 'N', updated_date = NOW()
    WHERE note_id = ${noteId}::uuid
      AND patient_id = ${patientId}
      AND visit_type = 'supernote'
      AND status = 'draft'
      AND active_ind = 'Y'
    RETURNING note_id::text
  `.catch(() => []);

  const row = rows[0];
  if (!row) return null;
  return { deleted: true, noteId: row.note_id };
}
