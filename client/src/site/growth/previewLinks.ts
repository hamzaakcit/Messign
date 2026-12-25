import type { LinkResolver } from '../navigation/linkResolver';
import { PUBLIC_CONTENT, type PublicRouteId } from '../release/registry';
import { experiencePages } from './experiencePaths';
import { solutionPages } from './solutionPaths';

const reviewPages = { ...experiencePages, ...solutionPages };

export type ProductSlug = 'email' | 'whatsapp' | 'sms' | 'web-push' | 'on-site-marketing' | 'customer-journeys' | 'customer-intelligence';

/**
 * The product pages built so far, by route id: the last part of their /products address. Segments and customer profiles
 * have no page of their own; the Customer Intelligence page covers both.
 */
export const productPages: Partial<Record<PublicRouteId, ProductSlug>> = {
  email: 'email', whatsapp: 'whatsapp', sms: 'sms', webPush: 'web-push', onSiteMarketing: 'on-site-marketing',
  journeys: 'customer-journeys', customerIntelligence: 'customer-intelligence', segmentation: 'customer-intelligence', customerProfiles: 'customer-intelligence',
};

/**
 * Link addresses for the Growth Canvas pages on a build without the release routes. Each route id resolves to the page that build really
 * serves; routes with no such page resolve to a section of this homepage, or to nothing.
 */
export const previewHref: LinkResolver = (route, locale, anchor) => {
  if (!route) return null;
  const entry = PUBLIC_CONTENT[route];
  const hash = anchor ? `#${anchor}` : '';
  // The product pages, the Experience Center and the Solutions pages have review pages of their own; the release registry still lists them as sections
  // of the Engage page or as reserved.
  const product = productPages[route];
  if (product) return `/${locale.segment}/products/${product}${hash}`;
  if (route in reviewPages) return `/${locale.segment}/${reviewPages[route as keyof typeof reviewPages]}${hash}`;
  if (entry.status === 'reserved') return null;
  if (entry.status === 'section') {
    const parent = previewHref(entry.parent as PublicRouteId, locale);
    return parent ? `${parent}#${entry.fragment}` : null;
  }
  if (route === 'home') return `/${locale.segment}/${hash}`;
  if (route === 'lucy') return `/${locale.segment}/lucy-studio${hash}`;
  return entry.legacy ? `/${locale.segment}${entry.legacy}${hash}` : null;
};
