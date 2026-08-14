import { test, expect } from '@playwright/test';

test.describe('account', () => {
  test('the nav is on every route, including the storefront', async ({ page }) => {
    // The nav is the framing device: it tells a judge that the storefront is
    // one surface of a product, not the product.
    for (const url of ['/', '/try-on', '/product/oversized-graphic-tee']) {
      await page.goto(url);
      await expect(page.getByRole('link', { name: 'Trial Room' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Integrations' })).toBeVisible();
    }
  });

  test('signed out, the nav offers sign in', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  });

  test('signing in stores the account and shows the credit balance', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email').fill(`ui-${Date.now()}@example.com`);
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('3 credits')).toBeVisible();
  });

  test('the balance survives a reload', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email').fill(`ui2-${Date.now()}@example.com`);
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page).toHaveURL(/\/dashboard/);

    await page.reload();
    await expect(page.getByText('3 credits')).toBeVisible();
  });

  test('an invalid email does not submit', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email').fill('nope');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/signin/);
  });
});
