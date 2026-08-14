import type {
  GarmentCategory,
  OverlayAnchor,
  TryOnCategory,
  TryOnEngine,
} from '../../generated/client';

export interface ModeCapability {
  /** Whether ENGINE_REGISTRY has an engine for this mode + category. */
  supported: boolean;
  /** supported AND the merchant left the switch on. */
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
