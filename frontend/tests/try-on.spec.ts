import { test, expect } from '@playwright/test';

/** The mock provider settles in about a second, but the poll interval is
 *  1500ms — so the ceiling has to clear a couple of polls, not one. */
const RESULT_TIMEOUT = 30_000;

test.describe('try-on through the product modal', () => {
  test('generates a result and offers it for download', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button').filter({ hasText: '$' }).first().click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Model 01' }).click();
    await dialog.getByRole('button', { name: 'See it on me' }).click();

    // The mirror pane switches to its fitting state while the job runs.
    await expect(dialog.getByText('Fitting', { exact: true })).toBeVisible();

    // Then the result arrives and the save affordance appears with it.
    const save = dialog.getByRole('link', { name: 'Save image' });
    await expect(save).toBeVisible({ timeout: RESULT_TIMEOUT });

    const href = await save.getAttribute('href');
    expect(href).toContain('/uploads/results/');
  });

  test('the comparison slider appears once there is a before and an after', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button').filter({ hasText: '$' }).first().click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Model 01' }).click();
    await dialog.getByRole('button', { name: 'See it on me' }).click();

    await expect(dialog.getByRole('link', { name: 'Save image' })).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });

    const slider = dialog.getByRole('slider', {
      name: 'Compare your photo with the try-on',
    });
    await expect(slider).toBeVisible();

    // Opens mostly on the try-on: the result is what the shopper waited for,
    // and the original is what dragging reveals.
    await expect(slider).toHaveValue('12');
  });

  test('the slider is keyboard operable', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button').filter({ hasText: '$' }).first().click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Model 01' }).click();
    await dialog.getByRole('button', { name: 'See it on me' }).click();
    await expect(dialog.getByRole('link', { name: 'Save image' })).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });

    const slider = dialog.getByRole('slider', {
      name: 'Compare your photo with the try-on',
    });
    await slider.focus();
    await page.keyboard.press('ArrowRight');

    await expect(slider).toHaveValue('13');
  });
});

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
