/** Pixel rectangle in the source image's own coordinates, as react-easy-crop reports it. */
export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Renders the chosen rectangle to a canvas and hands back a File, so
 * everything downstream — the dropzone, the multipart POST, the engine — keeps
 * treating it as an ordinary upload.
 */
export async function cropToFile(src: string, area: CropArea, name: string): Promise<File> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = src;
  });

  // UploadDropzone's MAX_BYTES check runs on the pre-crop file, so nothing
  // downstream catches an oversized crop. A modern phone camera photo
  // (~3072x4080) cropped at zoom 1 sizes the canvas to the raw crop rect and
  // would encode a 15-20MB PNG that the server's 8MB multer limit rejects —
  // after the user was already told the original file was fine. Capping the
  // long edge here (scaling down only, never up) keeps the output small
  // regardless of the source photo's resolution. The server's minimum edge
  // is 512px, so 1536 leaves comfortable headroom for the diffusion model.
  const MAX_LONG_EDGE = 1536;
  const longEdge = Math.max(area.width, area.height);
  const scale = Math.min(1, MAX_LONG_EDGE / longEdge);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.width * scale));
  canvas.height = Math.max(1, Math.round(area.height * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(
    image,
    area.x, area.y, area.width, area.height,
    0, 0, canvas.width, canvas.height,
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  );
  if (!blob) throw new Error('Could not produce a cropped image');

  return new File([blob], name.replace(/\.\w+$/, '') + '-cropped.jpg', { type: 'image/jpeg' });
}
