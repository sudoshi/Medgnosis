// =============================================================================
// @medgnosis/shared — Medgnosis × Aetheris Two-Tier Cockpit Contracts
// Shared across apps/api (Fastify), apps/web (React 19), and Python sidecar.
// =============================================================================

export type CockpitTone = 'critical' | 'caution' | 'optimal' | 'info' | 'violet' | 'nominal';
export type OrganPanelKey = 'renal' | 'hepatic' | 'cardiometabolic' | 'hematology';
export type CockpitCadence = 'today' | 'async' | 'routine';

export interface CockpitTimePoint {
  date: string;
  label: string;
  value: number;
  zRef: number;
  sourceRef?: string;
}

export interface CockpitAnalyteSeries {
  key: string;
  loinc: string;
  name: string;
  shortName: string;
  organPanel: OrganPanelKey;
  unit: string;
  refLow: number;
  refHigh: number;
  polarity: 'high_bad' | 'low_bad' | 'both';
  latestValue: number;
  latestDate: string;
  latestZRef: number;
  status: 'normal' | 'high' | 'low' | 'critical_high' | 'critical_low';
  annualSlope: number;
  deltaText: string;
  points: CockpitTimePoint[];
}

export interface CockpitDifferentialItem {
  id: string;
  rank: number;
  diagnosis: string;
  icd10: string;
  confidencePct: number;
  tone: CockpitTone;
  rationale: string;
  guideline: string;
  evidenceTags: string[];
  linkedAnalytes: string[];
}

export interface CockpitOrganPanel {
  key: OrganPanelKey;
  title: string;
  subtitle: string;
  severity: CockpitTone;
  headline: string;
  analytes: CockpitAnalyteSeries[];
  derivedBadges: Array<{ label: string; value: string; tone: CockpitTone }>;
  differentials: CockpitDifferentialItem[];
}

export interface CockpitSafetyHazard {
  hazardId: string;
  clusterId: string;
  title: string;
  severity: CockpitTone;
  detail: string;
  owner: string;
  triggerMeds: string[];
  triggerAnalytes: string[];
  evidenceRefs: string[];
}

export interface CockpitListedCondition {
  conditionId: string;
  name: string;
  icd10: string;
  onsetDate: string | null;
  status: string;
  controlStatus: 'controlled' | 'suboptimal' | 'active';
  summary: string;
}

export interface CockpitUnlistedCondition {
  conditionId: string;
  name: string;
  icd10: string;
  snomed: string;
  severity: CockpitTone;
  confidence: number;
  guideline: string;
  hcc: string;
  summary: string;
  evidenceTags: string[];
  linkedAnalytes: string[];
  recommendedAction: string;
  disposition: 'pending' | 'accepted' | 'does_not_have' | 'snoozed';
}

export interface CockpitMedication {
  medId: string;
  name: string;
  ingredient: string;
  drugClass: string;
  dailyDoseMg: number;
  doseText: string;
  source: 'ehr_structured' | 'medgemma_extracted' | 'pbm_dispense';
  toxicityBadge?: { label: string; tone: CockpitTone };
  quoteSpan?: string;
  sourceRef?: string;
}

export interface CockpitAllergy {
  id: string;
  substance: string;
  drugClass: string;
  reaction: string;
  severity: string;
}

export interface CockpitPreventionItem {
  id: string;
  category: 'general' | 'specific';
  title: string;
  authority: string;
  grade: string;
  /** needs_history: Medgnosis has no record either way; confirm the history before ordering. */
  status: 'overdue' | 'due_soon' | 'up_to_date' | 'upgraded_diagnostic' | 'needs_history';
  tone: CockpitTone;
  detail: string;
  recommendedOrder: string;
  horizonNote?: string;
  linkedAnalytes?: string[];
}

export interface CockpitExtractedFact {
  factId: string;
  category: 'otc_medication' | 'smoking_pack_years' | 'family_hx' | 'external_ecg_dx';
  payload: Record<string, string | number | boolean>;
  confidence: number;
  sourceDocumentRef: string;
  quoteSpan: string;
  charStart: number;
  charEnd: number;
  verifiedSpan: boolean;
  clinicianStatus: 'unreviewed' | 'confirmed' | 'rejected';
}

export interface CockpitSilentDrift {
  analyte: string;
  code: string;
  delta: number;
  detail: string;
}

export interface CockpitDerivedIndices {
  /** Authoritative eGFR (mL/min/1.73m²) used uniformly for display, KDIGO staging, CKD detection, and renal drug safety. */
  ckdEpiEgfr: number | null;
  /** Source of the authoritative eGFR value ('lab_reported' when dated <=365d, else 'ckd_epi_2021' from latest SCr). */
  egfrSource?: 'lab_reported' | 'ckd_epi_2021' | null;
  /** Latest lab-reported eGFR value when present on file. */
  egfrReported?: number | null;
  /** ISO date of the latest lab-reported eGFR when present on file. */
  egfrReportedDate?: string | null;
  /** CKD-EPI 2021 eGFR recomputed from latest serum creatinine when SCr is on file. */
  egfrComputed?: number | null;
  /** Percentage difference between reported and CKD-EPI 2021 computed eGFR when both exist. */
  egfrDiscordancePct?: number | null;
  /** True when reported eGFR and CKD-EPI 2021 computed eGFR diverge by >30%. */
  egfrDiscordant?: boolean;
  egfrSlope: number | null;
  /** `a` is 'A?' when no uACR is on file; risk is then staged on the G category alone. */
  kdigo: { g: string; a: string; code: string; risk: string; tone: CockpitTone } | null;
  fib4: number | null;
  deRitis: number | null;
  tgHdlRatio: number | null;
  anionGap: number | null;
  bunCrRatio: number | null;
  cha2ds2Vasc: number | null;
  cockcroftGault: number | null;
  /**
   * Published AHA PREVENT 2024 cardiovascular risk (Khan et al., Circulation 2024 + 2026-10-14 Erratum).
   * When inputStatus is 'insufficient' the numeric fields are 0 and must not be displayed; use formatCkmRisk10().
   */
  prevent: CockpitCkmRisk;
}

export interface CockpitCkmRisk {
  total10: number;
  ascvd10: number;
  hf10: number;
  total30: number;
  ascvd30?: number;
  hf30?: number;
  /** Selected AHA PREVENT equation variant ('base' | 'uacr' | 'hba1c' | 'sdi' | 'full'). */
  model?: 'base' | 'uacr' | 'hba1c' | 'sdi' | 'full';
  /** True when patient age is within the 30–59 year 30-year PREVENT validation range. */
  thirtyYearValid?: boolean;
  /** complete: all inputs measured; assumed_optional: optional inputs defaulted; insufficient: a required input is missing. */
  inputStatus: 'complete' | 'assumed_optional' | 'insufficient';
  missingInputs: string[];
  assumedInputs: string[];
}

export interface CockpitVitalPoint {
  date: string;
  label: string;
  sbp: number | null;
  dbp: number | null;
  weightKg: number | null;
  bmi: number | null;
  hr: number | null;
}

export interface CockpitInterventionOption {
  id: string;
  title: string;
  category: 'safety' | 'renal' | 'cardiometabolic' | 'endocrine' | 'prevention';
  guideline: string;
  description: string;
  impactSummary: string;
  safetyGuardrail?: string;
  linkedAnalytes: string[];
  deltas: Partial<Record<string, number>>;
}

export interface CockpitSimulationResult {
  activeInterventionIds: string[];
  projectedAnalytes: Record<string, number>;
  projectedVitals: { sbp: number; dbp: number; weightKg: number; bmi: number };
  projectedDerived: CockpitDerivedIndices;
  projectedKdigo: { g: string; a: string; code: string; risk: string; tone: CockpitTone } | null;
  eventsArrPct: number;
  safetyGuardrails: Array<{ label: string; tone: CockpitTone; detail: string }>;
  apSynthesis: string;
  patientAvs: string;
}

export interface CockpitProgressNoteSummary {
  id: string;
  date: string;
  title: string;
  author: string;
  category: string;
  excerpt: string;
  fullText?: string;
}

export interface CockpitDispositionRecord {
  dispositionId: string;
  itemRef: string;
  itemKind: 'unlisted_condition' | 'safety_hazard' | 'prevention' | 'intervention' | 'opportunity';
  action: 'snoozed' | 'does_not_have' | 'dismissed' | 'override';
  reason: string;
  expiresAt: string | null;
  createdAt: string;
}

export interface CockpitCareTask {
  taskId: number;
  patientId: number | null;
  taskTitle: string;
  taskDescription: string | null;
  taskCategory: string;
  priority: string;
  taskStatus: 'To-Do' | 'In Progress' | 'Completed' | 'Cancelled' | string;
  dueDate: string | null;
  createdDate: string;
  notes: string | null;
}

export interface CockpitPatientResponse {
  patient: {
    id: string;
    slug?: string;
    mrn: string;
    name: string;
    firstName: string;
    lastName: string;
    sex: 'M' | 'F';
    age: number;
    dob: string;
    cadence: CockpitCadence;
    visitLabel: string;
    ckmStage: string;
    subflags: Array<{ label: string; tone: CockpitTone }>;
  };
  leverage: {
    score: number;
    velocityScore: number;
    modifiableScore: number;
    safetyScore: number;
  };
  vitals: {
    sbp: number | null;
    dbp: number | null;
    homeSbp: number | null;
    homeDbp: number | null;
    hr: number | null;
    spo2: number | null;
    weightKg: number | null;
    bmi: number | null;
    waistCm: number | null;
    history: CockpitVitalPoint[];
  };
  medications: CockpitMedication[];
  allergies: CockpitAllergy[];
  listedConditions: CockpitListedCondition[];
  unlistedConditions: CockpitUnlistedCondition[];
  safetyHazards: CockpitSafetyHazard[];
  silentDrifts: CockpitSilentDrift[];
  extractedFacts: CockpitExtractedFact[];
  organPanels: CockpitOrganPanel[];
  derived: CockpitDerivedIndices;
  preventionItems: CockpitPreventionItem[];
  interventions: CockpitInterventionOption[];
  dispositions?: CockpitDispositionRecord[];
  progressNotes: CockpitProgressNoteSummary[];
  verification: {
    status: 'passed' | 'repaired' | 'vetoed' | 'fallback_deterministic';
    checksRun: number;
    vetoReasons: string[];
    fdaPosture: string;
  };
  engineLatencyMs: number;
}

// ── Tier 1: Panel Command Types ──────────────────────────────────────────────

export interface CockpitHarmCluster {
  id: string;
  title: string;
  shortTitle: string;
  count: number;
  tone: CockpitTone;
  owner: string;
  summary: string;
  patientIds: string[];
}

export interface CockpitChartTruthRow {
  id: string;
  condition: string;
  icd10: string;
  documentedPct: number;
  inferredTruePct: number;
  unlistedCount: number;
  rafDelta: number;
  tone: CockpitTone;
  patientIds: string[];
}

export interface CockpitCoverageSector {
  id: string;
  label: string;
  ring: 'general' | 'specific';
  currentPct: number;
  targetPct: number;
  openGapCount: number;
  authority: string;
  tone: CockpitTone;
  /**
   * 'care_gap': currentPct/openGapCount come from phm_edw.care_gap for measureCodes.
   * 'no_data': no measure in the EDW covers this sector; currentPct/openGapCount are 0
   * and must not be shown as coverage.
   */
  source: 'care_gap' | 'no_data';
  measureCodes: string[];
}

export interface CockpitLeverageNode {
  patientId: string;
  slug?: string;
  name: string;
  ageSex: string;
  mrn: string;
  cadence: CockpitCadence;
  visitLabel: string;
  leverageScore: number;
  velocityScore: number;
  modifiableScore: number;
  safetyScore: number;
  unlistedCount: number;
  safetyHazardCount: number;
  /** CKM 10-yr CVD estimate; null when its required inputs are missing. */
  prevent10Yr: number | null;
  kdigoCode: string;
  headline: string;
  nextAction?: string;
  velocityTag?: string;
  owner?: string;
  tier?: 'urgent' | 'batch' | 'complex' | 'stable';
  harmClusterIds: string[];
  conditionIds: string[];
  isArchetype: boolean;
}

export interface CockpitBatchProtocol {
  id: string;
  title: string;
  ownerRole: 'PharmD' | 'RN Care Manager' | 'Pre-Visit MD';
  patientCount: number;
  eventsAverted: number;
  starsBoost: number;
  harmsCleared: number;
  unlistedClosed: number;
  effortMinutes: number;
  guardrail: string;
  standingOrderTag: string;
  harmClusterIds: string[];
}

export interface CockpitPanelCommandResponse {
  provider: {
    id: number | null;
    name: string;
    scopeLabel: string;
    panelSize: number;
    todayScheduledTotal: number;
    todayHighLeverage: number;
    asyncDeteriorators: number;
  };
  kpis: {
    modifiableEvents10Yr: number;
    chartTruthPct: number;
    totalUnlistedDx: number;
    rafDelta: number;
    openHarmsCount: number;
    generalCoveragePct: number;
    specificCoveragePct: number;
    currentStars: number;
    projectedStars: number;
  };
  harmClusters: CockpitHarmCluster[];
  chartTruthRows: CockpitChartTruthRow[];
  coverageSectors: CockpitCoverageSector[];
  leverageNodes: CockpitLeverageNode[];
  batchProtocols: CockpitBatchProtocol[];
  legacyIntegrations: {
    openLoopsCount: number;
    afibAnticoagGaps: number;
    ampDueCount: number;
    autoOrdersPendingCosign: number;
    mtmReferralsOpen: number;
    /** No panel-level HCC capture source yet; the UI uses the HCC endpoint instead. */
    hccCapturePct: number | null;
    criticalSurveillanceAlerts: number;
  };
  /**
   * Harm clusters, chart-truth rows and leverage nodes are computed over this
   * evaluated sample, not the whole panel.
   */
  sample: { evaluatedPatients: number; demoArchetypes: number };
  /** Dotted paths of values that are model estimates rather than counts from data. */
  modeledFields: string[];
  sweepLatencyMs: number;
  dataSource: 'live_edw';
}

export interface CockpitBatchSimulationResponse {
  activeProtocolIds: string[];
  eventsAverted: number;
  remainingEvents10Yr: number;
  projectedStars: number;
  projectedChartTruthPct: number;
  remainingOpenHarms: number;
  projectedSpecificCoveragePct: number;
  totalEffortMinutes: number;
  huddleBrief: string;
}

export interface CockpitTodoCommitRequest {
  stagedConditions: Array<{ conditionId: string; icd10: string; name: string }>;
  activeInterventions: string[];
  stagedPrevention: string[];
  proposedTherapies?: Array<{ ingredient: string; dailyDoseMg?: number }>;
  notes?: string;
}

export interface CockpitTodoCommitResponse {
  committed: boolean;
  auditId: string;
  conditionsAdded: number;
  ordersStaged: number;
  /** Cockpit commits are saved in Medgnosis only; nothing is written to the host EHR. */
  ehrSync: 'not_sent';
  verification: {
    status: 'passed' | 'vetoed';
    vetoReasons: string[];
  };
  apSynthesis: string;
  patientAvs: string;
  handoffSummary: string;
}

export interface CockpitDelegateRequest {
  protocolIds: string[];
}

export interface CockpitDelegateResponse {
  delegated: boolean;
  auditId: string;
  protocolCount: number;
  impactedPatients: number;
  huddleBrief: string;
  handoffSummary: string;
}

export interface CockpitAiSynthesisResponse {
  status: 'verified_llm' | 'vetoed_fallback' | 'fallback_deterministic';
  model: string;
  usedLlm: boolean;
  synthesis: {
    executiveSummary: string;
    tradeoffs: string[];
    apNote: string;
    patientAvs: string;
  };
  verification: {
    status: string;
    veto_reasons: string[];
    numeric_checks_passed: number;
    provenance_checks_passed: number;
    safety_checks_passed: number;
  };
  latencyMs: number;
  fdaPosture: string;
}
