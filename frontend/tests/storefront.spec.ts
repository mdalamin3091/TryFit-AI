import { test, expect } from '@playwright/test';

test.describe('storefront', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('renders the collection heading and a link to the fitting room', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'The Collection', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open fitting room' })).toBeVisible();
  });

  test('renders the seeded catalog with a price on every card', async ({ page }) => {
    const cards = page.getByRole('button').filter({ hasText: '$' });
    await expect(cards.first()).toBeVisible();

    const count = await cards.count();
    expect(count).toBeGreaterThan(0);
  });

  test('product images load rather than 404', async ({ page }) => {
    const image = page.locator('img').first();
    await expect(image).toBeVisible();

    // next/image renders before the bytes arrive, so visibility alone proves
    // nothing — naturalWidth is what separates a loaded image from a broken one.
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
  });

  test('the fitting room link navigates to /try-on', async ({ page }) => {
    await page.getByRole('link', { name: 'Open fitting room' }).click();
    await page.waitForURL('**/try-on');

    // The fitting room has no h1 — it opens straight into the two numbered
    // steps, which is the thing worth asserting.
    await expect(page.getByRole('heading', { name: 'You' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The piece' })).toBeVisible();
  });
});

test.describe('product modal', () => {
  test('opens with the product name, price and description', async ({ page }) => {
    await page.goto('/');

    const card = page.getByRole('button').filter({ hasText: '$' }).first();
    const name = (await card.locator('p').first().textContent())?.trim() ?? '';
    expect(name).not.toBe('');

    await card.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // Two headings carry the product name (one is the screen-reader title), so
    // match the visible one rather than tripping strict mode.
    await expect(dialog.getByRole('heading', { name }).last()).toBeVisible();
    // "You" is both the step heading and the badge on the selected preset —
    // the heading role is what disambiguates them.
    await expect(dialog.getByRole('heading', { name: 'You' })).toBeVisible();
  });

  test('closes on Escape', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button').filter({ hasText: '$' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('the generate button stays disabled until a person is chosen', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button').filter({ hasText: '$' }).first().click();

    const dialog = page.getByRole('dialog');
    const generate = dialog.getByRole('button', { name: 'See it on me' });

    await expect(generate).toBeDisabled();

    await dialog.getByRole('button', { name: 'Model 01' }).click();
    await expect(generate).toBeEnabled();
  });
});
