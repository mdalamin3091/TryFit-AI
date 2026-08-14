'use client';

import { useEffect, useMemo } from 'react';

/**
 * Lives in shared/ because it is consumed by both features/try-on and features/crop.
 * Keeping it in either one would create a barrel cycle between those features.
 */

/** Preview URL for a picked File, revoked when the file changes or unmounts. */
export function useObjectUrl(file: File | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  return url;
}
