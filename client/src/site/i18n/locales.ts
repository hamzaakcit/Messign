/**
 * Locale registry for the public website.
 *
 * One entry per language the architecture knows about. Only entries with status "published" can be selected, linked,
 * listed in hreflang, or added to the sitemap. A "planned" entry reserves its URL segment and its reading direction, so
 * the routing and the tests cover it before any page is written. It never renders a page and never produces a link.
 *
 * Adding a language: add one entry here, write its catalog under ./messages/<id>, and pass the full coverage check
 * (docs/public-site/localization/README.md). Routing and resolution read this list and do not need to change.
 *
 * Tag rules (see normalizeLanguageTag in ./resolve.ts):
 * - `id` is the BCP 47 tag in its conventional casing (language lowercase, region uppercase), for example "pt-BR".
 * - `segment` is the URL path segment: the lowercase id, for example "pt-br". Segments are compared case-insensitively.
 * - `tag` is the value written to <html lang> and to hreflang. It equals `id`.
 * - Modern Standard Arabic is "ar" with no region subtag. Regional Arabic variants are not separate locales.
 */

export type ReadingDirection = 'ltr' | 'rtl';

/** "published": complete and reviewed, selectable and linkable. "planned": reserved, never rendered or linked. */
export type LocaleStatus = 'published' | 'planned';

export interface LocaleEntry {
  readonly id: string;
  readonly segment: string;
  readonly tag: string;
  readonly dir: ReadingDirection;
  readonly nativeName: string;
  readonly status: LocaleStatus;
  /** The region of a regional variant, for example "BR" for pt-BR. Absent for a base language. */
  readonly region?: string;
}

/** The source locale. Every other locale is measured against it, and it is the fallback for every visitor. */
export const SOURCE_LOCALE_ID = 'en';

export const LOCALE_REGISTRY: readonly LocaleEntry[] = [
  { id: 'en', segment: 'en', tag: 'en', dir: 'ltr', nativeName: 'English', status: 'published' },
  { id: 'tr', segment: 'tr', tag: 'tr', dir: 'ltr', nativeName: 'Türkçe', status: 'published' },
  { id: 'ar', segment: 'ar', tag: 'ar', dir: 'rtl', nativeName: 'العربية', status: 'published' },
  { id: 'es', segment: 'es', tag: 'es', dir: 'ltr', nativeName: 'Español', status: 'published' },
  { id: 'fr', segment: 'fr', tag: 'fr', dir: 'ltr', nativeName: 'Français', status: 'published' },
  { id: 'de', segment: 'de', tag: 'de', dir: 'ltr', nativeName: 'Deutsch', status: 'published' },
  { id: 'pt-BR', segment: 'pt-br', tag: 'pt-BR', dir: 'ltr', nativeName: 'Português (Brasil)', status: 'published', region: 'BR' },
];

export function publishedLocales(registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry[] {
  return registry.filter((entry) => entry.status === 'published');
}

/** Looks an entry up by URL segment, ignoring case. Returns the entry whatever its status. */
export function findLocaleBySegment(segment: string, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry | undefined {
  const wanted = segment.toLowerCase();
  return registry.find((entry) => entry.segment === wanted);
}

/** Looks an entry up by registry id, ignoring case. Returns the entry whatever its status. */
export function findLocaleById(id: string, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry | undefined {
  const wanted = id.toLowerCase();
  return registry.find((entry) => entry.id.toLowerCase() === wanted);
}

/**
 * The source locale. It must be published: the site cannot run without a complete English experience, so a registry
 * without it is a configuration error, reported at the first call.
 */
export function sourceLocale(registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry {
  const entry = registry.find((item) => item.id === SOURCE_LOCALE_ID);
  if (!entry || entry.status !== 'published') {
    throw new Error(`The locale registry must publish the source locale "${SOURCE_LOCALE_ID}".`);
  }
  return entry;
}
