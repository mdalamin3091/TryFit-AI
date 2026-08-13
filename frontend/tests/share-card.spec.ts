import { test, expect } from './fixtures/camera';

const RESULT_TIMEOUT = 30_000;
const STAGE_TIMEOUT = 60_000;

/** PNG magic number — proves an encoded image, not an empty blob. */
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

async function downloadBytes(download: import('@playwright/test').Download): Promise<Buffer> {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

test.describe('share card from the diffusion engine', () => {
  test('downloads a PNG built from both frames', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Try on with a photo' }).click();
    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'See it on me' }).click();
    await expect(page.getByRole('link', { name: 'Save image' })).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('tryfit.png');

    const bytes = await downloadBytes(download);
    expect(bytes.subarray(0, 4)).toEqual(PNG_MAGIC);
    expect(bytes.byteLength).toBeGreaterThan(10_000);
  });
});

test.describe('share card from the overlay engine', () => {
  test('captures a live frame and downloads it', async ({ page, fakeCamera }) => {
    await fakeCamera('face');
    await page.goto('/product/gold-rim-aviator-sunglasses');

    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();

    const capture = page.getByRole('button', { name: 'Capture' });
    await expect(capture).toBeVisible({ timeout: STAGE_TIMEOUT });
    await capture.click();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('tryfit.png');

    const bytes = await downloadBytes(download);
    expect(bytes.subarray(0, 4)).toEqual(PNG_MAGIC);
  });

  test('the download button only appears once there is something to share', async ({
    page,
    fakeCamera,
  }) => {
    await fakeCamera('blank');
    await page.goto('/product/gold-rim-aviator-sunglasses');

    await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0);

    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();

    const capture = page.getByRole('button', { name: 'Capture' });
    await expect(capture).toBeVisible({ timeout: STAGE_TIMEOUT });
    await capture.click();

    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
  });
});
