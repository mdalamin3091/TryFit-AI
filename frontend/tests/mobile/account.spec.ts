import { test, expect } from '@playwright/test';

/**
 * Runs only under the `mobile` project (Pixel 7, 412x915). Android over
 * ngrok is the live-demo device, and this plan's four new routes — /signin,
 * /dashboard, /integrations, /pricing — had zero phone coverage before this
 * file. Four prior mobile defects in this project (a nav gone display:none,
 * a header that wrapped and ate the camera viewport, a required control
 * below the fold, an overflowing camera stage) were all caught by a
 * screenshot or a reviewer, never by a test.
 */

const API = 'http://localhost:5000';

/** Below this, a touch target is a miss risk. */
const MIN_TAP_PX = 40;

/** Same shape as tests/dashboard.spec.ts's helper: create a real user via the
 * API and seed the id the app reads out of localStorage, before the app's
 * own JS runs. */
async function signedInPage(
  page: import('@playwright/test').Page,
  request: import('@playwright/test').APIRequestContext,
) {
  const user = await request
    .post(`${API}/api/v1/users/sign-in`, {
      data: { email: `m-${Date.now()}-${Math.random()}@e.com` },
    })
    .then((r) => r.json())
    .then((b: { data: { id: string; email: string } }) => b.data);
  await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
  return user;
}

async function assertNoHorizontalScroll(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page scrolls horizontally').toBeLessThanOrEqual(1);
}

test.describe('signin on a phone', () => {
  test('does not scroll sideways', async ({ page }) => {
    await page.goto('/signin');
    await expect(page.getByLabel('Email')).toBeVisible();
    await assertNoHorizontalScroll(page);
  });

  test('the email field and Continue are both visible without scrolling, and the button is tappable', async ({
    page,
  }) => {
    await page.goto('/signin');

    const email = page.getByLabel('Email');
    const submit = page.getByRole('button', { name: 'Continue' });

    // Below the fold on a phone is invisible to a judge who never scrolls a
    // demo screen — this is the same class of defect as the required control
    // that already reached review once.
    await expect(email).toBeInViewport();
    await expect(submit).toBeInViewport();

    const box = await submit.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height, 'Continue button is a comfortable tap target').toBeGreaterThanOrEqual(
      MIN_TAP_PX,
    );
  });
});

test.describe('dashboard on a phone', () => {
  test('does not scroll sideways, signed in', async ({ page, request }) => {
    await signedInPage(page, request);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoHorizontalScroll(page);
  });

  test('the credit balance is visible and the history grid does not overflow', async ({
    page,
    request,
  }) => {
    await signedInPage(page, request);
    await page.goto('/dashboard');

    // The nav's credit chip — present on every route, the same string
    // tests/dashboard.spec.ts and tests/account.spec.ts assert.
    await expect(page.getByText('3 credits')).toBeVisible();

    // A fresh account's history section: the empty-state card (dashed
    // border, "No try-ons yet", a link back to the Trial Room). Its own
    // rendered width must not exceed the viewport, and it must not carry
    // internal horizontal overflow either — a wide grid track hiding behind
    // clip would pass a document-level check while still being broken.
    const historySection = page.locator('section', {
      has: page.getByRole('heading', { name: 'History', level: 2 }),
    });
    await expect(historySection).toBeVisible();

    const viewportWidth = page.viewportSize()!.width;
    const box = await historySection.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x + box!.width, 'history section runs past the right edge').toBeLessThanOrEqual(
      viewportWidth + 1,
    );

    const internalOverflow = await historySection.evaluate(
      (el) => el.scrollWidth - el.clientWidth,
    );
    expect(internalOverflow, 'history section scrolls sideways internally').toBeLessThanOrEqual(
      1,
    );
  });
});

test.describe('integrations on a phone', () => {
  test('does not scroll sideways', async ({ page, request }) => {
    await signedInPage(page, request);
    await page.goto('/integrations');

    await expect(page.getByRole('heading', { name: 'Shopify' })).toBeVisible();
    await assertNoHorizontalScroll(page);
  });

  test('long code snippets scroll inside their own box, not the page, and Connect is tappable', async ({
    page,
    request,
  }) => {
    await signedInPage(page, request);
    await page.goto('/integrations');

    const viewportWidth = page.viewportSize()!.width;

    // The REST API card's curl example is the longest single line on the
    // page — the one most likely to widen it. Assert it actually carries
    // internal overflow (so this is testing real containment, not a snippet
    // short enough to never have been at risk) while its own box stays
    // within the viewport.
    const snippet = page.locator('pre', { hasText: 'curl' });
    await expect(snippet).toBeVisible();

    const snippetOverflow = await snippet.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(snippetOverflow, 'curl snippet has no internal overflow to contain').toBeGreaterThan(
      0,
    );

    const snippetBox = await snippet.boundingBox();
    expect(snippetBox).not.toBeNull();
    expect(
      snippetBox!.x + snippetBox!.width,
      'snippet box itself runs past the viewport edge',
    ).toBeLessThanOrEqual(viewportWidth + 1);

    await assertNoHorizontalScroll(page);

    const connect = page.getByRole('button', { name: /^Connect / }).first();
    await expect(connect).toBeVisible();
    const connectBox = await connect.boundingBox();
    expect(connectBox).not.toBeNull();
    expect(connectBox!.height, 'Connect button is a comfortable tap target').toBeGreaterThanOrEqual(
      MIN_TAP_PX,
    );
  });
});

test.describe('pricing on a phone', () => {
  test('does not scroll sideways', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.getByRole('heading', { name: 'Shoppers' })).toBeVisible();
    await assertNoHorizontalScroll(page);
  });

  test('the two columns stack instead of sitting side by side, and both headings are visible', async ({
    page,
  }) => {
    await page.goto('/pricing');

    const shoppers = page.getByRole('heading', { name: 'Shoppers', level: 2 });
    const businesses = page.getByRole('heading', { name: 'Businesses', level: 2 });
    await expect(shoppers).toBeVisible();
    await expect(businesses).toBeVisible();

    const shoppersBox = await shoppers.boundingBox();
    const businessesBox = await businesses.boundingBox();
    expect(shoppersBox).not.toBeNull();
    expect(businessesBox).not.toBeNull();

    // A two-column grid at desktop width would put "Businesses" beside
    // "Shoppers" (same y, x offset by roughly half the page). Stacked, it
    // sits below with (near) the same left edge. Assert the stacked shape
    // directly rather than merely "both are visible", which would pass
    // either layout.
    expect(
      Math.abs(businessesBox!.x - shoppersBox!.x),
      'columns are side by side, not stacked',
    ).toBeLessThanOrEqual(2);
    expect(
      businessesBox!.y,
      'Businesses heading is not below Shoppers',
    ).toBeGreaterThan(shoppersBox!.y + shoppersBox!.height);
  });
});
