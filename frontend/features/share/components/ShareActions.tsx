'use client';

import { useState } from 'react';
import { buildShareCard, type ShareCardInput } from '../share-card';

interface ShareActionsProps {
  input: ShareCardInput;
}

/** Web Share is only offered where files can actually be shared. */
function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [new File([], 'probe.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export function ShareActions({ input }: ShareActionsProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The callback is deliberately not named `use` — React's lint plugin reads
  // that as the `use` hook and rejects it inside a try/catch.
  async function withCard(consume: (file: File) => Promise<void> | void): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const blob = await buildShareCard(input);
      await consume(new File([blob], 'tryfit.png', { type: 'image/png' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the card');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void withCard((file) => {
              const url = URL.createObjectURL(file);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'tryfit.png';
              a.click();
              // Revoked on the next tick — revoking synchronously cancels the
              // download in some browsers.
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            })
          }
          className="min-h-[52px] flex-1 rounded-full bg-brand px-5 py-3.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-50 md:min-h-0 md:flex-none md:py-2.5"
        >
          {busy ? 'Building…' : 'Download'}
        </button>

        {canShareFiles() ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void withCard((file) => navigator.share({ files: [file] }))}
            className="min-h-[52px] flex-1 rounded-full border border-border px-5 py-3.5 font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground md:min-h-0 md:flex-none md:py-2.5"
          >
            Share
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">{error}</p>
      ) : null}
    </div>
  );
}
