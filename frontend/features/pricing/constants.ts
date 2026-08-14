export interface Plan {
  id: string;
  name: string;
  price: string;
  cadence?: string;
  allowance: string;
  cta: string;
  recommended?: boolean;
}

// Presentational only — there is no payment integration in this build and
// there will not be one. Every button below opens PaymentsModal instead of
// a checkout flow. See PricingPage for why that's a deliberate choice, not
// a shortcut.
export const SHOPPER_PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    price: '$0',
    allowance: '3 try-ons',
    cta: 'Choose Free',
  },
  {
    id: 'plus',
    name: 'Plus',
    price: '$9',
    cadence: '/mo',
    allowance: '100 try-ons',
    cta: 'Choose Plus',
    recommended: true,
  },
  {
    id: 'unlimited',
    name: 'Unlimited',
    price: '$29',
    cadence: '/mo',
    allowance: 'Unlimited try-ons',
    cta: 'Choose Unlimited',
  },
];

export const BUSINESS_PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: '$49',
    cadence: '/mo',
    allowance: '1,000 try-ons',
    cta: 'Choose Starter',
  },
  {
    id: 'growth',
    name: 'Growth',
    price: '$199',
    cadence: '/mo',
    allowance: '10,000 try-ons',
    cta: 'Choose Growth',
    recommended: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Usage-based',
    allowance: 'Volume pricing',
    cta: 'Talk to us',
  },
];
