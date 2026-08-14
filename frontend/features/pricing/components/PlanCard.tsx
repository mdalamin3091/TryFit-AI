import type { Plan } from '../constants';

interface PlanCardProps {
  plan: Plan;
  onChoose: () => void;
}

export function PlanCard({ plan, onChoose }: PlanCardProps) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-2xl border p-6 ${
        plan.recommended ? 'border-brand bg-surface' : 'border-border bg-surface'
      }`}
    >
      {plan.recommended && (
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
          Recommended
        </span>
      )}
      <h3 className="font-display text-2xl leading-none">{plan.name}</h3>
      <p className="font-mono text-2xl uppercase tracking-[0.22em]">
        {plan.price}
        {plan.cadence && (
          <span className="text-sm tracking-[0.22em] text-muted">{plan.cadence}</span>
        )}
      </p>
      <p className="text-sm leading-relaxed text-muted">{plan.allowance}</p>
      <button
        type="button"
        onClick={onChoose}
        className={`mt-auto min-h-[52px] rounded-full px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] transition-opacity hover:opacity-90 ${
          plan.recommended
            ? 'bg-brand text-brand-foreground'
            : 'border border-border text-foreground hover:bg-surface-hover'
        }`}
      >
        {plan.cta}
      </button>
    </div>
  );
}
