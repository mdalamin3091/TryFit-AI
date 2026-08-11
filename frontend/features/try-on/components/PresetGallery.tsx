'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { usePresetModels } from '../hooks/usePresetModels';

interface PresetGalleryProps {
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function PresetGallery({ selectedId, onSelect }: PresetGalleryProps) {
  const { data, isPending, error } = usePresetModels();

  if (error) return <p className="text-sm text-danger">{(error as Error).message}</p>;

  if (isPending) {
    return (
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-lg bg-surface" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-2">
      {data.map((preset) => {
        const selected = selectedId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect(preset.id)}
            aria-label={preset.label}
            aria-pressed={selected}
            className={cn(
              'group relative aspect-[3/4] overflow-hidden rounded-lg border transition-all',
              selected
                ? 'border-brand'
                : 'border-transparent opacity-70 hover:opacity-100 hover:border-border',
            )}
          >
            <Image
              src={preset.imageUrl}
              alt={preset.label}
              fill
              sizes="120px"
              className="object-cover"
            />
            {selected ? (
              <span className="absolute inset-x-0 bottom-0 bg-brand py-0.5 text-center font-mono text-[9px] uppercase tracking-[0.18em] text-brand-foreground">
                You
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
