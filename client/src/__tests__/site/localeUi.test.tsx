import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LocaleProvider, useCatalog, useLocale } from '@/site/i18n/LocaleContext';
import { LanguageSelector } from '@/site/i18n/LanguageSelector';
import { LocaleNotice } from '@/site/i18n/LocaleNotice';
import { LocaleUnavailablePage } from '@/site/i18n/LocaleUnavailable';
import { LOCALE_CHOICE_KEY, LOCALE_NOTICE_DISMISSED_KEY } from '@/site/i18n/preference';
import { applyPageHead } from '@/site/i18n/head';
import { LOCALE_REGISTRY, sourceLocale, type LocaleEntry } from '@/site/i18n/locales';
import { enCatalog, type SiteCatalog } from '@/site/i18n/messages/en';
import { emptyValues, extraKeys, leafPaths, mapStrings, missingKeys, placeholderMismatches } from '@/site/i18n/catalogCheck';
import { PrimaryLink } from '@/site/ui';
import { renderRich } from '@/site/i18n/rich';
import { RequestPath } from '@/site/developers/RequestPath';

const EN = sourceLocale();
const FIXTURE_TR: LocaleEntry = { id: 'tr', segment: 'tr', tag: 'tr', dir: 'ltr', nativeName: 'Türkçe', status: 'published' };
const FIXTURE_RTL: LocaleEntry = { id: 'xx-rtl', segment: 'xx-rtl', tag: 'ar', dir: 'rtl', nativeName: 'Fixture (RTL)', status: 'published' };
const FIXTURE_REGISTRY: LocaleEntry[] = [EN, FIXTURE_TR, FIXTURE_RTL];

/** Internal fixture catalog: the English copy with every string marked, so it is visibly a fixture, not a translation. */
const RTL_FIXTURE_CATALOG: SiteCatalog = mapStrings(enCatalog, (value) => `‏${value}`);

function LocationProbe(): JSX.Element {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</p>;
}

function LocaleProbe(): JSX.Element {
  const locale = useLocale();
  const catalog = useCatalog();
  return (
    <p data-testid="probe">
      {locale.id}|{locale.dir}|{catalog.chrome.skipToContent}
    </p>
  );
}

function setBrowserLanguages(values: string[]): void {
  Object.defineProperty(window.navigator, 'languages', { configurable: true, get: () => values });
}

const root = document.documentElement;

beforeEach(() => {
  root.setAttribute('lang', 'en');
  root.removeAttribute('dir');
  window.localStorage.clear();
  setBrowserLanguages(['en-US', 'en']);
});

afterEach(() => {
  window.localStorage.clear();
  document.head.querySelectorAll('[data-site-managed], meta[name="robots"], link[rel="canonical"]').forEach((node) => node.remove());
});

describe('catalog coverage', () => {
  it('has every English feature the public site renders', () => {
    expect(Object.keys(enCatalog).sort()).toEqual(
      ['approvalPreview', 'chrome', 'company', 'contact', 'developers', 'engage', 'home', 'infrastructure', 'localeUi', 'notFound', 'solutions'].sort(),
    );
  });

  it('has no empty English string, and every English string is a non-empty value', () => {
    expect(emptyValues(enCatalog)).toEqual([]);
    expect(leafPaths(enCatalog).length).toBeGreaterThan(300);
  });

  it('reports a missing key, an extra key and a changed placeholder', () => {
    const candidate = JSON.parse(JSON.stringify(enCatalog)) as Record<string, unknown>;
    delete (candidate.chrome as Record<string, unknown>).skipToContent;
    (candidate.approvalPreview as Record<string, unknown>).extra = 'unused';
    (candidate.approvalPreview as { announce: { stage: string } }).announce.stage = 'Stage of {total}';

    expect(missingKeys(enCatalog, candidate)).toEqual(['chrome.skipToContent']);
    expect(extraKeys(enCatalog, candidate)).toEqual(['approvalPreview.extra']);
    expect(placeholderMismatches(enCatalog, candidate)).toEqual(['approvalPreview.announce.stage']);
  });

  it('treats an empty string as missing content', () => {
    const candidate = mapStrings(enCatalog, (value) => (value === 'Skip to content' ? '   ' : value));
    expect(emptyValues(candidate)).toEqual(['chrome.skipToContent']);
  });

  it('a fixture catalog matches the English reference in keys and placeholders', () => {
    expect(missingKeys(enCatalog, RTL_FIXTURE_CATALOG)).toEqual([]);
    expect(extraKeys(enCatalog, RTL_FIXTURE_CATALOG)).toEqual([]);
    expect(placeholderMismatches(enCatalog, RTL_FIXTURE_CATALOG)).toEqual([]);
  });
});

describe('document language and direction', () => {
  it('sets lang and dir while a locale is mounted, and restores the previous values on unmount', () => {
    const view = render(
      <LocaleProvider entry={FIXTURE_RTL} catalog={RTL_FIXTURE_CATALOG}>
        <LocaleProbe />
      </LocaleProvider>,
    );
    expect(root.getAttribute('lang')).toBe('ar');
    expect(root.getAttribute('dir')).toBe('rtl');
    view.unmount();
    expect(root.getAttribute('lang')).toBe('en');
    expect(root.hasAttribute('dir')).toBe(false);
  });

  it('gives components the locale and its catalog, and English without a provider', () => {
    render(<LocaleProbe />);
    expect(screen.getByTestId('probe').textContent).toBe(`en|ltr|${enCatalog.chrome.skipToContent}`);
  });
});

describe('right-to-left fixture', () => {
  it('mirrors only the directional arrow, and leaves the rest of the markup alone', () => {
    const { container } = render(
      <MemoryRouter>
        <LocaleProvider entry={FIXTURE_RTL} catalog={RTL_FIXTURE_CATALOG}>
          <PrimaryLink href="/engage">Explore</PrimaryLink>
        </LocaleProvider>
      </MemoryRouter>,
    );
    const arrows = container.querySelectorAll('.ms-icon-directional');
    expect(arrows).toHaveLength(1);
    expect(container.querySelectorAll('svg').length).toBe(1);
  });

  it('keeps code, endpoints and identifiers readable left to right', () => {
    render(
      <LocaleProvider entry={FIXTURE_RTL} catalog={RTL_FIXTURE_CATALOG}>
        <pre className="dev-code" data-testid="code">
          <code>POST /api/engage/v1/events:track</code>
        </pre>
      </LocaleProvider>,
    );
    const css = readFileSync(resolve(process.cwd(), 'src/site/site.css'), 'utf8');
    expect(css).toMatch(/\.ms-site code,\s*\.ms-site pre\s*\{[^}]*direction:\s*ltr/);
    expect(css).toMatch(/\.ms-site code,\s*\.ms-site pre\s*\{[^}]*unicode-bidi:\s*isolate/);
    expect(screen.getByTestId('code').textContent).toBe('POST /api/engage/v1/events:track');
  });

  it('does not reverse the order of a workflow: the steps stay in DOM order', () => {
    const { container } = render(
      <LocaleProvider entry={FIXTURE_RTL} catalog={RTL_FIXTURE_CATALOG}>
        <RequestPath />
      </LocaleProvider>,
    );
    const titles = Array.from(container.querySelectorAll('.dev-path__title')).map((node) => (node.textContent ?? '').replace(/\u200F/g, ''));
    expect(titles).toEqual(['Your application', 'Authorized request', 'Tenant-scoped operation', 'Response']);
    const numbers = Array.from(container.querySelectorAll('.dev-path__index')).map((node) => node.textContent);
    expect(numbers).toEqual(['1', '2', '3', '4']);
  });

  it('uses logical properties in the new localisation styles, and never mirrors a whole page', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/site/site.css'), 'utf8');
    const block = css.slice(css.indexOf('/* ---- Localisation'));
    expect(block).toMatch(/padding-inline/);
    expect(block).not.toMatch(/padding-(left|right)\s*:/);
    expect(block).not.toMatch(/margin-(left|right)\s*:/);
    const mirrors = Array.from(css.matchAll(/([^{}]+)\{[^}]*scaleX\(-1\)[^}]*\}/g)).map((match) => match[1]!.trim());
    expect(mirrors).toHaveLength(1);
    expect(mirrors[0]).toContain('[dir="rtl"] .ms-icon-directional');
  });
});

describe('language selector', () => {
  it('renders nothing while only one locale is published', () => {
    const { container } = render(
      <MemoryRouter>
        <LocaleProvider entry={EN}>
          <LanguageSelector registry={[EN]} />
        </LocaleProvider>
      </MemoryRouter>,
    );
    expect(container.querySelector('select')).toBeNull();
    expect(container.textContent).toBe('');
  });

  it('lists published locales with their native names, and moves to the same page in the chosen locale', () => {
    window.localStorage.clear();
    render(
      <MemoryRouter initialEntries={['/engage?from=mail#profiles']}>
        <Routes>
          <Route
            path="*"
            element={
              <LocaleProvider entry={EN}>
                <LanguageSelector registry={FIXTURE_REGISTRY} />
                <LocationProbe />
              </LocaleProvider>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    const select = screen.getByRole('combobox', { name: enCatalog.localeUi.selector.label }) as HTMLSelectElement;
    const names = within(select).getAllByRole('option').map((option) => option.textContent);
    expect(names).toEqual(['English', 'Türkçe', 'Fixture (RTL)']);
    expect(select.value).toBe('en');
    fireEvent.change(select, { target: { value: 'tr' } });
    expect(screen.getByTestId('location').textContent).toBe('/tr/engage?from=mail#profiles');
    expect(window.localStorage.getItem(LOCALE_CHOICE_KEY)).toBe('tr');
  });
});

describe('language notice', () => {
  function renderNotice(path: string): ReturnType<typeof render> {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="*"
            element={
              <LocaleProvider entry={EN}>
                <LocaleNotice registry={FIXTURE_REGISTRY} />
                <LocationProbe />
              </LocaleProvider>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('offers a saved, published locale on an unprefixed page, without changing the page', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    renderNotice('/engage');
    expect(screen.getByText('Read this page in Türkçe?')).toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toBe('/engage');
  });

  it('takes the visitor to the same page in the offered locale when asked', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    renderNotice('/engage#approval');
    fireEvent.click(screen.getByRole('link', { name: 'Switch to Türkçe' }));
    expect(screen.getByTestId('location').textContent).toBe('/tr/engage#approval');
    expect(window.localStorage.getItem(LOCALE_CHOICE_KEY)).toBe('tr');
  });

  it('stays hidden after the visitor dismisses it, and remembers the dismissal', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    const view = renderNotice('/engage');
    fireEvent.click(screen.getByRole('button', { name: 'Keep English' }));
    expect(screen.queryByText('Read this page in Türkçe?')).toBeNull();
    expect(window.localStorage.getItem(LOCALE_NOTICE_DISMISSED_KEY)).toBe('tr');
    view.unmount();
    renderNotice('/engage');
    expect(screen.queryByText('Read this page in Türkçe?')).toBeNull();
  });

  it('is suppressed by an explicit locale in the address', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    renderNotice('/xx-rtl/engage');
    expect(screen.queryByText(/Read this page in/)).toBeNull();
  });

  it('uses the browser languages when nothing is saved', () => {
    setBrowserLanguages(['tr-TR', 'en-US']);
    renderNotice('/');
    expect(screen.getByText('Read this page in Türkçe?')).toBeInTheDocument();
  });

  it('shows nothing with only English published', () => {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, 'tr');
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <LocaleProvider entry={EN}>
          <LocaleNotice registry={[EN]} />
        </LocaleProvider>
      </MemoryRouter>,
    );
    expect(container.querySelector('section')).toBeNull();
  });
});

describe('unavailable locale page', () => {
  it('says the page is not available, links to the English page, and is kept out of search', () => {
    render(
      <MemoryRouter initialEntries={['/tr/engage#approval']}>
        <Routes>
          <Route path="/tr/*" element={<LocaleUnavailablePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: enCatalog.localeUi.unavailable.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: enCatalog.localeUi.unavailable.english })).toHaveAttribute('href', '/en/engage#approval');
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.body.textContent ?? '').not.toMatch(/coming soon|under construction|translation in progress/i);
  });
});

describe('page head', () => {
  it('writes title, description and canonical, and restores the previous head on cleanup', () => {
    document.title = 'Before';
    const cleanup = applyPageHead({ title: 'Engage', description: 'Desc', canonicalPath: '/en/engage' });
    expect(document.title).toBe('Engage');
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Desc');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.messign.com/en/engage');
    cleanup();
    expect(document.title).toBe('Before');
    expect(document.querySelector('meta[name="description"]')).toBeNull();
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
  });

  it('writes no description when the page supplies none', () => {
    const cleanup = applyPageHead({ title: 'No description', canonicalPath: '/en/' });
    expect(document.querySelector('meta[name="description"]')).toBeNull();
    cleanup();
  });

  it('marks a page noindex only while it is mounted', () => {
    const cleanup = applyPageHead({ title: 'Missing', canonicalPath: '/en/not-found', noindex: true });
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
    cleanup();
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('adds reciprocal hreflang alternates only when more than one locale is published', () => {
    const onlyEnglish = LOCALE_REGISTRY.map((entry) => ({ ...entry, status: entry.id === 'en' ? ('published' as const) : ('planned' as const) }));
    const none = applyPageHead({ title: 'One', canonicalPath: '/en/engage', registry: onlyEnglish });
    expect(document.querySelectorAll('link[rel="alternate"]')).toHaveLength(0);
    none();

    const several = applyPageHead({ title: 'Two', canonicalPath: '/en/engage', registry: FIXTURE_REGISTRY });
    const hreflangs = Array.from(document.querySelectorAll('link[rel="alternate"]')).map((link) => link.getAttribute('hreflang'));
    expect(hreflangs).toEqual(['en', 'tr', 'ar', 'x-default']);
    several();
    expect(document.querySelectorAll('link[rel="alternate"]')).toHaveLength(0);
  });
});

describe('rich text rendering', () => {
  it('renders code parts as code elements inside the text', () => {
    render(<p data-testid="rich">{renderRich(['Use ', { code: 'x-api-key' }, ' here.'])}</p>);
    const paragraph = screen.getByTestId('rich');
    expect(paragraph.querySelector('code')?.textContent).toBe('x-api-key');
    expect(paragraph.textContent).toBe('Use x-api-key here.');
  });
});
