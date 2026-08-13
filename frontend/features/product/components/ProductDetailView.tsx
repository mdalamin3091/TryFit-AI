'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useProduct, type TryOnMode } from '@/features/catalog';
import { MirrorPane, useTryOnJob } from '@/features/try-on';
import { CapabilityActions } from './CapabilityActions';
import { PhotoTryOnPanel } from './PhotoTryOnPanel';

interface ProductDetailViewProps {
  slug: string;
}

export function ProductDetailView({ slug }: ProductDetailViewProps) {
  const { data: product, isPending, error } = useProduct(slug);
  const [mode, setMode] = useState<TryOnMode | null>(null);
  const [personSrc, setPersonSrc] = useState<string | null>(null);
  const [addedToBag, setAddedToBag] = useState(false);

  const { start, reset, job, isBusy, error: jobError } = useTryOnJob();

  if (error) return <p className="p-10 text-sm text-danger">{(error as Error).message}</p>;

  if (isPending || !product) {
    return (
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-12 px-6 py-14 md:grid-cols-2 md:px-10">
        <div className="aspect-[3/4] animate-pulse rounded-[2rem] bg-surface" />
        <div className="space-y-4">
          <div className="h-3 w-24 animate-pulse rounded bg-surface" />
          <div className="h-10 w-3/4 animate-pulse rounded bg-surface" />
          <div className="h-24 w-full animate-pulse rounded bg-surface" />
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-14 md:px-10">
      <Link
        href="/"
        className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-brand"
      >
        ← The Collection
      </Link>

      <div className="mt-10 grid grid-cols-1 gap-12 md:grid-cols-[1.05fr_1fr]">
        <div className="flex items-start justify-center">
          <MirrorPane
            idleSrc={product.imageUrl}
            personSrc={personSrc}
            emptyHint="Pick a photo to see it on you."
            job={job}
            isBusy={isBusy}
            error={jobError}
            onRetry={reset}
          />
        </div>

        <div className="space-y-8">
          <div className="space-y-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-muted">
              {product.category}
            </span>
            <h1 className="font-display text-5xl leading-[1.05]">{product.name}</h1>
            <p className="font-mono text-sm tracking-wide text-brand">${product.price}</p>
            <p className="max-w-sm text-sm leading-relaxed text-muted">{product.description}</p>
          </div>

          <CapabilityActions
            capabilities={product.capabilities}
            activeMode={mode}
            onSelect={setMode}
          />

          {mode === 'photo' && product.capabilities.photo.engine === 'fashn_vton' ? (
            <PhotoTryOnPanel
              isBusy={isBusy}
              onPersonSrcChange={setPersonSrc}
              onGenerate={(args) =>
                start({
                  personSource: args.personSource,
                  presetModelId: args.presetModelId,
                  personImage: args.personImage,
                  garmentSource: 'catalog',
                  productId: product.id,
                })
              }
            />
          ) : null}

          <button
            type="button"
            onClick={() => setAddedToBag(true)}
            className="w-full rounded-full border border-border py-4 font-mono text-[11px] uppercase tracking-[0.28em] text-muted transition-colors hover:text-foreground"
          >
            Add to bag
          </button>
          {addedToBag ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
              Added — checkout is out of scope for this demo
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}
