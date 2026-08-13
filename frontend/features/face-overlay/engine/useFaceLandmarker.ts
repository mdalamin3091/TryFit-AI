'use client';

import { useEffect, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export type LandmarkerStatus = 'loading' | 'ready' | 'error';
export type RunningMode = 'IMAGE' | 'VIDEO';

// One landmarker per running mode, cached at module scope. Creating one costs
// a WASM instantiation, so remounting a stage must not pay for it again.
const cache = new Map<RunningMode, Promise<FaceLandmarker>>();

function create(runningMode: RunningMode): Promise<FaceLandmarker> {
  const existing = cache.get(runningMode);
  if (existing) return existing;

  const created = FilesetResolver.forVisionTasks('/mediapipe/wasm').then((fileset) =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {
        // Served from our own origin, not the Google CDN — the live feature
        // has to work with the venue network down.
        modelAssetPath: '/mediapipe/face_landmarker.task',
        delegate: 'GPU',
      },
      runningMode,
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: false,
    }),
  );

  cache.set(runningMode, created);
  return created;
}

export interface UseFaceLandmarkerResult {
  landmarker: FaceLandmarker | null;
  status: LandmarkerStatus;
  error: string | null;
}

export function useFaceLandmarker(runningMode: RunningMode): UseFaceLandmarkerResult {
  const [landmarker, setLandmarker] = useState<FaceLandmarker | null>(null);
  const [status, setStatus] = useState<LandmarkerStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    // State is set from the promise callback, never synchronously in the
    // effect body — React 19's set-state-in-effect rule is enforced here.
    create(runningMode)
      .then((instance) => {
        if (cancelled) return;
        setLandmarker(instance);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Drop the rejected promise so a remount retries instead of
        // re-reading the same failure forever.
        cache.delete(runningMode);
        setError(err instanceof Error ? err.message : 'Could not load the face model');
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [runningMode]);

  return { landmarker, status, error };
}
