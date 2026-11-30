import { describe, expect, it } from 'vitest';
import { CATALOGS, catalogFor } from '@/site/i18n/catalogs';
import { catalogIssues, mapStrings, missingKeys } from '@/site/i18n/catalogCheck';
import { enCatalog } from '@/site/i18n/messages/en';
import { LOCALE_REGISTRY, publishedLocales } from '@/site/i18n/locales';

/**
 * Registration check: every published locale in the production registry must have a catalog, and that catalog must have
 * no issue against the English reference. A published locale without a complete catalog fails this suite.
 */
describe('catalog registration', () => {
  it('every published locale has a catalog with no missing key, unused key, empty value or placeholder change', () => {
    for (const entry of publishedLocales(LOCALE_REGISTRY)) {
      const catalog = catalogFor(entry);
      expect(catalogIssues(enCatalog, catalog), entry.id).toEqual([]);
    }
  });

  it('the registry has no catalog for a planned locale, so a planned locale can never render copy', () => {
    for (const entry of LOCALE_REGISTRY.filter((item) => item.status === 'planned')) {
      expect(Object.prototype.hasOwnProperty.call(CATALOGS, entry.id), entry.id).toBe(false);
      expect(() => catalogFor(entry)).toThrow(/is not published/);
    }
  });

  it('a candidate that drops a key is reported by name, so the author sees exactly what to add', () => {
    const candidate = JSON.parse(JSON.stringify(enCatalog)) as Record<string, unknown>;
    delete (candidate.home as Record<string, unknown>).start;
    expect(missingKeys(enCatalog, candidate)).toContain('home.start.title');
    expect(catalogIssues(enCatalog, candidate)).toContain('missing home.start.title');
  });

  it('a candidate that rewrites a placeholder is reported at the path that changed', () => {
    const candidate = mapStrings(enCatalog, (value) => value.replace('{total}', '{count}'));
    const issues = catalogIssues(enCatalog, candidate);
    expect(issues.some((issue) => issue.startsWith('placeholders differ at approvalPreview.announce.'))).toBe(true);
  });
});
