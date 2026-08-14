import type {
  GarmentCategory,
  GarmentPhotoType,
  GarmentSource,
  PersonSource,
  TryOnStatus,
} from '../../generated/client';

export interface CreateJobInput {
  personSource: PersonSource;
  presetModelId?: string | undefined;
  personImagePath?: string | undefined;
  garmentSource: GarmentSource;
  productId?: string | undefined;
  garmentImagePath?: string | undefined;
  garmentCategory?: GarmentCategory | undefined;
  garmentPhotoType: GarmentPhotoType;
  userId?: string | undefined;
}

export interface TryOnJobResponse {
  id: string;
  status: TryOnStatus;
  resultUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
}
