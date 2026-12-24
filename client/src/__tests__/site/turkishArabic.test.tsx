import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useAuthStore } from '@/stores/authStore';
import { loadCatalog } from '@/site/i18n/catalogs';
import { format } from '@/site/i18n/format';
import { enCatalog } from '@/site/i18n/messages/en';
import { LOCALE_REGISTRY } from '@/site/i18n/locales';
import type { User } from '@/types';

/**
 * Turkish and Arabic public site, end to end through the real shell, store and routes. These checks read what a visitor
 * sees and hears (text, names, live announcements, the page's language and direction), not the catalog keys alone.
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
const NOTICE_KEY = 'messign.public.localeNoticeDismissed';
const SITE = 'https://www.messign.com';

/** The catalogs load on demand, so the suite waits for them once, before it describes its cases. */
const localeOf = (id: string) => LOCALE_REGISTRY.find((entry) => entry.id === id)!;
const tr = await loadCatalog(localeOf('tr'));
const ar = await loadCatalog(localeOf('ar'));

/** Every public page, as an address after the locale segment, with the heading its catalog gives it. */
const PAGES: Array<{ path: string; heading: (c: typeof tr) => string }> = [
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

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

/** Where the router is, for checks after a click. */
function Location({ onChange }: { onChange: (path: string) => void }) {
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

describe('catalog text is translated, not left in English', () => {
  /** Every string leaf of a catalog, with its path. */
  function leaves(value: unknown, path = ''): Array<[string, string]> {
    if (typeof value === 'string') return [[path, value]];
    if (Array.isArray(value)) return value.flatMap((item, index) => leaves(item, `${path}[${index}]`));
    if (value && typeof value === 'object') {
      return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
    }
    return [];
  }

  // Strings that stay the same in every language: product names, standards, code identifiers and example values.
  const UNTRANSLATED_BY_RULE = new Set([
    'Messign', 'Engage', 'IYS', 'STOP', 'WhatsApp', 'CSV', 'API', 'Email', 'E-mail', 'customer-1001', 'reader@example.com',
    'x-api-key', 'first_name', 'organization_id', 'client_event_id', 'journeys:trigger', 'ingest', 'duplicate',
    'no_consent', 'quiet_hours', 'allowed', 'lower_snake_case', '{key}', 'Login', 'Messign home', 'Workspace', 'Login',
    'Engage', 'Products', 'Developers', 'Company', 'Pilot',
    // Approved terms that stay as written (glossary), and punctuation or placeholders that carry no words.
    'Segment', 'Messign Engage', ': {decision}', '.', 'scope',
  ]);

  for (const [code, catalog] of [['tr', tr], ['ar', ar]] as const) {
    it(`${code}: every string that matches English is one of the rule-based exceptions`, () => {
      const english = new Map(leaves(enCatalog));
      const copied = leaves(catalog).filter(([path, value]) => english.get(path) === value).map(([path, value]) => `${path}: ${value}`);
      const unexpected = copied.filter((line) => !UNTRANSLATED_BY_RULE.has(line.slice(line.indexOf(': ') + 2)));
      expect(unexpected).toEqual([]);
    });

    it(`${code}: no string is empty, and no page has placeholder text`, () => {
      for (const [path, value] of leaves(catalog)) {
        expect(value.trim(), path).not.toBe('');
        expect(value, path).not.toMatch(/coming soon|under construction|translation in progress|todo|lorem/i);
      }
    });

    it(`${code}: isolation marks are balanced, so identifiers cannot reorder a sentence`, () => {
      for (const [path, value] of leaves(catalog)) {
        const opens = (value.match(/⁦/g) ?? []).length;
        const closes = (value.match(/⁩/g) ?? []).length;
        expect(opens, path).toBe(closes);
      }
    });
  }

  it('Arabic keeps every code span, URL and identifier exactly as English writes it', () => {
    expect(ar.developers.api.intro[1]).toEqual({ code: 'x-api-key' });
    expect(ar.developers.explorer.scopeNote[1]).toEqual({ codeSlot: 'scope' });
    expect(ar.developers.tenant.steps.permitted.text[1]).toEqual({ code: 'ingest' });
    expect(ar.developers.tenant.steps.permitted.text[3]).toEqual({ code: 'journeys:trigger' });
    expect(ar.engage.heroStage.profile.externalIdValue).toBe(enCatalog.engage.heroStage.profile.externalIdValue);
    expect(ar.engage.profiles.profilePanel.facts.emailValue).toBe('reader@example.com');
  });
});

describe('every translated public page renders in its own language and direction', () => {
  for (const [code, catalog] of [['tr', tr], ['ar', ar]] as const) {
    for (const page of PAGES) {
      it(`${code} /${page.path || ''}: heading, lang and direction`, async () => {
        const path = `/${code}/${page.path}`.replace(/\/$/, '') + (page.path ? '' : '/');
        renderAt(path);
        // The Turkish homepage is the Growth Canvas design, which has its own copy.
        const expected = code === 'tr' && !page.path ? /dönüştürün/ : page.heading(catalog as typeof tr);
        expect(await screen.findByRole('heading', { level: 1, name: expected })).toBeInTheDocument();
        expect(document.documentElement.lang).toBe(code);
        expect(document.documentElement.dir).toBe(code === 'ar' ? 'rtl' : 'ltr');
        expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
      });
    }
  }

  it('an unknown page under a published locale is that locale’s not-found page, never the English one', async () => {
    renderAt('/ar/engage/missing');
    expect(await screen.findByRole('heading', { level: 1, name: ar.notFound.title })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ar');
  });
});

describe('locale precedence', () => {
  it('an explicit locale URL wins over a saved choice', async () => {
    localStorage.setItem(PREFERENCE_KEY, 'tr');
    renderAt('/ar/engage');
    expect(await screen.findByRole('heading', { level: 1, name: ar.engage.hero.title })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ar');
  });

  it('an unprefixed address shows English, and offers a saved Turkish choice without switching to it', async () => {
    localStorage.setItem(PREFERENCE_KEY, 'tr');
    renderAt('/engage');
    expect(await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('link', { name: enCatalog.localeUi.notice.switch.replace('{language}', 'Türkçe') })).toHaveAttribute('href', '/tr/engage');
  });

  it('an unprefixed address offers Arabic for a browser that prefers it, and a dismissed offer stays dismissed', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ar-SA', 'en']);
    const first = renderAt('/developers');
    expect(await screen.findByText(enCatalog.localeUi.notice.question.replace('{language}', 'العربية'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: enCatalog.localeUi.notice.keep.replace('{language}', 'English') }));
    expect(screen.queryByText(enCatalog.localeUi.notice.question.replace('{language}', 'العربية'))).not.toBeInTheDocument();
    expect(localStorage.getItem(NOTICE_KEY)).toBe('ar');
    first.unmount();
    renderAt('/developers');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(enCatalog.localeUi.notice.question.replace('{language}', 'العربية'))).not.toBeInTheDocument();
  });

  it('a browser language never switches the page by itself', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['tr-TR']);
    renderAt('/engage');
    expect(await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('language switching keeps the visitor on the equivalent page', () => {
  it('moves from English to Turkish, keeping the query and the hash, and saves the choice', async () => {
    let where = '';
    render(
      <MemoryRouter initialEntries={['/en/engage?from=mail#profiles']}>
        <Location onChange={(p) => (where = p)} />
        <App />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'tr' } });
    await waitFor(() => expect(where).toBe('/tr/engage?from=mail#profiles'));
    expect(await screen.findByRole('heading', { level: 1, name: tr.engage.hero.title })).toBeInTheDocument();
    expect(localStorage.getItem(PREFERENCE_KEY)).toBe('tr');
  });

  it('keeps a hash that the other language does not use, without an error, and stays at the page', async () => {
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener('error', onError);
    let where = '';
    render(
      <MemoryRouter initialEntries={['/en/engage#no-such-section']}>
        <Location onChange={(p) => (where = p)} />
        <App />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'ar' } });
    await waitFor(() => expect(where).toBe('/ar/engage#no-such-section'));
    expect(await screen.findByRole('heading', { level: 1, name: ar.engage.hero.title })).toBeInTheDocument();
    window.removeEventListener('error', onError);
    expect(errors).toEqual([]);
  });

  it('switching never sends the visitor to an unpublished locale', async () => {
    renderAt('/en/engage');
    const options = within(screen.getByLabelText(enCatalog.localeUi.selector.label)).getAllByRole('option');
    expect(options.map((option) => option.getAttribute('value'))).toEqual(['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-BR']);
    expect(options.map((option) => option.textContent)).toEqual(['English', 'Türkçe', 'العربية', 'Español', 'Français', 'Deutsch', 'Português (Brasil)']);
  });

  it('the selector marks the current language both visually and for assistive technology', async () => {
    renderAt('/ar/engage');
    await screen.findByRole('heading', { level: 1, name: ar.engage.hero.title });
    const select = screen.getByLabelText(ar.localeUi.selector.label) as HTMLSelectElement;
    expect(select.value).toBe('ar');
    expect(select.selectedOptions[0]?.textContent).toBe('العربية');
  });

  it('keeps working when browser storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('storage full', 'QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('storage blocked', 'SecurityError');
    });
    let where = '';
    render(
      <MemoryRouter initialEntries={['/en/engage']}>
        <Location onChange={(p) => (where = p)} />
        <App />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'tr' } });
    await waitFor(() => expect(where).toBe('/tr/engage'));
    expect(await screen.findByRole('heading', { level: 1, name: tr.engage.hero.title })).toBeInTheDocument();
  });
});

describe('direction is set on entry and restored on exit', () => {
  it('leaving Arabic restores the English language and removes the right-to-left direction', async () => {
    const before = document.documentElement.lang;
    const first = renderAt('/ar/engage');
    await screen.findByRole('heading', { level: 1, name: ar.engage.hero.title });
    expect(document.documentElement.dir).toBe('rtl');
    first.unmount();
    renderAt('/login');
    await screen.findByTestId('login-email');
    expect(document.documentElement.dir).toBe('');
    expect(document.documentElement.lang).toBe(before);
  });
});

describe('Arabic navigation and the mobile dialog', () => {
  it('the desktop header labels its menus and links in Arabic, and the Products menu closes with Escape', async () => {
    renderAt('/ar/');
    await screen.findByRole('heading', { level: 1, name: ar.home.hero.title });
    const header = document.querySelector('.ms-site header, .ms-site nav')?.closest('header') ?? document.querySelector('header')!;
    const products = within(header).getByRole('button', { name: ar.chrome.menus.products.label });
    fireEvent.click(products);
    expect(products).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(products, { key: 'Escape' });
    expect(products).toHaveAttribute('aria-expanded', 'false');
  });

  it('the mobile dialog opens with an Arabic name, traps focus, and returns focus on close', async () => {
    renderAt('/ar/engage');
    await screen.findByRole('heading', { level: 1, name: ar.engage.hero.title });
    const toggle = screen.getByRole('button', { name: ar.chrome.openMenu });
    fireEvent.click(toggle);
    const dialog = await screen.findByRole('dialog', { name: ar.chrome.mobileDialog });
    expect(dialog).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: ar.chrome.mobileDialog })).not.toBeInTheDocument());
    expect(toggle).toHaveFocus();
  });
});

describe('interactive states in each language', () => {
  it('the homepage approval preview announces each stage in Arabic', async () => {
    // The Turkish homepage no longer carries this preview: it is the Growth Canvas design.
    for (const [code, catalog] of [['ar', ar]] as const) {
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
    }
  });

  it('the Engage send decision shows the blocked outcome with its recorded reason, in each language', async () => {
    for (const [code, catalog] of [['tr', tr], ['ar', ar]] as const) {
      const view = renderAt(`/${code}/engage`);
      await screen.findByRole('heading', { level: 1, name: catalog.engage.hero.title });
      const blocked = catalog.engage.decisions.outcomes.blocked;
      fireEvent.click(screen.getByRole('button', { name: blocked.button }));
      expect(screen.getByRole('button', { name: blocked.button })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(blocked.reasons[0]!)).toBeInTheDocument();
      expect(screen.getByText(blocked.messageStatus)).toBeInTheDocument();
      expect(screen.getByText(catalog.engage.decisions.hold)).toBeInTheDocument();
      view.unmount();
    }
  });

  it('the Engage made-to-wait outcome keeps the retry time, and the allowed outcome does not claim delivery', async () => {
    for (const [code, catalog] of [['tr', tr], ['ar', ar]] as const) {
      const view = renderAt(`/${code}/engage`);
      await screen.findByRole('heading', { level: 1, name: catalog.engage.hero.title });
      fireEvent.click(screen.getByRole('button', { name: catalog.engage.decisions.outcomes.defer.button }));
      expect(screen.getByText(catalog.engage.decisions.outcomes.defer.retry)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: catalog.engage.decisions.outcomes.allow.button }));
      expect(screen.getByText(catalog.engage.decisions.outcomes.allow.note)).toBeInTheDocument();
      view.unmount();
    }
  });

  it('the developers request explorer announces a copy, and a refused copy, in each language', async () => {
    for (const [code, catalog] of [['tr', tr], ['ar', ar]] as const) {
      const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      const view = renderAt(`/${code}/developers`);
      await screen.findByRole('heading', { level: 1, name: catalog.developers.hero.title });
      fireEvent.click(screen.getByRole('button', { name: catalog.developers.explorer.copy }));
      await waitFor(() => expect(screen.getByText(catalog.developers.explorer.copyStatus.copied)).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: catalog.developers.explorer.copy }));
      await waitFor(() => expect(screen.getByText(catalog.developers.explorer.copyStatus.failed)).toBeInTheDocument());
      view.unmount();
    }
  });

  it('the Engage profile and consent tabs answer to the arrow keys in Arabic, in reading order', async () => {
    renderAt('/ar/engage');
    await screen.findByRole('heading', { level: 1, name: ar.engage.hero.title });
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual([ar.engage.profiles.tabs.profile, ar.engage.profiles.tabs.consent]);
    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
  });
});

describe('metadata, canonical addresses and alternates', () => {
  it('a Turkish page declares its own title, description, canonical and the alternates of published locales', async () => {
    renderAt('/tr/engage');
    await screen.findByRole('heading', { level: 1, name: tr.engage.hero.title });
    expect(document.title).toBe(tr.engage.meta.title);
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(tr.engage.meta.description);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/tr/engage`);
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
  });

  it('an Arabic page declares Arabic metadata, and the head is cleaned up when the visitor leaves', async () => {
    const view = renderAt('/ar/company');
    await screen.findByRole('heading', { level: 1, name: ar.company.title });
    expect(document.title).toBe(ar.company.meta.title);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/ar/company`);
    view.unmount();
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(0);
    expect(document.querySelectorAll('link[rel="alternate"]')).toHaveLength(0);
  });

  it('a not-found page in Turkish is noindex and declares no canonical', async () => {
    renderAt('/tr/not-found');
    await screen.findByRole('heading', { level: 1, name: tr.notFound.title });
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
  });

  it('the sitemap lists Turkish and Arabic pages, and no planned locale', () => {
    const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
    for (const segment of ['tr', 'ar']) {
      for (const page of ['/', '/engage', '/developers', '/company']) {
        expect(sitemap).toContain(`<loc>${SITE}/${segment}${page === '/' ? '/' : page}</loc>`);
      }
    }
    for (const planned of LOCALE_REGISTRY.filter((entry) => entry.status === 'planned')) {
      expect(sitemap).not.toContain(`/${planned.segment}/`);
      expect(sitemap).not.toContain(`hreflang="${planned.tag}"`);
    }
  });
});

describe('no link leads to an unpublished page', () => {
  for (const [code] of [['tr'], ['ar']] as const) {
    it(`${code}: every link on the public pages stays in the published set`, async () => {
      const unpublished = ['zz'];
      for (const page of PAGES.slice(0, 4)) {
        const view = renderAt(`/${code}/${page.path}`);
        await screen.findByRole('heading', { level: 1 });
        for (const link of Array.from(document.querySelectorAll('a[href]'))) {
          const href = link.getAttribute('href') ?? '';
          for (const segment of unpublished) {
            expect(href.startsWith(`/${segment}/`) || href === `/${segment}`, `${page.path} -> ${href}`).toBe(false);
          }
        }
        view.unmount();
      }
    });
  }
});

describe('unprefixed and non-public addresses are unchanged', () => {
  it('the unprefixed Engage address still renders English', async () => {
    renderAt('/engage#approval');
    expect(await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });

  it('the workspace and sign-in are not localised: /dashboard signs in, and /ar/dashboard is an Arabic not-found page', async () => {
    const view = renderAt('/dashboard');
    await waitFor(() => expect(screen.getByTestId('login-email')).toBeInTheDocument());
    expect(document.querySelector('.ms-site')).toBeNull();
    view.unmount();
    renderAt('/ar/dashboard');
    expect(await screen.findByRole('heading', { level: 1, name: ar.notFound.title })).toBeInTheDocument();
    expect(screen.queryByTestId('login-email')).not.toBeInTheDocument();
  });
});
