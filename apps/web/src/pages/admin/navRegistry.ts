// =============================================================================
// Medgnosis Admin Console — Canonical Information Architecture & Route Registry
// Human Factors Engineering (ONC SAFER 2025 / NISTIR 7804 / IEC 62366-1):
//   - Dedicated mode='admin' Priority-Ordered Left Rail
//   - Three-Pillar separation: Core Clinical | Core Technical & Data | Monitoring & Ops
//   - Deep-linkable /admin/:pillar/:module routes + Legacy Tab ID resolution (Abby 2.0)
// =============================================================================

import type { ElementType } from 'react';
import {
  Activity,
  BellRing,
  BookOpenCheck,
  BrainCircuit,
  Compass,
  Database,
  Fingerprint,
  GitBranch,
  KanbanSquare,
  PlugZap,
  Scale,
  ScrollText,
  SearchCode,
  ShieldCheck,
  Users,
} from 'lucide-react';

export type AdminPillar = 'command' | 'clinical' | 'platform' | 'ops';
export type AdminPersonaLens = 'all' | 'clinical' | 'platform' | 'security';

export interface AdminNavItem {
  id: string;
  pillar: AdminPillar;
  path: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: ElementType;
  personas: readonly AdminPersonaLens[];
  tone?: 'critical' | 'optimal' | 'info';
  superAdminOnly?: boolean;
  /** Optional badge key read from AdminCommandSummary.badges */
  badgeKey?:
    | 'exceptions'
    | 'terminologyDrift'
    | 'measureBlocked'
    | 'knowledgePending'
    | 'empiOpen'
    | 'aiVetoes'
    | 'warehouseStale'
    | 'interopIssues'
    | 'solrUnhealthy'
    | 'pendingInvites'
    | 'workerFailed'
    | 'dqOpen'
    | 'alertStatus'
    | 'audit24h';
  legacyTabIds?: readonly string[];
}

export interface AdminNavBand {
  id: AdminPillar;
  label: string;
  subtitle: string;
  tone: 'band-critical' | 'band-high' | 'band-context';
}

export const ADMIN_NAV_BANDS: readonly AdminNavBand[] = [
  {
    id: 'command',
    label: 'Command Triage',
    subtitle: 'Exception-first overview & live safety signals',
    tone: 'band-critical',
  },
  {
    id: 'clinical',
    label: 'Core Clinical',
    subtitle: 'Terminologies, measures, logic, EMPI & AI safety',
    tone: 'band-critical',
  },
  {
    id: 'platform',
    label: 'Technical & Data',
    subtitle: 'Warehouse, interop, Solr/OMOP & identity access',
    tone: 'band-high',
  },
  {
    id: 'ops',
    label: 'Monitoring & Ops',
    subtitle: 'Runtime, conformance, alerting, audit & release',
    tone: 'band-context',
  },
] as const;

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  // ── Command Triage ────────────────────────────────────────────────────────
  {
    id: 'command',
    pillar: 'command',
    path: '/admin',
    label: 'Command Center',
    shortLabel: 'Command',
    description: 'Exception-first triage across Clinical, Platform & Operations',
    icon: Compass,
    personas: ['all', 'clinical', 'platform', 'security'],
    tone: 'info',
    badgeKey: 'exceptions',
    legacyTabIds: ['dashboard'],
  },

  // ── Pillar I: Core Clinical Administration ────────────────────────────────
  {
    id: 'terminologies',
    pillar: 'clinical',
    path: '/admin/clinical/terminologies',
    label: 'Terminologies & VSAC',
    shortLabel: 'Terminologies',
    description: 'VSAC value sets, SNOMED/LOINC/RxNorm/ICD-10/CPT & crosswalk drift',
    icon: BookOpenCheck,
    personas: ['all', 'clinical'],
    tone: 'info',
    badgeKey: 'terminologyDrift',
  },
  {
    id: 'measures',
    pillar: 'clinical',
    path: '/admin/clinical/measures',
    label: 'Measures Library',
    shortLabel: 'Measures',
    description: 'Quality measures catalog (CMS eCQMs & disease bundles), criteria & exports',
    icon: Scale,
    personas: ['all', 'clinical'],
    tone: 'info',
    badgeKey: 'measureBlocked',
    legacyTabIds: ['governance'],
  },
  {
    id: 'knowledge',
    pillar: 'clinical',
    path: '/admin/clinical/knowledge',
    label: 'Rules, Bundles & Models',
    shortLabel: 'Knowledge',
    description: 'Temporal clinical rules, 45 disease bundles, risk models, protocols & cohorts',
    icon: GitBranch,
    personas: ['all', 'clinical'],
    tone: 'info',
    badgeKey: 'knowledgePending',
  },
  {
    id: 'identity',
    pillar: 'clinical',
    path: '/admin/clinical/identity',
    label: 'EMPI Stewardship',
    shortLabel: 'EMPI',
    description: 'Patient identity match queue, side-by-side diff merge, un-merge & SanteMPI',
    icon: Fingerprint,
    personas: ['all', 'clinical', 'security'],
    tone: 'critical',
    badgeKey: 'empiOpen',
    legacyTabIds: ['identity'],
  },
  {
    id: 'ai-cds',
    pillar: 'clinical',
    path: '/admin/clinical/ai-cds',
    label: 'AI, DSI & CDS Burden',
    shortLabel: 'AI & CDS',
    description: 'MedGemma/Layer 4 vetoes, HTI-1 FAVES cards, BAA gate & CDS override burden',
    icon: BrainCircuit,
    personas: ['all', 'clinical', 'security'],
    tone: 'info',
    badgeKey: 'aiVetoes',
  },

  // ── Pillar II: Core Technical & Data Platform ─────────────────────────────
  {
    id: 'warehouse',
    pillar: 'platform',
    path: '/admin/platform/warehouse',
    label: 'Warehouse & Pipelines',
    shortLabel: 'Warehouse',
    description: 'phm_edw, phm_star MVs, phm_rt mode, migrations & async BullMQ ETL runner',
    icon: Database,
    personas: ['all', 'platform'],
    tone: 'info',
    badgeKey: 'warehouseStale',
    legacyTabIds: ['etl'],
  },
  {
    id: 'interop',
    pillar: 'platform',
    path: '/admin/platform/interop',
    label: 'Clinical Interop',
    shortLabel: 'Interop',
    description: 'EHR tenants, SMART/Bulk, QDM/CQL load, LIS, RIS/PACS, HL7v2 & legacy FHIR',
    icon: PlugZap,
    personas: ['all', 'platform'],
    tone: 'info',
    badgeKey: 'interopIssues',
    legacyTabIds: ['ehr', 'fhir'],
  },
  {
    id: 'search-omop',
    pillar: 'platform',
    path: '/admin/platform/search-omop',
    label: 'Search & OMOP CDM',
    shortLabel: 'Solr & OMOP',
    description: 'Apache Solr cores, PG CDC parity & OMOP v5.4 vocabulary harmonization/exports',
    icon: SearchCode,
    personas: ['all', 'platform', 'clinical'],
    tone: 'info',
    badgeKey: 'solrUnhealthy',
  },
  {
    id: 'access',
    pillar: 'platform',
    path: '/admin/platform/access',
    label: 'Users, RBAC & Auth',
    shortLabel: 'Access & Auth',
    description: 'Users, invites, MFA/sessions, RBAC matrix & Authentik OIDC federation',
    icon: Users,
    personas: ['all', 'security', 'platform'],
    tone: 'info',
    badgeKey: 'pendingInvites',
    legacyTabIds: ['users', 'auth'],
  },

  // ── Pillar III: Ancillary Monitoring, Security & Ops ──────────────────────
  {
    id: 'runtime',
    pillar: 'ops',
    path: '/admin/ops/runtime',
    label: 'Runtime & Workers',
    shortLabel: 'Runtime',
    description: 'Core services, CQL/Aetheris/SanteMPI sidecars, 17 BullMQ workers & scheduler',
    icon: Activity,
    personas: ['all', 'platform'],
    tone: 'critical',
    badgeKey: 'workerFailed',
    legacyTabIds: ['health'],
  },
  {
    id: 'conformance',
    pillar: 'ops',
    path: '/admin/ops/conformance',
    label: 'Standards & Data Quality',
    shortLabel: 'Conformance',
    description: 'US Core/QI-Core/DEQM/QRDA/QPP validator gates & 5-Test Data Quality board',
    icon: ShieldCheck,
    personas: ['all', 'clinical', 'platform'],
    tone: 'optimal',
    badgeKey: 'dqOpen',
  },
  {
    id: 'alerts',
    pillar: 'ops',
    path: '/admin/ops/alerts',
    label: 'Alerting & Runbooks',
    shortLabel: 'Alerts',
    description: 'System & EHR sync webhook dispatch, FHIR failure spikes & incident runbooks',
    icon: BellRing,
    personas: ['all', 'platform', 'security'],
    tone: 'info',
    badgeKey: 'alertStatus',
  },
  {
    id: 'audit',
    pillar: 'ops',
    path: '/admin/ops/audit',
    label: 'HIPAA Audit Explorer',
    shortLabel: 'Audit Log',
    description: 'Forensic multi-facet audit ledger, detail inspector & PHI-safe compliance export',
    icon: ScrollText,
    personas: ['all', 'security'],
    tone: 'info',
    badgeKey: 'audit24h',
    legacyTabIds: ['audit'],
  },
  {
    id: 'release',
    pillar: 'ops',
    path: '/admin/ops/release',
    label: 'Platform & Release Info',
    shortLabel: 'Release Info',
    description: 'Delivery readiness tracker, environment metadata & release checklists',
    icon: KanbanSquare,
    personas: ['all', 'platform'],
    legacyTabIds: ['roadmap'],
  },
] as const;

export const LEGACY_ADMIN_TAB_TO_PATH: Record<string, string> = {
  dashboard: '/admin',
  command: '/admin',
  users: '/admin/platform/access',
  auth: '/admin/platform/access?view=auth',
  access: '/admin/platform/access',
  health: '/admin/ops/runtime',
  runtime: '/admin/ops/runtime',
  governance: '/admin/clinical/measures',
  measures: '/admin/clinical/measures',
  terminologies: '/admin/clinical/terminologies',
  knowledge: '/admin/clinical/knowledge',
  identity: '/admin/clinical/identity',
  'ai-cds': '/admin/clinical/ai-cds',
  fhir: '/admin/platform/interop?view=legacy-fhir',
  ehr: '/admin/platform/interop',
  interop: '/admin/platform/interop',
  etl: '/admin/platform/warehouse',
  warehouse: '/admin/platform/warehouse',
  'search-omop': '/admin/platform/search-omop',
  conformance: '/admin/ops/conformance',
  alerts: '/admin/ops/alerts',
  audit: '/admin/ops/audit',
  roadmap: '/admin/ops/release',
  release: '/admin/ops/release',
};

export function resolveAdminRouteFromLegacy(tabOrId: string | undefined | null): string {
  if (!tabOrId) return '/admin';
  const normalized = tabOrId.trim().toLowerCase();
  if (normalized.startsWith('/admin')) return normalized;
  return LEGACY_ADMIN_TAB_TO_PATH[normalized] ?? '/admin';
}

export function matchAdminNavItem(pathname: string): AdminNavItem {
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  const exact = ADMIN_NAV_ITEMS.find((item) => item.path === clean);
  if (exact) return exact;
  const prefix = ADMIN_NAV_ITEMS.find(
    (item) => item.path !== '/admin' && clean.startsWith(`${item.path}/`),
  );
  return prefix ?? ADMIN_NAV_ITEMS[0];
}
