'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { getQueryClient } from '@/lib/get-query-client';

/**
 * Context wiring only — no QueryClient configuration here.
 * All QueryClient options live in lib/get-query-client.ts (single source of truth).
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  return (
    // Dark is the product's signature and stays the default. Deliberately not
    // following the OS: the demo runs on a phone whose system theme is not
    // ours to predict, and a judge's light-mode handset should not decide what
    // the product looks like. The toggle is the only thing that changes it.
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  );
}
