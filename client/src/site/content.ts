/**
 * Public-site navigation and page structure. Words are not here: each link's label and detail, and each solution's copy,
 * live in the locale catalogs (./i18n/messages/en). This file holds only the structure: which links exist, where they point
 * (site paths, localised at render time), and which solution pages exist.
 *
 * Every visible sentence the site makes is a claim. Keep each one to what the product does today and what the repository
 * verifies. The source of truth is docs/public-site/customer-decision-architecture.md (section 5) and
 * docs/public-site/product-truth-matrix.md.
 */

export interface SiteMenuLink {
  /** Key into the chrome catalog: chrome.menus[menu].links[key]. */
  readonly key: string;
  /** A site path, in its unprefixed form. It is localised at render time. */
  readonly href: string;
}

export interface SiteMenu {
  readonly id: 'products' | 'developers' | 'company';
  readonly links: readonly SiteMenuLink[];
}

/** Primary navigation. Header, mobile menu and footer all read from this list. */
export const SITE_MENUS: readonly SiteMenu[] = [
  {
    id: 'products',
    links: [
      { key: 'engage', href: '/engage' },
      { key: 'email', href: '/engage#email' },
      { key: 'journeys', href: '/engage#journeys' },
      { key: 'profiles', href: '/engage#profiles' },
    ],
  },
  {
    id: 'developers',
    links: [
      { key: 'api', href: '/developers#api' },
      { key: 'integrations', href: '/developers#integrations' },
    ],
  },
  {
    id: 'company',
    links: [
      { key: 'about', href: '/company' },
      { key: 'login', href: '/login' },
    ],
  },
];

export const SOLUTION_SLUGS = ['engagement', 'automation', 'enterprise', 'wholesale'] as const;

export type SolutionSlug = (typeof SOLUTION_SLUGS)[number];

export interface SolutionRelatedLink {
  /** Key into solutions.pages[slug].related. */
  readonly key: string;
  readonly href: string;
}

/** Related links per solution page. The solution pages are reachable by address but are not in the primary navigation. */
export const SOLUTION_RELATED: Record<SolutionSlug, readonly SolutionRelatedLink[]> = {
  engagement: [
    { key: 'engage', href: '/engage' },
    { key: 'developers', href: '/developers' },
  ],
  automation: [
    { key: 'journeys', href: '/engage#journeys' },
    { key: 'approval', href: '/engage#approval' },
  ],
  enterprise: [
    { key: 'decisions', href: '/engage#send-decisions' },
    { key: 'developers', href: '/developers' },
  ],
  wholesale: [{ key: 'engage', href: '/engage' }],
};

export function isSolutionSlug(value: string | undefined): value is SolutionSlug {
  return SOLUTION_SLUGS.some((slug) => slug === value);
}
