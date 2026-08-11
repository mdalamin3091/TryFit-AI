'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getProducts } from '../api';

export function useProducts() {
  return useQuery({ queryKey: queryKeys.products.list(), queryFn: getProducts });
}
