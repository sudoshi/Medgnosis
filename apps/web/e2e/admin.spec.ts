// =============================================================================
// Medgnosis Web - Admin Console E2E smoke tests
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  mockAdminApis,
  mockAuthenticatedShellApis,
  seedAuthenticatedSession,
} from './support/api-mocks.js';

test.describe('Admin', () => {
  test.beforeEach(async ({ page }) => {
    await seedAuthenticatedSession(page);
    await mockAuthenticatedShellApis(page);
    await mockAdminApis(page);
  });

  test('loads the exception-first Admin Command Center with 3-pillar summary and priority rail', async ({ page }) => {
    await page.goto('/admin');

    await expect(page.getByRole('heading', { name: /Admin Console · Command Center/ })).toBeVisible();
    await expect(page.getByText('Pillar I · Core Clinical')).toBeVisible();
    await expect(page.getByText('Pillar II · Technical & Data')).toBeVisible();
    await expect(page.getByText('Pillar III · Monitoring & Ops')).toBeVisible();
    await expect(page.getByText('Active Exceptions & Required Actions')).toBeVisible();
    await expect(page.getByText('Standard & Proprietary Data Stores')).toBeVisible();
  });

  test('loads Users, Sessions & RBAC with active and pending invite rows', async ({ page }) => {
    await page.goto('/admin/platform/access');

    await expect(page.getByRole('heading', { name: /Users, Sessions, RBAC/ })).toBeVisible();
    await expect(page.getByText('admin@example.test')).toBeVisible();
    await expect(page.getByText('pending.clinician@example.test')).toBeVisible();
    await expect(page.getByText('Invite pending')).toBeVisible();
  });

  test('revokes a pending invite from Users & Sessions', async ({ page }) => {
    await page.goto('/admin/platform/access');

    await page.getByTitle('Revoke invite').click();
    await expect(page.getByText('Invite revoked')).toBeVisible();
  });
});
