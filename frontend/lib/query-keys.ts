/**
 * Central registry for all React Query cache keys.
 * Every feature reads keys from here — no inline key arrays anywhere else.
 */
export const queryKeys = {
  products: {
    list: () => ['products', 'list'] as const,
    details: () => ['products', 'detail'] as const,
    detail: (slug: string) => ['products', 'detail', slug] as const,
  },
  presetModels: {
    list: () => ['preset-models', 'list'] as const,
  },
  tryOn: {
    detail: (id: string) => ['try-on', id] as const,
  },
  merchant: {
    summary: () => ['merchant', 'summary'] as const,
  },
  user: ['user'] as const,
  history: ['try-on', 'history'] as const,
} as const;
