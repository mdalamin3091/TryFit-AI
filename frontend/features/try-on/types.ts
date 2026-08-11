// Mirrors backend/src/modules/try-on/try-on.types.ts and preset-model.types.ts

export type TryOnStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type GarmentCategory = 'tops' | 'bottoms' | 'one_pieces';
export type PersonSource = 'upload' | 'preset';
export type GarmentSource = 'upload' | 'catalog';

export interface TryOnJob {
  id: string;
  status: TryOnStatus;
  resultUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface PresetModel {
  id: string;
  label: string;
  imageUrl: string;
}

export interface CreateTryOnPayload {
  personSource: PersonSource;
  presetModelId?: string;
  personImage?: File;
  garmentSource: GarmentSource;
  productId?: string;
  garmentImage?: File;
  garmentCategory?: GarmentCategory;
}
