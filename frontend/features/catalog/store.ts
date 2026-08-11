'use client';

import { create } from 'zustand';

/** Feature-local UI state. Server state lives in React Query, never here. */
interface ProductModalStore {
  openSlug: string | null;
  open: (slug: string) => void;
  close: () => void;
}

export const useProductModalStore = create<ProductModalStore>((set) => ({
  openSlug: null,
  open: (slug) => set({ openSlug: slug }),
  close: () => set({ openSlug: null }),
}));
