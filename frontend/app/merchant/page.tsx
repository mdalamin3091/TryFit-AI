import { MerchantDashboard } from '@/features/merchant';

// Route files stay thin — all UI lives in the feature. No auth: out of scope
// for the demo, and a fake login screen would be worse than none.
export default function MerchantPage() {
  return <MerchantDashboard />;
}
