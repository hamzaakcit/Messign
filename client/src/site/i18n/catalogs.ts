import { enCatalog, type SiteCatalog } from './messages/en';
import { SOURCE_LOCALE_ID, type LocaleEntry } from './locales';

export type { SiteCatalog };

/**
 * How each published locale's catalog is obtained. The English catalog is bundled with the public shell, because every
 * public page can fall back to it without waiting. Every other published locale is its own chunk: its import() is the only
 * place its catalog is named, so the chunk is fetched the first time a visitor opens a page in that language, and only then.
 * A planned locale has no loader, so it can never produce copy. A new published locale adds one line here.
 */
const LOADERS: Readonly<Record<string, () => Promise<SiteCatalog>>> = {
  tr: () => import('./messages/tr').then((module) => module.trCatalog),
  ar: () => import('./messages/ar').then((module) => module.arCatalog),
  es: () => import('./messages/es').then((module) => module.esCatalog),
  fr: () => import('./messages/fr').then((module) => module.frCatalog),
  de: () => import('./messages/de').then((module) => module.deCatalog),
  'pt-BR': () => import('./messages/pt-BR').then((module) => module.ptBRCatalog),
};

/** A catalog that could not be fetched. The page shows it with a retry; it is never replaced by English copy. */
export class CatalogLoadError extends Error {
  readonly localeId: string;
  readonly cause: unknown;

  constructor(localeId: string, cause: unknown) {
    super(`The catalog for "${localeId}" could not be loaded.`);
    this.name = 'CatalogLoadError';
    this.localeId = localeId;
    this.cause = cause;
  }
}

type CacheEntry =
  | { readonly state: 'loading'; readonly settled: Promise<void> }
  | { readonly state: 'ready'; readonly catalog: SiteCatalog }
  | { readonly state: 'failed'; readonly error: CatalogLoadError };

/** One entry per locale, kept for the life of the page: a request is made once, and a success is never fetched again. */
const cache = new Map<string, CacheEntry>();

function startLoading(id: string, loader: () => Promise<SiteCatalog>): void {
  // The promise handed to React always resolves. A failure is recorded in the cache, so the render that reads it can show
  // the error, and no rejection goes unhandled.
  const settled = loader().then(
    (catalog) => {
      cache.set(id, { state: 'ready', catalog });
    },
    (cause: unknown) => {
      cache.set(id, { state: 'failed', error: new CatalogLoadError(id, cause) });
    },
  );
  cache.set(id, { state: 'loading', settled });
}

/**
 * The catalog for a published locale, for render code.
 * - Loaded: returns it.
 * - Still loading: throws the pending promise, so the nearest Suspense boundary shows its fallback and renders again when the
 *   catalog is in. A newer navigation never waits for an older request to be used, because each render reads the current locale.
 * - Failed: throws the CatalogLoadError, for the nearest error boundary to show a retry.
 * A locale that is not published never has a catalog.
 */
export function readCatalog(entry: LocaleEntry): SiteCatalog {
  if (entry.status !== 'published') {
    throw new Error(`Locale "${entry.id}" is not published, so it has no catalog in use.`);
  }
  if (entry.id === SOURCE_LOCALE_ID) return enCatalog;

  const current = cache.get(entry.id);
  if (current?.state === 'ready') return current.catalog;
  if (current?.state === 'failed') throw current.error;
  if (current?.state === 'loading') throw current.settled;

  const loader = LOADERS[entry.id];
  if (!loader) throw new Error(`Published locale "${entry.id}" has no catalog.`);
  startLoading(entry.id, loader);
  const started = cache.get(entry.id);
  if (started?.state !== 'loading') throw new Error(`The catalog for "${entry.id}" did not start loading.`);
  throw started.settled;
}

/** The same catalog as a promise, for code outside rendering: tests and anything that needs a catalog before it draws. */
export function loadCatalog(entry: LocaleEntry): Promise<SiteCatalog> {
  try {
    return Promise.resolve(readCatalog(entry));
  } catch (thrown) {
    if (thrown instanceof Promise) return thrown.then(() => readCatalog(entry));
    return Promise.reject(thrown);
  }
}

/** Clears a failed load so the next read starts it again. Called only by an explicit retry from the visitor. */
export function retryCatalog(id: string): void {
  if (cache.get(id)?.state === 'failed') cache.delete(id);
}

/** Whether a locale id has a catalog source at all (English is bundled; the others have a loader). */
export function hasCatalog(id: string): boolean {
  return id === SOURCE_LOCALE_ID || Object.prototype.hasOwnProperty.call(LOADERS, id);
}
