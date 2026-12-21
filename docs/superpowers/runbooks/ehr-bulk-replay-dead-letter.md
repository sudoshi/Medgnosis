# EHR Bulk Replay And Dead-Letter Runbook

Last updated: 2026-12-20

## Purpose

This runbook covers operational recovery for EHR Bulk Data exports, completed-job
imports, failed-file resume, and job cancel. It is intentionally PHI-light:
operators should use job ids, ingest-run ids, file hashes, resource types, row
counts, and status timestamps instead of raw NDJSON payloads, raw output URLs,
access tokens, patient names, or demographic identifiers.

## Current Surfaces

- Admin UI: `/admin/platform/interop` -> tenant -> `Bulk Data & Schedules`
  (job status, `$export` kickoff, guarded cancel for `accepted`/`in_progress`
  jobs) and `Ingest Runs` (labelled per-run summary).
- Import and failed-file resume have no admin button yet (deferred for beta);
  use the import API below.
- Bulk job API: `GET /api/ehr/admin/tenants/:id/bulk-jobs?limit=5`.
- Manual Bulk import queue: `POST /api/ehr/admin/tenants/:id/bulk-imports`.
- Manual active-job cancel: `POST /api/ehr/admin/tenants/:id/bulk-jobs/:bulkJobId/cancel`.
- System Health: worker/queue status and EHR Bulk readiness.
- Audit actions: `ehr_bulk_export_enqueue`, `ehr_bulk_import_enqueue`,
  `ehr_bulk_cancel` (includes the operator's reason), and `ehr_bulk_worker_*`.

## First Checks

Run from the repository root:

```bash
curl -fsS https://medgnosis.acumenus.net/health
systemctl is-active medgnosis-api medgnosis-worker medgnosis-auto-deploy || true
```

Confirm migrations are current before replaying imports:

```bash
set -a
. ./.env.production
set +a
npm run db:migrate:dry-run
```

The current `.env.production` file emits warnings on lines 84-85 when sourced;
that warning is known and does not by itself mean the migration check failed.

## Admin Recovery Flow

1. Open the EHR tenant in `/admin/platform/interop` -> `Bulk Data & Schedules`.
2. Check the job's status and creation time. Open `Ingest Runs` and click the
   linked run for staged counts, warehouse (EDW) hydration counts, errors and the
   recommended next action.
3. If the job is `completed` and files are not imported, enqueue
   `POST /bulk-imports` for the job id.
4. If one or more import files failed, enqueue `/bulk-imports` with `resumeFailedOnly: true`.
   Resume imports only failed or incomplete files and skips already completed
   file hashes.
5. If a job is still `accepted` or `in_progress` and vendor polling is overdue,
   verify `medgnosis-worker` is active before using `Cancel export` or starting
   a new export.

## Dead-Letter Triage

Treat these as dead-letter candidates:

- Bulk worker failure audit events in the last 24 hours.
- Active Bulk jobs past `next_poll_at`.
- Import files with `status = failed`.
- Ingest runs with Bulk import metadata and nonzero `error_count`.

Use read-only SQL for operator triage:

```sql
SELECT id, status, export_level, resource_types, poll_count,
       requested_at, next_poll_at, completed_at, ingest_run_id
FROM phm_edw.ehr_bulk_job
WHERE ehr_tenant_id = :tenant_id
ORDER BY requested_at DESC
LIMIT 10;
```

```sql
SELECT bulk_job_id, resource_type, status, rows_read, resources_staged,
       error_count, file_url_redacted, started_at, completed_at
FROM phm_edw.ehr_bulk_import_file
WHERE ehr_tenant_id = :tenant_id
ORDER BY updated_at DESC
LIMIT 25;
```

```sql
SELECT id, status, mode, resources_received, resources_staged,
       resources_updated, error_count, error_message, metadata,
       started_at, finished_at
FROM phm_edw.ehr_ingest_run
WHERE ehr_tenant_id = :tenant_id
  AND mode = 'bulk'
ORDER BY started_at DESC
LIMIT 10;
```

Do not paste raw `request_url`, `status_url`, raw file URLs, access tokens, or raw
FHIR payloads into incident notes. Use redacted URLs, hashes, counts, statuses,
and timestamps.

## Replay Decision Matrix

| State | Action |
| --- | --- |
| Completed export, zero import files | Enqueue `/bulk-imports` for the job id. |
| Completed export, failed import files | Enqueue `/bulk-imports` with `resumeFailedOnly: true`; do not restart the full import first. |
| Staged rows, EDW hydration failures | Review the ingest run summary and audit/error detail, patch the mapper if needed, then resume. |
| Active job overdue | Verify worker health and vendor status; cancel only when vendor polling is unrecoverable. |
| Job failed before manifest | Start a fresh export after resolving vendor/auth/scope error. |

## Worker Logs

Use service logs for stack traces, but redact any accidental URL or token-bearing
content before sharing:

```bash
journalctl -u medgnosis-worker -n 200 --no-pager
journalctl -u medgnosis-api -n 200 --no-pager
```

## Completion Criteria

A Bulk replay incident is closed when all of these are true:

- `medgnosis-api` and `medgnosis-worker` are active.
- The public health endpoint is healthy.
- Production migration dry-run has no pending migrations.
- The affected Bulk job has no active or failed import files that require action.
- The linked ingest run has expected staged/updated and EDW hydration counts.
- The incident note uses only PHI-light identifiers and redacted file references.
