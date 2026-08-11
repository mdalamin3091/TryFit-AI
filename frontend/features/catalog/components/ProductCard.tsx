'use client';

import Image from 'next/image';
import type { ProductSummary } from '../types';

interface ProductCardProps {
  product: ProductSummary;
  onClick: (slug: string) => void;
}

export function ProductCard({ product, onClick }: ProductCardProps) {
  return (
    <button type="button" onClick={() => onClick(product.slug)} className="group text-left">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-transparent bg-surface transition-colors group-hover:border-border">
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-cover transition-opacity group-hover:opacity-90"
        />
        <span className="absolute inset-x-0 bottom-0 translate-y-full bg-brand py-2 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-transform duration-200 group-hover:translate-y-0">
          See it on me
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <p className="font-display text-lg leading-tight">{product.name}</p>
        <p className="font-mono text-xs text-muted">${product.price}</p>
      </div>
    </button>
  );
}
