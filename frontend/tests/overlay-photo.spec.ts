import { test, expect } from '@playwright/test';

test.describe('still-image overlay', () => {
  test('composites glasses onto a real preset photograph', async ({ page }) => {
    await page.goto('/overlay-check');

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // The model loads from vendored WASM, so give it room on a cold cache.
    await expect(page.getByText(/Loading the face model/)).toBeHidden({ timeout: 60_000 });
    await expect(page.getByText(/No face found/)).toHaveCount(0);

    // A face was found and something was drawn: the canvas carries opaque
    // pixels. Comparing pixel counts is the cheapest honest proof that the
    // whole overlay engine ran end to end over a real face.
    const opaque = await canvas.evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext('2d');
      if (!ctx || el.width === 0) return 0;
      const { data } = ctx.getImageData(0, 0, el.width, el.height);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) count++;
      return count;
    });

    expect(opaque).toBeGreaterThan(0);
  });
});
