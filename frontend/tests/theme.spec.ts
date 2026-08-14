import { test, expect, type Page } from '@playwright/test';

/**
 * Dark is the product's signature and its default. Light is a second, fully
 * specified palette — not an inversion — and the toggle, not the OS, decides.
 */

const toggle = (page: Page) =>
  page.getByRole('button', { name: 'Switch between light and dark' }).first();

test.describe('theme', () => {
  test('opens dark regardless of the operating system preference', async ({ browser }) => {
    // A judge's phone in light mode must not decide what the product looks like.
    const context = await browser.newContext({ colorScheme: 'light' });
    const page = await context.newPage();
    await page.goto('/');

    await expect(page.locator('html')).toHaveClass(/dark/);
    await context.close();
  });

  test('the toggle switches the palette both ways', async ({ page }) => {
    await page.goto('/');
    const html = page.locator('html');

    await expect(html).toHaveClass(/dark/);
    await toggle(page).click();
    await expect(html).not.toHaveClass(/dark/);
    await toggle(page).click();
    await expect(html).toHaveClass(/dark/);
  });

  test('the tokens really repaint, not just the class', async ({ page }) => {
    await page.goto('/');
    const bodyBg = () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    const dark = await bodyBg();
    await toggle(page).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    const light = await bodyBg();

    expect(light).not.toBe(dark);
    // Light must genuinely be lighter — a class that flips while the tokens sit
    // still would pass a class-only assertion.
    const luminance = (css: string): number => {
      const [r, g, b] = css.match(/\d+/g)!.map(Number) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    expect(luminance(light)).toBeGreaterThan(luminance(dark) + 100);
  });

  test('the choice survives navigation', async ({ page }) => {
    await page.goto('/');
    await toggle(page).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    await page.goto('/merchant');
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  for (const [name, url] of Object.entries({
    storefront: '/',
    'product page': '/product/gold-rim-aviator-sunglasses',
    'fitting room': '/try-on',
    merchant: '/merchant',
  })) {
    test(`the toggle is reachable on the ${name}`, async ({ page }) => {
      await page.goto(url);
      await expect(toggle(page)).toBeVisible();
    });
  }
});
