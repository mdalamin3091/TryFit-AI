import type { GarmentCategory } from '../../generated/client';

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  price: string;
  category: string;
  imageUrl: string;
  garmentCategory: GarmentCategory;
}

export interface ProductDetail extends ProductSummary {
  description: string;
}
