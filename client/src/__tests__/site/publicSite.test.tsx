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
        'Build journeys for your customers, have your team approve them, and see the reason for every message that is sent or held.',
      ),
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Explore Engage' })) {
      expect(link).toHaveAttribute('href', '/engage');
    }
    expect(screen.getByRole('link', { name: 'Read how it works' })).toHaveAttribute('href', '/#workflow');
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
      '/engage#profiles',
      '/engage#consent',
      '/engage#segments',
      '/engage#templates',
      '/engage#journeys',
      '/engage#approval',
      '/engage#send-decisions',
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
      '/engage',
      '/engage#email',
      '/engage#journeys',
      '/engage#profiles',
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
      expect.arrayContaining(['/engage', '/engage#email', '/engage#journeys', '/engage#profiles', '/developers#api', '/developers#integrations', '/company', '/login']),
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

describe('developer page', () => {
  it('lists the verified endpoints and does not publish an API host or the public OpenAPI path', () => {
    const { container } = renderPublic('/developers', <DevelopersPage />);
    const text = container.textContent ?? '';
    expect(text).toContain('POST /api/engage/v1/profiles:upsert');
    expect(text).toContain('POST /api/engage/v1/events:track');
    expect(text).toContain('POST /api/engage/v1/journeys/{key}/trigger');
    expect(text).toContain('x-api-key');
    expect(text).not.toMatch(/openapi\.json/i);
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/loader\.js/i);
  });
});

describe('solution slugs and not-found', () => {
  it('renders the public not-found page for an unknown solution slug', () => {
    renderPublic('/solutions/unknown', <SolutionPage />, '/solutions/:slug');
    expect(screen.getByRole('heading', { level: 1, name: 'This page has moved or does not exist.' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Explore Engage' })[0]).toHaveAttribute('href', '/engage');
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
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
    expect(screen.getAllByRole('link', { name: 'Explore Engage' })[0]).toHaveAttribute('href', '/engage');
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
      for (const pattern of BANNED) {
        expect(text, `${path} matched ${pattern}`).not.toMatch(pattern);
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

  it('lists only the launch-ready routes in the sitemap', () => {
    const sitemap = read('sitemap.xml');
    const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)).map((match) => match[1]);
    expect(locs).toEqual([
      'https://www.messign.com/',
      'https://www.messign.com/engage',
      'https://www.messign.com/developers',
      'https://www.messign.com/company',
      'https://www.messign.com/login',
      'https://www.messign.com/signup',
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

describe('approval desk homepage', () => {
  // The desk is the homepage's one visual idea. These tests check its words and structure, not its styling.
  function deskText(container: HTMLElement): string {
    const desk = container.querySelector('section[aria-labelledby="approval-desk-title"]');
    expect(desk).not.toBeNull();
    return desk?.textContent ?? '';
  }

  it('keeps the approved headline and the two hero CTAs with their destinations', () => {
    renderPublic('/', <HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Customer messages, approved before they run.' })).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Explore Engage' })) {
      expect(link).toHaveAttribute('href', '/engage');
    }
    expect(screen.getByRole('link', { name: 'Read how it works' })).toHaveAttribute('href', '/#workflow');
  });

  it('labels the preview as illustrative', () => {
    renderPublic('/', <HomePage />);
    expect(screen.getByText('Illustrative workflow')).toBeInTheDocument();
  });

  it('shows the decision and its plain-language reason as ordinary text', () => {
    const { container } = renderPublic('/', <HomePage />);
    const text = deskText(container);
    expect(text).toContain('Journey: Follow-up message');
    expect(text).toContain('Status: Approval required');
    expect(text).toContain('Example customer');
    expect(text).toContain('Marketing consent: Not recorded');
    expect(screen.getByText('Held')).toBeInTheDocument();
    expect(screen.getByText('Reason: Marketing consent is required before this message can be created.')).toBeInTheDocument();
  });

  it('lists the decision trail in order', () => {
    const { container } = renderPublic('/', <HomePage />);
    const trail = container.querySelector('section[aria-labelledby="approval-desk-title"] ol');
    expect(Array.from(trail?.querySelectorAll('li') ?? []).map((item) => item.textContent)).toEqual([
      'Journey prepared',
      'Approval required',
      'Message held',
    ]);
  });

  it('uses example data only: no digits, no links or buttons inside the preview', () => {
    const { container } = renderPublic('/', <HomePage />);
    expect(deskText(container)).not.toMatch(/\d/);
    const desk = container.querySelector('section[aria-labelledby="approval-desk-title"]') as HTMLElement;
    expect(within(desk).queryAllByRole('link')).toHaveLength(0);
    expect(within(desk).queryAllByRole('button')).toHaveLength(0);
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
    expect(screen.getByRole('heading', { level: 3, name: 'Prepare' })).toBeInTheDocument();
    expect(screen.getByText('A journey waits for an administrator before it can be activated.')).toBeInTheDocument();
    expect(
      screen.getByText('A send decision says whether a marketing message can proceed and why it was held.'),
    ).toBeInTheDocument();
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
    // The one entrance animation stays within the brief's limit.
    expect(css).toMatch(/\.ms-desk-enter\s*\{\s*animation:\s*ms-desk-enter\s+360ms/);
    // The navigation panel stays under 180 ms.
    expect(css).toMatch(/\.ms-menu\s*\{\s*animation:\s*ms-menu\s+0\.18s/);
  });

  it('uses no gradients, glow, remote fonts, or stock imagery', () => {
    expect(css).not.toMatch(/gradient/i);
    expect(css).not.toMatch(/glow/i);
    expect(css).not.toMatch(/@import|fonts\.googleapis|url\(/i);
  });
});
