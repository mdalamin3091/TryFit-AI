'use client';

import Link from 'next/link';
import { ThemeToggle } from '@/shared/components/ThemeToggle';
import { useState } from 'react';
import { useProduct, type TryOnMode } from '@/features/catalog';
import { LiveStage, PhotoStage, logOverlayEvent } from '@/features/face-overlay';
import { ShareActions } from '@/features/share';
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
  const [overlayPhoto, setOverlayPhoto] = useState<string | null>(null);
  /** A frame captured from the overlay engine, ready to download or share. */
  const [capturedSrc, setCapturedSrc] = useState<string | null>(null);
  const [addedToBag, setAddedToBag] = useState(false);

  const { start, reset, job, isBusy, error: jobError, isOutOfCredits } = useTryOnJob();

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
    // pb-32 on mobile reserves room for the fixed action bar below; without it
    // the last control sits underneath the bar and cannot be tapped.
    <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-6 md:px-10 md:pb-14 md:pt-14">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-brand"
        >
          ← The Collection
        </Link>
        <ThemeToggle />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 md:mt-10 md:grid-cols-[1.05fr_1fr] md:gap-12">
        <div className="flex items-start justify-center">
          {mode === 'live' &&
          product.capabilities.live.engine === 'face_overlay' &&
          product.overlayAssetUrl ? (
            <LiveStage
              assetUrl={product.overlayAssetUrl}
              onCapture={(canvas) => setCapturedSrc(canvas.toDataURL('image/png'))}
            />
          ) : mode === 'photo' &&
            product.capabilities.photo.engine === 'face_overlay' &&
            product.overlayAssetUrl &&
            overlayPhoto ? (
            <PhotoStage
              photoSrc={overlayPhoto}
              assetUrl={product.overlayAssetUrl}
              onRendered={(canvas) => setCapturedSrc(canvas.toDataURL('image/png'))}
            />
          ) : (
            <MirrorPane
              idleSrc={product.imageUrl}
              personSrc={personSrc}
              emptyHint="Pick a photo to see it on you."
              job={job}
              isBusy={isBusy}
              error={jobError}
              onRetry={reset}
            />
          )}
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

          {/* Pinned to the bottom on a phone: the feature being demoed must
              not sit below the fold under a tall product image. */}
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 py-4 backdrop-blur md:static md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
            <CapabilityActions
              capabilities={product.capabilities}
              activeMode={mode}
              onSelect={(next) => {
                setMode(next);
                // Only the browser engine reports its own events — diffusion
                // jobs are logged server-side in try-on.service. Both fire
                // together because the overlay engine has no asynchronous
                // phase: it is running the moment the mode opens.
                if (product.capabilities[next].engine === 'face_overlay') {
                  logOverlayEvent({ productId: product.id, mode: next, type: 'started' });
                  logOverlayEvent({ productId: product.id, mode: next, type: 'completed' });
                }
              }}
            />
          </div>

          {mode === 'photo' && product.capabilities.photo.engine === 'face_overlay' ? (
            <label className="block cursor-pointer rounded-2xl border border-dashed border-border px-5 py-6 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:border-brand hover:text-brand">
              {overlayPhoto ? 'Choose another photo' : 'Upload a photo of your face'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setOverlayPhoto(URL.createObjectURL(file));
                }}
              />
            </label>
          ) : null}

          {mode === 'photo' && product.capabilities.photo.engine === 'fashn_vton' ? (
            <PhotoTryOnPanel
              isBusy={isBusy}
              isOutOfCredits={isOutOfCredits}
              onDismissPaywall={reset}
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

          {/* A captured overlay frame has no "before" half — the live stage
              never had one. A diffusion result does: the shopper's own photo. */}
          {capturedSrc ? (
            <ShareActions
              input={{
                beforeSrc: null,
                afterSrc: capturedSrc,
                productName: product.name,
                price: product.price,
              }}
            />
          ) : job?.status === 'completed' && job.resultUrl ? (
            <ShareActions
              input={{
                beforeSrc: personSrc,
                afterSrc: job.resultUrl,
                productName: product.name,
                price: product.price,
              }}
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
