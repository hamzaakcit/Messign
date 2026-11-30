import { useCallback } from 'react';
import { siteHref } from './paths';
import { useLocale } from './LocaleContext';

/** Returns a function that turns a site path into an href in the current locale. */
export function useSiteHref(): (path: string) => string {
  const locale = useLocale();
  return useCallback((path: string) => siteHref(path, locale), [locale]);
}
