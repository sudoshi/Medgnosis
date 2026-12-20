// =============================================================================
// Admin Console — Core Clinical Governance Types
// Terminologies/VSAC, Clinical Knowledge/Bundles/Rules, AI/HTI-1 DSI, CDS Burden
// =============================================================================

export interface TerminologyCodeSystemSummary {
  codeSystem: string;
  codeCount: number;
  valueSetCount: number;
  latestVersion: string | null;
}

export interface MeasureBridgeDriftRow {
  measureCode: string;
  measureName: string;
  vsacCmsId: string | null;
  totalValueSets: number;
  unclassifiedCount: number;
  versionDrift: boolean;
  measureVersion: string | null;
  vsacExpansionVersion: string | null;
}

export interface TerminologiesSummary {
  totals: {
    valueSets: number;
    codes: number;
    bridgedMeasures: number;
    unbridgedCmsMeasures: number;
    expansionCacheEntries: number;
    crosswalkEntries: number;
    unmappedCrosswalks: number;
    dxOntologyEntries: number;
    measuresWithDrift: number;
    totalUnclassifiedValueSets: number;
  };
  codeSystems: TerminologyCodeSystemSummary[];
  measureBridges: MeasureBridgeDriftRow[];
  unbridgedCmsMeasures: string[];
  latestIngestedAt: string | null;
}

export interface VsacValueSetCatalogItem {
  value_set_oid: string;
  name: string;
  qdm_category: string | null;
  expansion_version: string | null;
  code_count: number;
  code_systems?: string[];
}

export interface VsacValueSetCodeItem {
  code: string;
  description: string | null;
  code_system: string;
  code_system_oid: string | null;
  code_system_version: string | null;
}

export interface ClinicalRuleSummaryItem {
  rule_id: number;
  entity: string;
  attribute: string;
  rule_name: string | null;
  operator: string | null;
  threshold_value: string | null;
  effective_from: string | null;
  effective_to: string | null;
  is_active: boolean;
  source_citation: string | null;
}

export interface ClinicalBundleAdminItem {
  bundle_code: string;
  bundle_name: string;
  category: string | null;
  icd10_pattern: string | null;
  measure_count: number;
  overlap_rule_count: number;
  is_active: boolean;
}

export interface ClinicalKnowledgeSummary {
  totals: {
    activeRules: number;
    totalRules: number;
    activeBundles: number;
    totalBundles: number;
    overlapRules: number;
    orderProtocols: number;
    cohorts: number;
    riskModels: number;
    cmsBenchmarks: number;
  };
  rules: ClinicalRuleSummaryItem[];
  bundles: ClinicalBundleAdminItem[];
  riskModels: Array<{
    model_code: string;
    model_name: string;
    model_version: string | null;
    model_type: string | null;
    description: string | null;
    is_active: boolean;
    scored_patients: number;
    open_care_gaps: number;
    last_computed: string | null;
  }>;
  cohorts: Array<{
    cohort_id: number;
    cohort_code: string | null;
    cohort_name: string;
    category: string | null;
    is_standard: boolean;
    member_count: number;
  }>;
  orderProtocols: Array<{
    protocol_id: number;
    protocol_code: string | null;
    protocol_name: string;
    item_count: number;
    enrolled_patients: number;
    is_active: boolean;
  }>;
}

export interface Hti1SourceAttributeCard {
  id: string;
  name: string;
  category: 'deterministic_clinical' | 'predictive_risk' | 'generative_synthesis';
  version: string;
  fdaClassification: string;
  intendedUse: string;
  cautionedOutOfScope: string;
  trainingAndValidationBasis: string;
  fairnessAndBiasNotes: string;
  maintenanceCadence: string;
  active: boolean;
  layer4Guarded: boolean;
}

export interface AiGovernanceSummary {
  providerConfig: {
    activeProvider: 'ollama' | 'anthropic' | 'gemini' | 'openai' | 'offline' | string;
    aiInsightsEnabled: boolean;
    anthropicBaaSigned: boolean;
    cloudPhiAllowed: boolean;
    ollamaBaseUrl: string;
    ollamaModel: string;
    abbyProvider: string;
    abbyFastModel: string | null;
    abbyDeepModel: string | null;
    abbyTtsEnabled: boolean;
    aetherisEngineUrl: string | null;
    persistedUpdatedAt: string | null;
    persistedUpdatedBy: string | null;
  };
  aetherisSidecar: {
    status: string;
    configured: boolean;
    reachable: boolean;
    engine: string | null;
    llmMode: string | null;
    synthModel: string | null;
    fdaMode: string | null;
  };
  layer4Vetoes30d: {
    total: number;
    byReason: Array<{ reason: string; count: number }>;
    latestAt: string | null;
  };
  consentCoverage: {
    activeUsers: number;
    consentedUsers: number;
    adoptionPct: number;
  };
  dsiRegistry: Hti1SourceAttributeCard[];
}

export interface CdsBurdenServiceMetric {
  service_id: string;
  total_feedback: number;
  accepted: number;
  overridden: number;
  override_rate: number;
  reasons: Array<{ reason_code: string; display: string | null; count: number }>;
}

export interface MeasureLibraryItem {
  measureId: number;
  measureCode: string;
  measureName: string;
  measureType: string;
  category: 'cms' | 'chronic';
  description: string | null;
  denominatorCriteria: string | null;
  numeratorCriteria: string | null;
  exclusionCriteria: string | null;
  denominatorException: string | null;
  isActive: boolean;
  effectiveStartDate: string | null;
  effectiveEndDate: string | null;
  bundleCode: string | null;
  bundleName: string | null;
  frequency: string | null;
  guidelineSource: string | null;
  loincCode: string | null;
  targetText: string | null;
  valueSetCount: number;
  vsacCmsId: string | null;
  denominator: number;
  numerator: number;
  exclusion: number;
  compliancePct: number | null;
}

export interface MeasureLibraryResponse {
  totals: {
    totalActive: number;
    totalInactive: number;
    cmsCount: number;
    chronicCount: number;
    evaluatedCount: number;
    avgCompliancePct: number;
    totalValueSetLinks: number;
  };
  measures: MeasureLibraryItem[];
}
