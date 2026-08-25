import { test, expect } from '@playwright/test';

// A 4:3 red PNG, big enough that a crop provably changes its dimensions.
const WIDE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAMgAAACWCAYAAACb3McZAAAAaklEQVR42u3QMQEAAAjAILV/51nBzwci0CmXBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD4LrAAB6QABm0mE4wAAAABJRU5ErkJggg==';

/**
 * Builds a real-sized photo on the page's own canvas and drops it on the nth
 * file input. The server rejects anything under a 512px short edge, so a
 * committed thumbnail fixture cannot exercise the path all the way through —
 * and a genuinely large source is too big to check into git.
 */
async function putFile(
  page: import('@playwright/test').Page,
  index: number,
  width: number,
  height: number,
  color: string,
): Promise<void> {
  await page.evaluate(
    async ({ index, width, height, color }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(width * 0.2, height * 0.2, width * 0.6, height * 0.6);

      const blob: Blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.9),
      );
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));

      const input = document.querySelectorAll('input[type="file"]')[index] as HTMLInputElement;
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    { index, width, height, color },
  );
}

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

  test('the image inside the cropper actually loads', async ({ page }) => {
    // The regression this guards is not cosmetic. useObjectUrl used to create
    // the blob URL in a useMemo and revoke it in an effect cleanup; StrictMode's
    // dev mount → cleanup → mount cycle revoked it while the memo kept handing
    // out the same dead string. react-easy-crop only fires onCropComplete once
    // the image loads, so "Use this photo" stayed disabled forever and no crop
    // could be confirmed at all — in dev, which is where the product is demoed.
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    const image = page.locator('img.reactEasyCrop_Image');
    await expect(image).toBeAttached();
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);

    await expect(page.getByRole('button', { name: 'Use this photo' })).toBeEnabled();
  });

  test('a garment upload is croppable too', async ({ page }) => {
    // Half the uploads in a real session are the garment, and an uncropped
    // phone photo hands the engine the room around the tee as part of the tee.
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your own', exact: true }).click();

    await page.setInputFiles('input[type="file"]', {
      name: 'garment.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    await expect(page.getByRole('dialog', { name: /crop/i })).toBeVisible();
    // Garments open square, because flat-lays are.
    await expect(page.getByRole('button', { name: '1:1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.getByRole('button', { name: 'Use this photo' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('img[alt="Selected"]')).toBeVisible();
  });

  test('the ratio buttons reframe the crop', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your own', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'garment.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    await page.getByRole('button', { name: '4:3' }).click();
    await page.getByRole('button', { name: 'Use this photo' }).click();

    const preview = page.locator('img[alt="Selected"]');
    await expect(preview).toBeVisible();
    const ratio = await preview.evaluate(async (el) => {
      const img = el as HTMLImageElement;
      if (!img.naturalWidth) await img.decode();
      return img.naturalWidth / img.naturalHeight;
    });
    // The chosen ratio is what the engine receives, not the source's.
    expect(ratio).toBeGreaterThan(1.2);
    expect(ratio).toBeLessThan(1.45);
  });

  test('recrop reframes the original photo rather than the previous crop', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });
    await page.getByRole('button', { name: 'Use this photo' }).click();

    // Recropping a crop would compound the JPEG re-encode and make widening the
    // frame impossible, so the original is what reopens.
    await page.getByRole('button', { name: 'Recrop' }).click();
    const image = page.locator('img.reactEasyCrop_Image');
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBe(200);

    await page.getByRole('button', { name: '4:3' }).click();
    await page.getByRole('button', { name: 'Use this photo' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a cropped photo and a cropped garment generate a result', async ({ page }) => {
    await page.goto('/try-on');

    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await putFile(page, 0, 1200, 1600, '#8a6f4b');
    await page.getByRole('button', { name: 'Use this photo' }).click();

    // Both sections now show an upload dropzone, so the garment's input is the
    // second one on the page.
    await page.getByRole('button', { name: 'Your own', exact: true }).click();
    await putFile(page, 1, 1400, 1400, '#3c5a7a');
    await page.getByRole('button', { name: 'Use this photo' }).click();
    await page.getByRole('button', { name: 'Tops', exact: true }).click();

    const generate = page.getByTestId('generate');
    await expect(generate).toBeEnabled();
    await generate.click();

    // Both halves of the upload path, end to end: crop → multipart POST → poll.
    await expect(page.getByRole('link', { name: 'Save image' })).toBeVisible({ timeout: 30_000 });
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
