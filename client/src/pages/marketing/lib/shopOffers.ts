/**
 * Which offers belong on the counter for the shop selected in this browser.
 */

import type { ContentItem } from '@/lib/marketingApi';
import { readStudioSheet } from './offerSheetForm';
import type { TenantContentSetup } from './tenantContentSetup';

export type OfferStage = 'progress' | 'review' | 'approved' | 'scheduled' | 'live';

export interface ShopOfferRow {
  offer: ContentItem;
  /** The Instagram post when present (primary still for the card). */
  child: ContentItem | null;
  /** The email child when present (Studio or Unlayer) — kept even if Instagram exists. */
  emailChild: ContentItem | null;
  product: string;
  price: string;
  /** The campaign this offer is named under, when it has one. */
  campaignId: string | null;
  campaignName: string | null;
  step: 'Draft' | 'Writing' | 'Picture' | 'Ready for review' | 'In review' | 'Approved' | 'Scheduled' | 'Live';
  stage: OfferStage;
}

/** The offer list's status view (what the Pipeline board used to show). */
export const OFFER_FILTERS: Array<{ id: 'all' | OfferStage; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'progress', label: 'In progress' },
  { id: 'review', label: 'In review' },
  { id: 'approved', label: 'Approved' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'live', label: 'Live' },
];

export function parseOfferFilter(value: string | null): 'all' | OfferStage {
  return OFFER_FILTERS.some((f) => f.id === value) ? (value as 'all' | OfferStage) : 'all';
}

/**
 * Read `truth_id` from a brief. Empty when the label is absent.
 */
function truthIdFromBrief(brief: string | null | undefined): string {
  for (const rawLine of (brief ?? '').split('\n')) {
    const line = rawLine.trim();
    const splitAt = line.indexOf(':');
    if (splitAt <= 0) continue;
    const key = line.slice(0, splitAt).trim().toLowerCase();
    if (key === 'truth_id') return line.slice(splitAt + 1).trim();
  }
  return '';
}

/**
 * True when the offer names a product on this shop's truth list,
 * or its truth id starts with this shop. A brief with neither stays on Messign.
 */
export function offerMatchesShop(brief: string | null | undefined, setup: TenantContentSetup): boolean {
  const sheet = readStudioSheet(brief);
  if (sheet.product) {
    return setup.productTruth.some((row) => row.name === sheet.product);
  }
  const truthId = truthIdFromBrief(brief);
  if (truthId.startsWith(`${setup.orgKey}:`)) return true;
  return !truthId && setup.orgKey === 'messign';
}

/**
 * Where the offer sits, read from its post or email (the offer row itself stays a draft).
 * Status channels prefer Instagram when both exist; email with compiled HTML counts as picture-ready.
 */
export function offerStep(
  offer: ContentItem,
  child: ContentItem | null,
  emailChild: ContentItem | null = null,
): Pick<ShopOfferRow, 'step' | 'stage'> {
  const statusSource = child ?? emailChild ?? offer;
  const status = (statusSource.status || offer.status || '').toLowerCase();
  if (status === 'in_review') return { step: 'In review', stage: 'review' };
  if (status === 'approved' || status === 'ready') return { step: 'Approved', stage: 'approved' };
  if (status === 'scheduled') return { step: 'Scheduled', stage: 'scheduled' };
  if (status === 'published') return { step: 'Live', stage: 'live' };

  const emailReady = Boolean(emailChild?.body_html?.trim());
  const isEmailOnly = !child && Boolean(emailChild);
  const hasBody = Boolean(child?.body?.trim() || emailChild?.body?.trim() || emailReady);
  const hasImage = Boolean(child?.image_url?.trim() || offer.image_url?.trim()) || emailReady || isEmailOnly;
  if (hasBody && hasImage) return { step: 'Ready for review', stage: 'progress' };
  if (hasBody) return { step: 'Picture', stage: 'progress' };
  if (child || emailChild) return { step: 'Writing', stage: 'progress' };
  return { step: 'Draft', stage: 'progress' };
}

/**
 * Offers for this shop, newest first, with Instagram + email children when present.
 */
export function shopOfferRows(items: readonly ContentItem[], setup: TenantContentSetup): ShopOfferRow[] {
  const offers = items.filter((item) => (item.content_type ?? '') === 'offer' && offerMatchesShop(item.user_brief, setup));
  return offers
    .map((offer) => {
      const children = items.filter((item) => item.parent_content_id === offer.id);
      const igChild = children.find((item) => (item.channel ?? '').toLowerCase() === 'instagram') ?? null;
      const emailChild = children.find((item) => (item.channel ?? '').toLowerCase() === 'email') ?? null;
      const child = igChild ?? emailChild;
      const sheet = readStudioSheet(offer.user_brief);
      return {
        offer,
        child,
        emailChild,
        product: sheet.product || offer.title,
        price: sheet.price,
        campaignId: offer.campaign_id ?? null,
        campaignName: offer.campaign_name ?? null,
        ...offerStep(offer, igChild, emailChild),
      };
    })
    .sort((a, b) => (b.offer.created_at || '').localeCompare(a.offer.created_at || ''));
}

/**
 * Standalone Studio / email drafts that are not under an offer (or orphaned), newest first.
 * Used so compiled emails stay visible on the Lucy home counter.
 */
export function studioEmailRows(items: readonly ContentItem[]): ContentItem[] {
  const offerIds = new Set(
    items.filter((item) => (item.content_type ?? '') === 'offer').map((item) => item.id),
  );
  return items
    .filter((item) => {
      if ((item.channel ?? '').toLowerCase() !== 'email') return false;
      const design = item.body_design;
      const isStudio = Boolean(
        design && typeof design === 'object' && design.generatorSource === 'ai-email-studio',
      );
      if (!isStudio && !item.body_html?.trim()) return false;
      const parent = item.parent_content_id;
      if (!parent) return true;
      return !offerIds.has(parent);
    })
    .sort((a, b) => (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || ''));
}
