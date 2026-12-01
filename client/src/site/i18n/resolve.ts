import { LOCALE_REGISTRY, findLocaleById, findLocaleBySegment, publishedLocales, sourceLocale, type LocaleEntry } from './locales';

/**
 * Locale resolution for the public website. Pure functions only: no storage, no network, no document access.
 *
 * Precedence, highest first:
 *   1. An explicit locale URL segment that names a published locale.
 *   2. The visitor's saved explicit choice (a published locale id).
 *   3. Browser language preferences, in the order the browser states them.
 *   4. A trusted country signal, as a secondary suggestion only.
 *   5. English, the source locale.
 *
 * What the caller does with the answer is deliberate. resolveLocale answers "which locale should this visitor be offered".
 * It does not decide what a page shows. A request without a locale segment always renders the English page: that page is
 * the canonical one, and a crawler must not receive a different language because of its headers. A visitor's offer is shown
 * as a notice that the visitor can accept or dismiss (see ./LocaleNotice.tsx). Nothing here redirects anyone.
 */

/** A country signal the site may trust. Only a signal with `trusted: true` is used, and no provider is integrated yet. */
export interface CountrySignal {
  /** ISO 3166-1 alpha-2 code, for example "TR". */
  readonly countryCode: string;
  /** Where the signal came from. Reserved for a future provider; no provider exists in this codebase. */
  readonly provenance: 'first-party-setting' | 'hosting-header' | 'provider';
  readonly trusted: true;
}

/** Suggested published locale for each country. Used only when a trusted country signal is supplied. */
export const COUNTRY_LOCALE_HINTS: Readonly<Record<string, string>> = {
  TR: 'tr',
  SA: 'ar',
  ES: 'es',
  FR: 'fr',
  DE: 'de',
  BR: 'pt-BR',
};

export type LocaleSource = 'url' | 'saved' | 'browser' | 'country' | 'source';

export interface LocaleInput {
  /** The first path segment, when the URL carries one. Matched case-insensitively. */
  readonly urlSegment?: string | null;
  /** The value stored by the visitor's own choice. Never written automatically. */
  readonly savedChoice?: string | null;
  /** navigator.languages, or Accept-Language values, in the order the browser states them. */
  readonly browserLanguages?: readonly string[] | null;
  readonly countrySignal?: CountrySignal | null;
  readonly registry?: readonly LocaleEntry[];
}

export interface LocaleResolution {
  readonly locale: LocaleEntry;
  readonly source: LocaleSource;
}

/**
 * Normalises a language tag from user input or a header. Accepts underscores and any casing, returns the lowercase
 * form, and returns null for anything that is not a plausible tag (wrong characters, empty, or too long).
 */
export function normalizeLanguageTag(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().replace(/_/g, '-').toLowerCase();
  if (trimmed.length === 0 || trimmed.length > 35) return null;
  return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(trimmed) ? trimmed : null;
}

/**
 * Matches one language tag to a published locale. An exact match wins. Otherwise the primary language subtag matches a
 * published locale only when exactly one published locale has that language, so the site never guesses between two.
 * "en-GB" resolves to English. "pt" does not resolve while pt-BR is unpublished.
 */
export function matchPublishedTag(tag: unknown, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry | undefined {
  const normalized = normalizeLanguageTag(tag);
  if (!normalized) return undefined;
  const published = publishedLocales(registry);
  const exact = published.find((entry) => entry.tag.toLowerCase() === normalized);
  if (exact) return exact;
  const primary = normalized.split('-')[0];
  const sameLanguage = published.filter((entry) => entry.tag.toLowerCase().split('-')[0] === primary);
  return sameLanguage.length === 1 ? sameLanguage[0] : undefined;
}

function publishedById(id: unknown, registry: readonly LocaleEntry[]): LocaleEntry | undefined {
  if (typeof id !== 'string') return undefined;
  const entry = findLocaleById(id, registry);
  return entry && entry.status === 'published' ? entry : undefined;
}

/** Applies the precedence above and returns the locale the visitor should be offered, with the reason. */
export function resolveLocale(input: LocaleInput = {}): LocaleResolution {
  const registry = input.registry ?? LOCALE_REGISTRY;

  if (input.urlSegment) {
    const fromUrl = findLocaleBySegment(input.urlSegment, registry);
    if (fromUrl && fromUrl.status === 'published') return { locale: fromUrl, source: 'url' };
  }

  const saved = publishedById(input.savedChoice, registry);
  if (saved) return { locale: saved, source: 'saved' };

  for (const language of input.browserLanguages ?? []) {
    const matched = matchPublishedTag(language, registry);
    if (matched) return { locale: matched, source: 'browser' };
  }

  if (input.countrySignal && input.countrySignal.trusted === true) {
    const hinted = COUNTRY_LOCALE_HINTS[input.countrySignal.countryCode.toUpperCase()];
    const fromCountry = hinted ? publishedById(hinted, registry) : undefined;
    if (fromCountry) return { locale: fromCountry, source: 'country' };
  }

  return { locale: sourceLocale(registry), source: 'source' };
}

/**
 * The locale a page renders in. An explicit published segment wins. Without one, the page is the English source page, so
 * the same address never shows two languages depending on the visitor. A published segment is required, not merely known.
 */
export function pageLocaleFor(urlSegment: string | null | undefined, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry {
  if (urlSegment) {
    const entry = findLocaleBySegment(urlSegment, registry);
    if (entry && entry.status === 'published') return entry;
  }
  return sourceLocale(registry);
}

/**
 * The notice offered on a page, if any: the visitor's resolved locale, when it differs from the page's and is published.
 * With only English published, this is always null, so no notice or selector reaches a visitor.
 */
export function localeNoticeFor(resolution: LocaleResolution, pageLocale: LocaleEntry): LocaleEntry | null {
  if (resolution.locale.id === pageLocale.id) return null;
  return resolution.locale.status === 'published' ? resolution.locale : null;
}
