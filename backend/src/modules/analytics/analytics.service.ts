import { prisma } from '../../lib/prisma';
import logger from '../../utils/logger';
import type { AnalyticsSummary, DailyCount, TryOnEventInput } from './analytics.types';

const DAILY_WINDOW_DAYS = 7;

/** YYYY-MM-DD in the server's local zone, matching how the buckets are built. */
function dayKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Analytics must never be able to fail a try-on. Every caller is
 * fire-and-forget and this swallows its own errors — a dashboard counter is
 * not worth a failed generation.
 */
const recordEvent = async (input: TryOnEventInput): Promise<void> => {
  try {
    await prisma.tryOnEvent.create({
      data: {
        productId: input.productId ?? null,
        mode: input.mode,
        engine: input.engine,
        type: input.type,
        seeded: false,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(`analytics event dropped: ${message}`);
  }
};

const getSummary = async (): Promise<AnalyticsSummary> => {
  const windowStart = new Date();
  windowStart.setHours(0, 0, 0, 0);
  windowStart.setDate(windowStart.getDate() - (DAILY_WINDOW_DAYS - 1));

  const [tryOns, completed, liveSessions, seeded, events, recent, jobs] = await Promise.all([
    prisma.tryOnEvent.count({ where: { type: 'started' } }),
    prisma.tryOnEvent.count({ where: { type: 'completed' } }),
    prisma.tryOnEvent.count({ where: { type: 'started', mode: 'live' } }),
    prisma.tryOnEvent.count({ where: { seeded: true } }),
    prisma.tryOnEvent.count(),
    prisma.tryOnEvent.findMany({
      where: { type: 'started', createdAt: { gte: windowStart } },
      select: { createdAt: true },
    }),
    prisma.tryOnJob.findMany({
      where: { status: 'completed', completedAt: { not: null } },
      select: { createdAt: true, completedAt: true },
    }),
  ]);

  // Bucket in JS rather than SQL: the window is 7 days of a demo dataset, and
  // this keeps day boundaries in one timezone instead of two.
  const buckets = new Map<string, number>();
  for (let i = 0; i < DAILY_WINDOW_DAYS; i++) {
    const d = new Date(windowStart);
    d.setDate(d.getDate() + i);
    buckets.set(dayKey(d), 0);
  }
  for (const e of recent) {
    const key = dayKey(e.createdAt);
    const current = buckets.get(key);
    if (current !== undefined) buckets.set(key, current + 1);
  }
  const daily: DailyCount[] = [...buckets].map(([date, count]) => ({ date, count }));

  const durations = jobs.map((j) => (j.completedAt!.getTime() - j.createdAt.getTime()) / 1000);
  const avgDurationSeconds =
    durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null;

  return {
    totals: { tryOns, completed, liveSessions, seeded, events },
    avgDurationSeconds,
    daily,
  };
};

export const analyticsService = { recordEvent, getSummary };
