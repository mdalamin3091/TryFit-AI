'use client';

import { SourceTabs } from './SourceTabs';
import type { GarmentCategory } from '../types';

const OPTIONS = [
  { value: 'tops' as const, label: 'Tops' },
  { value: 'bottoms' as const, label: 'Bottoms' },
  { value: 'one_pieces' as const, label: 'Full body' },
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
    </div>
  );
}
