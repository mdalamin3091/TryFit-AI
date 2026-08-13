import type { TryOnMode } from '@/features/catalog';

export interface OverlayOption {
  id: string;
  label: string;
  /** Transparent PNG, cropped tight to the frame. */
  assetUrl: string;
}

export interface OverlayEventInput {
  productId?: string | undefined;
  mode: TryOnMode;
  type: 'started' | 'completed' | 'failed';
}
