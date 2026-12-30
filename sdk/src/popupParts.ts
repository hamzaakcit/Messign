import { POPUP_ICONS } from './popupIcons.js';

/**
 * The components of PX-16 (ADR-061): carousel, customer rating, icon, step progress and corner badge. As in popupRender.ts,
 * everything is `createElement` and `textContent`. Each answers null when it has nothing to show, and is then left out:
 * a part nobody filled in must never hide the pop-up around it. The few words are ours, in the language of the page.
 */

type Props = Record<string, unknown>;

export const isTurkish = (language: string): boolean => /^tr\b/i.test(language);
export const partWords = (language = ''): { pictures: string; previous: string; next: string; picture: (at: number, of: number) => string; stars: (n: string) => string; progress: string; decimal: string } => (isTurkish(language)
  ? { pictures: 'Resimler', previous: 'Önceki resim', next: 'Sonraki resim', picture: (at, of) => `Resim ${at} / ${of}`, stars: (n) => `5 yıldız üzerinden ${n}`, progress: 'İlerleme', decimal: ',' }
  : { pictures: 'Pictures', previous: 'Previous picture', next: 'Next picture', picture: (at, of) => `Picture ${at} of ${of}`, stars: (n) => `${n} out of 5 stars`, progress: 'Progress', decimal: '.' });

const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const numberIn = (value: unknown, min: number, max: number): number | null => (typeof value === 'number' && value >= min && value <= max ? value : null);
const colour = (value: unknown): string => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '');
function make(tag: string, className = '', text = ''): HTMLElement {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

/** What a rating says, shared with the editor. Null without stars and without a quote: a name alone claims nothing. */
export function testimonialWords(p: Props, language?: string): { stars: { percent: number; shown: string; spoken: string } | null; quote: string; from: string } | null {
  const rating = numberIn(p.stars, 0.5, 5);
  const quote = words(p.quote);
  if (rating === null && !quote) return null;
  const copy = partWords(language);
  const n = String(Math.round(rating! * 10) / 10).replace('.', copy.decimal);
  return {
    stars: rating === null ? null : { percent: rating * 20, shown: `${n} / 5`, spoken: copy.stars(n) },
    quote, from: [words(p.author), words(p.source)].filter(Boolean).join(' · '),
  };
}

export function renderTestimonial(p: Props, language?: string): HTMLElement | null {
  const says = testimonialWords(p, language);
  if (!says) return null;
  const el = make('figure');
  if (says.stars) {
    // One picture with a name for a screen reader; the number is there to read as well.
    const row = make('div', 'ms-rating');
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', says.stars.spoken);
    const stars = make('span', 'ms-stars');
    const lit = make('span', '', '★★★★★');
    lit.style.width = `${says.stars.percent}%`;
    lit.style.color = colour(p.starColor);
    stars.append(lit);
    row.append(stars, make('span', '', says.stars.shown));
    el.append(row);
  }
  if (says.quote) el.append(make('blockquote', '', says.quote));
  if (says.from) el.append(make('figcaption', '', says.from));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
export function renderIcon(p: Props): HTMLElement | null {
  const path = typeof p.icon === 'string' && Object.prototype.hasOwnProperty.call(POPUP_ICONS, p.icon) ? POPUP_ICONS[p.icon] : undefined;
  if (!path) return null;
  const px = String(numberIn(p.size, 16, 96) ?? 24);
  const svg = document.createElementNS(SVG, 'svg');
  for (const [name, value] of Object.entries({ viewBox: '0 0 24 24', width: px, height: px })) svg.setAttribute(name, value);
  svg.style.color = colour(p.iconColor);
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  // Beside words an icon is decoration. Alone it may have a meaning, which only the shop knows.
  const text = words(p.text);
  const alt = words(p.alt);
  if (alt && !text) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', alt); } else svg.setAttribute('aria-hidden', 'true');
  const el = make('div');
  const row = make('span', 'ms-icon-row');
  row.append(svg as unknown as HTMLElement);
  if (text) row.append(make('span', '', text));
  el.append(row);
  return el;
}

/** `spoken` is the "Step 2 of 3" that a pop-up without this component shows as text. */
export function renderStepProgress(p: Props, step: { at: number; of: number } | undefined, spoken: string, language?: string): HTMLElement | null {
  if (!step || step.of < 2) return null;
  const el = make('div', p.look === 'dots' ? 'ms-dots' : '');
  for (const [name, value] of Object.entries({ role: 'progressbar', 'aria-label': partWords(language).progress, 'aria-valuemin': '1', 'aria-valuemax': String(step.of), 'aria-valuenow': String(step.at), 'aria-valuetext': spoken })) el.setAttribute(name, value);
  for (let i = 1; i <= step.of; i += 1) {
    const part = make('span', i <= step.at ? 'ms-on' : '');
    if (i <= step.at) part.style.backgroundColor = colour(p.barColor);
    el.append(part);
  }
  return el;
}

export function renderCornerBadge(p: Props): HTMLElement | null {
  const text = words(p.text);
  return text ? make('p', p.corner === 'right' ? 'ms-corner-right' : '', text) : null;
}

/**
 * The visitor moves through the pictures: with the buttons, the arrow keys, or by swiping, which is the browser's own
 * scrolling. It never moves by itself. A picture hidden on this screen size is not counted.
 */
export function renderCarousel(pictures: HTMLElement[], language?: string): HTMLElement | null {
  if (pictures.length === 0) return null;
  const copy = partWords(language);
  const el = make('div');
  const track = make('div', 'ms-slides');
  track.append(...pictures);
  el.append(track);
  if (pictures.length === 1) return el;

  el.setAttribute('role', 'group');
  el.setAttribute('aria-roledescription', 'carousel');
  el.setAttribute('aria-label', copy.pictures);
  el.tabIndex = 0;
  track.tabIndex = -1; // the box around it takes the keyboard
  const count = make('span', 'ms-count');
  count.setAttribute('aria-live', 'polite');
  const shown = (): HTMLElement[] => pictures.filter((picture) => getComputedStyle(picture).display !== 'none');
  let at = 0;
  const show = (): void => {
    const of = shown();
    at = Math.max(0, Math.min(of.length - 1, at));
    const label = copy.picture(at + 1, of.length);
    if (count.textContent !== label) count.textContent = label;
    count.hidden = of.length < 2;
    for (const [button, end] of [[back, at === 0], [on, at >= of.length - 1]] as const) {
      button.hidden = of.length < 2;
      button.setAttribute('aria-disabled', String(end)); // not `disabled`: that would throw the keyboard out of the pop-up
    }
    // The next one loads before it is asked for. The others wait.
    const next = of[at + 1]?.querySelector('img') ?? of[at + 1];
    if (next instanceof HTMLImageElement) next.loading = 'eager';
  };
  const move = (by: number): void => {
    at = Math.max(0, Math.min(shown().length - 1, at + by));
    track.scrollLeft = at * track.clientWidth;
    show();
  };
  const button = (className: string, label: string, sign: string, by: number): HTMLButtonElement => {
    const made = make('button', `ms-turn ${className}`, sign) as HTMLButtonElement;
    made.type = 'button';
    made.setAttribute('aria-label', label);
    made.addEventListener('click', () => move(by));
    return made;
  };
  const back = button('ms-back', copy.previous, '‹', -1);
  const on = button('ms-next', copy.next, '›', 1);
  track.addEventListener('scroll', () => {
    if (track.clientWidth > 0) at = Math.round(track.scrollLeft / track.clientWidth);
    show();
  });
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });
  el.append(back, on, count);
  show();
  window.requestAnimationFrame?.(show); // once it is on the page, it is known which pictures this screen shows
  return el;
}
