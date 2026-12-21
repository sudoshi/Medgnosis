// =============================================================================
// Medgnosis × Aetheris — Tier 2 Patient Organ-Synthesis Cockpit E2E Tests
// Verifies Patient Telemetry Strip, Hover-Morphing 2x2 Organ Workbench,
// Flowsheet Table toggle, What-If Simulator, MedGemma Synthesis, Ask Abby
// slide-over, and clinician-first EHR To-Do Drawer (zero raw JSON guarantee).
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  mockProtectedRouteSmokeApis,
  providerAuthTokens,
  providerUser,
  seedAuthenticatedSession,
} from './support/api-mocks.js';

test.describe('Tier 2 Patient Organ-Synthesis Cockpit', () => {
  test('supports hover-morph organ labs, flowsheet toggle, What-If simulation, MedGemma synthesis, and zero-JSON EHR To-Do commit', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    await seedAuthenticatedSession(page, providerUser, providerAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandledApiRequests);

    await page.goto('/patients/123');

    // Persistent Patient Telemetry Strip
    await expect(page.getByRole('heading', { name: 'Launch, Ehr' })).toBeVisible();
    await expect(page.getByText('LEV 96')).toBeVisible();
    await expect(page.getByText('CKM Stage 3')).toBeVisible();
    await expect(page.getByText(/Layer 4 Verified/i)).toBeVisible();

    // Always-on hover Vitals telemetry popover
    await page.getByText(/Hover 4Y Vitals/i).hover();
    await expect(page.getByText(/Longitudinal Vitals Telemetry/i)).toBeVisible();

    // Trigger on-demand MedGemma Layer 4 verified synthesis
    await page.getByRole('button', { name: /MedGemma Synth/i }).click();
    const synthCard = page.getByLabel('MedGemma Verified Clinical Synthesis');
    await expect(synthCard).toBeVisible();
    await expect(synthCard).toContainText('Layer 4 Verified · MedGemma');

    // Navigate to Unlisted & Safety (pt-deob) and stage unlisted condition
    await page.getByRole('button', { name: /Unlisted & Safety/i }).click();
    await expect(page.getByText(/CKD Stage 3a/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Accept & Stage/i }).first().click();

    // Navigate to Organ Labs (pt-labs) and test zero-click hover morphing
    await page.getByRole('button', { name: /Organ Labs/i }).click();
    const renalCard = page.locator('[data-organ-panel="renal"]');
    await expect(renalCard).toBeVisible();
    await renalCard.hover();
    await expect(renalCard).toHaveAttribute('data-morphed', 'true');
    await expect(renalCard.getByText('Z-SCORE OVERLAY')).toBeVisible();

    // Toggle legacy Flowsheet Table View (zero-loss preservation)
    await page.getByRole('tab', { name: /Flowsheet Table View/i }).click();
    await expect(page.getByRole('tab', { name: /Flowsheet Table View/i })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: /2×2 Organ Workbench/i }).click();

    // Navigate to What-If Simulator (pt-simulator) and run live simulation
    await page.getByRole('button', { name: /What-If Sim/i }).click();
    await page.getByRole('button', { name: /Select All/i }).click();
    await expect(page.getByText(/ARR −4\.8%/i)).toBeVisible();

    // Open Clinical To-Do Drawer via 'S' hotkey & verify ZERO raw FHIR JSON
    await page.keyboard.press('s');
    const drawer = page.getByLabel('Clinical To-Do and EHR Staging Drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('Saved in Medgnosis · not sent to EHR');
    await expect(drawer).not.toContainText('Host EHR Connected');

    const drawerText = await drawer.innerText();
    expect(drawerText).not.toContain('"resourceType"');
    expect(drawerText).not.toContain('"Condition"');
    expect(drawerText).not.toContain('"ServiceRequest"');

    // Save staged actions (Medgnosis only; nothing is sent to the EHR)
    await drawer.getByRole('button', { name: /Save .* Actions to Medgnosis/i }).click();
    await expect(drawer.getByText(/Saved 1 problem-list addition/i)).toBeVisible();
    await expect(drawer.getByText(/Not sent to the EHR/i)).toBeVisible();

    // Close drawer via Esc, then verify the single global Abby AI top-bar button opens the slide-over
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);

    const abbyTriggers = page.getByRole('button', { name: /Open Abby AI Assistant|Ask Abby AI/i });
    await expect(abbyTriggers).toHaveCount(1);
    await abbyTriggers.click();
    await expect(page.getByLabel('Ask Abby AI Clinical Co-Pilot')).toBeVisible();
    await page.keyboard.press('Escape');

    expect(unhandledApiRequests).toEqual([]);
  });
});
