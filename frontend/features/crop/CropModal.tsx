'use client';

import { useState } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import { useObjectUrl } from '@/shared/hooks/useObjectUrl';
import { cn } from '@/lib/utils';
import { cropToFile } from './crop-image';

/**
 * A garment is not framed like a person. A full-body photo wants 3:4; a
 * flat-lay tee is square; a jacket shot wide is 4:3. Forcing one ratio on both
 * meant cutting sleeves off the garment or air onto the person, and the engine
 * sees exactly what the crop hands it.
 */
const RATIOS = [
  { label: '3:4', value: 3 / 4 },
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
];

interface CropModalProps {
  file: File;
  open: boolean;
  /** Starting frame. Person photos default to 3:4; garments open square. */
  aspect?: number;
  onCancel: () => void;
  onDone: (file: File) => void;
}

/**
 * Sits between choosing a photo and accepting it. Badly framed photos are the
 * single largest cause of poor diffusion output, and without this the user
 * only finds out ~25s later, after the job has already run.
 */
export function CropModal({ file, open, aspect = 3 / 4, onCancel, onDone }: CropModalProps) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [ratio, setRatio] = useState(aspect);
  const [areaPixels, setAreaPixels] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);

  const src = useObjectUrl(file);

  if (!open || !src) return null;

  function handleConfirm(): void {
    if (!areaPixels || !src) return;
    setBusy(true);
    cropToFile(src, areaPixels, file.name)
      .then((cropped) => {
        // State change lives in the async continuation, never synchronously
        // in an effect body — required by React 19's set-state-in-effect rule.
        setBusy(false);
        onDone(cropped);
      })
      .catch(() => {
        setBusy(false);
      });
  }

  return (
    <div
      role="dialog"
      aria-label="Crop your photo"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4"
    >
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-border bg-surface p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Frame your photo
        </p>

        <div className="relative h-[52vh] w-full overflow-hidden rounded-xl bg-background">
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            aspect={ratio}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_croppedArea, croppedAreaPixels) => setAreaPixels(croppedAreaPixels)}
          />
        </div>

        <div className="flex gap-2" role="group" aria-label="Crop ratio">
          {RATIOS.map((r) => (
            <button
              key={r.label}
              type="button"
              aria-pressed={ratio === r.value}
              onClick={() => setRatio(r.value)}
              className={cn(
                'min-h-[36px] flex-1 rounded-full border font-mono text-[10px] uppercase tracking-[0.22em] transition-colors',
                ratio === r.value
                  ? 'border-brand text-brand'
                  : 'border-border text-muted hover:text-foreground',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>

        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          aria-label="Zoom"
          className="w-full accent-brand"
        />

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[52px] flex-1 rounded-full border border-border font-mono text-[11px] uppercase tracking-[0.22em] text-foreground transition-colors hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!areaPixels || busy}
            className={cn(
              'min-h-[52px] flex-1 rounded-full font-mono text-[11px] uppercase tracking-[0.22em] transition-colors',
              !areaPixels || busy
                ? 'cursor-not-allowed border border-border text-muted'
                : 'bg-brand text-brand-foreground hover:opacity-90',
            )}
          >
            Use this photo
          </button>
        </div>
      </div>
    </div>
  );
}
