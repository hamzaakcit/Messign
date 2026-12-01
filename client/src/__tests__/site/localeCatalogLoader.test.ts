import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCALE_REGISTRY } from '@/site/i18n/locales';

/**
 * The loader for each published locale's catalog, on its own: one request per locale, no repeat once it is in, a failure
 * that is reported and can be retried, and no automatic second attempt. Each test gets a fresh module, so the cache starts empty.
 */
const TR_CHUNK = '@/site/i18n/messages/tr';
const entry = (id: string) => LOCALE_REGISTRY.find((item) => item.id === id)!;

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.doUnmock(TR_CHUNK);
  vi.restoreAllMocks();
});

describe('catalog loader', () => {
  it('English is read at once, with no request, because it is bundled with the public shell', async () => {
    const { readCatalog } = await import('@/site/i18n/catalogs');
    expect(readCatalog(entry('en')).home.hero.title).toBe('Customer messages, approved before they run.');
  });

  it('a published catalog is requested once, however many reads happen while it loads and after it is in', async () => {
    let requests = 0;
    vi.doMock(TR_CHUNK, async () => {
      requests += 1;
      return await vi.importActual<typeof import('@/site/i18n/messages/tr')>(TR_CHUNK);
    });
    const { loadCatalog } = await import('@/site/i18n/catalogs');
    const [first, second] = await Promise.all([loadCatalog(entry('tr')), loadCatalog(entry('tr'))]);
    const later = await loadCatalog(entry('tr'));
    expect(requests).toBe(1);
    expect(second).toBe(first);
    expect(later).toBe(first);
  });

  it('a failed request is reported as a CatalogLoadError, is not repeated on its own, and a retry fetches it again', async () => {
    let attempts = 0;
    vi.doMock(TR_CHUNK, async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('chunk could not be fetched');
      return await vi.importActual<typeof import('@/site/i18n/messages/tr')>(TR_CHUNK);
    });
    const { CatalogLoadError, loadCatalog, readCatalog, retryCatalog } = await import('@/site/i18n/catalogs');

    await expect(loadCatalog(entry('tr'))).rejects.toBeInstanceOf(CatalogLoadError);
    expect(() => readCatalog(entry('tr'))).toThrow(CatalogLoadError);
    expect(attempts).toBe(1);

    retryCatalog('tr');
    const catalog = await loadCatalog(entry('tr'));
    expect(catalog.home.hero.title).toBe('Müşteri mesajları, gönderilmeden önce onaylanır.');
    expect(attempts).toBe(2);
  });

  it('a planned locale has no catalog, so no request is ever made for it', async () => {
    const { hasCatalog, readCatalog } = await import('@/site/i18n/catalogs');
    const planned = { id: 'zz', segment: 'zz', tag: 'zz', dir: 'ltr', nativeName: 'Fixture', status: 'planned' } as const;
    expect(hasCatalog('zz')).toBe(false);
    expect(() => readCatalog(planned)).toThrow(/is not published/);
  });

  it('German and Brazilian Portuguese each have their own loader, and load their own catalog', async () => {
    const { hasCatalog, loadCatalog } = await import('@/site/i18n/catalogs');
    expect(hasCatalog('de')).toBe(true);
    expect(hasCatalog('pt-BR')).toBe(true);
    const german = await loadCatalog(entry('de'));
    const portuguese = await loadCatalog(entry('pt-BR'));
    expect(german.home.hero.title).toBe('Kundennachrichten, vor dem Versand freigegeben.');
    expect(portuguese.home.hero.title).toBe('Mensagens para clientes, aprovadas antes de serem executadas.');
  });
});
