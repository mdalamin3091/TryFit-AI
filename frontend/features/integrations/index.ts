// Public surface of the feature. Everything outside features/integrations
// imports from here only — never reach into ./components or ./constants directly.
export { IntegrationsPage } from './components/IntegrationsPage';
export { INTEGRATIONS } from './constants';
export type { IntegrationPath } from './constants';
