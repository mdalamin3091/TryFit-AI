import { z } from 'zod';

export const createTryOnSchema = z
  .object({
    personSource: z.enum(['upload', 'preset']),
    presetModelId: z.string().uuid().optional(),
    garmentSource: z.enum(['upload', 'catalog']),
    productId: z.string().uuid().optional(),
    garmentCategory: z.enum(['tops', 'bottoms', 'one_pieces']).optional(),
    garmentPhotoType: z.enum(['flat_lay', 'model']).default('flat_lay'),
  })
  .refine((v) => v.personSource !== 'preset' || Boolean(v.presetModelId), {
    message: 'presetModelId is required when personSource is preset',
    path: ['presetModelId'],
  })
  .refine((v) => v.garmentSource !== 'catalog' || Boolean(v.productId), {
    message: 'productId is required when garmentSource is catalog',
    path: ['productId'],
  })
  .refine((v) => v.garmentSource !== 'upload' || Boolean(v.garmentCategory), {
    message: 'garmentCategory is required when uploading your own garment',
    path: ['garmentCategory'],
  });

export type CreateTryOnBody = z.infer<typeof createTryOnSchema>;
