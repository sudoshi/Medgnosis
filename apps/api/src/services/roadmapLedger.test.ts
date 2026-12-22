// =============================================================================
// Evidence-Backed Roadmap Ledger Invariant Test (GC-38 / G1)
// Fails CI if any completed GC item lacks non-empty evidence text or cites a
// repository file path that does not actually exist on disk.
// =============================================================================

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EXTERNAL_BLOCKERS, ROADMAP_TRACKS, ROLE_PERMISSION_DEFINITIONS } from '@medgnosis/shared';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../../../');

describe('Evidence-backed Global Completion Ledger (GC-38) & Single-Source RBAC (GC-40)', () => {
  it('covers all 42 GC items with concrete, existing file evidence on every completed item', () => {
    const allItems = ROADMAP_TRACKS.flatMap((t) => t.items);
    expect(allItems.length).toBe(42);

    const seenIds = new Set<string>();
    for (const item of allItems) {
      expect(seenIds.has(item.id), `duplicate item id ${item.id}`).toBe(false);
      seenIds.add(item.id);
      if (item.status === 'complete') {
        expect(item.evidence.trim().length, `${item.id} must have evidence`).toBeGreaterThan(10);
        expect(item.evidencePaths.length, `${item.id} must cite at least one file`).toBeGreaterThan(0);
        for (const relPath of item.evidencePaths) {
          const absPath = resolve(REPO_ROOT, relPath);
          expect(existsSync(absPath), `${item.id} cited missing evidence path: ${relPath}`).toBe(true);
        }
      }
    }
  });

  it('tracks all 14 external blockers separately from code completion', () => {
    expect(EXTERNAL_BLOCKERS.length).toBe(14);
    expect(EXTERNAL_BLOCKERS.find((b) => b.id === 'EB-04')?.status).toBe('ratified');
  });

  it('exports all 5 roles from the single-source RBAC matrix', () => {
    expect(ROLE_PERMISSION_DEFINITIONS.map((r) => r.role)).toEqual([
      'super_admin',
      'admin',
      'provider',
      'care_coordinator',
      'analyst',
    ]);
  });
});
