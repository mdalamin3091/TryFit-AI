'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { HistoryEntry } from '../types';

interface HistoryGridProps {
  history: HistoryEntry[];
  isLoading: boolean;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Newest-first grid of past try-ons. A job without a resultUrl yet (pending,
 * processing, or failed) still gets a card — it just shows its status instead
 * of an image, rather than disappearing until it completes.
 */
export function HistoryGrid({ history, isLoading }: HistoryGridProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {['a', 'b', 'c', 'd'].map((key) => (
          <div key={key} className="aspect-[3/4] animate-pulse rounded-xl bg-surface" />
        ))}
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-6 py-14 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          No try-ons yet.
        </p>
        <Link
          href="/try-on"
          className="mt-5 inline-block rounded-full bg-brand px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90"
        >
          Go to the Trial Room
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {history.map((entry) => (
        <div key={entry.id} className="min-w-0 space-y-2">
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-border bg-surface">
            {entry.resultUrl ? (
              <Image
                src={entry.resultUrl}
                alt={entry.productName ?? 'Try-on result'}
                fill
                sizes="(max-width: 768px) 50vw, 25vw"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center px-2 text-center font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
                {entry.status}
              </div>
            )}
          </div>
          <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-foreground">
            {entry.productName ?? 'Untitled'}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            {formatDate(entry.createdAt)}
          </p>
        </div>
      ))}
    </div>
  );
}
