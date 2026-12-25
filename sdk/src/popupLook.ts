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
}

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
  const look: PopupLook = {};
  const background = hex(rootProps.background);
  if (background) {
    look.background = background;
    look.tone = luminance(background) < 0.18 ? 'dark' : 'light'; // below 0.18, white has more contrast than black
  }
  const color = hex(rootProps.color) ?? (look.tone && (look.tone === 'dark' ? '#ffffff' : '#111111'));
  if (color) look.color = color;
  if (typeof rootProps.borderRadius === 'number') look.borderRadius = Math.max(0, Math.min(64, rootProps.borderRadius));
  return look;
}
