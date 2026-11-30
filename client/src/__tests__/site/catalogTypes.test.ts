import { describe, expect, it } from 'vitest';
import { enCatalog, type SiteCatalog } from '@/site/i18n/messages/en';

/**
 * Compile-time checks, enforced by `npm --prefix client run type-check`. A second locale's catalog is typed as SiteCatalog,
 * so each of these lines must be an error. If one of them ever stops being an error, the catalog type has become too loose.
 */
describe('catalog types', () => {
  it('rejects a translation that omits a whole feature', () => {
    const { chrome: _omitted, ...rest } = enCatalog;
    // @ts-expect-error a translation must provide every feature, including chrome
    const incomplete: SiteCatalog = rest;
    expect(incomplete).toBeDefined();
  });

  it('rejects a translation whose string is not a string', () => {
    // @ts-expect-error a translated label must be a string
    const wrongType: SiteCatalog = { ...enCatalog, chrome: { ...enCatalog.chrome, skipToContent: 42 } };
    expect(wrongType).toBeDefined();
  });

  it('accepts a translation that changes only the strings', () => {
    const translated: SiteCatalog = { ...enCatalog, chrome: { ...enCatalog.chrome, skipToContent: 'Atla' } };
    expect(translated.chrome.skipToContent).toBe('Atla');
  });
});
