/** The sample visit of the On-site example. The names are what this sample store calls its events. */
export const shopPages = ['home', 'product', 'cart', 'ordered'] as const;
export type ShopPage = typeof shopPages[number];

export const shopEvents: Record<ShopPage, string> = {
  home: 'page_view', product: 'product_view', cart: 'add_to_cart', ordered: 'order_completed',
};

/** What the visitor answered. Until there is an answer nothing is recorded, exactly as after a no. */
export type Consent = 'none' | 'all' | 'essential';

/** One thing the visitor did, and whether their answer at that moment let it be recorded. */
export type VisitEvent = { page: ShopPage; recorded: boolean };

export const visitEvent = (page: ShopPage, consent: Consent): VisitEvent => ({ page, recorded: consent === 'all' });

/** Three of the nine formats the pop-up editor offers. */
export const popupFormats = ['modal', 'slide', 'bar'] as const;
export type PopupFormat = typeof popupFormats[number];
export const popupParts = ['image', 'coupon', 'consent'] as const;
export type PopupPart = typeof popupParts[number];

/** What the visitor can change about the pop-up. */
export type PopupDraft = { format: PopupFormat; parts: readonly PopupPart[]; headline: string };
export const firstPopup = { format: 'modal', parts: ['image', 'coupon'] } as const satisfies Omit<PopupDraft, 'headline'>;
