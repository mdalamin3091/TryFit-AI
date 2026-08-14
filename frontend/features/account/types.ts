// Mirrors backend/src/modules/user/user.types.ts — copy by hand, no codegen.

export interface User {
  id: string;
  email: string;
  name: string | null;
  credits: number;
  plan: string;
  storePlatform: string | null;
  storeName: string | null;
  apiKey: string | null;
}

export type StorePlatform = 'shopify' | 'woocommerce' | 'custom';
