// Public surface of the feature. Everything outside features/account imports
// from here only — never reach into ./api or ./hooks directly.
export { getUserId, setUserId, useConnectStore, useSignIn, useUser } from './hooks/useUser';
export type { StorePlatform, User } from './types';
