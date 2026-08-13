'use client';

import type { ProductCapabilities, TryOnMode } from '@/features/catalog';
import { cn } from '@/lib/utils';

interface CapabilityActionsProps {
  capabilities: ProductCapabilities;
  activeMode: TryOnMode | null;
  onSelect: (mode: TryOnMode) => void;
}

const MODE_LABEL: Record<TryOnMode, string> = {
  photo: 'Try on with a photo',
  live: 'Try live · camera',
};

/**
 * The router made visible. This component knows nothing about clothing or
 * eyewear — it renders one button per enabled mode. A garment yields one
 * button, sunglasses yield two, and a new product type needs no change here.
 */
export function CapabilityActions({ capabilities, activeMode, onSelect }: CapabilityActionsProps) {
  const modes = (['photo', 'live'] as const).filter((mode) => capabilities[mode].enabled);

  if (modes.length === 0) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
        Try-on unavailable for this piece
      </p>
    );
  }

  return (
    // Side by side on a phone so both modes fit one thumb row; stacked full
    // width from md up.
    <div className="flex gap-3 md:block md:space-y-3">
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => onSelect(mode)}
          className={cn(
            // min-h-[52px] is the floor the mobile tests assert against.
            'min-h-[52px] flex-1 rounded-full px-4 py-4 font-mono text-[10px] uppercase tracking-[0.2em] transition-colors md:w-full md:text-[11px] md:tracking-[0.28em]',
            activeMode === mode
              ? 'bg-brand text-brand-foreground'
              : 'border border-border text-foreground hover:border-brand hover:text-brand',
          )}
        >
          {MODE_LABEL[mode]}
        </button>
      ))}
    </div>
  );
}
