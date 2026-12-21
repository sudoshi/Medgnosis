// =============================================================================
// Medgnosis Web — E2E: AI-Augmented EBM SuperNote & FHIR EHR Submission
// Proves:
//   1. Legacy SOAP Note button & form are removed from Patient Cockpit
//   2. Clinician navigates to AI-Augmented SuperNote, triggers Layer 4 verified
//      AI augmentation (HL7 AIAST), curates EBM actions, attests, and submits
//      via FHIR R4 without raw FHIR JSON cluttering the clinical UI.
// =============================================================================

import { test, expect } from '@playwright/test';
import {
  mockProtectedRouteSmokeApis,
  seedAuthenticatedSession,
} from './support/api-mocks.js';

test.describe('AI-Augmented SuperNote & SOAP Removal', () => {
  test('removes SOAP Note button from Patient Cockpit and completes AI SuperNote FHIR submission', async ({ page }) => {
    const unhandledApiRequests: string[] = [];
    await seedAuthenticatedSession(page);
    await mockProtectedRouteSmokeApis(page, unhandledApiRequests);

    // 1. Open Patient Cockpit and verify legacy "Note" button is gone & "AI SuperNote" is present
    await page.goto('/patients/123');
    await expect(page.getByRole('link', { name: /AI SuperNote/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('link', { name: /^Note$/ })).toHaveCount(0);

    // 2. Navigate directly to AI-Augmented SuperNote
    await page.getByRole('link', { name: /AI SuperNote/i }).first().click();
    await expect(page).toHaveURL(/\/patients\/123\/supernote$/);
    await expect(page.getByRole('heading', { name: /AI-Augmented SuperNote/i })).toBeVisible();

    // 3. Expand FDA §3060 Criterion 4 Evidence Basis & verify ZERO raw FHIR JSON in clinician UI
    await page.getByRole('button', { name: /Basis & Evidence Proof/i }).first().click();
    await expect(page.getByText(/FDA §3060 Criterion 4/i).first()).toBeVisible();
    await expect(page.locator('body')).not.toContainText('"resourceType"');

    // 4. Trigger on-demand AI Augmentation (MedGemma + Layer 4 Verified + HL7 AIAST)
    await page.getByRole('button', { name: /Augment with AI/i }).click();
    await expect(page.getByText(/AI-Augmented · HL7 AIAST/i)).toBeVisible({ timeout: 10_000 });

    // Capture Dark Obsidian visual proof if requested
    if (process.env.SUPERNOTE_SCREENSHOT_DIR) {
      await page.setViewportSize({ width: 1440, height: 1100 });
      await page.screenshot({
        path: `${process.env.SUPERNOTE_SCREENSHOT_DIR}/supernote-dark.png`,
        fullPage: true,
      });
    }

    // 5. Submit button must remain disabled until clinician checks explicit attestation
    const submitBtn = page.getByRole('button', { name: /Attest & Submit to EHR via FHIR/i });
    await expect(submitBtn).toBeDisabled();

    // 6. Confirm clinician attestation and submit via FHIR R4
    await page.getByRole('checkbox', { name: /independently reviewed/i }).check();
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    // 7. Verify FHIR Delivery Receipt appears (LOINC 51847-2, DocumentReference ID, Export FHIR)
    await expect(page.getByText(/FHIR Submission Receipts/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Committed to FHIR R4 Repo/i)).toBeVisible();
    await expect(page.getByText(/supernote-doc-11111111/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Export FHIR/i })).toBeVisible();

    if (process.env.SUPERNOTE_SCREENSHOT_DIR) {
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-theme', 'light');
        document.documentElement.classList.remove('dark');
      });
      await page.waitForTimeout(150);
      await page.screenshot({
        path: `${process.env.SUPERNOTE_SCREENSHOT_DIR}/supernote-light-receipt.png`,
        fullPage: true,
      });
    }

    expect(unhandledApiRequests).toEqual([]);
  });
});
