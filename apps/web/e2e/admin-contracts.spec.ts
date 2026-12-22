// =============================================================================
// Medgnosis Web — Admin Console Body-Validating E2E Contract Tests (GC-06 / B8)
// Asserts exact HTTP methods, paths, and JSON request bodies for the remaining
// Admin mutation surfaces: Warehouse pipeline runner, Access (invite/role/
// deactivate), Identity (merge/unmerge), Alerting dispatch, Clinical Knowledge
// (rule & bundle status), and AI-CDS governance policy updates.
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  mockAdminReleaseSmokeApis,
  seedAuthenticatedSession,
  superAdminAuthTokens,
  superAdminUser,
} from './support/api-mocks.js';

test.describe('Admin mutation contracts (GC-06 / B8)', () => {
  test('Warehouse pipeline runner posts dry-run and Tier-2 guarded async ETL run body', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const dryRuns: unknown[] = [];
    const etlRuns: unknown[] = [];

    await seedAuthenticatedSession(page, superAdminUser, superAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    await page.route(/\/api\/v1\/admin\/etl\/dry-run$/, async (route) => {
      dryRuns.push(route.request().postDataJSON());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            job: 'full_pipeline',
            estimatedSeconds: 95,
            targetViews: ['phm_star.mv_dashboard_stats'],
            targetFacts: ['phm_star.fact_measure_result'],
            activePatients: 1005791,
            activeLocks: 0,
            warnings: ['Full pipeline executes across ~1,005,791 patients'],
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/etl\/run$/, async (route) => {
      etlRuns.push(route.request().postDataJSON());
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { jobId: 'etl-99', job: 'full_pipeline', queuedAt: '2026-12-22T10:00:00Z' },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/etl\/jobs\/etl-99$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { id: 'etl-99', state: 'completed', progress: 100, failedReason: null },
        }),
      });
    });

    await page.goto('/admin/platform/warehouse');
    await page.getByRole('button', { name: /Full Pipeline/i }).click();

    await expect.poll(() => dryRuns.length).toBe(1);
    expect(dryRuns[0]).toEqual({ job: 'full_pipeline' });

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('#guard-reason-input').fill('Scheduled monthly refresh validation');
    await dialog.locator('#guard-phrase-input').fill('RUN-FULL-ETL');
    await dialog.getByRole('button', { name: 'Queue Async Job' }).click();

    await expect.poll(() => etlRuns.length).toBe(1);
    expect(etlRuns[0]).toEqual({
      job: 'full_pipeline',
      mode: 'async',
      reason: 'Scheduled monthly refresh validation',
    });
    expect(unhandledApiRequests).toEqual([]);
  });

  test('Access & Auth posts invite, role edit, and Tier-2 guarded user deactivation', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const invites: unknown[] = [];
    const edits: Array<{ url: string; body: unknown }> = [];
    const deletes: string[] = [];

    await seedAuthenticatedSession(page, superAdminUser, superAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    const managedUserId = '22222222-2222-4222-8222-222222222222';
    await page.route(/\/api\/v1\/admin\/users$/, async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              users: [
                {
                  id: managedUserId,
                  email: 'clinician.one@medgnosis.test',
                  first_name: 'Clinician',
                  last_name: 'One',
                  role: 'provider',
                  is_active: true,
                  mfa_enabled: false,
                  active_session_count: 1,
                  created_at: '2026-12-01T00:00:00Z',
                  last_login_at: '2026-12-20T00:00:00Z',
                },
              ],
            },
          }),
        });
        return;
      }
      if (route.request().method() === 'POST') {
        invites.push(route.request().postDataJSON());
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              user: { id: '33333333-3333-4333-8333-333333333333', email: 'new.doc@medgnosis.test', first_name: 'Maya', role: 'provider' },
              invite: { id: 'inv-1', expires_at: '2026-12-29T00:00:00Z', activation_url: 'https://medgnosis.app/accept-invite?token=abc', email_sent: true },
            },
          }),
        });
        return;
      }
      return route.fallback();
    });

    await page.route(/\/api\/v1\/admin\/users\/[^/]+$/, async (route) => {
      if (route.request().method() === 'PATCH') {
        edits.push({ url: route.request().url(), body: route.request().postDataJSON() });
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { id: managedUserId } }),
        });
        return;
      }
      if (route.request().method() === 'DELETE') {
        deletes.push(route.request().url());
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { deactivated: true } }),
        });
        return;
      }
      return route.fallback();
    });

    await page.goto('/admin/platform/access');

    // 1. Invite User (POST /admin/users with explicit EB-01 provider_id binding)
    await page.getByRole('button', { name: /Invite User/i }).click();
    const invDialog = page.getByRole('dialog');
    await invDialog.getByLabel(/First Name/i).fill('Maya');
    await invDialog.getByLabel(/Last Name/i).fill('Lin');
    await invDialog.getByLabel(/Email/i).fill('new.doc@medgnosis.test');
    await invDialog.getByRole('combobox', { name: 'Bound Provider' }).click();
    await page.getByRole('option', { name: /Dr\. Maya Lin/i }).click();
    await invDialog.getByRole('button', { name: /Send Invite/i }).click();

    await expect.poll(() => invites.length).toBe(1);
    expect(invites[0]).toMatchObject({
      email: 'new.doc@medgnosis.test',
      first_name: 'Maya',
      last_name: 'Lin',
      role: 'provider',
      provider_id: 202,
    });
    const readyDialog = page.getByRole('dialog', { name: /Activation Link Ready/i });
    await expect(readyDialog).toBeVisible();
    await readyDialog.getByRole('button', { name: 'Close' }).first().click();
    await expect(readyDialog).toBeHidden();

    // 2. Edit user (PATCH /admin/users/:id with explicit provider_id binding)
    await page.getByTitle('Edit user or reactivate').first().click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByRole('combobox', { name: 'Bound Provider' }).click();
    await page.getByRole('option', { name: /Dr\. Elena Rostova/i }).click();
    await editDialog.getByRole('button', { name: /Save Changes/i }).click();
    await expect.poll(() => edits.length).toBe(1);
    expect(edits[0]?.url).toContain(`/admin/users/${managedUserId}`);
    expect(edits[0]?.body).toMatchObject({
      first_name: 'Clinician',
      last_name: 'One',
      role: 'provider',
      is_active: true,
      provider_id: 101,
    });

    // 3. Deactivate user (DELETE /admin/users/:id via Tier-2 guard)
    await page.getByTitle('Deactivate user').first().click();
    const deactDialog = page.getByRole('dialog');
    await deactDialog.locator('#guard-reason-input').fill('Clinician offboarded from practice');
    await deactDialog.locator('#guard-phrase-input').fill('DEACTIVATE-clinician.one@medgnosis.test');
    await deactDialog.getByRole('button', { name: 'Deactivate User' }).click();

    await expect.poll(() => deletes.length).toBe(1);
    expect(deletes[0]).toContain(`/admin/users/${managedUserId}`);
    expect(unhandledApiRequests).toEqual([]);
  });

  test('Identity Stewardship posts Tier-2 guarded merge body and unmerge request', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const merges: Array<{ url: string; body: unknown }> = [];
    const unmerges: string[] = [];

    await seedAuthenticatedSession(page, superAdminUser, superAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    await page.route(/\/api\/v1\/admin\/identity\/reviews(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            reviews: [
              {
                id: 55,
                reason: 'probabilistic_match',
                sourceSystem: 'epic_sandbox',
                demographicKey: 'smith|jane|1972-04-11',
                createdAt: '2026-12-20T00:00:00Z',
                persons: [
                  {
                    personId: 4002,
                    firstName: 'Jane',
                    lastName: 'Smith',
                    dateOfBirth: '1972-04-11',
                    sex: 'F',
                    status: 'active',
                    linkedPatientCount: 2,
                    identifiers: [{ system: 'urn:mrn:a', value: 'MRN-100', sourceSystem: 'epic' }],
                  },
                  {
                    personId: 9001,
                    firstName: 'Jane',
                    lastName: 'Smith',
                    dateOfBirth: '1972-04-11',
                    sex: 'F',
                    status: 'provisional',
                    linkedPatientCount: 1,
                    identifiers: [{ system: 'urn:mrn:b', value: 'MRN-200', sourceSystem: 'bulk' }],
                  },
                ],
              },
            ],
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/identity\/reviews\/55\/merge$/, async (route) => {
      merges.push({ url: route.request().url(), body: route.request().postDataJSON() });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { merged: true } }),
      });
    });

    await page.route(/\/api\/v1\/admin\/identity\/merges\/101\/unmerge$/, async (route) => {
      unmerges.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { unmerged: true } }),
      });
    });

    await page.goto('/admin/clinical/identity');

    // 1. Merge review #55 into survivor #4002
    await page.getByRole('button', { name: /Merge into #4002/i }).click();
    const mergeDialog = page.getByRole('dialog');
    await mergeDialog.locator('#guard-reason-input').fill('Verified DOB and secondary MRN across Epic and Bulk');
    await mergeDialog.locator('#guard-phrase-input').fill('MERGE-PERSON-4002');
    await mergeDialog.getByRole('button', { name: 'Execute Merge' }).click();

    await expect.poll(() => merges.length).toBe(1);
    expect(merges[0]?.body).toEqual({ survivorPersonId: 4002 });

    // 2. Switch to Merge Ledger and reverse merge #101
    await page.getByRole('button', { name: /Merge Ledger/i }).click();
    await page.getByRole('button', { name: /Un-merge/i }).click();
    const unmergeDialog = page.getByRole('dialog');
    await unmergeDialog.locator('#guard-reason-input').fill('Splitting twin chart overlay');
    await unmergeDialog.locator('#guard-phrase-input').fill('UNMERGE-101');
    await unmergeDialog.getByRole('button', { name: 'Execute Un-merge' }).click();

    await expect.poll(() => unmerges.length).toBe(1);
    expect(unmerges[0]).toContain('/admin/identity/merges/101/unmerge');
    expect(unhandledApiRequests).toEqual([]);
  });

  test('Alerting Ops dispatches both system-health and EHR-sync alert snapshots', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const dispatched: string[] = [];

    await seedAuthenticatedSession(page, superAdminUser, superAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    await page.route(/\/api\/v1\/admin\/system-health\/(system-alerts|ehr-sync-alerts)\/dispatch$/, async (route) => {
      dispatched.push(route.request().url());
      const isEhr = route.request().url().includes('ehr-sync-alerts');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: isEhr
            ? { ehrSyncAlertDispatch: { status: 'skipped', reason: 'disabled', issueCount: 0 } }
            : { systemAlertDispatch: { status: 'skipped', reason: 'disabled', issueCount: 0 } },
        }),
      });
    });

    await page.goto('/admin/ops/alerts');

    await page.getByRole('button', { name: 'Dispatch System Alert Snapshot' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dispatch Alert' }).click();
    await expect.poll(() => dispatched.length).toBe(1);
    expect(dispatched[0]).toContain('/admin/system-health/system-alerts/dispatch');

    await page.getByRole('button', { name: 'Dispatch EHR sync alert' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dispatch Alert' }).click();
    await expect.poll(() => dispatched.length).toBe(2);
    expect(dispatched[1]).toContain('/admin/system-health/ehr-sync-alerts/dispatch');
    expect(unhandledApiRequests).toEqual([]);
  });

  test('Clinical Knowledge posts rule status and bundle status PATCH payloads with audit reason', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const rulePatches: Array<{ url: string; body: unknown }> = [];
    const bundlePatches: Array<{ url: string; body: unknown }> = [];

    await seedAuthenticatedSession(page, superAdminUser, superAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    await page.route(/\/api\/v1\/admin\/knowledge\/rules\/\d+\/status$/, async (route) => {
      rulePatches.push({ url: route.request().url(), body: route.request().postDataJSON() });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { rule_id: 1, is_active: false } }),
      });
    });

    await page.route(/\/api\/v1\/admin\/knowledge\/bundles\/[^/]+\/status$/, async (route) => {
      bundlePatches.push({ url: route.request().url(), body: route.request().postDataJSON() });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { bundle_code: 'DM', is_active: false } }),
      });
    });

    await page.goto('/admin/clinical/knowledge');

    // 1. Disable first clinical rule
    await page.getByRole('button', { name: 'Disable' }).first().click();
    const ruleDialog = page.getByRole('dialog');
    await ruleDialog.locator('#guard-reason-input').fill('Updated ADA threshold pending clinical review');
    await ruleDialog.getByRole('button', { name: 'Apply Lifecycle Change' }).click();

    await expect.poll(() => rulePatches.length).toBe(1);
    expect(rulePatches[0]?.url).toContain('/admin/knowledge/rules/1/status');
    expect(rulePatches[0]?.body).toEqual({
      active: false,
      reason: 'Updated ADA threshold pending clinical review',
    });

    // 2. Switch to Disease Bundles and disable DM bundle
    await page.getByRole('button', { name: /Disease Bundles/i }).click();
    await page.getByRole('button', { name: 'Disable' }).first().click();
    const bundleDialog = page.getByRole('dialog');
    await bundleDialog.locator('#guard-reason-input').fill('Annual bundle maintenance');
    await bundleDialog.getByRole('button', { name: 'Apply Lifecycle Change' }).click();

    await expect.poll(() => bundlePatches.length).toBe(1);
    expect(bundlePatches[0]?.url).toContain('/admin/knowledge/bundles/DM/status');
    expect(bundlePatches[0]?.body).toEqual({
      active: false,
      reason: 'Annual bundle maintenance',
    });
    expect(unhandledApiRequests).toEqual([]);
  });

  test('AI & CDS Governance posts Tier-2 guarded PATCH /admin/ai/provider policy body', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const aiPatches: unknown[] = [];

    await seedAuthenticatedSession(page, superAdminUser, superAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    await page.route(/\/api\/v1\/admin\/ai\/provider$/, async (route) => {
      aiPatches.push(route.request().postDataJSON());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { active_provider: 'ollama', updated_at: '2026-12-22T10:00:00Z' } }),
      });
    });

    await page.goto('/admin/clinical/ai-cds');
    await page.getByRole('button', { name: 'Save Routing Policy' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.locator('#guard-reason-input').fill('Confirm zero-egress local GPU MedGemma routing');
    await dialog.locator('#guard-phrase-input').fill('UPDATE-AI-POLICY');
    await dialog.getByRole('button', { name: 'Save AI Policy' }).click();

    await expect.poll(() => aiPatches.length).toBe(1);
    expect(aiPatches[0]).toMatchObject({
      activeProvider: 'ollama',
      abbyProvider: 'ollama',
      reason: 'Confirm zero-egress local GPU MedGemma routing',
    });
    expect(unhandledApiRequests).toEqual([]);
  });
});
