'use client';

import { cn } from '@/lib/utils';

interface SourceTabsProps<T extends string> {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T) => void;
}

/** Underlined segmented control. Mono, tracked, quiet until active. */
export function SourceTabs<T extends string>({ options, value, onChange }: SourceTabsProps<T>) {
  return (
    <div className="flex items-center gap-6 border-b border-border">
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              'relative -mb-px pb-2.5 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors',
              active ? 'text-brand' : 'text-muted hover:text-foreground',
            )}
          >
            {option.label}
            <span
              aria-hidden
              className={cn(
                'absolute inset-x-0 -bottom-px h-px transition-colors',
                active ? 'bg-brand' : 'bg-transparent',
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
