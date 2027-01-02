import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CompanyPage } from '@/site/CompanyPage';
import { ContactPage } from '@/site/ContactPage';
import { DevelopersPage } from '@/site/DevelopersPage';
import { EngagePage } from '@/site/EngagePage';
import { HomePage } from '@/site/HomePage';
import { InfrastructurePage } from '@/site/InfrastructurePage';
import { SiteFooter } from '@/site/SiteFooter';
import { SiteNav } from '@/site/SiteNav';
import { SiteShell } from '@/site/SiteShell';
import { SolutionPage } from '@/site/SolutionPage';
import { SiteNotFound } from '@/site/NotFoundPage';
import { skipsDevLoginScreen } from '@/site/paths';
import { SignUpPage } from '@/pages/SignUpPage';
import { GROWTH_SITEMAP_PATHS } from '@/site/growth/sitemapPaths';

/** Public copy must not contain any of these: readiness words, unverified reach, compliance, sales or sign-up CTAs. */
const BANNED = [
  /not built/i,
  /partly available/i,
  /in the workspace/i,
  /by partnership/i,
  /every channel/i,
  /global/i,
  /second line/i,
  /contact sales/i,
  /get started/i,
  /\bSMS\b/,
  /push notification/i,
  /pop-?ups?/i,
  /wholesale/i,
  /\bAI\b/,
  /agentic/i,
  /autonomous/i,
  /self-improving/i,
  /compliant/i,
  /compliance/i,
  /certif/i,
  /\bGDPR\b/,
  /\bKVKK\b/,
  /\bISO\s*\d/i,
  /SOC\s*2/i,
  /trusted by/i,
  /coming soon/i,
  /roadmap/i,
  /\bbeta\b/i,
  /\d+\s*%/,
  /\d+\s+countries/i,
  /Kitapyurdu/i,
  /Lilyana/i,
  /\bmock\b/i,
  /feature flag/i,
  /production gate/i,
  /real-time/i,
  /guaranteed/i,
  /unlimited/i,
  /best-in-class/i,
  /high deliverability/i,
  /open rate/i,
  /click rate/i,
  /revenue/i,
  /uplift/i,
  /campaign performance/i,
  /customer results/i,
  /analytics/i,
  /website tracking/i,
  /preference center/i,
  /take the product tour/i,
  /book a demo/i,
  // The gate records a consent denial as blocked (decision "deny"). It writes no decision row when sending is switched off,
  // so public copy must not describe a decision as "held", nor place the checks before a message exists.
  /\bheld\b/i,
  /before (a |the )?(marketing )?messages? (is|are) created/i,
  /created before (a |the )?(marketing )?messages?/i,
  /pricing/i,
  /AI-powered/i,
  /whatsapp live/i,
];

function renderPublic(path: string, page: JSX.Element, routePath = path): ReturnType<typeof render> {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<SiteShell />}>
          <Route path={routePath} element={page} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

function setReducedMotion(matches: boolean): void {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('reduce') ? matches : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  setReducedMotion(false);
});

afterEach(() => {
  document.body.style.overflow = '';
});

describe('public site: routing', () => {
  it('keeps the public pages outside the dev sign-in screen', () => {
    expect(skipsDevLoginScreen('/')).toBe(true);
    expect(skipsDevLoginScreen('/engage')).toBe(true);
    expect(skipsDevLoginScreen('/solutions/wholesale')).toBe(true);
    expect(skipsDevLoginScreen('/u/token')).toBe(true);
    expect(skipsDevLoginScreen('/join')).toBe(true);
    expect(skipsDevLoginScreen('/login')).toBe(false);
    expect(skipsDevLoginScreen('/dashboard')).toBe(false);
    expect(skipsDevLoginScreen('/marketing')).toBe(false);
  });
});

describe('homepage', () => {
  it('opens with the approved headline, subhead and CTA destinations', () => {
    renderPublic('/', <HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Customer messages, approved before they run.' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Build journeys for your customers, have your team approve them, and inspect each recorded send decision and the reasons for any block or wait.',
      ),
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Explore Engage' })) {
      expect(link).toHaveAttribute('href', '/en/engage');
    }
    expect(screen.getByRole('link', { name: 'Read how it works' })).toHaveAttribute('href', '/en/#workflow');
  });

  it('removes the account-creation note and every dead conversion CTA', () => {
    const { container } = renderPublic('/', <HomePage />);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/does not register a company/i);
    expect(text).not.toMatch(/Take the product tour/i);
    expect(screen.queryByRole('link', { name: /contact sales/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /get started/i })).toBeNull();
  });

  it('tells one workflow story with no channel matrix', () => {
    const { container } = renderPublic('/', <HomePage />);
    expect(container.querySelector('#channels')).toBeNull();
    expect(container.querySelector('#website')).toBeNull();
    expect(container.querySelector('#wholesale')).toBeNull();
    const steps = within(container.querySelector('#workflow') as HTMLElement).getAllByRole('link');
    expect(steps.map((link) => link.getAttribute('href'))).toEqual([
      '/en/engage#profiles',
      '/en/engage#consent',
      '/en/engage#segments',
      '/en/engage#templates',
      '/en/engage#journeys',
      '/en/engage#approval',
      '/en/engage#send-decisions',
    ]);
  });

  it('keeps the Login destination', () => {
    renderPublic('/', <HomePage />);
    for (const link of screen.getAllByRole('link', { name: 'Login' })) {
      expect(link).toHaveAttribute('href', '/login');
    }
  });
});

describe('navigation', () => {
  it('shows the three product menus, with no readiness words and no removed items', () => {
    render(
      <MemoryRouter>
        <SiteNav isAuthenticated={false} />
      </MemoryRouter>,
    );
    const labels = screen.getAllByRole('button').map((button) => button.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Products', 'Developers', 'Company']));
    expect(labels).not.toContain('Solutions');
    expect(screen.queryByRole('link', { name: 'Get Started' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Contact' })).toBeNull();
  });

  it('opens the products menu with the approved links only', () => {
    render(
      <MemoryRouter>
        <SiteNav isAuthenticated={false} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Products' }));
    const menu = document.getElementById(screen.getByRole('button', { name: 'Products' }).getAttribute('aria-controls') ?? '');
    expect(menu).not.toBeNull();
    const links = within(menu as HTMLElement).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/en/engage',
      '/en/engage#email',
      '/en/engage#journeys',
      '/en/engage#profiles',
    ]);
  });

  it('points aria-controls only at a panel that exists, and only while the trigger is expanded', () => {
    render(
      <MemoryRouter>
        <SiteNav isAuthenticated={false} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Products' }));
    for (const button of screen.getAllByRole('button')) {
      const id = button.getAttribute('aria-controls');
      if (button.getAttribute('aria-expanded') === 'true') {
        expect(document.getElementById(id ?? ''), `${button.textContent} controls ${id}`).not.toBeNull();
      } else if (button.getAttribute('aria-expanded') === 'false') {
        expect(id, `${button.textContent} is collapsed`).toBeNull();
      }
    }
  });

  it('lists only the approved links in the footer', () => {
    render(
      <MemoryRouter>
        <SiteFooter />
      </MemoryRouter>,
    );
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual(
      expect.arrayContaining(['/en/engage', '/en/engage#email', '/en/engage#journeys', '/en/engage#profiles', '/en/developers#api', '/en/developers#integrations', '/en/company', '/login']),
    );
    expect(hrefs).not.toContain('/contact');
    expect(hrefs).not.toContain('/signup');
    expect(hrefs.some((href) => href?.startsWith('/solutions'))).toBe(false);
  });

  it('closes the open products menu with Escape and returns focus to its button', () => {
    render(
      <MemoryRouter>
        <SiteNav isAuthenticated={false} />
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', { name: 'Products' });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(button);
  });

  it('opens the mobile dialog, moves focus into it, locks scroll, and closes with Escape back to the toggle', () => {
    render(
      <MemoryRouter>
        <SiteNav isAuthenticated={false} />
      </MemoryRouter>,
    );
    const toggle = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(toggle);
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open menu' }));
  });
});

describe('hash navigation', () => {
  it('scrolls to a section named in the address on direct load and focuses it without a second scroll', () => {
    renderPublic('/engage#journeys', <EngagePage />, '/engage');
    const target = document.getElementById('journeys') as HTMLElement;
    expect(target.scrollIntoView).toBeDefined();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
    expect(document.activeElement).toBe(target);
  });

  it('scrolls instantly under reduced motion', () => {
    setReducedMotion(true);
    renderPublic('/engage#approval', <EngagePage />, '/engage');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' });
  });

  it('follows an in-page link to its section', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<SiteShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/en" element={<HomePage />} />
            <Route path="/engage" element={<EngagePage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    const workflowLink = screen.getByRole('link', { name: 'Read how it works' });
    fireEvent.click(workflowLink);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(document.getElementById('workflow'));
  });

  it('does nothing for an address whose section does not exist', () => {
    renderPublic('/engage#sms', <EngagePage />, '/engage');
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(document.getElementById('sms')).toBeNull();
  });

  it('keeps the removed channel anchors out of the Engage page', () => {
    const { container } = renderPublic('/engage', <EngagePage />);
    for (const id of ['sms', 'whatsapp', 'website', 'push', 'popup', 'wholesale']) {
      expect(container.querySelector(`#${id}`), id).toBeNull();
    }
  });
});

describe('Engage page', () => {
  it('answers the workflow question in the approved order', () => {
    const { container } = renderPublic('/engage', <EngagePage />);
    const order = Array.from(container.querySelectorAll('section[id]')).map((section) => section.id);
    expect(order).toEqual(['profiles', 'consent', 'segments', 'templates', 'journeys', 'approval', 'send-decisions', 'email']);
    expect(container.textContent ?? '').not.toMatch(/Website SDK|event tracking|loader/i);
  });
});

/**
 * The Developers page. Each test works the page the way a visitor does: buttons by name, visible text, and the selected
 * state read from aria-pressed. The examples are checked against the server contract in ./developers/examples.ts.
 */
describe('developer page', () => {
  const PLACEHOLDER = 'https://api.example.com';

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  const explorer = (): HTMLElement => screen.getByRole('group', { name: 'Operation' }).parentElement as HTMLElement;
  const choose = (name: string): void => {
    fireEvent.click(within(explorer()).getByRole('button', { name }));
  };

  it('lists the verified endpoints, one at a time, and does not publish an API origin or the public OpenAPI path', () => {
    const { container } = renderPublic('/developers', <DevelopersPage />);
    const expected: Array<[string, string]> = [
      ['Profile', '/api/engage/v1/profiles:upsert'],
      ['Event', '/api/engage/v1/events:track'],
      ['Journey trigger', '/api/engage/v1/journeys/{key}/trigger'],
    ];
    for (const [name, path] of expected) {
      choose(name);
      expect(within(explorer()).getByText(`${PLACEHOLDER}${path}`)).toBeInTheDocument();
    }
    const text = container.textContent ?? '';
    expect(text).toContain('x-api-key');
    expect(text).not.toMatch(/openapi\.json/i);
    expect(text).not.toMatch(/loader\.js/i);
    // Every address on the page is the labelled placeholder. No real API host is named.
    const addresses = text.match(/https?:\/\/[^\s"<)]+/g) ?? [];
    expect(addresses.length).toBeGreaterThan(0);
    for (const address of addresses) expect(address.startsWith(`${PLACEHOLDER}/`), address).toBe(true);
  });

  it('labels every example as illustrative and says that nothing on the page calls the API', () => {
    renderPublic('/developers', <DevelopersPage />);
    expect(screen.getByText(/Illustrative examples · nothing here calls the API/)).toBeInTheDocument();
    expect(screen.getByText(/Placeholder host for illustration/)).toBeInTheDocument();
    expect(screen.getByText(/Illustrative request path · example data/)).toBeInTheDocument();
  });

  it('marks the selected operation with aria-pressed, and the purpose, request and responses change with it', () => {
    renderPublic('/developers', <DevelopersPage />);
    const profile = within(explorer()).getByRole('button', { name: 'Profile' });
    const event = within(explorer()).getByRole('button', { name: 'Event' });
    expect(profile).toHaveAttribute('aria-pressed', 'true');
    expect(event).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Creates or updates one customer profile, identified by your own customer ID.')).toBeInTheDocument();

    fireEvent.click(event);
    expect(event).toHaveAttribute('aria-pressed', 'true');
    expect(profile).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/Records up to 500 customer events in one request/)).toBeInTheDocument();
    expect(screen.queryByText(/Creates or updates one customer profile/)).toBeNull();
    expect(screen.getByText(/"name": "order_placed"/)).toBeInTheDocument();
  });

  it('shows each trigger response with its status, from the contract', () => {
    renderPublic('/developers', <DevelopersPage />);
    choose('Journey trigger');
    expect(within(explorer()).getByText('202')).toBeInTheDocument();
    expect(within(explorer()).getByText('Enrolled')).toBeInTheDocument();
    expect(within(explorer()).getByText(/"reason": "already_in_journey"/)).toBeInTheDocument();
    expect(within(explorer()).getByText('409')).toBeInTheDocument();
    expect(within(explorer()).getByText(/This idempotency key was already used for a different request/)).toBeInTheDocument();
  });

  it('makes no network request when the visitor switches between examples', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderPublic('/developers', <DevelopersPage />);
    choose('Event');
    choose('Journey trigger');
    choose('Profile');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('copies the visible request, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPublic('/developers', <DevelopersPage />);
    fireEvent.click(within(explorer()).getByRole('button', { name: 'Copy request' }));
    expect(await screen.findByText('Copied the request example.')).toBeInTheDocument();
    const copied = String(writeText.mock.calls[0]?.[0]);
    expect(copied.startsWith(`POST ${PLACEHOLDER}/api/engage/v1/profiles:upsert\n`)).toBe(true);
    expect(copied).toContain('x-api-key: <your API key>');
    expect(copied).toContain('"external_id": "customer-1001"');
  });

  it('copies the example that is visible, not the one that was shown first', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPublic('/developers', <DevelopersPage />);
    choose('Journey trigger');
    fireEvent.click(within(explorer()).getByRole('button', { name: 'Copy request' }));
    await screen.findByText('Copied the request example.');
    expect(String(writeText.mock.calls[0]?.[0])).toContain('POST ' + PLACEHOLDER + '/api/engage/v1/journeys/{key}/trigger');
  });

  it('reports a failed copy and asks the visitor to select the text', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true });
    renderPublic('/developers', <DevelopersPage />);
    fireEvent.click(within(explorer()).getByRole('button', { name: 'Copy request' }));
    expect(await screen.findByText('Copying did not work in this browser. Select the text to copy it.')).toBeInTheDocument();
  });

  it('reports that copying is unavailable where the clipboard does not exist', async () => {
    Reflect.deleteProperty(navigator, 'clipboard');
    renderPublic('/developers', <DevelopersPage />);
    fireEvent.click(within(explorer()).getByRole('button', { name: 'Copy request' }));
    expect(await screen.findByText('Copying is not available in this browser. Select the text to copy it.')).toBeInTheDocument();
  });

  it('keeps focus on the operation the visitor chose, and on the copy button after it is pressed', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
    renderPublic('/developers', <DevelopersPage />);
    const event = within(explorer()).getByRole('button', { name: 'Event' });
    event.focus();
    fireEvent.click(event);
    expect(document.activeElement).toBe(event);
    const copy = within(explorer()).getByRole('button', { name: 'Copy request' });
    copy.focus();
    fireEvent.click(copy);
    expect(document.activeElement).toBe(copy);
    await screen.findByText('Copied the request example.');
    expect(document.activeElement).toBe(copy);
  });

  it('keeps the anchors used by navigation, and links only to destinations that exist', () => {
    const { container } = renderPublic('/developers', <DevelopersPage />);
    for (const id of ['api', 'integrations', 'docs', 'tenant']) expect(container.querySelector(`#${id}`), `#${id}`).not.toBeNull();
    // Only the page's own links; the shared navigation and footer are covered by their own tests.
    const page = container.querySelector('[data-testid="site-developers"]') as HTMLElement;
    const hrefs = Array.from(page.querySelectorAll('a')).map((link) => link.getAttribute('href'));
    for (const href of hrefs) expect(['/en/developers#api', '/en/engage', '/en/engage#journeys', '/en/company', '/login']).toContain(href);
  });

  it('states the tenant and key rules the middleware and tests support, without claims beyond them', () => {
    const { container } = renderPublic('/developers', <DevelopersPage />);
    const text = container.textContent ?? '';
    expect(text).toContain('The tenant comes from the key record. It never comes from the body or the headers.');
    expect(text).toContain('Keys are issued for a tenant by a platform administrator.');
    expect(text).not.toMatch(/\b(certified|certification|compliant|compliance|complete isolation|production-ready|SLA|uptime)\b/i);
    expect(text).not.toMatch(/\bencrypt(ed|ion)\b/i);
  });
});

describe('solution slugs and not-found', () => {
  it('renders the public not-found page for an unknown solution slug', () => {
    renderPublic('/solutions/unknown', <SolutionPage />, '/solutions/:slug');
    expect(screen.getByRole('heading', { level: 1, name: 'This page has moved or does not exist.' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Explore Engage' })[0]).toHaveAttribute('href', '/en/engage');
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/en/');
    expect(document.body.textContent).not.toMatch(/Not on this site/);
  });

  it('keeps the four solution pages reachable with their own title', () => {
    for (const slug of ['engagement', 'automation', 'enterprise', 'wholesale']) {
      const view = renderPublic(`/solutions/${slug}`, <SolutionPage />, '/solutions/:slug');
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
      expect(document.title).toMatch(/Messign$/);
      view.unmount();
    }
  });

  it('renders the not-found page directly', () => {
    render(
      <MemoryRouter>
        <SiteNotFound />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'This page has moved or does not exist.' })).toBeInTheDocument();
  });
});

describe('route metadata', () => {
  const pages: Array<[string, JSX.Element, string]> = [
    ['/', <HomePage />, '/'],
    ['/engage', <EngagePage />, '/engage'],
    ['/developers', <DevelopersPage />, '/developers'],
    ['/company', <CompanyPage />, '/company'],
    ['/contact', <ContactPage />, '/contact'],
    ['/infrastructure', <InfrastructurePage />, '/infrastructure'],
  ];

  it('gives each public route its own title and description, with no generic title', () => {
    const titles = new Set<string>();
    for (const [path, page, routePath] of pages) {
      const view = renderPublic(path, page, routePath);
      const description = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
      expect(document.title, path).not.toMatch(/Messign Workspace/);
      expect(document.title.length, path).toBeGreaterThan(5);
      expect(description.length, path).toBeGreaterThan(40);
      for (const pattern of BANNED) {
        expect(description, `${path} description matched ${pattern}`).not.toMatch(pattern);
      }
      titles.add(document.title);
      view.unmount();
    }
    expect(titles.size).toBe(pages.length);
  });

  it('restores the previous document title when a page unmounts', () => {
    document.title = 'Before';
    const view = renderPublic('/company', <CompanyPage />, '/company');
    expect(document.title).toBe('About Messign');
    view.unmount();
    expect(document.title).toBe('Before');
  });

  it('gives the sign-up address an honest title and description', () => {
    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );
    expect(document.title).toBe('Messign accounts');
    expect(screen.getByText(/provisioned by the Messign team/i)).toBeInTheDocument();
    expect(screen.queryByText(/Contact them/i)).toBeNull();
  });
});

describe('contact and access', () => {
  it('states how access works and offers no contact form, address or request action', () => {
    const { container } = renderPublic('/contact', <ContactPage />, '/contact');
    expect(container.querySelectorAll('form, input, textarea')).toHaveLength(0);
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(container.textContent ?? '').toMatch(/provisioned by the Messign team/i);
    for (const link of screen.getAllByRole('link', { name: 'Login' })) expect(link).toHaveAttribute('href', '/login');
    expect(screen.getAllByRole('link', { name: 'Explore Engage' })[0]).toHaveAttribute('href', '/en/engage');
    expect(container.textContent ?? '').not.toMatch(/contact us|request access|contact your administrator/i);
  });
});

describe('public copy', () => {
  it('does not publish coverage, certifications, customer names, readiness words, or channels that are not public', () => {
    const pages: Array<[string, JSX.Element, string]> = [
      ['/', <HomePage />, '/'],
      ['/engage', <EngagePage />, '/engage'],
      ['/infrastructure', <InfrastructurePage />, '/infrastructure'],
      ['/developers', <DevelopersPage />, '/developers'],
      ['/company', <CompanyPage />, '/company'],
      ['/contact', <ContactPage />, '/contact'],
      ['/solutions/wholesale', <SolutionPage />, '/solutions/:slug'],
      ['/solutions/enterprise', <SolutionPage />, '/solutions/:slug'],
      ['/solutions/automation', <SolutionPage />, '/solutions/:slug'],
      ['/solutions/engagement', <SolutionPage />, '/solutions/:slug'],
    ];
    for (const [path, page, routePath] of pages) {
      const view = renderPublic(path, page, routePath);
      const text = view.container.textContent ?? '';
      const productCopy = view.container.cloneNode(true) as HTMLElement;
      // The separately labeled cart recovery demo uses illustrative channel examples.
      // Keep the restrictions on channel coverage for all product copy outside that demo.
      productCopy.querySelector('[data-testid="engage-cinema"]')?.remove();
      const illustrativeLabels = new Set([/\bSMS\b/.source, /push notification/i.source, /pop-?ups?/i.source]);
      for (const pattern of BANNED) {
        const copy = illustrativeLabels.has(pattern.source) ? productCopy.textContent ?? '' : text;
        expect(copy, `${path} matched ${pattern}`).not.toMatch(pattern);
      }
      view.unmount();
    }
  });
});

describe('crawl files', () => {
  // Vitest runs from the client package root, where the static public folder lives.
  const read = (name: string) => readFileSync(resolve(process.cwd(), 'public', name), 'utf8');

  it('ships a robots.txt that allows the public site and points at the sitemap', () => {
    const robots = read('robots.txt');
    expect(robots).toMatch(/User-agent:\s*\*/);
    expect(robots).toMatch(/Allow:\s*\//);
    expect(robots).toMatch(/Sitemap:\s*https:\/\/www\.messign\.com\/sitemap\.xml/);
  });

  it('lists the canonical content pages of each published locale in the sitemap, and no others', () => {
    const sitemap = read('sitemap.xml');
    const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)).map((match) => match[1]);
    const pages = ['', '/engage', '/developers', '/company'];
    expect(locs).toEqual([
      ...['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-br'].flatMap((segment) => pages.map((page) => `https://www.messign.com/${segment}${page === '' ? '/' : page}`)),
      ...['en', 'tr'].flatMap((segment) => GROWTH_SITEMAP_PATHS.map((path) => `https://www.messign.com/${segment}/${path}`)),
    ]);
  });
});

describe('palette contrast', () => {
  function luminance(hex: string): number {
    const value = hex.replace('#', '');
    const channels = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16) / 255);
    const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function ratio(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  it('keeps the text colours used on navy at 4.5:1 or more', () => {
    const navy = '#0c1733';
    const panel = '#132044';
    for (const colour of ['#9db7ff', '#9fb0cc', '#a8b6cc', '#c9d3e3', '#e6ecf5']) {
      expect(ratio(colour, navy), `${colour} on ${navy}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(colour, panel), `${colour} on ${panel}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the muted text on the paper and band grounds at 4.5:1 or more', () => {
    for (const ground of ['#f3f5f8', '#e7edf5']) {
      expect(ratio('#5c6b80', ground), `#5c6b80 on ${ground}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio('#1a56db', ground), `#1a56db on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('desktop navigation keyboard access', () => {
  // Real focus() calls and document.activeElement. jsdom does not simulate the Tab key, and the project does not have
  // @testing-library/user-event, so the Tab walk itself is checked in the browser (see the session report).
  function renderNav(): void {
    render(
      <MemoryRouter>
        <SiteNav isAuthenticated={false} />
        <button type="button">Outside control</button>
      </MemoryRouter>,
    );
  }
  const trigger = (label: string): HTMLElement => screen.getByRole('button', { name: label });
  const panelOf = (button: HTMLElement): HTMLElement | null => {
    const id = button.getAttribute('aria-controls');
    return id ? document.getElementById(id) : null;
  };
  const focusNow = (element: HTMLElement): void => {
    act(() => {
      element.focus();
    });
  };

  it.each(['Products', 'Developers', 'Company'])('%s: the panel sits right after its trigger in the same list item', (label) => {
    renderNav();
    const button = trigger(label);
    focusNow(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const panel = panelOf(button);
    expect(panel).not.toBeNull();
    expect(panel?.parentElement).toBe(button.parentElement);
    expect(button.compareDocumentPosition(panel as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.activeElement).toBe(button);
  });

  it.each(['Products', 'Developers', 'Company'])('%s: focus reaches its links and the panel stays open', (label) => {
    renderNav();
    const button = trigger(label);
    focusNow(button);
    const panel = panelOf(button) as HTMLElement;
    const links = within(panel).getAllByRole('link');
    expect(links.length).toBeGreaterThan(1);
    for (const link of links) {
      focusNow(link);
      expect(document.activeElement).toBe(link);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(panelOf(button)).toBe(panel);
    }
    focusNow(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('moves on to the next header control after the last panel link, and opens only one panel at a time', () => {
    renderNav();
    const products = trigger('Products');
    focusNow(products);
    const links = within(panelOf(products) as HTMLElement).getAllByRole('link');
    focusNow(links[links.length - 1]);
    focusNow(trigger('Developers'));
    expect(trigger('Developers')).toHaveAttribute('aria-expanded', 'true');
    expect(products).toHaveAttribute('aria-expanded', 'false');
    expect(products.getAttribute('aria-controls')).toBeNull();
  });

  it('keeps the open panel while focus moves to Login or Explore Engage inside the header', () => {
    renderNav();
    const products = trigger('Products');
    focusNow(products);
    focusNow(screen.getAllByRole('link', { name: 'Explore Engage' })[0]);
    expect(products).toHaveAttribute('aria-expanded', 'true');
    focusNow(screen.getByRole('button', { name: 'Open menu' }));
    expect(products).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes the panel when focus leaves the header', () => {
    renderNav();
    const products = trigger('Products');
    focusNow(products);
    focusNow(within(panelOf(products) as HTMLElement).getAllByRole('link')[0]);
    focusNow(screen.getByRole('button', { name: 'Outside control' }));
    expect(products).toHaveAttribute('aria-expanded', 'false');
    expect(panelOf(products)).toBeNull();
  });

  it('Escape closes the panel, returns focus to its trigger, and does not reopen it', () => {
    renderNav();
    const products = trigger('Products');
    focusNow(products);
    focusNow(within(panelOf(products) as HTMLElement).getAllByRole('link')[0]);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(products).toHaveAttribute('aria-expanded', 'false');
    expect(panelOf(products)).toBeNull();
    expect(document.activeElement).toBe(products);
  });

  it('hover opens a panel, and leaving the header closes it', () => {
    renderNav();
    const products = trigger('Products');
    fireEvent.mouseEnter(products);
    expect(products).toHaveAttribute('aria-expanded', 'true');
    fireEvent.mouseLeave(products.closest('header') as HTMLElement);
    expect(products).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('homepage: approved hero and workflow', () => {
  it('keeps the approved headline and the two hero CTAs with their destinations', () => {
    renderPublic('/', <HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Customer messages, approved before they run.' })).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Explore Engage' })) {
      expect(link).toHaveAttribute('href', '/en/engage');
    }
    expect(screen.getByRole('link', { name: 'Read how it works' })).toHaveAttribute('href', '/en/#workflow');
  });

  it('keeps the workflow in the approved order in the DOM', () => {
    renderPublic('/', <HomePage />);
    const workflow = document.getElementById('workflow') as HTMLElement;
    const steps = within(workflow).getAllByRole('link');
    const titles = ['Profile', 'Consent', 'Segment', 'Template', 'Journey', 'Approval', 'Send decision'];
    expect(steps).toHaveLength(titles.length);
    steps.forEach((step, index) => {
      // The step number is decorative text in front of the title.
      const title = (step.textContent ?? '').replace(/^\d+/, '');
      expect(title.startsWith(titles[index]), `step ${index + 1} is ${titles[index]}`).toBe(true);
    });
  });

  it('gives the control principles their approved wording', () => {
    renderPublic('/', <HomePage />);
    const principles = document.getElementById('principles') as HTMLElement;
    expect(within(principles).getByRole('heading', { level: 3, name: 'Prepare' })).toBeInTheDocument();
    expect(within(principles).getByText('A journey waits for an administrator before it can be activated.')).toBeInTheDocument();
    expect(
      within(principles).getByText(
        'A send decision says whether a marketing message can proceed, and gives the reason when it is blocked or made to wait.',
      ),
    ).toBeInTheDocument();
  });
});

describe('interactive approval preview', () => {
  // Behaviour is tested through accessible roles, names and visible text. Only the current stage is in the page, so
  // every query below sees what the visitor can see.
  const preview = (): HTMLElement => screen.getByRole('region', { name: 'Journey: Follow-up message' });
  const stageButton = (name: string): HTMLElement => within(preview()).getByRole('button', { name });
  const nextButton = (): HTMLElement => within(preview()).getByRole('button', { name: 'Next' });
  const previousButton = (): HTMLElement => within(preview()).getByRole('button', { name: 'Previous' });
  const restartButton = (): HTMLElement => within(preview()).getByRole('button', { name: 'Restart example' });
  const currentStage = (): string | null => {
    const current = ['Prepare', 'Approve', 'Decision'].find((name) => stageButton(name).getAttribute('aria-current') === 'step');
    return current ?? null;
  };
  const decisionShown = (): boolean => within(preview()).queryByText('Blocked') !== null;
  const approveExample = (): void => {
    fireEvent.click(stageButton('Approve'));
    fireEvent.click(within(preview()).getByRole('button', { name: 'View approval' }));
    fireEvent.click(within(preview()).getByRole('button', { name: 'Show an approved example' }));
  };

  beforeEach(() => {
    renderPublic('/', <HomePage />);
  });

  it('is labelled as an interactive example and says it does not change a live workspace', () => {
    expect(screen.getByText('Interactive preview · example data')).toBeInTheDocument();
    expect(screen.getByText('Interactions do not change a live workspace.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /publish|save|activate journey/i })).toBeNull();
    expect(within(preview()).queryAllByRole('link')).toHaveLength(0);
  });

  it('explains the first stage without any interaction', () => {
    expect(currentStage()).toBe('Prepare');
    expect(within(preview()).getByRole('heading', { level: 3, name: 'Prepare' })).toBeInTheDocument();
    expect(within(preview()).getByText('Draft, not approved')).toBeInTheDocument();
    expect(within(preview()).getByText(/an administrator approves this version/i)).toBeInTheDocument();
    expect(decisionShown()).toBe(false);
  });

  it('moves forward and back with Next and Previous, and disables Previous on the first stage', () => {
    fireEvent.click(nextButton());
    expect(currentStage()).toBe('Approve');
    expect(within(preview()).getByRole('heading', { level: 3, name: 'Approve' })).toBeInTheDocument();
    expect(within(preview()).queryByRole('heading', { level: 3, name: 'Prepare' })).toBeNull();

    fireEvent.click(previousButton());
    expect(currentStage()).toBe('Prepare');

    fireEvent.click(previousButton());
    expect(currentStage()).toBe('Prepare');
    expect(previousButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('selects a stage directly, and Restart returns to the first stage with the example reset', () => {
    fireEvent.click(stageButton('Decision'));
    expect(currentStage()).toBe('Decision');
    fireEvent.click(restartButton());
    expect(currentStage()).toBe('Prepare');
    approveExample();
    fireEvent.click(stageButton('Decision'));
    expect(decisionShown()).toBe(true);
    fireEvent.click(restartButton());
    expect(currentStage()).toBe('Prepare');
    expect(decisionShown()).toBe(false);
    fireEvent.click(stageButton('Approve'));
    expect(within(preview()).getByRole('button', { name: 'View approval' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('never shows a decision while the journey is still waiting for approval', () => {
    expect(decisionShown()).toBe(false);
    fireEvent.click(stageButton('Approve'));
    expect(decisionShown()).toBe(false);
    fireEvent.click(stageButton('Decision'));
    expect(decisionShown()).toBe(false);
    expect(within(preview()).getByText(/not reached yet/i)).toBeInTheDocument();
    expect(within(preview()).queryByText(/Marketing consent is required/)).toBeNull();
  });

  it('shows the decision only after the example is approved, and it explains the missing consent', () => {
    approveExample();
    expect(within(preview()).getByText('Version status: Approved (example). Stage 3 is now available.')).toBeInTheDocument();
    fireEvent.click(stageButton('Decision'));
    expect(within(preview()).getByText('Blocked')).toBeInTheDocument();
    expect(preview()).toHaveTextContent('Reason: Marketing consent is required before this message can be sent.');
    expect(within(preview()).getByText('Not recorded')).toBeInTheDocument();
    expect(within(preview()).getByText('A blocked message is not sent.')).toBeInTheDocument();
  });

  it('exposes the current stage to assistive technology and announces each stage change once', () => {
    fireEvent.click(nextButton());
    expect(stageButton('Approve')).toHaveAttribute('aria-current', 'step');
    expect(stageButton('Prepare')).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('status')).toHaveTextContent('Stage 2 of 3: Approve');
    fireEvent.click(nextButton());
    expect(screen.getByRole('status')).toHaveTextContent('Stage 3 of 3: Decision');
  });

  it('keeps focus on the control the visitor used, so focus is never lost when a stage changes', () => {
    nextButton().focus();
    fireEvent.click(nextButton());
    expect(document.activeElement).toBe(nextButton());
    stageButton('Prepare').focus();
    fireEvent.click(stageButton('Prepare'));
    expect(document.activeElement).toBe(stageButton('Prepare'));
  });

  it('keeps focus on the approval button after the example is approved, so focus is not lost', () => {
    fireEvent.click(stageButton('Approve'));
    fireEvent.click(within(preview()).getByRole('button', { name: 'View approval' }));
    const approval = within(preview()).getByRole('button', { name: 'Show an approved example' });
    approval.focus();
    fireEvent.click(approval);
    expect(document.activeElement).toBe(approval);
    expect(within(preview()).getByRole('button', { name: 'Approved example shown' })).toHaveAttribute('aria-disabled', 'true');
    expect(within(preview()).getByText('Version status: Approved (example). Stage 3 is now available.')).toBeInTheDocument();
  });

  it('renders only the current stage, so content from other stages cannot take focus or be read', () => {
    expect(within(preview()).queryByRole('heading', { level: 3, name: 'Approve' })).toBeNull();
    expect(within(preview()).queryByRole('heading', { level: 3, name: 'Decision' })).toBeNull();
    expect(within(preview()).queryByRole('button', { name: 'View approval' })).toBeNull();
    fireEvent.click(stageButton('Approve'));
    expect(within(preview()).queryByRole('heading', { level: 3, name: 'Prepare' })).toBeNull();
    expect(within(preview()).getByRole('button', { name: 'View approval' })).toBeInTheDocument();
    expect(within(preview()).queryByText('Not reached yet.')).toBeNull();
  });

  it('shows approval details only after View approval is pressed, and removes them when it is pressed again', () => {
    fireEvent.click(stageButton('Approve'));
    const toggle = within(preview()).getByRole('button', { name: 'View approval' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(preview()).queryByText('What is recorded')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(preview()).getByText('What is recorded')).toBeInTheDocument();
    // aria-controls always names an element that exists, open or closed.
    expect(preview().querySelector(`#${toggle.getAttribute('aria-controls') ?? ''}`)).not.toBeNull();
    fireEvent.click(toggle);
    expect(within(preview()).queryByText('What is recorded')).toBeNull();
  });

  it('keeps focus on View approval while the details open and close, so the visitor can continue from the same control', () => {
    fireEvent.click(stageButton('Approve'));
    const toggle = within(preview()).getByRole('button', { name: 'View approval' });
    toggle.focus();
    fireEvent.click(toggle);
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);
    expect(document.activeElement).toBe(toggle);
  });

  it('describes the journey in Prepare with the trigger types and the message step the engine supports', () => {
    expect(within(preview()).getByText('An event, an API call, a date, or a segment')).toBeInTheDocument();
    expect(within(preview()).getByText('A template, with variables filled in when the message is created')).toBeInTheDocument();
  });

  it('keeps every control a real button with a visible name', () => {
    for (const name of ['Prepare', 'Approve', 'Decision', 'Previous', 'Next', 'Restart example']) {
      expect(within(preview()).getByRole('button', { name }).tagName).toBe('BUTTON');
    }
  });
});

/**
 * Send-decision copy. Each sentence below restates a path in the dispatch flow:
 * - Message rows are created by createMessageOn (server/src/engage/messaging/messages.ts) with no consent, suppression, quiet-hours
 *   or budget check. Template variables are filled in at creation, and a failed fill is recorded for the gate to deny.
 * - evaluateGate (server/src/engage/messaging/gate.ts) runs in dispatchMessage (server/src/engage/messaging/dispatch.ts), before send.
 * - A deny is recorded as a decision and a "blocked" message event. A defer is recorded with a retry time. A hold (sending switched
 *   off) returns before any row is read or written.
 */
describe('send-decision copy matches the dispatch flow', () => {
  it('places the send checks before a message is sent, not before it is created', () => {
    const { container } = renderPublic('/engage', <EngagePage />);
    const text = container.textContent ?? '';
    expect(text).toContain('Before a message is sent, the send decision checks suppression and the budget cap.');
    expect(text).toContain('Before a marketing message is sent, it also checks the customer’s consent, quiet hours and the frequency cap.');
    expect(text).toContain('A message that fails a check is blocked.');
    expect(text).toContain('Quiet hours and the WhatsApp 24-hour recipient limit can make it wait instead.');
    expect(text).toContain('The customer’s trail records each decision, with reasons for any block or wait.');
    expect(text).toContain('While sending is switched off, nothing is dispatched and no decision row is written.');
    expect(text).toContain('A business can switch its sending off at any time.');
    expect(text).toContain('A marketing message is sent only after a send decision allows it.');
    expect(text).not.toMatch(/before a message is created/i);
    expect(text).not.toMatch(/\bheld\b/i);
  });

  it('describes the homepage workflow with the three recorded outcomes and the template behaviour', () => {
    const { container } = renderPublic('/', <HomePage />);
    const workflow = container.querySelector('#workflow') as HTMLElement;
    expect(workflow).toHaveTextContent('Variables are filled in when a message is created. A message that cannot be filled is blocked, not sent blank.');
    expect(workflow).toHaveTextContent('Allowed, blocked, or made to wait. Each decision is recorded.');
    expect(workflow).not.toHaveTextContent(/held/i);
    expect(container.querySelector('#enterprise')?.textContent ?? '').toContain('before a marketing message is sent.');
    expect(container.querySelector('#enterprise')?.textContent ?? '').not.toMatch(/before a marketing message is created/i);
  });

  it('describes the company page decision as a recorded reason, not a held message', () => {
    const { container } = renderPublic('/company', <CompanyPage />);
    expect(container.textContent ?? '').toContain('the reasons for any marketing message that is blocked or made to wait.');
    expect(container.textContent ?? '').not.toMatch(/\bheld\b/i);
  });

  /*
   * Overclaims. A send decision exists only where a gate row was written. An allowed decision carries the code "allowed" and
   * no reasons (gate.ts, recordDecision with reasons = []). Sending switched off returns a hold before any row is written
   * (gate.ts, evaluateGate and evaluateIn; dispatch.ts, dispatchMessage). So no page may say that every or each message has
   * a decision or a reason. The patterns target those claims only; they do not ban the product terms themselves.
   */
  it('does not claim a decision or a reason for every message on any public page or in its description', () => {
    const overclaims = [
      /\b(every|each)\s+(marketing\s+)?messages?\b/i,
      /\bevery\s+send\s+decision\b/i,
      /\breasons?\s+(for|on)\s+(every|each)\b/i,
      /\ba recorded reason for each\b/i,
    ];
    const pages: Array<[string, JSX.Element, string]> = [
      ['/', <HomePage />, '/'],
      ['/engage', <EngagePage />, '/engage'],
      ['/company', <CompanyPage />, '/company'],
      ['/solutions/enterprise', <SolutionPage />, '/solutions/:slug'],
      ['/solutions/automation', <SolutionPage />, '/solutions/:slug'],
    ];
    for (const [path, page, route] of pages) {
      const { container, unmount } = renderPublic(path, page, route);
      const description = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
      const text = `${container.textContent ?? ''}\n${description}`;
      for (const pattern of overclaims) {
        expect(text, `${path} must not match ${pattern}`).not.toMatch(pattern);
      }
      unmount();
    }
  });

  it('keeps the homepage description to the same scoped claim as its hero text', () => {
    renderPublic('/', <HomePage />);
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      'Build customer journeys, have your team approve them, and inspect each recorded send decision and the reasons for any block or wait.',
    );
  });
});

/**
 * The Engage product story. Each test drives the page the way a visitor does: by role, name and visible text. Selected
 * state is read from aria-selected and aria-pressed, not from classes.
 */
describe('Engage product story', () => {
  const ANCHORS = ['profiles', 'consent', 'segments', 'templates', 'journeys', 'approval', 'send-decisions', 'email'];

  beforeEach(() => {
    renderPublic('/engage', <EngagePage />);
  });

  it('opens with the hero heading and a labelled illustration that says it is example data', () => {
    expect(screen.getByRole('heading', { level: 1, name: 'From context to a controlled send.' })).toBeInTheDocument();
    expect(screen.getByText(/Teams work with customer context and consent/)).toBeInTheDocument();
    // The hero's figure is the first figure on the page; it is named by its caption, not by its label.
    const stage = screen.getAllByRole('figure')[0]!;
    expect(within(stage).getByText(/Illustrative preview · example data/)).toBeInTheDocument();
    expect(within(stage).getByText(/The order is approval, then activation, then the send decision at dispatch/)).toBeInTheDocument();
  });

  it('keeps every retained anchor on a heading, in the reading order', () => {
    for (const id of ANCHORS) {
      const section = document.getElementById(id);
      expect(section, `#${id} exists`).not.toBeNull();
      expect(section!.querySelector('h2'), `#${id} has a heading`).not.toBeNull();
    }
    const order = Array.from(document.querySelectorAll('section[id]')).map((section) => section.id);
    expect(order).toEqual(ANCHORS);
  });

  it('is reached from the homepage workflow links and from the direct address', () => {
    const home = renderPublic('/', <HomePage />);
    const workflowLinks = Array.from(home.container.querySelectorAll('#workflow a')).map((link) => link.getAttribute('href'));
    for (const id of ['profiles', 'consent', 'segments', 'templates', 'journeys', 'approval', 'send-decisions']) {
      expect(workflowLinks, `homepage links to #${id}`).toContain(`/en/engage#${id}`);
    }
    home.unmount();
    // The direct address renders the same sections, so the links land on them.
    for (const id of ANCHORS) expect(document.getElementById(id), id).not.toBeNull();
  });

  it('shows the profile by default, and the consent history on request, with the selected tab announced', () => {
    const profileTab = screen.getByRole('tab', { name: 'Profile' });
    const consentTab = screen.getByRole('tab', { name: 'Consent history' });
    expect(profileTab).toHaveAttribute('aria-selected', 'true');
    expect(consentTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel', { name: 'Profile' })).toHaveTextContent('Earlier addresses');

    fireEvent.click(consentTab);
    expect(consentTab).toHaveAttribute('aria-selected', 'true');
    expect(profileTab).toHaveAttribute('aria-selected', 'false');
    const panel = screen.getByRole('tabpanel', { name: 'Consent history' });
    expect(panel).toHaveTextContent('Source: Unsubscribe link');
    expect(panel).toHaveTextContent('The current state is the newest entry.');
  });

  it('moves between the two consent views with the arrow keys, and keeps focus on the tab', () => {
    const profileTab = screen.getByRole('tab', { name: 'Profile' });
    profileTab.focus();
    fireEvent.keyDown(profileTab, { key: 'ArrowRight' });
    const consentTab = screen.getByRole('tab', { name: 'Consent history' });
    expect(consentTab).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(consentTab);
    fireEvent.keyDown(consentTab, { key: 'Home' });
    expect(profileTab).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(profileTab);
  });

  it('shows the journey step the visitor selects, in any order, and marks it as pressed', () => {
    const journey = document.getElementById('journeys') as HTMLElement;
    const trigger = within(journey).getByRole('button', { name: 'Trigger' });
    expect(trigger).toHaveAttribute('aria-pressed', 'true');
    expect(within(journey).getByText('Decides which customers start the journey.')).toBeInTheDocument();
    expect(within(journey).getByText(/One illustrated path, read in order/)).toBeInTheDocument();

    fireEvent.click(within(journey).getByRole('button', { name: 'Exit' }));
    expect(within(journey).getByRole('button', { name: 'Exit' })).toHaveAttribute('aria-pressed', 'true');
    expect(trigger).toHaveAttribute('aria-pressed', 'false');
    expect(within(journey).getByText('Ends the customer’s run in this journey.')).toBeInTheDocument();

    fireEvent.click(within(journey).getByRole('button', { name: 'Message' }));
    expect(within(journey).getByText(/Creating the message does not send it/)).toBeInTheDocument();
    expect(within(journey).getByText(/uses the business’s one active account for that channel/i)).toBeInTheDocument();
  });

  it('defaults the outcome to the blocked decision, and shows the code and reason for it', () => {
    const outcomes = within(document.getElementById('send-decisions') as HTMLElement);
    expect(outcomes.getByRole('button', { name: 'Blocked: no marketing consent' })).toHaveAttribute('aria-pressed', 'true');
    expect(outcomes.getByText('Code: no_consent')).toBeInTheDocument();
    expect(outcomes.getByText(/Consent: no marketing consent is recorded/)).toBeInTheDocument();
    expect(outcomes.getByText(/Blocked\. The message is not sent\./)).toBeInTheDocument();
  });

  it('shows a deferred decision with its retry time, and an allowed decision with no invented reason', () => {
    const decisions = document.getElementById('send-decisions') as HTMLElement;
    const outcomes = within(decisions);

    fireEvent.click(outcomes.getByRole('button', { name: 'Made to wait: quiet hours' }));
    expect(outcomes.getByRole('button', { name: 'Made to wait: quiet hours' })).toHaveAttribute('aria-pressed', 'true');
    expect(outcomes.getByText('Code: quiet_hours')).toBeInTheDocument();
    expect(outcomes.getByText(/Retry time: the end of quiet hours, recorded with the decision\./)).toBeInTheDocument();
    expect(outcomes.getByText(/Still queued\. It is checked again at the retry time\./)).toBeInTheDocument();

    fireEvent.click(outcomes.getByRole('button', { name: 'Allowed: every check passes' }));
    expect(outcomes.getByText('Code: allowed')).toBeInTheDocument();
    expect(outcomes.getByText(/No reasons are listed\. The decision carries the code allowed/)).toBeInTheDocument();
    expect(outcomes.getByText(/Allowed to send\. The send is attempted next/)).toBeInTheDocument();
  });

  it('keeps focus on the outcome the visitor pressed, and lists what the team can inspect for it', () => {
    const decisions = document.getElementById('send-decisions') as HTMLElement;
    const defer = within(decisions).getByRole('button', { name: 'Made to wait: quiet hours' });
    defer.focus();
    fireEvent.click(defer);
    expect(document.activeElement).toBe(defer);
    expect(within(decisions).getByText('Decision: defer, code quiet_hours, with the retry time recorded')).toBeInTheDocument();
  });

  it('treats the allowed decision as a gate result only: no provider acceptance, no delivery, and no invented reason', () => {
    const outcomes = within(document.getElementById('send-decisions') as HTMLElement);
    fireEvent.click(outcomes.getByRole('button', { name: 'Allowed: every check passes' }));
    // The result's message line is the paragraph that starts with "Message:".
    const status = outcomes.getByText((_, element) => element?.tagName === 'P' && (element.textContent ?? '').startsWith('Message:'));
    expect(status).toHaveTextContent('Allowed to send. The send is attempted next, and its outcome is recorded separately.');
    expect(status.textContent ?? '').not.toMatch(/\b(sent|delivered|accepted|bounced)\b/i);
    expect(outcomes.getByText('Code: allowed')).toBeInTheDocument();
    expect(outcomes.getByText('No reasons are listed. The decision carries the code allowed and an empty reasons list.')).toBeInTheDocument();
    // The sent event depends on the provider accepting the request; delivery comes from a later, separate report.
    expect(outcomes.getByText(/recorded as sent only if the provider accepts\./)).toBeInTheDocument();
    expect(outcomes.getByText(/Delivery report: a separate provider report, if one arrives later/)).toBeInTheDocument();
    expect(
      outcomes.getByText(/An allowed decision is not proof that the provider accepted the message, or that it was delivered\./),
    ).toBeInTheDocument();
  });

  it('keeps the blocked and the deferred reasons with their own decisions', () => {
    const outcomes = within(document.getElementById('send-decisions') as HTMLElement);
    // Blocked is the default: a missing consent, recorded as deny with the consent reason.
    expect(outcomes.getByText('Code: no_consent')).toBeInTheDocument();
    expect(outcomes.getByText('Consent: no marketing consent is recorded for this customer and channel.')).toBeInTheDocument();
    expect(outcomes.getByText('Decision: deny, code no_consent, with its reason listed')).toBeInTheDocument();

    fireEvent.click(outcomes.getByRole('button', { name: 'Made to wait: quiet hours' }));
    expect(outcomes.getByText('Quiet hours: the business’s quiet hours are running, in its time zone.')).toBeInTheDocument();
    expect(outcomes.getByText('Decision: defer, code quiet_hours, with the retry time recorded')).toBeInTheDocument();
    expect(outcomes.queryByText('Consent: no marketing consent is recorded for this customer and channel.')).toBeNull();
  });

  it('reads the send decision in one order: introduction, selector, result, checks, then the hold note', () => {
    const section = document.getElementById('send-decisions') as HTMLElement;
    const intro = within(section).getByRole('heading', { level: 2 });
    const selector = within(section).getByRole('group', { name: 'Outcome to inspect' });
    const checks = within(section).getByRole('heading', { name: 'What the send decision checks' });
    const hold = within(section).getByText(/While sending is switched off/);
    const follows = (a: Node, b: Node): boolean => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(intro, selector)).toBe(true);
    expect(follows(selector, checks)).toBe(true);
    expect(follows(checks, hold)).toBe(true);
    // The checks are a plain list that is always in view: no control has to be opened to read them.
    expect(within(section).getAllByRole('listitem').length).toBeGreaterThanOrEqual(5);
  });

  it('keeps focus on the allowed outcome after it is pressed, and exposes it as the pressed one', () => {
    const outcomes = within(document.getElementById('send-decisions') as HTMLElement);
    const allowed = outcomes.getByRole('button', { name: 'Allowed: every check passes' });
    allowed.focus();
    fireEvent.click(allowed);
    expect(document.activeElement).toBe(allowed);
    expect(allowed).toHaveAttribute('aria-pressed', 'true');
    expect(outcomes.getByRole('button', { name: 'Blocked: no marketing consent' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the approval sequence in the order the product runs it, with the decision after activation', () => {
    const approval = document.getElementById('approval') as HTMLElement;
    const steps = within(approval)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent ?? '');
    expect(steps.map((text) => text.split(':')[0]?.trim())).toEqual([
      'Draft version',
      'Approval',
      'Activation',
      'Message dispatch',
      'Send decision',
    ]);
    expect(within(approval).getByText(/Activation is refused while the version is still a draft\./)).toBeInTheDocument();
    expect(
      within(approval).getByText(/For this journey version, nothing runs before activation, so its message steps have no decisions yet\./),
    ).toBeInTheDocument();
  });

  it('labels every illustration as example data', () => {
    const labelled = screen.getAllByText(/example data/i);
    expect(labelled.length).toBeGreaterThanOrEqual(3);
  });

  it('makes no product request while the illustrations are used', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    try {
      fireEvent.click(screen.getByRole('tab', { name: 'Consent history' }));
      fireEvent.click(screen.getByRole('button', { name: 'Exit' }));
      fireEvent.click(screen.getByRole('button', { name: 'Made to wait: quiet hours' }));
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('makes no unsupported product claim: no delivery statistics, no universal decision claim, no live-sending promise', () => {
    const text = document.body.textContent ?? '';
    const unsupported = [
      /\bevery (marketing )?message (has|gets|receives|carries) a (decision|reason)/i,
      /\ball messages (have|get) a (decision|reason)/i,
      /\b(open|click|delivery) rate/i,
      /\b\d+(\.\d+)?\s?%\s+(delivered|opened|clicked)/i,
      /\bdelivered to (the )?(inbox|customer)/i,
      /\bguaranteed\b/i,
      /customer results?/i,
      // A positive statement only; the page's own negation ("does not claim that live sending is available") is allowed.
      /(?<!not claim that )live sending is available/i,
      /\bcompliant\b|\bcompliance\b/i,
    ];
    for (const pattern of unsupported) expect(text, pattern.toString()).not.toMatch(pattern);
    expect(text).toContain('This page does not claim that live sending is available.');
  });

  it('names the verified sequence and the non-live email status without promising a send', () => {
    const email = document.getElementById('email') as HTMLElement;
    expect(within(email).getByRole('heading', { level: 2 })).toHaveTextContent('Email goes out from the business’s own account');
    expect(within(email).getByText(/Bounce and complaint reports arrive on a signed webhook|signed webhook/i)).toBeInTheDocument();
    expect(within(email).getByText(/a marketing email without the link is refused/i)).toBeInTheDocument();
  });
});

describe('visual system rules', () => {
  const raw = readFileSync(resolve(process.cwd(), 'src/site/site.css'), 'utf8');
  // Comments may name what the sheet avoids; the rules themselves are what the visitor gets.
  const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

  it('has a reduced-motion block that turns animations and transitions off for the public site', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toMatch(/\.ms-site\s*\*/);
    expect(block).toMatch(/animation:\s*none\s*!important/);
    expect(block).toMatch(/transition:\s*none\s*!important/);
  });

  it('defines reduced-motion coverage for every keyframe animation it declares', () => {
    const keyframes = Array.from(css.matchAll(/@keyframes\s+([\w-]+)/g)).map((match) => match[1]);
    expect(keyframes.length).toBeGreaterThan(0);
    for (const name of keyframes) {
      expect(css, `${name} is used`).toMatch(new RegExp(`animation:\\s*${name}\\b`));
    }
    // The one entrance animation and the stage change each stay within the brief's 250 ms limit.
    const entrance = css.match(/\.ms-preview-enter\s*\{\s*animation:\s*ms-preview-enter\s+(\d+)ms/);
    expect(Number(entrance?.[1])).toBeGreaterThan(0);
    expect(Number(entrance?.[1])).toBeLessThanOrEqual(250);
    const stageChange = css.match(/\.ms-preview__panel\s*\{\s*animation:\s*ms-preview-stage\s+(\d+)ms/);
    expect(Number(stageChange?.[1])).toBeGreaterThan(0);
    expect(Number(stageChange?.[1])).toBeLessThanOrEqual(250);
    // The navigation panel stays under 180 ms.
    expect(css).toMatch(/\.ms-menu\s*\{\s*animation:\s*ms-menu\s+0\.18s/);
  });

  it('sets no fixed height and no clipping on the preview, so enlarged text grows the card instead of being cut off', () => {
    const previewRules = css.match(/\.ms-preview[^{]*\{[^}]*\}/g) ?? [];
    expect(previewRules.length).toBeGreaterThan(0);
    for (const rule of previewRules) {
      expect(rule, rule).not.toMatch(/overflow:\s*hidden/);
      expect(rule, rule).not.toMatch(/max-height/);
      expect(rule, rule).not.toMatch(/(?:^|[\s;{])height:\s*\d/);
    }
  });

  it('uses no gradients, glow, remote fonts, or stock imagery', () => {
    expect(css).not.toMatch(/gradient/i);
    expect(css).not.toMatch(/glow/i);
    expect(css).not.toMatch(/@import|fonts\.googleapis|url\(/i);
  });
});
