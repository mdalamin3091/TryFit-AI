'use client';

import type { AnalyticsSummary } from '../types';

interface StatTilesProps {
  summary: AnalyticsSummary;
}

/**
 * Four headline numbers. A stat tile is the right form when the job is a single
 * value rather than a comparison — no plot, so no hover layer either.
 */
export function StatTiles({ summary }: StatTilesProps) {
  const tiles = [
    { label: 'Try-ons', value: String(summary.totals.tryOns) },
    { label: 'Completed', value: String(summary.totals.completed) },
    { label: 'Live sessions', value: String(summary.totals.liveSessions) },
    {
      label: 'Avg time',
      value: summary.avgDurationSeconds === null ? '—' : `${summary.avgDurationSeconds}s`,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-2xl border border-border bg-surface px-6 py-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
            {tile.label}
          </p>
          {/* Values wear text ink, never a series colour. */}
          <p className="mt-3 font-mono text-3xl tabular-nums text-foreground">{tile.value}</p>
        </div>
      ))}
    </div>
  );
}
