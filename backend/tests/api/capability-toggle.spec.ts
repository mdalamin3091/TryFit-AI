import { test, expect } from '@playwright/test';
import { dataOf, errorOf, productBySlug } from '../helpers/api';

interface ProductWithCapabilities {
  id: string;
  slug: string;
  capabilities: {
    photo: { supported: boolean; enabled: boolean; engine: string | null };
    live: { supported: boolean; enabled: boolean; engine: string | null };
  };
}

// These mutate shared rows, so they must not race each other or the capability
// tests reading the same products.
test.describe.configure({ mode: 'serial' });

test.describe('merchant capability toggles', () => {
  let glassesId: string;

  test.beforeAll(async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );
    glassesId = product.id;
  });

  test.afterEach(async ({ request }) => {
    // Leave the catalog as the seed left it — later tests and the demo both
    // assume every mode is on.
    await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
      data: { photoTryOnEnabled: true, liveTryOnEnabled: true },
    });
  });

  test('turning a supported mode off flips enabled but not supported', async ({ request }) => {
    const updated = await dataOf<ProductWithCapabilities>(
      await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
        data: { liveTryOnEnabled: false },
      }),
    );

    expect(updated.capabilities.live.supported).toBe(true);
    expect(updated.capabilities.live.enabled).toBe(false);
    // Photo is untouched: a partial patch must not reset the other switch.
    expect(updated.capabilities.photo.enabled).toBe(true);
  });

  test('the change is visible on the next read', async ({ request }) => {
    await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
      data: { liveTryOnEnabled: false },
    });

    const reread = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );
    expect(reread.capabilities.live.enabled).toBe(false);
  });

  test('enabling an unsupported mode stores the switch but stays disabled', async ({ request }) => {
    const tee = await productBySlug<ProductWithCapabilities>(request, 'oversized-graphic-tee');

    const updated = await dataOf<ProductWithCapabilities>(
      await request.patch(`/api/v1/products/${tee.id}/capabilities`, {
        data: { liveTryOnEnabled: true },
      }),
    );

    // Support is read-only: it comes from the registry, so no merchant action
    // can conjure an engine that does not exist.
    expect(updated.capabilities.live.supported).toBe(false);
    expect(updated.capabilities.live.enabled).toBe(false);
  });

  test('an empty body is rejected', async ({ request }) => {
    const response = await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
      data: {},
    });
    await errorOf(response, 400);
  });

  test('an unknown product returns 404', async ({ request }) => {
    const response = await request.patch(
      '/api/v1/products/00000000-0000-4000-8000-000000000000/capabilities',
      { data: { photoTryOnEnabled: false } },
    );
    await errorOf(response, 404);
  });
});
