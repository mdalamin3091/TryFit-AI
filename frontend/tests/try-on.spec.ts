import { test, expect } from '@playwright/test';

/** The mock provider settles in about a second, but the poll interval is
 *  1500ms — so the ceiling has to clear a couple of polls, not one. */
const RESULT_TIMEOUT = 30_000;

/** A 200x150 red PNG — big enough for the cropper to produce a real rectangle. */
const WIDE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAMgAAACWCAYAAACb3McZAAAAaklEQVR42u3QMQEAAAjAILV/51nBzwci0CmXBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD4LrAAB6QABm0mE4wAAAABJRU5ErkJggg==';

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
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    // Garment uploads go through the cropper too, so the file is not accepted
    // until the crop is confirmed.
    await page.getByRole('button', { name: 'Use this photo' }).click();

    // Category is required and easy to walk past — this is the case the label
    // exists for.
    await expect(generate).toHaveText('Pick a garment type');
    await page.getByRole('button', { name: 'Tops', exact: true }).click();
    await expect(generate).toBeEnabled();
  });

  test('the catalog offers only what the diffusion engine can take', async ({ page }) => {
    await page.goto('/try-on');

    // Eyewear routes to face_overlay, which renders in the browser and never
    // reaches POST /try-on. A card here could only ever fail with "is not tried
    // on with the diffusion engine" — after the shopper had picked a photo.
    await expect(page.getByRole('button', { name: 'Logo Crew Tee' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gold-Rim Aviator Sunglasses' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pixel Shades' })).toHaveCount(0);

    // And the absence is explained rather than silent.
    await expect(page.getByText('Eyewear tries on live')).toBeVisible();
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
