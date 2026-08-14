import { test as base, expect, type Page } from '@playwright/test';

/**
 * A synthetic webcam.
 *
 * Chromium's own fake device produces a rolling colour pattern with no face in
 * it, which is useless here — the whole point of the live stage is that it
 * finds a face. Instead each fixture below replaces getUserMedia with a canvas
 * captureStream, so the test controls exactly what the camera "sees".
 *
 * The 'face' kind paints a real preset photograph into the stream every frame,
 * so MediaPipe genuinely detects a face through getUserMedia. That covers the
 * live path end to end without any hardware.
 *
 * What this still cannot verify: tracking *smoothness* on a moving face. A
 * static photo shows no jitter. That stays a manual check on the device.
 */
export type CameraKind = 'blank' | 'face' | 'denied' | 'missing' | 'insecure';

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

    devices.getUserMedia = async (
      constraints?: MediaStreamConstraints,
    ): Promise<MediaStream> => {
      if (mode === 'denied') {
        throw new DOMException('Permission denied', 'NotAllowedError');
      }

      // Honour the requested dimensions. A real camera does, and the stage's
      // layout depends on the stream's aspect ratio — always returning
      // landscape here would make a portrait request look broken in a test
      // while working on the device.
      const video = constraints?.video;
      const ideal = (value: unknown): number | undefined =>
        typeof value === 'object' && value !== null && 'ideal' in value
          ? (value as { ideal: number }).ideal
          : typeof value === 'number'
            ? value
            : undefined;

      const canvas = document.createElement('canvas');
      canvas.width =
        (typeof video === 'object' ? ideal((video as MediaTrackConstraints).width) : undefined) ??
        1280;
      canvas.height =
        (typeof video === 'object' ? ideal((video as MediaTrackConstraints).height) : undefined) ??
        720;
      const ctx = canvas.getContext('2d');

      if (mode === 'blank' && ctx) {
        // Repainted on a timer, not once. captureStream only emits a frame
        // when the canvas changes, so a static fill produces a stream the
        // video element never receives — videoWidth stays 0 and the render
        // loop has nothing to draw. A real camera always emits.
        let tick = 0;
        const paint = (): void => {
          // Alternate by a hair so each repaint counts as a change.
          ctx.fillStyle = tick++ % 2 === 0 ? '#3a2e22' : '#3b2f23';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        };
        paint();
        setInterval(paint, 100);
      }

      if (mode === 'face' && ctx) {
        // A real photograph, repainted every frame, so the detector has an
        // actual face to find through getUserMedia. person0 is the preset the
        // still-image probe already detects reliably.
        const photo = new Image();
        photo.src = '/uploads/presets/person0.png';
        await photo.decode().catch(() => undefined);

        const paint = (): void => {
          // Cover-fit so the face fills as much of the frame as a real selfie
          // would — a small face is the case the detector handles worst.
          const scale = Math.max(
            canvas.width / photo.naturalWidth,
            canvas.height / photo.naturalHeight,
          );
          const w = photo.naturalWidth * scale;
          const h = photo.naturalHeight * scale;
          ctx.drawImage(photo, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        };
        paint();
        setInterval(paint, 100);
      }

      // A non-zero frame rate keeps requestVideoFrameCallback firing, which is
      // what drives the render loop under test.
      const stream = canvas.captureStream(30);
      // Kept on window so a test can assert the tracks were stopped.
      const win = window as unknown as { __streams?: MediaStream[] };
      win.__streams = [...(win.__streams ?? []), stream];
      return stream;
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
