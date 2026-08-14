'use client';

import { SourceTabs } from './SourceTabs';
import type { GarmentCategory } from '../types';

const OPTIONS = [
  { value: 'tops' as const, label: 'Tops' },
  { value: 'bottoms' as const, label: 'Bottoms' },
  // Named for what it is rather than for the body it covers: "Full body" read
  // as an instruction about the photo, which is the next control along.
  { value: 'one_pieces' as const, label: 'One-piece' },
];

interface CategorySelectProps {
  value: GarmentCategory | null;
  onChange: (value: GarmentCategory) => void;
}

/**
 * Required for uploaded garments: the API cannot infer the category and there
 * is no product row to read it from.
 */
export function CategorySelect({ value, onChange }: CategorySelectProps) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted">What kind of garment is this?</p>
      <SourceTabs options={OPTIONS} value={value} onChange={onChange} />
      {/* States the current limit as a roadmap item rather than leaving the
          shopper to discover it. One garment per fitting is a latency choice:
          stacking a top and a bottom means running the engine twice. */}
      <p className="pt-1 text-[11px] leading-relaxed text-muted">
        <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-brand">Next</span>
        {'  '}
        Top and bottom together, in one fitting.
      </p>
    </div>
  );
}
