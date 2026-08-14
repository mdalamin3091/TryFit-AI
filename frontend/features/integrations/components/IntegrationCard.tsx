import type { User } from '@/features/account';
import type { IntegrationPath } from '../constants';
import { ConnectPanel } from './ConnectPanel';
import { SnippetBlock } from './SnippetBlock';

const MOCK_NOTICE = 'Configuration preview. The published app is not part of this build.';
const API_KEY_NOTICE = 'The endpoint is live. API-key verification is not part of this build.';

/**
 * One path (Shopify / WooCommerce / Custom website / REST API). The three
 * connectable paths get a ConnectPanel; REST API only documents a curl
 * example — there is no "REST API" StorePlatform to connect.
 */
export function IntegrationCard({ path, user }: { path: IntegrationPath; user: User | null }) {
  const isConnectable = path.id !== 'rest-api';
  const apiKey = user?.apiKey ?? null;

  return (
    <article className="flex min-w-0 flex-col gap-5 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <div className="space-y-2">
        <h2 className="font-display text-3xl leading-none">{path.name}</h2>
        <p className="text-sm leading-relaxed text-muted">{path.tagline}</p>
      </div>

      <ol className="list-inside list-decimal space-y-1.5 font-mono text-xs text-muted marker:text-brand">
        {path.steps.map((step) => (
          <li key={step} className="pl-1">
            <span className="normal-case tracking-normal text-foreground/80">{step}</span>
          </li>
        ))}
      </ol>

      {path.snippet ? (
        <SnippetBlock
          code={path.snippet.replace('{API_KEY}', apiKey ?? 'YOUR_API_KEY')}
          label={path.id === 'rest-api' ? 'curl' : 'script tag'}
        />
      ) : null}

      {isConnectable ? <ConnectPanel path={path} user={user} /> : null}

      <p className="border-t border-border pt-4 text-sm leading-relaxed text-muted">
        <span className="font-semibold text-foreground">Your products stay in your store.</span>{' '}
        The plugin reads the product already on the page — ID, image, category. You never
        re-upload your catalog.
      </p>

      {isConnectable ? (
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted/70">{MOCK_NOTICE}</p>
      ) : (
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted/70">{API_KEY_NOTICE}</p>
      )}
    </article>
  );
}
