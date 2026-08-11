'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import type { TryOnJob } from '../types';

interface ResultCanvasProps {
  job: TryOnJob | undefined;
  isBusy: boolean;
  error: string | null;
  onRetry: () => void;
}

export function ResultCanvas({ job, isBusy, error, onRetry }: ResultCanvasProps) {
  const [elapsed, setElapsed] = useState(0);
  const [wasBusy, setWasBusy] = useState(isBusy);

  // Adjusting state during render is React's sanctioned reset-on-prop-change
  // pattern; doing it in an effect would cascade an extra render.
  if (wasBusy !== isBusy) {
    setWasBusy(isBusy);
    setElapsed(0);
  }

  useEffect(() => {
    if (!isBusy) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isBusy]);

  if (error) {
    return (
      <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
        <p className="max-w-sm text-sm text-danger">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-hover"
        >
          Try again
        </button>
      </div>
    );
  }

  if (isBusy) {
    return (
      <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-4">
        <div className="h-64 w-48 animate-pulse rounded-xl bg-surface" />
        <p className="text-sm text-muted">Generating… {elapsed}s</p>
      </div>
    );
  }

  if (job?.status === 'completed' && job.resultUrl) {
    return (
      <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-4">
        <div className="relative h-[60vh] w-full max-w-md">
          <Image
            src={job.resultUrl}
            alt="Try-on result"
            fill
            sizes="480px"
            className="object-contain"
          />
        </div>
        <div className="flex gap-3">
          <a
            href={job.resultUrl}
            download
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-foreground"
          >
            Download
          </a>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-hover"
          >
            Try another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
      <div className="text-4xl">✦</div>
      <p className="max-w-xs text-sm text-muted">Pick a photo and a garment to see it on you.</p>
    </div>
  );
}
