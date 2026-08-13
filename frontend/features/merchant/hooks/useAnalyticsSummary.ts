'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getAnalyticsSummary } from '../api';

export function useAnalyticsSummary() {
  return useQuery({
    queryKey: queryKeys.merchant.summary(),
    queryFn: getAnalyticsSummary,
    // The demo narrative depends on this counter moving while a judge watches.
    refetchInterval: 5000,
  });
}
