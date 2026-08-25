/*
 * Turns transparent-PNG eyewear cutouts into the two assets each catalog row
 * needs: a face-overlay asset and a product card image.
 *
 * This is the sibling of prepare-overlay.ts, which starts from stock
 * photography shot on white. These inputs already have an alpha channel, so
 * there is no background to knock out and no mirrored reflection to cut off —
 * only padding to remove.
 *
 * The padding matters more than it looks. placeOverlay scales the asset so its
 * *full width* spans a multiple of the eye-corner distance, so any transparent
 * margin shrinks the frame against the face, and an uneven top/bottom margin
 * slides it off the eye line. Measured on the raw inputs, the margins ran to
 * 15% horizontally and 75% vertically — enough to put a pair of glasses on
 * someone's chin.
 *
 * Usage:
 *   npx tsx scripts/import-overlay-cutouts.ts
 *
 * Every PNG in scripts/raw becomes one catalog row, numbered by filename
 * order: the first is eyewear-01, the second eyewear-02, and so on. Adding a
 * frame means dropping a cutout in that directory, re-running, and adding the
 * matching row to prisma/seed.ts. Outputs land in uploads/overlays and
 * uploads/products under the same name; the raws are tracked alongside them so
 * the whole set can be regenerated after a geometry change.
 *
 * Output names are deliberately NOT the input names. An asset that changes
 * while keeping its URL is served stale by every cache in the path — the
 * browser, Next's image optimizer, any CDN — and the first version of this
 * catalog shipped three cards that still rendered their replaced artwork.
 */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

/** Output width of the overlay asset. Only the aspect ratio reaches the
 *  engine, but a fixed width keeps every asset the same weight. */
const OVERLAY_WIDTH = 1000;

/*
 * Product card geometry: 4:5 portrait, matching the garment photography
 * already in the catalog.
 *
 * The background is the light palette's warm bone rather than the dark
 * palette's ink, because most of this eyewear is black. The three cards this
 * set replaces were shot on black and read as empty rectangles in the light
 * theme — a documented known issue. A bone card carries dark frames in both
 * themes, and nothing in the set is light enough to disappear against it.
 */
const CARD_WIDTH = 1000;
const CARD_HEIGHT = 1250;
const CARD_BACKGROUND = { r: 236, g: 229, b: 217, alpha: 1 };
/** How much of the card's width the frame spans. Enough to read as a product
 *  shot rather than a cutout floating in space. */
const CARD_FRAME_RATIO = 0.78;

/** Alpha at or below this counts as background when trimming. */
const ALPHA_THRESHOLD = 8;

const RAW_DIR = path.join(__dirname, 'raw');
const OVERLAY_DIR = path.join(__dirname, '..', 'uploads', 'overlays');
const PRODUCT_DIR = path.join(__dirname, '..', 'uploads', 'products');

/** Numbered so the set sorts correctly past nine frames. */
function outputName(index: number): string {
  return `eyewear-${String(index + 1).padStart(2, '0')}.png`;
}

async function main(): Promise<void> {
  const sources = fs
    .readdirSync(RAW_DIR)
    .filter((file) => file.toLowerCase().endsWith('.png'))
    .sort();

  if (sources.length === 0) throw new Error(`no PNG cutouts in ${RAW_DIR}`);

  // Clear the previous generation first. Without this, dropping a cutout from
  // scripts/raw leaves its rendered assets behind, and the next run renumbers
  // everything after it onto files that already exist — half the catalog
  // silently keeps the old artwork under a name that now means something else.
  for (const dir of [OVERLAY_DIR, PRODUCT_DIR]) {
    // uploads/overlays holds nothing but these assets, so removing the last
    // one takes the directory with it — git does not track empty directories.
    fs.mkdirSync(dir, { recursive: true });

    for (const file of fs.readdirSync(dir)) {
      if (/^eyewear-\d+\.png$/.test(file)) fs.unlinkSync(path.join(dir, file));
    }
  }

  for (const [index, source] of sources.entries()) {
    const file = outputName(index);

    // Trim against the alpha channel, then resize by width alone so the
    // height follows the frame's own aspect ratio. Fixing both dimensions
    // would reintroduce the padding this exists to remove.
    const overlay = await sharp(path.join(RAW_DIR, source))
      .trim({ threshold: ALPHA_THRESHOLD })
      .resize({ width: OVERLAY_WIDTH })
      .png()
      .toBuffer();

    await sharp(overlay).toFile(path.join(OVERLAY_DIR, file));

    const frame = await sharp(overlay)
      .resize({ width: Math.round(CARD_WIDTH * CARD_FRAME_RATIO) })
      .toBuffer();

    await sharp({
      create: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        channels: 4,
        background: CARD_BACKGROUND,
      },
    })
      .composite([{ input: frame, gravity: 'centre' }])
      .png()
      .toFile(path.join(PRODUCT_DIR, file));

    const { width, height } = await sharp(overlay).metadata();
    console.log(`${source} -> ${file} (overlay ${width}x${height})`);
  }

  console.log(`${sources.length} cutouts imported`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
