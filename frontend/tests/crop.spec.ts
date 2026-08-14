import { test, expect } from '@playwright/test';

// A 4:3 red PNG, big enough that a crop provably changes its dimensions.
const WIDE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAMgAAACWCAYAAACb3McZAAAAaklEQVR42u3QMQEAAAjAILV/51nBzwci0CmXBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD4LrAAB6QABm0mE4wAAAABJRU5ErkJggg==';

test.describe('photo crop', () => {
  test('an uploaded photo opens the cropper before it is accepted', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();

    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    // Badly framed photos are the largest cause of poor diffusion output, and
    // the user finds out ~25s later. The crop happens before that.
    await expect(page.getByRole('dialog', { name: /crop/i })).toBeVisible();
  });

  test('cancelling leaves no photo selected', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('generate')).toHaveText('Choose your photo');
  });

  test('confirming a crop accepts the photo and closes the cropper', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    await page.getByRole('button', { name: 'Use this photo' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // The dropzone now shows a preview, so the step reads as done.
    await expect(page.getByRole('button', { name: 'Remove' })).toBeVisible();
  });

  test('a phone-camera-sized photo is capped, not shipped as an oversized PNG', async ({
    page,
  }) => {
    // A Pixel photo (~3072x4080) cropped at zoom 1 used to size the canvas to
    // the raw crop rect and encode an uncapped PNG — 15-20MB, past multer's
    // 8MB limit, for a file the pre-crop MAX_BYTES check had already accepted.
    // Generated in-page rather than committed as a fixture: a real 3072x4080
    // source is far too big to check into git, but a synthetic one built on
    // the page's own canvas is free and exercises the exact same code path.
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();

    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 3072;
      canvas.height = 4080;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#a83232';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#3268a8';
      ctx.fillRect(0, 0, canvas.width / 2, canvas.height / 2);

      const blob: Blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.9),
      );
      const file = new File([blob], 'phone-photo.jpg', { type: 'image/jpeg' });

      const dt = new DataTransfer();
      dt.items.add(file);
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await expect(page.getByRole('dialog', { name: /crop/i })).toBeVisible();
    const confirm = page.getByRole('button', { name: 'Use this photo' });
    await expect(confirm).toBeEnabled();
    await confirm.click();

    const preview = page.locator('img[alt="Selected"]');
    await expect(preview).toBeVisible();

    // This is the fix, asserted directly: without the 1536px cap, the long
    // edge here would be the raw crop rect's, well north of 3000px.
    const { longEdge, byteSize } = await preview.evaluate(async (el) => {
      const img = el as HTMLImageElement;
      const blob = await fetch(img.src).then((r) => r.blob());
      return {
        longEdge: Math.max(img.naturalWidth, img.naturalHeight),
        byteSize: blob.size,
      };
    });

    expect(longEdge).toBeLessThanOrEqual(1536);
    // Comfortably under multer's 8MB limit — not just barely squeaking by.
    expect(byteSize).toBeLessThan(2 * 1024 * 1024);
  });

  test('the cropper is usable at phone width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    const confirm = page.getByRole('button', { name: 'Use this photo' });
    await expect(confirm).toBeVisible();
    const box = await confirm.boundingBox();
    // Thumb-sized, and inside the viewport rather than under the fold.
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  });
});
