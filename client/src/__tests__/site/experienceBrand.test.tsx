import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { contrast, inkOn, isLight, logoLimit, logoProblem, noBrand, readColour, siteOf } from '@/site/design-gallery/growth-canvas/experience/brand';
import { brandCopy } from '@/site/design-gallery/growth-canvas/experience/brandCopy';
import { lookOf } from '@/site/design-gallery/growth-canvas/experience/BrandForm';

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

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const langs = ['en', 'tr'] as const;
const one = <T extends Element = HTMLElement>(container: HTMLElement, selector: string) => container.querySelector<T & HTMLElement>(selector)!;
async function openPage(address: string) {
  const view = render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
  await waitFor(() => expect(view.container.querySelector('[data-block="close"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}
const form = () => within(document.getElementById('your-brand')!);
const press = (name: string) => fireEvent.click(form().getByRole('button', { name }));
const type = (name: string, value: string) => fireEvent.change(form().getByRole('textbox', { name }), { target: { value } });
const goTo = async (container: HTMLElement, format: string) => {
  fireEvent.click(one(container, `.gc-xp-formats a[href*="/experience/${format}"]`));
  await waitFor(() => expect(one(container, '.gc-demo-stage').dataset.format).toBe(format));
};

describe('a visitor’s brand', () => {
  it('reads colour codes, and nothing else', () => {
    expect([' #1747CC ', '1747cc', '#FfF', '0a5'].map(readColour)).toEqual(['#1747cc', '#1747cc', '#ffffff', '#00aa55']);
    for (const text of ['', '#', '#12', '#12345', '#1234567', 'red', 'url(x)', '#12345g', '#fff;']) expect(readColour(text), text).toBeNull();
  });

  it('puts readable text on any colour', () => {
    for (let r = 0; r < 256; r += 15) for (let g = 0; g < 256; g += 15) for (let b = 0; b < 256; b += 15) {
      const colour = `#${[r, g, b].map((part) => part.toString(16).padStart(2, '0')).join('')}`;
      if (contrast(colour, inkOn(colour)) < 4.5) throw new Error(`unreadable on ${colour}`);
    }
  });

  it('makes a shop address that cannot belong to anyone', () => {
    expect(['Koru Goods', 'Çınar Işık & Oğlu', '  ', '日本', '--A--', 'A'.repeat(23) + ' b'].map(siteOf))
      .toEqual(['koru-goods.example', 'cinar-isik-oglu.example', 'your-shop.example', 'your-shop.example', 'a.example', `${'a'.repeat(23)}.example`]);
  });

  it('takes small pictures only, and tells a light logo from a dark one', () => {
    expect(logoProblem({ type: 'image/png', size: logoLimit })).toBeNull();
    expect(logoProblem({ type: 'image/png', size: logoLimit + 1 })).toBe('size');
    expect(logoProblem({ type: 'text/html', size: 10 })).toBe('type');
    expect(isLight([255, 255, 255, 255, 0, 0, 0, 0])).toBe(true);
    expect(isLight([10, 90, 70, 255, 255, 255, 255, 40])).toBe(false);
    expect(isLight([255, 255, 255, 0])).toBe(false);
  });

  it('does not put the sample’s name next to the visitor’s logo', () => {
    const logo = { url: 'blob:x', file: 'x.png', light: false };
    expect(lookOf(noBrand, 'runner', 'Your brand')).toMatchObject({ name: 'Safari Athletics', nameLang: 'en', site: 'safari.example', mark: null });
    expect(lookOf({ ...noBrand, logo }, 'runner', 'Your brand')).toMatchObject({ name: 'Your brand', nameLang: undefined, site: 'your-shop.example' });
  });

  it.each(langs)('has words that fit the fields they fill (%s)', (lang) => {
    for (const voices of Object.values(brandCopy[lang].voices)) for (const { subject, headline, body } of Object.values(voices)) {
      expect(subject.length).toBeLessThanOrEqual(70);
      expect(headline.length).toBeLessThanOrEqual(60);
      expect(body.length).toBeLessThanOrEqual(180);
    }
  });
});

describe.each(langs)('Use your own brand (%s)', (lang) => {
  const t = brandCopy[lang];
  const reset = lang === 'en' ? 'Reset' : 'Sıfırlayın';
  const code = (colour: 'main' | 'second') => t.code.replace('{colour}', t.colours[colour]);

  it('is closed until asked for, and opens from the start page', async () => {
    const { container, unmount } = await openPage(`/${lang}/experience?idea=night`);
    const start = one(container, `.gc-xp-open a[href$="#your-brand"]`);
    expect(start.getAttribute('href')).toBe(`/${lang}/experience/email?idea=night#your-brand`);
    fireEvent.click(start);
    await waitFor(() => expect(document.getElementById('your-brand')).not.toBeNull());
    expect(form().getByRole('button', { name: new RegExp(t.open) })).toHaveAttribute('aria-expanded', 'true');
    unmount();
    await openPage(`/${lang}/experience/email`);
    expect(form().getByRole('button', { name: new RegExp(t.open) })).toHaveAttribute('aria-expanded', 'false');
    expect(form().queryByRole('textbox')).toBeNull();
  });

  it('dresses every format in the name and colours, and gives the sample back', async () => {
    const { container } = await openPage(`/${lang}/experience/email#your-brand`);
    const stage = one(container, '.gc-demo-stage');
    type(t.name, 'Koru');
    type(code('main'), '#ffd34d');
    type(code('second'), '0a5c4a');
    expect(stage.style.getPropertyValue('--xb-main')).toBe('#ffd34d');
    expect(stage.style.getPropertyValue('--xb-main-ink')).toBe('#000000');
    expect(stage.style.getPropertyValue('--xb-second-ink')).toBe('#ffffff');
    const shows: Record<string, string> = { email: '.gc-mail-brand', image: '.gc-xp-mark', video: '.gc-xp-mark', 'social-post': '.gc-xp-account b', 'pop-up': '.gc-site-mark' };
    for (const [format, place] of Object.entries(shows)) {
      await goTo(container, format);
      expect(one(one(container, '.gc-demo-stage'), place).textContent, format).toBe('Koru');
      expect(one(container, '.gc-demo-stage').textContent, format).not.toContain('Auréa');
    }
    expect(one(container, '.gc-site-url').textContent).toBe('koru.example');
    // A journey shows no brand. The visitor's is still there afterwards.
    await goTo(container, 'journey');
    expect(document.getElementById('your-brand')).toBeNull();
    await goTo(container, 'email');
    expect(one(container, '.gc-demo-stage .gc-mail-brand').textContent).toBe('Koru');

    fireEvent.click(within(one(container, '.gc-demo-stage')).getByRole('button', { name: reset }));
    expect(one(container, '.gc-xp-status').textContent).toBe(t.wasReset);
    expect(one(container, '.gc-demo-stage .gc-mail-brand').textContent).toBe('Koru');

    fireEvent.click(form().getByRole('button', { name: new RegExp(t.open) }));
    press(t.clear);
    expect(form().getByText(t.cleared)).toBeInTheDocument();
    expect(one(container, '.gc-demo-stage .gc-mail-brand').textContent).toBe('Auréa Skin');
    expect(one(container, '.gc-demo-stage').dataset.main).toBe('false');
  });

  it('says when a colour code is unusable and leaves the sample’s colour', async () => {
    const { container } = await openPage(`/${lang}/experience/email#your-brand`);
    type(code('main'), 'mavi');
    expect(form().getByRole('textbox', { name: code('main') })).toHaveAttribute('aria-invalid', 'true');
    expect(form().getByText(t.codeProblem)).toBeInTheDocument();
    expect(one(container, '.gc-demo-stage').dataset.main).toBe('false');
    fireEvent.change(form().getByLabelText(t.colours.main), { target: { value: '#112233' } });
    expect(form().queryByText(t.codeProblem)).toBeNull();
    expect(one(container, '.gc-demo-stage').style.getPropertyValue('--xb-main')).toBe('#112233');
  });

  it('switches the prepared words with the tone, but never the visitor’s own', async () => {
    const { container } = await openPage(`/${lang}/experience/email#your-brand`);
    const mail = () => one(container, '.gc-demo-stage .gc-mail').textContent;
    press(t.tones.warm);
    expect(mail()).toContain(t.voices.ritual.warm.headline);
    expect(mail()).toContain(t.voices.ritual.warm.button);
    fireEvent.change(one(container, '.gc-demo-controls textarea'), { target: { value: 'My own text' } });
    expect(form().getByText(t.toneKept)).toBeInTheDocument();
    press(t.tones.direct);
    expect(mail()).toContain('My own text');
    expect(mail()).toContain(t.voices.ritual.warm.headline);
    fireEvent.click(within(one(container, '.gc-demo-stage')).getByRole('button', { name: reset }));
    expect(mail()).toContain(t.voices.ritual.direct.headline);
  });

  it('shows a logo from the visitor’s file without sending or storing it, and lets go of it', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    let good = true;
    vi.stubGlobal('Image', class { onload = () => {}; onerror = () => {}; set src(_: string) { queueMicrotask(() => (good ? this.onload() : this.onerror())); } });
    let count = 0;
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: () => `blob:logo-${count += 1}`, revokeObjectURL: revoke });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { container, unmount } = await openPage(`/${lang}/experience/email#your-brand`);
    const store = vi.spyOn(Storage.prototype, 'setItem');
    const give = async (name: string, kind: string) => {
      await act(async () => { fireEvent.change(form().getByTestId('logo-file'), { target: { files: [new File(['x'], name, { type: kind })] } }); });
    };
    const shown = () => one<HTMLImageElement>(container, '.gc-demo-stage .gc-mail-brand img')?.getAttribute('src');

    type(t.name, 'Koru');
    await give('page.html', 'text/html');
    expect(form().getByText(t.problems.type)).toBeInTheDocument();
    expect(shown()).toBeUndefined();
    await give('one.png', 'image/png');
    expect(shown()).toBe('blob:logo-1');
    expect(within(one(container, '.gc-demo-stage')).getByAltText('Koru')).toBeInTheDocument();
    expect(form().getByText('one.png')).toBeInTheDocument();
    good = false;
    await give('broken.png', 'image/png');
    expect(form().getByText(t.problems.broken)).toBeInTheDocument();
    expect(shown()).toBe('blob:logo-1');
    good = true;
    await give('two.png', 'image/png');
    expect(shown()).toBe('blob:logo-3');
    press(t.remove);
    expect(one(container, '.gc-demo-stage .gc-mail-brand').textContent).toBe('Koru');
    await give('three.png', 'image/png');
    unmount();
    expect(revoke.mock.calls.flat().sort()).toEqual(['blob:logo-1', 'blob:logo-2', 'blob:logo-3', 'blob:logo-4']);
    for (const spy of [request, xhr, store]) expect(spy).not.toHaveBeenCalled();
  });
});
