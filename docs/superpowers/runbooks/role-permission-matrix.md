# Medgnosis Role And Permission Matrix

Last updated: 2026-12-22

## Purpose

This runbook records the current backend role gates, permission names, and
route-family expectations for Medgnosis. It is scoped to the API behavior in
the current codebase; frontend visibility renders from the same shared
definitions (`packages/shared/src/auth/rbac.ts`), while backend enforcement
remains the sole authority for access control.

## Role And Permission Source

Role and permission definitions are single-sourced in
`packages/shared/src/auth/rbac.ts`, re-exported by
`apps/api/src/services/auth/permissions.ts` for backend middleware, and rendered
directly in `apps/web/src/pages/admin/platform/AccessAuthPage.tsx` (eliminating
hand-maintained UI RBAC arrays).

| Role | Current permissions |
| --- | --- |
| `provider` | `patients:read`, `patients:write` |
| `care_coordinator` | `patients:read`, `patients:write` |
| `analyst` | `patients:read` |
| `admin` | `admin:access`, `admin:users`, `admin:audit`, `admin:system-health`, `admin:etl`, `admin:ehr`, `patients:read`, `patients:write` |
| `super_admin` | All `admin` permissions plus `admin:roles`, `admin:auth-providers`, and `admin:ai-providers` |

`super_admin` satisfies `requireRole(['admin'])`. It is not only a separate
role; it inherits admin route access and adds governance-only permissions.

## Route-Family Matrix

| Route family | Gate | Allowed roles or callers | Notes |
| --- | --- | --- | --- |
| `/health` | none | public | Fast runtime liveness + DB `SELECT 1` probe only. |
| `/health/deps` | `authenticate` plus `requireRole(['admin', 'super_admin'])` | `admin`, `super_admin` | Deep dependency health probe (PostgreSQL, Redis, BullMQ scheduler, Solr, Aetheris sidecar, SanteMPI, audit outbox). |
| `GET /cds-services` discovery | none | public/EHR callers | Discovery is public by HL7 convention. |
| `POST /cds-services/:id` and `POST /cds-services/:id/feedback` | CDS Hooks authorization helper | EHR/CDS clients with accepted authorization or configured compatibility fallback | Feedback remains under the same root prefix but is not an unauthenticated public route. |
| `/.well-known/jwks.json` | none | public/EHR callers | Exposes SMART Backend Services public signing keys. |
| `/api/v1/auth/providers` | none | public | Returns effective provider, registration, and demo quick-fill policy. |
| `/api/v1/auth/login`, refresh, MFA challenge, password reset, invite activation, change-password | route-local auth policy | public, pending-auth, or authenticated callers as route requires | Protected auth system (`.claude/rules/auth-system.md`); do not weaken or bypass. |
| `/api/v1/patients`, `/api/v1/dashboard`, `/api/v1/measures`, `/api/v1/care-gaps`, `/api/v1/orders`, and related clinical workspace routes | `authenticate` plus `requirePatientAccess` (patient-scoped) and `requirePatientWrite` (`patients:write` on mutations) | valid JWT roles; `analyst` is read-only (`403` on clinical writes); provider-scoped users are narrowed by `provider_id` where implemented | Covers care-gap close/defer/exception, order placement, problem-list writes, population-finder accept, close-the-loop dispositions, and cohort writes. |
| `/api/v1/cockpit/*` | `authenticate` plus `requirePatientAccess` and `requirePatientWrite` (`patients:write` on `/commit-todo`, `/dispositions`, `/panel/delegate`, `/panel/tasks/:taskId`) | valid JWT roles (`analyst` read-only) | `/commit-todo` additionally enforces server-side Layer 4 pharmacologic safety veto (`HTTP 422`). |
| `/api/v1/supernote/*` | `authenticate` plus `requirePatientAccess` on all patient routes and `requirePatientWrite` (`patients:write`) on `/augment`, `/submit-fhir`, `/finalize`, `/submissions/:submissionId/amend`, `DELETE /drafts/:noteId` | `provider`, `care_coordinator`, `admin`, `super_admin` (panel-scoped); `analyst` read-only | Finalization/submission/amendment require explicit clinician attestation (`attested: true`) and emit PHI-safe audit rows. |
| `/api/v1/abby/*` | `authenticate` (strictly clinician/staff-only); `/config/local` admin/provider-policy gated | authenticated clinical/admin staff | Strictly back-of-house clinician-only harness; cloud PHI calls gated by `phiGate.ts` (`*_BAA_SIGNED`). |
| `/api/v1/admin/*` | `authenticate` plus `requireRole(['admin'])` | `admin`, `super_admin` | Parent admin plugin gate covering 3-pillar 15-page console routes, EMPI identity review, and warehouse/ETL controls. |
| `/api/v1/admin/system-health`, `/api/v1/admin/system-health/deps`, and `/api/v1/admin/system-health/ehr-sync-alerts/dispatch` | `admin:system-health` | `admin`, `super_admin` | Explicit permission gate on top of the admin route family. |
| `/api/v1/admin/telemetry/routes` | `admin:system-health` (under admin gate) | `admin`, `super_admin` | PHI-free per-route p50/p95 latency and 4xx/5xx error-rate telemetry. |
| `/api/v1/admin/queues/*` | `authenticate` plus `requireRole(['admin'])` | `admin`, `super_admin` | Queue pause/resume and failed-job retry controls; audited. |
| `/api/v1/admin/knowledge/*` | `authenticate` plus `requireRole(['admin'])` | `admin`, `super_admin` | Clinical rules, disease bundles, and SQL measure governance controls; audited. |
| `/api/v1/admin/ai/provider` | `authenticate` plus `requirePermission('admin:ai-providers')` / governance policy | `super_admin` (mutations) / `admin` (read) | Runtime AI provider override (`ai_provider_settings`); never bypasses BAA PHI gate. |
| `/api/v1/admin/auth-providers*` | `requireSuperAdmin` | `super_admin` | Auth-provider listing, mutation, and provider test routes are governance-only. |
| `/api/v1/admin/users` and invite controls | inline route guard plus org scope | `admin`, `super_admin`; `super_admin` remains global | Normal admins are limited to users in their numeric `org_id`, may manage non-super-admin users in that org, and cannot create, invite, resend, revoke, mutate, or grant `super_admin` access. |
| `/api/v1/admin/audit-log` | admin route gate plus org scope | `admin`, `super_admin`; `super_admin` remains global | Normal admins see audit rows joined to actor users in their numeric `org_id`; super-admins see all audit rows, including system rows without a user actor. |
| `/api/v1/ehr/admin/*` | `authenticate` plus `requireRole(['admin'])` | `admin`, `super_admin` | Tenant, SMART, Bulk, schedule, and replay administration. |

## Regression Evidence

The backend and frontend regression suites prove the RBAC boundaries directly:

- `apps/api/src/plugins/__tests__/auth.test.ts` covers admin-role inheritance,
  normal-role denial, the super-admin-only decorator, `admin:system-health`, and
  `admin:auth-providers`.
- `apps/api/src/routes/clinicalWriteGuard.test.ts` proves `patients:write`
  denial (`403`) for read-only `analyst` sessions across clinical mutation
  routes including Cockpit, Care Gaps, Orders, Population Finder, Close-the-Loop,
  and SuperNote (augment, submit-fhir, finalize, amend, delete draft).
- `apps/api/src/routes/supernote/index.test.ts` proves `requirePatientAccess`
  (`403` out-of-panel provider denial) across all 5 SuperNote patient routes.
- `apps/api/src/routes/health.test.ts` proves `/health` public liveness and
  `/health/deps` admin/super-admin role enforcement.
- `apps/api/src/routes/admin/index.test.ts` and `apps/api/src/routes/admin/governance.test.ts`
  cover normal-admin denial for auth-provider mutations, super-admin access,
  org-scoped user/session/invite governance, queue retry/resume, ETL runs, and
  knowledge rule status mutations.
- `apps/api/src/routes/ehr/admin.test.ts` and `apps/api/src/services/ehr/bulkData.test.ts`
  cover `super_admin` inheritance and tenant/org isolation before Bulk side effects.
- `apps/api/src/services/roadmapLedger.test.ts` verifies all 5 RBAC role
  definitions remain exported from `@medgnosis/shared`.
- `apps/web/e2e/role-workflows.spec.ts` and `apps/web/e2e/admin-contracts.spec.ts`
  prove role-specific navigation and governance visibility in Playwright E2E.

Focused command:

```bash
npm run test --workspace=apps/api -- \
  src/plugins/__tests__/auth.test.ts \
  src/routes/clinicalWriteGuard.test.ts \
  src/routes/supernote/index.test.ts \
  src/routes/health.test.ts \
  src/routes/admin/index.test.ts \
  src/routes/admin/governance.test.ts \
  src/routes/ehr/admin.test.ts \
  src/services/ehr/bulkData.test.ts
```

## Residual Governance Decisions

- **Provider identity binding (`EB-01` — Completed 2026-12-22):** `public.app_users.provider_id`
  (migration `101_app_users_provider_id.sql`) binds clinicians directly to
  distinct `phm_edw.provider` panels via `resolveProviderId()` and Admin →
  Users, RBAC & Auth (`GET /api/v1/admin/providers`, `POST/PATCH /api/v1/admin/users`).
  Unbound non-provider roles (`analyst`, `care_coordinator`, `admin`,
  `super_admin`) resolve to org/population-wide scope; unlinked legacy
  `provider` accounts fall back to org provider lookup or fail closed (`-1`).
- **Normal-admin system audit rows:** Normal-admin audit-log reads remain
  actor-user org-scoped; `super_admin` retains global visibility including
  system and worker rows.
