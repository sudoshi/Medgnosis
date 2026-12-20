// =============================================================================
// Medgnosis × Abby 2.0 (Glance-Architecture) E2E Tests
// Verifies global accessibility across Clinician & Admin workspaces, live screen
// context awareness, SSE streaming, Markdown rendering, slash commands, follow-ups,
// Tasks/Memory, and Admin AI Setup.
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  adminAuthTokens,
  adminUser,
  mockProtectedRouteSmokeApis,
  seedAuthenticatedSession,
} from './support/api-mocks.js';

test.describe('Abby 2.0 Full Context-Aware Assistant', () => {
  test('opens globally via hotkey G across Patient Cockpit and Admin Panel with live context, SSE streaming, and follow-up chips', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    await seedAuthenticatedSession(page, adminUser, adminAuthTokens);
    await mockProtectedRouteSmokeApis(page, unhandledApiRequests);

    // 1. Open on Patient Cockpit
    await page.goto('/patients/123');
    await expect(page.getByRole('heading', { name: 'Launch, Ehr' })).toBeVisible();

    await page.keyboard.press('g');
    const drawer = page.getByLabel('Ask Abby AI Clinical Co-Pilot');
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('Patient · Launch, Ehr');
    await expect(drawer).toContainText('Admin Aware');
    await expect(drawer).toContainText('Gemini · gemini-2.5-flash');

    // Verify slash command autocomplete
    const box = drawer.getByPlaceholder(/Ask Abby about/i);
    await box.fill('/hea');
    await expect(drawer.getByText('/health')).toBeVisible();

    // Send a prompt and verify SSE streamed Markdown + follow-up chips
    await box.fill('Summarize active hazards and open organ labs');
    await drawer.getByRole('button', { name: 'Send message to Abby' }).click();
    await expect(drawer.getByText('Context-Aware Abby Synthesis')).toBeVisible();
    await expect(drawer.getByRole('button', { name: 'Open Organ Labs' })).toBeVisible();

    // Switch to Tasks & Memory view and add a task
    await drawer.getByRole('button', { name: /Tasks \(/i }).click();
    await drawer.getByPlaceholder(/Add follow-up task/i).fill('Verify SGLT2i coverage');
    await drawer.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(drawer.getByText('Verify SGLT2i coverage')).toBeVisible();

    // Switch to AI Setup view (Gemini 2.5 Flash/Pro + Ollama + Clinical Core)
    await drawer.getByRole('button', { name: /AI Setup/i }).click();
    await expect(drawer.getByText(/Abby AI Engine Configuration/i)).toBeVisible();
    await expect(drawer.getByPlaceholder('AIzaSy…')).toBeVisible();

    // Close drawer via Esc and navigate to Admin Console — verify live context switches to Admin
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /Admin Console · Command Center/ })).toBeVisible();
    await page.getByRole('button', { name: 'Open Abby AI Assistant' }).click();
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('Admin Console · Command');

    expect(unhandledApiRequests).toEqual([]);
  });
});
