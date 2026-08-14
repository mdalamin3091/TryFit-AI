import { test, expect } from '@playwright/test';
import { dataOf, errorOf } from '../helpers/api';

interface UserResponse {
  id: string;
  email: string;
  name: string | null;
  credits: number;
  plan: string;
  storePlatform: string | null;
  storeName: string | null;
  apiKey: string | null;
}

test.describe('user account', () => {
  test('signing in with a new email creates an account with 3 credits', async ({ request }) => {
    const email = `new-${Date.now()}@example.com`;
    const response = await request.post('/api/v1/users/sign-in', { data: { email } });
    expect(response.status()).toBe(200);

    const user = await dataOf<UserResponse>(response);
    expect(user.email).toBe(email);
    expect(user.credits).toBe(3);
    expect(user.plan).toBe('free');
    // A plain consumer has connected nothing.
    expect(user.storePlatform).toBeNull();
  });

  test('signing in again returns the same account, not a duplicate', async ({ request }) => {
    const email = `repeat-${Date.now()}@example.com`;
    const first = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );
    const second = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );

    // No passwords: signing in and signing up are the same action.
    expect(second.id).toBe(first.id);
  });

  test('a malformed email is rejected', async ({ request }) => {
    const response = await request.post('/api/v1/users/sign-in', { data: { email: 'nope' } });
    await errorOf(response, 400);
  });

  test('me returns the account named by the header', async ({ request }) => {
    const email = `me-${Date.now()}@example.com`;
    const created = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );

    const me = await dataOf<UserResponse>(
      await request.get('/api/v1/users/me', { headers: { 'x-tryfit-user': created.id } }),
    );
    expect(me.id).toBe(created.id);
  });

  test('me without a header is a 401, not a crash', async ({ request }) => {
    const response = await request.get('/api/v1/users/me');
    await errorOf(response, 401);
  });

  test('connecting a store mints an API key and records the platform', async ({ request }) => {
    const email = `store-${Date.now()}@example.com`;
    const user = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );
    expect(user.apiKey).toBeNull();

    const connected = await dataOf<UserResponse>(
      await request.patch('/api/v1/users/me/store', {
        headers: { 'x-tryfit-user': user.id },
        data: { platform: 'shopify', storeName: 'My Store' },
      }),
    );

    expect(connected.storePlatform).toBe('shopify');
    expect(connected.storeName).toBe('My Store');
    // Generated for real so the integrations page has something to copy. It is
    // never validated — nothing in the MVP authenticates with it.
    // randomBytes(8).toString('hex') — 16 hex characters.
    expect(connected.apiKey).toMatch(/^tf_live_[a-f0-9]{16}$/);
  });

  test('an unknown platform is rejected', async ({ request }) => {
    const user = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email: `bad-${Date.now()}@example.com` } }),
    );
    const response = await request.patch('/api/v1/users/me/store', {
      headers: { 'x-tryfit-user': user.id },
      data: { platform: 'geocities', storeName: 'x' },
    });
    await errorOf(response, 400);
  });

  test('the identity header survives a CORS preflight', async ({ request }) => {
    // Same-origin through the Next proxy today, but a direct browser call must
    // not fail preflight on the one header the whole app authenticates with.
    const response = await request.fetch('/api/v1/users/me', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:3000',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'x-tryfit-user',
      },
    });

    expect(response.headers()['access-control-allow-headers'] ?? '').toContain('x-tryfit-user');
  });
});
