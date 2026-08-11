'use client';

import { useState } from 'react';

interface CompareSliderProps {
  beforeSrc: string;
  afterSrc: string;
  alt: string;
}

/**
 * Drag to scrub between the shopper's own photo and the try-on. A range input
 * sits invisibly over the whole pane, so dragging, tapping and arrow keys all
 * work without a custom pointer implementation.
 *
 * Plain <img> rather than next/image: one source is a blob: URL from a local
 * file, which the image loader cannot optimise anyway.
 */
export function CompareSlider({ beforeSrc, afterSrc, alt }: CompareSliderProps) {
  // Opens mostly on the try-on. The result is what they waited for; the
  // original is the thing you reveal by dragging, not the default view.
  const [position, setPosition] = useState(12);

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={beforeSrc}
        alt="Your photo"
        className="absolute inset-0 h-full w-full object-contain"
      />

      <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${position}%)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={afterSrc} alt={alt} className="absolute inset-0 h-full w-full object-contain" />
      </div>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 w-px bg-brand/70"
        style={{ left: `${position}%` }}
      >
        <span className="absolute top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-brand/50 bg-background/70 backdrop-blur-sm">
          <span className="block h-3 w-px bg-brand" />
          <span className="ml-1 block h-3 w-px bg-brand" />
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Compare your photo with the try-on"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0 focus-visible:opacity-0"
      />

      {/* Scrim so the labels stay legible over any photo. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent"
      />
      <span className="pointer-events-none absolute bottom-4 left-4 font-mono text-[10px] uppercase tracking-[0.22em] text-white/70">
        You
      </span>
      <span className="pointer-events-none absolute bottom-4 right-4 font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
        Wearing it
      </span>
    </div>
  );
}
