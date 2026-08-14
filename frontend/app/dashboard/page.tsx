import { AccountSummary } from '@/features/account';

// Route file stays thin — all UI and the signed-out redirect live in the feature.
export default function DashboardPage() {
  return <AccountSummary />;
}
