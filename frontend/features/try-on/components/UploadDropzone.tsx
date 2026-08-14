'use client';

import { useRef, useState } from 'react';
import { CropModal } from '@/features/crop';
import { cn } from '@/lib/utils';
import { useObjectUrl } from '@/shared/hooks/useObjectUrl';

const MAX_BYTES = 8 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

interface UploadDropzoneProps {
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
  /** Cropping a flat-lay garment photo adds a step with no benefit; person photos default to on. */
  crop?: boolean;
}

export function UploadDropzone({ label, file, onChange, crop = true }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // The crop sits between choosing a file and accepting it, so nothing
  // downstream needs to know a crop happened.
  const [pending, setPending] = useState<File | null>(null);
  const preview = useObjectUrl(file);

  // Mirrors the server's own checks so an obviously-bad file never costs a round trip.
  function accept(next: File | undefined): void {
    if (!next) return;
    if (!ACCEPTED.includes(next.type)) {
      setError('Use a JPG, PNG, or WebP image');
      return;
    }
    if (next.size > MAX_BYTES) {
      setError('Keep it under 8MB');
      return;
    }
    setError(null);
    if (crop) {
      setPending(next);
      return;
    }
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          accept(e.dataTransfer.files[0]);
        }}
        className={cn(
          'flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-surface/60 transition-colors',
          dragging && 'border-brand bg-surface-hover',
          error && 'border-danger',
        )}
      >
        {preview ? (
          // Blob URL from a local file — next/image cannot optimise it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selected" className="h-full w-full object-contain" />
        ) : (
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
            {label}
          </span>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(',')}
        className="hidden"
        onChange={(e) => {
          accept(e.target.files?.[0]);
          // Clear the value so re-selecting the same file (e.g. after a
          // cancelled crop) still fires this handler.
          e.target.value = '';
        }}
      />

      {error ? <p className="text-xs text-danger">{error}</p> : null}
      {file ? (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted underline-offset-4 hover:text-foreground hover:underline"
        >
          Remove
        </button>
      ) : null}

      {pending ? (
        <CropModal
          file={pending}
          open
          onCancel={() => setPending(null)}
          onDone={(cropped) => {
            onChange(cropped);
            setPending(null);
          }}
        />
      ) : null}
    </div>
  );
}
