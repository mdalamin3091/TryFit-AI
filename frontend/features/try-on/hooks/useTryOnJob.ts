'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { createTryOn, getTryOn } from '../api';
import type { CreateTryOnPayload, TryOnJob } from '../types';

const POLL_MS = 1500;
// Must stay ABOVE the server's TRYON_TIMEOUT_MS (75s). Real inference measures
// ~38s; if the client gave up first the user would hit Retry and pay for a
// second generation while the first was still running.
const GIVE_UP_MS = 90_000;

export interface UseTryOnJobResult {
  start: (payload: CreateTryOnPayload) => void;
  reset: () => void;
  job: TryOnJob | undefined;
  isBusy: boolean;
  error: string | null;
  /** True when the create request failed with 402 — the account has no credits left. */
  isOutOfCredits: boolean;
}

export function useTryOnJob(): UseTryOnJobResult {
  const [jobId, setJobId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: createTryOn,
    onSuccess: (job) => {
      setJobId(job.id);
      setStartedAt(Date.now());
      setGaveUp(false);
      // A credit was spent the moment the job was created (see
      // try-on.service.ts), not when it finishes — re-read the balance now
      // so the nav's meter reflects it right away.
      void queryClient.invalidateQueries({ queryKey: queryKeys.user });
    },
  });

  const query = useQuery({
    queryKey: queryKeys.tryOn.detail(jobId ?? ''),
    queryFn: () => getTryOn(jobId as string),
    enabled: Boolean(jobId) && !gaveUp,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return status === 'completed' || status === 'failed' ? false : POLL_MS;
    },
  });

  const status = query.data?.status;

  useEffect(() => {
    if (!startedAt || status === 'completed' || status === 'failed') return;
    const remaining = GIVE_UP_MS - (Date.now() - startedAt);
    const timer = setTimeout(() => setGaveUp(true), Math.max(remaining, 0));
    return () => clearTimeout(timer);
  }, [startedAt, status]);

  // Both callbacks MUST be stable: consumers put `reset` in effect dep arrays,
  // and a fresh identity each render turns that into a re-render loop.
  const { mutate, reset: resetMutation } = mutation;

  const start = useCallback((payload: CreateTryOnPayload) => mutate(payload), [mutate]);

  const reset = useCallback(() => {
    setJobId(null);
    setStartedAt(null);
    setGaveUp(false);
    resetMutation();
  }, [resetMutation]);

  const isOutOfCredits = mutation.error instanceof ApiError && mutation.error.status === 402;

  const error = useMemo(() => {
    if (gaveUp) return 'This is taking longer than expected. Try again.';
    // The paywall has its own dedicated UI — don't also surface it as the
    // generic error string.
    if (mutation.error && !isOutOfCredits) return (mutation.error as Error).message;
    if (query.data?.status === 'failed') return query.data.errorMessage ?? 'Try-on failed';
    return null;
  }, [gaveUp, mutation.error, isOutOfCredits, query.data]);

  return {
    start,
    reset,
    job: query.data,
    isBusy:
      mutation.isPending ||
      (Boolean(jobId) && !gaveUp && status !== 'completed' && status !== 'failed'),
    error,
    isOutOfCredits,
  };
}
