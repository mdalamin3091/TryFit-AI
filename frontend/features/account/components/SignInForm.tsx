'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useSignIn } from '../hooks/useUser';

/**
 * The whole "account system" for this demo: an email, no password, no
 * verification link. `useSignIn` finds-or-creates the user server-side and
 * stores the id locally — see features/account/hooks/useUser.ts.
 */
export function SignInForm() {
  const router = useRouter();
  const signIn = useSignIn();
  const [email, setEmail] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await signIn.mutateAsync(email);
      // Task 6 ruling: /dashboard doesn't exist until Task 9, so this demo
      // redirects to /try-on — the route that exists today and carries the
      // nav's credit chip. Task 9 restores router.push('/dashboard').
      router.push('/try-on');
    } catch {
      // signIn.isError below surfaces the failure; nothing else to do here.
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-8">
        <h1 className="font-display text-3xl">Welcome to TryFit</h1>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label
              htmlFor="email"
              className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted"
            >
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-brand"
            />
          </div>

          {signIn.isError && (
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">
              Something went wrong. Try again.
            </p>
          )}

          <button
            type="submit"
            disabled={signIn.isPending}
            className="rounded-full bg-brand px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {signIn.isPending ? 'Signing in…' : 'Continue'}
          </button>
        </form>

        <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Lightweight account flow for this demo. In production this is standard authentication.
        </p>
      </div>
    </div>
  );
}
