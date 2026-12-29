/**
 * Phase 8F trigger engine — purely client-side evaluation of a campaign's `trigger` (the same shape the
 * server validates in `popupCampaigns.ts`'s `parsePopupTrigger`). This module owns only the question "is
 * it time to mount this already-eligible, already-fetched campaign yet?" — eligibility itself (schedule,
 * status, and later 8G's audience/frequency rules) stays server-side in `popupPublic.ts`.
 *
 * Split matches phase8-popups-plan.md's own trigger-engine design:
 *  - `page_load` and `manual` are handled directly by popup.ts (mount immediately / never auto-mount).
 *  - Everything else here is a `Watcher`: register listeners/timers, call `fire()` at most once when the
 *    condition is met, and return a `cancel()` that undoes all of it (called if the campaign dismisses,
 *    the page unloads, or `refresh()` runs again before the trigger ever fired).
 *
 * `product_viewed` / `cart_add` / `checkout_started` are NOT new SDK auto-instrumentation — they listen
 * for the exact same named `Messign('track', eventName, ...)` call as `custom_event`, just with the name
 * fixed to the trigger's own name (mirrors `FIXED_TRIGGER_EVENT_NAMES` in server/popupCampaigns.ts). A
 * tenant's own site must still call `Messign('track', 'cart_add', ...)` itself — nothing here invents an
 * event the SDK can collect on its own.
 */

export interface PopupTriggerWire {
  type: string;
  [key: string]: unknown;
}

/** What a trigger watcher needs from the host runtime — deliberately narrow (no network, no storage
 * access beyond what's given), so this module stays easy to unit test with a fake. */
export interface TriggerHost {
  /** Subscribes to every `Messign('track', name, ...)` call with this exact event name. Returns an
   * unsubscribe function. Must keep working across this page's lifetime (not just until the next
   * `refresh()`), since the condition may depend on something several named events apart. */
  onTrackEvent(name: string, cb: () => void): () => void;
  /** Number of pages visited this session, bumped by the host once per `Messign('page', ...)` call (the
   * same call sites that already auto-fire `page_view`) — see runtime.ts. Always >= 1 once called. */
  pageCount(): number;
  /** Whether a previously-issued visitor token already exists for this browser — the closest signal the
   * SDK can give for "has this visitor been seen before" without a new server round-trip in this phase. */
  visitorTokenPresent(): boolean;
  /** `location.href` at the moment the trigger is being evaluated (read fresh, not cached, for SPA
   * route-change correctness). */
  currentUrl(): string;
  /** Whether a named event has already fired this session (sessionStorage-backed, survives a full page
   * navigation — needed for `cart_abandonment`, which must remember `cart_add` after the visitor leaves
   * the product page for checkout). */
  wasEventSeen(name: string): boolean;
}

export interface Watcher {
  /** Registers listeners/timers; calls `fire()` at most once. Returns a cleanup function. */
  start(fire: () => void): () => void;
}

const MS = 1000;

/** `delay`: fires once, `afterSeconds` after `start()` is called. */
function delayWatcher(afterSeconds: number): Watcher {
  return {
    start(fire) {
      const id = setTimeout(fire, afterSeconds * MS);
      return () => clearTimeout(id);
    },
  };
}

/** `inactivity` / the idle half of `cart_abandonment`: fires once no qualifying activity has occurred for
 * `afterSeconds`. Resets on mouse movement, key presses, scrolling and touch — the same signal set a
 * typical "are you still there" idle timer uses. */
function inactivityWatcher(afterSeconds: number): Watcher {
  return {
    start(fire) {
      let id = setTimeout(fire, afterSeconds * MS);
      const reset = () => {
        clearTimeout(id);
        id = setTimeout(fire, afterSeconds * MS);
      };
      const events: Array<keyof DocumentEventMap> = ['mousemove', 'keydown', 'scroll', 'touchstart'];
      for (const name of events) document.addEventListener(name, reset, { passive: true });
      return () => {
        clearTimeout(id);
        for (const name of events) document.removeEventListener(name, reset);
      };
    },
  };
}

/** `scroll_percentage`: fires once the page has been scrolled down at least `percent`% of its scrollable
 * height. Uses `document.documentElement`/`body` the same way most scroll-depth trackers do — no layout
 * library dependency. */
function scrollPercentageWatcher(percent: number): Watcher {
  return {
    start(fire) {
      const check = () => {
        const doc = document.documentElement;
        const scrollable = doc.scrollHeight - doc.clientHeight;
        const scrolled = scrollable <= 0 ? 100 : ((window.scrollY || doc.scrollTop) / scrollable) * 100;
        if (scrolled >= percent) fire();
      };
      document.addEventListener('scroll', check, { passive: true });
      check();
      return () => document.removeEventListener('scroll', check);
    },
  };
}

/** `exit_intent`: fires when the mouse leaves toward the top of the viewport (the usual "heading for the
 * tab bar / back button" signal) — `clientY <= 0` on a `mouseout` with no `relatedTarget` inside the
 * document, the same heuristic most exit-intent scripts use. Desktop-only by nature (no mouse on touch). */
function exitIntentWatcher(): Watcher {
  return {
    start(fire) {
      const onMouseOut = (e: MouseEvent) => {
        if (e.clientY <= 0 && !e.relatedTarget) fire();
      };
      document.addEventListener('mouseout', onMouseOut);
      return () => document.removeEventListener('mouseout', onMouseOut);
    },
  };
}

/** `page_count`: fires immediately if the session has already reached `minPages`; otherwise never fires
 * on this page (a later full navigation re-runs `initPopups`, which re-evaluates it fresh). */
function pageCountWatcher(minPages: number, host: TriggerHost): Watcher {
  return {
    start(fire) {
      if (host.pageCount() >= minPages) fire();
      return () => {};
    },
  };
}

/** `returning_visitor`: fires immediately if the browser already holds a visitor token, never otherwise on this page.
 * The server serves such a campaign only to a visitor of an earlier day. */
function returningVisitorWatcher(host: TriggerHost): Watcher {
  return {
    start(fire) {
      if (host.visitorTokenPresent()) fire();
      return () => {};
    },
  };
}

/** `*` matches any run of characters, everything else is literal: the same as the server's `pushAudience.ts#globMatches`,
 * and like there not a `RegExp`, which takes seconds on a few `*`s and a long address. */
function globMatches(pattern: string, value: string): boolean {
  const pieces = pattern.split('*');
  const first = pieces.shift()!;
  if (pieces.length === 0) return value === pattern;
  const last = pieces.pop()!;
  if (!value.startsWith(first)) return false;
  let from = first.length;
  for (const piece of pieces) {
    const at = value.indexOf(piece, from);
    if (at === -1) return false;
    from = at + piece.length;
  }
  return value.length - last.length >= from && value.endsWith(last);
}

/** `specific_url`: fires immediately if the current URL already matches `pattern`; otherwise never fires
 * on this page (an SPA route change re-triggers campaign evaluation via `refreshPopups`, which re-runs
 * this check against the new URL). */
function specificUrlWatcher(pattern: string, host: TriggerHost): Watcher {
  return {
    start(fire) {
      if (globMatches(pattern, host.currentUrl())) fire();
      return () => {};
    },
  };
}

/** `custom_event` and its fixed-name sugar (`product_viewed`/`cart_add`/`checkout_started`): fires the
 * first time `Messign('track', eventName, ...)` is called, for as long as this watcher stays active. */
function customEventWatcher(eventName: string, host: TriggerHost): Watcher {
  return {
    start(fire) {
      return host.onTrackEvent(eventName, fire);
    },
  };
}

/** `cart_abandonment`: fires after `inactivityMinutes` of inactivity, but only once `cart_add` has
 * already fired this session and `checkout_started` has not — checked both at start (covers the case
 * where `cart_add` fired on an earlier page, via `wasEventSeen`) and live (covers `cart_add`/
 * `checkout_started` firing while this watcher is already running). */
function cartAbandonmentWatcher(inactivityMinutes: number, host: TriggerHost): Watcher {
  return {
    start(fire) {
      let cartAdded = host.wasEventSeen('cart_add');
      let checkedOut = host.wasEventSeen('checkout_started');
      const idle = inactivityWatcher(inactivityMinutes * 60);
      const maybeFire = () => {
        if (cartAdded && !checkedOut) fire();
      };
      const stopIdle = idle.start(maybeFire);
      const unsubAdd = host.onTrackEvent('cart_add', () => { cartAdded = true; });
      const unsubCheckout = host.onTrackEvent('checkout_started', () => { checkedOut = true; });
      return () => {
        stopIdle();
        unsubAdd();
        unsubCheckout();
      };
    },
  };
}

/** Trigger types `popup.ts` mounts on its own, without this module: `page_load` always, `manual` never
 * (only an explicit host-side API call would show it, which is out of this phase's scope). */
export const AUTO_TRIGGER_TYPES = new Set(['page_load']);
export const NEVER_AUTO_TRIGGER_TYPES = new Set(['manual']);

/** Builds the watcher for every other trigger type, or `null` if the wire shape is invalid for its own
 * `type` (missing/invalid param) — callers should treat `null` the same as a fetch validation failure
 * (skip the campaign, `host.debug(...)`), since the server never emits a trigger `popupCampaigns.ts`
 * itself would not have accepted. */
export function createTriggerWatcher(trigger: PopupTriggerWire, host: TriggerHost): Watcher | null {
  const num = (key: string): number | null => (typeof trigger[key] === 'number' ? (trigger[key] as number) : null);
  const str = (key: string): string | null => (typeof trigger[key] === 'string' ? (trigger[key] as string) : null);

  switch (trigger.type) {
    case 'delay': {
      const v = num('afterSeconds');
      return v === null ? null : delayWatcher(v);
    }
    case 'inactivity': {
      const v = num('afterSeconds');
      return v === null ? null : inactivityWatcher(v);
    }
    case 'scroll_percentage': {
      const v = num('percent');
      return v === null ? null : scrollPercentageWatcher(v);
    }
    case 'exit_intent':
      return exitIntentWatcher();
    case 'page_count': {
      const v = num('minPages');
      return v === null ? null : pageCountWatcher(v, host);
    }
    case 'returning_visitor':
      return returningVisitorWatcher(host);
    case 'specific_url': {
      const v = str('pattern');
      return v === null ? null : specificUrlWatcher(v, host);
    }
    case 'custom_event': {
      const v = str('eventName');
      return v === null ? null : customEventWatcher(v, host);
    }
    case 'product_viewed':
      return customEventWatcher('product_viewed', host);
    case 'cart_add':
      return customEventWatcher('cart_add', host);
    case 'checkout_started':
      return customEventWatcher('checkout_started', host);
    case 'cart_abandonment': {
      const v = num('inactivityMinutes');
      return v === null ? null : cartAbandonmentWatcher(v, host);
    }
    default:
      return null;
  }
}
