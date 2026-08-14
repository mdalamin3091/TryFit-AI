import { z } from 'zod';

export const updateCapabilitiesSchema = z
  .object({
    photoTryOnEnabled: z.boolean().optional(),
    liveTryOnEnabled: z.boolean().optional(),
  })
  .refine((v) => v.photoTryOnEnabled !== undefined || v.liveTryOnEnabled !== undefined, {
    message: 'Provide at least one of photoTryOnEnabled or liveTryOnEnabled',
  });

export type UpdateCapabilitiesBody = z.infer<typeof updateCapabilitiesSchema>;
