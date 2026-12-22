// =============================================================================
// Medgnosis API — Configurable Data Retention & Purge Automation (GC-30 / E7)
// Opt-in by default (RETENTION_PURGE_ENABLED=false) until compliance signs off
// on EB-09 policy TTLs. In dry-run mode, reports candidate counts without
// deleting any rows or files. Audit logs are NEVER deleted (archive-count only).
// =============================================================================

import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from '@medgnosis/db';
import { config } from '../config.js';
import { writeSystemAuditLog } from './auditLog.js';

export interface RetentionPolicy {
  enabled: boolean;
  stagingRetentionDays: number;
  exportRetentionDays: number;
  auditArchiveDays: number;
  exportArtifactsDir: string;
}

export interface DataRetentionReport {
  dry_run: boolean;
  policy: RetentionPolicy;
  staging_candidates: number;
  staging_purged: number;
  export_files_candidates: number;
  export_files_purged: number;
  audit_archive_candidates: number;
  executed_at: string;
}

export function getRetentionPolicy(): RetentionPolicy {
  return {
    enabled: config.retentionPurgeEnabled,
    stagingRetentionDays: Math.max(1, config.retentionStagingDays),
    exportRetentionDays: Math.max(1, config.retentionExportDays),
    auditArchiveDays: Math.max(30, config.retentionAuditArchiveDays),
    exportArtifactsDir: config.exportArtifactsDir,
  };
}

export async function runDataRetentionSweep(options?: {
  dryRun?: boolean;
  policy?: RetentionPolicy;
}): Promise<DataRetentionReport> {
  const policy = options?.policy ?? getRetentionPolicy();
  const dryRun = options?.dryRun ?? !policy.enabled;

  // 1. Hydrated FHIR ingest staging rows older than stagingRetentionDays
  const [stagingCountRow] = await sql<{ n: number }[]>`
    SELECT COUNT(*)::int AS n
    FROM phm_edw.fhir_ingest_staging
    WHERE hydration_status = 'hydrated'
      AND updated_at < NOW() - (${policy.stagingRetentionDays}::int * INTERVAL '1 day')
  `.catch(() => [{ n: 0 }]);
  const stagingCandidates = stagingCountRow?.n ?? 0;

  let stagingPurged = 0;
  if (!dryRun && stagingCandidates > 0) {
    const deleted = await sql<{ deleted: number }[]>`
      WITH doomed AS (
        SELECT id
        FROM phm_edw.fhir_ingest_staging
        WHERE hydration_status = 'hydrated'
          AND updated_at < NOW() - (${policy.stagingRetentionDays}::int * INTERVAL '1 day')
        LIMIT 50000
      ),
      removed AS (
        DELETE FROM phm_edw.fhir_ingest_staging s
        USING doomed d
        WHERE s.id = d.id
        RETURNING 1
      )
      SELECT COUNT(*)::int AS deleted FROM removed
    `.catch(() => [{ deleted: 0 }]);
    stagingPurged = deleted[0]?.deleted ?? 0;
  }

  // 2. Generated export artifacts directory cleanup (only when explicitly configured)
  let exportCandidates = 0;
  let exportPurged = 0;
  if (policy.exportArtifactsDir.trim()) {
    const cutoffMs = Date.now() - policy.exportRetentionDays * 24 * 60 * 60 * 1000;
    try {
      const entries = await readdir(policy.exportArtifactsDir);
      for (const name of entries) {
        if (name.startsWith('.')) continue;
        const fullPath = join(policy.exportArtifactsDir, name);
        const info = await stat(fullPath).catch(() => null);
        if (!info || !info.isFile()) continue;
        if (info.mtimeMs < cutoffMs) {
          exportCandidates += 1;
          if (!dryRun) {
            await unlink(fullPath).catch(() => undefined);
            exportPurged += 1;
          }
        }
      }
    } catch {
      // Directory absent or unreadable — report 0 cleanly
    }
  }

  // 3. Audit log archive candidates (read-only count; audit logs are NEVER purged automatically)
  const [auditCountRow] = await sql<{ n: number }[]>`
    SELECT COUNT(*)::int AS n
    FROM audit_log
    WHERE created_at < NOW() - (${policy.auditArchiveDays}::int * INTERVAL '1 day')
  `.catch(() => [{ n: 0 }]);
  const auditArchiveCandidates = auditCountRow?.n ?? 0;

  const report: DataRetentionReport = {
    dry_run: dryRun,
    policy,
    staging_candidates: stagingCandidates,
    staging_purged: stagingPurged,
    export_files_candidates: exportCandidates,
    export_files_purged: exportPurged,
    audit_archive_candidates: auditArchiveCandidates,
    executed_at: new Date().toISOString(),
  };

  await writeSystemAuditLog('system_data_retention_sweep', 'data_retention', 'nightly', {
    dry_run: report.dry_run,
    staging_candidates: report.staging_candidates,
    staging_purged: report.staging_purged,
    export_files_candidates: report.export_files_candidates,
    export_files_purged: report.export_files_purged,
    audit_archive_candidates: report.audit_archive_candidates,
  }).catch(() => undefined);

  return report;
}
