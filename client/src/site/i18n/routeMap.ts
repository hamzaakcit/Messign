/**
 * Every public page, with its original unprefixed address and its locale-aware English address. The test suite renders
 * both addresses and checks they show the same page. This table is the reference for the handoff document.
 */
export const PUBLIC_ROUTE_MAP = [
  { name: 'home', legacy: '/', localized: '/en/' },
  { name: 'engage', legacy: '/engage', localized: '/en/engage' },
  { name: 'developers', legacy: '/developers', localized: '/en/developers' },
  { name: 'company', legacy: '/company', localized: '/en/company' },
  { name: 'contact', legacy: '/contact', localized: '/en/contact' },
  { name: 'infrastructure', legacy: '/infrastructure', localized: '/en/infrastructure' },
  { name: 'solution-engagement', legacy: '/solutions/engagement', localized: '/en/solutions/engagement' },
  { name: 'solution-automation', legacy: '/solutions/automation', localized: '/en/solutions/automation' },
  { name: 'solution-enterprise', legacy: '/solutions/enterprise', localized: '/en/solutions/enterprise' },
  { name: 'solution-wholesale', legacy: '/solutions/wholesale', localized: '/en/solutions/wholesale' },
  { name: 'not-found', legacy: '/not-found', localized: '/en/not-found' },
] as const;

/** Pages that are real and that the sitemap lists. Contact, infrastructure and solutions are reachable but not listed (see the handoff). */
export const SITEMAP_CANONICAL_PATHS = ['/en/', '/en/engage', '/en/developers', '/en/company'] as const;
