import { cn } from '@/lib/utils';

interface SectionHeadingProps {
  /** Step number — this flow really is a sequence, so the order carries meaning. */
  step: string;
  title: string;
  done?: boolean;
}

export function SectionHeading({ step, title, done = false }: SectionHeadingProps) {
  return (
    <div className="flex items-baseline gap-3">
      <span
        className={cn(
          'font-mono text-[10px] tracking-[0.3em] transition-colors',
          done ? 'text-brand' : 'text-muted',
        )}
      >
        {step}
      </span>
      <h2 className="font-display text-2xl leading-none">{title}</h2>
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  );
}
