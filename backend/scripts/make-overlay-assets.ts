/*
 * Generates the eyewear catalog as vector art: three transparent overlay PNGs
 * plus three catalog shots.
 *
 * This is the fallback for when sourcing photographic front-on PNGs stalls, and
 * it is also the safety net for the demo — the output is guaranteed to have real
 * alpha, a tight crop, and a level frame, which is exactly what the placement
 * maths assumes. Photographic assets look better; these always work.
 *
 * Usage:
 *   npx tsx scripts/make-overlay-assets.ts
 */
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

/** Overlay canvas. Width is what the placement maths scales by. */
const W = 1000;
const H = 380;

interface Style {
  name: string;
  label: string;
  /** Lens fill, semi-transparent so the eyes read through it like real tint. */
  lens: string;
  lensOpacity: number;
  /** Frame metal or acetate. */
  rim: string;
  rimWidth: number;
  /** Corner radius on the lens rectangle: 0 is square, 110 is round. */
  radius: number;
}

const STYLES: Style[] = [
  {
    name: 'sunglasses0',
    label: 'Brass-Rim Round',
    lens: '#1b2733',
    lensOpacity: 0.82,
    rim: '#d9be8b',
    rimWidth: 14,
    radius: 110,
  },
  {
    name: 'sunglasses1',
    label: 'Square Tortoise',
    lens: '#3b2a1c',
    lensOpacity: 0.78,
    rim: '#8a6234',
    rimWidth: 26,
    radius: 24,
  },
  {
    name: 'sunglasses2',
    label: 'Bone Oval',
    lens: '#101c2b',
    lensOpacity: 0.85,
    rim: '#e6e0d4',
    rimWidth: 22,
    radius: 105,
  },
];

/**
 * One pair of frames, centred, spanning the full canvas width.
 *
 * The temples run to the very edge on both sides: the engine scales this by
 * eye-corner distance, so any transparent margin here would read as a frame
 * that is too small for the face.
 */
function framesSvg(style: Style): string {
  const { lens, lensOpacity, rim, rimWidth: sw, radius } = style;

  const lensW = 360;
  const lensH = 230;
  const lensY = 70;
  const leftX = 70;
  const rightX = W - leftX - lensW;
  const bridgeY = lensY + lensH / 2 - 14;
  const templeY = lensY + 34;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <g fill="none" stroke="${rim}" stroke-width="${sw}" stroke-linecap="round">
    <!-- temples, reaching the canvas edge on both sides -->
    <path d="M0 ${templeY - 12} L${leftX} ${templeY + 6}" />
    <path d="M${W} ${templeY - 12} L${W - leftX} ${templeY + 6}" />
    <!-- bridge -->
    <path d="M${leftX + lensW} ${bridgeY} q ${(rightX - leftX - lensW) / 2} -26 ${rightX - leftX - lensW} 0" />
  </g>

  <!-- lenses: fill first, rim stroked over it so the join stays crisp -->
  <g>
    <rect x="${leftX}" y="${lensY}" width="${lensW}" height="${lensH}" rx="${radius}"
          fill="${lens}" fill-opacity="${lensOpacity}" />
    <rect x="${rightX}" y="${lensY}" width="${lensW}" height="${lensH}" rx="${radius}"
          fill="${lens}" fill-opacity="${lensOpacity}" />
  </g>
  <g fill="none" stroke="${rim}" stroke-width="${sw}">
    <rect x="${leftX}" y="${lensY}" width="${lensW}" height="${lensH}" rx="${radius}" />
    <rect x="${rightX}" y="${lensY}" width="${lensW}" height="${lensH}" rx="${radius}" />
  </g>

  <!-- a single highlight sweep so the lens does not read as flat paint -->
  <g opacity="0.16">
    <path d="M${leftX + 30} ${lensY + lensH - 20} L${leftX + 150} ${lensY + 14}
             L${leftX + 205} ${lensY + 14} L${leftX + 85} ${lensY + lensH - 20} Z" fill="#ffffff" />
    <path d="M${rightX + 30} ${lensY + lensH - 20} L${rightX + 150} ${lensY + 14}
             L${rightX + 205} ${lensY + 14} L${rightX + 85} ${lensY + lensH - 20} Z" fill="#ffffff" />
  </g>
</svg>`;
}

/** The grid/PDP shot: the same frames on the app's surface colour. */
async function catalogShot(overlay: Buffer): Promise<Buffer> {
  const cardW = 1000;
  const cardH = 1250;
  const framed = await sharp(overlay).resize({ width: 820 }).toBuffer();
  const meta = await sharp(framed).metadata();

  return sharp({
    create: { width: cardW, height: cardH, channels: 4, background: '#17161b' },
  })
    .composite([
      { input: framed, top: Math.round((cardH - (meta.height ?? 0)) / 2), left: 90 },
    ])
    .png()
    .toBuffer();
}

async function main(): Promise<void> {
  const root = process.cwd();
  const overlayDir = path.join(root, 'uploads', 'overlays');
  const productDir = path.join(root, 'uploads', 'products');

  await fs.mkdir(overlayDir, { recursive: true });
  await fs.mkdir(productDir, { recursive: true });

  for (const style of STYLES) {
    const overlay = await sharp(Buffer.from(framesSvg(style))).png().toBuffer();
    await fs.writeFile(path.join(overlayDir, `${style.name}.png`), overlay);
    await fs.writeFile(path.join(productDir, `${style.name}.png`), await catalogShot(overlay));
    console.log(`${style.name}  ${style.label}`);
  }

  console.log(`\nwrote ${STYLES.length} overlays -> uploads/overlays`);
  console.log(`wrote ${STYLES.length} catalog shots -> uploads/products`);
}

void main();
