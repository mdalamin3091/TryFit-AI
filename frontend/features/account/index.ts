// Public surface of the feature. Everything outside features/account imports
// from here only — never reach into ./api, ./hooks, or ./components directly.
export { getUserId, setUserId, useConnectStore, useSignIn, useUser } from './hooks/useUser';
export { SignInForm } from './components/SignInForm';
export { PaywallModal } from './components/PaywallModal';
export type { StorePlatform, User } from './types';
