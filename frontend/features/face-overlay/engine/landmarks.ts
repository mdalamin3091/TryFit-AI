/**
 * Pure placement math for face-anchored overlays. No React, no DOM, no
 * MediaPipe import — this is the only place the geometry lives, so it can be
 * reasoned about and tuned against a single still frame.
 */

export interface Point {
  /** Normalised to the frame, 0..1 — MediaPipe's native output. */
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface OverlayPlacement {
  /** Centre of the overlay, in frame pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Roll, in radians, measured along the eye line. */
  angle: number;
}

/** Outer eye corners in MediaPipe's 478-point face mesh. */
export const LEFT_EYE_OUTER = 33;
export const RIGHT_EYE_OUTER = 263;

/**
 * Frame width as a multiple of outer-corner eye distance.
 *
 * Tuned by eye against real photographs: 1.6 rendered visibly narrow, so the
 * frames sat inside the face rather than spanning it.
 */
export const OVERLAY_WIDTH_RATIO = 1.8;

/**
 * How far up the frame sits from the eye line, as a fraction of its width.
 *
 * A fraction rather than a pixel count on purpose: the lift has to scale with
 * the face, or it reads as correct at one distance and wrong at every other.
 *
 * Tuned against a real front-on portrait. 0.06 sat the frames on the brow
 * rather than on the eyes — about 2-3px too high on a 142px-wide overlay,
 * which is where 0.042 comes from.
 */
export const OVERLAY_BROW_OFFSET_RATIO = 0.042;

/**
 * Places an overlay across the eye line.
 *
 * The two landmarks are sorted by x before the angle is taken. Which mesh
 * index is on which side of the image depends on mirroring and on which way
 * the head is turned; without the sort a swap flips the angle by pi and the
 * glasses render upside down. Sorting keeps roll inside (-90deg, 90deg).
 */
export function placeOverlay(a: Point, b: Point, frame: Size, asset: Size): OverlayPlacement {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];

  const lx = left.x * frame.width;
  const ly = left.y * frame.height;
  const rx = right.x * frame.width;
  const ry = right.y * frame.height;

  const dx = rx - lx;
  const dy = ry - ly;
  const eyeDistance = Math.hypot(dx, dy);

  const width = eyeDistance * OVERLAY_WIDTH_RATIO;
  const height = width * (asset.height / asset.width);
  const angle = Math.atan2(dy, dx);

  // Perpendicular to the eye line, pointing toward the brow. Rotating the unit
  // eye vector by -90deg gives (dy, -dx) / d.
  const px = dy / eyeDistance;
  const py = -dx / eyeDistance;
  const offset = width * OVERLAY_BROW_OFFSET_RATIO;

  return {
    x: (lx + rx) / 2 + px * offset,
    y: (ly + ry) / 2 + py * offset,
    width,
    height,
    angle,
  };
}
