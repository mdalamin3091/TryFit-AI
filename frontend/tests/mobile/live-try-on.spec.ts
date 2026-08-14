import { test, expect } from '../fixtures/camera';

const GLASSES = '/product/gold-rim-aviator-sunglasses';
const VIEWPORT_W = 412;
const VIEWPORT_H = 839;
const STAGE_TIMEOUT = 60_000;

test.describe('the judge-facing journey on a phone', () => {
  test('storefront to live try-on to capture', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');

    await page.goto('/');
    await page.getByRole('link', { name: /Gold-Rim Aviator Sunglasses/ }).tap();
    await page.waitForURL('**/product/**');

    await page.getByRole('button', { name: /Try live/ }).tap();

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    await page.getByRole('button', { name: 'Capture' }).tap({ timeout: STAGE_TIMEOUT });
  });

  test('the camera stage fits the viewport', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // Neither letterboxed into a sliver nor wider than the screen.
    await expect
      .poll(async () => (await canvas.boundingBox())?.height ?? 0, { timeout: STAGE_TIMEOUT })
      .toBeGreaterThan(VIEWPORT_H * 0.3);

    const box = await canvas.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(VIEWPORT_W);
  });

  test('requests a portrait stream on a phone', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');

    // Record what the app actually asked the camera for.
    await page.addInitScript(() => {
      const devices = navigator.mediaDevices;
      const original = devices.getUserMedia.bind(devices);
      devices.getUserMedia = (constraints) => {
        (window as unknown as { __constraints?: unknown }).__constraints = constraints;
        return original(constraints);
      };
    });

    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();
    await expect(page.locator('canvas')).toBeVisible();

    const constraints = await page.evaluate(
      () =>
        (
          window as unknown as {
            __constraints?: {
              video?: { width?: { ideal: number }; height?: { ideal: number } };
            };
          }
        ).__constraints,
    );

    // A landscape request on a phone yields a letterboxed stream with a small
    // face in the middle — the case the detector handles worst.
    expect(constraints?.video?.height?.ideal).toBeGreaterThan(
      constraints?.video?.width?.ideal ?? 0,
    );
  });

  test('capture stays thumb-sized', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();
    await expect(page.locator('canvas')).toBeVisible();

    const capture = page.getByRole('button', { name: 'Capture' });
    await expect(capture).toBeVisible({ timeout: STAGE_TIMEOUT });
    expect((await capture.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('a blocked camera explains itself on a phone too', async ({ page, fakeCamera }) => {
    await fakeCamera('denied');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();

    await expect(page.getByText(/Camera access was blocked/)).toBeVisible();
  });
});
