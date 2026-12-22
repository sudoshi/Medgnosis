// =============================================================================
// Medgnosis Web — Wave 3 Clinical Workflows E2E Contracts (GC-14, GC-15, GC-19)
// Verifies:
//   - Close the Loop outcomes strip + 30/60/90-day window switching on desktop
//     and mobile viewports (GC-14)
//   - Cohort Manager custom cohort preview & create workflow (GC-15)
//   - Settings Data honesty (no fake ETL/backup toggles) + Security Change
//     Password self-service card calling POST /api/v1/auth/change-password (GC-19)
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  invitedAuthTokens,
  mockProtectedRouteSmokeApis,
  providerUser,
  seedAuthenticatedSession,
} from './support/api-mocks.js';

test.describe('Wave 3 clinical workflows (GC-14, GC-15, GC-19)', () => {
  test('Close the Loop displays outcome rates and switches 30d/60d/90d windows on desktop & mobile', async ({ page }) => {
    const unhandled: string[] = [];
    const seenWindows: string[] = [];

    await seedAuthenticatedSession(page, providerUser, invitedAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandled);

    await page.route(/\/api\/v1\/close-the-loop\/outcomes/, async (route) => {
      const url = new URL(route.request().url());
      const win = url.searchParams.get('window') ?? '90';
      seenWindows.push(win);
      const met = win === '30' ? 64 : win === '60' ? 71 : 78;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            window_days: Number(win),
            window_start: '2026-09-23',
            as_of: '2026-12-22',
            provider_scoped: true,
            overall: {
              outcome: 'gap_closure',
              eligible: 100,
              met,
              open: 100 - met,
              rate: met / 100,
              numerator_label: 'closed',
              denominator_label: 'eligible obligations',
            },
            metrics: [
              { outcome: 'gap_closure', eligible: 40, met: 30, open: 10, rate: 0.75, numerator_label: 'closed', denominator_label: 'eligible care gaps' },
              { outcome: 'order_completion', eligible: 20, met: 16, open: 4, rate: 0.8, numerator_label: 'completed', denominator_label: 'placed orders' },
              { outcome: 'referral_completion', eligible: 10, met: 7, open: 3, rate: 0.7, numerator_label: 'completed', denominator_label: 'placed referrals' },
              { outcome: 'alert_acknowledgment', eligible: 15, met: 13, open: 2, rate: 0.8667, numerator_label: 'acknowledged', denominator_label: 'actionable alerts' },
              { outcome: 'patient_outreach', eligible: 15, met: 12, open: 3, rate: 0.8, numerator_label: 'reached', denominator_label: 'outreach attempts' },
            ],
          },
        }),
      });
    });

    // Desktop viewport
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/close-the-loop');

    const outcomesSection = page.getByRole('region', { name: 'Close-the-loop outcome metrics' });
    await expect(outcomesSection).toBeVisible();
    await expect(outcomesSection).toContainText('78%');
    await expect(outcomesSection).toContainText('Gap Closure');

    await outcomesSection.getByRole('button', { name: '30d' }).click();
    await expect(outcomesSection).toContainText('64%');
    expect(seenWindows).toContain('30');

    // Mobile viewport — verify outcomes strip stays readable without overflow breakage
    await page.setViewportSize({ width: 390, height: 844 });
    await outcomesSection.getByRole('button', { name: '60d' }).click();
    await expect(outcomesSection).toContainText('71%');
    await expect(outcomesSection.getByText('Overall Rate')).toBeVisible();

    expect(unhandled).toEqual([]);
  });

  test('Cohort Manager previews and saves a custom cohort definition', async ({ page }) => {
    const unhandled: string[] = [];
    const createdPayloads: unknown[] = [];

    await seedAuthenticatedSession(page, providerUser, invitedAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandled);

    await page.route(/\/api\/v1\/cohorts$/, async (route) => {
      if (route.request().method() === 'POST') {
        createdPayloads.push(route.request().postDataJSON());
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { cohort_id: 99 } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.goto('/cohorts');
    await page.getByRole('button', { name: '+ New Cohort' }).click();

    const form = page.getByRole('form', { name: 'Create custom cohort' });
    await expect(form).toBeVisible();

    await form.getByLabel('Cohort Name *').fill('CKD Stage 3b Outreach');
    await form.getByLabel('ICD-10 Prefixes (comma-separated)').fill('E11, N18');
    await form.getByRole('button', { name: 'Preview Members' }).click();
    await expect(form).toContainText('Preview: 1 matched patient');

    await form.getByRole('button', { name: 'Save Cohort' }).click();
    await expect.poll(() => createdPayloads.length).toBe(1);
    expect(createdPayloads[0]).toMatchObject({
      name: 'CKD Stage 3b Outreach',
      criteria: { conditions: ['E11', 'N18'] },
    });
    expect(unhandled).toEqual([]);
  });

  test('Settings Data hides fake ETL toggles and Security exposes self-service Change Password', async ({ page }) => {
    const unhandled: string[] = [];
    const pwChanges: unknown[] = [];

    await seedAuthenticatedSession(page, providerUser, invitedAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandled);

    await page.route(/\/api\/v1\/auth\/change-password$/, async (route) => {
      pwChanges.push(route.request().postDataJSON());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { changed: true } }),
      });
    });

    await page.goto('/settings');

    // Data tab must NOT show fake ETL/backup switches
    await page.getByRole('button', { name: 'Data' }).click();
    await expect(page.getByText('Database overview')).toBeVisible();
    await expect(page.getByText('Auto-refresh star schema')).toHaveCount(0);
    await expect(page.getByText('Daily backup')).toHaveCount(0);

    // Security tab exposes Change Password calling existing /api/v1/auth/change-password
    await page.getByRole('button', { name: 'Security' }).click();
    await page.getByLabel('Current password').fill('OldSecret123!');
    await page.getByLabel('New password (min 8 chars)').fill('NewSecret456!');
    await page.getByLabel('Confirm new password').fill('NewSecret456!');
    await page.getByRole('button', { name: 'Update password' }).click();

    await expect.poll(() => pwChanges.length).toBe(1);
    expect(pwChanges[0]).toEqual({
      current_password: 'OldSecret123!',
      new_password: 'NewSecret456!',
    });
    expect(unhandled).toEqual([]);
  });
});
