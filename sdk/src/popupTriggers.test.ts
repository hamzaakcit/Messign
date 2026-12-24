// @vitest-environment jsdom
import { AUTO_TRIGGER_TYPES, createTriggerWatcher, NEVER_AUTO_TRIGGER_TYPES, type TriggerHost } from './popupTriggers.js';

/**
 * Phase 8F trigger engine — unit coverage for every client-evaluated trigger type against the source
 * module directly (jsdom), same pattern popupPlacement.test.ts established for this package's pure-DOM
 * modules. popup.test.ts covers the real built-bundle integration for a couple of these end to end;
 * this file is the exhaustive per-type coverage.
 */

function fakeHost(overrides: Partial<TriggerHost> = {}): TriggerHost & { emit: (name: string) => void } {
  const subscribers = new Map<string, Set<() => void>>();
  return {
    onTrackEvent: (name, cb) => {
      let set = subscribers.get(name);
      if (!set) { set = new Set(); subscribers.set(name, set); }
      set.add(cb);
      return () => set!.delete(cb);
    },
    pageCount: () => 1,
    visitorTokenPresent: () => false,
    currentUrl: () => 'https://shop.example.com/',
    wasEventSeen: () => false,
    ...overrides,
    emit(name: string) {
      const set = subscribers.get(name);
      if (set) for (const cb of [...set]) cb();
    },
  };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('AUTO_TRIGGER_TYPES / NEVER_AUTO_TRIGGER_TYPES', () => {
  it('page_load auto-mounts, manual never auto-mounts', () => {
    expect(AUTO_TRIGGER_TYPES.has('page_load')).toBe(true);
    expect(NEVER_AUTO_TRIGGER_TYPES.has('manual')).toBe(true);
    expect(AUTO_TRIGGER_TYPES.has('manual')).toBe(false);
    expect(NEVER_AUTO_TRIGGER_TYPES.has('page_load')).toBe(false);
  });
});

describe('delay', () => {
  it('fires exactly once, after afterSeconds, not before', () => {
    const watcher = createTriggerWatcher({ type: 'delay', afterSeconds: 10 }, fakeHost())!;
    const fire = vi.fn();
    watcher.start(fire);
    vi.advanceTimersByTime(9999);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('cancel stops it from ever firing', () => {
    const watcher = createTriggerWatcher({ type: 'delay', afterSeconds: 5 }, fakeHost())!;
    const fire = vi.fn();
    const cancel = watcher.start(fire);
    cancel();
    vi.advanceTimersByTime(10_000);
    expect(fire).not.toHaveBeenCalled();
  });

  it('is null (invalid) when afterSeconds is missing or the wrong type', () => {
    expect(createTriggerWatcher({ type: 'delay' }, fakeHost())).toBeNull();
    expect(createTriggerWatcher({ type: 'delay', afterSeconds: '5' }, fakeHost())).toBeNull();
  });
});

describe('inactivity', () => {
  it('fires after afterSeconds of no activity', () => {
    const watcher = createTriggerWatcher({ type: 'inactivity', afterSeconds: 30 }, fakeHost())!;
    const fire = vi.fn();
    watcher.start(fire);
    vi.advanceTimersByTime(29_999);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('resets the timer on mouse movement', () => {
    const watcher = createTriggerWatcher({ type: 'inactivity', afterSeconds: 30 }, fakeHost())!;
    const fire = vi.fn();
    watcher.start(fire);
    vi.advanceTimersByTime(20_000);
    document.dispatchEvent(new Event('mousemove'));
    vi.advanceTimersByTime(20_000);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});

describe('scroll_percentage', () => {
  function setScroll(scrollTop: number, scrollHeight: number, clientHeight: number): void {
    Object.defineProperty(document.documentElement, 'scrollTop', { configurable: true, value: scrollTop });
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: scrollHeight });
    Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: clientHeight });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: scrollTop });
  }

  it('fires once scrolled past the threshold', () => {
    setScroll(0, 1000, 500);
    const watcher = createTriggerWatcher({ type: 'scroll_percentage', percent: 50 }, fakeHost())!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).not.toHaveBeenCalled();
    setScroll(300, 1000, 500);
    document.dispatchEvent(new Event('scroll'));
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('a page with no scrollable height counts as fully scrolled immediately', () => {
    setScroll(0, 500, 500);
    const watcher = createTriggerWatcher({ type: 'scroll_percentage', percent: 10 }, fakeHost())!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});

describe('exit_intent', () => {
  it('fires on a mouseout toward the top of the viewport with no related target', () => {
    const watcher = createTriggerWatcher({ type: 'exit_intent' }, fakeHost())!;
    const fire = vi.fn();
    watcher.start(fire);
    document.dispatchEvent(new MouseEvent('mouseout', { clientY: -5 }));
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('does not fire for an ordinary mouseout within the page', () => {
    const watcher = createTriggerWatcher({ type: 'exit_intent' }, fakeHost())!;
    const fire = vi.fn();
    watcher.start(fire);
    document.dispatchEvent(new MouseEvent('mouseout', { clientY: 400, relatedTarget: document.body }));
    expect(fire).not.toHaveBeenCalled();
  });
});

describe('page_count', () => {
  it('fires immediately if the session has already reached minPages', () => {
    const watcher = createTriggerWatcher({ type: 'page_count', minPages: 3 }, fakeHost({ pageCount: () => 3 }))!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('does not fire yet if below minPages', () => {
    const watcher = createTriggerWatcher({ type: 'page_count', minPages: 3 }, fakeHost({ pageCount: () => 2 }))!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).not.toHaveBeenCalled();
  });
});

describe('returning_visitor', () => {
  it('fires immediately when a visitor token already exists', () => {
    const watcher = createTriggerWatcher({ type: 'returning_visitor' }, fakeHost({ visitorTokenPresent: () => true }))!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('does not fire for a first-time visitor', () => {
    const watcher = createTriggerWatcher({ type: 'returning_visitor' }, fakeHost({ visitorTokenPresent: () => false }))!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).not.toHaveBeenCalled();
  });
});

describe('specific_url', () => {
  it('matches a glob pattern against the current URL', () => {
    const host = fakeHost({ currentUrl: () => 'https://shop.example.com/checkout/step-2' });
    const watcher = createTriggerWatcher({ type: 'specific_url', pattern: 'https://shop.example.com/checkout*' }, host)!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('does not match a different URL', () => {
    const host = fakeHost({ currentUrl: () => 'https://shop.example.com/products/widget' });
    const watcher = createTriggerWatcher({ type: 'specific_url', pattern: 'https://shop.example.com/checkout*' }, host)!;
    const fire = vi.fn();
    watcher.start(fire);
    expect(fire).not.toHaveBeenCalled();
  });
});

describe('specific_url with several *s', () => {
  it('answers at once on a long address', () => {
    const host = fakeHost({ currentUrl: () => `https://shop.example.com/${'a'.repeat(3000)}` });
    const fire = vi.fn();
    const started = performance.now();
    createTriggerWatcher({ type: 'specific_url', pattern: `${'*a'.repeat(50)}*b` }, host)!.start(fire);
    expect(performance.now() - started).toBeLessThan(200);
    expect(fire).not.toHaveBeenCalled();
  });
});

describe('custom_event and its fixed-name sugar', () => {
  it('custom_event fires when the matching track event is reported', () => {
    const host = fakeHost();
    const watcher = createTriggerWatcher({ type: 'custom_event', eventName: 'wishlist_add' }, host)!;
    const fire = vi.fn();
    watcher.start(fire);
    host.emit('other_event');
    expect(fire).not.toHaveBeenCalled();
    host.emit('wishlist_add');
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('product_viewed / cart_add / checkout_started listen for their own fixed event name', () => {
    for (const [type, eventName] of [['product_viewed', 'product_viewed'], ['cart_add', 'cart_add'], ['checkout_started', 'checkout_started']] as const) {
      const host = fakeHost();
      const watcher = createTriggerWatcher({ type }, host)!;
      const fire = vi.fn();
      watcher.start(fire);
      host.emit('unrelated');
      expect(fire).not.toHaveBeenCalled();
      host.emit(eventName);
      expect(fire).toHaveBeenCalledTimes(1);
    }
  });
});

describe('cart_abandonment', () => {
  it('fires once inactive for the full window after cart_add, not before', () => {
    const host = fakeHost();
    const watcher = createTriggerWatcher({ type: 'cart_abandonment', inactivityMinutes: 1 }, host)!;
    const fire = vi.fn();
    watcher.start(fire);
    host.emit('cart_add');
    vi.advanceTimersByTime(59_999);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('does not fire if cart_add never happened', () => {
    const host = fakeHost();
    const watcher = createTriggerWatcher({ type: 'cart_abandonment', inactivityMinutes: 1 }, host)!;
    const fire = vi.fn();
    watcher.start(fire);
    vi.advanceTimersByTime(60_000);
    expect(fire).not.toHaveBeenCalled();
  });

  it('does not fire if checkout_started has already fired', () => {
    const host = fakeHost();
    const watcher = createTriggerWatcher({ type: 'cart_abandonment', inactivityMinutes: 1 }, host)!;
    const fire = vi.fn();
    watcher.start(fire);
    host.emit('cart_add');
    host.emit('checkout_started');
    vi.advanceTimersByTime(60_000);
    expect(fire).not.toHaveBeenCalled();
  });

  it('honors cart_add already seen from an earlier page (wasEventSeen), not just a live event', () => {
    const host = fakeHost({ wasEventSeen: (name) => name === 'cart_add' });
    const watcher = createTriggerWatcher({ type: 'cart_abandonment', inactivityMinutes: 1 }, host)!;
    const fire = vi.fn();
    watcher.start(fire);
    vi.advanceTimersByTime(60_000);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});

describe('invalid trigger shapes', () => {
  it('returns null for an unrecognized type', () => {
    expect(createTriggerWatcher({ type: 'teleports_the_visitor' }, fakeHost())).toBeNull();
  });
  it('returns null when a required param is the wrong type', () => {
    expect(createTriggerWatcher({ type: 'scroll_percentage', percent: '50' }, fakeHost())).toBeNull();
    expect(createTriggerWatcher({ type: 'custom_event', eventName: 42 }, fakeHost())).toBeNull();
  });
});
