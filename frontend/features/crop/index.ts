// Public surface of the feature. Everything outside features/crop imports
// from here only — never reach into the component or crop-image module directly.
export { CropModal } from './CropModal';
export { cropToFile } from './crop-image';
export type { CropArea } from './crop-image';
