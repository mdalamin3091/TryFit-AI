import { test, expect } from '@playwright/test';
import {
  OVERLAY_BROW_OFFSET_RATIO,
  OVERLAY_WIDTH_RATIO,
  placeOverlay,
  type Point,
} from '@/features/face-overlay';

const FRAME = { width: 1000, height: 1000 };
const ASSET = { width: 1000, height: 340 };

/** Eye corners on a level face, 200px apart, centred. */
const LEVEL_LEFT: Point = { x: 0.4, y: 0.5 };
const LEVEL_RIGHT: Point = { x: 0.6, y: 0.5 };

test.describe('overlay placement', () => {
  test('is centred between the eyes on a level face', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    expect(placement.x).toBeCloseTo(500, 5);
    expect(placement.angle).toBeCloseTo(0, 5);
  });

  test('scales with eye distance, not with frame size', () => {
    const near = placeOverlay({ x: 0.45, y: 0.5 }, { x: 0.55, y: 0.5 }, FRAME, ASSET);
    const far = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    // Twice the eye separation, twice the frame width — this is what keeps the
    // glasses fitting as the shopper moves toward the camera.
    expect(far.width).toBeCloseTo(near.width * 2, 5);
    expect(far.width).toBeCloseTo(200 * OVERLAY_WIDTH_RATIO, 5);
  });

  test('preserves the asset aspect ratio', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    expect(placement.height / placement.width).toBeCloseTo(ASSET.height / ASSET.width, 5);
  });

  test('rolls with a tilted head', () => {
    // Right eye lower than the left: a head tilted clockwise in image space.
    const placement = placeOverlay({ x: 0.4, y: 0.45 }, { x: 0.6, y: 0.55 }, FRAME, ASSET);

    expect(placement.angle).toBeGreaterThan(0);
    expect(placement.angle).toBeCloseTo(Math.atan2(100, 200), 5);
  });

  test('gives the same placement whichever order the landmarks arrive in', () => {
    const forward = placeOverlay({ x: 0.4, y: 0.45 }, { x: 0.6, y: 0.55 }, FRAME, ASSET);
    const swapped = placeOverlay({ x: 0.6, y: 0.55 }, { x: 0.4, y: 0.45 }, FRAME, ASSET);

    // Which mesh index lands on which side depends on mirroring and head turn.
    // Without the internal sort, a swap flips the angle by pi and the glasses
    // render upside down — this is the test that catches it.
    expect(swapped.angle).toBeCloseTo(forward.angle, 10);
    expect(swapped.x).toBeCloseTo(forward.x, 10);
    expect(swapped.y).toBeCloseTo(forward.y, 10);
  });

  test('never rolls beyond a quarter turn', () => {
    for (const dy of [-0.4, -0.1, 0, 0.1, 0.4]) {
      const placement = placeOverlay(
        { x: 0.4, y: 0.5 - dy / 2 },
        { x: 0.6, y: 0.5 + dy / 2 },
        FRAME,
        ASSET,
      );
      expect(Math.abs(placement.angle)).toBeLessThan(Math.PI / 2);
    }
  });

  test('sits above the eye line, toward the brow', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    // Canvas y grows downward, so "up" is a smaller y than the eye line's 500.
    expect(placement.y).toBeLessThan(500);
  });

  test('lifts by the tuned fraction of the overlay width, not more', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    // The first tuning pass sat the frames on the brow instead of on the eyes.
    // Pinning the magnitude — not just the sign — is what catches that, since
    // "above the eye line" stays true however far above it drifts.
    expect(500 - placement.y).toBeCloseTo(placement.width * OVERLAY_BROW_OFFSET_RATIO, 5);
    expect(OVERLAY_BROW_OFFSET_RATIO).toBeLessThan(0.05);
  });

  test('the lift scales with the face, so it holds at any distance', () => {
    const near = placeOverlay({ x: 0.35, y: 0.5 }, { x: 0.65, y: 0.5 }, FRAME, ASSET);
    const far = placeOverlay({ x: 0.45, y: 0.5 }, { x: 0.55, y: 0.5 }, FRAME, ASSET);

    // A pixel constant would read as correct at one distance and wrong at every
    // other. Three times the eye separation, three times the lift.
    expect(500 - near.y).toBeCloseTo((500 - far.y) * 3, 5);
  });
});
