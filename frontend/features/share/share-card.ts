import { loadImage } from '@/features/face-overlay';

export interface ShareCardInput {
  /** Left half. Null renders the result full-bleed instead of split. */
  beforeSrc: string | null;
  afterSrc: string;
  productName: string;
  price: string;
}

const CARD_W = 1200;
const CARD_H = 1500;
const PAD = 48;
const FOOTER_H = 260;

/** Draws `img` to fill `w × h` without distortion, cropping the overflow. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * One composition for both engines: the diffusion result and a captured live
 * frame arrive here the same way. The branding is deliberate — a shared result
 * is the acquisition loop.
 */
export async function buildShareCard(input: ShareCardInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Same ink as the app, so a shared card is recognisably from this product.
  ctx.fillStyle = '#0e0d10';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const imageH = CARD_H - FOOTER_H - PAD * 2;
  const imageY = PAD;
  const after = await loadImage(input.afterSrc);

  if (input.beforeSrc) {
    const before = await loadImage(input.beforeSrc);
    const halfW = (CARD_W - PAD * 2 - 8) / 2;

    drawCover(ctx, before, PAD, imageY, halfW, imageH);
    drawCover(ctx, after, PAD + halfW + 8, imageY, halfW, imageH);

    ctx.fillStyle = 'rgba(237, 233, 227, 0.7)';
    ctx.font = '500 22px ui-monospace, monospace';
    ctx.fillText('BEFORE', PAD + 20, imageY + imageH - 24);
    ctx.fillStyle = '#d9be8b';
    ctx.fillText('AFTER', PAD + halfW + 28, imageY + imageH - 24);
  } else {
    drawCover(ctx, after, PAD, imageY, CARD_W - PAD * 2, imageH);
  }

  const footerY = imageY + imageH + 64;

  ctx.fillStyle = '#ede9e3';
  ctx.font = '400 64px Georgia, "Times New Roman", serif';
  ctx.fillText(input.productName, PAD, footerY);

  ctx.fillStyle = '#d9be8b';
  ctx.font = '500 26px ui-monospace, monospace';
  ctx.fillText(`$${input.price}  ·  TRIED ON WITH`, PAD, footerY + 52);

  ctx.fillStyle = '#ede9e3';
  ctx.font = '500 34px ui-monospace, monospace';
  ctx.fillText('TRYFIT', PAD, footerY + 104);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the share card'));
    }, 'image/png');
  });
}
