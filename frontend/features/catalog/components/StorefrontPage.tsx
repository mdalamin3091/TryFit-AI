'use client';

import Link from 'next/link';
import { ThemeToggle } from '@/shared/components/ThemeToggle';
import { ProductGrid } from './ProductGrid';
import { ProductModal } from './ProductModal';

export function StorefrontPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-14 md:px-10">
      <header className="mb-14 flex flex-wrap items-end justify-between gap-6 border-b border-border pb-8">
        <div className="space-y-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-brand">
            Autumn edit
          </span>
          <h1 className="font-display text-5xl leading-none md:text-6xl">The Collection</h1>
          <p className="max-w-md text-sm leading-relaxed text-muted">
            Every piece can be tried on with your own photo before you buy it.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            href="/try-on"
            className="rounded-full border border-border px-6 py-3 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors hover:border-brand hover:text-brand"
          >
            Open fitting room
          </Link>
        </div>
      </header>

      <ProductGrid />
      <ProductModal />
    </main>
  );
}
