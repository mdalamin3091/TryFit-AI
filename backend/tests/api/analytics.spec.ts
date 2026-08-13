import { test, expect, type APIRequestContext } from '@playwright/test';
import { dataOf, errorOf } from '../helpers/api';

interface AnalyticsSummary {
  totals: {
    tryOns: number;
    completed: number;
    liveSessions: number;
    seeded: number;
    events: number;
  };
  avgDurationSeconds: number | null;
  daily: Array<{ date: string; count: number }>;
}

function summaryOf(request: APIRequestContext): Promise<AnalyticsSummary> {
  return request
    .get('/api/v1/analytics/summary')
    .then((response) => dataOf<AnalyticsSummary>(response));
}

// Each counter test reads a before and an after around one write, so they must
// not race each other writing events of the same mode.
test.describe.configure({ mode: 'serial' });

test.describe('analytics summary', () => {
  test('reports the seeded history', async ({ request }) => {
    const summary = await summaryOf(request);

    expect(summary.totals.seeded).toBeGreaterThan(0);
    expect(summary.totals.tryOns).toBeGreaterThan(0);
    // 4 in 5 seeded attempts complete, so completed must trail started.
    expect(summary.totals.completed).toBeLessThan(summary.totals.tryOns);
  });

  test('events is a true row count, not a sum of two types', async ({ request }) => {
    const summary = await summaryOf(request);

    // The dashboard derives "live use" as events - seeded. Deriving the total
    // from tryOns + completed instead would omit failures and report a
    // nonsense split — which it did, before this field existed.
    expect(summary.totals.events).toBeGreaterThanOrEqual(
      summary.totals.tryOns + summary.totals.completed,
    );
    expect(summary.totals.events).toBeGreaterThanOrEqual(summary.totals.seeded);
  });

  test('daily always covers exactly seven days, oldest first', async ({ request }) => {
    const summary = await summaryOf(request);

    expect(summary.daily).toHaveLength(7);
    const dates = summary.daily.map((d) => d.date);
    expect(dates).toEqual([...dates].sort());
    for (const date of dates) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test('a live event increments only the live counters', async ({ request }) => {
    const before = await summaryOf(request);

    const created = await request.post('/api/v1/analytics/events', {
      data: { mode: 'live', engine: 'face_overlay', type: 'started' },
    });
    expect(created.status()).toBe(201);

    const after = await summaryOf(request);

    expect(after.totals.liveSessions).toBe(before.totals.liveSessions + 1);
    expect(after.totals.tryOns).toBe(before.totals.tryOns + 1);
    // A `started` event is not a completion.
    expect(after.totals.completed).toBe(before.totals.completed);
    // And a live event is never counted as seeded history.
    expect(after.totals.seeded).toBe(before.totals.seeded);
  });

  test('a photo event does not touch the live counter', async ({ request }) => {
    const before = await summaryOf(request);

    await request.post('/api/v1/analytics/events', {
      data: { mode: 'photo', engine: 'face_overlay', type: 'started' },
    });

    const after = await summaryOf(request);
    expect(after.totals.liveSessions).toBe(before.totals.liveSessions);
    expect(after.totals.tryOns).toBe(before.totals.tryOns + 1);
  });

  test('an unknown mode is rejected', async ({ request }) => {
    const response = await request.post('/api/v1/analytics/events', {
      data: { mode: 'hologram', engine: 'face_overlay', type: 'started' },
    });
    await errorOf(response, 400);
  });

  test('an unknown engine is rejected', async ({ request }) => {
    const response = await request.post('/api/v1/analytics/events', {
      data: { mode: 'live', engine: 'telepathy', type: 'started' },
    });
    await errorOf(response, 400);
  });

  test('a malformed productId is rejected rather than silently dropped', async ({ request }) => {
    const response = await request.post('/api/v1/analytics/events', {
      data: { productId: 'not-a-uuid', mode: 'live', engine: 'face_overlay', type: 'started' },
    });
    await errorOf(response, 400);
  });
});
