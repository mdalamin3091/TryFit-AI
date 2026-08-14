'use client';

import Link from 'next/link';
import { ThemeToggle } from '@/shared/components/ThemeToggle';
import { useAnalyticsSummary } from '../hooks/useAnalyticsSummary';
import { CapabilityTable } from './CapabilityTable';
import { DailyChart } from './DailyChart';
import { StatTiles } from './StatTiles';

export function MerchantDashboard() {
  const { data: summary } = useAnalyticsSummary();

  const seeded = summary?.totals.seeded ?? 0;
  // events is a true row count. Deriving it from tryOns + completed would omit
  // failures and report a nonsense split.
  const live = Math.max(0, (summary?.totals.events ?? 0) - seeded);

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-14 md:px-10">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6 border-b border-border pb-8">
        <div className="space-y-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-brand">
            Merchant
          </span>
          <h1 className="font-display text-5xl leading-none">My Store</h1>
          {/* Stated rather than hidden: the history is seeded, the session is
              real, and the split is visible. */}
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
            {seeded} seeded demo events · {live} from live use
          </p>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            href="/"
            className="rounded-full border border-border px-6 py-3 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors hover:border-brand hover:text-brand"
          >
            View storefront
          </Link>
        </div>
      </header>

      {summary ? (
        <div className="space-y-6">
          <StatTiles summary={summary} />
          <DailyChart daily={summary.daily} />
        </div>
      ) : (
        <div className="h-64 animate-pulse rounded-2xl bg-surface" />
      )}

      <section className="mt-12 space-y-4">
        <h2 className="font-display text-3xl">Products</h2>
        <p className="max-w-lg text-sm leading-relaxed text-muted">
          A mode can only be switched on where the platform has an engine for it. Greyed rows are
          not disabled by choice — there is no engine behind them.
        </p>
        <CapabilityTable />
      </section>
    </main>
  );
}
