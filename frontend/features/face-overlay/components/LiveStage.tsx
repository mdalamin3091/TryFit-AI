'use client';

import { useEffect, useRef, useState } from 'react';
import { drawOverlay, loadImage } from '../engine/draw';
import { LEFT_EYE_OUTER, RIGHT_EYE_OUTER, placeOverlay } from '../engine/landmarks';
import { useFaceLandmarker } from '../engine/useFaceLandmarker';

interface LiveStageProps {
  assetUrl: string;
  /** Handed the composited canvas when the shopper captures a frame. */
  onCapture?: (canvas: HTMLCanvasElement) => void;
}

type CameraState = 'starting' | 'running' | 'denied' | 'missing' | 'insecure' | 'error';

const CAMERA_MESSAGE: Record<Exclude<CameraState, 'starting' | 'running'>, string> = {
  denied: 'Camera access was blocked. Allow it in the address bar, then reload.',
  missing: 'No camera found on this device.',
  insecure: 'The camera needs a secure context. Open this page on localhost or over HTTPS.',
  error: 'The camera could not be started.',
};

export function LiveStage({ assetUrl, onCapture }: LiveStageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const assetRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const { landmarker, status, error } = useFaceLandmarker('VIDEO');
  const [camera, setCamera] = useState<CameraState>('starting');
  const [faceSeen, setFaceSeen] = useState(false);

  // Camera lifecycle. Tracks are stopped on unmount — a live camera left
  // running after navigation keeps the browser's recording indicator on.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      // Yield once before touching state. Every branch below sets it, and a
      // synchronous setState in an effect body cascades renders — React 19
      // rejects it outright.
      await Promise.resolve();
      if (cancelled) return;

      if (!globalThis.isSecureContext) {
        setCamera('insecure');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamera('missing');
        return;
      }

      try {
        // Portrait on a phone, landscape on a laptop. Requesting the wrong
        // orientation returns a letterboxed stream with a small face in the
        // middle — and a small face is the case the detector handles worst.
        const portrait = window.matchMedia('(max-width: 767px)').matches;

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: portrait ? 720 : 1280 },
            height: { ideal: portrait ? 1280 : 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          void video.play();
        }
        setCamera('running');
      } catch (err) {
        if (cancelled) return;
        const name = (err as { name?: string }).name;
        if (name === 'NotAllowedError') setCamera('denied');
        else if (name === 'NotFoundError') setCamera('missing');
        else setCamera('error');
      }
    })();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  // Load the overlay asset once per asset change.
  useEffect(() => {
    let cancelled = false;

    loadImage(assetUrl)
      .then((img) => {
        if (!cancelled) assetRef.current = img;
      })
      .catch(() => {
        if (!cancelled) assetRef.current = null;
      });

    return () => {
      cancelled = true;
    };
  }, [assetUrl]);

  // The render loop. requestVideoFrameCallback fires once per decoded frame,
  // so detection stays in step with the video instead of racing rAF.
  useEffect(() => {
    if (camera !== 'running' || status !== 'ready' || !landmarker) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    let stopped = false;
    let handle = 0;
    let sawFace = false;

    const useFrameCallback = typeof video.requestVideoFrameCallback === 'function';

    const step = (): void => {
      if (stopped) return;

      const asset = assetRef.current;
      const ctx = canvas.getContext('2d');

      if (ctx && video.videoWidth > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // performance.now() rather than Date.now(): this runs in a callback,
        // not during render, and MediaPipe wants a monotonic timestamp.
        const result = landmarker.detectForVideo(video, performance.now());
        const face = result.faceLandmarks[0];

        if (face && asset) {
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
          if (!sawFace) {
            sawFace = true;
            setFaceSeen(true);
          }
        }
      }

      handle = useFrameCallback
        ? video.requestVideoFrameCallback(step)
        : requestAnimationFrame(step);
    };

    handle = useFrameCallback ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step);

    return () => {
      stopped = true;
      if (useFrameCallback) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
    };
  }, [camera, landmarker, status]);

  const problem = camera !== 'starting' && camera !== 'running' ? CAMERA_MESSAGE[camera] : null;

  return (
    <div className="w-full space-y-4">
      {/* Mirrored as a whole so video and canvas flip together — the landmark
          math keeps working in un-mirrored coordinates. */}
      <div
        className="relative mx-auto overflow-hidden rounded-2xl border border-border bg-surface md:rounded-[2rem]"
        style={{ transform: 'scaleX(-1)' }}
      >
        <video ref={videoRef} playsInline muted className="invisible absolute h-px w-px" />
        <canvas ref={canvasRef} className="h-auto w-full" />
      </div>

      {problem ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">{problem}</p>
      ) : status === 'error' ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">{error}</p>
      ) : camera === 'starting' || status === 'loading' ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Starting the camera…
        </p>
      ) : !faceSeen ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Look at the camera
        </p>
      ) : null}

      {onCapture && camera === 'running' ? (
        <button
          type="button"
          onClick={() => canvasRef.current && onCapture(canvasRef.current)}
          className="min-h-[52px] w-full rounded-full bg-brand px-6 py-3.5 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90 md:w-auto"
        >
          Capture
        </button>
      ) : null}
    </div>
  );
}
