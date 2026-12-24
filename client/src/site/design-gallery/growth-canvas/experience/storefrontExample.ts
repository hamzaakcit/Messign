import type { Consent } from '../product/onSiteExample';

/** The sample store. Prices are invented, in each language's own currency. */
export const storeProducts = ['night', 'body', 'set'] as const;
export type StoreProduct = typeof storeProducts[number];

export type StorePlace = 'home' | StoreProduct | 'cart' | 'ordered';
/** Two of the pop-up templates in Messign, or none. */
export const storePopups = ['welcome', 'suggestion', 'none'] as const;
export type StorePopup = typeof storePopups[number];

/** One thing that happened in the store, and whether the visitor's answer at that moment let it be recorded. */
export type StoreEvent = { name: string; about?: StoreProduct | 'home' | 'cart' | 'popup'; visit: number; recorded: boolean };
export type StoreVisit = {
  consent: Consent; place: StorePlace; cart: readonly StoreProduct[];
  popup: StorePopup; popupOpen: boolean; popupSeen: boolean; visit: number; events: readonly StoreEvent[];
};

export type StoreAction =
  | { do: 'answer'; consent: 'all' | 'essential' } | { do: 'visit'; place: 'home' | StoreProduct | 'cart' }
  | { do: 'add'; product: StoreProduct } | { do: 'order' } | { do: 'return' }
  | { do: 'click' } | { do: 'dismiss' } | { do: 'choose'; popup: StorePopup } | { do: 'reset' };

/** What the pop-up points to: the first product to know, or one that goes with it. */
export const popupTarget: Record<Exclude<StorePopup, 'none'>, StoreProduct> = { welcome: 'night', suggestion: 'set' };

const start = (popup: StorePopup): StoreVisit => ({
  consent: 'none', place: 'home', cart: [], popup, popupOpen: false, popupSeen: false, visit: 1,
  events: [{ name: 'page_view', about: 'home', visit: 1, recorded: false }],
});
export const firstVisit = start('welcome');

const log = (state: StoreVisit, name: string, about?: StoreEvent['about']): StoreVisit =>
  ({ ...state, events: [...state.events, { name, about, visit: state.visit, recorded: state.consent === 'all' }] });

/** The visit so far. The store asks for consent first, then opens its pop-up; each opens once. */
export function visitStore(state: StoreVisit, action: StoreAction): StoreVisit {
  switch (action.do) {
    case 'answer': {
      const answered = { ...state, consent: action.consent };
      return state.popup === 'none' || state.popupSeen ? answered
        : log({ ...answered, popupOpen: true, popupSeen: true }, 'popup_impression', 'popup');
    }
    case 'visit': {
      const next = { ...state, place: action.place, popupOpen: false };
      return action.place === 'home' || action.place === 'cart' ? log(next, 'page_view', action.place) : log(next, 'product_view', action.place);
    }
    case 'add': return state.cart.includes(action.product) ? state : log({ ...state, cart: [...state.cart, action.product] }, 'add_to_cart', action.product);
    case 'order': return state.cart.length ? { ...log(state, 'order_completed'), place: 'ordered', cart: [] } : state;
    // The cart waits; the pop-up does not open twice.
    case 'return': return log({ ...state, place: 'home', popupOpen: false, visit: state.visit + 1 }, 'page_view', 'home');
    case 'click': return state.popup === 'none' ? state : visitStore(log(state, 'popup_click', 'popup'), { do: 'visit', place: popupTarget[state.popup] });
    case 'dismiss': return { ...log(state, 'popup_dismiss', 'popup'), popupOpen: false };
    case 'choose': return start(action.popup);
    case 'reset': return start(state.popup);
  }
}

/** Audiences as a web push campaign describes them. Without a recorded event there is no visitor to match. */
export const storeAudiences = ['returning', 'looked', 'left'] as const;
export type StoreAudience = typeof storeAudiences[number];
export function matchesAudience(id: StoreAudience, { events, visit }: StoreVisit): boolean {
  const recorded = events.filter((event) => event.recorded);
  const did = (name: string) => recorded.some((event) => event.name === name);
  if (id === 'returning') return visit > 1 && recorded.some((event) => event.visit < visit);
  return id === 'looked' ? did('product_view') : did('add_to_cart') && !did('order_completed');
}
