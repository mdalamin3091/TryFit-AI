import { test, expect } from '@playwright/test';

/**
 * Runs only under the `mobile` project (Pixel 7). Android is the live-demo
 * device, so the judge-facing journey has to hold at a phone viewport — these
 * are the invariants that make it demoable, not a full responsive audit.
 */

/** Below this, a touch target is a miss risk. */
const MIN_TAP_PX = 40;

test.describe('storefront on a phone', () => {
  test('does not scroll sideways', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'The Collection' })).toBeVisible();

    // The single most visible mobile defect, and the easiest to regress.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'page scrolls horizontally').toBeLessThanOrEqual(1);
  });

  test('product cards stay large enough to tap', async ({ page }) => {
    await page.goto('/');

    // Cards are buttons until Task 7 turns them into links to the PDP; that
    // task updates this locator alongside the desktop specs.
    const card = page.getByRole('button').filter({ hasText: '$' }).first();
    await expect(card).toBeVisible();

    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(MIN_TAP_PX);
  });

  test('the fitting room link is reachable by tap', async ({ page }) => {
    await page.goto('/');

    const link = page.getByRole('link', { name: 'Open fitting room' });
    const box = await link.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(MIN_TAP_PX);

    await link.tap();
    await page.waitForURL('**/try-on');
  });
});
