import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { solutionCopy } from '@/site/design-gallery/growth-canvas/solution-pages/solutionCopy';
import { playFor } from '@/site/design-gallery/growth-canvas/solution-pages/SolutionParts';
import {
  goalPlays, goals, industryPlays, playOwner, playsOf, readSector, sectorArt, sectorIdea, sectors, withSector, type PlayId,
} from '@/site/design-gallery/growth-canvas/solution-pages/sectors';
import { solutionPages, solutionPaths } from '@/site/growth/solutionPaths';
import { skipsDevLoginScreen } from '@/site/paths';

vi.mock('@/stores/authStore', () => {
  const state = {
    user: null, isAuthenticated: false, mustChangePassword: false, _hasHydrated: true, accessToken: null,
    login: vi.fn().mockResolvedValue(undefined), logout: vi.fn(), clearError: vi.fn(), updateUser: vi.fn(),
  };
  const useAuthStore = Object.assign(
    (selector?: (value: typeof state) => unknown) => (selector ? selector(state) : state),
    { getState: () => state, setState: vi.fn() },
  );
  return { useAuthStore };
});

vi.mock('@/lib/socket', () => ({ connectSocket: vi.fn(), getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })) }));

// jsdom has no layout, so it lacks the scrolling that in-page links use.
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { vi.unstubAllGlobals(); });

const NOT_FOUND = /This page has moved or does not exist|Bu sayfa taşındı veya mevcut değil/;
const langs = ['en', 'tr'] as const;
const open = (address: string) => render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
async function openPage(address: string) {
  const view = open(address);
  await waitFor(() => expect(view.container.querySelector('[data-block="close"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}
const one = (container: HTMLElement, selector: string) => container.querySelector<HTMLElement>(selector)!;
const industryPaths = sectors.map((id) => solutionPages[id]);
const goalPaths = goals.map((id) => solutionPages[id]);

describe.each(langs.flatMap((lang) => solutionPaths.map((path) => ({ lang, path }))))('/$lang/$path', ({ lang, path }) => {
  const address = `/${lang}/${path}`;

  it('has one heading, its own title and the shared blocks, and can be indexed', async () => {
    const { container } = await openPage(address);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(document.documentElement.lang).toBe(lang);
    await waitFor(() => expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://www.messign.com${address}`));
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.title).toMatch(/ \| Messign$/);
    expect([...container.querySelectorAll('main [data-block]')].map((el) => el.getAttribute('data-block')))
      .toEqual(path === 'solutions' ? ['hero', 'industry', 'goals', 'close'] : ['hero', 'showcase', 'playbook', 'close']);
  });

  it('requests nothing, stores nothing and asks for no permission while every control is used', async () => {
    const request = vi.fn();
    const requestPermission = vi.fn();
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('Notification', Object.assign(vi.fn(), { requestPermission, permission: 'default' }));
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const { container } = await openPage(address);
    const store = vi.spyOn(Storage.prototype, 'setItem');
    for (let round = 0; round < 2; round += 1) {
      for (const control of container.querySelectorAll('main button')) fireEvent.click(control);
    }
    for (const spy of [request, xhr, requestPermission, store]) expect(spy).not.toHaveBeenCalled();
    xhr.mockRestore();
    store.mockRestore();
  });

  it('is served without a language as well, moves an older ?lang= address, and skips the dev sign-in', async () => {
    for (const prefix of ['', '/en', '/tr']) expect(skipsDevLoginScreen(`${prefix}/${path}`)).toBe(true);
    await openPage(`/${path}?lang=${lang}`);
    expect(document.documentElement.lang).toBe(lang);
  });
});

describe.each(langs)('Solutions links (%s)', (lang) => {
  it('lead only to pages and sections that exist', async () => {
    const hrefs = new Set<string>();
    for (const path of solutionPaths) {
      const page = await openPage(`/${lang}/${path}`);
      // Every automation, because each leads to its own product.
      for (const tab of page.container.querySelectorAll('[role=tab]')) {
        fireEvent.click(tab);
        for (const link of document.querySelectorAll('a[href]')) hrefs.add(link.getAttribute('href')!);
      }
      for (const link of document.querySelectorAll('a[href]')) hrefs.add(link.getAttribute('href')!);
      page.unmount();
    }
    const local = [...hrefs].filter((href) => href.startsWith('/'));
    for (const path of solutionPaths) expect(local.some((href) => href.split(/[?#]/)[0] === `/${lang}/${path}`), path).toBe(true);
    for (const page of ['engagement', 'automation', 'enterprise']) expect(local).toContain(`/${lang}/solutions/${page}`);
    for (const href of local) {
      const view = open(href);
      await waitFor(() => expect(view.container.querySelector('h1, [data-testid="login-email"]')).not.toBeNull(), { timeout: 5000 });
      expect(screen.queryByRole('heading', { name: NOT_FOUND }), href).toBeNull();
      const anchor = href.split('#')[1];
      if (anchor) expect(view.container.querySelector(`#${anchor}`), href).not.toBeNull();
      view.unmount();
    }
  }, 60_000);

  it('come from the homepage', async () => {
    const { container } = open(`/${lang}/growth`);
    await waitFor(() => expect(container.querySelector('.gc-industries')).not.toBeNull(), { timeout: 5000 });
    expect([...container.querySelectorAll('.gc-industries a')].map((a) => a.getAttribute('href')))
      .toEqual([...industryPaths, 'solutions'].map((path) => `/${lang}/${path}`));
  });
});

/** Everything the switch has to change together. */
const shown = (container: HTMLElement) => ({
  about: one(container, '.gc-sl-about').textContent,
  message: one(container, '.gc-sl-message').textContent,
  pictures: [...container.querySelectorAll('main :is(.gc-sl-picture, .gc-mail > img)')].map((img) => img.getAttribute('src')),
});

describe('The industry switch', () => {
  it.each(langs)('changes brand, picture, message, automations and links together on the overview (%s)', async (lang) => {
    const t = solutionCopy[lang];
    const { container } = await openPage(`/${lang}/solutions`);
    for (const sector of [...sectors].reverse()) {
      const { brand, tall, wide } = sectorArt(sector);
      const button = within(one(container, '.gc-sl-switch')).getByRole('button', { name: t.sectors[sector].name });
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(container.querySelectorAll('.gc-sl-switch [aria-pressed=true]')).toHaveLength(1);
      expect(screen.getByRole('status')).toHaveTextContent(brand);
      expect(one(container, '.gc-sl-picture').getAttribute('src')).toBe(tall);
      const message = one(container, '.gc-sl-message');
      expect(message).toHaveTextContent(brand);
      if (message.dataset.channel === 'email') expect(message.querySelector('.gc-mail > img')!.getAttribute('src')).toBe(wide);
      expect([...container.querySelectorAll('.gc-sl-plays b')].map((b) => b.textContent))
        .toEqual(industryPlays[sector].map((id) => playFor(t, id, sector).name));
      expect(container.querySelector(`main a.gc-primary[href="/${lang}/${solutionPages[sector]}"]`)).not.toBeNull();
      const example = one(container, 'main .gc-secondary[href*="/experience/email"]').getAttribute('href')!;
      expect(example.includes(`idea=${sectorIdea[sector]}`)).toBe(sector !== 'beauty');
      expect(one(container, `main a[href^="/${lang}/${solutionPages.retention}"]`).getAttribute('href')).toBe(withSector(`/${lang}/${solutionPages.retention}`, sector));
    }
  });

  it.each(langs.flatMap((lang) => goals.map((goal) => ({ lang, goal }))))('keeps the open automation and the address on $goal ($lang)', async ({ lang, goal }) => {
    const t = solutionCopy[lang];
    const { container } = await openPage(`/${lang}/${solutionPages[goal]}?industry=fashion`);
    expect(one(container, '.gc-sl-switch [aria-pressed=true]')).toHaveTextContent(t.sectors.fashion.name);
    const fashion = shown(container);
    fireEvent.click(container.querySelectorAll('[role=tab]')[2]!);
    fireEvent.click(within(one(container, '.gc-sl-switch')).getByRole('button', { name: t.sectors.beauty.name }));
    const beauty = shown(container);
    expect(beauty.about).toBe(t.sectors.beauty.about);
    expect(beauty.message).not.toBe(fashion.message);
    expect(beauty.pictures).not.toEqual(fashion.pictures);
    expect(container.querySelectorAll('[role=tab]')[2]).toHaveAttribute('aria-selected', 'true');
    expect(one(container, '[role=tabpanel] .gc-sl-message')).toHaveAttribute('data-idea', 'ritual');
    expect(one(container, 'main').textContent).not.toContain(sectorArt('fashion').brand);
  });

  it.each(langs)('leads from one industry page to the next, with a fresh playbook (%s)', async (lang) => {
    const t = solutionCopy[lang];
    const { container } = await openPage(`/${lang}/${solutionPages.ecommerce}`);
    expect(one(container, '.gc-sl-switch [aria-current=page]')).toHaveTextContent(t.sectors.ecommerce.name);
    fireEvent.click(container.querySelectorAll('[role=tab]')[2]!);
    fireEvent.click(within(one(container, '.gc-sl-switch')).getByRole('link', { name: t.sectors.fashion.name }));
    await waitFor(() => expect(one(container, 'h1')).toHaveTextContent(t.sectors.fashion.headline));
    expect(one(container, '.gc-sl-switch [aria-current=page]')).toHaveTextContent(t.sectors.fashion.name);
    expect(container.querySelectorAll('[role=tab]')[0]).toHaveAttribute('aria-selected', 'true');
    expect(one(container, 'main').textContent).not.toContain(sectorArt('ecommerce').brand);
  });

  it('ignores an industry it does not know', () => {
    expect(readSector('?industry=florist')).toBe('ecommerce');
    expect(withSector('/en/solutions', 'ecommerce')).toBe('/en/solutions');
    expect(readSector(withSector('', 'beauty'))).toBe('beauty');
  });
});

describe('The playbook', () => {
  it.each(langs)('shows each automation with its steps, needs, message and product, and walks through them (%s)', async (lang) => {
    const t = solutionCopy[lang];
    for (const [path, sector, plays] of [
      ...sectors.map((id) => [solutionPages[id], id, industryPlays[id]] as const),
      ...goals.map((id) => [solutionPages[id], 'ecommerce', playsOf(id)] as const),
    ]) {
      const view = await openPage(`/${lang}/${path}`);
      const panel = () => one(view.container, '[role=tabpanel]');
      for (const id of plays) {
        const play = playFor(t, id, sector);
        expect(panel()).toHaveTextContent(play.title);
        expect([...panel().querySelectorAll('.gc-jr-steps span')].map((span) => span.textContent)).toEqual(play.steps.map(([, line]) => line));
        expect([...panel().querySelectorAll('.gc-sl-needs li')].map((li) => li.textContent)).toEqual(play.needs);
        expect(one(view.container, '.gc-sl-play .gc-sl-message').dataset.channel).toBe(play.message.channel);
        expect(one(view.container, '.gc-sl-play .gc-link')).toHaveTextContent(t.explore[playOwner[id]]);
        fireEvent.click(one(view.container, '.gc-demo-next button'));
      }
      // The last step leads back to the first.
      expect(panel()).toHaveTextContent(playFor(t, plays[0]!, sector).title);
      view.unmount();
    }
  });

  it.each(langs)('leaves no blank to fill in and has its own words in each industry (%s)', (lang) => {
    const t = solutionCopy[lang];
    const all = Object.keys(playOwner) as PlayId[];
    for (const id of all) {
      const perSector = sectors.map((sector) => JSON.stringify(playFor(t, id, sector)));
      for (const text of perSector) expect(text, id).not.toMatch(/[{}]\w+\}|\{\w+\}/);
      if (goals.some((goal) => id in goalPlays[goal])) expect(new Set(perSector).size, id).toBe(sectors.length);
    }
    for (const sector of sectors) expect(industryPlays[sector].length).toBe(4);
  });

  it('sends only what each part of Messign can send', () => {
    for (const lang of langs) for (const sector of sectors) for (const id of Object.keys(playOwner) as PlayId[]) {
      const { channel } = playFor(solutionCopy[lang], id, sector).message;
      const allowed = { journey: ['email', 'whatsapp'], campaign: ['email', 'whatsapp'], popup: ['popup'], push: ['push'] }[playOwner[id]];
      expect(allowed, id).toContain(channel);
    }
  });
});

describe('Addresses that were there before', () => {
  it.each(langs.flatMap((lang) => ['engagement', 'automation', 'enterprise', 'wholesale'].flatMap((slug) => [`/solutions/${slug}`, `/${lang}/solutions/${slug}`])))('%s still opens its page', async (address) => {
    const view = open(address);
    await waitFor(() => expect(view.container.querySelector('h1')).not.toBeNull());
    expect(screen.queryByRole('heading', { name: NOT_FOUND })).toBeNull();
    expect(view.container.querySelector('.gc-sl')).toBeNull();
  });

  it.each([...industryPaths, ...goalPaths].map((path) => `/de/${path}`))('%s is not offered in a language it is not written in', async (address) => {
    open(address);
    await waitFor(() => expect(document.querySelector('h1')).not.toBeNull());
    expect(document.querySelector('.gc-sl')).toBeNull();
  });
});
