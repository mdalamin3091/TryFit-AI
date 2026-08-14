import { test, expect } from '@playwright/test';

const API = 'http://localhost:5000';

async function signIn(page: import('@playwright/test').Page, request: import('@playwright/test').APIRequestContext) {
  const user = await request
    .post(`${API}/api/v1/users/sign-in`, { data: { email: `i-${Date.now()}-${Math.random()}@e.com` } })
    .then((r) => r.json())
    .then((b: { data: { id: string } }) => b.data);
  await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
  return user;
}

test.describe('integrations', () => {
  test('offers all four paths', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    for (const name of ['Shopify', 'WooCommerce', 'Custom website', 'REST API']) {
      await expect(page.getByRole('heading', { name })).toBeVisible();
    }
  });

  test('states that the merchant keeps their catalog', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    // This sentence is the entire B2B argument.
    await expect(page.getByText(/your products stay in your store/i).first()).toBeVisible();
  });

  test('connecting a store reveals an API key', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    await expect(page.getByText(/tf_live_/)).toHaveCount(0);

    await page.getByRole('button', { name: 'Connect Shopify' }).click();
    await expect(page.getByText(/^tf_live_[a-f0-9]{16}$/)).toBeVisible();
    await expect(page.getByText(/connected/i).first()).toBeVisible();
  });

  test('a connected store unlocks the store dashboard link', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    await expect(page.getByRole('link', { name: /store dashboard/i })).toHaveCount(0);

    await page.getByRole('button', { name: 'Connect Shopify' }).click();
    await expect(page.getByRole('link', { name: /store dashboard/i })).toBeVisible();
  });

  test('the custom-site card shows a copyable script tag', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    await expect(page.getByText(/cdn\.tryfit\.ai\/widget\.js/)).toBeVisible();
  });

  test('the API card says what is and is not real', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    // The other three cards are labelled configuration previews. This one
    // documents a live endpoint with an auth header nothing verifies yet, so it
    // needs its own, accurate caveat rather than none.
    await expect(
      page.getByText(/API-key verification is not part of this build/i),
    ).toBeVisible();
  });
});
