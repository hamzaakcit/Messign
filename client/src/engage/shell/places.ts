import { BarChart2, Palette, Send, Settings2, Sparkles, Users, type LucideIcon } from 'lucide-react';
import type { Tab } from '../engageWorkspace';

/** The six places of the new frame (ADR-062) and which of the engage sections each one holds. */
export type PageId = 'lucy' | 'campaigns' | 'customers' | 'results' | 'brand' | 'settings';

/** `behind` is a page that a button opens: it is not in the switch and has a way back instead. */
/** `quiet` has an address, but no place in the switch. */
export interface View { tab: Tab; label: string; text?: string; adminOnly?: boolean; behind?: Tab; quiet?: boolean }
export interface PlacePage { id: PageId; label: string; icon: LucideIcon; text: string; views: View[] }

export const PAGES: readonly PlacePage[] = [
  {
    id: 'lucy', label: 'Lucy', icon: Sparkles, text: '',
    views: [
      { tab: 'lucy', label: 'Home' },
      { tab: 'lucy-messages', label: 'Write with Lucy', adminOnly: true, behind: 'lucy', text: 'One message for email, SMS and WhatsApp. Lucy writes a draft for each, you change it and copy it. Nothing is sent from here.' },
    ],
  },
  {
    id: 'campaigns', label: 'Campaigns', icon: Send, text: 'Everything you make, and how it is doing.',
    // One list of everything (LW-11). The screens of one kind each are behind it until they have their new design.
    views: [
      { tab: 'campaigns', label: 'Campaigns' },
      { tab: 'journeys', label: 'Automatic messages', behind: 'campaigns', text: 'They go out by themselves, for example when somebody leaves a cart.' },
      { tab: 'site-popups', label: 'Pop-ups and notifications', adminOnly: true, behind: 'campaigns', text: 'What visitors see on your website, and what reaches them in their browser.' },
      { tab: 'templates', label: 'Email designs', behind: 'campaigns', text: 'The designs your emails are made from.' },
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
    id: 'settings', label: 'Settings', icon: Settings2, text: 'What I am connected to, and the rules I follow.',
    views: [
      { tab: 'settings', label: 'Settings' },
      { tab: 'account', label: 'You', quiet: true },
      { tab: 'settings-rules', label: 'More settings', adminOnly: true, behind: 'settings', text: 'The sender name, prices, the time zone, and what your Messign contact sets up with you.' },
      { tab: 'site-setup', label: 'Your website', adminOnly: true, behind: 'settings', text: 'The address, the code for your pages, and what visitors are asked.' },
    ],
  },
];

export const pageOf = (tab: Tab): PlacePage | null => PAGES.find((p) => p.views.some((v) => v.tab === tab)) ?? null;
/** The parts in the switch of a page. */
export const viewsFor = (page: PlacePage, isAdmin: boolean): View[] => page.views.filter((v) => !v.behind && !v.quiet && (isAdmin || !v.adminOnly));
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
