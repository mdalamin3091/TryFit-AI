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
  const { user, isLoading } = useUser();

  return (
    <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-3 sm:gap-4 sm:px-6 md:px-10">
      <div className="flex items-center gap-2 sm:gap-6">
        <Link href="/" className="font-display text-xl leading-none">
          TryFit
        </Link>
        {/*
          whitespace-nowrap stops each link's own words from breaking; the
          tighter mobile tracking and gaps below `sm:` buy back the width
          these two need to sit next to the chip without wrapping the header
          to a second row. They stay visible and tappable at every width — a
          link that is display:none on the demo device does not exist for
          the audience.
        */}
        <nav className="flex items-center gap-2 sm:gap-5">
          <Link
            href="/try-on"
            className="inline-flex items-center whitespace-nowrap py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted transition-colors hover:text-foreground sm:tracking-[0.22em]"
          >
            Trial Room
          </Link>
          <Link
            href="/integrations"
            className="inline-flex items-center whitespace-nowrap py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted transition-colors hover:text-foreground sm:tracking-[0.22em]"
          >
            Integrations
          </Link>
        </nav>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3">
        <ThemeToggle />
        {isLoading ? (
          // Same footprint as the "Sign in" pill so nothing shifts once the
          // query resolves — a signed-in user's id is in localStorage before
          // /users/me returns, so without this the nav renders "Sign in" for
          // a beat and then swaps to the credit chip, which reads as a bug
          // on stage.
          <span className="h-8 w-24 animate-pulse rounded-full bg-surface" aria-hidden />
        ) : user ? (
          <>
            {/* Exact copy — several specs assert this single string. Tighter
                mobile padding/tracking, same as the links above, so the chip
                and Profile fit next to the toggle without pushing Profile
                off the right edge of a phone viewport. */}
            <span className="whitespace-nowrap rounded-full border border-border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-brand sm:px-3 sm:py-1.5 sm:tracking-[0.22em]">
              {user.credits} credits
            </span>
            <Link
              href="/dashboard"
              className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.08em] text-muted transition-colors hover:text-foreground sm:tracking-[0.22em]"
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
