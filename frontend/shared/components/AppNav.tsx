'use client';

import Link from 'next/link';
import { useUser } from '@/features/account';
import { ThemeToggle } from './ThemeToggle';

/**
 * The framing device. Rendered on every route including the storefront, so a
 * judge landing on `/` sees immediately that the shop is one surface of a
 * product rather than the product itself — the job a landing page would have
 * done, at half the cost and without moving the storefront.
 */
export function AppNav() {
  const { user } = useUser();

  return (
    <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-3 md:px-10">
      <div className="flex items-center gap-6">
        <Link href="/" className="font-display text-xl leading-none">
          TryFit
        </Link>
        {/*
          On a phone (the demo device) these two labels crowd the credit chip
          and wrap into a two-row header that eats the camera viewport, so
          below `sm:` the labels are hidden rather than allowed to wrap.
          `aria-label` keeps the link's accessible name intact either way —
          the same string the visible text carries above `sm:`.
        */}
        <nav className="flex items-center gap-5">
          <Link
            href="/try-on"
            aria-label="Trial Room"
            className="hidden whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground sm:inline"
          >
            Trial Room
          </Link>
          <Link
            href="/integrations"
            aria-label="Integrations"
            className="hidden whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground sm:inline"
          >
            Integrations
          </Link>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <ThemeToggle />
        {user ? (
          <>
            {/* Exact copy — several specs assert this single string. */}
            <span className="whitespace-nowrap rounded-full border border-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
              {user.credits} credits
            </span>
            <Link
              href="/dashboard"
              className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground"
            >
              Profile
            </Link>
          </>
        ) : (
          <Link
            href="/signin"
            className="whitespace-nowrap rounded-full bg-brand px-5 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
