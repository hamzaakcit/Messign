import type { POPUP_FONT_NAMES } from './popupSchema.js';

/** The colours, font and corners of one pop-up, from the AI model or from the website's own look (brandLook.ts). */
export interface PopupPalette {
  background: string; text: string; button: string; button_text: string; corners: 'square' | 'soft' | 'round';
  accent?: string | null; accent_end?: string | null; font: (typeof POPUP_FONT_NAMES)[number];
}

const CORNERS = { square: { panel: 0, button: 0 }, soft: { panel: 12, button: 8 }, round: { panel: 24, button: 24 } } as const;

/** WCAG contrast between two colours, 1 (the same) to 21 (black and white). */
export function contrast(a: string, b: string): number {
  const luminance = (color: string): number => {
    const [r, g, bl] = [1, 3, 5].map((at) => {
      const c = parseInt(color.slice(at, at + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** The chosen colour, or black or white where it cannot be read (WCAG AA asks for 4.5). */
export function readable(color: string, background: string): string {
  if (contrast(color, background) >= 4.5) return color;
  return contrast('#000000', background) >= contrast('#ffffff', background) ? '#000000' : '#ffffff';
}

export const DEFAULT_LOOK: PopupPalette = {
  background: '#ffffff', text: '#1c1917', accent: '#312e81', accent_end: '#6d28d9', button: '#312e81', button_text: '#ffffff', corners: 'soft', font: 'modern',
};

/** The palette, made safe to read: text on the pop-up, on the coloured part and on the button. */
export function dress(look: PopupPalette) {
  const { background } = look;
  const color = readable(look.text, background);
  // A button in almost the colour of the pop-up does not look like one: it takes the text colour instead.
  const button = contrast(look.button, background) >= 1.3 ? look.button : color;
  // The same for a coloured part that would disappear into the pop-up.
  const accent = look.accent && contrast(look.accent, background) >= 1.15 ? look.accent : button;
  const onAccent = readable('#ffffff', accent);
  // One text colour has to do for the whole gradient. Where it cannot, the colour stays flat.
  const accentEnd = look.accent_end && look.accent_end !== accent && accent === look.accent && contrast(onAccent, look.accent_end) >= 4.5 ? look.accent_end : undefined;
  const corners = CORNERS[look.corners];
  const root: { background: string; backgroundEnd?: string; color: string; borderRadius: number; font: PopupPalette['font'] } = { background, color, borderRadius: corners.panel, font: look.font };
  return {
    root,
    accent: { background: accent, ...(accentEnd ? { backgroundEnd: accentEnd } : {}), color: onAccent },
    /** The accent as a text colour on the pop-up's own ground, where it can be read there. */
    accentText: contrast(accent, background) >= 4.5 ? accent : color,
    button: { background: button, color: readable(button === look.button ? look.button_text : background, button), borderRadius: corners.button },
  };
}
