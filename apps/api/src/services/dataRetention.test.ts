// =============================================================================
// Unit tests — Opt-In Data Retention & Purge Sweep (GC-30 / E7)
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSql, mockAudit } = vi.hoisted(() => ({
  mockSql: vi.fn(),
  mockAudit: vi.fn(async () => undefined),
}));

vi.mock('@medgnosis/db', () => ({ sql: mockSql }));
vi.mock('./auditLog.js', () => ({ writeSystemAuditLog: mockAudit }));
vi.mock('../config.js', () => ({
  config: {
    retentionPurgeEnabled: false,
    retentionStagingDays: 30,
    retentionExportDays: 14,
    retentionAuditArchiveDays: 365,
    exportArtifactsDir: '',
  },
}));

import { runDataRetentionSweep } from './dataRetention.js';

beforeEach(() => {
  mockSql.mockReset();
  mockAudit.mockReset().mockResolvedValue(undefined);
});

describe('runDataRetentionSweep (GC-30)', () => {
  it('defaults to dry-run when retention policy is disabled and performs zero DELETEs', async () => {
    mockSql.mockImplementation(async (strings: TemplateStringsArray) => {
      const q = strings.join(' ');
      if (q.includes('FROM phm_edw.fhir_ingest_staging')) return [{ n: 420 }];
      if (q.includes('FROM audit_log')) return [{ n: 1500 }];
      return [];
    });

    const report = await runDataRetentionSweep({
      policy: {
        enabled: false,
        stagingRetentionDays: 30,
        exportRetentionDays: 14,
        auditArchiveDays: 365,
        exportArtifactsDir: '',
      },
    });

    expect(report.dry_run).toBe(true);
    expect(report.staging_candidates).toBe(420);
    expect(report.staging_purged).toBe(0);
    expect(report.audit_archive_candidates).toBe(1500);
    expect(
      mockSql.mock.calls.some(([strings]) => (strings as TemplateStringsArray).join(' ').includes('DELETE FROM')),
    ).toBe(false);
    expect(mockAudit).toHaveBeenCalledWith(
      'system_data_retention_sweep',
      'data_retention',
      'nightly',
      expect.objectContaining({ dry_run: true, staging_candidates: 420, staging_purged: 0 }),
    );
  });

  it('purges hydrated staging rows only when enabled, while NEVER deleting audit_log', async () => {
    mockSql.mockImplementation(async (strings: TemplateStringsArray) => {
      const q = strings.join(' ');
      if (q.includes('DELETE FROM phm_edw.fhir_ingest_staging')) return [{ deleted: 250 }];
      if (q.includes('FROM phm_edw.fhir_ingest_staging')) return [{ n: 250 }];
      if (q.includes('FROM audit_log')) return [{ n: 900 }];
      return [];
    });

    const report = await runDataRetentionSweep({
      policy: {
        enabled: true,
        stagingRetentionDays: 30,
        exportRetentionDays: 14,
        auditArchiveDays: 365,
        exportArtifactsDir: '',
      },
    });

    expect(report.dry_run).toBe(false);
    expect(report.staging_purged).toBe(250);
    expect(
      mockSql.mock.calls.some(([strings]) => (strings as TemplateStringsArray).join(' ').includes('DELETE FROM audit_log')),
    ).toBe(false);
  });
});
