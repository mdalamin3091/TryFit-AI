import fs from 'fs/promises';
import { Client, handle_file } from '@gradio/client';
import { config } from '../../../config';
import logger from '../../../utils/logger';
import {
  CATEGORY_API_VALUE,
  PHOTO_TYPE_API_VALUE,
  type TryOnInput,
  type TryOnProvider,
} from './provider.types';

const SPACE = 'fashn-ai/fashn-vton-1.5';

export const gradioProvider: TryOnProvider = {
  name: 'gradio',
  async generate(input: TryOnInput): Promise<Buffer> {
    // `token`, not the deprecated `hf_token` alias. Authenticating lifts the
    // shared ZeroGPU quota and gets priority in the Space's queue.
    const options = config.HF_TOKEN ? { token: config.HF_TOKEN as `hf_${string}` } : undefined;
    const client = await Client.connect(SPACE, options);

    const personBlob = new Blob([await fs.readFile(input.personPath)]);
    const garmentBlob = new Blob([await fs.readFile(input.garmentPath)]);

    const result = await client.predict('/try_on', {
      person_image: handle_file(personBlob),
      garment_image: handle_file(garmentBlob),
      category: CATEGORY_API_VALUE[input.category],
      garment_photo_type: PHOTO_TYPE_API_VALUE[input.photoType],
      num_timesteps: 50,
      guidance_scale: 2,
      seed: 42,
      segmentation_free: true,
    });

    const payload = (result.data as Array<{ url?: string } | null>)[0];
    if (!payload?.url) {
      logger.error(`gradio provider returned no url: ${JSON.stringify(result.data).slice(0, 400)}`);
      throw new Error('Try-on service returned no image');
    }

    const res = await fetch(payload.url);
    if (!res.ok) throw new Error(`Failed to download result: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
};
