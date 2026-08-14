'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useHistory } from '../hooks/useHistory';
import { useUser } from '../hooks/useUser';
import { HistoryGrid } from './HistoryGrid';

function capitalize(value: string): string {
  return value.length === 0 ? value : value[0].toUpperCase() + value.slice(1);
}

/**
 * The account dashboard: profile, plan, credits and try-on history on one
 * screen, mirroring /merchant's shell (see MerchantDashboard/StatTiles).
 *
 * Signed-out visitors never see an empty shell — the redirect fires from an
 * effect (never synchronous state during render, per React 19's
 * set-state-in-effect rule) as soon as we know there is no user, guarded on
 * isLoading so a signed-in user isn't bounced while /users/me is still in
 * flight.
 *
 * Keyed on `!user` rather than `getUserId()`: a stored id can be stale (a
 * reseed mints demo@tryfit.ai a new uuid, and the phone still has the old
 * one), in which case `/users/me` 401s and useUser resolves `user` to null
 * while `getUserId()` — read before that 401 clears it — would still be
 * truthy for a beat. Guarding on the id alone missed that window and left
 * this page permanently blank instead of redirecting.
 */
export function AccountSummary() {
  const router = useRouter();
  const { user, isLoading } = useUser();
  const { history, isLoading: historyLoading } = useHistory();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/signin');
    }
  }, [isLoading, user, router]);

  if (!user) {
    // Either still loading /users/me, or signed out and about to be
    // redirected — either way there is nothing to render yet.
    return null;
  }

  const planLabel = capitalize(user.plan);
  const tiles = [
    { label: 'Credits', value: String(user.credits) },
    { label: 'Plan', value: planLabel },
    { label: 'Try-ons', value: String(history.length) },
  ];

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-14 md:px-10">
      <header className="mb-10 space-y-3 border-b border-border pb-8">
        <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-brand">
          Account
        </span>
        {/* This demo's sign-in flow only ever collects an email — name is
            always null in practice — so falling back to the raw email here
            would repeat it verbatim in the Profile section below and make
            it ambiguous which one a test (or a person) means. The email's
            one canonical home is the Profile row; the heading personalises
            with the name when there is one. */}
        <h1 className="font-display text-5xl leading-none">{user.name ?? 'My Account'}</h1>
      </header>

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="min-w-0 rounded-2xl border border-border bg-surface px-3 py-5 sm:px-6 sm:py-6"
          >
            <p className="truncate font-mono text-[9px] uppercase tracking-[0.14em] text-muted sm:text-[10px] sm:tracking-[0.22em]">
              {tile.label}
            </p>
            <p className="mt-2 truncate font-mono text-xl tabular-nums text-foreground sm:mt-3 sm:text-3xl">
              {tile.value}
            </p>
          </div>
        ))}
      </div>

      <section className="mt-12 space-y-4">
        <h2 className="font-display text-3xl">History</h2>
        <HistoryGrid history={history} isLoading={historyLoading} />
      </section>

      <section className="mt-12 space-y-4 border-t border-border pt-8">
        <h2 className="font-display text-3xl">Profile</h2>
        {/* Plan is deliberately not repeated here — it already has a canonical
            home in the tile above. Read-only account facts belong here: what
            the tiles don't already cover. */}
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
              Email
            </dt>
            <dd className="mt-1 break-words text-sm text-foreground">{user.email}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
              Member since
            </dt>
            {/* /users/me does not expose createdAt today, so there is no real
                date to show. An em dash states that honestly rather than
                fabricating one — the same convention StatTiles uses for
                avgDurationSeconds when there is nothing to divide by. */}
            <dd className="mt-1 text-sm text-foreground">—</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
