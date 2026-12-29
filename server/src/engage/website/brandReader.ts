import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { WebsiteError } from './errors.js';
import type { BrandLook } from './brandLook.js';
import { fetchPinned, type AddressResolver } from './filePin.js';
import { allowBrandRead } from './limits.js';
import { contrast, readable } from './popupDress.js';
import { loadInstallationOrigin } from './pushCampaigns.js';

/**
 * Proposes a website's look from its own home page (PX-03, ADR-041): the page and a few of its style files are read as
 * text. Nothing in them is run, kept or shown; what comes out is colours, one of four fonts, corners and two picture
 * addresses, and a person confirms them. The website is the tenant's own, with a current domain proof, and every request
 * goes to a public address that was looked up first (filePin.ts).
 *
 * Everything here reads text written by someone else, so each step is linear in its size and has a limit.
 */

const PAGE_MAX = 2_000_000;
const STYLE_MAX = 1_500_000;
const MAX_STYLES = 5;
const MAX_TAGS = 20_000;
const MAX_RULES = 40_000;

export interface BrandProposal { look: BrandLook; found: { colors: boolean; font: boolean; logo: boolean } }

// --- the page -----------------------------------------------------------------------------------------------------

interface Tag { name: string; attrs: Record<string, string> }
const WANTED = new Set(['meta', 'link', 'img', 'style', 'base']);

const decode = (value: string): string => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");

function attributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of source.slice(0, 2000).matchAll(/([a-zA-Z:-]{1,40})\s{0,5}=\s{0,5}(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    const key = m[1]!.toLowerCase();
    if (!(key in attrs)) attrs[key] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

/** The tags this file cares about, in order, and the text of inline styles. */
function scanPage(html: string): { tags: Tag[]; styles: string[] } {
  const tags: Tag[] = [];
  const styles: string[] = [];
  for (let at = html.indexOf('<'), n = 0; at !== -1 && n < MAX_TAGS; n += 1) {
    const end = html.indexOf('>', at);
    if (end === -1) break;
    const name = /^[a-zA-Z]{1,10}/.exec(html.slice(at + 1, at + 12))?.[0].toLowerCase();
    let next = end + 1;
    if (name && WANTED.has(name)) {
      tags.push({ name, attrs: attributes(html.slice(at + 1 + name.length, end)) });
      if (name === 'style') {
        const close = html.indexOf('</style', end);
        if (close === -1) break;
        styles.push(html.slice(end + 1, close));
        next = close + 7;
      }
    }
    at = html.indexOf('<', next);
  }
  return { tags, styles };
}

function address(value: string | undefined, base: string): string | null {
  if (!value || value.length > 1000) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch { return null; }
}

const widthOf = (sizes: string | undefined): number => Number(/^(\d{1,4})x/i.exec(sizes ?? '')?.[1] ?? 0);

function findPictures(tags: Tag[], base: string): { logoUrl: string | null; iconUrl: string | null } {
  const icons = tags.filter((t) => t.name === 'link' && /icon/i.test(t.attrs.rel ?? '') && !/mask/i.test(t.attrs.rel ?? '') && !/\.(svg|ico)(\?|$)/i.test(t.attrs.href ?? ''))
    // Without a size, a touch icon is 180 wide and any other icon a small one.
    .map((t) => ({ url: address(t.attrs.href, base), width: widthOf(t.attrs.sizes) || (/apple/i.test(t.attrs.rel ?? '') ? 180 : 16) }))
    .filter((i) => i.url && i.width >= 48)
    .sort((a, b) => b.width - a.width);
  const logo = tags.find((t) => {
    if (t.name !== 'img') return false;
    const named = [t.attrs.class, t.attrs.id, t.attrs.alt].join(' ').toLowerCase();
    const file = [t.attrs.src, t.attrs['data-src']].join(' ').toLowerCase();
    const words = `${named} ${file}`;
    // In a file name "logo" has to be a word of its own: "paybadgelogo.png" is someone else's.
    return (named.includes('logo') || /(^|[^a-z])logo/.test(file)) && !/footer|payment|visa|mastercard|troy|etbis|app-?store|google-?play|partner|sponsor/.test(words)
      && address(t.attrs['data-src'] ?? t.attrs.src, base) !== null;
  });
  return { logoUrl: logo ? address(logo.attrs['data-src'] ?? logo.attrs.src, base) : null, iconUrl: icons[0]?.url ?? null };
}

// --- the styles ---------------------------------------------------------------------------------------------------

interface Rule { selector: string; body: string }

/** Innermost blocks only, which is where declarations are, also inside @media. */
function rulesOf(css: string): Rule[] {
  const rules: Rule[] = [];
  for (let start = 0; rules.length < MAX_RULES;) {
    const close = css.indexOf('}', start);
    if (close === -1) break;
    const block = css.slice(start, close);
    const open = block.lastIndexOf('{');
    if (open !== -1) {
      const before = block.slice(0, open);
      rules.push({ selector: before.slice(Math.max(before.lastIndexOf('{'), before.lastIndexOf(';'), before.lastIndexOf('*/')) + 1).trim().toLowerCase().slice(0, 600), body: block.slice(open + 1) });
    }
    start = close + 1;
  }
  return rules;
}

function declarations(body: string): Array<[string, string]> {
  return body.slice(0, 20_000).split(';').flatMap((d): Array<[string, string]> => {
    const colon = d.indexOf(':');
    return colon === -1 ? [] : [[d.slice(0, colon).trim().toLowerCase(), d.slice(colon + 1).trim().slice(0, 300)]];
  });
}

const byte = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

function fromHsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return `#${byte(f(0))}${byte(f(8))}${byte(f(4))}`;
}

/** One colour as #rrggbb. Null when there is none, or when it is mostly transparent. */
export function parseColor(value: string): string | null {
  const v = value.trim().toLowerCase().slice(0, 120);
  const hex = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/.exec(v)?.[1];
  if (hex) {
    const long = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    return long.length === 8 && parseInt(long.slice(6), 16) < 200 ? null : `#${long.slice(0, 6)}`;
  }
  const fn = /\b(rgb|hsl)a?\(([^()]{1,80})/.exec(v);
  if (fn) {
    const parts = fn[2]!.split(/[\s,/]+/).filter(Boolean);
    const n = parts.slice(0, 3).map((p) => parseFloat(p));
    if (n.length < 3 || n.some((x) => !Number.isFinite(x))) return null;
    const alpha = parts[3] === undefined ? 1 : parseFloat(parts[3]) / (parts[3].endsWith('%') ? 100 : 1);
    if (Number.isFinite(alpha) && alpha < 0.8) return null;
    return fn[1] === 'rgb' ? `#${n.map(byte).join('')}` : fromHsl(((n[0]! % 360) + 360) % 360, n[1]! / 100, n[2]! / 100);
  }
  return /^white\b/.test(v) ? '#ffffff' : /^black\b/.test(v) ? '#000000' : null;
}

/** Colourful enough to be a brand's colour, and not almost black or white. */
function isColourful(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  return max - min > 0.18 && l > 0.1 && l < 0.88;
}

/** What a style library ships with. A shop that uses the library did not choose these. */
const LIBRARY = new Set(['#007bff', '#0d6efd', '#6c757d', '#28a745', '#198754', '#dc3545', '#17a2b8', '#0dcaf0', '#ffc107', '#0056b3', '#0a58ca', '#337ab7', '#5cb85c', '#d9534f', '#f0ad4e', '#5bc0de', '#3b82f6']);
const OTHER_BRANDS = /facebook|twitter|whatsapp|instagram|google|youtube|linkedin|pinterest|telegram|tiktok|swal|toast|datepicker/;
const STATES = /hover|focus|disabled|:active|danger|error|warning|success|info|close|outline|secondary|cancel|link|::/;

function fontOf(value: string): BrandLook['font'] | null {
  const name = value.split(',')[0]!.replace(/["']/g, '').trim().toLowerCase();
  if (!name || /^(inherit|initial|unset|var\()/.test(name)) return null;
  if (/condensed|narrow|oswald|bebas|anton|barlow semi/.test(name)) return 'condensed';
  if (/nunito|quicksand|poppins|round|varela|baloo|comfortaa|fredoka/.test(name)) return 'friendly';
  if (/didot|bodoni|playfair|georgia|garamond|times|merriweather|lora|cormorant|baskerville|(?<!sans[- ])serif$/.test(name)) return 'elegant';
  return 'modern';
}

function best<K>(scores: Map<K, number>): K | null {
  let top: K | null = null;
  let most = 0;
  for (const [key, score] of scores) if (score > most) { top = key; most = score; }
  return top;
}

export function proposeBrandLook(html: string, sheets: string[], base: string): BrandProposal {
  const { tags, styles } = scanPage(html);
  const baseUrl = address(tags.find((t) => t.name === 'base')?.attrs.href, base) ?? base;
  const rules = [...styles, ...sheets].flatMap((css) => rulesOf(css));

  const variables = new Map<string, string>();
  for (const rule of rules) {
    if (!rule.body.includes('--')) continue;
    for (const [name, value] of declarations(rule.body)) if (name.startsWith('--') && !variables.has(name)) variables.set(name, value);
  }
  /** A value with its variables filled in, a few at most. Bare numbers, which some sites keep in a variable, become a colour. */
  const resolve = (value: string): string => {
    let v = value;
    for (let step = 0; step < 4; step += 1) {
      const m = /var\(\s{0,5}(--[\w-]{1,80})/.exec(v);
      const next = m && variables.get(m[1]!);
      if (!m || !next) break;
      let end = m.index + 4;
      for (let depth = 1; end < v.length && depth > 0; end += 1) depth += v[end] === '(' ? 1 : v[end] === ')' ? -1 : 0;
      v = (v.slice(0, m.index) + next + v.slice(end)).slice(0, 300);
    }
    return /^\d{1,3}[\s,]+\d{1,3}[\s,]+\d{1,3}$/.test(v) ? `rgb(${v})` : v;
  };

  const accents = new Map<string, number>();
  const buttons = new Map<string, number>();
  const buttonText = new Map<string, string>();
  const corners = new Map<BrandLook['corners'], number>();
  const add = (map: Map<string, number>, color: string, score: number): void => { map.set(color, (map.get(color) ?? 0) + score * (LIBRARY.has(color) ? 0.1 : 1)); };

  const theme = parseColor(tags.find((t) => t.name === 'meta' && t.attrs.name?.toLowerCase() === 'theme-color')?.attrs.content ?? '');
  if (theme && isColourful(theme)) add(accents, theme, 30);
  for (const [name, value] of variables) {
    if (!/primary|brand|accent|main-?colou?r|theme-?colou?r/.test(name) || /text|foreground|hover|contrast|light|dark|bg-subtle|border/.test(name)) continue;
    const color = parseColor(resolve(value));
    if (color && isColourful(color)) add(accents, color, 15);
  }

  let background: string | null = null, text: string | null = null, font: BrandLook['font'] | null = null;
  for (const rule of rules) {
    if (OTHER_BRANDS.test(rule.selector)) continue;
    const isPage = rule.selector.split(',').some((s) => /^(html|body|:root)$/.test(s.trim()));
    const isButton = /btn|button|\bcta\b|add-?to-?cart|sepet/.test(rule.selector) && !STATES.test(rule.selector);
    let own: string | null = null, onOwn: string | null = null;
    for (const [name, raw] of declarations(rule.body)) {
      if (name === 'background' || name === 'background-color') {
        const color = parseColor(resolve(raw));
        if (!color) continue;
        if (isPage) background = color;
        if (isColourful(color)) add(accents, color, isButton ? 4 : 1);
        own = color;
      } else if (name === 'color') {
        const color = parseColor(resolve(raw));
        if (!color) continue;
        if (isPage) text = color;
        if (isColourful(color)) add(accents, color, 0.5);
        onOwn = color;
      } else if (isPage && (name === 'font-family' || name === 'font')) {
        font = fontOf(resolve(name === 'font' ? raw.replace(/^.*?(?:\d(?:px|r?em|%)|\/[\d.]+)\s+/, '') : raw)) ?? font;
      } else if (isButton && name === 'border-radius') {
        const m = /^([\d.]{1,6})(px|r?em|%)?/.exec(resolve(raw));
        const px = m ? Number(m[1]) * (m[2] === 'rem' || m[2] === 'em' ? 16 : m[2] === '%' ? 2 : 1) : NaN;
        if (Number.isFinite(px)) { const kind = px < 3 ? 'square' : px >= 18 ? 'round' : 'soft'; corners.set(kind, (corners.get(kind) ?? 0) + 1); }
      }
    }
    if (isButton && own && contrast(own, '#ffffff') >= 1.3) {
      add(buttons, own, (/primary|cart|sepet|buy|cta/.test(rule.selector) ? 8 : 1) * (isColourful(own) ? 2 : 1));
      if (onOwn && !buttonText.has(own)) buttonText.set(own, onOwn);
    }
  }

  const accent = best(accents);
  const pictures = findPictures(tags, baseUrl);
  const ground = background ?? '#ffffff';
  const button = best(buttons) ?? accent ?? '#1c1917';
  return {
    look: {
      background: ground, text: readable(text ?? '#1c1917', ground), accent: accent ?? button, button, buttonText: readable(buttonText.get(button) ?? '#ffffff', button),
      corners: best(corners) ?? 'soft', font: font ?? 'modern', ...pictures,
    },
    found: { colors: accent !== null || buttons.size > 0, font: font !== null, logo: pictures.logoUrl !== null },
  };
}

// --- the network --------------------------------------------------------------------------------------------------

/** Swapped in tests: nothing here makes a real request in CI. */
export const brandReaderDeps: { fetch: typeof fetchPinned; resolver?: AddressResolver } = { fetch: fetchPinned };

const styleAddresses = (html: string, base: string): string[] => {
  const { tags } = scanPage(html);
  const baseUrl = address(tags.find((t) => t.name === 'base')?.attrs.href, base) ?? base;
  const found = tags.filter((t) => t.name === 'link' && /\bstylesheet\b/i.test(t.attrs.rel ?? '') && !/print/i.test(t.attrs.media ?? '')).map((t) => address(t.attrs.href, baseUrl));
  // A font service's file only names fonts.
  return [...new Set(found.filter((u): u is string => u !== null && !/fonts\.|font-?awesome/i.test(u)))].slice(0, MAX_STYLES);
};

export async function readBrandLook(orgId: string, installationId: string): Promise<BrandProposal> {
  const origin = await withEngageTenant(orgId, (c) => loadInstallationOrigin(c, orgId, installationId));
  if (!await allowBrandRead(installationId)) throw new WebsiteError(429, 'Rate limit exceeded', 'rate_limited');
  const { fetch, resolver } = brandReaderDeps;
  const page = await fetch(`${origin}/`, { maxBytes: PAGE_MAX, accept: 'text/html', resolver });
  if ('error' in page) {
    logInfo('website brand look read', { organizationId: orgId, installationId, result: page.error });
    throw new WebsiteError(422, 'The website could not be read', 'site_unreadable');
  }
  const html = page.body.toString('utf8');
  const sheets = await Promise.all(styleAddresses(html, page.url).map(async (url) => {
    const r = await fetch(url, { maxBytes: STYLE_MAX, accept: 'text/css', resolver });
    return 'error' in r ? '' : r.body.toString('utf8');
  }));
  const proposal = proposeBrandLook(html, sheets, page.url);
  logInfo('website brand look read', { organizationId: orgId, installationId, result: 'read', sheets: sheets.filter(Boolean).length, colors: proposal.found.colors });
  return proposal;
}
