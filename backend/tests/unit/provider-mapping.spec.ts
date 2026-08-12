import { test, expect } from '@playwright/test';
import {
  CATEGORY_API_VALUE,
  PHOTO_TYPE_API_VALUE,
} from '../../src/modules/try-on/providers/provider.types';

/**
 * These two maps translate Prisma's snake_case enums into the hyphenated
 * strings the FASHN API expects. A wrong value here does not throw — the
 * provider accepts it and quietly returns a worse image, so the mapping is
 * worth pinning down explicitly.
 */
test.describe('provider enum mapping', () => {
  test('garment categories map to the hyphenated API values', () => {
    expect(CATEGORY_API_VALUE).toEqual({
      tops: 'tops',
      bottoms: 'bottoms',
      one_pieces: 'one-pieces',
    });
  });

  test('photo types map to the hyphenated API values', () => {
    expect(PHOTO_TYPE_API_VALUE).toEqual({
      flat_lay: 'flat-lay',
      model: 'model',
    });
  });

  test('every mapped value is hyphenated, never snake_case', () => {
    const values = [...Object.values(CATEGORY_API_VALUE), ...Object.values(PHOTO_TYPE_API_VALUE)];
    for (const value of values) {
      expect(value, `"${value}" still contains an underscore`).not.toContain('_');
    }
  });
});
