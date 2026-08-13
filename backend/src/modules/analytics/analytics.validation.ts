import { z } from 'zod';

export const createEventSchema = z.object({
  productId: z.string().uuid().optional(),
  mode: z.enum(['photo', 'live']),
  engine: z.enum(['fashn_vton', 'face_overlay']),
  type: z.enum(['started', 'completed', 'failed']),
});

export type CreateEventBody = z.infer<typeof createEventSchema>;
