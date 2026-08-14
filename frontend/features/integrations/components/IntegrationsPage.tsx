'use client';

import { useUser } from '@/features/account';
import { INTEGRATIONS } from '../constants';
import { IntegrationCard } from './IntegrationCard';

/**
 * The B2B half of the story. The argument on every card is the same one:
 * the merchant keeps their catalog, TryFit is only the try-on layer. Three
 * of the four paths (Shopify, WooCommerce, Custom website) are presentational
 * — no published app exists — labelled honestly as such. Connecting is the
 * one real action: it calls the live PATCH /users/me/store endpoint.
 */
export function IntegrationsPage() {
  const { user } = useUser();

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-14 md:px-10">
      <header className="mb-10 max-w-2xl space-y-3 border-b border-border pb-8">
        <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-brand">
          Integrations
        </span>
        <h1 className="font-display text-5xl leading-none">Add TryFit to your store</h1>
        <p className="text-sm leading-relaxed text-muted">
          Wherever your catalog already lives, TryFit sits on top of it as a try-on layer — it
          never becomes a second place you manage products.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {INTEGRATIONS.map((path) => (
          <IntegrationCard key={path.id} path={path} user={user} />
        ))}
      </div>
    </main>
  );
}
