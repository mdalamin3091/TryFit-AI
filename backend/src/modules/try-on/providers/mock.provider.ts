import sharp from 'sharp';
import type { TryOnInput, TryOnProvider } from './provider.types';

const WIDTH = 768;
const HEIGHT = 1152;
const INSET_W = 260;

const watermark = Buffer.from(`
  <svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <text x="24" y="${HEIGHT - 28}" font-family="sans-serif" font-size="34"
          fill="#ffffff" opacity="0.75">MOCK TRY-ON</text>
  </svg>`);

/**
 * Free, offline, deterministic stand-in: the person photo with the garment
 * pasted in the corner. Proves the whole pipeline without spending money.
 */
export const mockProvider: TryOnProvider = {
  name: 'mock',
  async generate(input: TryOnInput): Promise<Buffer> {
    const base = sharp(input.personPath).resize(WIDTH, HEIGHT, { fit: 'cover' });

    const inset = await sharp(input.garmentPath)
      .resize(INSET_W, Math.round((INSET_W * 4) / 3), { fit: 'cover' })
      .png()
      .toBuffer();

    return base
      .composite([
        { input: inset, top: HEIGHT - Math.round((INSET_W * 4) / 3) - 90, left: WIDTH - INSET_W - 24 },
        { input: watermark, top: 0, left: 0 },
      ])
      .png()
      .toBuffer();
  },
};
