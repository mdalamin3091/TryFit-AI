import { defineConfig } from '@playwright/test';
// Imported explicitly rather than relying on the global: this file sits
// outside the build tsconfig's `include`, so editors resolve it as a
// standalone file with no ambient node types.
import process from 'node:process';

/**
 * Playwright is the single test runner for both projects — API tests here,
 * browser tests in ../frontend. No browser is launched by this config: the
 * `request` fixture talks to Express directly, and the unit project imports
 * plain functions.
 *
 * The dev server is started with TRYON_PROVIDER=mock so no test ever spends
 * ~25s on real inference or burns Space quota. dotenv does not override
 * variables already present in process.env, so this wins over backend/.env.
 */
const PORT = process.env['PORT'] ?? '5000';
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  // One worker: every spec shares one database, and the analytics counters are
  // global. Running files in parallel let one spec's completed jobs move the
  // totals another spec was asserting a delta on. The whole suite is ~2s, so
  // serialising costs nothing and removes the entire class of flake.
  workers: 1,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : [['list']],

  use: {
    baseURL: BASE_URL,
    extraHTTPHeaders: { Accept: 'application/json' },
    trace: 'on-first-retry',
  },

  projects: [
    {
      // Pure functions — no server, no database. Runs in milliseconds.
      name: 'unit',
      testDir: './tests/unit',
    },
    {
      // Hits the running Express app.
      name: 'api',
      testDir: './tests/api',
    },
  ],

  webServer: {
    // `serve:test`, not `dev`: ts-node-dev --respawn forks a child that
    // outlives Playwright's shutdown, leaving an orphan on the port. The next
    // run then reuses that orphan — with whatever provider it was started on —
    // instead of the mock server configured here.
    command: 'npm run serve:test',
    url: `${BASE_URL}/api/v1/health`,
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      TRYON_PROVIDER: 'mock',
      // Tests create jobs in a loop; the demo-day ceiling would 429 them.
      TRYON_RATE_LIMIT_PER_HOUR: '1000',
    },
  },
});
