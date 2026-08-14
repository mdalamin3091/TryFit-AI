import { test, expect } from '@playwright/test';
import {
  OVERLAY_EYE_OFFSET_RATIO,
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

  test('sits just below the eye line, where worn glasses rest', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    // Canvas y grows downward, so "below" is a larger y than the eye line's 500.
    // Two tuning passes put the frames on the brow before a rendered comparison
    // settled this, so the direction is worth asserting outright.
    expect(placement.y).toBeGreaterThan(500);
  });

  test('offsets by the tuned fraction of the overlay width, not more', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    // Pinning the magnitude, not just the side of the eye line — "below" stays
    // true however far below it drifts.
    expect(placement.y - 500).toBeCloseTo(placement.width * -OVERLAY_EYE_OFFSET_RATIO, 5);
    // Past roughly a twentieth of the width the frames slide down the nose.
    expect(Math.abs(OVERLAY_EYE_OFFSET_RATIO)).toBeLessThan(0.05);
  });

  test('the offset scales with the face, so it holds at any distance', () => {
    const near = placeOverlay({ x: 0.35, y: 0.5 }, { x: 0.65, y: 0.5 }, FRAME, ASSET);
    const far = placeOverlay({ x: 0.45, y: 0.5 }, { x: 0.55, y: 0.5 }, FRAME, ASSET);

    // A pixel constant would read as correct at one distance and wrong at every
    // other. Three times the eye separation, three times the offset.
    expect(near.y - 500).toBeCloseTo((far.y - 500) * 3, 5);
  });

  test('the offset follows the head, not the image, on a tilted face', () => {
    // A 45deg head tilt. The offset runs along the head's own axis, so it must
    // pick up an x component — pushing straight down the image instead would
    // slide the frames off a tilted face.
    const placement = placeOverlay({ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.6 }, FRAME, ASSET);

    expect(placement.x).not.toBeCloseTo(500, 1);
    expect(Math.hypot(placement.x - 500, placement.y - 500)).toBeCloseTo(
      placement.width * Math.abs(OVERLAY_EYE_OFFSET_RATIO),
      5,
    );
  });
});
