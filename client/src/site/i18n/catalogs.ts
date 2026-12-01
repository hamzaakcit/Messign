import { enCatalog, type SiteCatalog } from './messages/en';
import { arCatalog } from './messages/ar';
import { esCatalog } from './messages/es';
import { frCatalog } from './messages/fr';
import { trCatalog } from './messages/tr';

export type { SiteCatalog };
import { findLocaleById, type LocaleEntry } from './locales';

/**
 * Catalogs by locale id. Only published locales have one. Looking up a locale that has no catalog is a configuration error,
 * because a published locale without a complete catalog would render untranslated text.
 */
export const CATALOGS: Readonly<Record<string, SiteCatalog>> = {
  en: enCatalog,
  tr: trCatalog,
  ar: arCatalog,
  es: esCatalog,
  fr: frCatalog,
};

export function catalogFor(entry: LocaleEntry): SiteCatalog {
  if (entry.status !== 'published') {
    throw new Error(`Locale "${entry.id}" is not published, so it has no catalog in use.`);
  }
  const catalog = CATALOGS[entry.id];
  if (!catalog) throw new Error(`Published locale "${entry.id}" has no catalog.`);
  return catalog;
}

export function hasCatalog(id: string): boolean {
  return findLocaleById(id) !== undefined && Object.prototype.hasOwnProperty.call(CATALOGS, id);
}

