import { test, expect } from '@playwright/test';
import { dataOf, errorOf, productBySlug } from '../helpers/api';

interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  price: string;
  category: string;
  imageUrl: string;
}

interface ProductDetail extends ProductSummary {
  description: string;
}

test.describe('products', () => {
  test('lists the seeded catalog', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    expect(products.length).toBeGreaterThan(0);
    for (const product of products) {
      expect(product.slug).not.toBe('');
      expect(product.imageUrl.startsWith('/uploads/')).toBe(true);
    }
  });

  test('price is serialised as a string so decimal precision survives JSON', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    for (const product of products) {
      expect(typeof product.price, `${product.slug} price is not a string`).toBe('string');
    }
  });

  test('imageUrl carries the real file extension', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    // The catalog is deliberately mixed (.png/.jpeg/.webp/.jpg). Code that
    // assumes .png breaks on more than half the rows.
    for (const product of products) {
      expect(product.imageUrl, `${product.slug} has no extension`).toMatch(
        /\.(png|jpe?g|webp)$/i,
      );
    }
  });

  test('a product image is actually served off disk', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));
    const first = products[0]!;

    const image = await request.get(first.imageUrl);
    expect(image.status(), `${first.imageUrl} is not being served`).toBe(200);
    expect(image.headers()['content-type']).toContain('image/');
  });

  test('fetches a single product by slug', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));
    const target = products[0]!;

    const detail = await productBySlug<ProductDetail>(request, target.slug);

    expect(detail.id).toBe(target.id);
    expect(detail.description.length).toBeGreaterThan(0);
  });

  test('an unknown slug returns 404', async ({ request }) => {
    const response = await request.get('/api/v1/products/no-such-garment');
    const message = await errorOf(response, 404);
    expect(message).toContain('not found');
  });
});

test.describe('preset models', () => {
  test('lists the seeded presets in sort order', async ({ request }) => {
    const presets = await dataOf<Array<{ id: string; label: string; imageUrl: string }>>(
      await request.get('/api/v1/preset-models'),
    );

    expect(presets.length).toBeGreaterThan(0);
    expect(presets.map((p) => p.label)).toEqual([...presets.map((p) => p.label)].sort());
  });
});
