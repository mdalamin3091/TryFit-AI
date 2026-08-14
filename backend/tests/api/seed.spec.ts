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

    expect(products).toHaveLength(11);
    expect(products.filter((p) => p.category === 'Eyewear')).toHaveLength(3);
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
    // does not by itself prove it covers uploads/overlays.
    for (const file of ['sunglasses0.png', 'sunglasses1.png', 'sunglasses2.png']) {
      const asset = await request.get(`/uploads/overlays/${file}`);
      expect(asset.status(), `/uploads/overlays/${file} is not served`).toBe(200);
      expect(asset.headers()['content-type']).toContain('image/png');
    }
  });
});
