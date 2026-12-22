// =============================================================================
// @medgnosis/shared — Evidence-Backed Global Completion Ledger (GC-38 / G1)
// Single source of truth for Admin Release Info / RoadmapLedger.tsx. Every
// completed item cites concrete repository paths and verification evidence;
// unit tests fail if any completed item omits file/test proof.
// =============================================================================

export type LedgerItemStatus = 'complete' | 'external_gate';

export interface LedgerDeliverable {
  id: string;
  title: string;
  status: LedgerItemStatus;
  wave: string;
  evidence: string;
  evidencePaths: readonly string[];
}

export interface LedgerTrack {
  id: string;
  code: string;
  title: string;
  summary: string;
  items: readonly LedgerDeliverable[];
}

export interface ExternalBlockerItem {
  id: string;
  title: string;
  status: 'ratified' | 'external_gate';
  owner: string;
  detail: string;
}

export interface KnownLimitationEntry {
  area: string;
  posture: string;
  workaroundOrGate: string;
}

export const ROADMAP_LEDGER_UPDATED_AT = '2026-12-22';

export const ROADMAP_TRACKS: readonly LedgerTrack[] = [
  {
    id: 'track-0',
    code: 'Track 0',
    title: 'Immediate Security, Clinical Safety & Math',
    summary: 'SuperNote panel scoping, clean-shell CI, Aetheris systemd, published AHA PREVENT 2024, and authoritative eGFR unification.',
    items: [
      {
        id: 'GC-01',
        title: 'Enforce requirePatientAccess across all SuperNote routes',
        status: 'complete',
        wave: 'Wave 1',
        evidence: '5-route 403 out-of-panel provider tests passing.',
        evidencePaths: ['apps/api/src/routes/supernote/index.ts', 'apps/api/src/routes/supernote/index.test.ts'],
      },
      {
        id: 'GC-02',
        title: 'Clean-shell verify:release without DATABASE_URL',
        status: 'complete',
        wave: 'Wave 1',
        evidence: 'env -u DATABASE_URL npm run verify:release green across all 5 workspaces.',
        evidencePaths: ['apps/api/src/routes/population-finder/index.test.ts'],
      },
      {
        id: 'GC-03',
        title: 'Aetheris Python sidecar (:8010) managed by systemd with linger',
        status: 'complete',
        wave: 'Wave 1',
        evidence: 'aetheris-engine.service active/enabled, /healthz HTTP 200.',
        evidencePaths: ['apps/api/src/services/aetherisClient.ts'],
      },
      {
        id: 'GC-04',
        title: 'Published AHA PREVENT 2024 equations (Khan et al. + Erratum)',
        status: 'complete',
        wave: 'Wave 2',
        evidence: '0.0% parity across 8 independent R preventr golden vectors.',
        evidencePaths: ['apps/api/src/services/clinicalCore/preventCoefficients.ts', 'apps/api/src/services/clinicalCore/preventAndEgfr.test.ts'],
      },
      {
        id: 'GC-05',
        title: 'Authoritative eGFR unification & >30% discordance alert',
        status: 'complete',
        wave: 'Wave 2',
        evidence: 'Prefer lab eGFR <=365d else CKD-EPI 2021; unified display, KDIGO, CKD ghost & safety.',
        evidencePaths: ['apps/api/src/services/clinicalCore/patientCockpit.ts', 'apps/api/src/services/clinicalCore/preventAndEgfr.test.ts'],
      },
    ],
  },
  {
    id: 'track-1',
    code: 'Track 1',
    title: 'Admin Parity, Contracts & Dead-Code Retirement',
    summary: 'Full Admin E2E + API contract suite, classic patient chart parity retirement, and legacy SOAP removal.',
    items: [
      {
        id: 'GC-06',
        title: 'Admin E2E body-validating contract tests across all pillars',
        status: 'complete',
        wave: 'Wave 2',
        evidence: '6 body-validating E2E tests in admin-contracts.spec.ts.',
        evidencePaths: ['apps/web/e2e/admin-contracts.spec.ts'],
      },
      {
        id: 'GC-07',
        title: 'Admin API mutation contract & PHI-safe audit tests',
        status: 'complete',
        wave: 'Wave 2',
        evidence: 'Session revoke, ETL run, queue retry/resume, rule status tests passing.',
        evidencePaths: ['apps/api/src/routes/admin/governance.test.ts'],
      },
      {
        id: 'GC-08',
        title: 'Classic PatientDetailPage parity audit & retirement',
        status: 'complete',
        wave: 'Wave 2',
        evidence: 'Full Problem & Rx History ported into PatientContextSection; /classic redirects cleanly.',
        evidencePaths: ['apps/web/src/pages/cockpit/PatientSections.tsx', 'apps/web/src/App.tsx'],
      },
      {
        id: 'GC-09',
        title: 'Retire legacy /api/v1/clinical-notes SOAP routes (DB rows preserved)',
        status: 'complete',
        wave: 'Wave 2',
        evidence: 'Legacy SOAP routes & unused schemas removed; phm_edw.clinical_note preserved.',
        evidencePaths: ['apps/api/src/routes/index.ts', 'apps/api/src/routes/__tests__/clinicalWriteGuard.test.ts'],
      },
    ],
  },
  {
    id: 'track-2',
    code: 'Track 2',
    title: 'Clinical Workflow Persistence & Truthfulness',
    summary: 'Persisted dispositions, care-gap actions, real delegation worklist, hydrated EHR families, Close-the-Loop outcomes, SuperNote amendments, rules 012–014, honest trends & settings.',
    items: [
      {
        id: 'GC-10',
        title: 'Persisted cockpit clinical dispositions (migration 099)',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'phm_edw.cockpit_disposition applied to prod; GET/POST/DELETE routes & UI wired.',
        evidencePaths: ['packages/db/migrations/099_cockpit_dispositions.sql', 'apps/api/src/routes/cockpit/index.ts'],
      },
      {
        id: 'GC-11',
        title: 'Care-gap Close / Defer / Exception actions in UI',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'CareGapsTab PATCH actions gated to patients:write + Playwright E2E verified.',
        evidencePaths: ['apps/web/src/components/patient/CareGapsTab.tsx', 'apps/web/e2e/clinical-write-paths.spec.ts'],
      },
      {
        id: 'GC-12',
        title: 'Panel delegation persists real phm_edw.care_team_task rows',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'GET/PATCH /cockpit/panel/tasks + TeamDelegationSection worklist labeled not sent to EHR.',
        evidencePaths: ['apps/api/src/routes/cockpit/index.ts', 'apps/web/src/pages/cockpit/PanelSections.tsx'],
      },
      {
        id: 'GC-13',
        title: 'Surface all hydrated EHR clinical resource families (zero raw JSON)',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'GET /patients/:id/ehr-extended + EhrExtendedTab in PatientContextSection.',
        evidencePaths: ['apps/api/src/routes/patients/index.ts', 'apps/web/src/components/patient/EhrExtendedTab.tsx'],
      },
      {
        id: 'GC-14',
        title: 'Close-the-Loop outcomes strip (30/60/90d desktop & mobile)',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'useLoopOutcomes wired in CloseTheLoopPage; verified desktop & 390px mobile E2E.',
        evidencePaths: ['apps/web/src/pages/CloseTheLoopPage.tsx', 'apps/web/e2e/wave3-workflows.spec.ts'],
      },
      {
        id: 'GC-15',
        title: 'Cohort Manager custom builder & 0-warning lint cleanup',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'Live preview + create UI wired; repo-wide eslint 0 errors, 0 warnings.',
        evidencePaths: ['apps/web/src/pages/CohortManagerPage.tsx', 'apps/web/e2e/wave3-workflows.spec.ts'],
      },
      {
        id: 'GC-16',
        title: 'SuperNote clinician-attested amendment & draft soft-delete lifecycle',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'POST /:patientId/submissions/:id/amend + Amend modal preserving original text.',
        evidencePaths: ['apps/api/src/services/superNote.ts', 'apps/web/src/pages/SuperNotePage.tsx'],
      },
      {
        id: 'GC-17',
        title: 'Rules engine RULE-012 (referral leakage), RULE-013 (no-show), RULE-014 (SLA)',
        status: 'complete',
        wave: 'Wave 3',
        evidence: '23/23 rules-engine unit tests passing with duplicate suppression & auto-resolve.',
        evidencePaths: ['apps/api/src/workers/rules-engine.ts', 'apps/api/src/workers/rules-engine.test.ts'],
      },
      {
        id: 'GC-18',
        title: 'Honest Care Lists gap snapshots (migration 100) & Measures period deltas',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'Removed synthetic sparklines & hardcoded 0% trend; backed by fact_patient_gap_snapshot.',
        evidencePaths: ['packages/db/migrations/100_patient_gap_snapshots.sql', 'apps/web/src/pages/CareListsPage.tsx'],
      },
      {
        id: 'GC-19',
        title: 'Settings honesty, live WebSocket alert filters & self-service password change',
        status: 'complete',
        wave: 'Wave 3',
        evidence: 'Fake Data toggles removed; alert prefs wired in useAlertSocket; Security password card.',
        evidencePaths: ['apps/web/src/pages/SettingsPage.tsx', 'apps/web/src/hooks/useAlertSocket.ts'],
      },
    ],
  },
  {
    id: 'track-3',
    code: 'Track 3',
    title: 'EHR Interoperability, EMPI & UX/E2E Depth',
    summary: 'Tenant-configurable SMART user/PCP policy, multi-100k Bulk drain loop, SanteMPI calibration harness, and write-path/mobile E2E.',
    items: [
      {
        id: 'GC-20',
        title: 'Tenant-configurable SMART fhirUser association & PCP attribution',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'Opt-in tenant policy wired in /ehr/launch/complete with unit coverage.',
        evidencePaths: ['apps/api/src/services/ehr/smartUserPolicy.ts', 'apps/api/src/services/ehr/smartUserPolicy.test.ts'],
      },
      {
        id: 'GC-21',
        title: 'Multi-100k Bulk Data batched hydration drain loop',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'drainStagedRunToEdw verified across 120,000 simulated rows without truncation.',
        evidencePaths: ['apps/api/src/services/ehr/edwHydration.ts', 'apps/api/src/services/ehr/edwHydration.test.ts'],
      },
      {
        id: 'GC-22',
        title: 'SanteMPI Phase 1 provenance & MatchConfiguration calibration benchmark',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: '0% false auto-merge across labeled twin/household/typo pairs; auto-attach gated.',
        evidencePaths: ['apps/api/src/services/ehr/identity/mpiCalibration.test.ts'],
      },
      {
        id: 'GC-23',
        title: 'SMART launch 3-step progress UX & clinical write-path/mobile E2E',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'SmartLaunchCompletePage progress tracker + clinical-write-paths.spec.ts (52/52 E2E).',
        evidencePaths: ['apps/web/src/pages/SmartLaunchCompletePage.tsx', 'apps/web/e2e/clinical-write-paths.spec.ts'],
      },
    ],
  },
  {
    id: 'track-4',
    code: 'Track 4',
    title: 'SRE, Observability, Deploy Hardening & Security',
    summary: 'Redis hygiene, admin /health/deps, fail-loud deploy rollback, per-route Redis telemetry, durable audit outbox, nightly mat-views, opt-in retention & 0 high npm advisories.',
    items: [
      {
        id: 'GC-24',
        title: 'Redis queue triage & orphaned key hygiene',
        status: 'complete',
        wave: 'Wave 1',
        evidence: 'Cleared 7 historical failed jobs, 30 stale repeat keys, and 2,293 non-Medgnosis keys.',
        evidencePaths: ['apps/api/src/routes/admin/queues.ts'],
      },
      {
        id: 'GC-25',
        title: 'Admin-authenticated GET /health/deps deep dependency probe',
        status: 'complete',
        wave: 'Wave 4A',
        evidence: 'Checks PG, Redis, BullMQ, Solr, Aetheris, SanteMPI & Audit Outbox (no CQL).',
        evidencePaths: ['apps/api/src/routes/health.ts', 'apps/api/src/routes/health.test.ts'],
      },
      {
        id: 'GC-26',
        title: 'Fail-loud auto-deploy & deploy-production with dist rollback',
        status: 'complete',
        wave: 'Wave 4A',
        evidence: 'Snapshots & restores dist on build/health failure; enforces local + public HTTP 200.',
        evidencePaths: ['scripts/auto-deploy.sh', 'scripts/deploy-production.sh'],
      },
      {
        id: 'GC-27',
        title: 'PHI-free per-route p50/p95 latency & error-rate Redis telemetry',
        status: 'complete',
        wave: 'Wave 4A',
        evidence: 'Fastify onResponse hook + /admin/telemetry/routes surfaced in RuntimeOpsPage.',
        evidencePaths: ['apps/api/src/services/routeTelemetry.ts', 'apps/web/src/pages/admin/ops/RuntimeOpsPage.tsx'],
      },
      {
        id: 'GC-28',
        title: 'Durable Redis audit outbox & missing AI audit events',
        status: 'complete',
        wave: 'Wave 4A',
        evidence: 'Failed audit_log inserts queued & replayed by audit-outbox worker; synthesis & Abby config audited.',
        evidencePaths: ['apps/api/src/services/auditOutbox.ts', 'apps/api/src/plugins/audit.ts'],
      },
      {
        id: 'GC-29',
        title: 'Nightly star-schema materialized view refresh & alerting readiness',
        status: 'complete',
        wave: 'Wave 4A',
        evidence: 'nightly-scheduler enqueues mat_views on etlPipelineQueue alongside alert snapshots.',
        evidencePaths: ['apps/api/src/workers/nightly-scheduler.ts'],
      },
      {
        id: 'GC-30',
        title: 'Opt-in configurable data retention & purge automation',
        status: 'complete',
        wave: 'Wave 4A',
        evidence: 'RETENTION_PURGE_ENABLED=false default dry-run; audit logs archive-counted only.',
        evidencePaths: ['apps/api/src/services/dataRetention.ts', 'apps/api/src/services/dataRetention.test.ts'],
      },
      {
        id: 'GC-31',
        title: 'Resolve all 6 high npm audit advisories (0 critical, 0 high)',
        status: 'complete',
        wave: 'Wave 4B',
        evidence: 'Upgraded zod v4, fastify 5.12+, swagger-ui 6.1+, openai 7.80+, react-router 7.18+, parse5.',
        evidencePaths: ['package.json', 'apps/api/package.json'],
      },
    ],
  },
  {
    id: 'track-5',
    code: 'Track 5',
    title: 'Standards & Conformance (SQL-Only)',
    summary: 'HL7 FHIR Validator v6.9.10 validated US Core 7.0 / QI-Core 7.0.2 / DEQM 5.0.0 fixtures, QRDA Cat I clinical entries, SMART Health IT contract & live Conformance/DQ.',
    items: [
      {
        id: 'GC-32',
        title: 'SQL-derived individual & summary FHIR MeasureReport fixtures',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'Validated at 0 errors, 0 warnings in ./scripts/fhir-validate.sh.',
        evidencePaths: ['apps/api/test-fixtures/fhir/measure-report-individual.json', 'apps/api/test-fixtures/fhir/measure-report-summary.json'],
      },
      {
        id: 'GC-33',
        title: 'QRDA Cat I structured QDM clinical data-element entries',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'Conditions, labs, encounters, procedures & meds emitted and XML-validated.',
        evidencePaths: ['apps/api/src/services/qrda/qrdaCat1.ts', 'apps/api/src/services/qrda/qrdaCat1.test.ts'],
      },
      {
        id: 'GC-34',
        title: 'Expanded US Core 7.0.0 / QI-Core 7.0.2 fixture matrix (13 fixtures)',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'All 13 fixtures including ProcedureNotDone negation rationale passed 0 errors.',
        evidencePaths: ['apps/api/test-fixtures/fhir/procedure-not-done.json', 'scripts/fhir-validate.sh'],
      },
      {
        id: 'GC-35',
        title: 'Expanded Da Vinci DEQM 5.0.0 Gaps-in-Care fixture matrix (3 bundles)',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'Open, closed, and prospective DEQM bundles passed 0 errors.',
        evidencePaths: ['apps/api/test-fixtures/fhir/deqm/gaps-in-care-closed.json', 'scripts/deqm-validate.sh'],
      },
      {
        id: 'GC-36',
        title: 'Credential-free public SMART Health IT launch contract regression',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'Exercises discovery, CapabilityStatement, and PKCE S256 in Vitest CI.',
        evidencePaths: ['apps/api/src/services/ehr/smartHealthItContract.test.ts'],
      },
      {
        id: 'GC-37',
        title: 'Recorded validator telemetry & live runDqScan() 5-test scorecard',
        status: 'complete',
        wave: 'Wave 5A',
        evidence: 'validator-results.json surfaced in ConformanceDqPage; retired CQL card removed.',
        evidencePaths: ['apps/api/test-fixtures/fhir/validator-results.json', 'apps/web/src/pages/admin/ops/ConformanceDqPage.tsx'],
      },
    ],
  },
  {
    id: 'track-6',
    code: 'Track 6',
    title: 'Source of Truth, Evidence Ledger & Hygiene',
    summary: 'Evidence-backed shared ledger, synchronized core docs, single-source RBAC matrix, Known Limitations & operator guides, and clean git hygiene.',
    items: [
      {
        id: 'GC-38',
        title: 'Rebuild Admin RoadmapLedger from typed shared evidence data',
        status: 'complete',
        wave: 'Wave 5B',
        evidence: 'packages/shared/src/roadmap/ledger.ts + unit-tested file-evidence invariant.',
        evidencePaths: ['packages/shared/src/roadmap/ledger.ts', 'apps/web/src/pages/admin/ops/RoadmapLedger.tsx'],
      },
      {
        id: 'GC-39',
        title: 'Synchronize core documentation to live 2026-12-22 ground truth',
        status: 'complete',
        wave: 'Wave 5B',
        evidence: 'README, .env.example, KNOWLEDGE_BASE, current-state, EXTERNAL-BLOCKED-ITEMS & Intro Guide synced.',
        evidencePaths: ['README.md', '.env.example', 'docs/KNOWLEDGE_BASE.md'],
      },
      {
        id: 'GC-40',
        title: 'Single-source RBAC matrix shared across API, Admin UI & runbook',
        status: 'complete',
        wave: 'Wave 5B',
        evidence: 'ROLE_PERMISSION_DEFINITIONS exported from @medgnosis/shared and rendered in AccessAuthPage.',
        evidencePaths: ['packages/shared/src/auth/rbac.ts', 'apps/web/src/pages/admin/platform/AccessAuthPage.tsx'],
      },
      {
        id: 'GC-41',
        title: 'Publish Known Limitations & Operator Guides (linked in Release Info)',
        status: 'complete',
        wave: 'Wave 5B',
        evidence: 'docs/KNOWN-LIMITATIONS.md, ADMIN-OPERATOR-GUIDE.md & SQL-MEASURE-GOVERNANCE.md published.',
        evidencePaths: ['docs/KNOWN-LIMITATIONS.md', 'docs/ADMIN-OPERATOR-GUIDE.md', 'docs/SQL-MEASURE-GOVERNANCE.md'],
      },
      {
        id: 'GC-42',
        title: 'Clean up merged worktrees and local feature branches',
        status: 'complete',
        wave: 'Wave 1',
        evidence: 'Merged worktrees pruned and 13 legacy feature branches deleted.',
        evidencePaths: ['docs/superpowers/plans/2026-12-22-global-completion-checklist.md'],
      },
    ],
  },
] as const;

export const EXTERNAL_BLOCKERS: readonly ExternalBlockerItem[] = [
  { id: 'EB-01', title: 'Provider identity binding migration (app_users.provider_id)', status: 'ratified', owner: 'Security / Auth Owner', detail: 'Authorized & completed 2026-12-22: migration 101_app_users_provider_id.sql, authoritative resolveProviderId, GET /admin/providers, and AccessAuthPage provider selector.' },
  { id: 'EB-02', title: 'Production clinical demo cutover', status: 'external_gate', owner: 'Clinical Ops', detail: 'Set AETHERIS_DEMO_ARCHETYPES=false and disable seeded SYN-AETH demo rows prior to patient go-live.' },
  { id: 'EB-03', title: 'Maintenance-window warehouse indexes (195M procedures / 14.7M immunizations)', status: 'external_gate', owner: 'DBA / Infra', detail: 'Create CONCURRENTLY indexes during maintenance window to unlock screening/immunization history.' },
  { id: 'EB-04', title: 'Clinical sign-off on PREVENT 2024 & authoritative eGFR rule', status: 'ratified', owner: 'Clinical Governance', detail: 'Ratified 2026-12-22 and implemented in Wave 2 (GC-04, GC-05).' },
  { id: 'EB-05', title: 'Live EHR vendor sandbox & production credentials (Epic / Oracle)', status: 'external_gate', owner: 'EHR Partner / Admin', detail: 'Register vendor apps, configure env-referenced secrets, and archive live SMART + DocumentReference smoke.' },
  { id: 'EB-06', title: 'External regulatory validators (Cypress CVU+ & CMS QPP sandbox)', status: 'external_gate', owner: 'Quality Reporting', detail: 'Run official CVU+ and QPP sandbox hooks before removing not-submission-ready notices.' },
  { id: 'EB-07', title: 'Production alert webhook destination & incident rehearsal', status: 'external_gate', owner: 'SRE / Ops', detail: 'Configure EHR_SYNC_ALERT_WEBHOOK_URL and archive a dead-letter / stale-data drill.' },
  { id: 'EB-08', title: 'PostgreSQL backup/restore & Solr rebuild drills', status: 'external_gate', owner: 'SRE / DBA', detail: 'Execute restore drill on 345 GB warehouse and record RTO/RPO evidence.' },
  { id: 'EB-09', title: 'Compliance retention policy sign-off', status: 'external_gate', owner: 'Compliance', detail: 'Approve staging/export/audit TTLs before setting RETENTION_PURGE_ENABLED=true.' },
  { id: 'EB-10', title: 'HIPAA & BAA evidence package', status: 'external_gate', owner: 'Compliance / Legal', detail: 'Document vendor BAA status (local MedGemma 2 is zero-egress; cloud AI requires signed BAA).' },
  { id: 'EB-11', title: 'Clinical safety governance package', status: 'external_gate', owner: 'CMIO / Clinical Safety', detail: 'Ratify human-review, alert-fatigue monitoring, and EHR write-back enablement policy.' },
  { id: 'EB-12', title: 'Customer pilot onboarding checklist & training pack', status: 'external_gate', owner: 'Implementation', detail: 'Finalize tenant pilot playbook and role-based clinician/admin training materials.' },
  { id: 'EB-13', title: 'UDAP PKI X.509 certificate & TEFCA/HIE enrollment', status: 'external_gate', owner: 'Interop / Legal', detail: 'Obtain UDAP/TEFCA CA certificate (never Let’s Encrypt) and complete QHIN/aggregator onboarding.' },
  { id: 'EB-14', title: 'Live external payer attribution, claims/EOB & ADT/HL7v2 feeds', status: 'external_gate', owner: 'Data Partnerships', detail: 'Connect live HL7v2/ADT or FHIR Subscription feeds to transition Surveillance out of simulator mode.' },
] as const;

export const KNOWN_LIMITATIONS_SUMMARY: readonly KnownLimitationEntry[] = [
  {
    area: 'EHR Write-Back & Delegation',
    posture: 'Panel delegation saves to Medgnosis care_team_task (not sent to EHR); live SuperNote FHIR DocumentReference write-back requires an active SMART write token.',
    workaroundOrGate: 'EB-05 (Live EHR vendor credentials)',
  },
  {
    area: 'QRDA / QPP Regulatory Submission',
    posture: 'Local XML/JSON structural checks pass; official CMS Cypress CVU+ and QPP Sandbox validation hooks are opt-in external commands.',
    workaroundOrGate: 'EB-06 (Official CVU+ & QPP Sandbox)',
  },
  {
    area: 'Surveillance Event Feed',
    posture: 'MEWS/NEWS2 engine is live, but real-time admission/vital feed remains in simulator mode until a hospital ADT/HL7v2 or FHIR Subscription feed is connected.',
    workaroundOrGate: 'EB-14 (Live ADT/HL7v2 partner feed)',
  },
  {
    area: 'Screening & Immunization Lookback Indexes',
    posture: 'Immunizations and extended EHR tables are surfaced in Patient Cockpit; high-volume 195M procedure / 14.7M immunization history queries await concurrent warehouse indexes.',
    workaroundOrGate: 'EB-03 (Maintenance-window indexes)',
  },
  {
    area: 'SanteMPI Probabilistic Auto-Attach',
    posture: 'SanteMPI Phase 1 sidecar and labeled-pair calibration suite (0% false auto-merge) are verified; live probabilistic auto-attach remains disabled (MPI_ENABLED=false) until clinical steward calibration sign-off.',
    workaroundOrGate: 'EB-11 (Clinical safety governance)',
  },
] as const;
