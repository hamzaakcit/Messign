// @vitest-environment jsdom
import { mayMove, renderMedia } from './popupMedia.js';
import { mountCampaign, type MountableCampaign } from './popupPlacement.js';
import { panelMedia } from './popupLook.js';
import { parsePopupDesignDocument, type PopupNode } from './popupSchema.js';

/** The picture, video or GIF behind a pop-up (PX-16, ADR-061). A real browser plays it in e2e-browsers/new-parts.spec.ts. */

const VIDEO = 'https://shop.example/bg.mp4';
const PICTURE = 'https://shop.example/bg.jpg';
let look: (visible: boolean) => void = () => {};
const play = vi.fn<() => Promise<void>>();
const pause = vi.fn();
const settle = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 0); });

beforeEach(() => {
  play.mockReset().mockResolvedValue(undefined);
  pause.mockReset();
  Object.assign(HTMLMediaElement.prototype, { play, pause, load: () => {} });
  vi.stubGlobal('IntersectionObserver', class {
    constructor(seen: (entries: Array<{ isIntersecting: boolean }>) => void) { look = (visible) => seen([{ isIntersecting: visible }]); }
    observe(): void {}
    disconnect(): void { look = () => {}; }
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

const windowWith = (asks: string[], connection?: object): Window => ({ matchMedia: (q: string) => ({ matches: asks.some((a) => q.includes(a)) }), navigator: { connection }, setTimeout: (f: () => void) => setTimeout(f, 0) }) as unknown as Window;
const calm = windowWith([]);

describe('who gets a moving background', () => {
  it.each([
    ['asks for less motion', windowWith(['prefers-reduced-motion'])], ['asks for less data', windowWith(['prefers-reduced-data'])],
    ['saves data', windowWith([], { saveData: true })], ['is on a slow line', windowWith([], { effectiveType: '2g' })], ['is on 3G', windowWith([], { effectiveType: '3g' })],
  ])('not a visitor who %s: only the still picture, and the video is never requested', (_who, win) => {
    expect(mayMove(win)).toBe(false);
    for (const video of [VIDEO, 'https://shop.example/bg.gif']) {
      const { layer, pause: button } = renderMedia({ picture: PICTURE, video, veil: 0.5 }, win, 'en', false);
      look(true);
      expect(Array.from(layer.querySelectorAll('img')).map((i) => i.src)).toEqual([PICTURE]);
      expect(layer.querySelector('video')).toBeNull();
      expect(button).toBeNull();
    }
  });
  it('everybody else, also in a browser that says nothing about the line', () => {
    expect(mayMove(calm)).toBe(true);
    expect(mayMove(windowWith([], { effectiveType: '4g', saveData: false }))).toBe(true);
  });
  it('never a thumbnail', () => {
    expect(renderMedia({ picture: PICTURE, video: VIDEO, veil: 0 }, calm, 'en', true).pause).toBeNull();
  });
});

describe('a video', () => {
  const open = (language = 'en') => {
    const made = renderMedia({ picture: PICTURE, video: VIDEO, veil: 0.4 }, calm, language, false);
    document.body.replaceChildren(made.layer, made.pause!);
    return { ...made, pause: made.pause!, video: () => made.layer.querySelector('video') };
  };
  it('is requested only when the pop-up is on the screen, without sound, in a loop, and in its place', () => {
    const { video, layer } = open();
    look(false);
    expect(video()).toBeNull();
    look(true);
    const v = video()!;
    expect([v.src, v.muted, v.defaultMuted, v.loop, v.hasAttribute('playsinline'), v.controls]).toEqual([VIDEO, true, true, true, true, false]);
    expect(play).toHaveBeenCalledTimes(1);
    expect(Array.from(layer.children).map((c) => c.className || c.tagName)).toEqual(['IMG', 'VIDEO', 'ms-veil']);
    look(false);
    expect(pause).toHaveBeenCalled();
  });
  it('stays out of sight until it plays, and can then be stopped and started', () => {
    const { video, pause: button } = open('tr');
    look(true);
    expect([video()!.style.opacity, button.hidden]).toEqual(['0', true]);
    video()!.dispatchEvent(new Event('playing'));
    expect([video()!.style.opacity, button.hidden, button.getAttribute('aria-label')]).toEqual(['', false, 'Hareketi durdur']);
    button.click();
    expect(button.getAttribute('aria-label')).toBe('Hareketi başlat');
    play.mockClear();
    look(true); // scrolling does not start what the visitor stopped
    expect(play).not.toHaveBeenCalled();
    button.click();
    expect(play).toHaveBeenCalledTimes(1);
  });
  it('makes way for the picture when the browser refuses to play it, or the file is gone', async () => {
    play.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    const refused = open();
    look(true);
    await settle();
    await settle();
    expect(play).toHaveBeenCalledTimes(2); // once more, because the first moments of a page can be too early
    expect([refused.video(), refused.pause.isConnected, refused.layer.querySelector('img')!.src]).toEqual([null, false, PICTURE]);
    play.mockResolvedValue(undefined);
    const gone = open();
    look(true);
    gone.video()!.dispatchEvent(new Event('error'));
    expect([gone.video(), gone.pause.isConnected]).toEqual([null, false]);
  });
  it('plays after all when only the first try was too early', async () => {
    play.mockRejectedValueOnce(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    const { video } = open();
    look(true);
    await settle();
    await settle();
    expect([play.mock.calls.length, video() !== null]).toEqual([2, true]);
  });
  it('is not given up when the pop-up only left the screen', async () => {
    play.mockRejectedValue(Object.assign(new Error('paused'), { name: 'AbortError' }));
    const { video } = open();
    look(true);
    await settle();
    expect(video()).not.toBeNull();
  });
});

it('a GIF, which nobody can pause, is taken away when the visitor stops it', () => {
  const { layer, pause: button } = renderMedia({ picture: PICTURE, video: 'https://shop.example/bg.GIF?v=2', veil: 0.4 }, calm, 'en', false);
  look(true);
  const gif = layer.querySelectorAll('img')[1]!;
  expect(gif.style.visibility).toBe('hidden');
  gif.dispatchEvent(new Event('load'));
  expect([gif.style.visibility, button!.hidden]).toEqual(['', false]);
  button!.click();
  expect(gif.style.visibility).toBe('hidden');
});

describe('in the pop-up', () => {
  const mount = (format: MountableCampaign['format'], props: Record<string, unknown>) => {
    const children: PopupNode[] = [{ id: 'b', type: 'button', props: { label: 'Go', action: { type: 'close' } } }];
    const mounted = mountCampaign({ campaignId: 'm', versionId: 'v', format, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props, children } } }, { onImpression: () => {}, onOpen: () => {}, onDismiss: () => {}, onAction: () => {} });
    return { mounted, shadow: document.querySelector<HTMLElement>('[data-messign-popup="m"]')!.shadowRoot! };
  };
  it.each(['centered_modal', 'fullscreen_overlay', 'slide_in', 'embedded_form', 'floating_notification'] as const)('%s: lies behind the content and says nothing to a screen reader', (format) => {
    const { mounted, shadow } = mount(format, { mediaPicture: PICTURE, background: '#222222', mediaVeil: 70 });
    const layer = shadow.querySelector<HTMLElement>('.ms-media')!;
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.nextElementSibling!.hasAttribute('data-ms-body')).toBe(true);
    expect(layer.querySelector<HTMLElement>('.ms-veil')!.style.opacity).toBe('0.7');
    expect(layer.parentElement!.classList.contains('ms-media-on')).toBe(true);
    mounted.dismiss();
  });
  it('a bar has none, and neither has a pop-up without one', () => {
    for (const [format, props] of [['top_announcement_bar', { mediaPicture: PICTURE }], ['centered_modal', { background: '#ffffff' }], ['centered_modal', { mediaPicture: '', mediaVeil: 20 }]] as const) {
      const { mounted, shadow } = mount(format, props);
      expect(shadow.querySelector('.ms-media, .ms-media-on')).toBeNull();
      mounted.dismiss();
    }
  });
  it('the keyboard stays in the pop-up while the button to stop the video is still hidden', () => {
    const { mounted, shadow } = mount('centered_modal', { mediaPicture: PICTURE, mediaVideo: VIDEO });
    const pauseButton = shadow.querySelector<HTMLButtonElement>('.ms-pause')!;
    expect(pauseButton.hidden).toBe(true);
    const buttons = Array.from(shadow.querySelectorAll('button')).filter((b) => !b.hidden);
    const tab = (shiftKey = false): boolean => { const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; };
    buttons[buttons.length - 1]!.focus();
    expect(tab()).toBe(true); // from the last one to the first
    expect(shadow.activeElement).toBe(buttons[0]);
    expect(tab(true)).toBe(true);
    expect(shadow.activeElement).toBe(buttons[buttons.length - 1]);
    mounted.dismiss();
  });
  it('ends the download when the pop-up closes', () => {
    const { mounted, shadow } = mount('centered_modal', { mediaPicture: PICTURE, mediaVideo: VIDEO });
    look(true);
    const video = shadow.querySelector('video')!;
    expect(video.hasAttribute('src')).toBe(true);
    mounted.dismiss();
    expect(video.hasAttribute('src')).toBe(false);
  });
});

describe('an unsafe address behind the pop-up', () => {
  // Two guards on purpose: a design that is read, and one that is drawn. Each is tested on its own.
  const UNSAFE = ['javascript:alert(1)', 'data:text/html,x', 'blob:https://shop.example/1'];
  for (const key of ['mediaPicture', 'mediaVideo']) {
    it(`${key}: is refused when the design is read, and not used when it is drawn`, () => {
      const read = (address: string): unknown => parsePopupDesignDocument({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: { [key]: address }, children: [] } });
      expect(read(VIDEO)).not.toBeNull();
      expect(panelMedia({ [key]: VIDEO }, '')).not.toBeNull();
      for (const address of UNSAFE) {
        expect(read(address)).toBeNull();
        expect(panelMedia({ [key]: address }, '')).toBeNull();
      }
    });
  }
});
