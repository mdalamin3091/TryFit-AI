'use client';

import { cn } from '@/lib/utils';
import type { OverlayOption } from '../types';

interface OverlayPickerProps {
  options: OverlayOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function OverlayPicker({ options, selectedId, onSelect }: OverlayPickerProps) {
  if (options.length < 2) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onSelect(option.id)}
          className={cn(
            'rounded-full border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors',
            option.id === selectedId
              ? 'border-brand text-brand'
              : 'border-border text-muted hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
