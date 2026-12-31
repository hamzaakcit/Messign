import { BarChart2, Palette, Send, Settings2, Sparkles, Users, type LucideIcon } from 'lucide-react';
import type { Tab } from '../engageWorkspace';

/** The six places of the new frame (ADR-062) and which of the engage sections each one holds. */
export type PageId = 'lucy' | 'campaigns' | 'customers' | 'results' | 'brand' | 'settings';

/** `behind` is a page that a button opens: it is not in the switch and has a way back instead. */
export interface View { tab: Tab; label: string; adminOnly?: boolean; behind?: Tab }
export interface PlacePage { id: PageId; label: string; icon: LucideIcon; text: string; views: View[] }

export const PAGES: readonly PlacePage[] = [
  {
    id: 'lucy', label: 'Lucy', icon: Sparkles, text: '',
    views: [{ tab: 'lucy', label: 'Home' }, { tab: 'lucy-messages', label: 'Write with Lucy', adminOnly: true, behind: 'lucy' }],
  },
  {
    id: 'campaigns', label: 'Campaigns', icon: Send, text: 'Everything you make, and how it is doing.',
    views: [
      { tab: 'campaigns', label: 'Emails' },
      { tab: 'journeys', label: 'Automatic messages' },
      { tab: 'site-popups', label: 'Pop-ups and notifications', adminOnly: true },
      { tab: 'templates', label: 'Email designs' },
    ],
  },
  {
    id: 'customers', label: 'Customers', icon: Users, text: 'Everyone you can write to, and what they agreed to.',
    views: [{ tab: 'customers', label: 'People' }, { tab: 'segments', label: 'Groups' }, { tab: 'customers-add', label: 'Add your customers', adminOnly: true, behind: 'customers' }],
  },
  {
    id: 'results', label: 'Results', icon: BarChart2, text: 'What happens on your website.',
    views: [{ tab: 'site-results', label: 'Website', adminOnly: true }],
  },
  {
    id: 'brand', label: 'Brand', icon: Palette, text: 'New pop-ups and notifications start with this look.',
    views: [{ tab: 'brand', label: 'Look', adminOnly: true }],
  },
  {
    id: 'settings', label: 'Settings', icon: Settings2, text: 'What Messign is connected to, and the rules it follows.',
    views: [
      { tab: 'settings', label: 'Sending', adminOnly: true },
      { tab: 'site-setup', label: 'Your website', adminOnly: true },
      { tab: 'account', label: 'You' },
    ],
  },
];

export const pageOf = (tab: Tab): PlacePage | null => PAGES.find((p) => p.views.some((v) => v.tab === tab)) ?? null;
/** The parts in the switch of a page. */
export const viewsFor = (page: PlacePage, isAdmin: boolean): View[] => page.views.filter((v) => !v.behind && (isAdmin || !v.adminOnly));
/** Where the menu item leads: the first part this person may see, or the page itself, which then says who can. */
export const firstTab = (page: PlacePage, isAdmin: boolean): Tab => (viewsFor(page, isAdmin)[0] ?? page.views[0]!).tab;

/** Every place has an address, so Back, reload and a copied link work. It is still the one page `/marketing`. */
export const hrefOf = (tab: Tab): string => (tab === 'lucy' ? '/marketing' : `/marketing?section=${tab}`);

/** Parameters that only the offers list of Messign's own workspace uses. An old link with one of them opens that list. */
const OFFER_PARAMS = ['contentId', 'status', 'campaign', 'panel'] as const;

/** The place an address asks for, or null when it names none. */
export function tabInAddress(search: string, hasOffers: boolean): Tab | null {
  const params = new URLSearchParams(search);
  const asked = params.get('section');
  const known = PAGES.flatMap((p) => p.views).find((v) => v.tab === asked);
  if (known) return known.tab;
  if (hasOffers && (asked === 'offers' || OFFER_PARAMS.some((name) => params.has(name)))) return 'offers';
  return null;
}
