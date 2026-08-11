import { config } from '../../../config';
import { falProvider } from './fal.provider';
import { gradioProvider } from './gradio.provider';
import { mockProvider } from './mock.provider';
import type { TryOnProvider } from './provider.types';

export function getTryOnProvider(): TryOnProvider {
  switch (config.TRYON_PROVIDER) {
    case 'fal':
      return falProvider;
    case 'gradio':
      return gradioProvider;
    case 'mock':
      return mockProvider;
    default:
      throw new Error(`Unknown TRYON_PROVIDER: ${config.TRYON_PROVIDER}`);
  }
}

export type { TryOnProvider, TryOnInput } from './provider.types';
