import type { SolutionSlug } from '../content';

export type PublicFamily = 'home' | 'engage' | 'lucy' | 'messaging' | 'solutions' | 'experience' | 'resources' | 'company';
export type ExistingView = 'home' | 'engage' | 'developers' | 'company' | 'contact' | 'infrastructure';
export type OverviewView = 'lucy' | 'solutions' | 'experience' | 'resources';
type View = ExistingView | { overview: OverviewView } | { solution: SolutionSlug };
type PublicRoute = {
  readonly family: PublicFamily;
  readonly path: `/${string}`;
} & (
  | { readonly status: 'page'; readonly view: View; readonly legacy?: `/${string}` }
  | { readonly status: 'section'; readonly parent: string; readonly fragment: string }
  | { readonly status: 'reserved'; readonly gate: number }
);

const page = (family: PublicFamily, path: PublicRoute['path'], view: View, legacy?: `/${string}`) =>
  ({ family, path, status: 'page', view, legacy }) as const;
const section = (family: PublicFamily, path: PublicRoute['path'], parent: string, fragment: string) =>
  ({ family, path, status: 'section', parent, fragment }) as const;
const reserved = (family: PublicFamily, path: PublicRoute['path'], gate: number) =>
  ({ family, path, status: 'reserved', gate }) as const;

/** Stable content IDs from the master plan. Reserved routes gain a view only after their content gate. */
export const PUBLIC_CONTENT = {
  home: page('home', '/', 'home', '/'),
  engage: page('engage', '/products/', 'engage', '/engage'),
  email: section('engage', '/products/email', 'engage', 'email'),
  whatsapp: reserved('engage', '/products/whatsapp', 7),
  sms: reserved('engage', '/products/sms', 7),
  webPush: reserved('engage', '/products/web-push', 7),
  onSiteMarketing: reserved('engage', '/products/on-site-marketing', 7),
  smartPopups: reserved('engage', '/products/smart-popups', 7),
  spinToWin: reserved('engage', '/products/spin-to-win', 7),
  recommendations: reserved('engage', '/products/recommendations', 7),
  aiSearch: reserved('engage', '/products/ai-search', 7),
  socialProof: reserved('engage', '/products/social-proof', 7),
  personalization: reserved('engage', '/products/personalization', 7),
  journeys: section('engage', '/products/customer-journeys', 'engage', 'journeys'),
  behavioralTriggers: reserved('engage', '/products/behavioral-triggers', 7),
  campaignAutomation: reserved('engage', '/products/campaign-automation', 7),
  abTesting: reserved('engage', '/products/ab-testing', 7),
  customerIntelligence: section('engage', '/products/customer-intelligence', 'engage', 'profiles'),
  segmentation: section('engage', '/products/segmentation', 'engage', 'segments'),
  customerProfiles: section('engage', '/products/customer-profiles', 'engage', 'profiles'),
  analytics: reserved('engage', '/products/analytics', 7),
  revenueAttribution: reserved('engage', '/products/revenue-attribution', 7),
  lucy: page('lucy', '/lucy-studio/', { overview: 'lucy' }),
  lucyEmail: reserved('lucy', '/lucy-studio/email-designer', 6),
  lucyImage: reserved('lucy', '/lucy-studio/image-generator', 6),
  lucyVideo: reserved('lucy', '/lucy-studio/video-generator', 6),
  lucySocialContent: reserved('lucy', '/lucy-studio/social-content', 6),
  lucyReels: reserved('lucy', '/lucy-studio/reels', 6),
  lucySocialManagement: reserved('lucy', '/lucy-studio/social-management', 6),
  lucyInbox: reserved('lucy', '/lucy-studio/inbox', 6),
  lucyAnalytics: reserved('lucy', '/lucy-studio/analytics', 6),
  messaging: page('messaging', '/messaging/', 'infrastructure', '/infrastructure'),
  wholesale: page('messaging', '/messaging/wholesale-a2p', { solution: 'wholesale' }, '/solutions/wholesale'),
  enterpriseSms: reserved('messaging', '/messaging/enterprise-sms', 10),
  otpVerification: reserved('messaging', '/messaging/otp-verification', 10),
  transactionalSms: reserved('messaging', '/messaging/transactional-sms', 10),
  connectivity: reserved('messaging', '/messaging/connectivity', 10),
  routing: reserved('messaging', '/messaging/routing', 10),
  deliveryAnalytics: reserved('messaging', '/messaging/delivery-analytics', 10),
  partners: reserved('messaging', '/messaging/partners', 10),
  messagingDevelopers: reserved('messaging', '/messaging/developers', 10),
  solutions: page('solutions', '/solutions/', { overview: 'solutions' }),
  industryTemplate: reserved('solutions', '/solutions/industries/:slug', 9),
  goalTemplate: reserved('solutions', '/solutions/goals/:slug', 9),
  ecommerce: reserved('solutions', '/solutions/industries/e-commerce', 9),
  fashion: reserved('solutions', '/solutions/industries/fashion', 9),
  beauty: reserved('solutions', '/solutions/industries/beauty-cosmetics', 9),
  retail: reserved('solutions', '/solutions/industries/retail', 9),
  electronics: reserved('solutions', '/solutions/industries/electronics', 9),
  homeLiving: reserved('solutions', '/solutions/industries/home-living', 9),
  hospitality: reserved('solutions', '/solutions/industries/travel-hospitality', 9),
  engagement: page('solutions', '/solutions/goals/customer-engagement', { solution: 'engagement' }, '/solutions/engagement'),
  automation: page('solutions', '/solutions/goals/automation', { solution: 'automation' }, '/solutions/automation'),
  enterprise: page('solutions', '/solutions/goals/enterprise-controls', { solution: 'enterprise' }, '/solutions/enterprise'),
  acquisition: reserved('solutions', '/solutions/goals/acquisition', 9),
  conversion: reserved('solutions', '/solutions/goals/conversion', 9),
  cartRecovery: reserved('solutions', '/solutions/goals/cart-recovery', 9),
  retention: reserved('solutions', '/solutions/goals/retention', 9),
  loyalty: reserved('solutions', '/solutions/goals/loyalty', 9),
  socialGrowth: reserved('solutions', '/solutions/goals/social-media-growth', 9),
  experience: page('experience', '/experience/', { overview: 'experience' }),
  experienceTemplate: reserved('experience', '/experience/:tool', 8),
  experienceEmail: reserved('experience', '/experience/email', 8),
  experienceImage: reserved('experience', '/experience/image', 8),
  experienceVideo: reserved('experience', '/experience/video', 8),
  experienceSocial: reserved('experience', '/experience/social-post', 8),
  experiencePopup: reserved('experience', '/experience/pop-up', 8),
  experienceJourney: reserved('experience', '/experience/journey', 8),
  campaignTransformer: reserved('experience', '/experience/campaign-transformer', 8),
  livingStorefront: reserved('experience', '/experience/living-storefront', 8),
  journeyTimeMachine: reserved('experience', '/experience/journey-time-machine', 8),
  experienceInbox: reserved('experience', '/experience/social-inbox', 8),
  experienceIntelligence: reserved('experience', '/experience/customer-intelligence', 8),
  resources: page('resources', '/resources/', { overview: 'resources' }),
  templates: reserved('resources', '/resources/templates', 11),
  guides: reserved('resources', '/resources/guides', 11),
  updates: reserved('resources', '/resources/updates', 11),
  customerStories: reserved('resources', '/resources/customer-stories', 11),
  integrations: section('resources', '/integrations', 'developers', 'integrations'),
  trust: reserved('company', '/trust', 11),
  company: page('company', '/company/about', 'company', '/company'),
  contact: page('company', '/contact', 'contact', '/contact'),
  privacy: reserved('company', '/privacy', 11),
  terms: reserved('company', '/terms', 11),
  cookies: reserved('company', '/cookies', 11),
  developers: page('resources', '/developers', 'developers', '/developers'),
} as const satisfies Record<string, PublicRoute>;

export type PublicRouteId = keyof typeof PUBLIC_CONTENT;
type PageEntry = Extract<PublicRoute, { status: 'page' }>;
export const ROUTES = Object.entries(PUBLIC_CONTENT) as [PublicRouteId, PublicRoute][];
export const PAGES = ROUTES.filter((entry): entry is [PublicRouteId, PageEntry] => entry[1].status === 'page');

export function normalizedPublicPath(path: string): string {
  return path.replace(/\/+$/, '') || '/';
}

export function findPublicRoute(path: string) {
  const key = normalizedPublicPath(path).toLowerCase();
  return ROUTES.find(([, entry]) => normalizedPublicPath(entry.path) === key);
}

export function findLegacyPage(path: string) {
  const key = normalizedPublicPath(path).toLowerCase();
  return PAGES.find(([, entry]) => entry.legacy === key);
}
