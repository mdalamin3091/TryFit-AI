import fs from 'fs/promises';
import path from 'path';
import { fal } from '@fal-ai/client';
import { config } from '../../../config';
import {
  CATEGORY_API_VALUE,
  PHOTO_TYPE_API_VALUE,
  type TryOnInput,
  type TryOnProvider,
} from './provider.types';

const MODEL = 'fal-ai/fashn/tryon/v1.6';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

async function toDataUri(filePath: string): Promise<string> {
  const buf = await fs.readFile(filePath);
  const mime = MIME[path.extname(filePath).toLowerCase()] ?? 'image/png';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

export const falProvider: TryOnProvider = {
  name: 'fal',
  async generate(input: TryOnInput): Promise<Buffer> {
    if (!config.FAL_KEY) throw new Error('FAL_KEY is not set');
    fal.config({ credentials: config.FAL_KEY });

    // NOTE: fal's input field names below (model_image, garment_image, category,
    // garment_photo_type, mode) are taken from documentation and have not been
    // verified against a live response — this provider is never called in this
    // plan. Before switching TRYON_PROVIDER=fal in production, check the current
    // input field names at https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api.
    const result = await fal.subscribe(MODEL, {
      input: {
        model_image: await toDataUri(input.personPath),
        garment_image: await toDataUri(input.garmentPath),
        category: CATEGORY_API_VALUE[input.category],
        garment_photo_type: PHOTO_TYPE_API_VALUE[input.photoType],
        mode: 'balanced',
      },
    });

    const url = (result.data as { images?: Array<{ url: string }> }).images?.[0]?.url;
    if (!url) throw new Error('Try-on service returned no image');

    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to download result: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
};
