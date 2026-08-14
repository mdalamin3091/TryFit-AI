'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getHistory } from '../api';
import { getUserId } from './useUser';

/**
 * Newest-first, max 24 — the backend already caps and sorts this. Disabled
 * when signed out so the page never fires a request that would 401.
 */
export function useHistory() {
  const query = useQuery({
    queryKey: queryKeys.history,
    queryFn: getHistory,
    enabled: typeof window !== 'undefined' && Boolean(getUserId()),
  });

  return { history: query.data ?? [], isLoading: query.isLoading };
}
