import { createContext, useContext, type ReactNode } from 'react';
import { readCatalog, type SiteCatalog } from './catalogs';
import { LOCALE_REGISTRY, type LocaleEntry } from './locales';

/**
 * What the public site needs to know about locales: which exist (the registry) and where each published locale's copy comes
 * from. Production uses the registry and catalogs in this codebase. Tests can supply a second published locale with its own
 * catalog, so the full shell, selector, notice and routes run against it without publishing anything.
 */
export interface PublicSiteConfig {
  readonly registry: readonly LocaleEntry[];
  /** Returns the catalog, or throws while it loads (a promise) or when it failed (a CatalogLoadError). See readCatalog. */
  readonly catalogFor: (entry: LocaleEntry) => SiteCatalog;
}

export const productionPublicSiteConfig: PublicSiteConfig = {
  registry: LOCALE_REGISTRY,
  catalogFor: readCatalog,
};

const PublicSiteConfigContext = createContext<PublicSiteConfig>(productionPublicSiteConfig);

export function PublicSiteConfigProvider({ value, children }: { value: PublicSiteConfig; children: ReactNode }): JSX.Element {
  return <PublicSiteConfigContext.Provider value={value}>{children}</PublicSiteConfigContext.Provider>;
}

export function usePublicSiteConfig(): PublicSiteConfig {
  return useContext(PublicSiteConfigContext);
}
