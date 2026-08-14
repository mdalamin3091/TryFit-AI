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
 * Reads scripts/raw/<source>, writes uploads/overlays/<file> and
 * uploads/products/<file>. The raw cutouts are tracked alongside the outputs
 * so the catalog can be regenerated after a geometry change — re-run this
 * rather than hand-editing either image.
 */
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

interface Cutout {
  source: string;
  file: string;
}

/*
 * Ordered so index 0 is the aviator: it is the slug every test reaches for
 * (`gold-rim-aviator-sunglasses`) and the asset /overlay-check renders.
 */
const CUTOUTS: Cutout[] = [
  { source: 'sunglass3.png', file: 'sunglasses0.png' },
  { source: 'sunglass4.png', file: 'sunglasses1.png' },
  { source: 'sunglass2.png', file: 'sunglasses2.png' },
  { source: 'sunglass0.png', file: 'sunglasses3.png' },
  { source: 'sunglass1.png', file: 'sunglasses4.png' },
  { source: 'sunglass5.png', file: 'sunglasses5.png' },
];

const RAW_DIR = path.join(__dirname, 'raw');
const OVERLAY_DIR = path.join(__dirname, '..', 'uploads', 'overlays');
const PRODUCT_DIR = path.join(__dirname, '..', 'uploads', 'products');

async function main(): Promise<void> {
  for (const cutout of CUTOUTS) {
    const input = path.join(RAW_DIR, cutout.source);

    // Trim against the alpha channel, then resize by width alone so the
    // height follows the frame's own aspect ratio. Fixing both dimensions
    // would reintroduce the padding this exists to remove.
    const overlay = await sharp(input)
      .trim({ threshold: ALPHA_THRESHOLD })
      .resize({ width: OVERLAY_WIDTH })
      .png()
      .toBuffer();

    await sharp(overlay).toFile(path.join(OVERLAY_DIR, cutout.file));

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
      .toFile(path.join(PRODUCT_DIR, cutout.file));

    const { width, height } = await sharp(overlay).metadata();
    console.log(`${cutout.source} -> ${cutout.file} (overlay ${width}x${height})`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
