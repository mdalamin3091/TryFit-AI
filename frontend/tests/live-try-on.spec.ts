import { test, expect } from './fixtures/camera';

const GLASSES = '/product/gold-rim-aviator-sunglasses';

/** The vendored model loads from our own origin, but a cold cache is still slow. */
const STAGE_TIMEOUT = 60_000;

test.describe('live try-on', () => {
  test('starts the camera and renders a canvas', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);

    await page.getByRole('button', { name: /Try live/ }).click();

    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByText(/Starting the camera/)).toBeHidden({ timeout: STAGE_TIMEOUT });
  });

  test('paints frames from the stream', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // The fixture stream is a solid fill, so opaque pixels at a non-zero canvas
    // size prove the render loop is actually running.
    await expect
      .poll(
        () =>
          canvas.evaluate((el: HTMLCanvasElement) => {
            const ctx = el.getContext('2d');
            if (!ctx || el.width === 0) return 0;
            return ctx.getImageData(0, 0, 1, 1).data[3] ?? 0;
          }),
        { timeout: STAGE_TIMEOUT },
      )
      .toBeGreaterThan(0);
  });

  test('tracks a real face through the camera', async ({ page, fakeCamera }) => {
    await fakeCamera('face');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    await expect(page.locator('canvas')).toBeVisible();

    // "Look at the camera" clears only once landmarks resolve, so this is the
    // live path proving detection end to end — not just that pixels moved.
    await expect(page.getByText(/Look at the camera/)).toBeHidden({ timeout: STAGE_TIMEOUT });
  });

  test('explains a blocked camera instead of failing silently', async ({ page, fakeCamera }) => {
    await fakeCamera('denied');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    await expect(page.getByText(/Camera access was blocked/)).toBeVisible();
  });

  test('explains a missing camera', async ({ page, fakeCamera }) => {
    await fakeCamera('missing');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    await expect(page.getByText(/No camera found/)).toBeVisible();
  });

  test('explains an insecure context', async ({ page, fakeCamera }) => {
    await fakeCamera('insecure');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    // The demo-day failure mode: served from a LAN IP instead of localhost.
    await expect(page.getByText(/secure context/i)).toBeVisible();
  });

  test('releases the camera when navigating away', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();

    // Read the tracks before navigation tears down the page context.
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __streams?: MediaStream[] }).__streams?.length ?? 0,
        ),
      )
      .toBeGreaterThan(0);

    await page.getByRole('link', { name: /The Collection/ }).click();
    await page.waitForURL(/\/$/);

    // A track left live keeps the browser's recording indicator lit after the
    // shopper has moved on. Client-side navigation keeps the same JS context,
    // so the streams handed out earlier are still inspectable.
    const liveTracks = await page.evaluate(() => {
      const streams = (window as unknown as { __streams?: MediaStream[] }).__streams ?? [];
      return streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length;
    });
    expect(liveTracks).toBe(0);
  });

  test('opening live mode records a live session', async ({ page, fakeCamera, request }) => {
    await fakeCamera('blank');

    const liveSessions = async (): Promise<number> => {
      const response = await request.get('http://localhost:5000/api/v1/analytics/summary');
      const body = (await response.json()) as { data: { totals: { liveSessions: number } } };
      return body.data.totals.liveSessions;
    };

    const before = await liveSessions();

    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();

    await expect.poll(liveSessions, { timeout: 15_000 }).toBeGreaterThan(before);
  });
});
