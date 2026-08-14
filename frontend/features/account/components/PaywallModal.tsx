'use client';

import Link from 'next/link';

interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Shown the moment a generation fails for lack of credits, in place of the
 * generic error string useTryOnJob would otherwise surface. This is the
 * paywall becoming visible — the demo turning into a product.
 */
export function PaywallModal({ open, onClose }: PaywallModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Out of credits"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4"
    >
      <div className="flex w-full max-w-sm flex-col gap-5 rounded-2xl border border-border bg-surface p-6 text-center">
        <h2 className="font-display text-2xl leading-tight">
          You&apos;ve used your free try-ons
        </h2>
        <p className="text-sm leading-relaxed text-muted">
          Upgrade to keep fitting garments on yourself and your shoppers.
        </p>
        <div className="flex flex-col gap-3">
          <Link
            href="/pricing"
            className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-brand px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90"
          >
            See plans
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] rounded-full border border-border px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-foreground transition-colors hover:bg-surface-hover"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
