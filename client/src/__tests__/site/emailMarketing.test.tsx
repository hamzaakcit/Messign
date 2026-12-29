import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { emailAudience, emailOutcome } from '@/site/design-gallery/growth-canvas/product/emailExample';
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

function open(address: string) {
  return render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
}

async function openEmail(address: string) {
  const view = open(address);
  await waitFor(() => expect(view.container.querySelector('[data-block="related"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}

const names = {
  en: { steps: ['Write', 'Personalize', 'Deliver', 'Results'], sample: 'Alex', nameLabel: 'First name in the sample profile', fallback: 'Hello there,', greeting: 'Hello Alex,' },
  tr: { steps: ['Yazın', 'Kişiselleştirin', 'Gönderim', 'Sonuçlar'], sample: 'Deniz', nameLabel: 'Örnek profildeki ad', fallback: 'Merhaba değerli müşterimiz,', greeting: 'Merhaba Deniz,' },
};

const stepTab = (container: HTMLElement, index: number) =>
  within(container.querySelector<HTMLElement>('.gc-demo')!).getAllByRole('tab')[index]!;
const panel = (container: HTMLElement) => container.querySelector<HTMLElement>('#gc-mail-step-panel')!;

describe.each(['en', 'tr'] as const)('Email Marketing page (%s)', (lang) => {
  const t = names[lang];

  it('has the five product page blocks in order, and can be indexed', async () => {
    const { container } = await openEmail(`/${lang}/products/email`);
    expect([...container.querySelectorAll('main [data-block]')].map((el) => el.getAttribute('data-block')))
      .toEqual(['hero', 'experience', 'capabilities', 'use-cases', 'related']);
    expect(document.documentElement.lang).toBe(lang);
    // Added by a passive effect, which can run after the page's blocks appear.
    await waitFor(() => expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://www.messign.com/${lang}/products/email`));
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
    expect(container.querySelector('[data-block="hero"] a.gc-primary')?.getAttribute('href')).toBe(`/${lang}/products/email#idea-to-inbox`);
    expect(container.querySelector('#idea-to-inbox')).not.toBeNull();
  });

  it('walks from idea to results, naming who does each step', async () => {
    const { container } = await openEmail(`/${lang}/products/email`);
    const tabs = within(container.querySelector<HTMLElement>('.gc-demo')!).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(t.steps.map((name, index) => `${index + 1}${name}`));

    const owners: string[] = [];
    const next = container.querySelector<HTMLButtonElement>('.gc-demo-next button')!;
    for (const [index, id] of ['write', 'personalize', 'deliver', 'results'].entries()) {
      expect(panel(container).dataset.step).toBe(id);
      expect(panel(container)).toHaveAttribute('aria-labelledby', tabs[index]!.id);
      owners.push(panel(container).querySelector('.gc-demo-owner')!.getAttribute('data-owner')!);
      fireEvent.click(next);
      // The tab of the step that opens takes focus.
      expect(tabs[(index + 1) % 4]).toHaveFocus();
    }
    expect(owners).toEqual(['lucy', 'engage', 'engage', 'engage']);
    expect(panel(container).dataset.step).toBe('write');
  });

  it('moves between the steps with the arrow keys', async () => {
    const { container } = await openEmail(`/${lang}/products/email`);
    fireEvent.keyDown(stepTab(container, 0), { key: 'ArrowRight' });
    expect(stepTab(container, 1)).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(stepTab(container, 1), { key: 'End' });
    expect(stepTab(container, 3)).toHaveAttribute('aria-selected', 'true');
  });

  it('carries an edited subject and name into the inbox, and shows the fallback or the block', async () => {
    const { container } = await openEmail(`/${lang}/products/email`);
    fireEvent.change(panel(container).querySelector('input')!, { target: { value: 'A quieter night' } });

    fireEvent.click(stepTab(container, 1));
    const name = screen.getByRole('textbox', { name: t.nameLabel });
    expect(name).toHaveValue(t.sample);
    const reads = () => panel(container).querySelector<HTMLElement>('.gc-mail-reads')!;
    expect(reads().textContent).toBe(t.greeting);
    fireEvent.change(name, { target: { value: '  ' } });
    expect(reads().textContent).toBe(t.fallback);
    // The other recipients of the same send follow the same setting.
    const unnamed = () => panel(container).querySelector('.gc-mail-others li:last-child span')!.textContent;
    expect(unnamed()).toBe(t.fallback);

    fireEvent.click(panel(container).querySelector('input[type=checkbox]')!);
    expect(reads().dataset.blocked).toBe('true');
    expect(unnamed()).not.toBe(t.fallback);
    expect(panel(container).querySelector('code')!.textContent).toContain('{{first_name}}');
    fireEvent.click(stepTab(container, 2));
    expect(panel(container).querySelector('.gc-demo-samples li')!.getAttribute('data-outcome')).toBe('missing');
    expect(panel(container).querySelector('.gc-mail-inbox')).toHaveAttribute('data-empty', 'true');

    fireEvent.click(stepTab(container, 1));
    fireEvent.change(screen.getByRole('textbox', { name: t.nameLabel }), { target: { value: 'Ayşe' } });
    fireEvent.click(stepTab(container, 2));
    const inbox = panel(container).querySelector<HTMLElement>('.gc-mail-inbox')!;
    expect(inbox.textContent).toContain('A quieter night');
    expect(inbox.textContent).toContain('Ayşe');
    expect(panel(container).querySelector('.gc-demo-samples li')!.getAttribute('data-outcome')).toBe('send');
  });

  it('accounts for everyone with consent in the sample results, with no open or click figures', async () => {
    const { container } = await openEmail(`/${lang}/products/email`);
    fireEvent.click(stepTab(container, 3));
    const values = () => [...panel(container).querySelectorAll('.gc-demo-results dd > b')].map((el) => Number(el.textContent));
    expect(values()).toEqual([801, 31, 14, 94]);
    expect(panel(container).textContent).not.toMatch(/open rate|click|açılma|tıklama/i);

    fireEvent.click(stepTab(container, 2));
    fireEvent.click(panel(container).querySelector('input[type=checkbox]')!);
    fireEvent.click(stepTab(container, 3));
    expect(values()).toEqual([891, 34, 15, 0]);
  });

  it('sends and requests nothing while the visitor tries every control', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const { container } = await openEmail(`/${lang}/products/email`);
    for (let index = 0; index < 4; index += 1) {
      fireEvent.click(stepTab(container, index));
      for (const control of panel(container).querySelectorAll<HTMLElement>('button, input[type=checkbox]')) fireEvent.click(control);
      for (const input of panel(container).querySelectorAll<HTMLInputElement>('input:not([type=checkbox])')) {
        fireEvent.change(input, { target: { value: 'x' } });
      }
    }
    expect(request).not.toHaveBeenCalled();
    expect(xhr).not.toHaveBeenCalled();
    xhr.mockRestore();
  });

  it('links only to pages that exist, including the header and footer', async () => {
    const page = await openEmail(`/${lang}/products/email`);
    const hrefs = [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!))]
      .filter((href) => href.startsWith('/'));
    page.unmount();
    expect(hrefs.length).toBeGreaterThan(10);
    for (const href of hrefs) {
      const view = open(href);
      await waitFor(() => expect(view.container.querySelector('h1, [data-testid="login-email"]')).not.toBeNull(), { timeout: 5000 });
      expect(screen.queryByRole('heading', { name: NOT_FOUND }), href).toBeNull();
      const anchor = href.split('#')[1];
      if (anchor) expect(view.container.querySelector(`#${anchor}`), href).not.toBeNull();
      view.unmount();
    }
  }, 30_000);
});

describe('Email Marketing addresses', () => {
  it('serves the unprefixed address in English', async () => {
    await openEmail('/products/email');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('From one idea to the right inbox.');
  });

  it('moves an older ?lang= address to the language path', async () => {
    const { container } = await openEmail('/products/email?lang=tr');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bir fikirden doğru gelen kutusuna.');
    expect(container.querySelector('[data-block="hero"] a.gc-primary')?.getAttribute('href')).toBe('/tr/products/email#idea-to-inbox');
  });

  it('starts the example again with the other language’s sample text after a language change', async () => {
    const { container } = await openEmail('/en/products/email');
    fireEvent.change(container.querySelector('.ms-language__select')!, { target: { value: 'tr' } });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bir fikirden doğru gelen kutusuna.'));
    expect(panel(container).querySelector('input')).toHaveValue('Akşam ritüeliniz burada başlıyor');
  });

  it('opens during local auto-login without the sign-in screen', () => {
    expect(skipsDevLoginScreen('/en/products/email')).toBe(true);
    expect(skipsDevLoginScreen('/products/email')).toBe(true);
  });

  it('keeps each sample result adding up to the people with consent', () => {
    for (const holdout of [true, false]) {
      expect(Object.values(emailOutcome(holdout)).reduce((sum, value) => sum + value, 0)).toBe(emailAudience.consented);
    }
  });
});
