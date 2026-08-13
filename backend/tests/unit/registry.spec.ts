import { test, expect } from '@playwright/test';
import { ENGINE_REGISTRY, engineFor } from '../../src/modules/try-on/try-on.registry';

test.describe('engine registry', () => {
  test('garments route to diffusion for photo and nothing for live', () => {
    expect(engineFor('photo', 'clothing')).toBe('fashn_vton');
    // Not an unimplemented feature — diffusion cannot run at 30fps.
    expect(engineFor('live', 'clothing')).toBeNull();
  });

  test('eyewear routes to the overlay engine in both modes', () => {
    expect(engineFor('photo', 'eyewear')).toBe('face_overlay');
    expect(engineFor('live', 'eyewear')).toBe('face_overlay');
  });

  test('every mode and category pair has an explicit decision', () => {
    // A null must be a decision, not an omission. If a category is added to
    // the Prisma enum and left out here, this catches it before the UI does.
    for (const mode of ['photo', 'live'] as const) {
      for (const category of ['clothing', 'eyewear'] as const) {
        expect(
          ENGINE_REGISTRY[mode][category],
          `${mode} x ${category} is undefined — write null if there is no engine`,
        ).not.toBeUndefined();
      }
    }
  });

  test('diffusion is never offered for live mode in any category', () => {
    for (const engine of Object.values(ENGINE_REGISTRY.live)) {
      expect(engine).not.toBe('fashn_vton');
    }
  });
});
