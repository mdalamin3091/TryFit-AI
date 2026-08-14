// Public surface of the feature. Everything outside features/try-on imports
// from here only — never reach into ./components or ./hooks directly.
export { useTryOnJob } from './hooks/useTryOnJob';
export { usePresetModels } from './hooks/usePresetModels';
export { useObjectUrl } from './hooks/useObjectUrl';
export { SourceTabs } from './components/SourceTabs';
export { SectionHeading } from './components/SectionHeading';
export { PresetGallery } from './components/PresetGallery';
export { UploadDropzone } from './components/UploadDropzone';
export { CategorySelect } from './components/CategorySelect';
export {
  GuidanceList,
  PERSON_GUIDANCE,
  GARMENT_GUIDANCE,
} from './components/GuidanceList';
export { MirrorPane } from './components/MirrorPane';
export { CompareSlider } from './components/CompareSlider';
export { TryOnPageView } from './components/TryOnPageView';
export type {
  TryOnJob,
  TryOnStatus,
  PresetModel,
  GarmentCategory,
  CreateTryOnPayload,
} from './types';
