// =============================================================================
// Medgnosis Web — Authenticated Clinical Write-Path & Mobile Responsive E2E
// (GC-23) Covers care-gap closure, cockpit disposition persistence, alert
// acknowledgment, and mobile-width (390x844) Patient Cockpit + Admin checks.
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  adminAuthTokens,
  adminUser,
  mockAdminReleaseSmokeApis,
  mockProtectedRouteSmokeApis,
  providerAuthTokens,
  providerUser,
  seedAuthenticatedSession,
} from './support/api-mocks.js';

test.describe('Authenticated clinical write paths & mobile responsive smoke (GC-23)', () => {
  test('persists cockpit unlisted-condition disposition via POST /cockpit/patients/:id/dispositions', async ({ page }) => {
    const unhandled: string[] = [];
    const savedDispositions: unknown[] = [];

    await seedAuthenticatedSession(page, providerUser, providerAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandled);

    await page.route(/\/api\/v1\/cockpit\/patients\/[^/]+\/dispositions$/, async (route) => {
      if (route.request().method() === 'POST') {
        savedDispositions.push(route.request().postDataJSON());
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              dispositionId: 'disp-99',
              itemRef: 'unlisted:unl-ckd3a',
              itemKind: 'unlisted_condition',
              action: 'snoozed',
              reason: 'Snoozed 90d for re-evaluation',
              expiresAt: '2027-03-22T00:00:00Z',
              createdAt: '2026-12-22T12:00:00Z',
            },
          }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) });
    });

    await page.goto('/patients/123');
    await page.getByRole('button', { name: /Unlisted & Safety/i }).click();
    await page.getByRole('button', { name: 'Dismiss', exact: true }).first().click();
    await page.getByRole('button', { name: /Snooze 90d/i }).first().click();

    await expect.poll(() => savedDispositions.length).toBe(1);
    expect(savedDispositions[0]).toMatchObject({
      itemKind: 'unlisted_condition',
      action: 'snoozed',
    });
    expect(unhandled).toEqual([]);
  });

  test('closes a care gap from Care Gaps tab and acknowledges an alert from Alerts page', async ({ page }) => {
    const unhandled: string[] = [];
    const gapPatches: unknown[] = [];
    const alertAcks: string[] = [];

    await seedAuthenticatedSession(page, providerUser, providerAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandled);

    await page.route(/\/api\/v1\/patients\/123\/care-bundle$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            patient_id: 123,
            total_measures: 1,
            deduplicated_measures: 0,
            overall_compliance_pct: 0,
            overlap_deductions: [],
            bundles: [
              {
                bundle_code: 'DM',
                condition_name: 'Type 2 Diabetes',
                bundle_size: 1,
                compliance_pct: 0,
                met_count: 0,
                measures: [
                  {
                    measure_code: 'DM-A1C',
                    measure_name: 'HbA1c Control',
                    description: 'Annual HbA1c',
                    frequency: 'Annual',
                    ecqm_reference: 'CMS122',
                    status: 'overdue',
                    due_date: '2026-11-01',
                    identified_date: '2026-01-01',
                    resolved_date: null,
                    care_gap_id: 777,
                    is_deduplicated: false,
                    dedup_source: null,
                  },
                ],
              },
            ],
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/care-gaps\/777$/, async (route) => {
      gapPatches.push(route.request().postDataJSON());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { care_gap_id: 777, status: 'closed' } }),
      });
    });

    await page.route(/\/api\/v1\/alerts(\?|$)/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: '88',
              patient_id: 123,
              patient_name: 'Launch, Ehr',
              alert_type: 'lab_critical',
              severity: 'critical',
              title: 'Critical Potassium 6.3 mEq/L',
              body: 'Serum K+ exceeds critical threshold',
              rule_key: 'RULE-010',
              acknowledged_at: null,
              auto_resolved: false,
              created_at: '2026-12-22T09:00:00Z',
            },
          ],
          meta: { page: 1, per_page: 50, total: 1, total_pages: 1 },
        }),
      });
    });

    await page.route(/\/api\/v1\/alerts\/88\/acknowledge$/, async (route) => {
      alertAcks.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { id: 88, acknowledged: true } }),
      });
    });

    // 1. Care-gap close from Patient Cockpit -> Prevention -> Care-Gap Bundles
    await page.goto('/patients/123');
    await page.getByRole('button', { name: /Prevention/i }).first().click();
    await page.getByRole('button', { name: /Medgnosis Clinical Care-Gap Bundles/i }).click();
    await page.getByRole('button', { name: 'Close', exact: true }).first().click();
    await expect.poll(() => gapPatches.length).toBe(1);
    expect(gapPatches[0]).toEqual({ status: 'closed' });

    // 2. Alert acknowledge from Alerts page
    await page.goto('/alerts');
    await expect(page.getByText('Critical Potassium 6.3 mEq/L')).toBeVisible();
    await page.getByRole('button', { name: /Acknowledge/i }).first().click();
    await expect.poll(() => alertAcks.length).toBe(1);

    expect(unhandled).toEqual([]);
  });

  test('renders Patient Cockpit and Admin Command cleanly on mobile (390x844)', async ({ page }) => {
    const unhandled: string[] = [];
    await page.setViewportSize({ width: 390, height: 844 });

    await seedAuthenticatedSession(page, providerUser, providerAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandled);
    await page.goto('/patients/123');
    await expect(page.getByText('Launch, Ehr').first()).toBeVisible();

    await seedAuthenticatedSession(page, adminUser, adminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandled);
    await page.goto('/admin');
    await expect(page.getByText('Active Exceptions & Required Actions')).toBeVisible();

    expect(unhandled).toEqual([]);
  });
});
