// =============================================================================
// Medgnosis × Aetheris — Tier 1 Panel Command Cockpit E2E Tests
// Verifies KPIs, Harm Clusters, Priority Left Rail sections, Delegation Drawer
// (zero raw JSON guarantee), Obsidian/Ceramic theme toggle (L), and rail collapse ([).
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  mockProtectedRouteSmokeApis,
  providerAuthTokens,
  providerUser,
  seedAuthenticatedSession,
} from './support/api-mocks.js';

test.describe('Tier 1 Panel Command Cockpit', () => {
  test('renders KPIs, navigates priority sections, opens clinician-first delegation drawer with zero raw JSON, and toggles theme/rail', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    await seedAuthenticatedSession(page, providerUser, providerAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandledApiRequests);

    await page.goto('/dashboard');

    // Greeting & live panel telemetry
    await expect(
      page.getByRole('heading', { name: /Good (morning|afternoon|evening), Dr\. Provider/ }),
    ).toBeVisible();
    await expect(page.getByText(/Triple Whammy/i).first()).toBeVisible();
    await expect(page.getByText('Launch, Ehr').first()).toBeVisible();

    // Provenance: sample size is shown and model estimates are labeled
    await expect(page.getByText('· 30 evaluated')).toBeVisible();
    await expect(page.getByLabel('Modeled estimate').first()).toBeVisible();

    // Navigate priority rail views
    await page.getByRole('button', { name: /Safety Hazards/i }).click();
    await expect(page.getByText(/Triple Whammy/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Chart Truth/i }).click();
    await expect(page.getByText(/CKD Stage 3a/i).first()).toBeVisible();

    // A sector without an EDW measure says so instead of showing a coverage %
    await page.getByRole('button', { name: /Care Pillars/i }).click();
    await expect(page.getByText('No measure data', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Team Delegation/i }).click();
    await expect(page.getByText(/PharmD Triple-Whammy/i).first()).toBeVisible();

    // Stage protocol & open clinician-first Delegation Drawer (S hotkey)
    await page.keyboard.press('s');
    const drawer = page.getByLabel('Care-Team To-Do and Delegation Inspector');
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('Not sent to EHR');
    await expect(drawer).not.toContainText('Host EHR Connected');

    // Enforce HFE guardrail: ZERO raw FHIR JSON payloads in clinician drawer
    const drawerText = await drawer.innerText();
    expect(drawerText).not.toContain('"resourceType"');
    expect(drawerText).not.toContain('"Bundle"');
    expect(drawerText).not.toContain('"MedicationRequest"');

    // Stage optimal bundle and dispatch
    const stageOptimal = drawer.getByRole('button', { name: /Stage Optimal Care-Team Bundle/i });
    if (await stageOptimal.isVisible()) {
      await stageOptimal.click();
    }
    await drawer.getByRole('button', { name: /Log \d+ Protocol/i }).click();
    await expect(drawer.getByText(/Saved 1 care-team task/i)).toBeVisible();
    await expect(drawer.getByText(/Medgnosis worklist \(not sent to EHR\)/i)).toBeVisible();

    // Close drawer via Esc
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);

    // Toggle Dark Obsidian <-> Daylight Ceramic via 'L' hotkey
    const initialTheme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'),
    );
    await page.keyboard.press('l');
    const toggledTheme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'),
    );
    expect(toggledTheme).not.toBe(initialTheme);

    // Collapse Left Rail via '[' hotkey
    const rail = page.getByLabel('Clinical Priority Navigation');
    const widthBefore = (await rail.boundingBox())?.width ?? 0;
    await page.keyboard.press('[');
    await page.waitForTimeout(250);
    const widthAfter = (await rail.boundingBox())?.width ?? 0;
    expect(widthAfter).toBeLessThan(widthBefore);

    expect(unhandledApiRequests).toEqual([]);
  });
});
