import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCALE_REGISTRY, findLocaleBySegment, publishedLocales, sourceLocale, type LocaleEntry } from '@/site/i18n/locales';
import {
  COUNTRY_LOCALE_HINTS,
  localeNoticeFor,
  matchPublishedTag,
  normalizeLanguageTag,
  pageLocaleFor,
  resolveLocale,
} from '@/site/i18n/resolve';
import {
  LOCALE_CHOICE_KEY,
  LOCALE_NOTICE_DISMISSED_KEY,
  browserStorage,
  clearSavedLocale,
  dismissNotice,
  readDismissedNotice,
  readSavedLocale,
  writeSavedLocale,
  type KeyValueStorage,
} from '@/site/i18n/preference';
import { canonicalPathFor, isLocalizableSitePath, alternateLinksFor, localizedPath, siteHref, splitLocalePath, SITE_ORIGIN } from '@/site/i18n/paths';
import { format, placeholdersIn, pluralCategory, formatNumber } from '@/site/i18n/format';
import { richPlainText } from '@/site/i18n/rich';

/** A registry for fixtures: English plus two internal test locales. Production registry is never changed by a test. */
const EN = sourceLocale();
const FIXTURE_TR: LocaleEntry = { id: 'tr', segment: 'tr', tag: 'tr', dir: 'ltr', nativeName: 'Türkçe', status: 'published' };
const FIXTURE_RTL: LocaleEntry = { id: 'xx-rtl', segment: 'xx-rtl', tag: 'ar', dir: 'rtl', nativeName: 'Fixture (RTL)', status: 'published' };
const FIXTURE_REGISTRY: LocaleEntry[] = [EN, FIXTURE_TR, FIXTURE_RTL];
const ONLY_ENGLISH = [EN];
/** A planned locale that exists only in these tests: the production registry has no planned locale left. */
const PLANNED_LOCALE: LocaleEntry = { id: 'zz', segment: 'zz', tag: 'zz', dir: 'ltr', nativeName: 'Fixture', status: 'planned' };
const REGISTRY_WITH_PLANNED: LocaleEntry[] = [...LOCALE_REGISTRY, PLANNED_LOCALE];

class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('locale registry', () => {
  it('publishes the seven launch languages in the production registry, and nothing else', () => {
    expect(publishedLocales(LOCALE_REGISTRY).map((entry) => entry.id)).toEqual(['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-BR']);
  });

  it('reserves the seven launch languages with their tags, segments and directions', () => {
    const byId = Object.fromEntries(LOCALE_REGISTRY.map((entry) => [entry.id, entry]));
    expect(Object.keys(byId).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'pt-BR', 'tr']);
    expect(byId['pt-BR']).toMatchObject({ segment: 'pt-br', tag: 'pt-BR', region: 'BR', dir: 'ltr', nativeName: 'Português (Brasil)', status: 'published' });
    expect(byId.ar).toMatchObject({ segment: 'ar', tag: 'ar', dir: 'rtl', status: 'published' });
    expect(byId.tr).toMatchObject({ segment: 'tr', tag: 'tr', dir: 'ltr', status: 'published' });
    expect(byId.es).toMatchObject({ segment: 'es', tag: 'es', dir: 'ltr', nativeName: 'Español', status: 'published' });
    expect(byId.fr).toMatchObject({ segment: 'fr', tag: 'fr', dir: 'ltr', nativeName: 'Français', status: 'published' });
    expect(byId.de).toMatchObject({ segment: 'de', tag: 'de', dir: 'ltr', nativeName: 'Deutsch', status: 'published' });
    for (const entry of LOCALE_REGISTRY) {
      expect(entry.segment).toBe(entry.id.toLowerCase());
      expect(entry.tag).toBe(entry.id);
      expect(entry.nativeName.length).toBeGreaterThan(0);
    }
  });

  it('keeps every segment unique so routing never has two owners', () => {
    const segments = LOCALE_REGISTRY.map((entry) => entry.segment);
    expect(new Set(segments).size).toBe(segments.length);
  });

  it('finds a locale by segment regardless of case, and reports the source locale', () => {
    expect(findLocaleBySegment('PT-BR')?.id).toBe('pt-BR');
    expect(findLocaleBySegment('nope')).toBeUndefined();
    expect(sourceLocale().id).toBe('en');
  });

  it('refuses a registry that does not publish the source locale', () => {
    expect(() => sourceLocale([{ ...EN, status: 'planned' }])).toThrow(/must publish the source locale/);
  });
});

describe('language tag normalisation', () => {
  it('lowercases, trims and accepts underscores', () => {
    expect(normalizeLanguageTag('  pt_BR ')).toBe('pt-br');
    expect(normalizeLanguageTag('EN-gb')).toBe('en-gb');
  });

  it('rejects anything that is not a plausible tag', () => {
    for (const value of ['', '   ', '<script>', 'en;q=0.9', 'a', '1en', 'x'.repeat(40), null, 42, undefined]) {
      expect(normalizeLanguageTag(value)).toBeNull();
    }
  });
});

describe('matching a browser language to a published locale', () => {
  it('matches an exact tag, ignoring case', () => {
    expect(matchPublishedTag('TR-tr', [EN, FIXTURE_TR])?.id).toBe('tr');
  });

  it('matches a regional variant to the only published language with that primary subtag', () => {
    expect(matchPublishedTag('en-GB', LOCALE_REGISTRY)?.id).toBe('en');
    expect(matchPublishedTag('en-US', LOCALE_REGISTRY)?.id).toBe('en');
  });

  it('never matches a planned locale', () => {
    expect(matchPublishedTag('zz', REGISTRY_WITH_PLANNED)).toBeUndefined();
    expect(matchPublishedTag('zz-AT', REGISTRY_WITH_PLANNED)).toBeUndefined();
  });

  it('a bare Portuguese tag matches the one published Portuguese locale, which is Brazilian (a notice, never a switch)', () => {
    expect(matchPublishedTag('pt', LOCALE_REGISTRY)?.id).toBe('pt-BR');
    expect(matchPublishedTag('pt-PT', LOCALE_REGISTRY)?.id).toBe('pt-BR');
  });

  it('matches a regional variant of a published language to that language', () => {
    expect(matchPublishedTag('fr-CA', LOCALE_REGISTRY)?.id).toBe('fr');
    expect(matchPublishedTag('es-ES', LOCALE_REGISTRY)?.id).toBe('es');
  });

  it('refuses to guess between two published locales of the same language', () => {
    const twoPortuguese: LocaleEntry[] = [
      EN,
      { id: 'pt-BR', segment: 'pt-br', tag: 'pt-BR', dir: 'ltr', nativeName: 'Português (Brasil)', status: 'published', region: 'BR' },
      { id: 'pt-PT', segment: 'pt-pt', tag: 'pt-PT', dir: 'ltr', nativeName: 'Português', status: 'published', region: 'PT' },
    ];
    expect(matchPublishedTag('pt', twoPortuguese)).toBeUndefined();
    expect(matchPublishedTag('pt-PT', twoPortuguese)?.id).toBe('pt-PT');
  });
});

describe('resolution precedence', () => {
  it('an explicit published URL wins over a saved choice and browser languages', () => {
    const result = resolveLocale({
      urlSegment: 'tr',
      savedChoice: 'xx-rtl',
      browserLanguages: ['de-DE'],
      registry: FIXTURE_REGISTRY,
    });
    expect(result).toEqual({ locale: FIXTURE_TR, source: 'url' });
  });

  it('a saved explicit choice wins over browser languages', () => {
    const result = resolveLocale({ savedChoice: 'tr', browserLanguages: ['en-US'], registry: FIXTURE_REGISTRY });
    expect(result).toEqual({ locale: FIXTURE_TR, source: 'saved' });
  });

  it('browser languages are read in the order the browser states them', () => {
    expect(resolveLocale({ browserLanguages: ['fr-FR', 'tr-TR', 'en-US'], registry: FIXTURE_REGISTRY })).toEqual({
      locale: FIXTURE_TR,
      source: 'browser',
    });
    expect(resolveLocale({ browserLanguages: ['tr-TR', 'en-US'], registry: FIXTURE_REGISTRY }).locale.id).toBe('tr');
  });

  it('falls back to English when nothing applies', () => {
    expect(resolveLocale({})).toEqual({ locale: EN, source: 'source' });
    expect(resolveLocale({ browserLanguages: ['zz-ZZ'], savedChoice: 'zz', registry: REGISTRY_WITH_PLANNED })).toEqual({ locale: EN, source: 'source' });
  });

  it('ignores an unpublished locale in every position', () => {
    const result = resolveLocale({
      urlSegment: 'zz',
      savedChoice: 'zz',
      browserLanguages: ['zz-AT', 'zz-BR'],
      registry: REGISTRY_WITH_PLANNED,
    });
    expect(result).toEqual({ locale: EN, source: 'source' });
  });

  it('treats malformed input as no input', () => {
    const result = resolveLocale({
      urlSegment: '../../etc',
      savedChoice: '<img src=x>',
      browserLanguages: ['', '   ', 'x'.repeat(60)],
      registry: FIXTURE_REGISTRY,
    });
    expect(result).toEqual({ locale: EN, source: 'source' });
  });

  it('uses a trusted country signal only when nothing above it applies', () => {
    const trusted = { countryCode: 'TR', provenance: 'provider' as const, trusted: true as const };
    expect(resolveLocale({ countrySignal: trusted, registry: FIXTURE_REGISTRY })).toEqual({ locale: FIXTURE_TR, source: 'country' });
    expect(resolveLocale({ countrySignal: trusted, browserLanguages: ['en-US'], registry: FIXTURE_REGISTRY })).toEqual({ locale: EN, source: 'browser' });
  });

  it('never resolves a country to an unpublished locale', () => {
    const unhinted = { countryCode: 'ZZ', provenance: 'provider' as const, trusted: true as const };
    expect(resolveLocale({ countrySignal: unhinted, registry: LOCALE_REGISTRY })).toEqual({ locale: EN, source: 'source' });
    const german = { countryCode: 'DE', provenance: 'provider' as const, trusted: true as const };
    expect(resolveLocale({ countrySignal: german, registry: LOCALE_REGISTRY }).locale.id).toBe('de');
  });

  it('ignores a country signal that is not marked trusted', () => {
    const untrusted = { countryCode: 'TR', provenance: 'provider', trusted: false } as unknown as Parameters<typeof resolveLocale>[0]['countrySignal'];
    expect(resolveLocale({ countrySignal: untrusted, registry: FIXTURE_REGISTRY }).source).toBe('source');
  });

  it('suggests the country locales the architecture names, and only published ones are ever used', () => {
    expect(COUNTRY_LOCALE_HINTS.TR).toBe('tr');
    expect(COUNTRY_LOCALE_HINTS.BR).toBe('pt-BR');
  });
});

describe('page locale and notices', () => {
  it('an unprefixed or unpublished address always renders English', () => {
    expect(pageLocaleFor(null, FIXTURE_REGISTRY).id).toBe('en');
    expect(pageLocaleFor('zz', REGISTRY_WITH_PLANNED).id).toBe('en');
    expect(pageLocaleFor('tr', FIXTURE_REGISTRY).id).toBe('tr');
  });

  it('offers a notice only for a different, published locale', () => {
    const offer = resolveLocale({ savedChoice: 'tr', registry: FIXTURE_REGISTRY });
    expect(localeNoticeFor(offer, EN)).toEqual(FIXTURE_TR);
    expect(localeNoticeFor(offer, FIXTURE_TR)).toBeNull();
    expect(localeNoticeFor(resolveLocale({ browserLanguages: ['en-GB'] }), EN)).toBeNull();
  });

  it('shows nothing while English is the only published locale', () => {
    const offer = resolveLocale({ savedChoice: 'de', browserLanguages: ['fr-FR'], registry: ONLY_ENGLISH });
    expect(localeNoticeFor(offer, EN)).toBeNull();
    expect(publishedLocales(ONLY_ENGLISH)).toHaveLength(1);
  });
});

describe('preference storage', () => {
  it('stores only a published locale id, and reads it back', () => {
    const storage = new MemoryStorage();
    expect(writeSavedLocale(storage, 'tr', FIXTURE_REGISTRY)).toBe(true);
    expect(storage.getItem(LOCALE_CHOICE_KEY)).toBe('tr');
    expect(readSavedLocale(storage, FIXTURE_REGISTRY)).toBe('tr');
  });

  it('refuses to store a planned locale or a value that is not a locale', () => {
    const storage = new MemoryStorage();
    expect(writeSavedLocale(storage, 'zz', REGISTRY_WITH_PLANNED)).toBe(false);
    expect(writeSavedLocale(storage, '<script>', LOCALE_REGISTRY)).toBe(false);
    expect(storage.getItem(LOCALE_CHOICE_KEY)).toBeNull();
  });

  it('reads a malformed or unpublished stored value as no choice', () => {
    const storage = new MemoryStorage();
    storage.setItem(LOCALE_CHOICE_KEY, '{"locale":"tr"}');
    expect(readSavedLocale(storage, FIXTURE_REGISTRY)).toBeNull();
    storage.setItem(LOCALE_CHOICE_KEY, 'zz');
    expect(readSavedLocale(storage, REGISTRY_WITH_PLANNED)).toBeNull();
  });

  it('behaves as if nothing were stored when storage is missing or throws', () => {
    const throwing: KeyValueStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readSavedLocale(null)).toBeNull();
    expect(readSavedLocale(throwing, FIXTURE_REGISTRY)).toBeNull();
    expect(writeSavedLocale(throwing, 'tr', FIXTURE_REGISTRY)).toBe(false);
    expect(clearSavedLocale(throwing)).toBe(false);
    expect(readDismissedNotice(throwing, FIXTURE_REGISTRY)).toBeNull();
    expect(dismissNotice(throwing, 'tr', FIXTURE_REGISTRY)).toBe(false);
  });

  it('records a dismissal for one locale, and clears a saved choice', () => {
    const storage = new MemoryStorage();
    expect(dismissNotice(storage, 'tr', FIXTURE_REGISTRY)).toBe(true);
    expect(storage.getItem(LOCALE_NOTICE_DISMISSED_KEY)).toBe('tr');
    writeSavedLocale(storage, 'tr', FIXTURE_REGISTRY);
    expect(clearSavedLocale(storage)).toBe(true);
    expect(readSavedLocale(storage, FIXTURE_REGISTRY)).toBeNull();
  });

  it('returns no browser storage when localStorage access throws', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    try {
      expect(browserStorage()).toBeNull();
    } finally {
      if (descriptor) Object.defineProperty(window, 'localStorage', descriptor);
    }
  });
});

describe('paths', () => {
  it('splits a locale segment from the rest of the path', () => {
    expect(splitLocalePath('/en/engage', LOCALE_REGISTRY)).toMatchObject({ segment: 'en', rest: '/engage' });
    expect(splitLocalePath('/en', LOCALE_REGISTRY)).toMatchObject({ segment: 'en', rest: '/' });
    expect(splitLocalePath('/tr/engage', LOCALE_REGISTRY)).toMatchObject({ segment: 'tr', planned: false, locale: { id: 'tr' } });
    expect(splitLocalePath('/fr/engage', LOCALE_REGISTRY)).toMatchObject({ segment: 'fr', planned: false, locale: { id: 'fr' } });
    expect(splitLocalePath('/de/engage', LOCALE_REGISTRY)).toMatchObject({ segment: 'de', planned: false, locale: { id: 'de' } });
    expect(splitLocalePath('/zz/engage', REGISTRY_WITH_PLANNED)).toMatchObject({ segment: 'zz', planned: true, locale: null });
    expect(splitLocalePath('/engage', LOCALE_REGISTRY)).toMatchObject({ segment: null, rest: '/engage' });
    expect(splitLocalePath('/dashboard', LOCALE_REGISTRY)).toMatchObject({ segment: null, planned: false });
  });

  it('keeps hashes and query strings when it localises a path', () => {
    expect(localizedPath('/engage#approval', EN)).toBe('/en/engage#approval');
    expect(localizedPath('/#workflow', EN)).toBe('/en/#workflow');
    expect(localizedPath('/engage?from=mail#profiles', EN)).toBe('/en/engage?from=mail#profiles');
    expect(() => localizedPath('engage', EN)).toThrow(/must start with "\/"/);
  });

  it('localises only public pages; sign-in and workspace paths are unchanged', () => {
    expect(isLocalizableSitePath('/')).toBe(true);
    expect(isLocalizableSitePath('/#workflow')).toBe(true);
    expect(isLocalizableSitePath('/engage#email')).toBe(true);
    expect(isLocalizableSitePath('/solutions/wholesale')).toBe(true);
    for (const path of ['/login', '/signup', '/u/token', '/dashboard', '/admin/employees', '/marketing']) {
      expect(isLocalizableSitePath(path)).toBe(false);
      expect(siteHref(path, EN)).toBe(path);
    }
  });

  it('names the English form of a route as the canonical address', () => {
    expect(canonicalPathFor('/engage')).toBe('/en/engage');
    expect(canonicalPathFor('/')).toBe('/en/');
    expect(canonicalPathFor('/en/engage')).toBe('/en/engage');
    expect(canonicalPathFor('/en')).toBe('/en/');
    expect(canonicalPathFor('/tr/engage')).toBe('/tr/engage');
    expect(canonicalPathFor('/fr/engage')).toBe('/fr/engage');
    expect(canonicalPathFor('/de/engage')).toBe('/de/engage');
    expect(canonicalPathFor('/solutions/enterprise')).toBe('/en/solutions/enterprise');
    expect(SITE_ORIGIN).toBe('https://www.messign.com');
  });

  it('lists hreflang alternates only when more than one locale is published', () => {
    const onlyEnglish = LOCALE_REGISTRY.map((entry) => ({ ...entry, status: entry.id === 'en' ? ('published' as const) : ('planned' as const) }));
    expect(alternateLinksFor('/en/engage', onlyEnglish)).toEqual([]);
    const alternates = alternateLinksFor('/en/engage', FIXTURE_REGISTRY);
    expect(alternates.map((link) => link.hreflang)).toEqual(['en', 'tr', 'ar', 'x-default']);
    expect(alternates.find((link) => link.hreflang === 'tr')?.href).toBe('https://www.messign.com/tr/engage');
    expect(alternates.find((link) => link.hreflang === 'x-default')?.href).toBe('https://www.messign.com/en/engage');
  });
});

describe('message formatting', () => {
  it('fills named placeholders and throws when a value is missing', () => {
    expect(format('Stage {number} of {total}: {name}', { number: 2, total: 3, name: 'Approve' })).toBe('Stage 2 of 3: Approve');
    expect(() => format('Stage {number} of {total}', { number: 2 })).toThrow(/"\{total\}" has no value/);
    expect(placeholdersIn('{a} and {b_2}')).toEqual(['a', 'b_2']);
  });

  it('uses each language’s plural rules', () => {
    expect(pluralCategory('en', 1)).toBe('one');
    expect(pluralCategory('en', 2)).toBe('other');
    expect(pluralCategory('ar', 3)).toBe('few');
    expect(pluralCategory('ar', 11)).toBe('many');
  });

  it('formats numbers for a locale', () => {
    expect(formatNumber('en', 1234567)).toBe('1,234,567');
    expect(formatNumber('de', 1234)).toMatch(/^1.234$/);
  });
});

describe('rich text', () => {
  it('keeps the structure of inline code as data, and fills code slots', () => {
    const text = ['Scope needed: ', { codeSlot: 'scope' }, '.'] as const;
    expect(richPlainText(text, { scope: 'ingest' })).toBe('Scope needed: ingest.');
    expect(() => richPlainText(text, {})).toThrow(/has no value/);
    expect(richPlainText(['Use ', { code: 'x-api-key' }, ' here.'])).toBe('Use x-api-key here.');
  });
});
