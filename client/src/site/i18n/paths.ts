import { LOCALE_REGISTRY, findLocaleBySegment, publishedLocales, sourceLocale, type LocaleEntry } from './locales';

/**
 * Public route paths and their locale-aware forms.
 *
 * The English page of a route is the canonical page. Its address is `/en/<route>`, and the homepage is `/en/`. The same
 * pages are also served at their original unprefixed addresses (`/engage`, `/`), which keep working and show English.
 * Those unprefixed pages declare the `/en/` address as canonical, so one page is never two canonical pages.
 *
 * Navigation always links to the locale-aware form of a public page, so the site's own links use one address per page.
 * Sign-in, sign-up, the unsubscribe link, the workspace and the API are not public pages and are never localised.
 */

/** Top-level public sections. Any other first segment is not a public page, so it is never localised. */
export const LOCALIZABLE_SECTIONS: readonly string[] = [
  'engage',
  'developers',
  'company',
  'contact',
  'infrastructure',
  'solutions',
  'not-found',
];

export interface SplitPath {
  /** The locale segment the path starts with, as written in the URL, or null. */
  readonly segment: string | null;
  /** The published locale named by the segment, or null. */
  readonly locale: LocaleEntry | null;
  /** True when the segment names a locale that exists in the registry but is not published. */
  readonly planned: boolean;
  /** The path without its locale segment. Always starts with "/". */
  readonly rest: string;
}

/** Splits a pathname into its locale segment and the rest. "/en/engage" becomes en and "/engage". */
export function splitLocalePath(pathname: string, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): SplitPath {
  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!match) return { segment: null, locale: null, planned: false, rest: pathname || '/' };
  const entry = findLocaleBySegment(match[1]!, registry);
  if (!entry) return { segment: null, locale: null, planned: false, rest: pathname };
  const rest = match[2] ? match[2] : '/';
  if (entry.status === 'published') return { segment: match[1]!, locale: entry, planned: false, rest };
  return { segment: match[1]!, locale: null, planned: true, rest };
}

/** The locale a pathname renders in: its published segment, otherwise the source locale. */
export function pageLocaleForPathname(pathname: string, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): LocaleEntry {
  return splitLocalePath(pathname, registry).locale ?? sourceLocale(registry);
}

/**
 * The locale-aware form of a path. Keeps any query string and hash. "/engage#approval" becomes "/en/engage#approval",
 * and "/#workflow" becomes "/en/#workflow".
 */
export function localizedPath(path: string, locale: LocaleEntry): string {
  const hashAt = path.indexOf('#');
  const hash = hashAt >= 0 ? path.slice(hashAt) : '';
  const beforeHash = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const queryAt = beforeHash.indexOf('?');
  const search = queryAt >= 0 ? beforeHash.slice(queryAt) : '';
  const pathname = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  if (!pathname.startsWith('/')) throw new Error(`A site path must start with "/": "${path}".`);
  const prefixed = pathname === '/' ? `/${locale.segment}/` : `/${locale.segment}${pathname}`;
  return `${prefixed}${search}${hash}`;
}

/**
 * Sections whose pages are written only in some languages. Links into them come from their own resolver, so they stay out
 * of LOCALIZABLE_SECTIONS; their unprefixed addresses still have the English page as the canonical one.
 */
const PARTIAL_SECTIONS: readonly string[] = ['lucy-studio', 'products', 'experience'];

/** Whether a site path names a public page that has a locale-aware form. */
export function isLocalizableSitePath(path: string): boolean {
  const pathname = path.split(/[?#]/)[0] ?? '';
  if (pathname === '/') return true;
  const first = /^\/([^/]+)/.exec(pathname)?.[1];
  return first !== undefined && LOCALIZABLE_SECTIONS.includes(first);
}

/** The href a link should use for a site path in a locale. Paths that are not public pages are returned unchanged. */
export function siteHref(path: string, locale: LocaleEntry): string {
  return isLocalizableSitePath(path) ? localizedPath(path, locale) : path;
}

/**
 * The canonical address of the page at a pathname: always the English form of the route, `/en/...`.
 * - An unprefixed public address (`/engage`) is canonical as `/en/engage`.
 * - A published locale address is canonical as its own form.
 * - An unpublished locale address (`/tr/engage`) names the English page of the same route, so it is never canonical itself.
 */
export function canonicalPathFor(pathname: string, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): string {
  const split = splitLocalePath(pathname, registry);
  const stripSlash = (value: string): string => (value.length > 1 && value.endsWith('/') ? value.slice(0, -1) : value);
  // Sign-in, sign-up and other non-public addresses are their own canonical address, never an /en/ page.
  if (split.segment === null && !isLocalizableSitePath(pathname) && !PARTIAL_SECTIONS.includes(pathname.split('/')[1] ?? '')) return stripSlash(pathname);
  const target = split.locale ?? sourceLocale(registry);
  const rest = split.segment === null ? pathname : split.rest;
  // The locale's home page is "/en/" itself; any other page has no trailing slash.
  if (stripSlash(rest) === '/') return `/${target.segment}/`;
  return localizedPath(stripSlash(rest), target);
}

/** Absolute origin of the public site, as the sitemap and robots.txt name it. */
export const SITE_ORIGIN = 'https://www.messign.com';

export function absoluteUrl(path: string): string {
  return `${SITE_ORIGIN}${path}`;
}

export interface AlternateLink {
  readonly hreflang: string;
  readonly href: string;
}

/**
 * hreflang alternates for the canonical English page of a route. Only published locales are listed, and only when there is
 * more than one, because an alternate to a page that is not translated is a false claim. The default is English.
 */
export function alternateLinksFor(canonicalPath: string, registry: readonly LocaleEntry[] = LOCALE_REGISTRY): AlternateLink[] {
  const published = publishedLocales(registry);
  if (published.length < 2) return [];
  const source = sourceLocale(registry);
  const rest = splitLocalePath(canonicalPath, registry).rest;
  const links = published.map((entry) => ({ hreflang: entry.tag, href: absoluteUrl(localizedPath(rest, entry)) }));
  return [...links, { hreflang: 'x-default', href: absoluteUrl(localizedPath(rest, source)) }];
}
