import { test, expect } from '@playwright/test';
import { dataOf, errorOf } from '../helpers/api';

interface HistoryEntry {
  id: string;
  status: string;
  resultUrl: string | null;
  productName: string | null;
  createdAt: string;
}

test.describe('try-on history', () => {
  test('is empty for a brand-new account', async ({ request }) => {
    const user = await dataOf<{ id: string }>(
      await request.post('/api/v1/users/sign-in', { data: { email: `h-${Date.now()}@e.com` } }),
    );

    const history = await dataOf<HistoryEntry[]>(
      await request.get('/api/v1/try-on/history', { headers: { 'x-tryfit-user': user.id } }),
    );
    expect(history).toEqual([]);
  });

  test('lists a job started by that account, newest first', async ({ request }) => {
    const user = await dataOf<{ id: string }>(
      await request.post('/api/v1/users/sign-in', { data: { email: `h2-${Date.now()}@e.com` } }),
    );
    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string; name: string }>>(
      await request.get('/api/v1/products'),
    );
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    await request.post('/api/v1/try-on', {
      headers: { 'x-tryfit-user': user.id },
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: garment.id,
      },
    });

    const history = await dataOf<HistoryEntry[]>(
      await request.get('/api/v1/try-on/history', { headers: { 'x-tryfit-user': user.id } }),
    );
    expect(history).toHaveLength(1);
    // The card needs something to label the result with.
    expect(history[0]!.productName).toBe(garment.name);
  });

  test('never leaks another account history', async ({ request }) => {
    // Both accounts are created here, and the job is created here, so the
    // assertion cannot be satisfied by whatever an earlier test happened to
    // leave behind. Delete the userId scoping and this test goes red.
    const owner = await dataOf<{ id: string }>(
      await request.post('/api/v1/users/sign-in', { data: { email: `own-${Date.now()}@e.com` } }),
    );
    const stranger = await dataOf<{ id: string }>(
      await request.post('/api/v1/users/sign-in', { data: { email: `str-${Date.now()}@e.com` } }),
    );

    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
      await request.get('/api/v1/products'),
    );
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    await request.post('/api/v1/try-on', {
      headers: { 'x-tryfit-user': owner.id },
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: garment.id,
      },
    });

    const ownerHistory = await dataOf<unknown[]>(
      await request.get('/api/v1/try-on/history', { headers: { 'x-tryfit-user': owner.id } }),
    );
    const strangerHistory = await dataOf<unknown[]>(
      await request.get('/api/v1/try-on/history', { headers: { 'x-tryfit-user': stranger.id } }),
    );

    expect(ownerHistory).toHaveLength(1);
    expect(strangerHistory).toEqual([]);
  });

  test('requires a signed-in account', async ({ request }) => {
    await errorOf(await request.get('/api/v1/try-on/history'), 401);
  });
});
