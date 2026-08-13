'use client';

import { PhotoStage } from '@/features/face-overlay';

// Test fixture, not a product route. tests/overlay-photo.spec.ts drives this to
// verify the overlay pipeline against a real face; the fake camera used by the
// live tests feeds a canvas with no face in it and cannot.
export default function OverlayCheck() {
  return (
    <main className="mx-auto max-w-xl p-10">
      <PhotoStage
        photoSrc="/uploads/presets/person0.png"
        assetUrl="/uploads/overlays/sunglasses0.png"
      />
    </main>
  );
}
