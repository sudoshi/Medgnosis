# Medgnosis — Admin Console & Production Operator Guide

*Last updated: 2026-12-22*

## 1. Admin Console 3-Pillar Architecture (15 Pages)

Access to `/admin/*` requires `admin` or `super_admin` roles (enforced server-side via `@medgnosis/shared` `ROLE_PERMISSION_DEFINITIONS`). `Auth Federation` and `AI-CDS Governance` provider switching are reserved for `super_admin`.

### Pillar I — Core Clinical & Governance
1. **Command Center (`/admin`)**: Exception-first 3-pillar summary, active exceptions, and data-store inventory.
2. **Measure Governance (`/admin/measures`)**: SQL-only quality measure registry, lifecycle status, and SQL-derived FHIR/DEQM/QRDA/QPP exports.
3. **Clinical Knowledge (`/admin/knowledge`)**: Alerting rules (`RULE-001`–`RULE-014`), 45 care-gap bundles, order protocols, and status toggles (Tier-1 audited).
4. **Terminologies (`/admin/terminologies`)**: VSAC value sets, LOINC/SNOMED/ICD-10/RxNorm bindings, and code-system contract oversight.
5. **AI-CDS Governance (`/admin/ai`)**: HTI-1 DSI Registry (including AHA PREVENT 2024 & Layer 4 verification gate) and Tier-2 guarded AI provider policy (zero-egress local MedGemma 2 default; cloud providers require BAA confirmation).

### Pillar II — Technical & Data Platform
6. **Access, Sessions & RBAC (`/admin/access`)**: Org-scoped user invitations, role editing, session revocation, Tier-2 guarded deactivation, single-source RBAC matrix, and OIDC Auth Federation (`super_admin`).
7. **Clinical Interoperability (`/admin/interop`)**: Vendor-neutral EHR tenant onboarding (Epic, Oracle Health, HAPI, SMART Generic), SMART discovery, Backend Services JWKS, and Bulk Data `$export` schedules & ingest run inspector.
8. **Identity Stewardship (`/admin/identity`)**: EMPI steward review queue (`identifier_conflict`, `demographic_only_match`, `probabilistic_match`), Tier-2 guarded merges, and merge-ledger unmerge.
9. **Warehouse & Pipelines (`/admin/warehouse`)**: Dry-run estimator + Tier-2 guarded async BullMQ ETL runner (`mat_views`, `measures`, `cohort_flags`, `full_pipeline`).
10. **Search & OMOP (`/admin/search`)**: Apache Solr 9.7 core status and de-identified OMOP cohort export.

### Pillar III — Monitoring & Operations
11. **Runtime & Workers (`/admin/runtime`)**: Live infrastructure probes, SanteMPI & Audit Outbox status (`/api/v1/admin/system-health/deps`), 18 BullMQ worker/queue controls (job inspector, single-job retry, Tier-1 pause/resume), and 24h rolling API route latency (`p50`/`p95`) & error-rate telemetry (`/api/v1/admin/telemetry/routes`).
12. **Conformance & Data Quality (`/admin/conformance`)**: Recorded HL7 FHIR US Core 7.0 / QI-Core 7.0.2, Da Vinci DEQM 5.0.0, QRDA Cat I/III, and QPP JSON validator telemetry alongside the live `runDqScan()` 5-test DQ scorecard and Rogues' Gallery finding triage.
13. **Alerting Ops (`/admin/alerting`)**: System-health and EHR-sync webhook dispatch status and manual snapshot trigger.
14. **Audit Explorer (`/admin/audit`)**: Searchable PHI-safe audit trail (`audit_log`) backed by the durable Redis audit outbox (`medgnosis:audit:outbox`).
15. **Release Info (`/admin/release`)**: Evidence-backed Global Completion Ledger (`GC-01`–`GC-42`, `EB-01`–`EB-14`) and Known Limitations reference.

## 2. Production Health & Deployment Gates

- **Public Liveness:** `GET https://medgnosis.app/health` and `GET http://127.0.0.1:3081/health` (`SELECT 1`, HTTP 200).
- **Deep Dependency Health (Admin JWT required):** `GET /health/deps` probes PostgreSQL, Redis, BullMQ scheduler workers, Solr, Aetheris sidecar (`http://127.0.0.1:8010/healthz`), SanteMPI, and Audit Outbox backlog depth.
- **Hardened Deploys:** Both `scripts/auto-deploy.sh` and `scripts/deploy-production.sh` snapshot `apps/web/dist` and `apps/api/dist` prior to build, verify local + public HTTP 200 health after restart, automatically restore previous `dist` on failure, and emit webhook alerts when `DEPLOY_ALERT_WEBHOOK_URL` or `EHR_SYNC_ALERT_WEBHOOK_URL` is configured.
- **Systemd Services:** `medgnosis-api`, `medgnosis-worker`, `medgnosis-auto-deploy` (system), and `aetheris-engine.service` (`systemd --user` with linger enabled).

## 3. Related Runbooks
- [Deployment Runbooks](superpowers/runbooks/deployment-runbooks.md)
- [Role & Permission Matrix](superpowers/runbooks/role-permission-matrix.md)
- [Known Limitations](KNOWN-LIMITATIONS.md)
- [SQL Measure Governance](SQL-MEASURE-GOVERNANCE.md)
