// Public surface of the feature. Outside code imports from here only.
export { PhotoStage } from './components/PhotoStage';
export { LiveStage } from './components/LiveStage';
export { OverlayPicker } from './components/OverlayPicker';
export { logOverlayEvent } from './api';
export {
  placeOverlay,
  LEFT_EYE_OUTER,
  RIGHT_EYE_OUTER,
  // Exported for the placement tests, which assert the scaling rule directly
  // rather than hard-coding the constant in two places.
  OVERLAY_WIDTH_RATIO,
  OVERLAY_BROW_OFFSET_RATIO,
} from './engine/landmarks';
export { drawOverlay, loadImage } from './engine/draw';
export { detectFace } from './engine/detect';
export type { OverlayOption, OverlayEventInput } from './types';
export type { OverlayPlacement, Point, Size } from './engine/landmarks';
