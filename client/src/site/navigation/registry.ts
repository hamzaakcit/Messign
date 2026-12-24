import type { LocaleEntry } from '../i18n/locales';
import { PUBLIC_CONTENT, type PublicRouteId } from '../release/registry';
import { releasePath } from '../release/request';

export const NAVIGATION_ENABLED = import.meta.env?.MODE === 'sprint03';

type Item = {
  readonly id: string;
  readonly route?: PublicRouteId;
  readonly anchor?: string;
};
type Menu = {
  readonly overview?: PublicRouteId;
  readonly groups: readonly { readonly id: string; readonly items: readonly Item[] }[];
};

const item = <Id extends string>(id: Id, route?: PublicRouteId, anchor?: string) => ({ id, route, anchor });

/** Disclosure order and future taxonomy from §4. Route publication remains owned by Sprint 02's content registry. */
export const NAVIGATION = {
  products: {
    overview: 'engage',
    groups: [
      { id: 'communication', items: [item('email', 'email'), item('whatsapp', 'whatsapp'), item('sms', 'sms'), item('push', 'webPush')] },
      { id: 'onSite', items: [item('onSiteMarketing', 'onSiteMarketing'), item('popups', 'smartPopups'), item('spin', 'spinToWin'), item('recommendations', 'recommendations'),
        item('aiSearch', 'aiSearch'), item('socialProof', 'socialProof'), item('personalization', 'personalization')] },
      { id: 'automation', items: [item('journeys', 'journeys'), item('triggers', 'behavioralTriggers'),
        item('campaignAutomation', 'campaignAutomation'), item('abTesting', 'abTesting')] },
      { id: 'intelligence', items: [item('segmentation', 'segmentation'), item('profiles', 'customerProfiles'),
        item('analytics', 'analytics'), item('attribution', 'revenueAttribution')] },
    ],
  },
  lucy: {
    overview: 'lucy',
    groups: [
      { id: 'create', items: [item('brief', 'lucy', 'campaign-brief'), item('reviewCreative', 'lucy', 'creative-review'),
        item('aiEmail', 'lucyEmail'), item('aiImage', 'lucyImage'), item('aiVideo', 'lucyVideo'),
        item('socialContent', 'lucySocialContent'), item('reels', 'lucyReels'), item('copywriter')] },
      { id: 'publish', items: [item('instagram'), item('facebook'), item('calendar'), item('scheduling'), item('mediaLibrary')] },
      { id: 'engage', items: [item('inbox', 'lucyInbox'), item('directMessages'), item('comments'), item('autoReplies')] },
      { id: 'analyze', items: [item('socialAnalytics', 'lucyAnalytics'), item('audienceInsights'), item('contentPerformance')] },
    ],
  },
  messaging: {
    overview: 'messaging',
    groups: [
      { id: 'services', items: [item('wholesale', 'wholesale'), item('enterpriseSms', 'enterpriseSms'),
        item('otp', 'otpVerification'), item('transactional', 'transactionalSms')] },
      { id: 'infrastructure', items: [item('connectivity', 'connectivity'), item('routing', 'routing'), item('deliveryAnalytics', 'deliveryAnalytics')] },
      { id: 'partners', items: [item('operators'), item('aggregators'), item('becomePartner', 'partners')] },
      { id: 'developers', items: [item('smpp'), item('messagingApi', 'messagingDevelopers'), item('networkStatus')] },
    ],
  },
  solutions: {
    overview: 'solutions',
    groups: [
      { id: 'industries', items: [item('ecommerce', 'ecommerce'), item('fashion', 'fashion'), item('beauty', 'beauty'),
        item('retail', 'retail'), item('electronics', 'electronics'), item('homeLiving', 'homeLiving'), item('hospitality', 'hospitality')] },
      { id: 'goals', items: [item('engagement', 'engagement'), item('automationGoal', 'automation'), item('enterprise', 'enterprise'),
        item('acquisition', 'acquisition'), item('conversion', 'conversion'), item('cartRecovery', 'cartRecovery'),
        item('retention', 'retention'), item('loyalty', 'loyalty'), item('socialGrowth', 'socialGrowth')] },
    ],
  },
  resources: {
    overview: 'resources',
    groups: [
      { id: 'learn', items: [item('guides', 'guides'), item('templates', 'templates'), item('updates', 'updates'),
        item('helpCenter'), item('customerStories', 'customerStories')] },
      { id: 'build', items: [item('developerHub', 'developers'), item('integrations', 'integrations')] },
    ],
  },
  company: {
    groups: [
      { id: 'company', items: [item('about', 'company'), item('contact', 'contact'), item('partnerships'),
        item('trust', 'trust'), item('careers')] },
    ],
  },
} as const satisfies Record<string, Menu>;

export type MenuId = keyof typeof NAVIGATION;
type Group = (typeof NAVIGATION)[MenuId]['groups'][number];
export type GroupId = Group['id'];
export type ItemId = Group['items'][number]['id'];
export const NAVIGATION_ORDER = ['products', 'lucy', 'messaging', 'solutions', 'experience', 'resources', 'company'] as const;
export const LUCY_NAV_ANCHORS = ['campaign-brief', 'creative-review'] as const;

/** Build canonical destinations directly, bypassing the public section's compatibility redirect. */
export function navigationHref(route: PublicRouteId | undefined, locale: LocaleEntry, anchor?: string): string | null {
  if (!route) return null;
  const entry = PUBLIC_CONTENT[route];
  if (entry.status === 'reserved') return null;
  if (entry.status === 'page') return releasePath(entry.path, locale) + (anchor ? '#' + anchor : '');
  const parent = PUBLIC_CONTENT[entry.parent as PublicRouteId];
  return parent?.status === 'page' ? releasePath(parent.path, locale) + '#' + entry.fragment : null;
}

export function availableGroups(menu: MenuId, locale: LocaleEntry, resolve: typeof navigationHref = navigationHref) {
  return NAVIGATION[menu].groups.map(({ id, items }) => ({
    id,
    items: items.flatMap(({ id: key, route, anchor }) => {
      const href = resolve(route, locale, anchor);
      return href ? [{ id: key, href }] : [];
    }),
  })).filter(({ items }) => items.length > 0);
}

export function menuOverview(menu: MenuId, locale: LocaleEntry, resolve: typeof navigationHref = navigationHref) {
  const config: Menu = NAVIGATION[menu];
  return resolve(config.overview, locale);
}
