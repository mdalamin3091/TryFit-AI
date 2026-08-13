import type { TryOnCategory, TryOnEngine, TryOnMode } from '../../generated/client';

/**
 * The router. Mode × category decides the engine; the engine is never stored
 * on a product, so a product can never disagree with the platform about what
 * it supports.
 *
 * The Record type is deliberately exhaustive: adding a member to TryOnCategory
 * or TryOnMode breaks this file until every combination has been decided.
 * A null is a decision ("no engine for this"), not an omission.
 */
export const ENGINE_REGISTRY: Record<TryOnMode, Record<TryOnCategory, TryOnEngine | null>> = {
  photo: {
    clothing: 'fashn_vton',
    eyewear: 'face_overlay',
  },
  live: {
    // Diffusion cannot run at 30fps. This is a property of the engine, not a
    // gap in the build.
    clothing: null,
    eyewear: 'face_overlay',
  },
};

export function engineFor(mode: TryOnMode, category: TryOnCategory): TryOnEngine | null {
  return ENGINE_REGISTRY[mode][category];
}
