import { apiFetch } from '@/lib/api';
import type { OverlayEventInput } from './types';

/**
 * Fire-and-forget. The overlay engine runs entirely in the browser, so this is
 * the only thing it ever sends to the server — never a frame. A failure here
 * must not interrupt a try-on, so the rejection is swallowed.
 */
export function logOverlayEvent(input: OverlayEventInput): void {
  void apiFetch('/api/v1/analytics/events', {
    method: 'POST',
    body: JSON.stringify({
      productId: input.productId,
      mode: input.mode,
      engine: 'face_overlay',
      type: input.type,
    }),
  }).catch(() => undefined);
}
