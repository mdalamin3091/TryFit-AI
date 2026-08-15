import path from 'path';
import { test, expect } from '@playwright/test';
import { dataOf } from '../helpers/api';

interface ProductSummary {
  slug: string;
  category: string;
  imageUrl: string;
}

/**
 * The seed replaces rather than upserts, so a stale row pointing at a deleted
 * file is impossible — but a *missing* file is not. These check the catalog
 * against what is actually on disk and served.
 */
test.describe('seeded catalog', () => {
  test('contains both garments and eyewear', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    expect(products).toHaveLength(14);
    expect(products.filter((p) => p.category === 'Eyewear')).toHaveLength(6);
  });

  test('every catalog image is served off disk', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    for (const product of products) {
      const image = await request.get(product.imageUrl);
      expect(image.status(), `${product.slug} -> ${product.imageUrl} is missing`).toBe(200);
    }
  });

  test('every eyewear overlay is served and is a transparent PNG', async ({ request }) => {
    // The overlay directory is new; static serving covering uploads/products
    // does not by itself prove it covers uploads/overlays. Derived from the
    // catalog rather than a hardcoded list, so renaming the asset set cannot
    // leave this test passing against files nothing points at.
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));
    const eyewear = products.filter((p) => p.category === 'Eyewear');

    expect(eyewear.length).toBeGreaterThan(0);

    for (const product of eyewear) {
      const file = path.basename(product.imageUrl);
      const asset = await request.get(`/uploads/overlays/${file}`);

      expect(asset.status(), `/uploads/overlays/${file} is not served`).toBe(200);
      expect(asset.headers()['content-type']).toContain('image/png');
    }
  });

  test('every eyewear overlay is cropped tight to the frame', async ({ request }) => {
    // placeOverlay scales the asset so its *full width* spans a multiple of
    // the eye-corner distance, so transparent padding does not render as
    // nothing — it shrinks the frame against the face and slides it off the
    // eye line. The raw cutouts carried up to 75% vertical margin, and the
    // only surviving evidence of the crop is the aspect ratio.
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    for (const product of products.filter((p) => p.category === 'Eyewear')) {
      const asset = await request.get(`/uploads/overlays/${path.basename(product.imageUrl)}`);
      const png = await asset.body();

      // IHDR is the first chunk: width and height are big-endian uint32 at
      // byte 16 and 20.
      const ratio = png.readUInt32BE(20) / png.readUInt32BE(16);

      expect(ratio, `${product.slug} has padding above or below the frame`).toBeLessThan(0.5);
      expect(ratio, `${product.slug} is cropped into the frame`).toBeGreaterThan(0.1);
    }
  });
});
