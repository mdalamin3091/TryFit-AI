import { test, expect } from '@playwright/test';

const API = 'http://localhost:5000';

test.describe('paywall', () => {
  test('an account at zero credits sees the upgrade prompt, not a silent failure', async ({
    page,
    request,
  }) => {
    const email = `pw-${Date.now()}@example.com`;
    const user = await request
      .post(`${API}/api/v1/users/sign-in`, { data: { email } })
      .then((r) => r.json())
      .then((b: { data: { id: string } }) => b.data);

    // Spend the free credits through the API so the UI starts at zero.
    const presets = await request
      .get(`${API}/api/v1/preset-models`)
      .then((r) => r.json())
      .then((b: { data: Array<{ id: string }> }) => b.data);
    const products = await request
      .get(`${API}/api/v1/products`)
      .then((r) => r.json())
      .then((b: { data: Array<{ id: string; tryOnCategory: string }> }) => b.data);
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    for (let i = 0; i < 3; i += 1) {
      await request.post(`${API}/api/v1/try-on`, {
        headers: { 'x-tryfit-user': user.id },
        multipart: {
          personSource: 'preset',
          presetModelId: presets[0]!.id,
          garmentSource: 'catalog',
          productId: garment.id,
        },
      });
    }

    await page.addInitScript(
      (id) => localStorage.setItem('tryfit.userId', id),
      user.id,
    );
    await page.goto('/try-on');

    await expect(page.getByText('0 credits')).toBeVisible();

    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'Logo Crew Tee' }).click();
    await page.getByTestId('generate').click();

    await expect(page.getByRole('dialog', { name: /out of credits/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /see plans/i })).toBeVisible();
  });

  test('the meter drops after a generation', async ({ page, request }) => {
    const email = `pw2-${Date.now()}@example.com`;
    const user = await request
      .post(`${API}/api/v1/users/sign-in`, { data: { email } })
      .then((r) => r.json())
      .then((b: { data: { id: string } }) => b.data);

    await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
    await page.goto('/try-on');
    await expect(page.getByText('3 credits')).toBeVisible();

    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'Logo Crew Tee' }).click();
    await page.getByTestId('generate').click();

    await expect(page.getByText('2 credits')).toBeVisible({ timeout: 30_000 });
  });
});
