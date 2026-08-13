import type { FaceLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

/**
 * Crops of the upper frame, tried in order until a face is found.
 *
 * Measured, not guessed: over the seven preset photographs, detecting on the
 * full frame found a face in 2 of 7 — the head is a small fraction of a
 * 896x1280 portrait, below what the detector's fixed-size input resolves. This
 * ladder takes it to 4 of 7. The remaining three are mirror selfies with a
 * phone in front of the face, which no crop can recover.
 */
const LADDER = [
  { top: 0, height: 1 },
  { top: 0, height: 0.5 },
  { top: 0, height: 0.3 },
  { top: 0.02, height: 0.2 },
] as const;

/**
 * Finds one face, returning landmarks in FULL-FRAME normalised coordinates.
 *
 * The mapping back out of the crop is the part worth reading twice: MediaPipe
 * normalises to whatever it was handed, so landmarks from a crop are relative
 * to the crop. Passing those straight to placeOverlay would put the glasses in
 * the wrong place by exactly the crop offset.
 */
export function detectFace(
  landmarker: FaceLandmarker,
  source: HTMLImageElement,
): NormalizedLandmark[] | null {
  const fullWidth = source.naturalWidth;
  const fullHeight = source.naturalHeight;

  const work = document.createElement('canvas');
  const ctx = work.getContext('2d');
  if (!ctx) return null;

  for (const rung of LADDER) {
    const sy = Math.round(rung.top * fullHeight);
    const sh = Math.round(rung.height * fullHeight);

    work.width = fullWidth;
    work.height = sh;
    ctx.clearRect(0, 0, fullWidth, sh);
    ctx.drawImage(source, 0, sy, fullWidth, sh, 0, 0, fullWidth, sh);

    const found = landmarker.detect(work).faceLandmarks[0];
    if (found) {
      // x is unchanged — the crop is full width. Only y needs mapping.
      return found.map((point) => ({
        ...point,
        y: (point.y * sh + sy) / fullHeight,
      }));
    }
  }

  return null;
}
