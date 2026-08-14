'use client';

interface PaymentsModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Every plan button on the pricing page opens this instead of a checkout
 * flow. Mirrors PaywallModal's dialog structure and classes — same design
 * language, same honesty instinct: a fake checkout a judge pokes costs far
 * more credibility than a plain statement that payments aren't wired up.
 */
export function PaymentsModal({ open, onClose }: PaymentsModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Payments not available"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4"
    >
      <div className="flex w-full max-w-sm flex-col gap-5 rounded-2xl border border-border bg-surface p-6 text-center">
        <h2 className="font-display text-2xl leading-tight">Not quite yet</h2>
        <p className="text-sm leading-relaxed text-muted">
          Payments are not wired up for this demo. This page shows the pricing model, not a live
          checkout.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[52px] rounded-full border border-border px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-foreground transition-colors hover:bg-surface-hover"
        >
          Close
        </button>
      </div>
    </div>
  );
}
