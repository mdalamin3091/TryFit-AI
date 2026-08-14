/**
 * What the diffusion engine needs from an uploaded photo, stated before the
 * shopper spends ~25s finding out.
 *
 * Shown only on the upload path — the presets and the catalog already satisfy
 * every line of this, and repeating it there is noise.
 */

/** Person photo. Ordered by how badly the engine degrades without it. */
export const PERSON_GUIDANCE = [
  'Full body in frame',
  'Facing the camera',
  'Face clearly visible',
  'Even, bright lighting',
  'Nothing covering the body',
] as const;

/** Uploaded garment. */
export const GARMENT_GUIDANCE = [
  'The whole garment visible',
  'Shot from the front',
  'One garment per image',
] as const;

interface GuidanceListProps {
  label: string;
  items: readonly string[];
}

export function GuidanceList({ label, items }: GuidanceListProps) {
  return (
    <div className="space-y-2 rounded-xl border border-border/60 bg-surface/40 px-4 py-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">{label}</p>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-muted">
            {/* Decorative: the text alone carries the meaning, so the tick is
                hidden from assistive tech rather than read out five times. */}
            <span aria-hidden className="mt-[2px] text-brand">
              ✓
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
