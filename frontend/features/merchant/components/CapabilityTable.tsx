'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useProducts, type ProductSummary, type TryOnMode } from '@/features/catalog';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { updateCapabilities } from '../api';

const UNSUPPORTED_REASON: Record<TryOnMode, string> = {
  photo: 'No photo engine for this category',
  live: 'No live engine for clothing — diffusion cannot run at 30fps',
};

function ModeToggle({
  product,
  mode,
  onToggle,
  pending,
}: {
  product: ProductSummary;
  mode: TryOnMode;
  onToggle: (next: boolean) => void;
  pending: boolean;
}) {
  const capability = product.capabilities[mode];

  return (
    <button
      type="button"
      disabled={!capability.supported || pending}
      onClick={() => onToggle(!capability.enabled)}
      title={capability.supported ? undefined : UNSUPPORTED_REASON[mode]}
      aria-label={`${mode} try-on for ${product.name}`}
      className={cn(
        'flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors',
        !capability.supported
          ? 'cursor-not-allowed border-border/50 text-muted/40'
          : capability.enabled
            ? 'border-brand text-brand'
            : 'border-border text-muted hover:text-foreground',
      )}
    >
      <span
        className={cn(
          'h-2 w-2 rounded-full',
          capability.enabled ? 'bg-brand' : 'bg-transparent ring-1 ring-border',
        )}
      />
      {mode}
      {!capability.supported ? <span aria-hidden>✕</span> : null}
    </button>
  );
}

export function CapabilityTable() {
  const { data: products, isPending } = useProducts();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (args: {
      id: string;
      body: { photoTryOnEnabled?: boolean; liveTryOnEnabled?: boolean };
    }) => updateCapabilities(args.id, args.body),
    onSuccess: () => {
      // Invalidate the list AND every detail — the storefront and any open PDP
      // both render from capabilities.
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.list() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.details() });
    },
  });

  if (isPending || !products) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface" />;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      {products.map((product) => (
        <div
          key={product.id}
          className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4 last:border-b-0"
        >
          <div className="min-w-[14rem]">
            <p className="font-display text-lg leading-tight">{product.name}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
              {product.tryOnCategory}
            </p>
          </div>

          <div className="flex gap-3">
            <ModeToggle
              product={product}
              mode="photo"
              pending={mutation.isPending}
              onToggle={(next) =>
                mutation.mutate({ id: product.id, body: { photoTryOnEnabled: next } })
              }
            />
            <ModeToggle
              product={product}
              mode="live"
              pending={mutation.isPending}
              onToggle={(next) =>
                mutation.mutate({ id: product.id, body: { liveTryOnEnabled: next } })
              }
            />
          </div>
        </div>
      ))}
    </div>
  );
}
