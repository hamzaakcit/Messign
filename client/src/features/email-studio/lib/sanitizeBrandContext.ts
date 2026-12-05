import type { BrandContextDraft } from '../stores/useEmailStudioStore';

/**
 * Drops empty optional brand fields so Zod `.optional()` + `.min(1)` does not 400 on "".
 */
export function sanitizeBrandContextForApi(
  brand: Partial<BrandContextDraft>,
): Partial<BrandContextDraft> {
  const out: Partial<BrandContextDraft> = {};
  const put = <K extends keyof BrandContextDraft>(key: K, value: BrandContextDraft[K] | undefined): void => {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) out[key] = trimmed as BrandContextDraft[K];
      return;
    }
    if (value != null) out[key] = value;
  };
  put('brandName', brand.brandName);
  put('logoUrl', brand.logoUrl);
  put('primaryColor', brand.primaryColor);
  put('secondaryColor', brand.secondaryColor);
  put('productDetails', brand.productDetails);
  put('offerDetails', brand.offerDetails);
  put('targetAudience', brand.targetAudience);
  put('toneOfVoice', brand.toneOfVoice);
  return out;
}
