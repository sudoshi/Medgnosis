// =============================================================================
// Medgnosis Web - Gold-Standard Admin Console Operational Release Smoke Tests
// Traverses all 3 Pillars (Clinical, Platform, Ops), verifies deep-linkable
// URLs, Tier-2 blast-radius typed confirmation, and zero unhandled APIs.
// =============================================================================

import { test, expect, type Page } from '@playwright/test';
import {
  mockAdminReleaseSmokeApis,
  seedAuthenticatedSession,
  standardAdminAuthTokens,
  standardAdminUser,
} from './support/api-mocks.js';

function collectRuntimeErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on('pageerror', (error) => {
    errors.push(error.message);
  });

  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (text.includes('Failed to load resource')) return;
    errors.push(text);
  });

  return errors;
}

test.describe('Admin release smoke', () => {
  test('traverses Command Center, Clinical Terminologies, Measure Governance, Clinical Interop, Warehouse Tier-2 Guard, Runtime, Alerting & Audit without backend leakage', async ({ page }) => {
    const runtimeErrors = collectRuntimeErrors(page);
    const unhandledApiRequests: string[] = [];

    await seedAuthenticatedSession(page, standardAdminUser, standardAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    // 1. Command Center + Safety Header
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /Admin Console · Command Center/ })).toBeVisible();
    await expect(page.getByText('PRODUCTION')).toBeVisible();
    await expect(page.getByText('Active Exceptions & Required Actions')).toBeVisible();

    // 2. Pillar I: Terminologies & VSAC
    await nav.getByRole('link', { name: /Terminologies/ }).click();
    await expect(page).toHaveURL(/\/admin\/clinical\/terminologies$/);
    await expect(page.getByRole('heading', { name: /Clinical Terminologies & VSAC/ })).toBeVisible();
    await expect(page.getByText('SNOMEDCT')).toBeVisible();
    await expect(page.getByText('Version Drift', { exact: true })).toBeVisible();

    // 3. Pillar I: Measure Governance & CQL Authority
    await nav.getByRole('link', { name: /Measures/ }).click();
    await expect(page).toHaveURL(/\/admin\/clinical\/measures$/);
    await expect(page.getByRole('heading', { name: /Measure Governance & CQL Authority/ })).toBeVisible();
    await expect(page.getByText('2 governed measures')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Set shadow mode' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Generate dossier' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Dry-run promotion' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Request promotion' })).toBeDisabled();
    await page.getByRole('button', { name: 'Generate dossier' }).click();
    await expect(page.getByText('Dossier 223 generated')).toBeVisible();
    await page.getByRole('button', { name: 'Dry-run promotion' }).click();
    await expect(page.getByText('Promotion dry-run completed: 0 rows')).toBeVisible();

    // 4. Pillar II: Clinical Interop (Decomposed EHR Tenants)
    await nav.getByRole('link', { name: /Interop/ }).click();
    await expect(page).toHaveURL(/\/admin\/platform\/interop$/);
    await expect(page.getByRole('heading', { name: /Clinical Interoperability & External Feeds/ })).toBeVisible();
    await expect(page.getByText('Epic Sandbox Smoke').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run diagnostics' })).toBeVisible();

    // 5. Pillar II: Warehouse & Async ETL Tier-2 Blast-Radius Guard
    await nav.getByRole('link', { name: /Warehouse/ }).click();
    await expect(page).toHaveURL(/\/admin\/platform\/warehouse$/);
    await expect(page.getByRole('heading', { name: /Data Warehouse & Async ETL Pipelines/ })).toBeVisible();
    await page.getByRole('button', { name: 'Run Full Pipeline' }).click();
    await expect(page.getByText('Tier 2 · Safety-Critical Action')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Queue Async Job' })).toBeDisabled();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // 6. Pillar III: Runtime & Workers
    await nav.getByRole('link', { name: /Runtime/ }).click();
    await expect(page).toHaveURL(/\/admin\/ops\/runtime$/);
    await expect(page.getByRole('heading', { name: /Runtime Services, Sidecars & BullMQ Workers/ })).toBeVisible();
    await expect(page.getByText('HAPI CQL Engine')).toBeVisible();

    // 7. Pillar III: Alerting & Webhook Dispatch (Tier-1 Guard)
    await nav.getByRole('link', { name: /Alerts/ }).click();
    await expect(page).toHaveURL(/\/admin\/ops\/alerts$/);
    await page.getByRole('button', { name: 'Dispatch EHR sync alert' }).click();
    await expect(page.getByText('Tier 1 · Operational Impact')).toBeVisible();
    await page.getByRole('button', { name: 'Dispatch Alert' }).click();
    await expect(page.getByText('sent / sent / 3 issues')).toBeVisible();

    // 8. Pillar III: Forensic HIPAA Audit Explorer
    await nav.getByRole('link', { name: /Audit Log/ }).click();
    await expect(page).toHaveURL(/\/admin\/ops\/audit$/);
    await expect(page.getByRole('heading', { name: /Immutable HIPAA Audit Explorer/ })).toBeVisible();

    await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
    await expect(page.getByRole('heading', { name: '404' })).toHaveCount(0);
    expect(unhandledApiRequests).toEqual([]);
    expect(runtimeErrors).toEqual([]);
  });
});
