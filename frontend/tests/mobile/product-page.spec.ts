import { test, expect } from '@playwright/test';

/** Below this, a touch target is a miss risk. */
const MIN_TAP_PX = 44;
/** Pixel 7 viewport height, from playwright.config.ts. */
const VIEWPORT_H = 839;

test.describe('product page on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/product/gold-rim-aviator-sunglasses');
  });

  test('does not scroll sideways', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'page scrolls horizontally').toBeLessThanOrEqual(1);
  });

  test('both try-on buttons are visible without scrolling', async ({ page }) => {
    const live = page.getByRole('button', { name: /Try live/ });
    const photo = page.getByRole('button', { name: 'Try on with a photo' });

    // Pinned to the bottom on mobile: a judge must not have to scroll past a
    // tall product image to reach the feature being demoed.
    for (const button of [live, photo]) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y, 'action sits below the fold').toBeLessThan(VIEWPORT_H);
      expect(box!.height).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }
  });

  test('the action bar does not cover the last control', async ({ page }) => {
    const addToBag = page.getByRole('button', { name: 'Add to bag' });

    // scrollIntoViewIfNeeded rather than a manual scrollTo: it waits for the
    // scroll to settle, so the box below is measured against a stable layout.
    await addToBag.scrollIntoViewIfNeeded();
    await expect(addToBag).toBeVisible();

    const bar = await page.getByRole('button', { name: /Try live/ }).boundingBox();
    const bag = await addToBag.boundingBox();

    // The reserved bottom padding is what keeps these from overlapping.
    expect(bag!.y + bag!.height, 'Add to bag is hidden under the fixed bar').toBeLessThanOrEqual(
      bar!.y + 1,
    );
  });

  test('the product image leaves room for the rest of the page', async ({ page }) => {
    const image = page.locator('img').first();
    const box = await image.boundingBox();

    // A full-bleed square image on a 412px phone eats the whole viewport.
    expect(box!.height).toBeLessThan(VIEWPORT_H);
  });

  test('a garment still offers only one mode', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Try live/ })).toHaveCount(0);
  });
});
