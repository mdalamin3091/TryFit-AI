import { test, expect } from '@playwright/test';

test.describe('nav on a phone', () => {
  test('both product links are visible and tappable', async ({ page }) => {
    await page.goto('/');

    // The demo device is a phone. A nav link that is display:none here is a
    // nav link that does not exist for the audience.
    for (const name of ['Trial Room', 'Integrations']) {
      const link = page.getByRole('link', { name });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      // Comfortable thumb target.
      expect(box!.height).toBeGreaterThanOrEqual(24);
    }
  });

  test('the header stays on one row', async ({ page }) => {
    await page.goto('/');
    const header = page.locator('header').first();
    const box = await header.boundingBox();
    expect(box).not.toBeNull();
    // A two-row header eats the camera viewport on the live try-on page.
    expect(box!.height).toBeLessThan(90);
  });
});
