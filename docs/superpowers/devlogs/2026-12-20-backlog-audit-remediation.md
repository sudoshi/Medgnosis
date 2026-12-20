# Backlog Audit Remediation — Working-State Pass

- **Date:** 2026-12-20
- **Branch:** `main` (direct commits; every `apps/*/src` change auto-deploys to prod)
- **Plan:** `docs/superpowers/plans/2026-06-18-medgnosis-application-completion-plan.md`
- **Input:** read-only Codex audit of the plan's 124 unchecked items at `60a7597`
  (17 DONE-IN-CODE, 71 PARTIAL, 7 OPEN-CODE, 29 OPEN-EXTERNAL) plus 14 source-level bug findings.
- **Status:** CI and Migration Check green again; 12 of 14 audit bugs fixed with regression
  tests; 17 DONE-IN-CODE plan items checked off. Prod health 200 after each deploy.

## Commits

| Commit | Outcome |
|---|---|
| `de5adfa` | Restored green CI: boot/worker smoke timeouts, System Health E2E fixture drift, e2e directory now type-checked (`tsconfig.e2e.json`), duplicate "Dispatch" button label. |
| `5595fa5` | Clinical data correctness: FHIR Condition/Observation/MedicationRequest/`$everything` exclude soft-deleted rows; unscoped `/Observation` → 400 `too-costly` (EXPLAIN cost 20.3M → 65); OMOP patient filter validated (no NaN → all-patients fallback) and paginated; Bulk import fails when a deleted-output file fails; critical-lab rules pick the newest result across codes and convert units (mmol/L glucose, µmol/L creatinine) before comparing; patient id removed from worker completion log. |
| `67d39a5`, `bf7e176` | `npm audit` criticals → 0 (fast-jwt, vite, cross-spawn); highs 17 → 5; CI runners pinned to `ubuntu-24.04` (Playwright does not support 26.04). |
| `c0c4158` | Access scope: providers whose provider record cannot be resolved fail closed (empty panel) instead of unscoped; close-the-loop worklist/stats/resolve panel-scoped with bounded paging; org-bound admins confined to their own EHR tenants (404 cross-org, no upsert takeover via vendor/environment/URL match). |
| `3848c7b` | `npm ci` EBADPLATFORM on Linux: the lockfile patch had dropped `optional` from the vite-nested `fsevents` entry. |
| `c5e0f0c` | Nightly sweep rotates through all ~1.0M active patients via a Redis keyset cursor (`NIGHTLY_PATIENT_BATCH_SIZE`, default 10k) and carries the PCP provider org into alerts; surveillance status exposes `configWarning` for mistyped/`fhir` sources; CMS122 deck evidence pinned to the exact CMS122v13 MADiE artifact. |

## Decisions made during remediation

- **Org-less admins stay global for EHR administration.** The production superuser
  (`admin@acumenus.net`) is role `admin` with `org_id NULL`. Confining org-less admins
  would have locked the platform operator out, so only admins bound to an org are scoped.
- **Nightly cap kept, made rotating.** Uncapping would enqueue ~2M rules + risk jobs per
  night. Full coverage now takes ~100 nights at the default window; raise
  `NIGHTLY_PATIENT_BATCH_SIZE` once worker throughput is measured.
- **Surveillance default unchanged.** Simulated remains the fail-safe default; the change
  only makes an unintended fallback visible.

## Still open (needs a product/security decision)

1. **Provider identity binding.** `resolveProviderId(org)` picks `LIMIT 1` provider in the
   org, so two clinicians in one org share a panel. Fixing it needs an `app_users` →
   `provider` link (migration + policy for analysts/admins) inside the protected auth system.
2. **Seeded demo provider accounts in prod** (2, `org_id NULL`). The fail-closed change now
   gives them an empty panel; disabling or rebinding them is an owner decision.
3. **Audit write failure is swallowed** (`plugins/audit.ts`). Options: fail the request,
   or a durable outbox + alert. Architectural choice.
4. **Deck evidence is still a static record**, now version-pinned but not tied to a
   persisted smoke-run execution.
5. **Solr indexers/CDC ignore `active_ind`**: soft-deleted rows stay searchable until an
   indexer + CDC change and a reindex.
6. **Remaining 5 high npm advisories** need major upgrades (openai, zod, @fastify/swagger-ui).
7. Close-the-loop page not yet wired to the scoped, windowed API with a desktop + mobile E2E.
