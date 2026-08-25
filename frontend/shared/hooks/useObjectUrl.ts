'use client';

import { useEffect, useMemo, useRef } from 'react';

/**
 * Lives in shared/ because it is consumed by both features/try-on and features/crop.
 * Keeping it in either one would create a barrel cycle between those features.
 */

/** Preview URL for a picked File, revoked when the file changes or unmounts. */
export function useObjectUrl(file: File | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  // Revocation is deferred by a tick, and that is the whole point. StrictMode
  // runs every effect mount → cleanup → mount in dev. Revoking synchronously in
  // the cleanup killed a URL the immediate remount still hands out, because the
  // memo above does not recompute: every consumer was left holding a blob:
  // string that resolves to ERR_FILE_NOT_FOUND. In the cropper that was fatal
  // rather than cosmetic — react-easy-crop only fires onCropComplete once the
  // image loads, so a dead URL left "Use this photo" disabled forever and no
  // crop could be confirmed at all.
  //
  // A timeout(0) survives that: StrictMode's remount runs synchronously and
  // cancels the pending revoke before it fires. A real unmount has no remount
  // to cancel it, so the URL is still released. Keyed by url so that a genuine
  // file change cannot cancel the previous file's revoke.
  const pending = useRef<{ url: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    if (!url) return;
    if (pending.current?.url === url) {
      clearTimeout(pending.current.timer);
      pending.current = null;
    }
    return () => {
      pending.current = { url, timer: setTimeout(() => URL.revokeObjectURL(url), 0) };
    };
  }, [url]);

  return url;
}
