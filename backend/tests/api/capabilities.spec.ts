import { test, expect } from '@playwright/test';
import { dataOf, productBySlug } from '../helpers/api';

interface ModeCapability {
  supported: boolean;
  enabled: boolean;
  engine: string | null;
}

interface ProductWithCapabilities {
  id: string;
  slug: string;
  tryOnCategory: string;
  overlayAssetUrl: string | null;
  overlayAnchor: string | null;
  capabilities: { photo: ModeCapability; live: ModeCapability };
}

test.describe('product capabilities', () => {
  test('a garment supports photo try-on but not live', async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(request, 'oversized-graphic-tee');

    expect(product.capabilities.photo).toEqual({
      supported: true,
      enabled: true,
      engine: 'fashn_vton',
    });
    expect(product.capabilities.live).toEqual({
      supported: false,
      enabled: false,
      engine: null,
    });
  });

  test('eyewear supports both modes on the overlay engine', async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );

    expect(product.capabilities.photo.engine).toBe('face_overlay');
    expect(product.capabilities.live.engine).toBe('face_overlay');
    expect(product.overlayAnchor).toBe('eyes');
  });

  test('eyewear exposes an overlay asset that is actually served', async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );

    expect(product.overlayAssetUrl).not.toBeNull();
    const asset = await request.get(product.overlayAssetUrl!);
    expect(asset.status()).toBe(200);
    expect(asset.headers()['content-type']).toContain('image/png');
  });

  test('enabled is never true where supported is false', async ({ request }) => {
    const products = await dataOf<ProductWithCapabilities[]>(await request.get('/api/v1/products'));

    // The intersection rule, asserted across the whole catalog: a merchant
    // cannot switch on something the platform has no engine for.
    for (const product of products) {
      for (const mode of ['photo', 'live'] as const) {
        const capability = product.capabilities[mode];
        if (!capability.supported) {
          expect(capability.enabled, `${product.slug} ${mode}`).toBe(false);
          expect(capability.engine, `${product.slug} ${mode}`).toBeNull();
        }
      }
    }
  });

  test('the list and detail endpoints agree on capabilities', async ({ request }) => {
    const products = await dataOf<ProductWithCapabilities[]>(await request.get('/api/v1/products'));
    const fromList = products.find((p) => p.slug === 'gold-rim-aviator-sunglasses')!;
    const fromDetail = await productBySlug<ProductWithCapabilities>(request, fromList.slug);

    // The grid and the PDP render from these; a divergence would show as a
    // button that appears on one surface and not the other.
    expect(fromDetail.capabilities).toEqual(fromList.capabilities);
  });
});
