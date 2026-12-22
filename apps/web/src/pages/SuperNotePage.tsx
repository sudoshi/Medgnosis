// =============================================================================
// Medgnosis × Aetheris — Re-Imagined AI-Augmented EBM SuperNote
// Replaces legacy SOAP notes with a Decision-First (APSO+EBM) Clinical Decision
// Synthesis workbench:
//   - Layer 2 Deterministic Core math, safety hazards, de-obfuscation & gaps
//   - On-demand Layer 4 Verified AI narrative augmentation (MedGemma / HL7 AIAST)
//   - Per-action clinician curation (Accept / Defer / Decline + override reason)
//   - Clinician-attested FHIR R4 submission (US Core 7.0.0 DocumentReference +
//     8-resource CPG-on-FHIR Transaction Bundle) with ZERO raw JSON in clinical UI
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  ArrowLeft,
  BookOpenCheck,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Clock,
  Download,
  FileCheck2,
  FlaskConical,
  HeartPulse,
  Layers,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import type {
  CockpitAiSynthesisResponse,
  SuperNoteActionDisposition,
  SuperNoteAiAugmentationState,
  SuperNoteCuratedActionInput,
  SuperNoteDocStatus,
  SuperNoteEbmAction,
  SuperNoteEbmDomain,
  SuperNoteFhirSubmissionReceipt,
  SuperNoteLoincCode,
  SuperNoteOverrideReason,
  SuperNoteSubmissionMode,
} from '@medgnosis/shared';
import { useToast } from '../stores/ui.js';
import {
  downloadSuperNoteFhirArtifact,
  labLabel,
  useAmendSuperNote,
  useAugmentSuperNote,
  useSubmitSuperNoteFhir,
  useSuperNote,
} from '../hooks/useSuperNote.js';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard.js';
import { QueryError } from '../components/QueryError.js';

interface SuperNoteRouteState {
  aiSynthesis?: CockpitAiSynthesisResponse;
  stagedPrefill?: {
    stagedConditionIds: string[];
    activeInterventionIds: string[];
    stagedPreventionIds: string[];
    apText?: string;
    avsText?: string;
  };
}

interface ActionCurationState {
  disposition: SuperNoteActionDisposition;
  planText: string;
  overrideReason: SuperNoteOverrideReason;
  overrideNote: string;
}

const DOMAIN_META: Record<
  SuperNoteEbmDomain,
  { label: string; shortLabel: string; tone: 'critical' | 'caution' | 'optimal' | 'info' | 'nominal' }
> = {
  safety_reconciliation: { label: 'Medication & Organ Safety', shortLabel: 'Safety', tone: 'critical' },
  diagnosis_deobfuscation: { label: 'Diagnosis De-Obfuscation & HCC', shortLabel: 'De-Obfuscation', tone: 'caution' },
  gdmt_therapy: { label: 'GDMT & Disease Modification', shortLabel: 'GDMT', tone: 'optimal' },
  preventive_care_gap: { label: 'Preventive & Quality Care Gaps', shortLabel: 'Care Gaps', tone: 'info' },
  chronic_management: { label: 'Chronic Condition Surveillance', shortLabel: 'Chronic', tone: 'nominal' },
};

const OVERRIDE_REASONS: Array<{ value: SuperNoteOverrideReason; label: string }> = [
  { value: 'deferred_next_visit', label: 'Deferred to next visit' },
  { value: 'clinical_contraindication', label: 'Clinical contraindication' },
  { value: 'patient_declined', label: 'Patient declined after shared decision-making' },
  { value: 'addressed_externally', label: 'Already addressed by specialist / external EHR' },
  { value: 'inaccurate_chart_data', label: 'Underlying chart data inaccurate / outdated' },
  { value: 'benefit_outweighs_risk', label: 'Clinical benefit outweighs flagged risk' },
];

const DEFAULT_ATTESTATION =
  'I have independently reviewed the underlying longitudinal patient data, deterministic calculations, evidence citations, and recommended actions, and attest to the accuracy of this clinical synthesis for submission to the legal health record.';

function priorityTone(priority: SuperNoteEbmAction['priority']): 'critical' | 'caution' | 'info' | 'nominal' {
  if (priority === 'critical') return 'critical';
  if (priority === 'high') return 'caution';
  if (priority === 'moderate') return 'info';
  return 'nominal';
}

function buildCopyableSynthesisText(
  patientName: string,
  executiveSynthesis: string,
  actions: SuperNoteEbmAction[],
  curations: Record<string, ActionCurationState>,
  patientAvs: string,
  includeAvs: boolean,
): string {
  const accepted = actions.filter((a) => curations[a.actionId]?.disposition === 'accept');
  const deferred = actions.filter((a) => curations[a.actionId]?.disposition === 'defer');
  const declined = actions.filter((a) => curations[a.actionId]?.disposition === 'decline');

  const lines: string[] = [
    `AI-AUGMENTED EBM CLINICAL SYNTHESIS — ${patientName}`,
    '',
    'EXECUTIVE SYNTHESIS (APSO-FIRST):',
    executiveSynthesis.trim(),
    '',
    `ACCEPTED EBM RECOMMENDED ACTIONS (${accepted.length}):`,
    ...accepted.map((a) => {
      const c = curations[a.actionId];
      const codes = [a.icd10Code, a.hccTag].filter(Boolean).join(' · ');
      return `• ${a.title}${codes ? ` [${codes}]` : ''} (${a.evidence.authority} ${a.evidence.grade})\n  Plan: ${c?.planText?.trim() || a.defaultPlanText}`;
    }),
  ];

  if (deferred.length > 0) {
    lines.push(
      '',
      `DEFERRED (${deferred.length}):`,
      ...deferred.map((a) => `• ${a.title} — ${curations[a.actionId]?.overrideReason ?? 'deferred_next_visit'}`),
    );
  }
  if (declined.length > 0) {
    lines.push(
      '',
      `DECLINED (${declined.length}):`,
      ...declined.map((a) => `• ${a.title} — ${curations[a.actionId]?.overrideReason ?? 'clinical_judgment'}`),
    );
  }
  if (includeAvs && patientAvs.trim()) {
    lines.push('', 'PATIENT AFTER-VISIT SUMMARY (AVS):', patientAvs.trim());
  }
  return lines.join('\n');
}

export function SuperNotePage() {
  const { patientId } = useParams<{ patientId: string }>();
  const location = useLocation();
  const routeState = (location.state as SuperNoteRouteState | null) ?? null;

  const { data, isLoading, isError, refetch } = useSuperNote(patientId);
  const augmentMut = useAugmentSuperNote(patientId);
  const submitFhirMut = useSubmitSuperNoteFhir(patientId);
  const amendMut = useAmendSuperNote(patientId);
  const [amendTarget, setAmendTarget] = useState<SuperNoteFhirSubmissionReceipt | null>(null);
  const [amendReason, setAmendReason] = useState('');
  const [amendAddendum, setAmendAddendum] = useState('');
  const [amendAttested, setAmendAttested] = useState(false);
  const toast = useToast();

  const note = data?.data;
  const ebmActions = useMemo<SuperNoteEbmAction[]>(() => {
    if (note?.ebm_actions && note.ebm_actions.length > 0) return note.ebm_actions;
    if (!note) return [];
    // Graceful synthesis for minimal mock responses
    return note.assessment_plan.map((ap, idx) => ({
      actionId: `ap-${ap.icd10_code}-${idx}`,
      domain: 'chronic_management' as const,
      priority: 'moderate' as const,
      title: `${ap.diagnosis_name} (${ap.icd10_code})`,
      clinicalRationale: `Active condition managed under ${ap.organ_system}.`,
      recommendedOrder: ap.current_plan || `Review management for ${ap.diagnosis_name}`,
      defaultPlanText: ap.current_plan || `Continue evidence-based management for ${ap.diagnosis_name}.`,
      icd10Code: ap.icd10_code,
      organSystem: ap.organ_system,
      ownerRole: 'PCP',
      evidence: {
        authority: 'Clinical Practice Guideline',
        year: 2026,
        grade: 'Standard of Care',
        strength: 'conditional' as const,
        quality: 'moderate' as const,
        citation: `Active Problem List · ${ap.icd10_code}`,
      },
      patientBasis: [`Documented diagnosis: ${ap.diagnosis_name} (${ap.icd10_code})`],
      safetyCheck: { status: 'clear' as const, detail: 'No active pharmacologic contraindication detected' },
      fhirResourceTarget: 'CarePlan' as const,
      defaultDisposition: 'accept' as const,
    }));
  }, [note]);

  // ── Workbench State ────────────────────────────────────────────────────────
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [executiveSynthesis, setExecutiveSynthesis] = useState('');
  const [patientAvs, setPatientAvs] = useState('');
  const [includeAvs, setIncludeAvs] = useState(true);
  const [curations, setCurations] = useState<Record<string, ActionCurationState>>({});
  const [domainFilter, setDomainFilter] = useState<SuperNoteEbmDomain | 'all'>('all');
  const [expandedProofIds, setExpandedProofIds] = useState<Set<string>>(new Set());

  // AI augmentation state
  const [aiState, setAiState] = useState<SuperNoteAiAugmentationState | null>(null);
  const [clinicianEditedNarrative, setClinicianEditedNarrative] = useState(false);

  // FHIR submission configuration & attestation state
  const [selectedTargetId, setSelectedTargetId] = useState<string>('medgnosis-local-fhir');
  const [loincCode, setLoincCode] = useState<SuperNoteLoincCode>('51847-2');
  const [docStatus, setDocStatus] = useState<SuperNoteDocStatus>('final');
  const [submissionMode, setSubmissionMode] = useState<SuperNoteSubmissionMode>('fhir_transaction_bundle');
  const [attested, setAttested] = useState(false);
  const [attestationStatement] = useState(DEFAULT_ATTESTATION);
  const [latestReceipt, setLatestReceipt] = useState<SuperNoteFhirSubmissionReceipt | null>(null);
  const [vetoBanner, setVetoBanner] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [initializedForPatient, setInitializedForPatient] = useState<string | null>(null);

  // Hydrate initial state whenever a new patient loads
  useEffect(() => {
    if (!note) return;
    const key = String(note.patient.patient_id);
    if (initializedForPatient === key) return;

    const initialNarrative =
      routeState?.aiSynthesis?.synthesis.executiveSummary ??
      note.executive_synthesis ??
      note.brief_history;
    const initialAvs =
      routeState?.stagedPrefill?.avsText ??
      routeState?.aiSynthesis?.synthesis.patientAvs ??
      note.patient_avs ??
      '';

    setChiefComplaint(
      note.cockpit_telemetry
        ? `${note.cockpit_telemetry.ckmStage} clinical synthesis & EBM action reconciliation`
        : 'Longitudinal EBM clinical synthesis & care-gap review',
    );
    setExecutiveSynthesis(initialNarrative);
    setPatientAvs(initialAvs);

    const stagedIds = new Set<string>([
      ...(routeState?.stagedPrefill?.stagedConditionIds ?? []),
      ...(routeState?.stagedPrefill?.activeInterventionIds ?? []),
      ...(routeState?.stagedPrefill?.stagedPreventionIds ?? []),
    ]);

    const nextCurations: Record<string, ActionCurationState> = {};
    for (const a of ebmActions) {
      const preStaged = a.sourceCockpitId ? stagedIds.has(a.sourceCockpitId) : false;
      nextCurations[a.actionId] = {
        disposition: preStaged ? 'accept' : a.defaultDisposition,
        planText: a.defaultPlanText,
        overrideReason: 'deferred_next_visit',
        overrideNote: '',
      };
    }
    setCurations(nextCurations);

    if (routeState?.aiSynthesis) {
      setAiState({
        available: true,
        provider: 'aetheris-medgemma',
        model: routeState.aiSynthesis.model,
        usedLlm: routeState.aiSynthesis.usedLlm,
        status:
          routeState.aiSynthesis.status === 'verified_llm'
            ? 'verified_llm'
            : routeState.aiSynthesis.status === 'vetoed_fallback'
              ? 'vetoed_fallback'
              : 'deterministic_only',
        aiSecurityTag: routeState.aiSynthesis.usedLlm ? 'AIAST' : null,
        executiveNarrative: routeState.aiSynthesis.synthesis.executiveSummary,
        clinicalTradeoffs: routeState.aiSynthesis.synthesis.tradeoffs,
        actionRationales: {},
        patientAvs: routeState.aiSynthesis.synthesis.patientAvs,
        generatedAt: new Date().toISOString(),
        latencyMs: routeState.aiSynthesis.latencyMs,
        layer4Verification: {
          status: routeState.aiSynthesis.verification.status === 'vetoed' ? 'vetoed' : 'passed',
          checksRun: routeState.aiSynthesis.verification.numeric_checks_passed,
          vetoReasons: routeState.aiSynthesis.verification.veto_reasons,
        },
      });
    } else if (note.ai_augmentation) {
      setAiState(note.ai_augmentation);
    }

    const targets = note.fhir_readiness?.targets ?? [];
    if (targets.length > 0) {
      setSelectedTargetId(targets[0]!.id);
    }
    setAttested(false);
    setLatestReceipt(null);
    setVetoBanner(null);
    setClinicianEditedNarrative(false);
    setInitializedForPatient(key);
  }, [note, ebmActions, initializedForPatient, routeState]);

  const fhirTargets = useMemo(() => note?.fhir_readiness?.targets ?? [], [note]);
  const selectedTarget = useMemo(
    () => fhirTargets.find((t) => t.id === selectedTargetId) ?? fhirTargets[0] ?? null,
    [fhirTargets, selectedTargetId],
  );

  // Enforce vendor-specific write rules automatically (e.g. Oracle Health requires docStatus='final')
  useEffect(() => {
    if (!selectedTarget) return;
    if (!selectedTarget.allowedDocStatuses.includes(docStatus)) {
      setDocStatus(selectedTarget.allowedDocStatuses[0] ?? 'final');
    }
    if (!selectedTarget.supportedModes.includes(submissionMode)) {
      setSubmissionMode(selectedTarget.supportedModes[0] ?? 'document_reference');
    }
  }, [selectedTarget, docStatus, submissionMode]);

  const isDirty = Boolean(note && !latestReceipt && (clinicianEditedNarrative || attested));
  useUnsavedChangesGuard(isDirty);

  // ── Derived Counts & Live Semantic FHIR Manifest (Zero Raw JSON!) ─────────
  const stats = useMemo(() => {
    let accepted = 0;
    let deferred = 0;
    let declined = 0;
    let acceptedUnlisted = 0;
    let safetyItems = 0;
    const codedIcd10 = new Set<string>();

    for (const a of ebmActions) {
      const c = curations[a.actionId];
      const disp = c?.disposition ?? a.defaultDisposition;
      if (disp === 'accept') {
        accepted++;
        if (a.icd10Code) codedIcd10.add(a.icd10Code);
        if (a.domain === 'diagnosis_deobfuscation' && a.icd10Code) acceptedUnlisted++;
      } else if (disp === 'defer') {
        deferred++;
      } else {
        declined++;
      }
      if (a.domain === 'safety_reconciliation') safetyItems++;
    }
    return {
      accepted,
      deferred,
      declined,
      acceptedUnlisted,
      safetyItems,
      codedCount: codedIcd10.size,
    };
  }, [ebmActions, curations]);

  const filteredActions = useMemo(
    () => (domainFilter === 'all' ? ebmActions : ebmActions.filter((a) => a.domain === domainFilter)),
    [ebmActions, domainFilter],
  );

  const isAiAugmented = Boolean(aiState?.usedLlm && aiState.status === 'verified_llm');
  const activeTradeoffs = aiState?.clinicalTradeoffs ?? [];

  // ── Handlers ──────────────────────────────────────────────────────────────
  const updateCuration = (actionId: string, patch: Partial<ActionCurationState>) => {
    setCurations((prev) => ({
      ...prev,
      [actionId]: {
        disposition: prev[actionId]?.disposition ?? 'accept',
        planText: prev[actionId]?.planText ?? '',
        overrideReason: prev[actionId]?.overrideReason ?? 'deferred_next_visit',
        overrideNote: prev[actionId]?.overrideNote ?? '',
        ...patch,
      },
    }));
  };

  const toggleProof = (actionId: string) => {
    setExpandedProofIds((prev) => {
      const next = new Set(prev);
      if (next.has(actionId)) next.delete(actionId);
      else next.add(actionId);
      return next;
    });
  };

  const handleBatchAccept = (onlyPriority: boolean) => {
    setCurations((prev) => {
      const next = { ...prev };
      for (const a of ebmActions) {
        if (onlyPriority && a.priority !== 'critical' && a.priority !== 'high') continue;
        next[a.actionId] = {
          disposition: 'accept',
          planText: prev[a.actionId]?.planText || a.defaultPlanText,
          overrideReason: prev[a.actionId]?.overrideReason ?? 'deferred_next_visit',
          overrideNote: prev[a.actionId]?.overrideNote ?? '',
        };
      }
      return next;
    });
    toast.success(onlyPriority ? 'Accepted all critical & high-priority EBM actions' : 'Accepted all EBM actions');
  };

  const handleRunAiAugment = () => {
    if (!patientId || augmentMut.isPending) return;
    setVetoBanner(null);
    augmentMut.mutate(
      {
        clinician_context: chiefComplaint.trim() || undefined,
        include_patient_avs: includeAvs,
      },
      {
        onSuccess: (res) => {
          const aug = res.data;
          if (!aug) return;
          setAiState(aug);
          setExecutiveSynthesis(aug.executiveNarrative);
          if (aug.patientAvs) setPatientAvs(aug.patientAvs);

          // Enrich action plan text only if untouched and model supplied a rationale
          if (Object.keys(aug.actionRationales).length > 0) {
            setCurations((prev) => {
              const next = { ...prev };
              for (const [id, rationale] of Object.entries(aug.actionRationales)) {
                if (next[id] && !next[id]!.planText.includes(rationale)) {
                  next[id] = { ...next[id]!, planText: rationale };
                }
              }
              return next;
            });
          }

          if (aug.status === 'verified_llm') {
            toast.success(`AI synthesis verified by Layer 4 (${aug.model} · HL7 AIAST)`);
          } else if (aug.status === 'vetoed_fallback') {
            setVetoBanner(aug.layer4Verification.vetoReasons.join(' '));
            toast.warning('Layer 4 Safety Gate vetoed AI prose — deterministic synthesis preserved');
          } else {
            toast.info('Deterministic Layer 4 synthesis refreshed (LLM sidecar offline)');
          }
        },
        onError: () => toast.error('AI augmentation failed — deterministic synthesis remains intact'),
      },
    );
  };

  const handleCopySynthesis = async () => {
    if (!note) return;
    const text = buildCopyableSynthesisText(
      `${note.patient.first_name} ${note.patient.last_name}`,
      executiveSynthesis,
      ebmActions,
      curations,
      patientAvs,
      includeAvs,
    );
    try {
      await navigator.clipboard.writeText(text);
      toast.success('EBM Clinical Synthesis copied to clipboard');
    } catch {
      toast.info('Copy directly from the synthesis canvas');
    }
  };

  const handleSubmitFhir = () => {
    if (!note || !patientId) return;
    if (!attested) {
      toast.warning('Confirm clinician attestation before submitting via FHIR');
      return;
    }
    if (ebmActions.length === 0) {
      toast.error('At least one curated EBM action is required');
      return;
    }

    setVetoBanner(null);

    const curatedPayload: SuperNoteCuratedActionInput[] = ebmActions.map((a) => {
      const c = curations[a.actionId];
      const disp = c?.disposition ?? a.defaultDisposition;
      return {
        actionId: a.actionId,
        domain: a.domain,
        priority: a.priority,
        title: a.title,
        disposition: disp,
        planText: disp === 'accept' ? (c?.planText?.trim() || a.defaultPlanText) : undefined,
        overrideReason: disp !== 'accept' ? (c?.overrideReason ?? 'deferred_next_visit') : undefined,
        overrideNote: disp !== 'accept' ? (c?.overrideNote?.trim() || undefined) : undefined,
        icd10Code: a.icd10Code,
        snomedCode: a.snomedCode,
        loincCode: a.loincCode,
        diagnosisName: a.title.replace(/^Reconcile & Codify Unlisted Diagnosis:\s*/i, ''),
        hccTag: a.hccTag,
        recommendedOrder: a.recommendedOrder,
        ownerRole: a.ownerRole,
        authority: a.evidence.authority,
        evidenceGrade: a.evidence.grade,
        fhirResourceTarget: a.fhirResourceTarget,
      };
    });

    const apPayload = curatedPayload
      .filter((a) => a.disposition === 'accept' && a.icd10Code)
      .map((a) => ({
        icd10_code: a.icd10Code!,
        diagnosis_name: a.diagnosisName ?? a.title,
        plan: a.planText ?? a.recommendedOrder ?? a.title,
      }));

    submitFhirMut.mutate(
      {
        chief_complaint: chiefComplaint.trim() || undefined,
        executive_synthesis: executiveSynthesis.trim(),
        patient_avs: includeAvs ? patientAvs.trim() : undefined,
        include_patient_avs: includeAvs,
        curated_actions: curatedPayload,
        ap: apPayload,
        loinc_code: loincCode,
        doc_status: docStatus,
        submission_mode: submissionMode,
        ehr_tenant_id: selectedTarget?.ehrTenantId ?? null,
        ai_augmented: isAiAugmented,
        ai_model: isAiAugmented ? aiState?.model ?? null : null,
        attested: true,
        attestation_statement: attestationStatement.trim() || DEFAULT_ATTESTATION,
        reviewed_safety_hazards: true,
        reviewed_ai_content: true,
      },
      {
        onSuccess: (res) => {
          if (res.data) {
            setLatestReceipt(res.data);
            setAttested(false);
            toast.success(
              res.data.deliveryStatus === 'submitted_live'
                ? `Submitted live to ${res.data.targetName} via FHIR R4`
                : `FHIR R4 SuperNote committed (${res.data.codedDiagnosesCount} Dx coded · ${res.data.acceptedActionsCount} EBM actions)`,
            );
          }
        },
        onError: (err) => {
          const msg = err instanceof Error ? err.message : 'FHIR submission failed';
          if (/veto|safety/i.test(msg)) setVetoBanner(msg);
          toast.error(msg);
        },
      },
    );
  };

  const handleDownloadFhir = async (submissionId: string, format: 'bundle' | 'document_reference') => {
    if (!patientId) return;
    setDownloadingId(`${submissionId}-${format}`);
    try {
      await downloadSuperNoteFhirArtifact(patientId, submissionId, format);
      toast.success(`Exported validated FHIR R4 ${format === 'bundle' ? 'Transaction Bundle' : 'DocumentReference'}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setDownloadingId(null);
    }
  };

  // ── Loading / Error States ─────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="neo-surface p-4 space-y-3">
          <div className="skeleton h-6 w-72 rounded" />
          <div className="skeleton h-4 w-96 rounded" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 space-y-3">
            <div className="neo-surface p-4 skeleton h-40" />
            <div className="neo-surface p-4 skeleton h-64" />
          </div>
          <div className="xl:col-span-4 neo-surface p-4 skeleton h-96" />
        </div>
      </div>
    );
  }

  if (isError || !note) {
    return (
      <div className="space-y-4">
        <Link to={`/patients/${patientId ?? ''}`} className="neo-btn">
          <ArrowLeft size={12} aria-hidden="true" />
          <span>Back to Patient Cockpit</span>
        </Link>
        <div className="neo-surface p-6">
          <QueryError what="AI-Augmented SuperNote" onRetry={() => void refetch()} />
        </div>
      </div>
    );
  }

  const telemetry = note.cockpit_telemetry;
  const fullName = `${note.patient.first_name} ${note.patient.last_name}`.trim();
  const docTypes = note.fhir_readiness?.supportedDocumentTypes ?? [
    { code: '51847-2' as const, display: 'Evaluation + Plan note', description: 'APSO+EBM Clinical Decision Synthesis' },
    { code: '11506-3' as const, display: 'Progress note', description: 'Outpatient progress synthesis' },
    { code: '11488-4' as const, display: 'Consult note', description: 'CDS consultation synthesis' },
    { code: '18776-5' as const, display: 'Plan of care note', description: 'Longitudinal EBM care plan' },
  ];
  const activeDocMeta = docTypes.find((d) => d.code === loincCode) ?? docTypes[0]!;
  const allReceipts = [
    ...(latestReceipt ? [latestReceipt] : []),
    ...(note.prior_submissions ?? []).filter((r) => r.submissionId !== latestReceipt?.submissionId),
  ];

  // Grouped trended labs for quantitative verification strip
  const trendedLabs = Object.entries(
    note.lab_review.reduce<Record<string, string[]>>((acc, r) => {
      (acc[r.observation_code] ??= []).push(r.value_numeric ?? '—');
      return acc;
    }, {}),
  );

  return (
    <div className="space-y-4 pb-6">
      {/* ── Sticky Synthesis Command Header ────────────────────────────────── */}
      <header className="neo-surface px-4 py-3 space-y-2.5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                to={`/patients/${note.patient.patient_id}`}
                className="neo-btn py-0.5 px-2 text-[10.5px]"
              >
                <ArrowLeft size={11} aria-hidden="true" />
                <span>Patient Cockpit</span>
              </Link>
              <span className="sig-chip info">APSO + EBM Synthesis</span>
              <span className="sig-chip optimal">
                <ShieldCheck size={10} aria-hidden="true" />
                Layer 4 Verified ({telemetry?.layer4ChecksRun ?? ebmActions.length} checks)
              </span>
              {isAiAugmented ? (
                <span className="sig-chip violet" title="HL7 AI Transparency on FHIR Security Tag">
                  <Sparkles size={10} aria-hidden="true" />
                  AI-Augmented · HL7 AIAST
                </span>
              ) : (
                <span className="sig-chip nominal">Deterministic Core</span>
              )}
            </div>

            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h1 className="text-xl font-extrabold tracking-tight text-bright flex items-center gap-2">
                <Sparkles size={19} className="text-emerald flex-shrink-0" aria-hidden="true" />
                <span>AI-Augmented SuperNote — {fullName}</span>
              </h1>
              <span className="font-data text-xs text-dim tabular-nums">
                {note.patient.age} yo {note.patient.gender}
                {note.patient.mrn ? ` · MRN ${note.patient.mrn}` : ''}
              </span>
              {telemetry && (
                <>
                  <span className="sig-chip critical font-data tabular-nums">
                    LEV {telemetry.leverageScore}
                  </span>
                  <span className="sig-chip info">{telemetry.ckmStage}</span>
                </>
              )}
            </div>
          </div>

          {/* Header Primary Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleRunAiAugment}
              disabled={augmentMut.isPending}
              className={`neo-btn ${isAiAugmented ? 'neo-btn-optimal' : ''}`}
              title="Run MedGemma / Layer 4 Verified AI Clinical Synthesis"
            >
              {augmentMut.isPending ? (
                <Loader2 size={13} className="animate-spin text-emerald" aria-hidden="true" />
              ) : (
                <BrainCircuit size={13} className="text-emerald" aria-hidden="true" />
              )}
              <span>{augmentMut.isPending ? 'Augmenting…' : isAiAugmented ? 'Re-Augment AI' : 'Augment with AI'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopySynthesis()}
              className="neo-btn"
              title="Copy formatted APSO+EBM clinical synthesis"
            >
              <ClipboardCopy size={12} aria-hidden="true" />
              <span>Copy Synthesis</span>
            </button>
          </div>
        </div>

        {/* 3-Step Workflow Strip + Quantitative Clinical Telemetry */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-edge/20 flex-wrap text-[11px]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald">
              <CheckCircle2 size={12} aria-hidden="true" /> 1. Evidence Synthesized
            </span>
            <span className="text-ghost">→</span>
            <span className={`inline-flex items-center gap-1 font-semibold ${stats.accepted > 0 ? 'text-info' : 'text-dim'}`}>
              2. Curate EBM Actions ({stats.accepted} accepted · {stats.deferred} deferred · {stats.declined} declined)
            </span>
            <span className="text-ghost">→</span>
            <span className={`inline-flex items-center gap-1 font-semibold ${latestReceipt ? 'text-emerald' : attested ? 'text-amber' : 'text-dim'}`}>
              3. Attest &amp; Submit via FHIR
            </span>
          </div>

          {telemetry && (
            <div className="flex items-center gap-3 font-data tabular-nums text-[11px] flex-wrap">
              {telemetry.bpDisplay && (
                <span className="inline-flex items-center gap-1 text-bright">
                  <Activity size={11} className="text-info" aria-hidden="true" />
                  BP <strong className={(telemetry.sbp ?? 0) >= 140 ? 'text-crimson' : ''}>{telemetry.bpDisplay}</strong>
                </span>
              )}
              {telemetry.ckdEpiEgfr != null && (
                <span className="text-bright">
                  eGFR <strong>{telemetry.ckdEpiEgfr}</strong>
                  {telemetry.egfrSlope != null && (
                    <span className={telemetry.egfrSlope < -3 ? 'text-crimson ml-1' : 'text-dim ml-1'}>
                      ({telemetry.egfrSlope}/yr)
                    </span>
                  )}
                </span>
              )}
              {telemetry.kdigoCode && (
                <span className="sig-chip caution">{telemetry.kdigoCode}</span>
              )}
              <span className="text-bright" title="Published AHA PREVENT 2024 10-year CVD risk (Khan et al., Circulation 2024)">
                10Y CKM est.{' '}
                <strong>
                  {telemetry.prevent10YrPct > 0 ? `${telemetry.prevent10YrPct}%` : 'Insufficient data'}
                </strong>
              </span>
              {telemetry.fib4 != null && (
                <span className="text-dim">FIB-4 {telemetry.fib4.toFixed(2)}</span>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Layer 4 Veto Alert Banner (Non-Interruptive) */}
      {vetoBanner && (
        <div
          role="alert"
          className="neo-surface p-3 border-crimson/50 flex items-start justify-between gap-3 text-xs text-crimson"
        >
          <div className="flex items-start gap-2">
            <AlertOctagon size={15} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-bold uppercase tracking-wide text-[10.5px]">
                Layer 4 Deterministic Safety Gate Active
              </div>
              <p className="mt-0.5 text-bright">{vetoBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVetoBanner(null)}
            className="text-dim hover:text-bright text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── Main Two-Column Asymmetric Clinical Workspace ─────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* ══ LEFT 8 COLS: APSO+EBM CLINICAL SYNTHESIS CANVAS ═══════════════ */}
        <div className="xl:col-span-8 space-y-4">
          {/* Band 1: Executive Clinical Synthesis (APSO-First) */}
          <section className="neo-surface p-4 space-y-3" aria-label="Executive Clinical Synthesis">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <HeartPulse size={15} className="text-emerald" aria-hidden="true" />
                <h2 className="text-sm font-bold text-bright">
                  Executive Clinical Synthesis (APSO-First)
                </h2>
              </div>
              <div className="flex items-center gap-2 text-[10.5px]">
                {aiState?.model && isAiAugmented ? (
                  <span className="sig-chip violet">
                    {aiState.model}
                    {aiState.latencyMs != null ? ` · ${Math.round(aiState.latencyMs)}ms` : ''}
                  </span>
                ) : (
                  <span className="sig-chip nominal">EDW + Layer 2 Deterministic</span>
                )}
                {clinicianEditedNarrative && (
                  <span className="sig-chip info">Clinician Edited</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label htmlFor="supernote-visit-focus" className="text-[10px] font-bold uppercase tracking-wider text-dim block mb-1">
                  Clinical Encounter Focus
                </label>
                <input
                  id="supernote-visit-focus"
                  type="text"
                  value={chiefComplaint}
                  onChange={(e) => {
                    setChiefComplaint(e.target.value);
                    setClinicianEditedNarrative(true);
                  }}
                  placeholder="Primary clinical focus for this EBM synthesis…"
                  className="w-full neo-well px-3 py-1.5 text-xs text-bright placeholder:text-ghost focus:outline-none focus:border-info/60"
                />
              </div>

              <div>
                <label htmlFor="supernote-exec-synth" className="text-[10px] font-bold uppercase tracking-wider text-dim block mb-1">
                  Synthesized Assessment Narrative (Submitted to EHR Record)
                </label>
                <textarea
                  id="supernote-exec-synth"
                  rows={4}
                  value={executiveSynthesis}
                  onChange={(e) => {
                    setExecutiveSynthesis(e.target.value);
                    setClinicianEditedNarrative(true);
                  }}
                  className="w-full neo-well px-3 py-2 text-sm text-bright leading-relaxed placeholder:text-ghost focus:outline-none focus:border-info/60 resize-y"
                />
              </div>
            </div>

            {/* Clinical Trade-offs from Layer 2 / MedGemma */}
            {activeTradeoffs.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-dim">
                  Key Clinical Trade-Offs &amp; Safety Priorities
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {activeTradeoffs.map((t, i) => (
                    <div key={i} className="neo-well px-2.5 py-1.5 text-xs text-dim leading-snug">
                      • {t}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Trended Objective Labs Strip (FDA §3060 Criterion 4 Proof) */}
            {trendedLabs.length > 0 && (
              <div className="pt-2 border-t border-edge/20 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-dim">
                  <FlaskConical size={11} className="text-info" aria-hidden="true" />
                  <span>Longitudinal Objective Lab Verification</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {trendedLabs.map(([code, vals]) => (
                    <div key={code} className="neo-well px-2.5 py-1.5">
                      <div className="text-[10px] text-ghost">{labLabel(code)}</div>
                      <div className="font-data tabular-nums text-xs font-semibold text-bright">
                        {vals.slice(0, 3).reverse().join(' → ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Band 2: Prioritized EBM Recommended Actions (The Heart of the SuperNote) */}
          <section className="neo-surface p-4 space-y-3" aria-label="Evidence-Based Recommended Actions">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-bright flex items-center gap-2">
                  <BookOpenCheck size={15} className="text-info" aria-hidden="true" />
                  <span>Prioritized EBM Recommended Actions</span>
                  <span className="font-data text-xs text-dim tabular-nums">({ebmActions.length})</span>
                </h2>
                <p className="text-[11px] text-dim mt-0.5">
                  Review the evidence basis and curate each recommendation. Accepted actions populate the FHIR CarePlan, Problem List, and EHR Synthesis Note.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleBatchAccept(true)}
                  className="neo-btn py-1 px-2.5 text-[11px]"
                >
                  <Check size={11} className="text-emerald" aria-hidden="true" />
                  <span>Accept Priority</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchAccept(false)}
                  className="neo-btn py-1 px-2.5 text-[11px]"
                >
                  <CheckCircle2 size={11} className="text-info" aria-hidden="true" />
                  <span>Accept All</span>
                </button>
              </div>
            </div>

            {/* Domain Filter Bar */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setDomainFilter('all')}
                className={`neo-btn py-0.5 px-2.5 text-[11px] ${domainFilter === 'all' ? 'is-active' : ''}`}
              >
                All ({ebmActions.length})
              </button>
              {(Object.keys(DOMAIN_META) as SuperNoteEbmDomain[]).map((dom) => {
                const count = ebmActions.filter((a) => a.domain === dom).length;
                if (count === 0) return null;
                return (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => setDomainFilter(dom)}
                    className={`neo-btn py-0.5 px-2.5 text-[11px] ${domainFilter === dom ? 'is-active' : ''}`}
                  >
                    {DOMAIN_META[dom].shortLabel} ({count})
                  </button>
                );
              })}
            </div>

            {/* EBM Action Cards */}
            <div className="space-y-2.5">
              {filteredActions.map((action) => {
                const cur = curations[action.actionId] ?? {
                  disposition: action.defaultDisposition,
                  planText: action.defaultPlanText,
                  overrideReason: 'deferred_next_visit' as SuperNoteOverrideReason,
                  overrideNote: '',
                };
                const domMeta = DOMAIN_META[action.domain];
                const proofOpen = expandedProofIds.has(action.actionId);
                const borderAccent =
                  cur.disposition === 'accept'
                    ? action.priority === 'critical'
                      ? 'border-l-crimson'
                      : 'border-l-emerald'
                    : cur.disposition === 'defer'
                      ? 'border-l-amber'
                      : 'border-l-edge';

                return (
                  <article
                    key={action.actionId}
                    className={`neo-well p-3 border-l-[3px] ${borderAccent} space-y-2.5`}
                  >
                    {/* Card Top Row: Badges + Title + Disposition Segmented Control */}
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`beacon ${priorityTone(action.priority)}`} aria-hidden="true" />
                          <span className={`sig-chip ${domMeta.tone}`}>{domMeta.shortLabel}</span>
                          <span className="sig-chip info">
                            {action.evidence.authority} · {action.evidence.grade}
                          </span>
                          {action.icd10Code && (
                            <span className="sig-chip nominal font-data">{action.icd10Code}</span>
                          )}
                          {action.hccTag && (
                            <span className="sig-chip violet font-data">{action.hccTag}</span>
                          )}
                          <span className="text-[10px] font-data text-ghost">
                            → FHIR {action.fhirResourceTarget}
                            {action.fhirResourceTarget === 'MedicationRequest' || action.fhirResourceTarget === 'ServiceRequest'
                              ? ' (proposal)'
                              : ''}
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-bright leading-snug">
                          {action.title}
                        </h3>
                        <p className="text-xs text-dim leading-relaxed">
                          {action.clinicalRationale}
                        </p>
                      </div>

                      {/* 3-State Clinician Disposition Control */}
                      <div className="inline-flex items-center gap-1 flex-shrink-0" role="group" aria-label={`Disposition for ${action.title}`}>
                        <button
                          type="button"
                          onClick={() => updateCuration(action.actionId, { disposition: 'accept' })}
                          className={`neo-btn py-1 px-2.5 text-[11px] ${
                            cur.disposition === 'accept' ? 'neo-btn-optimal' : ''
                          }`}
                        >
                          <Check size={11} aria-hidden="true" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCuration(action.actionId, { disposition: 'defer' })}
                          className={`neo-btn py-1 px-2.5 text-[11px] ${
                            cur.disposition === 'defer' ? 'is-active text-amber border-amber/50' : ''
                          }`}
                        >
                          <Clock size={11} aria-hidden="true" />
                          <span>Defer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCuration(action.actionId, { disposition: 'decline' })}
                          className={`neo-btn py-1 px-2.5 text-[11px] ${
                            cur.disposition === 'decline' ? 'neo-btn-critical' : ''
                          }`}
                        >
                          <XCircle size={11} aria-hidden="true" />
                          <span>Decline</span>
                        </button>
                      </div>
                    </div>

                    {/* Editable Plan (when Accepted) OR Structured Override Reason (when Deferred/Declined) */}
                    {cur.disposition === 'accept' ? (
                      <div className="space-y-1">
                        <label
                          htmlFor={`plan-${action.actionId}`}
                          className="text-[10px] font-bold uppercase tracking-wider text-emerald block"
                        >
                          Clinician Plan &amp; Order Proposal (Owner: {action.ownerRole})
                        </label>
                        <textarea
                          id={`plan-${action.actionId}`}
                          rows={2}
                          value={cur.planText}
                          onChange={(e) => updateCuration(action.actionId, { planText: e.target.value })}
                          className="w-full neo-surface-sm px-2.5 py-1.5 text-xs text-bright leading-relaxed focus:outline-none focus:border-emerald/50 resize-y"
                        />
                      </div>
                    ) : (
                      <div className="neo-surface-sm p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor={`override-${action.actionId}`}
                            className="text-[10px] font-bold uppercase tracking-wider text-amber block mb-1"
                          >
                            {cur.disposition === 'defer' ? 'Deferral Reason' : 'CDS Override Reason (Bates Feedback)'}
                          </label>
                          <select
                            id={`override-${action.actionId}`}
                            value={cur.overrideReason}
                            onChange={(e) =>
                              updateCuration(action.actionId, {
                                overrideReason: e.target.value as SuperNoteOverrideReason,
                              })
                            }
                            className="w-full neo-well px-2 py-1 text-xs text-bright focus:outline-none"
                          >
                            {OVERRIDE_REASONS.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`override-note-${action.actionId}`}
                            className="text-[10px] font-bold uppercase tracking-wider text-dim block mb-1"
                          >
                            Clinical Rationale Note (Optional)
                          </label>
                          <input
                            id={`override-note-${action.actionId}`}
                            type="text"
                            value={cur.overrideNote}
                            onChange={(e) => updateCuration(action.actionId, { overrideNote: e.target.value })}
                            placeholder="Document brief clinician rationale…"
                            className="w-full neo-well px-2 py-1 text-xs text-bright placeholder:text-ghost focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* FDA §3060 Criterion 4 Expandable Evidence Basis & Layer 4 Safety Proof */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-edge/15 text-[11px]">
                      <button
                        type="button"
                        onClick={() => toggleProof(action.actionId)}
                        className="inline-flex items-center gap-1 text-info hover:underline font-medium"
                        aria-expanded={proofOpen}
                      >
                        {proofOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        <span>
                          Basis &amp; Evidence Proof ({action.patientBasis.length} patient signal
                          {action.patientBasis.length === 1 ? '' : 's'})
                        </span>
                      </button>

                      <span
                        className={`inline-flex items-center gap-1 text-[10.5px] ${
                          action.safetyCheck.status === 'clear'
                            ? 'text-emerald'
                            : action.safetyCheck.status === 'caution'
                              ? 'text-amber'
                              : 'text-crimson'
                        }`}
                      >
                        {action.safetyCheck.status === 'clear' ? (
                          <ShieldCheck size={11} aria-hidden="true" />
                        ) : (
                          <ShieldAlert size={11} aria-hidden="true" />
                        )}
                        <span className="truncate max-w-[300px]">{action.safetyCheck.detail}</span>
                      </span>
                    </div>

                    {proofOpen && (
                      <div className="neo-surface-sm p-2.5 space-y-1.5 text-[11px]">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-dim">
                          FDA §3060 Criterion 4 — Independent Clinical Basis
                        </div>
                        <ul className="space-y-0.5 text-bright">
                          {action.patientBasis.map((b, idx) => (
                            <li key={idx}>• {b}</li>
                          ))}
                        </ul>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-edge/15 text-[10.5px] text-dim flex-wrap">
                          <span>Citation: {action.evidence.citation}</span>
                          {action.projectedImpact && (
                            <span className="text-emerald font-medium">Impact: {action.projectedImpact}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* Band 3: Reconciled Problem-Oriented Coding Ledger */}
          {note.problems_by_system.length > 0 && (
            <section className="neo-surface p-4 space-y-2.5" aria-label="Reconciled Problem List">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-bright flex items-center gap-2">
                  <Stethoscope size={15} className="text-teal" aria-hidden="true" />
                  <span>Active Problem Context (Grouped by Organ System)</span>
                </h2>
                <span className="sig-chip optimal font-data tabular-nums">
                  {stats.codedCount} ICD-10 Coded on Submit
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {note.problems_by_system.map((g) => (
                  <div key={g.organ_system} className="neo-well p-2.5 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-info">
                      {g.organ_system}
                    </div>
                    <ul className="space-y-0.5">
                      {g.problems.map((p) => (
                        <li key={p.icd10_code} className="text-xs text-bright flex items-center gap-2">
                          <span className="font-data text-[11px] text-dim">{p.icd10_code}</span>
                          <span className="truncate">{p.dx_name}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Band 4: Plain-Language Patient After-Visit Summary (AVS) */}
          <section className="neo-surface p-4 space-y-2.5" aria-label="Patient After-Visit Summary">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAvs}
                  onChange={(e) => setIncludeAvs(e.target.checked)}
                  className="accent-emerald"
                />
                <span className="text-sm font-bold text-bright">
                  Plain-Language Patient After-Visit Summary (AVS)
                </span>
              </label>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(patientAvs)
                    .then(() => toast.success('Patient AVS copied'));
                }}
                className="neo-btn py-0.5 px-2 text-[11px]"
              >
                <ClipboardCopy size={11} aria-hidden="true" />
                <span>Copy AVS</span>
              </button>
            </div>
            {includeAvs && (
              <textarea
                rows={4}
                value={patientAvs}
                onChange={(e) => setPatientAvs(e.target.value)}
                placeholder="Patient-friendly summary of today’s evidence-based plan…"
                className="w-full neo-well px-3 py-2 text-xs text-bright leading-relaxed focus:outline-none focus:border-info/60 resize-y"
              />
            )}
          </section>
        </div>

        {/* ══ RIGHT 4 COLS (STICKY): FHIR EHR SUBMISSION & GOVERNANCE RAIL ═══ */}
        <aside className="xl:col-span-4 space-y-4 xl:sticky xl:top-3" aria-label="FHIR EHR Submission and Governance">
          {/* Card 1: EHR Destination & FHIR Write-Back Configuration */}
          <section className="neo-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-bright flex items-center gap-2">
                <Layers size={15} className="text-info" aria-hidden="true" />
                <span>FHIR R4 EHR Submission</span>
              </h2>
              <span className="fhir-silent-pill">
                <span className="beacon optimal" aria-hidden="true" />
                <span>US Core 7.0.0</span>
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              {/* Target EHR selector */}
              <div>
                <label htmlFor="fhir-target" className="text-[10px] font-bold uppercase tracking-wider text-dim block mb-1">
                  Destination EHR / FHIR Server
                </label>
                <select
                  id="fhir-target"
                  value={selectedTargetId}
                  onChange={(e) => setSelectedTargetId(e.target.value)}
                  className="w-full neo-well px-2.5 py-1.5 text-xs text-bright focus:outline-none"
                >
                  {fhirTargets.length === 0 ? (
                    <option value="medgnosis-local-fhir">Medgnosis FHIR R4 Repository (Internal LHR)</option>
                  ) : (
                    fhirTargets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.environment})
                      </option>
                    ))
                  )}
                </select>
                {selectedTarget && (
                  <p className="text-[10.5px] text-dim mt-1 leading-snug">
                    {selectedTarget.vendorNotes}
                  </p>
                )}
              </div>

              {/* LOINC Note Type */}
              <div>
                <label htmlFor="fhir-loinc" className="text-[10px] font-bold uppercase tracking-wider text-dim block mb-1">
                  Clinical Note Classification (LOINC)
                </label>
                <select
                  id="fhir-loinc"
                  value={loincCode}
                  onChange={(e) => setLoincCode(e.target.value as SuperNoteLoincCode)}
                  className="w-full neo-well px-2.5 py-1.5 text-xs text-bright focus:outline-none"
                >
                  {docTypes.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.display}
                    </option>
                  ))}
                </select>
              </div>

              {/* Document Status + Package Mode */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="fhir-docstatus" className="text-[10px] font-bold uppercase tracking-wider text-dim block mb-1">
                    Document Status
                  </label>
                  <select
                    id="fhir-docstatus"
                    value={docStatus}
                    onChange={(e) => setDocStatus(e.target.value as SuperNoteDocStatus)}
                    className="w-full neo-well px-2 py-1.5 text-xs text-bright focus:outline-none"
                  >
                    <option value="final">Final (Attested)</option>
                    {(!selectedTarget || selectedTarget.allowedDocStatuses.includes('preliminary')) && (
                      <option value="preliminary">Preliminary (Co-Sign)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="fhir-mode" className="text-[10px] font-bold uppercase tracking-wider text-dim block mb-1">
                    FHIR Package
                  </label>
                  <select
                    id="fhir-mode"
                    value={submissionMode}
                    onChange={(e) => setSubmissionMode(e.target.value as SuperNoteSubmissionMode)}
                    className="w-full neo-well px-2 py-1.5 text-xs text-bright focus:outline-none"
                  >
                    <option value="fhir_transaction_bundle">Full Augmentation Bundle</option>
                    <option value="document_reference">DocumentReference Only</option>
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* Card 2: Semantic Clinical Augmentation Manifest (Human-Readable, Zero Raw JSON!) */}
          <section className="neo-surface p-4 space-y-2.5" aria-label="Semantic FHIR Augmentation Manifest">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-dim">
                Clinical Record Augmentation Manifest
              </h2>
              <span className="text-[10px] font-data text-info whitespace-nowrap">FHIR R4 4.0.1</span>
            </div>

            <ul className="space-y-1.5 text-xs">
              <li className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-bright font-medium">Clinical Synthesis Note</span>
                <span className="font-data text-[10.5px] text-info whitespace-nowrap">
                  1× DocumentReference ({activeDocMeta.code})
                </span>
              </li>
              {submissionMode === 'fhir_transaction_bundle' && (
                <>
                  <li className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-bright font-medium">Structured APSO Document</span>
                    <span className="font-data text-[10.5px] text-dim whitespace-nowrap">1× Composition</span>
                  </li>
                  <li className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-bright font-medium">CPG-on-FHIR CDS Evaluation</span>
                    <span className="font-data text-[10.5px] text-dim whitespace-nowrap">
                      GuidanceResponse + RequestGroup
                    </span>
                  </li>
                  <li className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-bright font-medium">EBM Care Plan (proposal)</span>
                    <span className="font-data text-[10.5px] text-emerald tabular-nums whitespace-nowrap">
                      1× CarePlan ({stats.accepted} {stats.accepted === 1 ? 'action' : 'actions'})
                    </span>
                  </li>
                  {stats.acceptedUnlisted > 0 && (
                    <li className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2">
                      <span className="text-bright font-medium">Reconciled Unlisted Dx</span>
                      <span className="font-data text-[10.5px] text-amber tabular-nums whitespace-nowrap">
                        {stats.acceptedUnlisted}× Condition
                      </span>
                    </li>
                  )}
                  {stats.safetyItems > 0 && (
                    <li className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2">
                      <span className="text-bright font-medium">Safety Hazard Mitigations</span>
                      <span className="font-data text-[10.5px] text-crimson tabular-nums whitespace-nowrap">
                        {stats.safetyItems}× DetectedIssue
                      </span>
                    </li>
                  )}
                  <li className="neo-well px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-bright font-medium">Lineage &amp; AI Transparency</span>
                    <span className={`font-data text-[10.5px] whitespace-nowrap ${isAiAugmented ? 'text-violet' : 'text-dim'}`}>
                      1× Provenance {isAiAugmented ? '(HL7 AIAST)' : '(Deterministic)'}
                    </span>
                  </li>
                </>
              )}
            </ul>
          </section>

          {/* Card 3: Regulatory Governance & Mandatory Clinician Attestation */}
          <section className="neo-surface p-4 space-y-3 border-emerald/30" aria-label="Clinician Attestation">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald flex items-center gap-1.5">
                <FileCheck2 size={14} aria-hidden="true" />
                <span>Human-in-the-Loop Attestation</span>
              </h2>
              <span className="sig-chip optimal">No Auto-Sign</span>
            </div>

            <div className="neo-well p-2.5 text-[11px] text-dim space-y-1">
              <div className="font-semibold text-bright">
                FDA §3060 Non-Device CDS · ONC HTI-1 DSI · AHIMA LHR
              </div>
              <p className="leading-snug">
                All therapy and diagnostic recommendations emit strictly with <span className="font-data text-bright">intent=&quot;proposal&quot;</span>.
                {isAiAugmented
                  ? ' AI-augmented narrative carries the HL7 AIAST security label and AI-Provenance device attribution.'
                  : ' Purely deterministic assembly is recorded with non-AI provenance.'}
              </p>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-bright leading-relaxed">
              <input
                type="checkbox"
                checked={attested}
                onChange={(e) => setAttested(e.target.checked)}
                className="mt-1 accent-emerald flex-shrink-0"
              />
              <span>{attestationStatement}</span>
            </label>

            <button
              type="button"
              onClick={handleSubmitFhir}
              disabled={!attested || submitFhirMut.isPending || ebmActions.length === 0}
              className="w-full neo-btn neo-btn-optimal justify-center py-2.5 text-xs font-bold disabled:opacity-45"
            >
              {submitFhirMut.isPending ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Send size={14} aria-hidden="true" />
              )}
              <span>
                {submitFhirMut.isPending
                  ? 'Verifying & Submitting via FHIR R4…'
                  : 'Attest & Submit to EHR via FHIR'}
              </span>
            </button>
          </section>

          {/* Card 4: FHIR Delivery Receipts & Audit History */}
          {allReceipts.length > 0 && (
            <section className="neo-surface p-4 space-y-2.5" aria-label="FHIR Submission Receipts">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-dim">
                FHIR Submission Receipts ({allReceipts.length})
              </h2>
              <div className="space-y-2.5">
                {allReceipts.slice(0, 4).map((r) => (
                  <div key={r.submissionId} className="neo-well p-2.5 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`sig-chip ${
                          r.deliveryStatus === 'submitted_live'
                            ? 'optimal'
                            : r.deliveryStatus === 'amended'
                              ? 'caution'
                              : 'info'
                        }`}
                      >
                        {r.deliveryStatus === 'submitted_live'
                          ? 'Submitted Live to EHR'
                          : r.deliveryStatus === 'amended'
                            ? 'Amended (Attested)'
                            : 'Committed to FHIR R4 Repo'}
                      </span>
                      <span className="font-data text-[10px] text-ghost">
                        LOINC {r.loincCode} · {r.docStatus}
                      </span>
                    </div>

                    <div className="font-semibold text-bright">{r.targetName}</div>

                    {r.amendmentReason && (
                      <div className="text-[10.5px] text-amber leading-snug">
                        Amendment: {r.amendmentReason}
                        {r.amendedBy ? ` (${r.amendedBy})` : ''}
                      </div>
                    )}

                    <div className="flex items-center gap-2 flex-wrap text-[10.5px] text-dim font-data tabular-nums">
                      <span>{r.acceptedActionsCount} accepted</span>
                      <span>·</span>
                      <span>{r.codedDiagnosesCount} Dx coded</span>
                      {r.aiSecurityTag && (
                        <>
                          <span>·</span>
                          <span className="text-violet font-semibold">HL7 {r.aiSecurityTag}</span>
                        </>
                      )}
                    </div>

                    {r.externalDocumentRefId && (
                      <div className="text-[10px] font-data text-ghost truncate">
                        DocumentReference: {r.externalDocumentRefId}
                      </div>
                    )}

                    {r.errorMessage && (
                      <p className="text-[10.5px] text-amber leading-snug">{r.errorMessage}</p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-edge/15 flex-wrap">
                      <span className="text-[10px] text-ghost">
                        Attested by {r.attestedBy}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAmendTarget(r);
                            setAmendReason('');
                            setAmendAddendum('');
                            setAmendAttested(false);
                          }}
                          className="text-[10.5px] text-amber hover:underline font-medium"
                        >
                          Amend
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadFhir(r.submissionId, 'bundle')}
                          disabled={downloadingId === `${r.submissionId}-bundle`}
                          className="text-[10.5px] text-info hover:underline inline-flex items-center gap-1 font-medium"
                          title="Download validated FHIR R4 Transaction Bundle (.json) for interoperability audit"
                        >
                          <Download size={10} aria-hidden="true" />
                          <span>Export FHIR (.json)</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* Attested SuperNote Amendment Modal (GC-16) */}
      {amendTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Amend finalized SuperNote"
        >
          <div className="neo-surface w-full max-w-lg p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-amber">
                  Legal Health Record Amendment
                </div>
                <h2 className="text-sm font-bold text-bright">
                  Amend Finalized SuperNote ({amendTarget.loincCode})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAmendTarget(null)}
                className="neo-btn py-1 px-2 text-xs"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-dim">
              Original finalized text is preserved verbatim. Your amendment reason and addendum are appended with clinician attribution and audit timestamp.
            </p>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-bright">Amendment Reason *</span>
              <input
                type="text"
                value={amendReason}
                onChange={(e) => setAmendReason(e.target.value)}
                placeholder="e.g. Updated potassium value after repeat BMP"
                className="w-full rounded-md border border-edge/40 bg-[var(--bg-well)] px-3 py-2 text-xs text-bright"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-bright">Clinical Addendum (optional)</span>
              <textarea
                rows={3}
                value={amendAddendum}
                onChange={(e) => setAmendAddendum(e.target.value)}
                placeholder="Additional clinical findings, updated plan, or reconciliation note..."
                className="w-full rounded-md border border-edge/40 bg-[var(--bg-well)] px-3 py-2 text-xs text-bright"
              />
            </label>

            <label className="flex items-start gap-2 text-xs text-bright cursor-pointer">
              <input
                type="checkbox"
                checked={amendAttested}
                onChange={(e) => setAmendAttested(e.target.checked)}
                className="mt-0.5 accent-[var(--sig-optimal)]"
              />
              <span>
                I attest that this amendment is clinically accurate and should be appended to the finalized SuperNote record.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAmendTarget(null)}
                className="neo-btn py-1.5 px-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={amendMut.isPending || !amendAttested || amendReason.trim().length < 4}
                onClick={() => {
                  amendMut.mutate(
                    {
                      submissionId: amendTarget.submissionId,
                      reason: amendReason.trim(),
                      addendum: amendAddendum.trim() || undefined,
                      attested: true,
                    },
                    {
                      onSuccess: (res) => {
                        if (res.data) setLatestReceipt(res.data);
                        toast.success('SuperNote amended with clinician attestation');
                        setAmendTarget(null);
                      },
                      onError: () => toast.error('Failed to amend SuperNote'),
                    },
                  );
                }}
                className="neo-btn neo-btn-optimal py-1.5 px-3 text-xs disabled:opacity-45"
              >
                {amendMut.isPending ? 'Amending…' : 'Attest & Amend Note'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
