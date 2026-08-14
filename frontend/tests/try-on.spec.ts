import { test, expect } from '@playwright/test';

/** The mock provider settles in about a second, but the poll interval is
 *  1500ms — so the ceiling has to clear a couple of polls, not one. */
const RESULT_TIMEOUT = 30_000;

test.describe('fitting room page', () => {
  test('requires both a person and a garment before it will generate', async ({ page }) => {
    await page.goto('/try-on');

    const generate = page.getByTestId('generate');
    await expect(generate).toBeDisabled();
    // The rail scrolls, so a dead disabled button is a dead end. It names what
    // is still missing instead.
    await expect(generate).toHaveText('Choose your photo');

    // Person only — still not enough.
    await page.getByRole('button', { name: 'Model 01' }).click();
    await expect(generate).toBeDisabled();
    await expect(generate).toHaveText('Choose a piece');

    // Catalog garments are buttons labelled with the product name.
    await page.getByRole('button', { name: 'Logo Crew Tee' }).click();
    await expect(generate).toBeEnabled();
    await expect(generate).toHaveText('See it on me');
  });

  test('names the garment type as the missing step, which sits below the fold', async ({
    page,
  }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'Your own', exact: true }).click();

    const generate = page.getByTestId('generate');
    await expect(generate).toHaveText('Add a garment photo');

    await page.setInputFiles('input[type="file"]', {
      name: 'garment.png',
      mimeType: 'image/png',
      // 1x1 PNG — the file only has to satisfy the client-side type check.
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    });

    // Category is required and easy to walk past — this is the case the label
    // exists for.
    await expect(generate).toHaveText('Pick a garment type');
    await page.getByRole('button', { name: 'Tops', exact: true }).click();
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
