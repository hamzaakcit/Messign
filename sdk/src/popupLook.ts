import { isSafeImageSrc } from './popupSchema.js';

/**
 * How the root component dresses the whole pop-up. Its colours and corners belong to the panel around it: on the root
 * alone, a background is a coloured box inside a white frame. Shared with the editor's canvas (FormatCanvas.tsx).
 */

export interface PopupLook {
  background?: string;
  /** The root's own text colour, or else black or white, whichever can be read on the background. */
  color?: string;
  borderRadius?: number;
  /** Set only with a background. Buttons and messages without a colour of their own follow it. */
  tone?: 'dark' | 'light';
  /** The second colour of a gradient that starts with `background`. */
  backgroundEnd?: string;
  /** Custom properties for the panel: the font of everything in it, and the corners of its input fields. */
  vars: Record<string, string>;
  width?: 'narrow' | 'normal' | 'wide';
  /** The content reaches the edge of the panel, so a coloured side or a picture has no white frame. */
  edgeToEdge?: boolean;
}

/** Only fonts that a computer or phone already has: a pop-up never loads one from somewhere else. */
export const POPUP_FONTS = {
  modern: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  elegant: "Didot, 'Bodoni MT', 'Playfair Display', Georgia, 'Times New Roman', serif",
  friendly: "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Quicksand', 'Segoe UI', Roboto, sans-serif",
  condensed: "'Avenir Next Condensed', 'Roboto Condensed', 'Arial Narrow', 'Segoe UI', sans-serif",
} as const;
export const POPUP_WIDTHS = { narrow: 380, normal: 480, wide: 720 } as const;
const WEIGHTS: Record<string, string> = { normal: '400', medium: '500', bold: '700', heavy: '800' };

const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = (value: unknown): string | undefined => (typeof value === 'string' && HEX.test(value) ? value : undefined);

/** WCAG relative luminance, 0 (black) to 1 (white). */
function luminance(color: string): number {
  const part = (at: number): number => {
    const c = parseInt(color.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}

export function popupLook(rootProps: Record<string, unknown>): PopupLook {
  const look: PopupLook = { vars: {} };
  const background = hex(rootProps.background);
  if (background) {
    look.background = background;
    look.tone = luminance(background) < 0.18 ? 'dark' : 'light'; // below 0.18, white has more contrast than black
  }
  const color = hex(rootProps.color) ?? (look.tone && (look.tone === 'dark' ? '#ffffff' : '#111111'));
  if (color) look.color = color;
  if (background) look.backgroundEnd = hex(rootProps.backgroundEnd);
  if (typeof rootProps.borderRadius === 'number') {
    look.borderRadius = clamp(rootProps.borderRadius, 0, 64);
    look.vars['--ms-field-radius'] = `${Math.min(12, look.borderRadius)}px`;
  }
  const font = own(POPUP_FONTS, rootProps.font);
  if (font) look.vars['--ms-font'] = font;
  if (own(POPUP_WIDTHS, rootProps.width)) look.width = rootProps.width as PopupLook['width'];
  if (rootProps.edgeToEdge === true) look.edgeToEdge = true;
  return look;
}

/** The classes and the style of the box around the whole pop-up. `panelClass` is the class of its format. */
export function panelDress(rootProps: Record<string, unknown>, panelClass: string): { className: string; style: Record<string, string> } {
  const look = popupLook(rootProps);
  const style: Record<string, string> = { ...look.vars };
  if (look.background) style.backgroundColor = look.background;
  const media = panelMedia(rootProps, panelClass) !== null;
  if (look.background && look.backgroundEnd) style.backgroundImage = `linear-gradient(135deg, ${look.background}, ${look.backgroundEnd})`;
  if (look.width && /ms-panel(?! ms-fullscreen)|ms-anchored/.test(panelClass)) style.maxWidth = `${POPUP_WIDTHS[look.width]}px`;
  if (look.color) style.color = look.color;
  // A bar and a full-screen pop-up reach the edges of the window, so they have no corners to round.
  if (look.borderRadius !== undefined && !/ms-bar|ms-fullscreen/.test(panelClass)) style.borderRadius = `${look.borderRadius}px`;
  return { className: [panelClass, ...(look.tone ? [`ms-${look.tone}`] : []), ...(look.edgeToEdge ? ['ms-edge'] : []), ...(media ? ['ms-media-on'] : [])].join(' '), style };
}

/** What lies behind the whole pop-up (PX-16). `veil`: how much of the background colour is over it, 0 to 1. A bar is one line of text and has none. */
export function panelMedia(rootProps: Record<string, unknown>, panelClass: string): { picture?: string; video?: string; veil: number } | null {
  const picture = isSafeImageSrc(rootProps.mediaPicture) ? rootProps.mediaPicture : undefined;
  const video = isSafeImageSrc(rootProps.mediaVideo) ? rootProps.mediaVideo : undefined;
  if ((!picture && !video) || /ms-bar/.test(panelClass)) return null;
  return { picture, video, veil: (size(rootProps.mediaVeil, 0, 90) ?? DEFAULT_VEIL) / 100 };
}
export const DEFAULT_VEIL = 50;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
const size = (value: unknown, min: number, max: number): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : undefined);
function own<T extends object>(table: T, key: unknown): T[keyof T] | undefined {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key) ? table[key as keyof T] : undefined;
}

const SHAPES = { square: '1 / 1', landscape: '4 / 3', wide: '16 / 9', tall: '3 / 4' } as const;
export const DUOTONE = ['#1f2a44', '#f6e7c8'] as const;
const focus = (p: Record<string, unknown>): string => `${size(p.focusX, 0, 100) ?? 50}% ${size(p.focusY, 0, 100) ?? 50}%`;

/**
 * The parts of a picture that is zoomed or coloured (PX-16), or null for one that needs no box around it. The browser does
 * it all while drawing, so the picture file stays as it is. `over` lies on top of the picture.
 */
export function pictureParts(p: Record<string, unknown>): { sized: boolean; img: Record<string, string>; over?: Record<string, string> } | null {
  const zoom = size(p.zoom, 100, 300) ?? 100;
  const tint = p.effect === 'duotone' || p.effect === 'gradient';
  if (zoom === 100 && !tint) return null;
  const img: Record<string, string> = zoom > 100 ? { transform: `scale(${zoom / 100})`, transformOrigin: focus(p) } : {};
  const sized = p.fill === true || size(p.height, 40, 600) !== undefined || own(SHAPES, p.shape) !== undefined;
  if (!tint) return { sized, img };
  if (p.effect === 'duotone') {
    Object.assign(img, { filter: 'grayscale(1) contrast(1.1)', mixBlendMode: 'multiply' });
    return { sized, img, over: { backgroundColor: hex(p.effectColor) ?? DUOTONE[0], mixBlendMode: 'lighten' } };
  }
  const from = hex(p.effectColor) ?? '#000000';
  const strength = Math.round((size(p.effectStrength, 10, 100) ?? 60) * 2.55).toString(16).padStart(2, '0');
  const end = hex(p.effectColorEnd);
  return { sized, img, over: { backgroundImage: `linear-gradient(to top, ${from}${strength}, ${end ? end + strength : `${from}00`})` } };
}

/**
 * The style of one component, as names a browser and React both understand. Every value comes from a fixed list or is a
 * checked number or colour, so nothing in a document can reach the page as CSS of its own.
 */
export function popupNodeStyle(type: string, p: Record<string, unknown>): Record<string, string> {
  const s: Record<string, string> = {};
  if (p.align === 'left' || p.align === 'center' || p.align === 'right') s.textAlign = p.align;
  const color = hex(p.color);
  if (color) s.color = color;
  const background = hex(p.background);
  if (background) s.backgroundColor = background;
  const radius = size(p.borderRadius, 0, 64);
  if (radius !== undefined) s.borderRadius = `${radius}px`;
  const padding = size(p.padding, 0, 200);
  if (padding !== undefined) s.padding = `${padding}px`;

  if (type === 'heading' || type === 'text') {
    const fontSize = size(p.fontSize, 8, 96);
    if (fontSize !== undefined) {
      s.fontSize = `${fontSize}px`;
      s.lineHeight = type === 'heading' ? '1.12' : '1.5';
      s.margin = type === 'heading' ? '0 0 10px' : '0 0 14px';
      if (type === 'heading') s.textWrap = 'balance'; // no single word on the last line, where the browser knows how
    }
    const weight = own(WEIGHTS, p.weight);
    if (weight) s.fontWeight = weight;
    if (p.variant === 'eyebrow') Object.assign(s, { fontSize: s.fontSize ?? '13px', fontWeight: s.fontWeight ?? '600', letterSpacing: '0.08em', margin: '0 0 8px' });
    if (p.variant === 'small') Object.assign(s, { fontSize: s.fontSize ?? '12px', lineHeight: '1.45', margin: '10px 0 0' });
    if (p.variant === 'badge') {
      Object.assign(s, { display: 'table', fontSize: s.fontSize ?? '13px', fontWeight: s.fontWeight ?? '700', padding: '5px 12px', borderRadius: s.borderRadius ?? '999px', lineHeight: '1.3' });
      s.margin = p.align === 'center' ? '0 auto 12px' : p.align === 'right' ? '0 0 12px auto' : '0 0 12px';
    }
  }
  if (type === 'button') {
    if (p.fullWidth === true) Object.assign(s, { display: 'block', width: '100%' });
    if (p.size === 'large') Object.assign(s, { padding: '14px 26px', fontSize: '16px', fontWeight: '700' });
  }
  if (type === 'image') {
    const height = size(p.height, 40, 600);
    if (p.fill === true) Object.assign(s, { display: 'block', width: '100%', height: '0', minHeight: '100%', objectFit: 'cover' });
    else if (height !== undefined) Object.assign(s, { display: 'block', width: '100%', height: `${height}px` });
    const shape = own(SHAPES, p.shape);
    if (shape && height === undefined && p.fill !== true) Object.assign(s, { display: 'block', width: '100%', aspectRatio: shape });
    if (shape || p.focusX !== undefined || p.focusY !== undefined || p.zoom !== undefined || p.effect !== undefined) {
      Object.assign(s, { objectFit: p.objectFit === 'contain' ? 'contain' : 'cover', objectPosition: focus(p) });
    }
    if (p.effect === 'duotone') s.backgroundColor = hex(p.effectColorEnd) ?? DUOTONE[1];
  }
  if (type === 'container') {
    const end = hex(p.backgroundEnd);
    if (background && end) s.backgroundImage = `linear-gradient(135deg, ${background}, ${end})`;
    const font = own(POPUP_FONTS, p.font);
    if (font) { s['--ms-font'] = font; s.fontFamily = font; }
    if (p.vertical === 'center' || p.vertical === 'end') s.alignContent = p.vertical;
  }
  if (type === 'carousel') s.height = `${size(p.height, 80, 600) ?? 220}px`;
  if (type === 'columns') {
    const count = Math.round(size(p.count, 2, 3) ?? 2);
    s.display = 'grid';
    s.gridTemplateColumns = count === 2 && p.ratio === 'narrow_first' ? 'minmax(0, 2fr) minmax(0, 3fr)'
      : count === 2 && p.ratio === 'wide_first' ? 'minmax(0, 3fr) minmax(0, 2fr)' : `repeat(${count}, 1fr)`;
    s.gap = `${size(p.gap, 0, 64) ?? 12}px`;
  }
  return s;
}
