/*
 * Turns a product photo into a face-overlay asset.
 *
 * Stock eyewear photography is shot on white with a mirrored reflection below
 * the frame and generous padding around it. All three break the overlay engine:
 * the background renders as an opaque rectangle over the face, the reflection
 * renders as a second pair of glasses on the cheeks, and the padding shrinks
 * the frame relative to the eyes, because placement scales the asset by
 * eye-corner distance rather than by any absolute size.
 *
 * Usage:
 *   npx tsx scripts/prepare-overlay.ts <input> <output.png> [--threshold 235]
 *
 * Example:
 *   npx tsx scripts/prepare-overlay.ts \
 *     scripts/raw/burberry-front.png uploads/overlays/burberry-aviator.png
 *
 * Do not write to an eyewear-NN.png name. Those belong to
 * import-overlay-cutouts.ts, which deletes and regenerates the whole range
 * from scripts/raw on every run.
 */
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

/** Pixels at or above this on every channel count as background. */
const DEFAULT_WHITE_THRESHOLD = 235;
/** A horizontal band with fewer opaque pixels than this reads as empty. */
const EMPTY_ROW_PIXELS = 4;
/** This many consecutive empty rows ends the frame and starts the reflection. */
const GAP_ROWS = 12;
/** Output width. Only the aspect ratio matters downstream, but a fixed width
 *  keeps every asset consistent and small. */
const OUTPUT_WIDTH = 1000;

interface Bounds {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Finds the frame and ignores anything below the gap that follows it.
 *
 * The reflection is a separate blob further down the image, so the first run of
 * opaque rows is the frame itself — no need to identify the reflection, only to
 * stop before reaching it.
 */
function findFrameBounds(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
): Bounds | null {
  const rowCounts = new Array<number>(height).fill(0);

  for (let y = 0; y < height; y++) {
    let count = 0;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * channels + 3]! > 0) count++;
    }
    rowCounts[y] = count;
  }

  const firstOpaque = rowCounts.findIndex((count) => count > EMPTY_ROW_PIXELS);
  if (firstOpaque === -1) return null;

  let bottom = firstOpaque;
  let gap = 0;
  for (let y = firstOpaque; y < height; y++) {
    if (rowCounts[y]! > EMPTY_ROW_PIXELS) {
      bottom = y;
      gap = 0;
    } else if (++gap >= GAP_ROWS) {
      break;
    }
  }

  let left = width;
  let right = 0;
  for (let y = firstOpaque; y <= bottom; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * channels + 3]! > 0) {
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }

  if (right < left) return null;
  return { top: firstOpaque, bottom, left, right };
}

async function prepare(input: string, output: string, threshold: number): Promise<void> {
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;

  // Knock out the near-white background. A hard threshold rather than a flood
  // fill: these shots have no white *inside* the frame, and the lens and metal
  // are both far from white, so there is nothing to protect.
  let cleared = 0;
  for (let i = 0; i < data.length; i += channels) {
    if (
      data[i]! >= threshold &&
      data[i + 1]! >= threshold &&
      data[i + 2]! >= threshold
    ) {
      data[i + 3] = 0;
      cleared++;
    }
  }

  const bounds = findFrameBounds(data, width, height, channels);
  if (!bounds) {
    throw new Error(
      `No opaque pixels left after thresholding at ${threshold}. ` +
        `The background may be darker than the threshold — try --threshold 200.`,
    );
  }

  const cropWidth = bounds.right - bounds.left + 1;
  const cropHeight = bounds.bottom - bounds.top + 1;

  await fs.mkdir(path.dirname(output), { recursive: true });
  await sharp(data, { raw: { width, height, channels } })
    .extract({ left: bounds.left, top: bounds.top, width: cropWidth, height: cropHeight })
    .resize({ width: OUTPUT_WIDTH })
    .png()
    .toFile(output);

  const pct = ((cleared / (width * height)) * 100).toFixed(1);
  console.log(
    `${path.basename(output)}  ${cropWidth}x${cropHeight} -> ${OUTPUT_WIDTH}px wide  ` +
      `(${pct}% cleared, cropped ${height - cropHeight}px of padding and reflection)`,
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const flagIndex = args.indexOf('--threshold');
  const threshold =
    flagIndex === -1 ? DEFAULT_WHITE_THRESHOLD : Number.parseInt(args[flagIndex + 1] ?? '', 10);

  const positional = args.filter(
    (arg, i) => !arg.startsWith('--') && args[i - 1] !== '--threshold',
  );
  const [input, output] = positional;

  if (!input || !output || Number.isNaN(threshold)) {
    console.error(
      'Usage: npx tsx scripts/prepare-overlay.ts <input> <output.png> [--threshold 235]',
    );
    process.exitCode = 1;
    return;
  }

  await prepare(input, output, threshold);
}

void main();
