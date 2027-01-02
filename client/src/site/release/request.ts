import { LOCALE_REGISTRY, findLocaleBySegment, sourceLocale, type LocaleEntry } from '../i18n/locales';
import { releaseCatalogs } from './messages';
import { PUBLIC_CONTENT, ROUTES, findLegacyPage, findPublicRoute, normalizedPublicPath, type PublicRouteId } from './registry';

export const RELEASE_PROFILE = 'sprint02';
export const RELEASE_ENABLED = import.meta.env?.MODE === RELEASE_PROFILE || import.meta.env?.MODE === 'sprint03';
export const LEGACY_SITE_SECTIONS = ['engage', 'infrastructure', 'solutions', 'developers', 'company', 'contact', 'not-found'];
export const RELEASE_SITE_SECTIONS = [...new Set([...LEGACY_SITE_SECTIONS,
  ...ROUTES.map(([, entry]) => entry.path.split('/')[1]).filter(Boolean),
])];
export const RELEASE_LOCALES = LOCALE_REGISTRY.filter((entry) =>
  entry.status === 'published' && Object.prototype.hasOwnProperty.call(releaseCatalogs, entry.id));
export const RELEASE_SOURCE = sourceLocale(RELEASE_LOCALES);

export type PublicResponse =
  | { kind: 'page'; id: PublicRouteId; locale: LocaleEntry; canonical: string; source: 'neutral' | 'launch' | 'compatibility' }
  | { kind: 'redirect'; status: 307 | 308; location: string }
  | { kind: 'not-found'; locale: LocaleEntry }
  | { kind: 'outside' };

export function releasePath(path: string, locale: LocaleEntry): string {
  return `/${locale.segment}${path}`;
}

function isPublicSection(path: string) {
  return path === '/' || RELEASE_SITE_SECTIONS.includes(path.toLowerCase().split('/')[1]);
}

/** Classifies public requests only. Filesystem and existing workspace routes belong to the host. */
export function publicResponse(pathname: string): PublicResponse {
  const rawPath = pathname || '/';
  const path = normalizedPublicPath(rawPath);
  if (path === '/') {
    return { kind: 'page', id: 'home', locale: RELEASE_SOURCE, canonical: releasePath('/', RELEASE_SOURCE), source: 'neutral' };
  }
  const [, first = '', ...rest] = rawPath.split('/');
  if (['api', 'sdk', 'u', 'login', 'signup', 'join', 'uploads', 'socket.io', 'assets'].includes(first.toLowerCase())) {
    return { kind: 'outside' };
  }
  const knownLocale = findLocaleBySegment(first);
  const isLaunch = RELEASE_LOCALES.some((locale) => locale.id === knownLocale?.id);
  const restPath = `/${rest.join('/')}`;
  if (!knownLocale && !isPublicSection(path) && (
    /^[a-z]{2}(?:-[a-z]{2,8})?$/i.test(first)
    || /^[a-z]{2,3}(?:-[a-z]{2,8})?$/i.test(first) && normalizedPublicPath(restPath) !== '/' && isPublicSection(normalizedPublicPath(restPath))
  )) {
    return { kind: 'not-found', locale: RELEASE_SOURCE };
  }
  const locale = knownLocale ?? RELEASE_SOURCE;
  const pagePath = knownLocale ? restPath : rawPath;
  if (knownLocale && !isLaunch) {
    const legacy = findLegacyPage(pagePath);
    if (!legacy) return { kind: 'not-found', locale };
    const desired = releasePath(legacy[1].legacy ?? legacy[1].path, locale);
    if (desired !== rawPath) return { kind: 'redirect', status: 308, location: desired };
    return { kind: 'page', id: legacy[0], locale, canonical: desired, source: 'compatibility' };
  }

  const existing = findLegacyPage(pagePath);
  const route = findPublicRoute(pagePath) ?? existing;
  if (route?.[1].status === 'page') {
    const [id, page] = route;
    const canonical = releasePath(page.path, locale);
    return canonical === rawPath
      ? { kind: 'page', id, locale, canonical, source: 'launch' }
      : { kind: 'redirect', status: 308, location: canonical };
  }
  if (route?.[1].status === 'section') {
    const target = PUBLIC_CONTENT[route[1].parent as PublicRouteId];
    if (target.status !== 'page') throw new Error(`Invalid public section target ${route[1].parent}`);
    return { kind: 'redirect', status: 307, location: `${releasePath(target.path, locale)}#${route[1].fragment}` };
  }
  if (knownLocale || isPublicSection(path)) return { kind: 'not-found', locale };
  return { kind: 'outside' };
}

export function releaseEquivalent(location: string, locale: LocaleEntry): string {
  const [, pathname = '/', suffix = ''] = /^([^?#]*)(.*)$/.exec(location) ?? [];
  const result = publicResponse(pathname);
  if (result.kind === 'page') return `${releasePath(PUBLIC_CONTENT[result.id].path, locale)}${suffix}`;
  return releasePath('/', locale);
}

export function releaseHref(href: string, locale: LocaleEntry): string {
  const [, pathname = '/', suffix = ''] = /^([^?#]*)(.*)$/.exec(href) ?? [];
  if (!pathname.startsWith('/') || pathname.startsWith('//')) return href;
  const legacy = findLegacyPage(pathname);
  if (!RELEASE_LOCALES.some((entry) => entry.id === locale.id)) {
    return legacy ? `${releasePath(legacy[1].legacy ?? legacy[1].path, locale)}${suffix}` : href;
  }
  const valid = findPublicRoute(pathname) ?? legacy;
  return valid?.[1].status === 'page' ? `${releasePath(valid[1].path, locale)}${suffix}` : href;
}
