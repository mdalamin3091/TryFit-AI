import { test, expect } from '@playwright/test';

/** The mock provider settles in about a second, but the poll interval is
 *  1500ms — so the ceiling has to clear a couple of polls, not one. */
const RESULT_TIMEOUT = 30_000;

test.describe('fitting room page', () => {
  test('requires both a person and a garment before it will generate', async ({ page }) => {
    await page.goto('/try-on');

    const generate = page.getByRole('button', { name: 'See it on me' });
    await expect(generate).toBeDisabled();

    // Person only — still not enough.
    await page.getByRole('button', { name: 'Model 01' }).click();
    await expect(generate).toBeDisabled();

    // Catalog garments are buttons labelled with the product name.
    await page.getByRole('button', { name: 'Logo Crew Tee' }).click();
    await expect(generate).toBeEnabled();
  });

  test('generates a result from a preset and a catalog garment', async ({ page }) => {
    await page.goto('/try-on');

    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'Logo Crew Tee' }).click();
    await page.getByRole('button', { name: 'See it on me' }).click();

    await expect(page.getByRole('link', { name: 'Save image' })).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });
  });
});
