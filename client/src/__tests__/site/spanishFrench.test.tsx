import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useAuthStore } from '@/stores/authStore';
import { loadCatalog } from '@/site/i18n/catalogs';
import { catalogIssues } from '@/site/i18n/catalogCheck';
import { format } from '@/site/i18n/format';
import { enCatalog } from '@/site/i18n/messages/en';
import { LOCALE_REGISTRY, publishedLocales } from '@/site/i18n/locales';

/**
 * Spanish and French public site through the real shell, store and routes. The checks read what a visitor sees and hears
 * (text, names, live announcements, the page's language and direction, the address after a switch), not the catalog keys alone.
 * Both languages are branch-local: they are published on this branch and still await native-language review.
 */
vi.mock('@/lib/api', () => ({
  authAPI: { login: vi.fn(), logout: vi.fn(), refresh: vi.fn() },
  API_ORIGIN: '',
  assertNotHtmlApiResponse: vi.fn(),
}));
vi.mock('@/lib/authToken', () => ({
  getAccessToken: vi.fn(() => null),
  setAccessToken: vi.fn(),
  registerAccessTokenReader: vi.fn(),
}));
vi.mock('@/components/notifications/NotificationSocketSubscriber', () => ({ NotificationSocketSubscriber: () => null }));
vi.mock('@/lib/socket', () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
  getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
}));

const SIGNED_OUT = { user: null, accessToken: null, expiresAt: null, mustChangePassword: false, isAuthenticated: false, isAdmin: false };
const PREFERENCE_KEY = 'messign.public.locale';
const SITE = 'https://www.messign.com';

/** The catalogs load on demand, so the suite waits for them once, before it describes its cases. */
const localeOf = (id: string) => LOCALE_REGISTRY.find((entry) => entry.id === id)!;
const es = await loadCatalog(localeOf('es'));
const fr = await loadCatalog(localeOf('fr'));

/** Every string of a catalog, with its path. Arrays keep their index, so a missing item is reported by its place. */
function leaves(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((item, index) => leaves(item, `${path}[${index}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [];
}
const LANGUAGES = [
  ['es', es],
  ['fr', fr],
] as const;

/** Every public page, as an address after the locale segment, with the heading its catalog gives it. */
const PAGES: Array<{ path: string; heading: (c: typeof es) => string }> = [
  { path: '', heading: (c) => c.home.hero.title },
  { path: 'engage', heading: (c) => c.engage.hero.title },
  { path: 'developers', heading: (c) => c.developers.hero.title },
  { path: 'company', heading: (c) => c.company.title },
  { path: 'contact', heading: (c) => c.contact.title },
  { path: 'infrastructure', heading: (c) => c.infrastructure.title },
  { path: 'solutions/engagement', heading: (c) => c.solutions.pages.engagement.title },
  { path: 'solutions/automation', heading: (c) => c.solutions.pages.automation.title },
  { path: 'solutions/enterprise', heading: (c) => c.solutions.pages.enterprise.title },
  { path: 'solutions/wholesale', heading: (c) => c.solutions.pages.wholesale.title },
];

function renderAt(path: string, onLocation?: (path: string) => void) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      {onLocation ? <Probe onChange={onLocation} /> : null}
      <App />
    </MemoryRouter>,
  );
}

/** Reports the router's address after each render, so a test can check where a switch led. */
function Probe({ onChange }: { onChange: (path: string) => void }) {
  const { pathname, search, hash } = useLocation();
  onChange(`${pathname}${search}${hash}`);
  return null;
}

beforeEach(() => {
  // jsdom has no layout: hash navigation scrolls with these, and a browser provides them.
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  vi.stubEnv('DEV', false);
  useAuthStore.setState({ ...SIGNED_OUT, _hasHydrated: true });
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute('dir');
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  useAuthStore.setState({ ...SIGNED_OUT, _hasHydrated: true });
  localStorage.clear();
  sessionStorage.clear();
});

describe('catalog completeness and placeholders', () => {
  for (const [code, catalog] of LANGUAGES) {
    it(`${code}: has every English key, no unused key, no empty value, and the same placeholders`, () => {
      expect(catalogIssues(enCatalog, catalog)).toEqual([]);
    });

    it(`${code}: no string is empty or a stand-in for a translation`, () => {
      for (const [path, value] of leaves(catalog)) {
        expect(value.trim(), path).not.toBe('');
        expect(value, path).not.toMatch(/coming soon|under construction|translation in progress|todo|lorem/i);
      }
    });
  }

  // Strings that stay the same in every language: product names, standards, code identifiers and example values.
  const UNTRANSLATED_BY_RULE = new Set([
    'Messign', 'Engage', 'IYS', 'STOP', 'WhatsApp', 'CSV', 'API', 'Email', 'E-mail', 'customer-1001', 'reader@example.com',
    'x-api-key', 'first_name', 'organization_id', 'client_event_id', 'journeys:trigger', 'ingest', 'duplicate',
    'no_consent', 'quiet_hours', 'allowed', 'lower_snake_case', '{key}', 'Messign home', 'Login', 'Workspace', 'Products',
    'Developers', 'Company', 'Messign Engage', ': {decision}', '.', 'scope', 'Pilot', 'Segment',
  ]);

  // Words that are spelled the same in the target language (cognates or the glossary term). Each is a real word, not English left in place.
  const SAME_SPELLING: Record<string, Set<string>> = {
    es: new Set(['Control', 'Roles', 'Error {status}', 'Subtotal']),
    fr: new Set(['Menu', 'Import', 'Segments', 'Message', 'Activation', 'Documentation', 'Solutions']),
  };

  for (const [code] of LANGUAGES) {
    it(`${code}: every string that matches English is a rule-based exception or a word spelled the same in ${code}`, () => {
      const catalog = code === 'es' ? es : fr;
      const english = new Map(leaves(enCatalog));
      const copied = leaves(catalog)
        .filter(([path, value]) => english.get(path) === value)
        .map(([path, value]) => `${path}: ${value}`);
      const unexpected = copied.filter((line) => {
        const value = line.slice(line.indexOf(': ') + 2);
        return !UNTRANSLATED_BY_RULE.has(value) && !SAME_SPELLING[code]!.has(value);
      });
      expect(unexpected).toEqual([]);
    });
  }

  it('Spanish and French keep every code span and identifier exactly as English writes it', () => {
    for (const [, catalog] of LANGUAGES) {
      expect(catalog.developers.api.intro[1]).toEqual({ code: 'x-api-key' });
      expect(catalog.developers.explorer.scopeNote[1]).toEqual({ codeSlot: 'scope' });
      expect(catalog.developers.tenant.steps.permitted.text[1]).toEqual({ code: 'ingest' });
      expect(catalog.developers.tenant.steps.permitted.text[3]).toEqual({ code: 'journeys:trigger' });
      expect(catalog.engage.heroStage.profile.externalIdValue).toBe(enCatalog.engage.heroStage.profile.externalIdValue);
      expect(catalog.engage.profiles.profilePanel.facts.emailValue).toBe('reader@example.com');
      expect(catalog.engage.decisions.outcomes.blocked.code).toBe('no_consent');
      expect(catalog.engage.decisions.outcomes.allow.code).toBe('allowed');
    }
  });

  it('the consent, approval, hold and delivery terms stay distinct in each language', () => {
    for (const [, catalog] of LANGUAGES) {
      const outcomes = catalog.engage.decisions.outcomes;
      const labels = [outcomes.blocked.decision, outcomes.defer.decision, outcomes.allow.decision];
      expect(new Set(labels).size).toBe(3);
      expect(catalog.engage.decisions.hold).not.toBe(outcomes.defer.messageStatus);
      expect(catalog.engage.decisions.outcomes.allow.note).not.toBe(catalog.engage.decisions.outcomes.allow.messageStatus);
    }
  });
});

describe('every public page renders in Spanish and French', () => {
  for (const [code, catalog] of LANGUAGES) {
    for (const page of PAGES) {
      it(`${code} /${page.path || ''}: heading, lang and left-to-right direction`, async () => {
        const errors: string[] = [];
        const spy = vi.spyOn(console, 'error').mockImplementation((message: unknown) => {
          errors.push(String(message));
        });
        const view = renderAt(`/${code}/${page.path}`);
        await screen.findByRole('heading', { level: 1, name: page.heading(catalog) });
        expect(document.documentElement.lang).toBe(code);
        expect(document.documentElement.dir).toBe('ltr');
        view.unmount();
        spy.mockRestore();
        expect(errors).toEqual([]);
      });
    }

    it(`${code}: an unknown page under the locale is that language's not-found page, noindex`, async () => {
      const view = renderAt(`/${code}/does-not-exist`);
      await screen.findByRole('heading', { level: 1, name: catalog.notFound.title });
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
      view.unmount();
    });
  }
});

describe('address precedence, switching and fallback', () => {
  it('an explicit address wins over a saved Turkish preference', async () => {
    localStorage.setItem(PREFERENCE_KEY, 'tr');
    const view = renderAt('/fr/engage');
    await screen.findByRole('heading', { level: 1, name: fr.engage.hero.title });
    expect(document.documentElement.lang).toBe('fr');
    view.unmount();
  });

  it('switching from English to French keeps the page, the query and the valid hash', async () => {
    let where = '';
    const view = renderAt('/en/engage?from=mail#profiles', (path) => (where = path));
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'fr' } });
    await waitFor(() => expect(where).toBe('/fr/engage?from=mail#profiles'));
    await screen.findByRole('heading', { level: 1, name: fr.engage.hero.title });
    view.unmount();
  });

  it('switching from Spanish to French keeps the equivalent page', async () => {
    let where = '';
    const view = renderAt('/es/developers', (path) => (where = path));
    await screen.findByRole('heading', { level: 1, name: es.developers.hero.title });
    fireEvent.change(screen.getByLabelText(es.localeUi.selector.label), { target: { value: 'fr' } });
    await waitFor(() => expect(where).toBe('/fr/developers'));
    await screen.findByRole('heading', { level: 1, name: fr.developers.hero.title });
    view.unmount();
  });

  it('storage that is blocked does not stop the Spanish page or the language choice', async () => {
    const throwing = () => {
      throw new DOMException('storage blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(throwing);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(throwing);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(throwing);
    let where = '';
    const view = renderAt('/en/company', (path) => (where = path));
    await screen.findByRole('heading', { level: 1, name: enCatalog.company.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'es' } });
    await waitFor(() => expect(where).toBe('/es/company'));
    await screen.findByRole('heading', { level: 1, name: es.company.title });
    view.unmount();
  });
});

describe('language selector and suggestion', () => {
  it('lists the seven languages in their own names, in the order the site states them', async () => {
    const view = renderAt('/es/engage');
    await screen.findByRole('heading', { level: 1, name: es.engage.hero.title });
    const select = screen.getByLabelText(es.localeUi.selector.label) as HTMLSelectElement;
    const options = within(select).getAllByRole('option');
    expect(options.map((option) => option.getAttribute('value'))).toEqual(['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-BR']);
    expect(options.map((option) => option.textContent)).toEqual(['English', 'Türkçe', 'العربية', 'Español', 'Français', 'Deutsch', 'Português (Brasil)']);
    expect(select.value).toBe('es');
    view.unmount();
  });

  it('marks the current language for assistive technology, in French as well', async () => {
    const view = renderAt('/fr/company');
    await screen.findByRole('heading', { level: 1, name: fr.company.title });
    expect((screen.getByLabelText(fr.localeUi.selector.label) as HTMLSelectElement).value).toBe('fr');
    view.unmount();
  });

  it('an English page offers no Spanish or French suggestion when the visitor saved no choice', async () => {
    const view = renderAt('/en/');
    // The English homepage is the Growth Canvas design, which has its own headline.
    await screen.findByRole('heading', { level: 1, name: /into\s+growth/ }, { timeout: 5000 });
    expect(screen.queryByText(/Read this page in/)).toBeNull();
    view.unmount();
  });

  it('a saved French choice offers a dismissable notice on an unprefixed page and keeps English', async () => {
    localStorage.setItem(PREFERENCE_KEY, 'fr');
    const view = renderAt('/engage');
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByText(format(enCatalog.localeUi.notice.question, { language: 'Français' }))).toBeInTheDocument();
    view.unmount();
  });
});

describe('interactive states in Spanish and French', () => {
  for (const [code, catalog] of LANGUAGES) {
    it(`${code}: the homepage approval preview announces each stage`, async () => {
      const view = renderAt(`/${code}/`);
      await screen.findByRole('heading', { level: 1, name: catalog.home.hero.title });
      fireEvent.click(screen.getByRole('button', { name: catalog.approvalPreview.next }));
      const announced = format(catalog.approvalPreview.announce.stage, {
        number: 2,
        total: 3,
        name: catalog.approvalPreview.stages.approve,
      });
      await waitFor(() => expect(document.querySelector('[aria-live]')?.textContent).toContain(announced));
      view.unmount();
    });

    it(`${code}: the Engage send decision shows the blocked outcome with its recorded reason and the hold line`, async () => {
      const view = renderAt(`/${code}/engage`);
      await screen.findByRole('heading', { level: 1, name: catalog.engage.hero.title });
      const blocked = catalog.engage.decisions.outcomes.blocked;
      fireEvent.click(screen.getByRole('button', { name: blocked.button }));
      expect(screen.getByRole('button', { name: blocked.button })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(blocked.reasons[0]!)).toBeInTheDocument();
      expect(screen.getByText(blocked.messageStatus)).toBeInTheDocument();
      expect(screen.getByText(catalog.engage.decisions.hold)).toBeInTheDocument();
      view.unmount();
    });

    it(`${code}: the made-to-wait outcome keeps its retry time, and the allowed outcome does not claim delivery`, async () => {
      const view = renderAt(`/${code}/engage`);
      await screen.findByRole('heading', { level: 1, name: catalog.engage.hero.title });
      fireEvent.click(screen.getByRole('button', { name: catalog.engage.decisions.outcomes.defer.button }));
      expect(screen.getByText(catalog.engage.decisions.outcomes.defer.retry)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: catalog.engage.decisions.outcomes.allow.button }));
      expect(screen.getByText(catalog.engage.decisions.outcomes.allow.note)).toBeInTheDocument();
      view.unmount();
    });

    it(`${code}: the developers explorer announces a copy, and a refused copy`, async () => {
      const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      const view = renderAt(`/${code}/developers`);
      await screen.findByRole('heading', { level: 1, name: catalog.developers.hero.title });
      fireEvent.click(screen.getByRole('button', { name: catalog.developers.explorer.copy }));
      await waitFor(() => expect(screen.getByText(catalog.developers.explorer.copyStatus.copied)).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: catalog.developers.explorer.copy }));
      await waitFor(() => expect(screen.getByText(catalog.developers.explorer.copyStatus.failed)).toBeInTheDocument());
      view.unmount();
    });

    it(`${code}: the mobile menu dialog takes its own name, and closes with Escape`, async () => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
      const view = renderAt(`/${code}/engage`);
      await screen.findByRole('heading', { level: 1, name: catalog.engage.hero.title });
      const toggle = screen.getByRole('button', { name: catalog.chrome.openMenu });
      fireEvent.click(toggle);
      const dialog = await screen.findByRole('dialog', { name: catalog.chrome.mobileDialog });
      fireEvent.keyDown(dialog, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('dialog', { name: catalog.chrome.mobileDialog })).not.toBeInTheDocument());
      expect(toggle).toHaveFocus();
      view.unmount();
    });
  }
});

describe('no request leaves the page during these interactions', () => {
  it('the French decision buttons and the Spanish copy action make no API request', async () => {
    const requests: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      requests.push(String(input));
      return Promise.resolve(new Response('{}', { status: 200 }));
    }) as unknown as typeof fetch;
    try {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      const engage = renderAt('/fr/engage');
      await screen.findByRole('heading', { level: 1, name: fr.engage.hero.title });
      fireEvent.click(screen.getByRole('button', { name: fr.engage.decisions.outcomes.allow.button }));
      engage.unmount();
      const developers = renderAt('/es/developers');
      await screen.findByRole('heading', { level: 1, name: es.developers.hero.title });
      fireEvent.click(screen.getByRole('button', { name: es.developers.explorer.copy }));
      await waitFor(() => expect(writeText).toHaveBeenCalled());
      developers.unmount();
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(requests.filter((url) => url.includes('/api/'))).toEqual([]);
  });
});

describe('metadata, canonical addresses and alternates', () => {
  it('a Spanish page declares its own title, description and canonical, with every published alternate', async () => {
    const view = renderAt('/es/engage');
    await screen.findByRole('heading', { level: 1, name: es.engage.hero.title });
    expect(document.title).toBe(es.engage.meta.title);
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(es.engage.meta.description);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/es/engage`);
    const alternates = Array.from(document.querySelectorAll('link[rel="alternate"]')).map((link) => [link.getAttribute('hreflang'), link.getAttribute('href')]);
    expect(alternates).toEqual([
      ['en', `${SITE}/en/engage`],
      ['tr', `${SITE}/tr/engage`],
      ['ar', `${SITE}/ar/engage`],
      ['es', `${SITE}/es/engage`],
      ['fr', `${SITE}/fr/engage`],
      ['de', `${SITE}/de/engage`],
      ['pt-BR', `${SITE}/pt-br/engage`],
      ['x-default', `${SITE}/en/engage`],
    ]);
    view.unmount();
    expect(document.querySelectorAll('link[rel="alternate"]')).toHaveLength(0);
  });

  it('a French page declares French metadata, not a translation of English', async () => {
    const view = renderAt('/fr/developers');
    await screen.findByRole('heading', { level: 1, name: fr.developers.hero.title });
    expect(document.title).toBe(fr.developers.meta.title);
    expect(document.title).not.toBe(enCatalog.developers.meta.title);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/fr/developers`);
    view.unmount();
  });

  it('the sitemap lists the Spanish and French pages with alternates that match each page', () => {
    const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
    for (const segment of ['es', 'fr']) {
      for (const path of ['', '/engage', '/developers', '/company']) {
        const page = `${SITE}/${segment}${path === '' ? '/' : path}`;
        expect(sitemap).toContain(`<loc>${page}</loc>`);
        const block = sitemap.slice(sitemap.indexOf(`<loc>${page}</loc>`));
        expect(block).toContain(`hreflang="es" href="${SITE}/es${path === '' ? '/' : path}"`);
        expect(block).toContain(`hreflang="fr" href="${SITE}/fr${path === '' ? '/' : path}"`);
        expect(block).toContain(`hreflang="x-default" href="${SITE}/en${path === '' ? '/' : path}"`);
      }
    }
  });
});

describe('no link or alternate leads to an unfinished page', () => {
  // Every locale in the production registry is now published; the planned-locale rule is tested with a fixture elsewhere.
  const unfinished: string[] = LOCALE_REGISTRY.filter((entry) => entry.status === 'planned').map((entry) => entry.segment);

  it('all seven launch languages are published, and no planned locale remains in the production registry', () => {
    expect(unfinished).toEqual([]);
    expect(publishedLocales(LOCALE_REGISTRY).map((entry) => entry.id)).toEqual(['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-BR']);
  });

  for (const [code] of LANGUAGES) {
    it(`${code}: every link on the public pages stays in the published set`, async () => {
      for (const page of PAGES.slice(0, 4)) {
        const view = renderAt(`/${code}/${page.path}`);
        await screen.findByRole('heading', { level: 1 });
        for (const link of Array.from(document.querySelectorAll('a[href]'))) {
          const href = link.getAttribute('href') ?? '';
          for (const segment of unfinished) {
            expect(href.startsWith(`/${segment}/`) || href === `/${segment}`, `${page.path} -> ${href}`).toBe(false);
          }
        }
        view.unmount();
      }
    });
  }
});
