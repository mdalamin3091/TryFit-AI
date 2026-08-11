'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getPresetModels } from '../api';

export function usePresetModels() {
  return useQuery({
    queryKey: queryKeys.presetModels.list(),
    queryFn: getPresetModels,
    staleTime: 5 * 60 * 1000,
  });
}
