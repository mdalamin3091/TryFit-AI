'use client';

import { useEffect, useState } from 'react';
import { CompareSlider } from './CompareSlider';
import type { TryOnJob } from '../types';

interface MirrorPaneProps {
  /** Shown before a result exists: the shopper's photo, or the product shot. */
  idleSrc: string | null;
  /** The "before" half of the comparison once a result exists. */
  personSrc: string | null;
  /** Copy for the empty state, when there is nothing to show at all. */
  emptyHint: string;
  job: TryOnJob | undefined;
  isBusy: boolean;
  error: string | null;
  onRetry: () => void;
}

export function MirrorPane({
  idleSrc,
  personSrc,
  emptyHint,
  job,
  isBusy,
  error,
  onRetry,
}: MirrorPaneProps) {
  const [elapsed, setElapsed] = useState(0);
  const [wasBusy, setWasBusy] = useState(isBusy);

  // Render-phase reset: React's sanctioned pattern for resetting on a prop
  // change. In an effect this would cascade an extra render.
  if (wasBusy !== isBusy) {
    setWasBusy(isBusy);
    setElapsed(0);
  }

  useEffect(() => {
    if (!isBusy) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isBusy]);

  const resultSrc = job?.status === 'completed' ? job.resultUrl : null;
  const showCompare = Boolean(resultSrc && personSrc);

  // Provider errors sometimes carry the fix as a bare URL (the try-on Space
  // points at its token page when a quota runs out). Make it clickable.
  const errorLink = error?.match(/https?:\/\/\S+/)?.[0] ?? null;
  const errorText = errorLink ? error!.replace(errorLink, '').replace(/[\s-]+$/, '') : error;

  return (
    <div className="relative flex w-full flex-col items-center">
      {/* Warm light spilling from behind the glass. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-full blur-3xl"
        style={{
          background: 'radial-gradient(58% 48% at 50% 34%, var(--glow), transparent 72%)',
        }}
      />

      <div className="relative aspect-[3/4] w-full max-w-[520px] overflow-hidden rounded-[2rem] border border-border bg-surface shadow-[0_50px_120px_-50px_var(--pane-shadow)]">
        {showCompare ? (
          <CompareSlider
            beforeSrc={personSrc as string}
            afterSrc={resultSrc as string}
            alt="You wearing this piece"
          />
        ) : resultSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resultSrc}
            alt="You wearing this piece"
            className="absolute inset-0 h-full w-full object-contain"
          />
        ) : idleSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={idleSrc}
            alt=""
            className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-500 ${
              isBusy ? 'opacity-35' : 'opacity-100'
            }`}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-10 text-center">
            <span className="h-px w-10 bg-border" />
            <p className="font-display text-2xl leading-snug text-muted">{emptyHint}</p>
          </div>
        )}

        {isBusy ? (
          <>
            <div
              aria-hidden
              className="animate-mirror-sweep pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-brand/12 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-border/70 bg-background/70 px-4 py-3 backdrop-blur-sm">
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
                Fitting
              </span>
              <span className="font-mono text-[10px] tabular-nums text-muted">{elapsed}s</span>
            </div>
          </>
        ) : null}

        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-background/85 px-8 text-center backdrop-blur-sm">
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">
              Fitting failed
            </span>
            <p className="max-w-xs text-sm leading-relaxed text-muted">{errorText}</p>
            {errorLink ? (
              <a
                href={errorLink}
                target="_blank"
                rel="noreferrer"
                className="max-w-xs break-all font-mono text-[10px] tracking-wide text-brand underline underline-offset-4"
              >
                {errorLink.replace(/^https?:\/\//, '')}
              </a>
            ) : null}
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full border border-border px-5 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-foreground transition-colors hover:bg-surface-hover"
            >
              Try again
            </button>
          </div>
        ) : null}
      </div>

      {showCompare ? (
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Drag to compare
        </p>
      ) : null}

      {resultSrc && !error ? (
        <div className="mt-5 flex items-center gap-3">
          <a
            href={resultSrc}
            download
            className="rounded-full bg-brand px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90"
          >
            Save image
          </a>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full border border-border px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground"
          >
            Start over
          </button>
        </div>
      ) : null}
    </div>
  );
}
