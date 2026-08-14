import type { TryOnEngine, TryOnEventType, TryOnMode } from '../../generated/client';

export interface TryOnEventInput {
  productId?: string | undefined;
  mode: TryOnMode;
  engine: TryOnEngine;
  type: TryOnEventType;
}

export interface AnalyticsTotals {
  /** Events of type 'started', both modes, both engines. */
  tryOns: number;
  /** Events of type 'completed'. */
  completed: number;
  /** Events with mode 'live' and type 'started'. */
  liveSessions: number;
  /** Events with seeded: true, any type. */
  seeded: number;
  /**
   * Every event row, any type. The dashboard subtracts `seeded` from this to
   * state the demo-history/live split — `tryOns + completed` cannot serve as
   * the total, because it silently omits failures.
   */
  events: number;
}

export interface DailyCount {
  /** YYYY-MM-DD */
  date: string;
  count: number;
}

export interface AnalyticsSummary {
  totals: AnalyticsTotals;
  /** Mean createdAt -> completedAt over completed diffusion jobs. Null when none. */
  avgDurationSeconds: number | null;
  /** 'started' events per calendar day, oldest first, always 7 entries. */
  daily: DailyCount[];
}
