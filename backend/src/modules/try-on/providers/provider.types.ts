import type { GarmentCategory, GarmentPhotoType } from '../../../generated/client';

export interface TryOnInput {
  personPath: string;
  garmentPath: string;
  category: GarmentCategory;
  photoType: GarmentPhotoType;
}

export interface TryOnProvider {
  readonly name: string;
  generate(input: TryOnInput): Promise<Buffer>;
}

/** Prisma enum -> the string the external APIs expect. */
export const CATEGORY_API_VALUE: Record<GarmentCategory, 'tops' | 'bottoms' | 'one-pieces'> = {
  tops: 'tops',
  bottoms: 'bottoms',
  one_pieces: 'one-pieces',
};

export const PHOTO_TYPE_API_VALUE: Record<GarmentPhotoType, 'flat-lay' | 'model'> = {
  flat_lay: 'flat-lay',
  model: 'model',
};
