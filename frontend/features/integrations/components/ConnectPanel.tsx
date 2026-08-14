'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useConnectStore, type StorePlatform, type User } from '@/features/account';
import type { IntegrationPath } from '../constants';

/**
 * The one genuinely functional piece of this page. Connecting really calls
 * PATCH /users/me/store, really mints a stable API key, and really unlocks
 * /merchant — unlike the app/plugin/widget these platforms claim to publish.
 */
export function ConnectPanel({ path, user }: { path: IntegrationPath; user: User | null }) {
  const connectStore = useConnectStore();
  const [error, setError] = useState<string | null>(null);

  const platform = path.id as StorePlatform;
  const isConnected = user !== null && user.storePlatform === platform;

  if (isConnected && user) {
    return (
      <div className="space-y-3 rounded-xl border border-brand/40 bg-surface-hover/40 p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
          Connected · {user.storeName}
        </p>
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-muted">API key</p>
          <p className="mt-1 break-all font-mono text-sm text-foreground">{user.apiKey}</p>
        </div>
        <Link
          href="/merchant"
          className="inline-flex items-center font-mono text-[10px] uppercase tracking-[0.22em] text-brand transition-opacity hover:opacity-80"
        >
          Store dashboard
        </Link>
      </div>
    );
  }

  const handleConnect = () => {
    setError(null);
    connectStore.mutate(
      { platform, storeName: `${path.name} demo store` },
      { onError: () => setError('Could not connect. Try again.') },
    );
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleConnect}
        disabled={connectStore.isPending}
        className="min-h-[52px] w-full rounded-full bg-brand px-6 py-3 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {connectStore.isPending ? 'Connecting…' : `Connect ${path.name}`}
      </button>
      {error ? <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-danger">{error}</p> : null}
    </div>
  );
}
