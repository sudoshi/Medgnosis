# Medgnosis

<img width="5120" height="2674" alt="image" src="https://github.com/user-attachments/assets/bb1a6e4b-bf4f-4498-8657-0b26bff374d2" />
<img width="5120" height="2674" alt="image" src="https://github.com/user-attachments/assets/bd6e7a06-07a9-4e6c-916d-cfba3f7d7222" />
<img width="5120" height="2674" alt="image" src="https://github.com/user-attachments/assets/5aba121f-200a-403b-989b-d4e728080185" />
<img width="5120" height="2674" alt="image" src="https://github.com/user-attachments/assets/c788d952-c10a-4707-90cb-86a8a31e632e" />
<img width="5120" height="2674" alt="image" src="https://github.com/user-attachments/assets/6f8820dc-62db-4843-8f47-18784c1af14a" />

Medgnosis is a population-health management and clinical decision support platform for healthcare organizations. Powered by the **Aetheris** multi-technology Evidence-Based Medicine (EBM) engine and the **Abby 2.0** clinician-only harness, it tracks patient outcomes, closes care gaps, evaluates SQL-authoritative quality measures, supports value-based-care workflows, and exposes standards-oriented interoperability surfaces for FHIR R4 (US Core 7.0.0 / QI-Core 7.0.2), CDS Hooks 2.0.1, SMART App Launch 2.2, Bulk Data `$export`, Da Vinci DEQM 5.0.0, QRDA Cat I/III, and QPP JSON.

The application is a TypeScript monorepo with a local Python GPU inference sidecar:

- Fastify 5 API
- Vite 8 and React 19 SPA (2-Tier Aetheris Clinical Cockpit + 15-page HFE Admin Console)
- PostgreSQL warehouse (`phm_edw`, `phm_star`, `public` — 99 applied migrations `001`–`100`)
- Redis and 18 BullMQ workers
- Optional Apache Solr search acceleration (`search` & `clinical` cores + PG CDC)
- Optional SanteMPI EMPI sidecar + Aetheris 4-Layer Python GPU sidecar (`:8010`, MedGemma 2)

## Current Status

All **42/42 in-code completion items (`GC-01`–`GC-42`)** in the Global Completion Checklist are verified and deployed on `main`. The 13 remaining enterprise/organizational go-live gates (`EB-01`–`EB-03`, `EB-05`–`EB-14` — vendor sandbox credentials, external Cypress/QPP validators, HIPAA/BAA package, restore drills) are tracked separately.

Authoritative trackers & operator guides:

- [Global Completion Checklist (Master Tracker)](docs/superpowers/plans/2026-12-22-global-completion-checklist.md)
- [Current-state index](docs/superpowers/current-state.md)
- [Known Limitations](docs/KNOWN-LIMITATIONS.md)
- [Admin Operator Guide](docs/ADMIN-OPERATOR-GUIDE.md)
- [SQL Measure Governance](docs/SQL-MEASURE-GOVERNANCE.md)
- [Validation gates runbook](docs/superpowers/runbooks/validation-gates.md)

Implemented foundations include:

- Local JWT auth with access/refresh tokens, TOTP MFA (QR/recovery codes), tokenized invite activation, password reset, session listing/revocation, and OIDC provider federation + JIT group mapping.
- Single-sourced 5-role RBAC (`packages/shared/src/auth/rbac.ts`) for `provider`, `care_coordinator`, `analyst`, `admin`, and `super_admin` with `patients:write` and `requirePatientAccess` enforcement across clinical and SuperNote routes.
- 2-Tier Aetheris Clinical Cockpit (Panel Command ↔ Patient Organ-Synthesis Cockpit) with published AHA PREVENT 2024 equations (`preventr` parity), authoritative eGFR unification (`<=365d` lab else CKD-EPI 2021 + >30% discordance badge), Layer 4 server-side drug-safety vetoes (`HTTP 422`), persistent cockpit dispositions (`phm_edw.cockpit_disposition`), and persistent care-team delegation tasks (`phm_edw.care_team_task`).
- AI-Augmented EBM SuperNote (APSO+EBM, Layer 4 verification, HL7 `AIAST` tagging, attested FHIR R4 8-resource Bundle submission, and attested amendment / draft soft-delete lifecycle) plus the 81-condition CY2027 CMS-HCC V28 register with Tier C MedGemma batch verification.
- Abby 2.0 strictly clinician-only multimodal harness with Cloud-AI BAA PHI gating (`phiGate.ts`) and local zero-egress GPU `medgemma2` default.
- FHIR R4 read/write APIs and HL7 Validator `v6.9.10` backed fixtures (**13/13 US Core 7.0.0 / QI-Core 7.0.2** and **3/3 Da Vinci DEQM 5.0.0** bundles passing at `0 errors, 0 warnings`), plus SQL-sourced FHIR `MeasureReport`, structured QDM QRDA Cat I, QRDA Cat III, and QPP JSON checks.
- CDS Hooks 2.0.1 discovery/feedback, SMART Backend Services JWKS, EHR tenant registry, SMART launch with tenant-configurable user/PCP attribution policy, capability diagnostics, onboarding scripts, and multi-100k Bulk Data kickoff/poll/import/batched-drain/resume/cancel/tombstone orchestration.
- 3-Pillar 15-Page HFE Admin Console including deep dependency health (`/health/deps`), PHI-free per-route p50/p95 latency telemetry (`/api/v1/admin/telemetry/routes`), durable Redis audit outbox, opt-in nightly data retention, live 5-test Data Quality scorecard, and evidence-backed read-only `RoadmapLedger`.

Known limitations & external go-live gates (see [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md)):

- **SQL is the only quality-measure evaluator.** The CQL sidecar, QDM bridge, semantic-drift review, and CMS122 CQL promotion were permanently retired on 2026-12-20; FHIR `MeasureReport` and DEQM outputs are built directly from SQL results.
- **Simulated Inpatient Surveillance:** Inpatient surveillance runs on a clearly badged `Simulated data` stream unless connected to a live HL7v2/ADT or FHIR Subscription feed (`EB-14`).
- **External EHR Write-Back & Vendor Sandboxes:** Local commits honestly display `Saved to Medgnosis (not sent to EHR)` until live Epic/Oracle sandbox credentials and user-context write tokens are onboarded (`EB-05`).
- **Regulatory Submission Validators:** QRDA Cat I/III and QPP JSON pass local structural CI gates; official Cypress CVU+ and CMS QPP sandbox runs require external credentials/tooling (`EB-06`).
- **EMPI Probabilistic Matching:** SanteMPI Phase 1 sidecar and labeled-pair calibration suite are ready (`0%` false auto-merge on twins/households), with live auto-attach disabled (`MPI_ENABLED=false`) until clinical calibration sign-off.

## Architecture

```text
apps/
  api/       Fastify API, route modules, services, workers
  web/       Vite/React SPA, clinical workspace, admin UI

packages/
  db/        Postgres client, migrations, seed scripts
  shared/    Shared types, schemas, constants
  solr/      Solr query helpers

docker/
  api/
  nginx/
```

### Data Layer

Medgnosis uses a hybrid warehouse:

- Enterprise data warehouse: `phm_edw`
- Analytics star schema: `phm_star`
- Public auth/audit tables: `public`
- Migration metadata: `public._migrations`

The data model includes patient, encounter, observation, medication, measure, care-gap, EHR tenant, and operational ledger tables (retired QDM bridge, MeasureReport and drift tables are kept read-only until an approved drop migration). Migrations are checksum-tracked and serialized with a PostgreSQL advisory lock.

### API Surface

The public health and standards routes mount outside the versioned API prefix:

| Route | Description |
| --- | --- |
| `/health` | Fast public runtime + PostgreSQL liveness check |
| `/health/deps` | Admin-authenticated deep dependency probe (PG, Redis, BullMQ, Solr, Aetheris, SanteMPI, Audit Outbox) |
| `/cds-services` | CDS Hooks 2.0.1 discovery and feedback |
| `/.well-known/jwks.json` | SMART Backend Services public signing keys |

Versioned routes mount under `/api/v1`:

| Prefix | Description |
| --- | --- |
| `/auth` | Local login, MFA challenge/setup/verify/disable, refresh, session list/revoke, logout, OIDC discovery/redirect/callback/exchange, registration, invite activation, password reset, password change |
| `/cockpit` | Tier 1 Panel Command, Tier 2 Patient Cockpit, What-If simulator, Layer 4 commit-todo, persistent dispositions, care-team delegation tasks, synthesis |
| `/abby` | Strictly clinician-only Abby 2.0 multimodal harness (streaming chat, tools, slash commands, voice/vision behind BAA gate) |
| `/supernote` | AI-Augmented EBM SuperNote assembly, Layer 4 verification, FHIR R4 Bundle submission, attested amendments, draft soft-delete |
| `/patients` | Patient lists, patient detail, extended hydrated EHR clinical resources, access-scoped clinical context |
| `/dashboard` | Population and clinician dashboard metrics |
| `/measures` | Quality measure catalog, population stats, strata, historical trends, dossiers |
| `/bundles` | Bundle and care-program views |
| `/care-gaps` | Care-gap worklists and close/defer/exception status updates |
| `/alerts` | Clinical alerts and real-time WebSocket stream |
| `/cds` | CDS burden support routes |
| `/insights` | AI-assisted insights behind consent and provider policy gates |
| `/search` | Patient/search endpoints (PostgreSQL + optional Solr) |
| `/fhir` | FHIR R4 resources, `$evaluate-measure`, `$care-gaps`, and validation-backed fixtures |
| `/admin` | 3-Pillar 15-page Admin Console (command center, measures, terminologies, knowledge, EMPI identity, AI/DSI, warehouse/ETL, interop, search/OMOP, access/RBAC, runtime/telemetry, conformance, alerts, audit, release/roadmap) |
| `/orders` | Order, batch-order, and Care Lists worklist workflows |
| `/rules` | Rule configuration/read surfaces |
| `/value-sets` | VSAC/value-set support |
| `/problem-list` | Problem-list analytics and CDS support |
| `/population-finder` | 81-condition CMS-HCC V28 cohort discovery & Tier C MedGemma batch verifier |
| `/close-the-loop` | Gap closure, outcomes strip, and outreach workflows |
| `/risk-models` | Risk-model outputs |
| `/auto-orders` | Auto-order recommendation support |
| `/amp` | Appointment-management prioritization |
| `/mtm` | Medication therapy management/referral support |
| `/surveillance` | Real-time/simulated acute surveillance lane |
| `/glucometrics` | Glucose-management analytics |
| `/data-quality` | Live 5-test Data Quality scorecard & anomaly detectors |
| `/cohorts` | Cohort manager with custom cohort preview/create builder |
| `/coding` | Coding/HCC V28 analytics |
| `/ehr` | EHR tenant admin, onboarding profile, SMART launch, Bulk Data |

### Background Workers

The worker entrypoint (`apps/api/src/worker.ts`) starts 18 BullMQ workers:

- Rules engine (including referral leakage, no-show risk, and critical alert escalation)
- AI insights
- Measure calculator
- Population finder
- Close-the-loop
- Risk model
- Auto-orders
- AMP
- MTM
- Surveillance streamer
- Data-quality scan
- Cohort flags
- ETL pipeline (`mat_views` / warehouse refreshes)
- EHR patient-context refresh
- EHR Bulk Data kickoff/poll/import
- SanteMPI identity feed (`mpi-feed`)
- Durable audit outbox drain (`audit-outbox`)
- Nightly scheduler (rules, risk, exclusions, measures, nightly gap snapshots, `mat_views`, population finder, close-the-loop, AMP, MTM, auto-orders, data quality, cohort flags, due Bulk schedules, alert snapshots, audit outbox drain, and opt-in data retention sweep)

### Frontend

The React 19 SPA includes:

- Login, registration, OIDC callback, invite activation, and password reset
- Tier 1 Panel Command (`/dashboard`) & Tier 2 Patient Organ-Synthesis Cockpit (`/patients/:patientId`)
- AI-Augmented EBM SuperNote (`/patients/:patientId/supernote`) & Abby 2.0 Clinician Harness (`G`)
- Patients directory, Measures, Bundles, Care Lists, Population Finder, Close-the-Loop, Anticipatory Care, Surveillance, Data Quality, Cohorts, Coding, Alerts
- Settings (MFA, sessions, live notification toggles, self-service password change)
- 3-Pillar 15-Page HFE Admin Console (`/admin`)

Frontend state is managed with TanStack Query and Zustand. The UI uses shared components, Radix primitives, lucide icons, and route-level lazy loading.

## Quick Start

Prerequisites:

- Node.js >= 20
- npm >= 10
- Docker, for local Postgres/Redis/Solr support

```bash
npm install
cp .env.example .env
npm run demo:infra
npm run demo:setup
npm run dev
```

Open http://localhost:5175.

### Demo Accounts

Seeded local/demo credentials are intended for development only.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@medgnosis.app` | `password` |
| Provider | `dr.chen@medgnosis.app` | `password` |
| Provider | `nurse.williams@medgnosis.app` | `password` |
| Analyst | `analyst@medgnosis.app` | `password` |
| Care Coordinator | `coordinator@medgnosis.app` | `password` |

### Individual Services

```bash
npm run demo:api
npm run demo:web
npm run dev --workspace=apps/api
npm run dev:worker --workspace=apps/api
npm run dev --workspace=apps/web
```

### Infrastructure

```bash
npm run demo:infra
npm run demo:infra:stop
npm run demo:infra:reset
```

## Development Commands

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run format
```

Database commands require `DATABASE_URL` in the shell environment:

```bash
npm run db:migrate:list
npm run db:migrate:dry-run
npm run db:migrate
npm run db:seed
```

For production-env checks:

```bash
set -a
. ./.env.production
set +a
npm run db:migrate:list
npm run db:migrate:dry-run
```

EHR helper scripts:

```bash
npm run ehr:profile -- --help
npm run ehr:onboard -- --help
npm run ehr:smoke -- --help
npm run ehr:keygen -- --help
```

## Validation

Current root release gate (no Turbo cache):

```bash
env -u DATABASE_URL npm run verify:release
git diff --check
```

Standards checks (13 US Core 7.0.0 / QI-Core 7.0.2 fixtures + 3 Da Vinci DEQM 5.0.0 bundles + QRDA Cat I/III & QPP JSON):

```bash
./scripts/fhir-validate.sh
./scripts/deqm-validate.sh
./scripts/qrda-validate.sh
./scripts/qpp-validate.sh
```

Web E2E (52 Playwright tests):

```bash
npm run test:e2e:release --workspace=apps/web
npm run test:e2e --workspace=apps/web
```

See [validation-gates.md](docs/superpowers/runbooks/validation-gates.md) for the full release evidence matrix.

## Environment Variables

Copy `.env.example` to `.env`. Key settings:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis for BullMQ and WebSocket pub/sub |
| `JWT_SECRET` | JWT signing secret |
| `LOCAL_AUTH_ENABLED` | Enables local login fallback; defaults to enabled |
| `PUBLIC_REGISTRATION_ENABLED` | Controls public self-registration; defaults to disabled |
| `PUBLIC_REGISTRATION_ALLOW_PRODUCTION` | Second production opt-in required before public registration is exposed in production |
| `DEMO_QUICK_FILL_ENABLED` | Enables local/demo login quick-fill; suppressed when `NODE_ENV=production` |
| `AI_PROVIDER` | `ollama` or `anthropic` |
| `ANTHROPIC_API_KEY` | Required for Anthropic mode |
| `ANTHROPIC_BAA_SIGNED` | Must be true before cloud PHI use |
| `OLLAMA_BASE_URL` | Local Ollama endpoint |
| `SOLR_ENABLED` | Enables Solr search acceleration |
| `CDS_HOOKS_SECRET` | Shared secret for authenticated CDS Hooks POST handlers |
| `EHR_*` | EHR onboarding, SMART launch, backend services, JWKS, and smoke-test settings |
| `SENTRY_DSN` | Optional error tracking |

See [.env.example](.env.example) for the full template.

## Production Checklist

Before deploying:

- Replace demo credentials and localhost-only URLs.
- Set a high-entropy `JWT_SECRET`.
- Confirm `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN`, `WEB_APP_URL`, and `FHIR_BASE_URL`.
- Keep `PUBLIC_REGISTRATION_ENABLED=false` unless the inactive-user activation workflow is intentionally enabled for the environment; production exposure also requires `PUBLIC_REGISTRATION_ALLOW_PRODUCTION=true`.
- Keep `DEMO_QUICK_FILL_ENABLED=false` in shared or production env files; the API suppresses it when `NODE_ENV=production`.
- Leave `SWAGGER_ENABLED` unset or false in production for clarity; the API also suppresses Swagger when `NODE_ENV=production`.
- Set `CDS_HOOKS_SECRET` before accepting production POST hook traffic.
- Store EHR secrets as environment references, not raw values in database rows.
- Keep Redis and Solr internal-only in production Docker unless intentionally exposed.
- Run the validation gates and public-hostname health checks.

## Interoperability

### FHIR R4

The `/fhir` routes expose read-oriented FHIR R4 resources and operations for Medgnosis data, including Patient, Condition, Observation, MedicationRequest, and `$everything` style patient bundles.

### CDS Hooks And SMART

CDS Hooks discovery is public at `/cds-services`. SMART Backend Services signing keys are exposed at `/.well-known/jwks.json`. EHR tenant registration, SMART launch, initial launch Patient import/crosswalk, bounded launch-context resource staging with EDW hydration and QDM replay, backend-services patient-context refresh queue with continuation jobs, tenant ingest-run status API and recent-sync panel, backend-services client metadata, capability diagnostics, onboarding smoke scripts, Bulk kickoff/poll/import orchestration, recurring Bulk schedules, admin Bulk job/file/schedule status visibility, manual completed-job import replay, failed-file-only resume, PHI-safe manual Bulk audit, and active-job cancellation are present. Remaining production interoperability work is centered on all-domain EDW normalization for remaining resource families, vendor sandbox evidence, deeper Bulk replay/dead-letter runbooks, broader patient/resource last-success rollups, broader automated/tenant audit coverage, and alerting.

### Measures

SQL star-schema measure results are the only measure evaluator. FHIR MeasureReports, DEQM, QRDA and QPP outputs are generated from them.

### DEQM, QRDA, And QPP

DEQM Gaps-in-Care fixture validation currently passes. QRDA Cat I/Cat III and QPP JSON serializer foundations exist, but full external submission validation remains part of the completion backlog.

## Security

Implemented:

- JWT access and refresh tokens.
- Local auth fallback.
- TOTP MFA setup, challenge verification, disable flow, hashed recovery codes, and refresh-token MFA enforcement.
- Tokenized invite activation and password reset flows.
- Active session/device listing with per-session revoke.
- OIDC foundation with provider-admin controls.
- Role-based access control.
- Rate limiting.
- Helmet security headers with explicit production CSP.
- Audit trail for many mutation and governance paths.
- AI consent and BAA gates for cloud provider use.
- Production log redaction hooks and Sentry telemetry scrubbing.
- Production Swagger suppression.
- Public registration and demo-login exposure policy from `/auth/providers`.
- Backend role/permission matrix with admin and super-admin regression evidence.
- Auth-provider health and last-test evidence in System Health.

Not yet complete:

- Complete audit proof for every mutation route.

## Documentation

- [Global Completion Checklist (Master Tracker)](docs/superpowers/plans/2026-12-22-global-completion-checklist.md)
- [Owner Go-Live Action Guide (`EB-01`–`EB-14`)](docs/OWNER-GOLIVE-ACTION-GUIDE.md)
- [Comprehensive Introduction Guide](docs/MEDGNOSIS-INTRODUCTION-GUIDE.md)
- [Master Knowledge Base](docs/KNOWLEDGE_BASE.md)
- [Known Limitations](docs/KNOWN-LIMITATIONS.md)
- [Admin Operator Guide](docs/ADMIN-OPERATOR-GUIDE.md)
- [SQL Measure Governance](docs/SQL-MEASURE-GOVERNANCE.md)
- [Current-state index](docs/superpowers/current-state.md)
- [External-Blocked Enterprise Gates](docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md)
- [Role and permission matrix](docs/superpowers/runbooks/role-permission-matrix.md)
- [Validation gates runbook](docs/superpowers/runbooks/validation-gates.md)
- [Deployment runbooks](docs/superpowers/runbooks/deployment-runbooks.md)
- [Development log](docs/DEVLOG.md)

## License

Apache License 2.0
