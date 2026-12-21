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

    // 3. Pillar I: Quality Measures Library & Regulatory Exports (no disambiguation utility)
    await nav.getByRole('link', { name: /Measures/ }).click();
    await expect(page).toHaveURL(/\/admin\/clinical\/measures$/);
    await expect(page.getByRole('heading', { name: /Quality Measures Library & Regulatory Exports/ })).toBeVisible();
    await expect(page.getByText('CMS122v12')).toBeVisible();
    await expect(page.getByText('CMS125v12')).toBeVisible();
    await expect(page.getByText('HTN-01')).toBeVisible();
    await expect(page.getByText('Semantic Drift')).toHaveCount(0);
    await page.getByRole('button', { name: 'Spec' }).first().click();
    await expect(page.getByText('Clinical Population Criteria')).toBeVisible();
    await page.getByRole('button', { name: 'Close inspector' }).click();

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
    await expect(page.getByText('Aetheris GPU Sidecar', { exact: true })).toBeVisible();
    await expect(page.getByText('HAPI CQL Engine')).toHaveCount(0);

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

  test('verifies zero horizontal overflow, top bar toggle-left/pills-right alignment, and bounded vertical scroll across all 15 admin pages', async ({ page }) => {
    const runtimeErrors = collectRuntimeErrors(page);
    const unhandledApiRequests: string[] = [];

    await page.setViewportSize({ width: 1440, height: 900 });
    await seedAuthenticatedSession(page, standardAdminUser, standardAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);

    const screenshotDir = process.env.CAPTURE_ADMIN_SCREENSHOTS;
    const routes: Array<{ slug: string; path: string }> = [
      { slug: '01-command', path: '/admin' },
      { slug: '02-terminologies', path: '/admin/clinical/terminologies' },
      { slug: '03-measures', path: '/admin/clinical/measures' },
      { slug: '04-knowledge', path: '/admin/clinical/knowledge' },
      { slug: '05-identity', path: '/admin/clinical/identity' },
      { slug: '06-ai-cds', path: '/admin/clinical/ai-cds' },
      { slug: '07-warehouse', path: '/admin/platform/warehouse' },
      { slug: '08-interop', path: '/admin/platform/interop' },
      { slug: '09-search-omop', path: '/admin/platform/search-omop' },
      { slug: '10-access', path: '/admin/platform/access' },
      { slug: '11-runtime', path: '/admin/ops/runtime' },
      { slug: '12-conformance', path: '/admin/ops/conformance' },
      { slug: '13-alerts', path: '/admin/ops/alerts' },
      { slug: '14-audit', path: '/admin/ops/audit' },
      { slug: '15-release', path: '/admin/ops/release' },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('group', { name: 'Admin Persona Lens' })).toBeVisible();

      // Verify left-justified persona toggle and far-right alert pills in top bar
      const toggleBox = await page.getByRole('group', { name: 'Admin Persona Lens' }).boundingBox();
      const prodBox = await page.getByText('PRODUCTION', { exact: true }).boundingBox();
      expect(toggleBox, `${r.slug}: toggle visible`).not.toBeNull();
      expect(prodBox, `${r.slug}: PRODUCTION pill visible`).not.toBeNull();
      expect(toggleBox!.x, `${r.slug}: persona toggle should be left-justified`).toBeLessThan(320);
      expect(prodBox!.x, `${r.slug}: alert pills should be to the right of persona toggle`).toBeGreaterThan(toggleBox!.x + toggleBox!.width);
      expect(prodBox!.x + prodBox!.width, `${r.slug}: alert pills should be far-right aligned`).toBeGreaterThan(1340);

      // Verify zero horizontal overflow and disciplined vertical height
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const main = document.getElementById('main-content');
        return {
          docScrollW: doc.scrollWidth,
          docClientW: doc.clientWidth,
          mainScrollW: main ? main.scrollWidth : 0,
          mainClientW: main ? main.clientWidth : 0,
          mainScrollH: main ? main.scrollHeight : 0,
          mainClientH: main ? main.clientHeight : 0,
        };
      });

      expect(metrics.docScrollW, `${r.slug}: document horizontal overflow`).toBeLessThanOrEqual(metrics.docClientW + 1);
      expect(metrics.mainScrollW, `${r.slug}: main canvas horizontal overflow`).toBeLessThanOrEqual(metrics.mainClientW + 1);
      // Bounded vertical scroll: every page should stay well under 1.6x viewport height
      expect(
        metrics.mainScrollH,
        `${r.slug}: excessive vertical scroll (${metrics.mainScrollH}px vs ${metrics.mainClientH}px)`,
      ).toBeLessThanOrEqual(Math.round(metrics.mainClientH * 1.6));

      if (screenshotDir) {
        await page.screenshot({ path: `${screenshotDir}/${r.slug}.png`, fullPage: false });
      }
    }

    // Also verify Daylight Ceramic light theme on Command & Measures + 1280x800 narrow laptop viewport
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/clinical/measures');
    await page.waitForLoadState('networkidle');
    const narrowMetrics = await page.evaluate(() => {
      const main = document.getElementById('main-content');
      return {
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
      };
    });
    expect(narrowMetrics.docOverflow, '1280x800 doc horizontal overflow').toBeLessThanOrEqual(1);
    expect(narrowMetrics.mainOverflow, '1280x800 main horizontal overflow').toBeLessThanOrEqual(1);

    if (screenshotDir) {
      await page.keyboard.press('l');
      await page.waitForTimeout(200);
      await page.screenshot({ path: `${screenshotDir}/16-measures-light-1280.png`, fullPage: false });
    }

    expect(unhandledApiRequests).toEqual([]);
    expect(runtimeErrors).toEqual([]);
  });

  test('Clinical Interop mutation controls post to the routes the API exposes', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const mutations: Array<{ method: string; path: string; body: unknown }> = [];

    await seedAuthenticatedSession(page, standardAdminUser, standardAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);
    // Registered after the shared mock, so these take precedence for the mutations under test.
    await page.route(/\/api\/v1\/(ehr\/admin\/tenants\/\d+\/(discover|diagnostics)|surveillance\/hl7v2\/ingest)$/, async (route) => {
      const request = route.request();
      mutations.push({
        method: request.method(),
        path: new URL(request.url()).pathname.replace(/^\/api\/v1/, ''),
        body: request.postDataJSON() as unknown,
      });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) });
    });

    await page.goto('/admin/platform/interop');
    await page.getByRole('button', { name: 'Run diagnostics' }).click();
    await expect.poll(() => mutations.map((m) => `${m.method} ${m.path}`)).toContainEqual(
      expect.stringMatching(/^POST \/ehr\/admin\/tenants\/\d+\/discover$/),
    );

    await page.goto('/admin/platform/interop?view=external-feeds');
    const sample = 'MSH|^~\\&|MONITOR|ICU|MEDGNOSIS|PHM|20261220120000||ORU^R01|1|P|2.5.1';
    await page.locator('#hl7-ingest-box').fill(sample);
    await page.getByRole('button', { name: 'Ingest HL7v2 Message' }).click();
    await expect.poll(() => mutations.find((m) => m.path === '/surveillance/hl7v2/ingest')?.body).toEqual({ message: sample });

    expect(mutations.some((m) => m.path.endsWith('/diagnostics'))).toBe(false);
    expect(unhandledApiRequests).toEqual([]);
  });

  test('EHR tenant registration posts the nested body the API parses', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const upserts: unknown[] = [];

    await seedAuthenticatedSession(page, standardAdminUser, standardAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);
    await page.route(/\/api\/v1\/ehr\/admin\/tenants$/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      upserts.push(route.request().postDataJSON() as unknown);
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) });
    });

    await page.goto('/admin/platform/interop');
    await page.getByRole('button', { name: 'Register' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Epic Sandbox', exact: true }).click();
    await page.getByRole('button', { name: 'Save Tenant' }).click();
    await expect.poll(() => upserts.length).toBe(1);
    expect(upserts[0]).toMatchObject({
      tenant: { vendor: 'epic', environment: 'sandbox', name: 'Epic Interconnect Sandbox' },
    });
    expect(upserts[0]).not.toHaveProperty('tenant.id');

    await page.getByRole('button', { name: 'Edit Tenant' }).click();
    await page.getByRole('button', { name: 'Save Tenant' }).click();
    await expect.poll(() => upserts.length).toBe(2);
    expect(upserts[1]).toHaveProperty('tenant.id');
    expect(unhandledApiRequests).toEqual([]);
  });

  test('Bulk Data cancel is guarded and posts the operator reason', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const cancels: Array<{ path: string; body: unknown }> = [];
    const activeJobId = '00000000-0000-4000-8000-000000000067';

    await seedAuthenticatedSession(page, standardAdminUser, standardAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);
    await page.route(/\/api\/v1\/ehr\/admin\/tenants\/\d+\/bulk-jobs(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            bulkJobs: [
              { id: activeJobId, exportLevel: 'system', status: 'in_progress', createdAt: '2026-12-20T12:00:00.000Z' },
              { id: '00000000-0000-4000-8000-000000000068', exportLevel: 'group', status: 'completed', createdAt: '2026-12-19T12:00:00.000Z' },
            ],
          },
        }),
      });
    });
    await page.route(/\/api\/v1\/ehr\/admin\/tenants\/\d+\/bulk-jobs\/[^/]+\/cancel$/, async (route) => {
      cancels.push({
        path: new URL(route.request().url()).pathname.replace(/^\/api\/v1/, ''),
        body: route.request().postDataJSON() as unknown,
      });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) });
    });

    await page.goto('/admin/platform/interop');
    await page.getByRole('button', { name: 'Bulk Data & Schedules' }).click();
    // Only the job the EHR is still running offers cancel.
    await expect(page.getByRole('button', { name: 'Cancel export' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Cancel export' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Cancel export' })).toBeDisabled();
    await dialog.locator('#guard-reason-input').fill('Wrong export level requested');
    await dialog.getByRole('button', { name: 'Cancel export' }).click();

    await expect.poll(() => cancels.length).toBe(1);
    expect(cancels[0]).toEqual({
      path: expect.stringMatching(new RegExp(`^/ehr/admin/tenants/\\d+/bulk-jobs/${activeJobId}/cancel$`)),
      body: { reason: 'Wrong export level requested' },
    });
    expect(unhandledApiRequests).toEqual([]);
  });

  test('Fill recommended settings applies the vendor onboarding profile', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    const profileQueries: URLSearchParams[] = [];
    const upserts: unknown[] = [];
    const smartConfigUrl = 'https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4/.well-known/smart-configuration';

    await seedAuthenticatedSession(page, standardAdminUser, standardAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);
    await page.route(/\/api\/v1\/ehr\/admin\/onboarding-profile\?/, async (route) => {
      profileQueries.push(new URL(route.request().url()).searchParams);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            profile: {
              tenant: { smartConfigUrl },
              clientRegistrations: {
                smartLaunch: {
                  authMethod: 'public_pkce',
                  launchUrl: 'https://medgnosis.example.test/api/v1/ehr/launch/{tenant_id}',
                  redirectUris: ['https://medgnosis.example.test/api/v1/ehr/launch/callback'],
                  scopesRequested: 'launch openid fhirUser patient/*.rs',
                },
                backendServices: {
                  authMethod: 'private_key_jwt',
                  jwksUrl: 'https://medgnosis.example.test/.well-known/jwks.json',
                  privateKeyRef: 'env:EHR_BACKEND_PRIVATE_JWK_JSON?kid=backend-key-1&alg=RS384',
                  scopesRequested: 'system/*.rs',
                },
              },
            },
          },
        }),
      });
    });
    await page.route(/\/api\/v1\/ehr\/admin\/tenants$/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      upserts.push(route.request().postDataJSON() as unknown);
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) });
    });

    await page.goto('/admin/platform/interop');
    await page.getByRole('button', { name: 'Register' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Fill recommended settings' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Epic Sandbox', exact: true }).click();
    await dialog.getByRole('button', { name: 'Fill recommended settings' }).click();

    await expect.poll(() => profileQueries.length).toBe(1);
    expect(profileQueries[0]?.get('vendor')).toBe('epic');
    expect(profileQueries[0]?.get('fhirBaseUrl')).toBe('https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4');

    await page.getByRole('button', { name: 'Save Tenant' }).click();
    await expect.poll(() => upserts.length).toBe(1);
    expect(upserts[0]).toMatchObject({ tenant: { vendor: 'epic', smartConfigUrl } });
    expect(unhandledApiRequests).toEqual([]);
  });

  test('Ingest run inspector shows a labelled summary, never raw JSON', async ({ page }) => {
    const unhandledApiRequests: string[] = [];

    await seedAuthenticatedSession(page, standardAdminUser, standardAdminAuthTokens);
    await mockAdminReleaseSmokeApis(page, unhandledApiRequests);
    await page.route(/\/api\/v1\/ehr\/admin\/tenants\/\d+\/ingest-runs(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            ingestRuns: [
              {
                id: '00000000-0000-4000-8000-000000000063',
                orgId: 7,
                ehrTenantId: 1,
                resourceType: 'Observation',
                mode: 'manual',
                status: 'succeeded',
                requestedSince: null,
                startedAt: '2026-12-20T12:00:00.000Z',
                finishedAt: '2026-12-20T12:05:00.000Z',
                resourcesReceived: 12,
                resourcesStaged: 12,
                resourcesUpdated: 10,
                errorCount: 0,
                errorMessage: null,
                errors: [],
                metadata: { patientRef: 'Patient/e2e-secret' },
                operationalSummary: {
                  source: 'smart-patient-context-refresh',
                  recommendedAction: 'No operator action is currently required.',
                  durationMs: 300000,
                  hasErrors: false,
                  completionRatio: 1,
                  updateRatio: 0.8333,
                  bulkJobId: null,
                  bulkOutputCount: null,
                  contextResourceTypesAttempted: ['Observation'],
                  contextResourceTypesSkipped: 0,
                  contextResourcesReceived: 12,
                  contextResourcesStaged: 12,
                  contextErrors: 0,
                  continuationPagesRemaining: 0,
                  edwResourcesHydrated: 12,
                  edwResourcesFailed: 0,
                },
                createdAt: '2026-12-20T12:00:00.000Z',
                updatedAt: '2026-12-20T12:05:00.000Z',
              },
            ],
          },
        }),
      });
    });

    await page.goto('/admin/platform/interop');
    await page.getByRole('button', { name: 'Ingest Runs' }).click();
    await page.getByRole('cell', { name: '#00000000' }).click();

    const summary = page.getByTestId('ingest-run-summary');
    await expect(summary).toBeVisible();
    await expect(summary.getByText('No operator action is currently required.')).toBeVisible();
    await expect(summary.getByText('Written to warehouse')).toBeVisible();
    await expect(summary).not.toContainText('Patient/e2e-secret');
    await expect(page.locator('pre')).toHaveCount(0);
    expect(unhandledApiRequests).toEqual([]);
  });
});
