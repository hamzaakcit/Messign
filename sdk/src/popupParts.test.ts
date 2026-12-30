// @vitest-environment jsdom
import { POPUP_ICONS } from './popupIcons.js';
import { collectResponsiveCss, renderNode } from './popupRender.js';
import { mountCampaign, POPUP_CSS, type MountableCampaign } from './popupPlacement.js';
import { parsePopupDesignDocument, type PopupNode } from './popupSchema.js';

/** The components and picture tools of PX-16 (ADR-061), as a visitor gets them. */

const node = (type: string, props: Record<string, unknown> = {}, children?: PopupNode[]): PopupNode => ({ id: 'n1', type, props, ...(children ? { children } : {}) });
const picture = (id: string, props: Record<string, unknown> = {}): PopupNode => ({ id, type: 'image', props: { src: `https://shop.example/${id}.jpg`, alt: id, ...props } });
const draw = (n: PopupNode, language = 'en', step?: { at: number; of: number }): HTMLElement => renderNode(n, { language, step, onAction: () => {} });
const labels = (el: HTMLElement): Array<string | null> => Array.from(el.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));

describe('a part nobody filled in yet', () => {
  it.each([
    ['testimonial', {}, undefined], ['testimonial', { author: 'Ayşe' }, undefined], ['testimonial', { stars: 9 }, undefined], ['carousel', {}, undefined], ['carousel', {}, [picture('a', { src: '' })]],
    ['icon', { icon: 'no-such-icon' }, undefined], ['icon', { icon: 'constructor' }, undefined], ['corner_badge', { text: '  ' }, undefined], ['step_progress', {}, undefined],
  ] as Array<[string, Record<string, unknown>, PopupNode[] | undefined]>)('%s %j is left out, and does not hide the pop-up', (type, props, children) => {
    const part = node(type, props, children);
    const el = draw(part);
    expect(el.style.display).toBe('none');
    expect(el.textContent).toBe('');
    expect(parsePopupDesignDocument({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [part, node('heading', { text: 'Hi', level: 2 })] } })).not.toBeNull();
  });
});

describe('customer rating', () => {
  it('says the rating in words and in stars, in the language of the page', () => {
    const el = draw(node('testimonial', { stars: 4.8, quote: 'Çok hızlı geldi', author: 'Ayşe K.', source: 'Google' }), 'tr-TR');
    expect(el.tagName).toBe('FIGURE');
    expect(el.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('5 yıldız üzerinden 4,8');
    expect(el.querySelector('.ms-rating')!.textContent).toContain('4,8 / 5');
    expect(el.querySelector<HTMLElement>('.ms-stars > span')!.style.width).toBe('96%');
    expect(el.querySelector('blockquote')!.textContent).toBe('Çok hızlı geldi');
    expect(el.querySelector('figcaption')!.textContent).toBe('Ayşe K. · Google');
    expect(draw(node('testimonial', { stars: 5 })).querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('5 out of 5 stars');
  });
  it('shows no stars for a quote alone, and writes markup as words', () => {
    const el = draw(node('testimonial', { quote: '<img src=x onerror=alert(1)>' }));
    expect(el.querySelector('.ms-rating')).toBeNull();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('blockquote')!.textContent).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('icon', () => {
  it('draws every built-in icon', () => {
    for (const icon of Object.keys(POPUP_ICONS)) expect(draw(node('icon', { icon })).querySelector('path')!.getAttribute('d'), icon).toBe(POPUP_ICONS[icon]);
  });
  it('is decoration beside words, and says its meaning when it stands alone', () => {
    const beside = draw(node('icon', { icon: 'truck', text: 'Free delivery', alt: 'Truck' }));
    expect(beside.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(beside.textContent).toBe('Free delivery');
    const alone = draw(node('icon', { icon: 'truck', alt: 'Free delivery', size: 40, iconColor: '#ff0000' })).querySelector('svg')!;
    expect([alone.getAttribute('role'), alone.getAttribute('aria-label'), alone.getAttribute('width'), alone.style.color]).toEqual(['img', 'Free delivery', '40', 'rgb(255, 0, 0)']);
    expect(draw(node('icon', { icon: 'truck', iconColor: 'url(#x)' })).querySelector('svg')!.style.color).toBe('');
  });
});

describe('step progress', () => {
  it('says and shows how far the visitor is', () => {
    const el = draw(node('step_progress', { barColor: '#00aa00' }), 'tr', { at: 2, of: 3 });
    expect([el.getAttribute('role'), el.getAttribute('aria-valuenow'), el.getAttribute('aria-valuemax'), el.getAttribute('aria-valuetext')]).toEqual(['progressbar', '2', '3', 'Adım 2 / 3']);
    expect(el.querySelectorAll('span.ms-on')).toHaveLength(2);
    expect(el.children).toHaveLength(3);
  });
  it('keeps its parts side by side when it is shown again on one screen size', () => {
    expect(collectResponsiveCss({ ...node('step_progress'), responsive: { mobile: { hidden: false } } })).toContain('display: flex !important');
  });

  const wizard = (children: PopupNode[]): MountableCampaign => ({ campaignId: 'wizard', versionId: 'v1', format: 'multi_step', designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children } } });
  const step = (id: string, type: string): PopupNode => ({ id, type: 'step', props: {}, children: [{ id: `${id}-b`, type: 'button', props: { label: 'Go', action: { type } } }] });
  const open = (children: PopupNode[]) => {
    const mounted = mountCampaign(wizard(children), { onImpression: () => {}, onOpen: () => {}, onDismiss: () => {}, onAction: () => {} });
    const shadow = document.querySelector<HTMLElement>('[data-messign-popup="wizard"]')!.shadowRoot!;
    return { mounted, shadow, go: () => shadow.querySelector<HTMLButtonElement>('button.ms-c-button')!.click(), now: () => [shadow.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow'), shadow.querySelector('.ms-step-nav')!.textContent] };
  };
  it('stands above every step and takes the place of "Step 1 of 2"', () => {
    const { shadow, go, now, mounted } = open([node('step_progress'), step('s1', 'next_step'), step('s2', 'previous_step')]);
    expect(now()).toEqual(['1', '']);
    const progress = shadow.querySelector('[role="progressbar"]')!;
    expect(progress.compareDocumentPosition(shadow.querySelector('button.ms-c-button')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    go();
    expect(now()).toEqual(['2', '']);
    go();
    expect(now()).toEqual(['1', '']);
    mounted.dismiss();
  });
  it('leaves a pop-up without it as it was', () => {
    const { now, go, mounted } = open([step('s1', 'next_step'), step('s2', 'previous_step')]);
    expect(now()).toEqual([undefined, 'Step 1 of 2']);
    go();
    expect(now()).toEqual([undefined, 'Step 2 of 2']);
    mounted.dismiss();
  });
});

describe('corner badge', () => {
  it('stands in the chosen corner with the chosen colours', () => {
    const el = draw(node('corner_badge', { text: '%50 indirim', corner: 'right', background: '#111111', color: '#ffffff' }));
    expect(el.textContent).toBe('%50 indirim');
    expect(el.classList.contains('ms-corner-right')).toBe(true);
    expect(el.style.backgroundColor).toBe('rgb(17, 17, 17)');
  });
});

describe('carousel', () => {
  const open = (n: number, language = 'en') => {
    const el = draw(node('carousel', {}, Array.from({ length: n }, (_, i) => picture(`p${i + 1}`))), language);
    document.body.append(el);
    const track = el.querySelector<HTMLElement>('.ms-slides')!;
    Object.defineProperty(track, 'clientWidth', { value: 300 });
    return { el, track, count: () => el.querySelector('.ms-count')!.textContent, press: (key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) };
  };
  it('is moved with the buttons and the arrow keys, says where it is, and stops at both ends', () => {
    const { el, track, count, press } = open(3);
    expect([el.getAttribute('role'), el.getAttribute('aria-roledescription'), el.tabIndex]).toEqual(['group', 'carousel', 0]);
    expect(labels(el)).toEqual(['Previous picture', 'Next picture']);
    const [back, on] = Array.from(el.querySelectorAll('button')) as [HTMLButtonElement, HTMLButtonElement];
    expect([count(), back.getAttribute('aria-disabled')]).toEqual(['Picture 1 of 3', 'true']);
    on.click();
    expect([count(), track.scrollLeft, back.getAttribute('aria-disabled')]).toEqual(['Picture 2 of 3', 300, 'false']);
    press('ArrowRight');
    press('ArrowRight');
    expect([count(), track.scrollLeft, on.getAttribute('aria-disabled')]).toEqual(['Picture 3 of 3', 600, 'true']);
    press('ArrowLeft');
    expect(count()).toBe('Picture 2 of 3');
    // A swipe is the browser's own scrolling.
    track.scrollLeft = 10;
    track.dispatchEvent(new Event('scroll'));
    expect(count()).toBe('Picture 1 of 3');
  });
  it('speaks Turkish on a Turkish page', () => {
    const { el, count } = open(2, 'tr');
    expect([el.getAttribute('aria-label'), ...labels(el), count()]).toEqual(['Resimler', 'Önceki resim', 'Sonraki resim', 'Resim 1 / 2']);
  });
  it('never moves by itself', () => {
    vi.useFakeTimers();
    const { count } = open(3);
    vi.advanceTimersByTime(120_000);
    expect(count()).toBe('Picture 1 of 3');
    vi.useRealTimers();
  });
  it('one picture needs no buttons, and one without a file is left out', () => {
    const el = draw(node('carousel', {}, [picture('a'), picture('b', { src: '' })]));
    expect(el.querySelectorAll('img')).toHaveLength(1);
    expect(el.querySelector('button')).toBeNull();
  });
  it('buttons do not send a form around them', () => {
    expect(Array.from(open(2).el.querySelectorAll('button')).map((b) => b.type)).toEqual(['button', 'button']);
  });
});

describe('picture tools', () => {
  const image = (props: Record<string, unknown>): HTMLElement => draw(picture('p', props));
  it('a picture without them is the plain image it always was', () => {
    const el = image({ height: 200, borderRadius: 8, objectFit: 'cover' });
    expect(el.tagName).toBe('IMG');
    expect(el.getAttribute('style')).toBe('object-fit: cover; max-width: 100%; border-radius: 8px; display: block; width: 100%; height: 200px;');
  });
  it('crops to a shape around the chosen point, and never changes the file', () => {
    const el = image({ shape: 'square', focusX: 20, focusY: 80 }) as HTMLImageElement;
    expect([el.style.aspectRatio, el.style.objectFit, el.style.objectPosition, el.src]).toEqual(['1 / 1', 'cover', '20% 80%', 'https://shop.example/p.jpg']);
    expect(image({ focusX: 0, height: 100 }).style.objectPosition).toBe('0% 50%');
  });
  it('zooms into the chosen point inside a box that cuts off the rest', () => {
    const el = image({ zoom: 200, focusX: 10, focusY: 90, height: 200 });
    expect([el.tagName, el.className]).toEqual(['SPAN', 'ms-pic ms-sized ms-c-image']);
    const img = el.querySelector('img')!;
    expect([img.style.transform, img.style.transformOrigin, img.alt]).toEqual(['scale(2)', '10% 90%', 'p']);
    expect(image({ zoom: 100 }).tagName).toBe('IMG');
  });
  it('lays a fade or two colours over it, and takes no colour that is not one', () => {
    const fade = image({ effect: 'gradient', effectColor: '#102030', effectStrength: 100 });
    expect(fade.querySelector<HTMLElement>('span')!.style.backgroundImage).toMatch(/linear-gradient\(to top, .*(16, 32, 48|#102030)/);
    const two = image({ effect: 'duotone', effectColor: 'red;background:url(//x)', effectColorEnd: '#ffeeaa' });
    expect(two.style.backgroundColor).toBe('rgb(255, 238, 170)');
    expect(two.querySelector<HTMLElement>('span')!.style.backgroundColor).toBe('rgb(31, 42, 68)');
    expect(two.querySelector('img')!.style.filter).toContain('grayscale');
  });
  it('ignores numbers and names from outside the list', () => {
    const el = image({ zoom: 9000, shape: 'round', effect: 'blur(9px)', focusX: 'x' });
    expect(el.querySelector('img')!.style.transform).toBe('scale(3)');
    expect(el.style.aspectRatio).toBe('');
    expect(el.querySelector('span')).toBeNull();
  });
});

it('Tab goes on to the next button, and only from the last one back to the first', () => {
  const button = (id: string): PopupNode => ({ id, type: 'button', props: { label: id, action: { type: 'close' } } });
  const mounted = mountCampaign({ campaignId: 'tabs', versionId: 'v1', format: 'centered_modal', designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: ['a', 'b', 'c'].map(button) } } }, { onImpression: () => {}, onOpen: () => {}, onDismiss: () => {}, onAction: () => {} });
  const shadow = document.querySelector<HTMLElement>('[data-messign-popup="tabs"]')!.shadowRoot!;
  const [first, second, last] = Array.from(shadow.querySelectorAll('button')) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  const tab = (): boolean => { const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; };
  second.focus();
  expect([tab(), shadow.activeElement]).toEqual([false, second]); // the browser itself moves on
  last.focus();
  expect([tab(), shadow.activeElement]).toEqual([true, first]);
  mounted.dismiss();
});

it('the style sheet that every visitor gets has no comments in it', () => {
  expect(POPUP_CSS.match(/\/\*[^]*?\*\//g)?.filter((c) => /PX-16|ADR-061/.test(c)) ?? []).toEqual([]);
});
