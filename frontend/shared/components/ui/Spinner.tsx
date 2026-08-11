import { cn } from '@/lib/utils';

/**
 * shared/ holds cross-feature building blocks written by us.
 * components/ui/ holds generated shadcn primitives — don't mix the two.
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn(
        'inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent',
        className,
      )}
    />
  );
}
