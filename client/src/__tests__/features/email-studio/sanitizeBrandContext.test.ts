import { describe, expect, it } from 'vitest';
import { sanitizeBrandContextForApi } from '@/features/email-studio/lib/sanitizeBrandContext';

describe('sanitizeBrandContextForApi', () => {
  it('omits empty strings so Zod optional+min(1) does not 400', () => {
    expect(
      sanitizeBrandContextForApi({
        brandName: '',
        logoUrl: '  ',
        primaryColor: '#111111',
        productDetails: 'Silk scarf',
      }),
    ).toEqual({
      primaryColor: '#111111',
      productDetails: 'Silk scarf',
    });
  });
});
