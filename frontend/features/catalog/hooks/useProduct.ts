'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getProduct } from '../api';

export function useProduct(slug: string | null) {
  return useQuery({
    queryKey: queryKeys.products.detail(slug ?? ''),
    queryFn: () => getProduct(slug as string),
    enabled: Boolean(slug),
  });
}
