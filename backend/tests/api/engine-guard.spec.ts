import { test, expect } from '@playwright/test';
import { dataOf, errorOf, firstPresetId, productBySlug, waitForJob } from '../helpers/api';

interface JobResponse {
  id: string;
  status: string;
  resultUrl: string | null;
  errorMessage: string | null;
}

interface AnalyticsSummary {
  totals: { tryOns: number; completed: number; liveSessions: number; seeded: number };
  avgDurationSeconds: number | null;
}

test.describe('diffusion endpoint engine guard', () => {
  test('rejects a product routed to another engine', async ({ request }) => {
    const glasses = await productBySlug<{ id: string }>(request, 'gold-rim-aviator-sunglasses');
    const presetId = await firstPresetId(request);

    const response = await request.post('/api/v1/try-on', {
      multipart: {
        personSource: 'preset',
        presetModelId: presetId,
        garmentSource: 'catalog',
        productId: glasses.id,
      },
    });

    // FASHN has no category for eyewear. Handing it over would not error —
    // it would return a plausible, wrong image.
    const message = await errorOf(response, 400);
    expect(message).toContain('browser');
  });

  test('still accepts a garment', async ({ request }) => {
    const tee = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');
    const presetId = await firstPresetId(request);

    const response = await request.post('/api/v1/try-on', {
      multipart: {
        personSource: 'preset',
        presetModelId: presetId,
        garmentSource: 'catalog',
        productId: tee.id,
      },
    });

    expect(response.status()).toBe(202);
  });
});

test.describe('diffusion event emission', () => {
  test('a completed job records a started and a completed event', async ({ request }) => {
    const before = await dataOf<AnalyticsSummary>(await request.get('/api/v1/analytics/summary'));

    const tee = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');
    const presetId = await firstPresetId(request);

    const created = await dataOf<JobResponse>(
      await request.post('/api/v1/try-on', {
        multipart: {
          personSource: 'preset',
          presetModelId: presetId,
          garmentSource: 'catalog',
          productId: tee.id,
        },
      }),
    );

    const finished = await waitForJob(request, created.id);
    expect(finished.status, `job failed: ${finished.errorMessage}`).toBe('completed');

    // The completed event is written after the job row updates, so poll rather
    // than reading once and racing it.
    await expect
      .poll(async () => {
        const summary = await dataOf<AnalyticsSummary>(
          await request.get('/api/v1/analytics/summary'),
        );
        return summary.totals.completed;
      })
      .toBeGreaterThan(before.totals.completed);
  });

  test('a completed job gives the dashboard an average duration', async ({ request }) => {
    const summary = await dataOf<AnalyticsSummary>(await request.get('/api/v1/analytics/summary'));

    // Other specs in this run complete jobs, so this can no longer be null.
    expect(summary.avgDurationSeconds).not.toBeNull();
    expect(summary.avgDurationSeconds!).toBeGreaterThanOrEqual(0);
  });
});
