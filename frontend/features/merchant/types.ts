// Mirrors backend/src/modules/analytics/analytics.types.ts
export interface AnalyticsTotals {
  tryOns: number;
  completed: number;
  liveSessions: number;
  seeded: number;
  /** Every event row, any type. */
  events: number;
}

export interface DailyCount {
  /** YYYY-MM-DD */
  date: string;
  count: number;
}

export interface AnalyticsSummary {
  totals: AnalyticsTotals;
  avgDurationSeconds: number | null;
  daily: DailyCount[];
}
