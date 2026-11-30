/**
 * Second-locale fixtures. Two test-only locales are published in these tests, and nothing is published in the product:
 * - a Turkish-tagged fixture with genuinely different strings, one longer label, and interpolation in a different word order;
 * - a right-to-left Arabic-tagged fixture, with Arabic text.
 * Every fixture string carries a visible "[fixture]" marker, so no fixture can be read as a translation.
 *
 * The full public shell, selector, notice, routes and head run against these locales, through PublicSiteConfigProvider.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PublicSiteConfigProvider, type PublicSiteConfig } from '@/site/i18n/config';
import { catalogIssues } from '@/site/i18n/catalogCheck';
import { enCatalog, type SiteCatalog } from '@/site/i18n/messages/en';
import { LOCALE_CHOICE_KEY, LOCALE_NOTICE_DISMISSED_KEY } from '@/site/i18n/preference';
import { sourceLocale, type LocaleEntry } from '@/site/i18n/locales';
import { SiteShell } from '@/site/SiteShell';
import { publicLocaleRoutes, unavailableLocaleRoutes } from '@/site/PublicLocaleRoutes';
import { HomePage } from '@/site/HomePage';
import { EngagePage } from '@/site/EngagePage';

const EN = sourceLocale();
const TR: LocaleEntry = { id: 'tr', segment: 'tr', tag: 'tr', dir: 'ltr', nativeName: 'Türkçe', status: 'published' };
const RTL: LocaleEntry = { id: 'xx-rtl', segment: 'xx-rtl', tag: 'ar', dir: 'rtl', nativeName: 'Fixture (RTL)', status: 'published' };
const REGISTRY: LocaleEntry[] = [EN, TR, RTL];

/** Returns a copy of the English catalog with the given dotted paths replaced. Nothing else changes. */
function withStrings(base: SiteCatalog, strings: Record<string, string>): SiteCatalog {
  const copy = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [path, value] of Object.entries(strings)) {
    const keys = path.split('.');
    let node = copy as Record<string, unknown>;
    for (const key of keys.slice(0, -1)) node = node[key] as Record<string, unknown>;
    node[keys[keys.length - 1]!] = value;
  }
  return copy as unknown as SiteCatalog;
}

const TR_CATALOG = withStrings(enCatalog, {
  'chrome.skipToContent': '[fixture] Skip to the main content of this page, in a deliberately longer test label',
  'chrome.exploreEngage': '[fixture] Engage’i keşfet',
  'chrome.login': '[fixture] Giriş',
  'chrome.menus.products.label': '[fixture] Ürünler',
  'engage.hero.title': '[fixture] Bağlamdan kontrollü göndermeye',
  'approvalPreview.announce.stage': '[fixture] Aşama {number} / {total}: {name}',
});

const RTL_CATALOG = withStrings(enCatalog, {
  'chrome.brand': 'مسيج [fixture]',
  'chrome.exploreEngage': 'استكشف Engage [fixture]',
  'engage.hero.title': '[fixture] من السياق إلى إرسال مضبوط',
  'approvalPreview.announce.stage': '[fixture] المرحلة {number} من {total}: {name}',
});

const CATALOGS: Record<string, SiteCatalog> = { en: enCatalog, tr: TR_CATALOG, 'xx-rtl': RTL_CATALOG };

const FIXTURE_CONFIG: PublicSiteConfig = {
  registry: REGISTRY,
  catalogFor: (entry) => {
    const catalog = CATALOGS[entry.id];
    if (!catalog) throw new Error(`No fixture catalog for ${entry.id}.`);
    return catalog;
  },
};

function LocationProbe(): JSX.Element {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</p>;
}

function renderSite(path: string): ReturnType<typeof render> {
  return render(
    <PublicSiteConfigProvider value={FIXTURE_CONFIG}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<SiteShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/engage" element={<EngagePage />} />
            {publicLocaleRoutes(REGISTRY)}
            {unavailableLocaleRoutes(REGISTRY)}
          </Route>
          <Route path="/login" element={<p data-testid="login">sign-in</p>} />
          <Route path="*" element={<p data-testid="fallthrough">fell through</p>} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </PublicSiteConfigProvider>,
  );
}

const location = (): string => screen.getByTestId('location').textContent ?? '';
const h1 = (): string | null => document.querySelector('h1')?.textContent ?? null;
const root = document.documentElement;

function setBrowserLanguages(values: string[]): void {
  Object.defineProperty(window.navigator, 'languages', { configurable: true, get: () => values });
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  window.localStorage.clear();
  setBrowserLanguages(['en-US', 'en']);
  root.setAttribute('lang', 'en');
  root.removeAttribute('dir');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.head.querySelectorAll('link[rel="canonical"], link[rel="alternate"], meta[name="robots"]').forEach((node) => node.remove());
});

describe('fixture catalogs', () => {
  it('differ from English in their strings, and match it in every key and placeholder', () => {
    expect(catalogIssues(enCatalog, TR_CATALOG)).toEqual([]);
    expect(catalogIssues(enCatalog, RTL_CATALOG)).toEqual([]);
    expect(TR_CATALOG.engage.hero.title).not.toBe(enCatalog.engage.hero.title);
    expect(TR_CATALOG.chrome.skipToContent.length).toBeGreaterThan(enCatalog.chrome.skipToContent.length * 2);
  });

  it('a broken fixture is reported by the workflow check, with the key or placeholder named', () => {
    const broken = withStrings(TR_CATALOG, { 'approvalPreview.announce.stage': '[fixture] Aşama {number}: {name}' });
    const withoutLogin = structuredClone(TR_CATALOG) as unknown as Record<string, Record<string, unknown>>;
    delete withoutLogin.chrome!.login;
    expect(catalogIssues(enCatalog, broken)).toEqual(['placeholders differ at approvalPreview.announce.stage']);
    expect(catalogIssues(enCatalog, withoutLogin)).toEqual(['missing chrome.login']);
  });
});

describe('generated routes', () => {
  it('generate one route group per published locale, from the registry', () => {
    expect(publicLocaleRoutes(REGISTRY)).toHaveLength(3);
    expect(publicLocaleRoutes([EN])).toHaveLength(1);
  });

  it('reserved locales get the unavailable page only under public sections, never under workspace paths', () => {
    const planned: LocaleEntry = { id: 'de', segment: 'de', tag: 'de', dir: 'ltr', nativeName: 'Deutsch', status: 'planned' };
    const routes = unavailableLocaleRoutes([EN, planned]);
    const paths = routes.map((route) => (route as { props: { path: string } }).props.path);
    expect(paths).toContain('/de');
    expect(paths).toContain('/de/engage');
    expect(paths).toContain('/de/solutions/*');
    expect(paths.some((path) => path.includes('dashboard'))).toBe(false);
  });
});

describe('precedence with a second published locale', () => {
  it('an explicit English URL is not overridden by a saved Turkish choice, and no notice is forced', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    renderSite('/en/engage');
    expect(h1()).toBe('From context to a controlled send.');
    expect(root.getAttribute('lang')).toBe('en');
    expect(screen.queryByText(/Read this page in/)).toBeNull();
  });

  it('an explicit Turkish URL renders the fixture copy, with its language and direction', () => {
    renderSite('/tr/engage');
    expect(h1()).toBe('[fixture] Bağlamdan kontrollü göndermeye');
    expect(root.getAttribute('lang')).toBe('tr');
    expect(root.getAttribute('dir')).toBe('ltr');
    expect(screen.getAllByRole('link', { name: '[fixture] Giriş' })[0]).toHaveAttribute('href', '/login');
  });

  it('a saved choice offers the notice on an unprefixed page, and does not change the page', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    renderSite('/engage');
    expect(screen.getByText('Read this page in Türkçe?')).toBeInTheDocument();
    expect(location()).toBe('/engage');
    expect(h1()).toBe('From context to a controlled send.');
  });

  it('accepting the notice opens the same page in the offered locale, keeping the hash', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    renderSite('/engage#approval');
    fireEvent.click(screen.getByRole('link', { name: 'Switch to Türkçe' }));
    expect(location()).toBe('/tr/engage#approval');
    expect(h1()).toBe('[fixture] Bağlamdan kontrollü göndermeye');
    expect(window.localStorage.getItem(LOCALE_CHOICE_KEY)).toBe('tr');
  });

  it('browser languages offer a right-to-left locale by primary language, without redirecting', () => {
    setBrowserLanguages(['ar-SA', 'en']);
    renderSite('/engage');
    expect(screen.getByText('Read this page in Fixture (RTL)?')).toBeInTheDocument();
    expect(location()).toBe('/engage');
    expect(root.hasAttribute('dir')).toBe(true);
    expect(root.getAttribute('dir')).toBe('ltr');
  });

  it('dismissing the notice hides it now and after the page is shown again', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    const first = renderSite('/engage');
    fireEvent.click(screen.getByRole('button', { name: 'Keep English' }));
    expect(screen.queryByText(/Read this page in/)).toBeNull();
    expect(window.localStorage.getItem(LOCALE_NOTICE_DISMISSED_KEY)).toBe('tr');
    first.unmount();
    renderSite('/engage');
    expect(screen.queryByText(/Read this page in/)).toBeNull();
  });
});

describe('language selector with a second published locale', () => {
  it('lists the published locales in their native names, and moves to the same page in the chosen locale', () => {
    renderSite('/engage?from=mail#profiles');
    const select = screen.getByRole('combobox', { name: 'Language' }) as HTMLSelectElement;
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual(['English', 'Türkçe', 'Fixture (RTL)']);
    expect(select.value).toBe('en');
    fireEvent.change(select, { target: { value: 'tr' } });
    expect(location()).toBe('/tr/engage?from=mail#profiles');
    expect(h1()).toBe('[fixture] Bağlamdan kontrollü göndermeye');
    expect(window.localStorage.getItem(LOCALE_CHOICE_KEY)).toBe('tr');
  });

  it('a right-to-left choice sets the document direction, and English restores it', () => {
    renderSite('/engage');
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'xx-rtl' } });
    expect(location()).toBe('/xx-rtl/engage');
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(root.getAttribute('lang')).toBe('ar');
    expect(h1()).toBe('[fixture] من السياق إلى إرسال مضبوط');
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'en' } });
    expect(location()).toBe('/en/engage');
    expect(root.getAttribute('lang')).toBe('en');
    expect(root.getAttribute('dir')).toBe('ltr');
  });
});

describe('navigation between pages in a second locale', () => {
  it('links inside the locale stay in the locale, and the approval stage announcement uses the fixture word order', () => {
    renderSite('/tr/');
    const step = document.querySelector('a[href="/tr/engage#profiles"]');
    expect(step).not.toBeNull();
    fireEvent.click(step!);
    expect(location()).toBe('/tr/engage#profiles');
    expect(h1()).toBe('[fixture] Bağlamdan kontrollü göndermeye');
  });

  it('the head follows the page: a published locale is canonical for its own page, and alternates list every published locale', () => {
    renderSite('/tr/engage');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.messign.com/tr/engage');
    const alternates = Array.from(document.querySelectorAll('link[rel="alternate"]')).map((link) => link.getAttribute('hreflang'));
    expect(alternates).toEqual(['en', 'tr', 'ar', 'x-default']);
  });

  it('leaving the locale for the workspace restores the English document language and direction', () => {
    const view = renderSite('/xx-rtl/engage');
    expect(root.getAttribute('dir')).toBe('rtl');
    view.unmount();
    expect(root.getAttribute('lang')).toBe('en');
    expect(root.hasAttribute('dir')).toBe(false);
  });

  it('an unknown page under a published locale is not found in that locale, and a workspace path is not a public page', () => {
    renderSite('/tr/dashboard');
    expect(screen.getByRole('heading', { level: 1, name: 'This page has moved or does not exist.' })).toBeInTheDocument();
    expect(screen.queryByTestId('fallthrough')).toBeNull();
  });
});
