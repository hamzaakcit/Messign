import type { LinkResolver } from '../navigation/linkResolver';
import { PUBLIC_CONTENT, type PublicRouteId } from '../release/registry';

/**
 * Link addresses for /growth on a build without the release routes. Each route id resolves to the page that build really
 * serves; routes with no such page resolve to a section of this homepage, or to nothing.
 */
export const previewHref: LinkResolver = (route, locale, anchor) => {
  if (!route) return null;
  const entry = PUBLIC_CONTENT[route];
  if (entry.status === 'reserved') return null;
  const hash = anchor ? `#${anchor}` : '';
  // Email has its own review page; the release registry still lists it as a section of the Engage page.
  if (route === 'email') return `/${locale.segment}/products/email${hash}`;
  if (entry.status === 'section') {
    const parent = previewHref(entry.parent as PublicRouteId, locale);
    return parent ? `${parent}#${entry.fragment}` : null;
  }
  const home = `/${locale.segment}/growth`;
  if (route === 'home') return home;
  if (route === 'lucy') return `/${locale.segment}/lucy-studio${hash}`;
  if (route === 'experience') return `${home}#${route}`;
  return entry.legacy ? `/${locale.segment}${entry.legacy}${hash}` : null;
};
