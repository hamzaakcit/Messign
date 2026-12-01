import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { readCatalog, type SiteCatalog } from './catalogs';
import { usePublicSiteConfig } from './config';
import { sourceLocale, type LocaleEntry } from './locales';

/**
 * The locale of the public page being rendered, and its catalog. Components read copy from useCatalog(). Without a provider
 * the source locale (English) is used, so a component renders correctly when it is tested or mounted on its own.
 */
interface LocaleValue {
  readonly entry: LocaleEntry;
  readonly catalog: SiteCatalog;
}

const defaultValue: LocaleValue = {
  entry: sourceLocale(),
  catalog: readCatalog(sourceLocale()),
};

const LocaleContext = createContext<LocaleValue>(defaultValue);

/**
 * Sets <html lang> and <html dir> while a public page is mounted, and restores what was there before on unmount.
 * It runs before the browser paints (a layout effect): set after paint, the first frame would lay out left to right in
 * the English font and then flip, which shifts the whole page.
 */
export function useDocumentLanguage(entry: LocaleEntry): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previousLang = root.getAttribute('lang');
    const previousDir = root.getAttribute('dir');
    root.setAttribute('lang', entry.tag);
    root.setAttribute('dir', entry.dir);
    return () => {
      if (previousLang === null) root.removeAttribute('lang');
      else root.setAttribute('lang', previousLang);
      if (previousDir === null) root.removeAttribute('dir');
      else root.setAttribute('dir', previousDir);
    };
  }, [entry.tag, entry.dir]);
}

export function LocaleProvider({
  entry,
  catalog,
  children,
}: {
  entry: LocaleEntry;
  /** Optional catalog override. Used by tests with internal fixtures; published locales use their registered catalog. */
  catalog?: SiteCatalog;
  children: ReactNode;
}): JSX.Element {
  useDocumentLanguage(entry);
  const config = usePublicSiteConfig();
  // Read outside useMemo: while a catalog loads, the read throws a promise, and that must reach the Suspense boundary.
  const resolved = catalog ?? config.catalogFor(entry);
  const value = useMemo<LocaleValue>(() => ({ entry, catalog: resolved }), [entry, resolved]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleEntry {
  return useContext(LocaleContext).entry;
}

export function useCatalog(): SiteCatalog {
  return useContext(LocaleContext).catalog;
}
