import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests for the Next.js app.
 *
 * Two servers, not one: every browser fetch goes to a relative /api path that
 * next.config.ts rewrites to the Express backend, so the frontend alone cannot
 * serve a single product. Playwright starts both and waits for each.
 *
 * The backend runs with TRYON_PROVIDER=mock — a real generation takes ~25s and
 * costs Space quota, neither of which belongs in a test run.
 */
const FRONTEND_URL = 'http://localhost:3000';
const BACKEND_URL = 'http://localhost:5000';

/**
 * Tests run against a production build by default.
 *
 * `next dev` compiles each route on first request, and with several workers
 * hitting cold routes at once the dev server stalls long enough that in-flight
 * proxied requests fail outright ("Failed to fetch") — a test failure that says
 * nothing about the application. A built server has no compile step, so runs
 * are both faster and honest.
 *
 * Set PW_DEV=1 to run against `next dev` instead, for iterating with --ui.
 */
const USE_DEV_SERVER = process.env.PW_DEV === '1';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? '50%' : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],

  use: {
    baseURL: FRONTEND_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      // Mobile specs assert layout that only holds at a phone viewport.
      testIgnore: /tests\/mobile\//,
    },
    {
      // Android is the live-demo device: the Mac Mini has no camera, so the
      // judge-facing journey runs on a phone through an ngrok tunnel. Pixel 7
      // is Chromium with isMobile and hasTouch, which is what that demo is.
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testMatch: /tests\/mobile\//,
    },
  ],

  webServer: [
    {
      // See backend/playwright.config.ts — `dev` leaves an orphan on the port
      // that the next run silently reuses, provider and all.
      command: 'npm run serve:test',
      cwd: '../backend',
      url: `${BACKEND_URL}/api/v1/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        TRYON_PROVIDER: 'mock',
        TRYON_RATE_LIMIT_PER_HOUR: '1000',
      },
    },
    {
      command: USE_DEV_SERVER ? 'npm run dev' : 'npm run build && npm run start',
      url: FRONTEND_URL,
      reuseExistingServer: !process.env.CI,
      // A cold `next build` dominates this; the server itself starts instantly.
      timeout: 300_000,
    },
  ],
});
