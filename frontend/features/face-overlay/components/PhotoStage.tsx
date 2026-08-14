'use client';

import { useEffect, useRef, useState } from 'react';
import { detectFace } from '../engine/detect';
import { drawOverlay, loadImage } from '../engine/draw';
import { LEFT_EYE_OUTER, RIGHT_EYE_OUTER, placeOverlay } from '../engine/landmarks';
import { useFaceLandmarker } from '../engine/useFaceLandmarker';

interface PhotoStageProps {
  /** The photo to composite onto. */
  photoSrc: string;
  /** Transparent overlay PNG. */
  assetUrl: string;
  /** Called with the composed canvas so callers can capture or share it. */
  onRendered?: (canvas: HTMLCanvasElement) => void;
}

type StageState = 'idle' | 'done' | 'no-face' | 'error';

/**
 * Still-image half of the face_overlay engine. Same landmark math as the live
 * stage — only the running mode and the number of passes differ.
 */
export function PhotoStage({ photoSrc, assetUrl, onRendered }: PhotoStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { landmarker, status, error } = useFaceLandmarker('IMAGE');
  const [state, setState] = useState<StageState>('idle');
  const [message, setMessage] = useState<string | null>(null);

  // Held in a ref rather than a dependency: callers pass an inline arrow, so a
  // new identity every render would re-run the whole detection pass each time.
  // Synced in an effect because React 19 forbids writing a ref during render.
  const onRenderedRef = useRef(onRendered);
  useEffect(() => {
    onRenderedRef.current = onRendered;
  }, [onRendered]);

  useEffect(() => {
    if (status !== 'ready' || !landmarker) return;

    let cancelled = false;

    // All state changes happen inside this async continuation, after an await.
    // A synchronous setState in an effect body cascades renders, and React 19
    // rejects it outright.
    void (async () => {
      try {
        const [photo, asset] = await Promise.all([loadImage(photoSrc), loadImage(assetUrl)]);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = photo.naturalWidth;
        canvas.height = photo.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');

        ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);

        const face = detectFace(landmarker, photo);
        if (cancelled) return;

        if (!face) {
          setState('no-face');
          setMessage('No face found in that photo. Try one facing the camera.');
          return;
        }

        drawOverlay(
          ctx,
          asset,
          placeOverlay(
            face[LEFT_EYE_OUTER]!,
            face[RIGHT_EYE_OUTER]!,
            { width: canvas.width, height: canvas.height },
            { width: asset.naturalWidth, height: asset.naturalHeight },
          ),
        );

        setState('done');
        setMessage(null);
        onRenderedRef.current?.(canvas);
      } catch (err) {
        if (cancelled) return;
        setState('error');
        setMessage(err instanceof Error ? err.message : 'Could not render the overlay');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [assetUrl, landmarker, photoSrc, status]);

  return (
    <div className="relative w-full">
      <canvas ref={canvasRef} className="h-auto w-full rounded-[2rem] border border-border" />

      {status === 'loading' || state === 'idle' ? (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Loading the face model…
        </p>
      ) : null}

      {status === 'error' || state === 'error' || state === 'no-face' ? (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.22em] text-danger">
          {message ?? error}
        </p>
      ) : null}
    </div>
  );
}
