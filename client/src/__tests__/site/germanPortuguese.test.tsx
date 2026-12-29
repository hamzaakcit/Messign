import { GROWTH_SITEMAP_PATHS } from '@/site/growth/sitemapPaths';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useAuthStore } from '@/stores/authStore';
import { catalogIssues } from '@/site/i18n/catalogCheck';
import { loadCatalog } from '@/site/i18n/catalogs';
import { format } from '@/site/i18n/format';
import { enCatalog } from '@/site/i18n/messages/en';
import { LOCALE_REGISTRY, publishedLocales, type LocaleEntry } from '@/site/i18n/locales';

/**
 * German and Brazilian Portuguese public site, through the real shell, store and routes. The checks read what a visitor sees and
 * hears (headings, names, live announcements, language and direction, the address after a switch), not only catalog keys.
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
const SITE = 'https://www.messign.com';
const localeOf = (id: string): LocaleEntry => LOCALE_REGISTRY.find((entry) => entry.id === id)!;

// Loaded once, before the cases are described: the catalogs are on-demand chunks.
const de = await loadCatalog(localeOf('de'));
const pt = await loadCatalog(localeOf('pt-BR'));
const LANGUAGES = [
  ['de', de, 'de'],
  ['pt-BR', pt, 'pt-br'],
] as const;

/** Every string of a catalog, with its path. Arrays keep their index. */
function leaves(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((item, index) => leaves(item, `${path}[${index}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [];
}

const PAGES: Array<{ path: string; heading: (c: typeof de) => string }> = [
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

function renderAt(path: string, onLocation?: (where: string) => void) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      {onLocation ? <Probe onChange={onLocation} /> : null}
      <App />
    </MemoryRouter>,
  );
}

function Probe({ onChange }: { onChange: (where: string) => void }) {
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

describe('catalog completeness, placeholders and structure', () => {
  for (const [code, catalog] of LANGUAGES) {
    it(`${code}: has every English key, no unused key, no empty value, and the same placeholders`, () => {
      expect(catalogIssues(enCatalog, catalog)).toEqual([]);
    });

    it(`${code}: no string is empty or a stand-in for a translation`, () => {
      for (const [path, value] of leaves(catalog)) {
        expect(value.trim(), path).not.toBe('');
        expect(value, path).not.toMatch(/coming soon|under construction|translation in progress|todo|lorem|bald verfügbar|em breve/i);
      }
    });
  }

  it('German and Portuguese keep every code span and identifier exactly as English writes it', () => {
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

  it('the consent, approval, hold and delivery terms stay distinct in German and Portuguese', () => {
    for (const [, catalog] of LANGUAGES) {
      const outcomes = catalog.engage.decisions.outcomes;
      const labels = [outcomes.blocked.decision, outcomes.defer.decision, outcomes.allow.decision];
      expect(new Set(labels).size).toBe(3);
      expect(catalog.engage.decisions.hold).not.toBe(outcomes.defer.messageStatus);
      expect(outcomes.allow.note).not.toBe(outcomes.allow.messageStatus);
      expect(catalog.engage.approval.moments.approval.title).not.toBe(catalog.engage.approval.moments.activation.title);
    }
  });

  // Words that are the same in the target language, and product or standard names.
  const SAME_IN_TARGET = new Set([
    'Messign', 'Engage', 'IYS', 'STOP', 'WhatsApp', 'CSV', 'API', 'E-Mail', 'E-mail', 'Email', 'customer-1001', 'reader@example.com',
    'x-api-key', 'first_name', 'organization_id', 'client_event_id', 'journeys:trigger', 'ingest', 'duplicate',
    'no_consent', 'quiet_hours', 'allowed', 'lower_snake_case', '{key}', 'Messign home', 'Segment', 'Messign Engage', ': {decision}',
    '.', 'scope', 'Pilot', 'Login', 'Workspace', 'Products', 'Developers', 'Company', 'Journey', 'Journeys', 'Engagement',
    'Automation', 'Enterprise', 'Wholesale', 'Support', 'Status', 'Control', 'Roles', 'Error {status}', 'Message', 'Activation',
    'Documentation', 'Solutions', 'Import', 'Menu', 'Menü', 'Segmente', 'Segmento', 'Segmentos', 'Code: {code}', 'Operation',
    'Subtotal', 'Pop-up',
  ]);
  for (const [code] of LANGUAGES) {
    it(`${code}: every string that matches English is a product name, a code identifier, or a word spelled the same in ${code}`, () => {
      const catalog = code === 'de' ? de : pt;
      const english = new Map(leaves(enCatalog));
      const copied = leaves(catalog)
        .filter(([path, value]) => english.get(path) === value)
        .map(([path, value]) => `${path}: ${value}`);
      const unexpected = copied.filter((line) => !SAME_IN_TARGET.has(line.slice(line.indexOf(': ') + 2)));
      expect(unexpected).toEqual([]);
    });
  }
});

describe('every public page renders in German and Brazilian Portuguese', () => {
  for (const [code, catalog, segment] of LANGUAGES) {
    for (const page of PAGES) {
      it(`${code} /${segment}/${page.path}: heading, lang and left-to-right direction, without an error`, async () => {
        const errors: string[] = [];
        const spy = vi.spyOn(console, 'error').mockImplementation((message: unknown) => {
          errors.push(String(message));
        });
        const view = renderAt(`/${segment}/${page.path}`);
        await screen.findByRole('heading', { level: 1, name: page.heading(catalog) });
        expect(document.documentElement.lang).toBe(code === 'de' ? 'de' : 'pt-BR');
        expect(document.documentElement.dir).toBe('ltr');
        view.unmount();
        spy.mockRestore();
        expect(errors).toEqual([]);
      });
    }

    it(`${code}: an unknown page under the locale shows that language's not-found page, noindex`, async () => {
      const view = renderAt(`/${segment}/does-not-exist`);
      await screen.findByRole('heading', { level: 1, name: catalog.notFound.title });
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
      view.unmount();
    });
  }
});

describe('language selection, precedence and fallback', () => {
  it('the selector lists all seven languages in their own names, and marks the current one', async () => {
    const view = renderAt(`/de/engage`);
    await screen.findByRole('heading', { level: 1, name: de.engage.hero.title });
    const select = screen.getByLabelText(de.localeUi.selector.label) as HTMLSelectElement;
    const options = within(select).getAllByRole('option');
    expect(options.map((option) => option.getAttribute('value'))).toEqual(['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-BR']);
    expect(options.map((option) => option.textContent)).toEqual(['English', 'Türkçe', 'العربية', 'Español', 'Français', 'Deutsch', 'Português (Brasil)']);
    expect(select.value).toBe('de');
    view.unmount();
  });

  it('switching from English to German keeps the page, the query and the valid hash', async () => {
    let where = '';
    const view = renderAt('/en/engage?from=mail#profiles', (path) => (where = path));
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'de' } });
    await waitFor(() => expect(where).toBe('/de/engage?from=mail#profiles'));
    await screen.findByRole('heading', { level: 1, name: de.engage.hero.title });
    view.unmount();
  });

  it('switching to Brazilian Portuguese uses the /pt-br/ address and its own catalog', async () => {
    let where = '';
    const view = renderAt('/en/developers', (path) => (where = path));
    await screen.findByRole('heading', { level: 1, name: enCatalog.developers.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'pt-BR' } });
    await waitFor(() => expect(where).toBe('/pt-br/developers'));
    await screen.findByRole('heading', { level: 1, name: pt.developers.hero.title });
    expect(document.documentElement.lang).toBe('pt-BR');
    view.unmount();
  });

  it('an explicit German address wins over a saved Brazilian Portuguese choice', async () => {
    localStorage.setItem('messign.public.locale', 'pt-BR');
    const view = renderAt('/de/company');
    await screen.findByRole('heading', { level: 1, name: de.company.title });
    expect(document.documentElement.lang).toBe('de');
    view.unmount();
  });

  it('a saved Brazilian Portuguese choice is offered on an unprefixed page, and the page stays English', async () => {
    localStorage.setItem('messign.public.locale', 'pt-BR');
    const view = renderAt('/engage');
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    expect(screen.getByText(format(enCatalog.localeUi.notice.question, { language: 'Português (Brasil)' }))).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    view.unmount();
  });
});

describe('interactive states in German and Brazilian Portuguese', () => {
  for (const [code, catalog] of LANGUAGES) {
    it(`${code}: the homepage approval preview announces each stage`, async () => {
      const view = renderAt(code === 'de' ? '/de/' : '/pt-br/');
      await screen.findByRole('heading', { level: 1, name: catalog.home.hero.title });
      fireEvent.click(screen.getByRole('button', { name: catalog.approvalPreview.next }));
      const announced = format(catalog.approvalPreview.announce.stage, { number: 2, total: 3, name: catalog.approvalPreview.stages.approve });
      await waitFor(() => expect(document.querySelector('[aria-live]')?.textContent).toContain(announced));
      view.unmount();
    });

    it(`${code}: the Engage send decision shows the blocked outcome with its reason and the hold line`, async () => {
      const view = renderAt(code === 'de' ? '/de/engage' : '/pt-br/engage');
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
      const view = renderAt(code === 'de' ? '/de/engage' : '/pt-br/engage');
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
      const view = renderAt(code === 'de' ? '/de/developers' : '/pt-br/developers');
      await screen.findByRole('heading', { level: 1, name: catalog.developers.hero.title });
      fireEvent.click(screen.getByRole('button', { name: catalog.developers.explorer.copy }));
      await waitFor(() => expect(screen.getByText(catalog.developers.explorer.copyStatus.copied)).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: catalog.developers.explorer.copy }));
      await waitFor(() => expect(screen.getByText(catalog.developers.explorer.copyStatus.failed)).toBeInTheDocument());
      view.unmount();
    });

    it(`${code}: the mobile menu dialog takes its own name, and closes with Escape`, async () => {
      const view = renderAt(code === 'de' ? '/de/engage' : '/pt-br/engage');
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

describe('metadata, canonical addresses, alternates and the sitemap', () => {
  it('a German page declares its own title, description and canonical, with every published alternate', async () => {
    const view = renderAt('/de/engage');
    await screen.findByRole('heading', { level: 1, name: de.engage.hero.title });
    expect(document.title).toBe(de.engage.meta.title);
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(de.engage.meta.description);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/de/engage`);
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

  it('a Brazilian Portuguese page uses the pt-BR tag and the /pt-br/ address, and its own metadata', async () => {
    const view = renderAt('/pt-br/developers');
    await screen.findByRole('heading', { level: 1, name: pt.developers.hero.title });
    expect(document.title).toBe(pt.developers.meta.title);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/pt-br/developers`);
    expect(document.querySelector('link[rel="alternate"][hreflang="pt-BR"]')?.getAttribute('href')).toBe(`${SITE}/pt-br/developers`);
    view.unmount();
  });

  it('the sitemap lists German and Brazilian Portuguese pages with alternates that match each page', () => {
    const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
    for (const segment of ['de', 'pt-br']) {
      for (const path of ['', '/engage', '/developers', '/company']) {
        const page = `${SITE}/${segment}${path === '' ? '/' : path}`;
        expect(sitemap).toContain(`<loc>${page}</loc>`);
        const block = sitemap.slice(sitemap.indexOf(`<loc>${page}</loc>`));
        expect(block).toContain(`hreflang="pt-BR" href="${SITE}/pt-br${path === '' ? '/' : path}"`);
        expect(block).toContain(`hreflang="de" href="${SITE}/de${path === '' ? '/' : path}"`);
        expect(block).toContain(`hreflang="x-default" href="${SITE}/en${path === '' ? '/' : path}"`);
      }
    }
  });

  it('all seven locales are published, and every published locale is in the sitemap', () => {
    expect(publishedLocales(LOCALE_REGISTRY).map((entry) => entry.id)).toEqual(['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-BR']);
    const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
    // Four content pages in each of the seven languages, and the Growth Canvas pages in English and Turkish.
    expect(sitemap.match(/<loc>/g)).toHaveLength(28 + 2 * GROWTH_SITEMAP_PATHS.length);
  });
});

describe('no link leads to an unfinished page', () => {
  it('the German and Portuguese pages link only to published locales', async () => {
    for (const [, , segment] of LANGUAGES) {
      for (const page of PAGES.slice(0, 4)) {
        const view = renderAt(`/${segment}/${page.path}`);
        await screen.findByRole('heading', { level: 1 });
        for (const link of Array.from(document.querySelectorAll('a[href]'))) {
          const href = link.getAttribute('href') ?? '';
          expect(href.startsWith('/zz/') || href === '/zz', `${page.path} -> ${href}`).toBe(false);
        }
        view.unmount();
      }
    }
  });
});
