// =============================================================================
// Admin — Roadmap Tab (Application Delivery & Capability Status Table)
// Dense Phansalkar status ledger replacing multi-column Kanban panels with
// instant track filtering, completion telemetry, inline status management,
// and expandable deliverable checklists.
// =============================================================================

import { Fragment, useMemo, useState } from 'react';
import type { ElementType } from 'react';
import {
  Activity,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Clock3,
  Cpu,
  Database,
  FileCheck2,
  GitBranch,
  Globe2,
  Network,
  RefreshCcw,
  Scale,
  Search,
  ServerCog,
  ShieldCheck,
  Sparkles,
  TestTube2,
  Workflow,
} from 'lucide-react';

type RoadmapStatus = 'complete' | 'active' | 'next';

interface RoadmapTask {
  label: string;
  done: boolean;
}

interface RoadmapItem {
  id: string;
  title: string;
  track: string;
  status: RoadmapStatus;
  icon: ElementType;
  description: string;
  evidence: string;
  tasks: RoadmapTask[];
}

const INITIAL_ROADMAP_ITEMS: RoadmapItem[] = [
  {
    id: 'aetheris-cockpit',
    title: 'Aetheris Clinical Cockpit & Quiet-Precision UI',
    track: 'Clinical UX',
    status: 'complete',
    icon: Sparkles,
    description: 'Tier 1 Panel Command, Tier 2 Patient Synthesis, Epic/Cerner Flowsheet, CDS Unlisted & Safety Proof Drawer, and dual-theme suite harmonization.',
    evidence: 'All primary cockpit, analytics, care lists, 25 cohorts, V28 coding, settings, and admin workspaces are live.',
    tasks: [
      { label: 'Tier 1 Panel Command + 44px collapsing sub-view context bars', done: true },
      { label: 'Epic/Cerner Nursing & Clinical Review Flowsheet with Day/Time toggle', done: true },
      { label: 'Phansalkar CDS Unlisted & Safety ledger + 3-part Proof Drawer', done: true },
      { label: 'Dual-theme Obsidian Dark + Daylight Ceramic harmonization across all routes', done: true },
    ],
  },
  {
    id: 'medgemma-abby',
    title: 'Local MedGemma 2 GPU & Context-Aware Abby 2.0',
    track: 'Clinical AI',
    status: 'complete',
    icon: Cpu,
    description: 'Host Ollama v0.40.25 running medgemma2 100% on RTX 3080 GPU with Layer 4 deterministic verification and context-aware Abby SSE assistant.',
    evidence: 'Live Layer 4 synthesis verified on GPU (4.5s); Abby streams patient/panel/admin context with 1-click actions.',
    tasks: [
      { label: 'Upgrade Ollama to v0.40.25 with medgemma2 on RTX 3080 GPU', done: true },
      { label: 'Layer 4 deterministic verification gate (allergies, numeric ranges, provenance)', done: true },
      { label: 'Abby 2.0 context-aware streaming chat + tool dispatch', done: true },
      { label: 'Gemini Helium cloud escalation path ready', done: true },
    ],
  },
  {
    id: 'clinical-workspace',
    title: 'Clinical Workspace Foundation',
    track: 'Product Core',
    status: 'complete',
    icon: Activity,
    description: 'Patient directory, care-burden worklists with 6-month trend sparklines, alert triage, encounter notes, and provider-scoped clinical workflows.',
    evidence: 'Patients, Care Lists, Measures high-burden drill-down, Alerts, Encounter Note, and SuperNote are live.',
    tasks: [
      { label: 'Patient chart and longitudinal clinical tabs', done: true },
      { label: 'Care Lists CDS care-burden triage with 6M trend sparklines', done: true },
      { label: 'Measures automatic high-burden patient drill-down', done: true },
      { label: 'Pre-filled Encounter Note A&P handoff from staged actions', done: true },
    ],
  },
  {
    id: 'cds-parity',
    title: 'CDS, 25 Primary Care Cohorts & CMS-HCC V28',
    track: 'Clinical Decision Support',
    status: 'complete',
    icon: Workflow,
    description: 'Rules engine, problem-list analytics, 25 urgency-triaged primary care cohorts, closed-loop PCP handoffs, surveillance, and V28 HCC scenarios.',
    evidence: '25 standard cohorts seeded in Postgres + 8 CMS-HCC V28 revenue/quality scenarios ($1.01M est. lift) live.',
    tasks: [
      { label: '25 Primary Care / Chronic / Prevention cohorts with urgency triage', done: true },
      { label: '8 CMS-HCC V28 revenue & quality scenarios with MEAT checklists', done: true },
      { label: 'Close-the-loop, Population Finder, and Anticipatory Care', done: true },
      { label: 'Real-time Surveillance (MEWS/NEWS2) & Data Quality 5-test scorecard', done: true },
    ],
  },
  {
    id: 'standards-foundation',
    title: 'FHIR R4 / CQL / DEQM / VSAC Foundation',
    track: 'Standards',
    status: 'complete',
    icon: Globe2,
    description: 'US Core/QI-Core projection, VSAC terminology bindings, CQL sidecar execution, MeasureReport persistence, and DEQM/QRDA export paths.',
    evidence: 'FHIR services, CQL loader/client, MeasureReport store, DEQM, QRDA, and VSAC services are implemented.',
    tasks: [
      { label: 'US Core and QI-Core constants and resource projections', done: true },
      { label: 'VSAC value-set service and version-pinned measure bindings', done: true },
      { label: 'CQL sidecar execution seam', done: true },
      { label: 'MeasureReport, DEQM, and QRDA Cat I/III export endpoints', done: true },
    ],
  },
  {
    id: 'ehr-integration',
    title: 'Vendor-Neutral EHR & Live FHIR Endpoints',
    track: 'Interoperability',
    status: 'complete',
    icon: Network,
    description: 'SMART launch, Backend Services, live FHIR R4 CapabilityStatement probing, tenant registry, capability diagnostics, and Bulk Data ledger.',
    evidence: 'EHR admin routes, live CapabilityStatement probes, SMART launch, token metadata, and bulk job ledger active.',
    tasks: [
      { label: 'Tenant registry and vendor-neutral client configuration', done: true },
      { label: 'Live FHIR R4 /metadata CapabilityStatement probe & latency monitor', done: true },
      { label: 'SMART discovery, launch flows, and Backend Services token path', done: true },
      { label: 'Bulk Data job kickoff, polling ledger, and scheduling', done: true },
    ],
  },
  {
    id: 'qdm-bridge',
    title: 'FHIR / QDM Dimensional Bridge',
    track: 'Quality Analytics',
    status: 'complete',
    icon: Scale,
    description: 'QDM evidence spine, EDW-to-QI-Core projection, CQL shadow star rows, reconciliation, and source-aware lineage.',
    evidence: 'Migrations 068–092, QDM services, CQL shadow refresh, reconciliation, and lineage views are live.',
    tasks: [
      { label: 'QDM event and FHIR crosswalk foundation', done: true },
      { label: 'CQL MeasureReport evidence persistence', done: true },
      { label: 'Shadow fact_measure_result materialization', done: true },
      { label: 'PHI-safe bridge run and issue ledger', done: true },
    ],
  },
  {
    id: 'governance-ui',
    title: 'Governance, EMPI & Admin Operations',
    track: 'Operations',
    status: 'complete',
    icon: ShieldCheck,
    description: 'Auth provider management, System Health, Measure Governance, EMPI Identity Review, live ETL pipeline controls, and Audit Log.',
    evidence: 'All 11 Admin tabs harmonized with E2E smoke coverage and live operational actions.',
    tasks: [
      { label: 'Admin auth-provider and MFA/session security management', done: true },
      { label: 'Measure Governance promotion, drift worklist & reviewer workflow', done: true },
      { label: 'EMPI Identity Review steward merge & un-merge queue', done: true },
      { label: 'Live ETL pipeline runner (mat views, measures, cohort flags)', done: true },
    ],
  },
  {
    id: 'semantic-drift',
    title: 'CMS122 Semantic Drift Adjudication',
    track: 'Clinical Governance',
    status: 'active',
    icon: ClipboardCheck,
    description: 'Clinically adjudicate CMS122 vs DM-02 residual drift buckets before any CQL-authoritative promotion decision.',
    evidence: 'CMS122 remains safely in cql_shadow with sql_bundle authority while drift dossier rows are reviewed.',
    tasks: [
      { label: 'Persist aggregate and patient-level drift classifications', done: true },
      { label: 'Expose compact worklist, reviewer workflow, and audited detail route', done: true },
      { label: 'Clinically adjudicate residual drift buckets', done: false },
      { label: 'Approve or reject CQL-authoritative baseline promotion', done: false },
    ],
  },
  {
    id: 'qdm-expansion',
    title: 'QDM Datatype Expansion',
    track: 'Bridge Expansion',
    status: 'active',
    icon: Database,
    description: 'Extend QDM bridge beyond CMS122 vertical slice to broader timing, medication duration, negation, and actor/entity relations.',
    evidence: 'Vertical slice live in production; medication duration & negation fixtures queued next.',
    tasks: [
      { label: 'Patient, diagnosis, encounter, and lab evidence slice', done: true },
      { label: 'Medication duration and negation fixtures', done: false },
      { label: 'Actor/entity relationship bridge', done: false },
      { label: 'QDM-first star ETL for additional facts', done: false },
    ],
  },
  {
    id: 'production-onboarding',
    title: 'Production Customer EHR Onboarding',
    track: 'Interoperability',
    status: 'active',
    icon: ServerCog,
    description: 'Transition from sandbox readiness to production Epic / Oracle Health customer tenant registration and launch certification.',
    evidence: 'SMART Health IT & Epic sandbox tenants registered; external customer credentials environment-specific.',
    tasks: [
      { label: 'Local SMART / HAPI / Epic sandbox configuration', done: true },
      { label: 'Production vendor app registration and credential capture', done: false },
      { label: 'Sandbox launch certification evidence capture', done: false },
      { label: 'Production tenant monitoring and runbook signoff', done: false },
    ],
  },
  {
    id: 'validator-gates',
    title: 'External Validator & Submission Gates',
    track: 'Conformance',
    status: 'next',
    icon: TestTube2,
    description: 'Integrate Cypress / CVU+ and HL7 FHIR Validator conformance checks before marking QRDA/DEQM exports submission-ready.',
    evidence: 'DEQM, QRDA Cat I/III, and QPP JSON exports active with explicit not-submission-ready guardrail.',
    tasks: [
      { label: 'QI-Core fixture validation matrix', done: false },
      { label: 'DEQM Gaps-in-Care validator samples', done: false },
      { label: 'QRDA Cat I / Cat III Cypress validation package', done: false },
      { label: 'Measure-specific regression test deck', done: false },
    ],
  },
  {
    id: 'scheduled-ops',
    title: 'Scheduled Bridge & Nightly ETL Automation',
    track: 'Operations',
    status: 'next',
    icon: RefreshCcw,
    description: 'Automate scheduled QDM shadow refresh and star-schema ETL runs with stale-run alerting and retention policies.',
    evidence: 'Manual pipeline runner, PHI-safe run ledger, and issue tracking are live.',
    tasks: [
      { label: 'On-demand ETL and shadow refresh controls', done: true },
      { label: 'Cron schedule definition and retention policy', done: false },
      { label: 'Alerting for stale or failed bridge/ETL runs', done: false },
      { label: 'Historical evidence volume and latency telemetry', done: false },
    ],
  },
  {
    id: 'payer-data',
    title: 'Payer Claims, ADT & HIE Data Expansion',
    track: 'Data Acquisition',
    status: 'next',
    icon: BellRing,
    description: 'Add longitudinal external payer FHIR claims, attribution rosters, and real-time ADT/HIE event ingestion.',
    evidence: 'Bulk Data job ledger foundation is in place; payer/ADT normalization is the next acquisition phase.',
    tasks: [
      { label: 'Bulk Data job ledger foundation', done: true },
      { label: 'Attribution roster ingestion', done: false },
      { label: 'Claims and payer FHIR data contracts', done: false },
      { label: 'ADT/HIE feed normalization strategy', done: false },
    ],
  },
  {
    id: 'release-discipline',
    title: 'Automated Release & Evidence Gates',
    track: 'Delivery',
    status: 'next',
    icon: GitBranch,
    description: 'Keep production deploys gated by typecheck, lint, unit/E2E suites, migration dry-runs, and automated release evidence.',
    evidence: 'Root verify:release, Playwright E2E, auto-deploy daemon, and live HTTP 200 checks are active.',
    tasks: [
      { label: 'Root typecheck, lint, test, and build gates', done: true },
      { label: 'Migration dry-run and Playwright smoke gates', done: true },
      { label: 'Auto-deploy daemon + Apache static asset permissions', done: true },
      { label: 'Automated release evidence bundle archive', done: false },
    ],
  },
];

const STATUS_META: Record<RoadmapStatus, { label: string; chip: string; bar: string; icon: ElementType }> = {
  complete: { label: 'Complete', chip: 'optimal', bar: 'bg-emerald', icon: CheckCircle2 },
  active:   { label: 'Active',   chip: 'caution', bar: 'bg-amber',   icon: Clock3       },
  next:     { label: 'Next',     chip: 'info',    bar: 'bg-info',    icon: Circle       },
};

export function RoadmapTab() {
  const [items, setItems] = useState<RoadmapItem[]>(INITIAL_ROADMAP_ITEMS);
  const [statusFilter, setStatusFilter] = useState<'all' | RoadmapStatus>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>('semantic-drift');

  const counts = useMemo(() => {
    const complete = items.filter((i) => i.status === 'complete').length;
    const active = items.filter((i) => i.status === 'active').length;
    const next = items.filter((i) => i.status === 'next').length;
    const allTasks = items.flatMap((i) => i.tasks);
    const doneTasks = allTasks.filter((t) => t.done).length;
    return {
      complete,
      active,
      next,
      total: items.length,
      pct: Math.round((complete / Math.max(1, items.length)) * 100),
      doneTasks,
      totalTasks: allTasks.length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.track.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.evidence.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, statusFilter, query]);

  const updateStatus = (id: string, nextStatus: RoadmapStatus) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: nextStatus } : it)));
  };

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0 animate-fade-up">
      {/* Executive Application Status KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="neo-surface px-3.5 py-2.5">
          <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
            Application Readiness
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-data text-xl font-extrabold text-[var(--primary)] tabular-nums">
              {counts.pct}%
            </span>
            <span className="font-data text-[10.5px] text-ghost tabular-nums">
              {counts.doneTasks}/{counts.totalTasks} deliverables
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-well)]">
            <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${counts.pct}%` }} />
          </div>
        </div>

        <div className="neo-surface px-3.5 py-2.5">
          <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
            Complete Workstreams
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-data text-xl font-extrabold text-emerald tabular-nums">
              {counts.complete}
            </span>
            <span className="sig-chip optimal text-[9px]">Live in Main</span>
          </div>
        </div>

        <div className="neo-surface px-3.5 py-2.5">
          <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
            Active In Progress
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-data text-xl font-extrabold text-amber tabular-nums">
              {counts.active}
            </span>
            <span className="sig-chip caution text-[9px]">Governance / Ops</span>
          </div>
        </div>

        <div className="neo-surface px-3.5 py-2.5">
          <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
            Queued Next
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-data text-xl font-extrabold text-info tabular-nums">
              {counts.next}
            </span>
            <span className="sig-chip info text-[9px]">Planned</span>
          </div>
        </div>
      </div>

      {/* Application Status Table */}
      <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
        <div className="px-3.5 py-2 border-b border-edge/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <FileCheck2 size={13} className="text-info" aria-hidden="true" />
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
              Application Status Summary
            </span>
            <h2 className="text-xs font-bold text-bright">
              Platform Capabilities &amp; Delivery Ledger ({filtered.length})
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-56">
              <Search
                size={12}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ghost"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter capabilities or tracks..."
                className="w-full pl-7 pr-2.5 py-1 text-xs rounded-md bg-[var(--bg-well)] border border-edge/25 text-bright placeholder:text-ghost focus:outline-none focus:border-info/60"
              />
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  ['all', `All (${counts.total})`],
                  ['complete', `Complete (${counts.complete})`],
                  ['active', `Active (${counts.active})`],
                  ['next', `Next (${counts.next})`],
                ] as ['all' | RoadmapStatus, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`neo-btn py-0.5 px-2 text-[10px] ${statusFilter === key ? 'is-active' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-auto scrollbar-thin">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[var(--bg-surface-elevated)] border-b border-edge/25 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                <th className="py-2 pl-3 pr-1 w-[26px]" />
                <th className="py-2 px-2 w-[112px]">Status</th>
                <th className="py-2 px-2">Capability &amp; Track</th>
                <th className="py-2 px-2 w-[148px]">Completion</th>
                <th className="py-2 px-2">Current Production Evidence</th>
                <th className="py-2 pl-2 pr-3.5 text-right w-[110px]">Stage</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const Icon = item.icon;
                const meta = STATUS_META[item.status];
                const isOpen = expandedId === item.id;
                const done = item.tasks.filter((t) => t.done).length;
                const total = item.tasks.length;
                const pct = total > 0 ? Math.round((done / total) * 100) : 100;

                return (
                  <Fragment key={item.id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : item.id)}
                      className={`border-b border-edge/20 cursor-pointer transition-colors ${
                        isOpen ? 'bg-info/[0.06]' : 'hover:bg-[var(--bg-surface-hover)]/75'
                      }`}
                    >
                      <td className="py-2.5 pl-3 pr-1 text-dim">
                        {isOpen ? (
                          <ChevronDown size={13} className="text-info" aria-hidden="true" />
                        ) : (
                          <ChevronRight size={13} aria-hidden="true" />
                        )}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span className={`sig-chip text-[9px] ${meta.chip}`}>{meta.label}</span>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2">
                          <Icon size={13} className="text-info shrink-0" aria-hidden="true" />
                          <span className="text-xs font-bold text-bright">{item.title}</span>
                        </div>
                        <div className="text-[10.5px] text-dim mt-0.5 pl-5">{item.track}</div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-well)] overflow-hidden">
                            <div className={`h-full rounded-full ${meta.bar}`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="font-data text-[10.5px] font-semibold tabular-nums text-bright w-14 text-right">
                            {done}/{total} ({pct}%)
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <p className="text-xs text-soft line-clamp-2 leading-snug">{item.evidence}</p>
                      </td>
                      <td
                        className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Status for ${item.title}`}
                          value={item.status}
                          onChange={(e) => updateStatus(item.id, e.target.value as RoadmapStatus)}
                          className="rounded-md border border-edge/30 bg-[var(--bg-well)] px-2 py-1 text-[10.5px] font-semibold text-bright focus:outline-none focus:border-info/60"
                        >
                          <option value="complete">Complete</option>
                          <option value="active">Active</option>
                          <option value="next">Next</option>
                        </select>
                      </td>
                    </tr>

                    {isOpen && (
                      <tr className="border-b border-edge/25 bg-[var(--bg-well)]/55">
                        <td colSpan={6} className="px-4 py-3">
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                            <div className="lg:col-span-5 space-y-1">
                              <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                                Scope &amp; Architecture
                              </div>
                              <p className="text-xs text-soft leading-relaxed">{item.description}</p>
                            </div>
                            <div className="lg:col-span-7 space-y-1.5">
                              <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-info">
                                Deliverable Checklist ({done}/{total})
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {item.tasks.map((task) => (
                                  <div
                                    key={task.label}
                                    className="neo-surface px-2.5 py-1.5 flex items-start gap-2 text-[11px]"
                                  >
                                    {task.done ? (
                                      <CheckCircle2 size={12} className="mt-0.5 text-emerald shrink-0" />
                                    ) : (
                                      <Circle size={12} className="mt-0.5 text-ghost shrink-0" />
                                    )}
                                    <span className={task.done ? 'text-dim' : 'text-bright font-medium'}>
                                      {task.label}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
