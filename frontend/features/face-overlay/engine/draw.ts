import type { OverlayPlacement } from './landmarks';

/**
 * Draws an overlay at a placement. The transform is saved and restored so
 * callers can keep drawing in frame coordinates afterwards.
 */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  asset: CanvasImageSource,
  p: OverlayPlacement,
): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.drawImage(asset, -p.width / 2, -p.height / 2, p.width, p.height);
  ctx.restore();
}

/** Loads an image and resolves once it can be drawn. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // Same-origin in practice, but an explicitly cross-origin-clean image is
    // what keeps the canvas exportable for the share card.
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}
