import type { SampleId } from './samples';

/** The ready-written voices of each idea. 'idea' is the text the idea comes with. */
export const tones = ['idea', 'direct', 'warm'] as const;
export type Tone = typeof tones[number];

/** `light` is a logo made for dark grounds, so it is shown on one. */
export type Logo = { url: string; file: string; light: boolean };
/** What a visitor gives instead of the sample's brand. Empty means: as in the sample. Colours are kept as typed. */
export type Brand = { name: string; main: string; second: string; tone: Tone; logo: Logo | null };
export const noBrand: Brand = { name: '', main: '', second: '', tone: 'idea', logo: null };
export const colourKeys = ['main', 'second'] as const;
export type ColourKey = typeof colourKeys[number];

/** The colours the samples themselves use, to start a colour picker from. */
export const sampleColours: Record<SampleId, Record<ColourKey, string>> = {
  ritual: { main: '#4b2862', second: '#ffffff' },
  night: { main: '#4b2862', second: '#ffffff' },
  runner: { main: '#123a9c', second: '#ffffff' },
  knit: { main: '#5b4028', second: '#ffffff' },
};

/** #abc, abc, #aabbcc or aabbcc as #aabbcc; anything else is null. */
export function readColour(text: string): string | null {
  const code = text.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(code)) return `#${code}`;
  return /^[0-9a-f]{3}$/.test(code) ? `#${[...code].map((digit) => digit + digit).join('')}` : null;
}

const luminance = (colour: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(colour.slice(at, at + 2), 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * r! + .7152 * g! + .0722 * b!;
};
export const contrast = (one: string, other: string) => {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light! + .05) / (dark! + .05);
};
/** Black or white, whichever reads better. One of the two always reaches 4.5:1. */
export const inkOn = (colour: string) => contrast(colour, '#ffffff') >= contrast(colour, '#000000') ? '#ffffff' : '#000000';

/** A made-up shop address from the brand's name. `.example` addresses can never belong to anyone. */
export function siteOf(name: string): string {
  const slug = name.toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').slice(0, 24).replace(/^-|-$/g, '');
  return `${slug || 'your-shop'}.example`;
}

export const logoTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
export const logoLimit = 2 * 1024 * 1024;
export type LogoProblem = 'type' | 'size' | 'broken';
export const logoProblem = (file: Pick<File, 'type' | 'size'>): LogoProblem | null =>
  !logoTypes.includes(file.type) ? 'type' : file.size > logoLimit ? 'size' : null;

/** Whether a picture's visible parts are mostly near white. Takes canvas pixels: red, green, blue, alpha. */
export function isLight(pixels: ArrayLike<number>): boolean {
  let [seen, sum] = [0, 0];
  for (let at = 0; at < pixels.length; at += 4) {
    const alpha = pixels[at + 3]! / 255;
    seen += alpha;
    sum += alpha * (.2126 * pixels[at]! + .7152 * pixels[at + 1]! + .0722 * pixels[at + 2]!) / 255;
  }
  return seen > 0 && sum / seen > .8;
}

export const hasOwnBrand = ({ name, main, second, logo }: Brand) =>
  Boolean(name.trim() || readColour(main) || readColour(second) || logo);
