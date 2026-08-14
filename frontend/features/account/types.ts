// Mirrors backend/src/modules/user/user.types.ts — copy by hand, no codegen.

import type { TryOnStatus } from '@/features/try-on';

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

// Mirrors backend/src/modules/try-on/try-on.types.ts GET /try-on/history response.
export interface HistoryEntry {
  id: string;
  status: TryOnStatus;
  resultUrl: string | null;
  productName: string | null;
  createdAt: string;
}
