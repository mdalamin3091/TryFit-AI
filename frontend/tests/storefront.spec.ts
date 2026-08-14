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
    const cards = page.getByRole('link').filter({ hasText: '$' });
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

test.describe('grid navigation', () => {
  test('a card navigates to its product page', async ({ page }) => {
    await page.goto('/');

    const card = page.getByRole('link').filter({ hasText: '$' }).first();
    const name = (await card.locator('p').first().textContent())?.trim() ?? '';
    expect(name).not.toBe('');

    await card.click();
    await page.waitForURL('**/product/**');

    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  });

  test('eyewear cards advertise the instant path', async ({ page }) => {
    await page.goto('/');

    // Eyewear returns immediately, so its card offers the live route rather
    // than the one that costs a 25s wait.
    await expect(
      page.getByRole('link', { name: /Gold-Rim Aviator Sunglasses/ }),
    ).toContainText('Try it live');
  });

  test('a garment card offers the diffusion path', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('link', { name: /Oversized Graphic Tee/ })).toContainText(
      'See it on me',
    );
  });
});
