import { LOCALE_REGISTRY, findLocaleById, publishedLocales, type LocaleEntry } from './locales';

/**
 * Browser storage for the public site's language preference. It holds two things only:
 * - the visitor's explicit language choice, written when the visitor picks a language;
 * - the visitor's dismissal of a language notice, so the notice is not shown again for that language.
 *
 * Nothing is written automatically. Every read and write is guarded: storage can be missing (server rendering, tests),
 * disabled (privacy modes), full, or hold a value from an older or unknown locale. In each case the site behaves as if no
 * choice were stored, and the URL and the English page are unaffected.
 */

export const LOCALE_CHOICE_KEY = 'messign.public.locale';
export const LOCALE_NOTICE_DISMISSED_KEY = 'messign.public.localeNoticeDismissed';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The browser's localStorage, or null when it cannot be used. Access itself can throw (for example when storage is
 * blocked), so the lookup and a probe write are both guarded.
 */
export function browserStorage(): KeyValueStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probe = 'messign.public.probe';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

function publishedIdOrNull(value: string | null, registry: readonly LocaleEntry[]): string | null {
  if (typeof value !== 'string') return null;
  const entry = findLocaleById(value, registry);
  return entry && entry.status === 'published' ? entry.id : null;
}

/** The saved choice as a published locale id, or null. A malformed or unpublished value reads as no choice. */
export function readSavedLocale(storage: KeyValueStorage | null, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): string | null {
  if (!storage) return null;
  try {
    return publishedIdOrNull(storage.getItem(LOCALE_CHOICE_KEY), registry);
  } catch {
    return null;
  }
}

/** Stores the visitor's explicit choice. Only a published locale can be stored. Returns false when nothing was stored. */
export function writeSavedLocale(
  storage: KeyValueStorage | null,
  id: string,
  registry: readonly LocaleEntry[] = LOCALE_REGISTRY,
): boolean {
  const published = publishedIdOrNull(id, registry);
  if (!storage || !published) return false;
  try {
    storage.setItem(LOCALE_CHOICE_KEY, published);
    return true;
  } catch {
    return false;
  }
}

export function clearSavedLocale(storage: KeyValueStorage | null): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(LOCALE_CHOICE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The locale id whose notice the visitor dismissed, or null. */
export function readDismissedNotice(storage: KeyValueStorage | null, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): string | null {
  if (!storage) return null;
  try {
    return publishedIdOrNull(storage.getItem(LOCALE_NOTICE_DISMISSED_KEY), registry);
  } catch {
    return null;
  }
}

export function dismissNotice(storage: KeyValueStorage | null, id: string, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): boolean {
  const published = publishedIdOrNull(id, registry);
  if (!storage || !published) return false;
  try {
    storage.setItem(LOCALE_NOTICE_DISMISSED_KEY, published);
    return true;
  } catch {
    return false;
  }
}

/** The published locales a visitor may choose from. Empty or single-item lists mean no selector is shown. */
export function selectableLocales(registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry[] {
  return publishedLocales(registry);
}
