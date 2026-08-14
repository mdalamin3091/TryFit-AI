import { test, expect } from '@playwright/test';

test.describe('pricing', () => {
  test('shows both sides of the business', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.getByRole('heading', { name: /shoppers/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /businesses/i })).toBeVisible();
  });

  test('is honest that payments are not wired up', async ({ page }) => {
    await page.goto('/pricing');
    await page.getByRole('button', { name: /choose plus/i }).click();
    await expect(page.getByText(/not wired up for this demo/i)).toBeVisible();
  });
});
