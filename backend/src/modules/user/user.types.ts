export interface UserResponse {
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
