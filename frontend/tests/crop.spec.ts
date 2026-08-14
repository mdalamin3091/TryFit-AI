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
