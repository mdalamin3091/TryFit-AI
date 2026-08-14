import { test, expect, type APIRequestContext } from '@playwright/test';
import { dataOf } from '../helpers/api';

// Credits are a per-user counter; parallel jobs for one user would race.
test.describe.configure({ mode: 'serial' });

interface UserResponse { id: string; credits: number }

async function newUser(request: APIRequestContext): Promise<UserResponse> {
  return dataOf<UserResponse>(
    await request.post('/api/v1/users/sign-in', { data: { email: `c-${Date.now()}-${Math.random()}@e.com` } }),
  );
}

async function creditsOf(request: APIRequestContext, id: string): Promise<number> {
  const user = await dataOf<UserResponse>(
    await request.get('/api/v1/users/me', { headers: { 'x-tryfit-user': id } }),
  );
  return user.credits;
}

/** A minimal valid try-on: preset person + catalog garment. */
async function startTryOn(request: APIRequestContext, userId: string) {
  const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
  const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
    await request.get('/api/v1/products'),
  );
  const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

  return request.post('/api/v1/try-on', {
    headers: { 'x-tryfit-user': userId },
    multipart: {
      personSource: 'preset',
      presetModelId: presets[0]!.id,
      garmentSource: 'catalog',
      productId: garment.id,
    },
  });
}

test.describe('credits', () => {
  test('a try-on spends exactly one credit', async ({ request }) => {
    const user = await newUser(request);
    expect(await creditsOf(request, user.id)).toBe(3);

    const response = await startTryOn(request, user.id);
    expect(response.status()).toBe(202);

    expect(await creditsOf(request, user.id)).toBe(2);
  });

  test('an anonymous try-on still works and spends nothing', async ({ request }) => {
    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
      await request.get('/api/v1/products'),
    );
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    // The reference storefront has no account behind it and must keep working.
    const response = await request.post('/api/v1/try-on', {
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: garment.id,
      },
    });
    expect(response.status()).toBe(202);
  });

  test('a user at zero credits is refused with 402', async ({ request }) => {
    const user = await newUser(request);
    for (let i = 0; i < 3; i += 1) {
      expect((await startTryOn(request, user.id)).status()).toBe(202);
    }
    expect(await creditsOf(request, user.id)).toBe(0);

    const refused = await startTryOn(request, user.id);
    // 402 Payment Required, not 403: the request is well-formed and the user is
    // known — they have simply run out of what they bought.
    expect(refused.status()).toBe(402);

    const body = (await refused.json()) as { message: string };
    expect(body.message).toMatch(/credit/i);
  });

  test('an unknown user id is refused rather than silently granted', async ({ request }) => {
    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
      await request.get('/api/v1/products'),
    );
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    const response = await request.post('/api/v1/try-on', {
      headers: { 'x-tryfit-user': '00000000-0000-0000-0000-000000000000' },
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: garment.id,
      },
    });
    expect(response.status()).toBe(401);
  });

  test('a rejected request does not cost a credit', async ({ request }) => {
    const user = await newUser(request);
    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
      await request.get('/api/v1/products'),
    );
    // Eyewear is routed to the browser engine, so the diffusion endpoint refuses it.
    const eyewear = products.find((p) => p.tryOnCategory === 'eyewear')!;

    const response = await request.post('/api/v1/try-on', {
      headers: { 'x-tryfit-user': user.id },
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: eyewear.id,
      },
    });
    expect(response.status()).toBe(400);

    // Charging for a request that never created a job is the bug this guards.
    expect(await creditsOf(request, user.id)).toBe(3);
  });

  test('concurrent requests cannot spend the same last credit twice', async ({ request }) => {
    const user = await newUser(request);
    // Spend down to exactly one.
    await startTryOn(request, user.id);
    await startTryOn(request, user.id);
    expect(await creditsOf(request, user.id)).toBe(1);

    const [a, b] = await Promise.all([
      startTryOn(request, user.id),
      startTryOn(request, user.id),
    ]);

    // Exactly one wins; the balance floors at zero rather than going negative.
    const statuses = [a.status(), b.status()].sort();
    expect(statuses).toEqual([202, 402]);
    expect(await creditsOf(request, user.id)).toBe(0);
  });
});
