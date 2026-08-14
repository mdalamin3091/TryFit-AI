import { z } from 'zod';

export const signInSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80).optional(),
});

export const connectStoreSchema = z.object({
  platform: z.enum(['shopify', 'woocommerce', 'custom']),
  storeName: z.string().min(1).max(80),
});

export type SignInBody = z.infer<typeof signInSchema>;
export type ConnectStoreBody = z.infer<typeof connectStoreSchema>;
