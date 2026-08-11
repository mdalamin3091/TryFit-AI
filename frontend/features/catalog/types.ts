// Mirrors backend/src/modules/product/product.types.ts
import type { GarmentCategory } from '@/features/try-on';

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  /** Decimal on the server — kept as a string so precision survives JSON. */
  price: string;
  category: string;
  imageUrl: string;
  garmentCategory: GarmentCategory;
}

export interface ProductDetail extends ProductSummary {
  description: string;
}
