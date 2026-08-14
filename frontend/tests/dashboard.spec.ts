import { test, expect } from '@playwright/test';

const API = 'http://localhost:5000';

async function signedInPage(page: import('@playwright/test').Page, request: import('@playwright/test').APIRequestContext) {
  const user = await request
    .post(`${API}/api/v1/users/sign-in`, { data: { email: `d-${Date.now()}-${Math.random()}@e.com` } })
    .then((r) => r.json())
    .then((b: { data: { id: string; email: string } }) => b.data);
  await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
  return user;
}

test.describe('dashboard', () => {
  test('shows the account, the plan and the balance on one screen', async ({ page, request }) => {
    const user = await signedInPage(page, request);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(user.email ?? '', { exact: false })).toBeVisible();
    await expect(page.getByText('Free', { exact: false })).toBeVisible();
    await expect(page.getByText('3 credits')).toBeVisible();
  });

  test('an empty history says so and points at the Trial Room', async ({ page, request }) => {
    await signedInPage(page, request);
    await page.goto('/dashboard');

    await expect(page.getByText(/no try-ons yet/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /trial room/i }).first()).toBeVisible();
  });

  test('signed out, it sends you to sign in rather than rendering an empty shell', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/signin/);
  });

  test('a stale account id sends you to sign in, not to a blank page', async ({ page }) => {
    // Re-seeding gives demo@tryfit.ai a new uuid while the phone still holds
    // the old one. Before this, /dashboard rendered nothing at all.
    await page.addInitScript(() =>
      localStorage.setItem('tryfit.userId', '00000000-0000-4000-8000-000000000000'),
    );
    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/signin/);
  });
});
