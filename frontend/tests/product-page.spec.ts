import { test, expect } from '@playwright/test';

const RESULT_TIMEOUT = 30_000;

test.describe('capability-driven actions', () => {
  test('a garment offers photo try-on only', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
    // Diffusion cannot run live, so the button must not exist at all — not
    // merely be disabled.
    await expect(page.getByRole('button', { name: /Try live/ })).toHaveCount(0);
  });

  test('eyewear offers both modes', async ({ page }) => {
    await page.goto('/product/gold-rim-aviator-sunglasses');

    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Try live/ })).toBeVisible();
  });

  test('the page renders name, price and description', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await expect(
      page.getByRole('heading', { name: 'Oversized Graphic Tee', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('$45')).toBeVisible();
    await expect(page.getByText(/Boxy heavyweight tee/)).toBeVisible();
  });

  test('add to bag is honest about being a stub', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Add to bag' }).click();
    await expect(page.getByText(/checkout is out of scope/i)).toBeVisible();
  });

  test('back link returns to the collection', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('link', { name: /The Collection/ }).click();
    await page.waitForURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'The Collection', level: 1 })).toBeVisible();
  });
});

test.describe('photo try-on from the product page', () => {
  test('generates a result and offers it for download', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Try on with a photo' }).click();
    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'See it on me' }).click();

    await expect(page.getByText('Fitting', { exact: true })).toBeVisible();

    const save = page.getByRole('link', { name: 'Save image' });
    await expect(save).toBeVisible({ timeout: RESULT_TIMEOUT });
    expect(await save.getAttribute('href')).toContain('/uploads/results/');
  });

  test('the compare slider opens mostly on the try-on', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Try on with a photo' }).click();
    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'See it on me' }).click();
    await expect(page.getByRole('link', { name: 'Save image' })).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });

    const slider = page.getByRole('slider', { name: 'Compare your photo with the try-on' });
    await expect(slider).toHaveValue('12');
  });
});
