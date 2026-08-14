// Mirrors backend/src/modules/product/product.types.ts — no codegen, so both
// sides change together.
import type { GarmentCategory } from '@/features/try-on';

export type TryOnMode = 'photo' | 'live';
export type TryOnEngine = 'fashn_vton' | 'face_overlay';
export type TryOnCategory = 'clothing' | 'eyewear';
export type OverlayAnchor = 'eyes';

export interface ModeCapability {
  /** Whether the platform has an engine for this mode + category at all. */
  supported: boolean;
  /** supported AND the merchant left the switch on. Render from this. */
  enabled: boolean;
  engine: TryOnEngine | null;
}

export interface ProductCapabilities {
  photo: ModeCapability;
  live: ModeCapability;
}

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  /** Decimal on the server — kept as a string so precision survives JSON. */
  price: string;
  category: string;
  imageUrl: string;
  garmentCategory: GarmentCategory | null;
  tryOnCategory: TryOnCategory;
  capabilities: ProductCapabilities;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  overlayAssetUrl: string | null;
  overlayAnchor: OverlayAnchor | null;
}
