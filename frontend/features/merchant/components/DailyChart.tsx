'use client';

import type { DailyCount } from '../types';

interface DailyChartProps {
  daily: DailyCount[];
}

/** Rounded data-end on the bar, anchored to the baseline. */
const END_RADIUS = 4;

/**
 * Seven bars, one per day. A single series, so no legend — the heading names
 * it. Inline markup rather than a charting dependency: a fixed seven-point
 * series does not justify the bundle.
 */
export function DailyChart({ daily }: DailyChartProps) {
  const max = Math.max(1, ...daily.map((d) => d.count));
  // Selective direct labelling: the peak is called out, the rest are on hover.
  // A number over every bar is noise, not information.
  const peakDate = daily.reduce((a, b) => (b.count > a.count ? b : a), daily[0]!).date;

  return (
    <figure className="rounded-2xl border border-border bg-surface px-6 py-6">
      <figcaption className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
        Try-ons · last 7 days
      </figcaption>

      <div className="mt-6 flex items-end gap-2">
        {daily.map((day) => {
          const isPeak = day.date === peakDate && day.count > 0;

          return (
            <div key={day.date} className="group relative flex flex-1 flex-col items-center gap-2">
              {/* Hover layer: a bar chart is interactive by default. */}
              <div
                role="tooltip"
                className="pointer-events-none absolute -top-1 z-10 -translate-y-full rounded-md border border-border bg-background px-2 py-1 font-mono text-[10px] whitespace-nowrap text-foreground opacity-0 transition-opacity group-hover:opacity-100"
              >
                {day.date} · {day.count}
              </div>

              {isPeak ? (
                <span className="font-mono text-[10px] tabular-nums text-foreground">
                  {day.count}
                </span>
              ) : (
                <span aria-hidden className="h-[15px]" />
              )}

              {/* The track carries a definite height (h-28). A percentage
                  height inside a flex-1 track has nothing to resolve against
                  and collapses to zero — which rendered no bars at all. */}
              <div className="flex h-28 w-full items-end">
                <div
                  className="w-full bg-brand transition-opacity group-hover:opacity-80"
                  style={{
                    // Always a visible sliver, so a zero day reads as zero
                    // rather than as missing data.
                    height: `${Math.max(2, (day.count / max) * 100)}%`,
                    borderTopLeftRadius: END_RADIUS,
                    borderTopRightRadius: END_RADIUS,
                  }}
                />
              </div>

              <span className="font-mono text-[9px] tracking-[0.14em] text-muted">
                {day.date.slice(5)}
              </span>
            </div>
          );
        })}
      </div>

      {/* The table view: identity and value are never colour-alone. */}
      <details className="mt-4">
        <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.22em] text-muted hover:text-foreground">
          View as table
        </summary>
        <table className="mt-3 w-full text-left font-mono text-[11px]">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="py-1 font-normal">
                Date
              </th>
              <th scope="col" className="py-1 font-normal">
                Try-ons
              </th>
            </tr>
          </thead>
          <tbody>
            {daily.map((day) => (
              <tr key={day.date} className="border-t border-border">
                <td className="py-1 text-muted">{day.date}</td>
                <td className="py-1 tabular-nums text-foreground">{day.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
