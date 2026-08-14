import { PricingPage } from '@/features/pricing';

// Route file stays thin — all UI lives in the feature. This is where
// PaywallModal's "See plans" link lands once a shopper exhausts their free
// try-ons.
export default function PricingRoute() {
  return <PricingPage />;
}
