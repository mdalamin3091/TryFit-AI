'use client';

import { useState } from 'react';
import { BUSINESS_PLANS, SHOPPER_PLANS } from '../constants';
import { PaymentsModal } from './PaymentsModal';
import { PlanCard } from './PlanCard';

/**
 * The last piece of the monetisation story: makes the two-sided revenue
 * model legible in one screen. Consumers buy credits, businesses buy
 * volume. It is deliberately presentational — there is no payment
 * integration and there will not be one in this build. Every plan button
 * opens PaymentsModal saying so, rather than pretending to check out.
 */
export function PricingPage() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-14 md:px-10">
      <header className="mb-10 max-w-2xl space-y-3 border-b border-border pb-8">
        <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-brand">
          Pricing
        </span>
        <h1 className="font-display text-5xl leading-none">Plans for both sides</h1>
        <p className="text-sm leading-relaxed text-muted">
          Shoppers buy credits to try on garments before they buy. Businesses buy volume to put
          try-on in front of shoppers.
        </p>
      </header>

      <div className="grid gap-10 md:grid-cols-2">
        <section className="flex flex-col gap-6">
          <h2 className="font-display text-3xl leading-none">Shoppers</h2>
          <div className="flex flex-col gap-6">
            {SHOPPER_PLANS.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onChoose={() => setModalOpen(true)} />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="font-display text-3xl leading-none">Businesses</h2>
          <div className="flex flex-col gap-6">
            {BUSINESS_PLANS.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onChoose={() => setModalOpen(true)} />
            ))}
          </div>
        </section>
      </div>

      <PaymentsModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </main>
  );
}
