import { test, expect } from '@playwright/test';
import { dataOf, errorOf } from '../helpers/api';

test.describe('health and error envelope', () => {
  test('health check reports the server is running', async ({ request }) => {
    const response = await request.get('/api/v1/health');
    const data = await dataOf<{ timestamp: string }>(response);

    expect(response.status()).toBe(200);
    expect(Number.isNaN(Date.parse(data.timestamp))).toBe(false);
  });

  test('the server under test is using the mock provider', async ({ request }) => {
    const data = await dataOf<{ provider: string }>(await request.get('/api/v1/health'));

    // playwright.config.ts sets TRYON_PROVIDER=mock, but only on a server it
    // starts itself — `reuseExistingServer` hands the suite whatever is already
    // on the port. A dev server on `gradio` makes every try-on test time out
    // after 30s with no explanation. Fail here instead, with the fix in hand.
    expect(
      data.provider,
      'A server is already running on this port with a different provider. ' +
        'Stop it (`lsof -ti :5000 | xargs kill`) and re-run, or start it with TRYON_PROVIDER=mock.',
    ).toBe('mock');
  });

  test('an unknown route returns a 404 in the standard envelope', async ({ request }) => {
    const response = await request.get('/api/v1/does-not-exist');
    await errorOf(response, 404);
  });

  test('every success response carries the four envelope keys', async ({ request }) => {
    const response = await request.get('/api/v1/health');
    const body = (await response.json()) as Record<string, unknown>;

    // The frontend's apiFetch unwraps `.data` — a raw payload would break
    // every browser call at once, so the shape is worth asserting directly.
    expect(Object.keys(body).sort()).toEqual(['data', 'message', 'meta', 'success']);
  });
});
