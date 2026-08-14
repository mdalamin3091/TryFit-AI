import { IntegrationsPage } from '@/features/integrations';

// Route file stays thin — all UI lives in the feature. No auth gate: the
// four paths are informational for a signed-out visitor too, connecting is
// the only action that needs an account, and useConnectStore already
// requires x-tryfit-user server-side.
export default function IntegrationsRoute() {
  return <IntegrationsPage />;
}
