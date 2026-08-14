import { test, expect, type Page } from '@playwright/test';

/**
 * The guidance exists because the diffusion engine degrades quietly on a bad
 * photo — the shopper only finds out ~25s later. These assert it is in front of
 * them before they spend that, and only where it applies.
 */

async function choosePersonUpload(page: Page): Promise<void> {
  await page.goto('/try-on');
  await page.getByRole('button', { name: 'Your photo', exact: true }).click();
}

test.describe('upload guidance', () => {
  test('the person rules appear once an upload is chosen', async ({ page }) => {
    await choosePersonUpload(page);

    for (const rule of [
      'Full body in frame',
      'Facing the camera',
      'Face clearly visible',
      'Even, bright lighting',
      'Nothing covering the body',
    ]) {
      await expect(page.getByText(rule)).toBeVisible();
    }
  });

  test('the person rules stay hidden on the preset path', async ({ page }) => {
    await page.goto('/try-on');

    // Presets already satisfy every line; repeating it there is noise.
    await expect(page.getByText('Full body in frame')).toHaveCount(0);
  });

  test('the garment rules appear once a garment upload is chosen', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your own', exact: true }).click();

    for (const rule of [
      'The whole garment visible',
      'Shot from the front',
      'One garment per image',
    ]) {
      await expect(page.getByText(rule)).toBeVisible();
    }
  });

  test('the category control offers all three garment kinds', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your own', exact: true }).click();

    for (const label of ['Tops', 'Bottoms', 'One-piece']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible();
    }
  });

  test('outfit try-on is named as what comes next', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your own', exact: true }).click();

    // One garment per fitting is a latency decision, not an oversight. Saying
    // so turns a limitation into a roadmap line.
    await expect(page.getByText(/Top and bottom together, in one fitting/i)).toBeVisible();
  });

  test('the product page carries the same person rules', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');
    await page.getByRole('button', { name: 'Try on with a photo' }).click();
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();

    // Both surfaces must read as the same product.
    await expect(page.getByText('Full body in frame')).toBeVisible();
    await expect(page.getByText('Nothing covering the body')).toBeVisible();
  });

  test('the guidance never pushes the generate button off the rail', async ({ page }) => {
    await choosePersonUpload(page);

    const cta = page.getByTestId('generate');
    await expect(cta).toBeVisible();
    // The rail's action bar is sticky; guidance must not cover it.
    const box = await cta.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(20);
  });
});
