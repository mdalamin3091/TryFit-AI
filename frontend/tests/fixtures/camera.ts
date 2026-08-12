import { test as base, expect, type Page } from '@playwright/test';

/**
 * A synthetic webcam.
 *
 * Chromium's own fake device produces a rolling colour pattern with no face in
 * it, which is useless here — the whole point of the live stage is that it
 * finds a face. Instead each fixture below replaces getUserMedia with a canvas
 * captureStream, so the test controls exactly what the camera "sees".
 *
 * What this can and cannot verify:
 *   - camera lifecycle, permission failures, and the absence of a device: yes.
 *   - that landmarks land on the right pixels: no. A canvas stream has no face
 *     in it. Placement accuracy is covered by the still-image tests, which run
 *     the same maths over a real photograph.
 */
export type CameraKind = 'blank' | 'denied' | 'missing' | 'insecure';

/** Installs a getUserMedia stub before any application script runs. */
export async function useFakeCamera(page: Page, kind: CameraKind = 'blank'): Promise<void> {
  await page.addInitScript((mode: CameraKind) => {
    const devices = navigator.mediaDevices as MediaDevices | undefined;

    if (mode === 'insecure') {
      // isSecureContext is read-only, so it has to be redefined rather than set.
      Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
      return;
    }

    if (mode === 'missing') {
      Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
      return;
    }

    if (!devices) return;

    devices.getUserMedia = async (): Promise<MediaStream> => {
      if (mode === 'denied') {
        throw new DOMException('Permission denied', 'NotAllowedError');
      }

      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#3a2e22';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      // A non-zero frame rate keeps requestVideoFrameCallback firing, which is
      // what drives the render loop under test.
      return canvas.captureStream(30);
    };
  }, kind);
}

export const test = base.extend<{ fakeCamera: (kind?: CameraKind) => Promise<void> }>({
  fakeCamera: async ({ page, context }, use) => {
    await context.grantPermissions(['camera']);
    await use((kind: CameraKind = 'blank') => useFakeCamera(page, kind));
  },
});

export { expect };
