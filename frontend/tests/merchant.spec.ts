import { test, expect } from '@playwright/test';

const API = 'http://localhost:5000';

// These flip real switches on shared rows, so they must not race each other.
test.describe.configure({ mode: 'serial' });

test.describe('merchant dashboard', () => {
  test.afterEach(async ({ request }) => {
    // Restore every mode, so the storefront tests and the demo both start from
    // a catalog with nothing switched off.
    const products = await request
      .get(`${API}/api/v1/products`)
      .then((r) => r.json())
      .then((b: { data: Array<{ id: string }> }) => b.data);

    for (const product of products) {
      await request.patch(`${API}/api/v1/products/${product.id}/capabilities`, {
        data: { photoTryOnEnabled: true, liveTryOnEnabled: true },
      });
    }
  });

  test('renders the store heading and four stat tiles', async ({ page }) => {
    await page.goto('/merchant');

    await expect(page.getByRole('heading', { name: 'My Store', level: 1 })).toBeVisible();

    // Scoped to paragraphs: "Try-ons" is also a column header in the chart's
    // table view, and an unscoped text match hits both.
    for (const label of ['Try-ons', 'Completed', 'Live sessions', 'Avg time']) {
      await expect(page.getByRole('paragraph').filter({ hasText: new RegExp(`^${label}$`) })).toBeVisible();
    }
  });

  test('states the seeded/live split rather than hiding it', async ({ page }) => {
    await page.goto('/merchant');

    // Honesty is the point: seeded history must be labelled as such.
    await expect(page.getByText(/seeded demo events/i)).toBeVisible();
  });

  test('the chart actually draws bars', async ({ page }) => {
    await page.goto('/merchant');

    // The chart mounts only once the summary query resolves, so wait for the
    // bars rather than querying an empty figure.
    const bars = page.locator('figure .bg-brand');
    await expect(bars).toHaveCount(7);

    const heights = await bars.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().height),
    );

    // The suite once passed while the chart rendered nothing: a percentage
    // height inside a flex-1 track collapsed to zero. Every bar must have real
    // pixels, and at least one must be taller than the minimum sliver.
    expect(heights).toHaveLength(7);
    for (const height of heights) expect(height).toBeGreaterThan(0);
    expect(Math.max(...heights)).toBeGreaterThan(20);
  });

  test('the chart offers a table view so values are never colour-alone', async ({ page }) => {
    await page.goto('/merchant');

    await page.getByText('View as table').click();
    await expect(page.getByRole('columnheader', { name: 'Try-ons' })).toBeVisible();
    // Seven days, plus the header row.
    await expect(page.getByRole('row')).toHaveCount(8);
  });

  test('lists every product with a category', async ({ page }) => {
    await page.goto('/merchant');

    await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
    await expect(page.getByText('Oversized Graphic Tee')).toBeVisible();
    await expect(page.getByText('Gold-Rim Aviator Sunglasses')).toBeVisible();
  });

  test('live is disabled for clothing and explains why', async ({ page }) => {
    await page.goto('/merchant');

    const liveToggle = page.getByRole('button', {
      name: 'live try-on for Oversized Graphic Tee',
    });

    await expect(liveToggle).toBeDisabled();
    await expect(liveToggle).toHaveAttribute('title', /diffusion cannot run at 30fps/i);
  });

  test('live is enabled for eyewear', async ({ page }) => {
    await page.goto('/merchant');

    await expect(
      page.getByRole('button', { name: 'live try-on for Gold-Rim Aviator Sunglasses' }),
    ).toBeEnabled();
  });

  test('turning a mode off removes its button from the product page', async ({ page }) => {
    await page.goto('/merchant');

    await page
      .getByRole('button', { name: 'live try-on for Gold-Rim Aviator Sunglasses' })
      .click();

    await page.goto('/product/gold-rim-aviator-sunglasses');

    // The whole point of the capability contract: the storefront follows the
    // merchant switch with no product-specific code in between.
    await expect(page.getByRole('button', { name: /Try live/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
  });

  test('the counter moves without a reload', async ({ page, request }) => {
    await page.goto('/merchant');

    const tile = page.getByText('Live sessions', { exact: true }).locator('..');
    const readTile = async (): Promise<number> =>
      Number((await tile.textContent())?.replace(/\D/g, '') ?? '0');

    const before = await readTile();

    await request.post(`${API}/api/v1/analytics/events`, {
      data: { mode: 'live', engine: 'face_overlay', type: 'started' },
    });

    // The summary polls on an interval, so this is the demo beat where the
    // number ticks up while a judge is watching.
    await expect.poll(readTile, { timeout: 20_000 }).toBeGreaterThan(before);
  });

  test('names the connected platform rather than presenting a separate world', async ({
    page,
    request,
  }) => {
    const user = await request
      .post('http://localhost:5000/api/v1/users/sign-in', {
        data: { email: `m-${Date.now()}@e.com` },
      })
      .then((r) => r.json())
      .then((b: { data: { id: string } }) => b.data);

    await request.patch('http://localhost:5000/api/v1/users/me/store', {
      headers: { 'x-tryfit-user': user.id },
      data: { platform: 'shopify', storeName: 'Aurora Apparel' },
    });

    await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
    await page.goto('/merchant');

    // Same account, more capability — not a second dashboard.
    await expect(page.getByText(/connected store/i)).toBeVisible();
    await expect(page.getByText('Aurora Apparel')).toBeVisible();
  });

  test('explains that this screen stands in for the platform app', async ({ page }) => {
    await page.goto('/merchant');
    await expect(page.getByText(/what the .* app's admin screen shows/i)).toBeVisible();
  });
});
