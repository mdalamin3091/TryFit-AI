'use client';

import { useProducts } from '../hooks/useProducts';
import { useProductModalStore } from '../store';
import { ProductCard } from './ProductCard';

export function ProductGrid() {
  const { data, isPending, error } = useProducts();
  const open = useProductModalStore((s) => s.open);

  if (error) return <p className="text-sm text-danger">{(error as Error).message}</p>;

  if (isPending) {
    return (
      <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-surface" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
      {data.map((product) => (
        <ProductCard key={product.id} product={product} onClick={open} />
      ))}
    </div>
  );
}
