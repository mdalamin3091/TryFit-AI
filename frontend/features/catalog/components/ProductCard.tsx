'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ProductSummary } from '../types';

interface ProductCardProps {
  product: ProductSummary;
}

export function ProductCard({ product }: ProductCardProps) {
  // Eyewear advertises the faster path — it is the one that returns instantly.
  const hint = product.capabilities.live.enabled ? 'Try it live' : 'See it on me';

  return (
    <Link href={`/product/${product.slug}`} className="group text-left">
      {/* Forcing the dark palette's tokens on this container — rather than the
          ambient theme's — gives every product photo the same backdrop in
          both themes, regardless of the toggle. The photos themselves are
          full-bleed (shot edge-to-edge, no built-in margin), so object-cover
          would let a photo's own background paint the whole card and hide
          this backdrop entirely — hence the padded, object-contain inner
          frame below, which actually lets the plate show. The three eyewear
          shots are photographed on black; in the light theme's cream cards
          they read as broken tiles without this, and re-picking per
          category would be brittle. */}
      <div className="dark relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-transparent bg-surface p-3 transition-colors group-hover:border-border">
        <div className="relative h-full w-full">
          <Image
            src={product.imageUrl}
            alt={product.name}
            fill
            sizes="(max-width: 768px) 50vw, 25vw"
            className="rounded-lg object-contain transition-opacity group-hover:opacity-90"
          />
        </div>
        <span className="absolute inset-x-0 bottom-0 translate-y-full bg-brand py-2 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-transform duration-200 group-hover:translate-y-0">
          {hint}
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <p className="font-display text-lg leading-tight">{product.name}</p>
        <p className="font-mono text-xs text-muted">${product.price}</p>
      </div>
    </Link>
  );
}
