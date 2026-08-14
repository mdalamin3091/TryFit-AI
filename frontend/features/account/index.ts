// Public surface of the feature. Everything outside features/account imports
// from here only — never reach into ./api, ./hooks, or ./components directly.
export { getUserId, setUserId, useConnectStore, useSignIn, useUser } from './hooks/useUser';
export { useHistory } from './hooks/useHistory';
export { SignInForm } from './components/SignInForm';
export { PaywallModal } from './components/PaywallModal';
export { AccountSummary } from './components/AccountSummary';
export { HistoryGrid } from './components/HistoryGrid';
export type { HistoryEntry, StorePlatform, User } from './types';
