# Worker Restart Runbook

Last updated: 2026-12-20

## Purpose

This runbook covers restart and recovery for the production background worker.
It is written for the current host-systemd production deployment at
`/home/smudoshi/Github/Medgnosis`.

SQL is the only measure evaluator. The CQL sidecar, QDM bridge and CQL
promotion path were retired on 2026-12-20; there is no evaluator to switch.

## Worker Restart

Use this path when System Health, EHR sync status, or journal logs show stalled
or failed background processing.

### 1. Check Current State

```bash
systemctl is-active medgnosis-api medgnosis-worker medgnosis-auto-deploy
systemctl is-enabled medgnosis-worker
journalctl -u medgnosis-worker -n 100 --no-pager
curl -fsS --max-time 10 https://medgnosis.acumenus.net/health
```

If `medgnosis-worker` is masked, do not treat restart failure as a code
deployment failure. The deploy script intentionally lets API release continue
when the worker unit is unavailable or masked.

### 2. Restart Only The Worker

```bash
sudo systemctl restart medgnosis-worker
sleep 5
systemctl is-active medgnosis-worker
journalctl -u medgnosis-worker -n 100 --no-pager
```

Do not clear Redis or BullMQ keys as a first response. Existing retry and failed
job retention are the recovery surface for Bulk imports, patient-context
refresh, rules, AI insights, measure calculation, and nightly scheduler work.

### 3. Restart API Plus Worker After Code Or Env Changes

```bash
./scripts/deploy-production.sh
```

The deploy script builds all workspaces, restarts `medgnosis-api`, restarts
`medgnosis-worker` when the unit exists and is not masked, and verifies the
local health endpoint.

### 4. Verify Recovery

```bash
systemctl is-active medgnosis-api medgnosis-worker medgnosis-auto-deploy
curl -fsS --max-time 10 https://medgnosis.acumenus.net/health
curl -fsS --max-time 10 https://medgnosis.acumenus.net/api/v1/auth/providers
```

Then use the admin UI:

- `/admin/ops/runtime` for worker and queue status.
- `/admin/platform/interop` for Bulk job status and cancel, ingest runs, sync
  status and readiness evidence.

### 5. Escalation Rules

Escalate before destructive queue actions when:

- The same job fails repeatedly with a PHI or token-safety concern.
- Bulk import files are partially complete and failed-file-only resume should be
  used instead of a broad replay.
- The worker starts but immediately exits more than twice after a restart.
- `medgnosis-api` is unhealthy after worker recovery.

For Bulk import replay, use
`docs/superpowers/runbooks/ehr-bulk-replay-dead-letter.md`.

## Release And Incident Evidence

Record this evidence after either restart path:

- Command used and timestamp.
- `systemctl is-active medgnosis-api medgnosis-worker medgnosis-auto-deploy`.
- Public `/health` response.
- Relevant `journalctl` tail with PHI omitted.
- Any follow-up Bulk replay or measure refresh.
