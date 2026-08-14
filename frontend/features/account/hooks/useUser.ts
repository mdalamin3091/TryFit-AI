'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { connectStore, getMe, signIn } from '../api';
import type { StorePlatform } from '../types';

const STORAGE_KEY = 'tryfit.userId';

export const getUserId = (): string | null =>
  typeof window === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);

export const setUserId = (id: string): void => localStorage.setItem(STORAGE_KEY, id);

const clearUserId = (): void => {
  if (typeof window !== 'undefined') localStorage.removeItem(STORAGE_KEY);
};

export function useUser() {
  const query = useQuery({
    queryKey: queryKeys.user,
    // Returns null rather than throwing when signed out: "no account" is a
    // normal state on the storefront, not an error. But only a 401 means
    // "signed out" — a 500 or network failure must rethrow so react-query
    // can retry and the UI can distinguish a real outage from no account.
    //
    // A 401 also means the stored id is stale — e.g. a reseed minted
    // demo@tryfit.ai a new uuid while this browser still holds the old one.
    // Clearing it here is what lets AccountSummary's `!user` guard actually
    // redirect instead of looping forever on an id that will never resolve.
    queryFn: () =>
      getMe().catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          clearUserId();
          return null;
        }
        throw err;
      }),
    enabled: typeof window !== 'undefined' && Boolean(getUserId()),
  });

  return { user: query.data ?? null, isLoading: query.isLoading };
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => signIn(email),
    onSuccess: (user) => {
      setUserId(user.id);
      queryClient.setQueryData(queryKeys.user, user);
    },
  });
}

export function useConnectStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { platform: StorePlatform; storeName: string }) => connectStore(input),
    onSuccess: (user) => queryClient.setQueryData(queryKeys.user, user),
  });
}
