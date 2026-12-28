// @vitest-environment jsdom
import {
  initPopups, isWithinFrequencyCaps, resetPopupsForTests,
  type EligibleCampaignWire, type FetchCampaignsOutcome, type PopupFrequencyState, type PopupHost,
} from './popup.js';
import type { LeadOutcome, PushOptInOutcome } from './popupPlacement.js';
import { POPUP_SCHEMA_VERSION, type PopupNode } from './popupSchema.js';

/**
 * Phase 8G client-side enforcement — the pull-model counterpart to the server's audience/priority
 * decisions (popupPublic.ts/popupCampaigns.ts): the server has no per-recipient send ledger for pop-ups,
 * so frequency caps and "only one campaign at a time" arbitration are enforced here, against a FakeHost,
 * the same pattern popupTriggers.test.ts/popupPlacement.test.ts established for this package's
 * host-injected and DOM modules.
 */

function freqState(overrides: Partial<PopupFrequencyState> = {}): PopupFrequencyState {
  return { sessionImpressions: 0, dayImpressions: 0, totalImpressions: 0, lastShownAt: null, suppressed: false, ...overrides };
}

/** A button whose click fires `action` — `{ type: 'close' }` to test dismiss, `{ type: 'submit_form' }`
 * (via a wrapping form, matching popupPlacement.test.ts's own convention) to test conversion. */
function designWithButtonAction(action: Record<string, unknown>): unknown {
  const button: PopupNode = { id: 'btn1', type: 'button', props: { label: 'Go', action }, children: [] };
  return { schemaVersion: POPUP_SCHEMA_VERSION, root: { id: 'root', type: 'container', props: {}, children: [button] } };
}

type CampaignOverrides = Partial<Omit<EligibleCampaignWire, 'variants'>> & { versionId?: string; format?: string; designDocument?: unknown };

/** Builds a single-variant campaign by default — most of these tests care about frequency caps and
 * arbitration, not the A/B-testing variant array itself (see `popupVariant.test.ts` for that). Passing
 * `versionId`/`format`/`designDocument` directly (as every existing call site here does) shapes that one
 * variant; pass `variants` to test more than one. */
function campaign(overrides: CampaignOverrides & { variants?: EligibleCampaignWire['variants'] } = {}): EligibleCampaignWire {
  const { versionId, format, designDocument, variants, ...campaignOverrides } = overrides;
  return {
    campaignId: 'c1',
    trigger: { type: 'page_load' }, frequencyCaps: {}, priority: 0,
    variants: variants ?? [{
      variantId: 'var1', trafficWeight: 100,
      versionId: versionId ?? 'v1', format: format ?? 'centered_modal',
      designDocument: designDocument ?? designWithButtonAction({ type: 'close' }),
    }],
    ...campaignOverrides,
  };
}

interface TestHost extends PopupHost {
  events: Array<{ name: string; properties: Record<string, unknown> }>;
  suppressions: string[];
  impressions: string[];
  rests: number[];
  submittedLeads: Array<{ campaignId: string; versionId: string; fields: Record<string, string | boolean>; submissionId: string }>;
  setState: (campaignId: string, state: PopupFrequencyState) => void;
}

function fakeHost(campaigns: EligibleCampaignWire[], leadOutcome: LeadOutcome = 'saved', push: { offer?: boolean; outcome?: PushOptInOutcome; wait?: { yes: Promise<void>; done: Promise<void> } } = {}): TestHost {
  let submissions = 0;
  const events: TestHost['events'] = [];
  const rests: number[] = [];
  let resting = false;
  const suppressions: string[] = [];
  const impressions: string[] = [];
  const submittedLeads: TestHost['submittedLeads'] = [];
  const states = new Map<string, PopupFrequencyState>();
  const outcome: FetchCampaignsOutcome = { kind: 'ok', campaigns };
  return {
    events, suppressions, impressions, submittedLeads,
    fetchCampaigns: async () => outcome,
    reportEvent: (name, _category, properties) => { events.push({ name, properties }); },
    debug: () => {},
    onTrackEvent: () => () => {},
    pageCount: () => 1,
    visitorTokenPresent: () => false,
    currentUrl: () => 'https://shop.example.com/',
    wasEventSeen: () => false,
    getFrequencyState: (campaignId) => states.get(campaignId) ?? freqState(),
    recordImpression: (campaignId) => { impressions.push(campaignId); },
    recordSuppression: (campaignId) => { suppressions.push(campaignId); },
    getVariantAssignment: () => 0,
    submitLead: async (campaignId, versionId, fields, submissionId) => {
      submittedLeads.push({ campaignId, versionId, fields, submissionId });
      return leadOutcome;
    },
    newSubmissionId: () => `submission-${++submissions}`,
    canOfferPush: async () => push.offer ?? true,
    enablePush: async (_id, onAllowed) => { if (push.wait) { await push.wait.yes; onAllowed?.(); await push.wait.done; } return push.outcome ?? 'subscribed'; },
    restPush: () => { resting = true; rests.push(Date.now()); },
    pushResting: () => resting,
    rests,
    setState: (campaignId, state) => { states.set(campaignId, state); },
  };
}

function mountedShadowRoot(campaignId: string): ShadowRoot | null {
  return document.querySelector<HTMLElement>(`[data-messign-popup="${campaignId}"]`)?.shadowRoot ?? null;
}

afterEach(() => {
  document.body.innerHTML = '';
  resetPopupsForTests();
});

describe('isWithinFrequencyCaps', () => {
  it('allows a campaign with no configured caps regardless of state', () => {
    expect(isWithinFrequencyCaps({}, freqState({ sessionImpressions: 50, dayImpressions: 50, totalImpressions: 50 }))).toBe(true);
  });

  it('excludes once sessionImpressions reaches maxImpressionsPerSession', () => {
    expect(isWithinFrequencyCaps({ maxImpressionsPerSession: 2 }, freqState({ sessionImpressions: 1 }))).toBe(true);
    expect(isWithinFrequencyCaps({ maxImpressionsPerSession: 2 }, freqState({ sessionImpressions: 2 }))).toBe(false);
  });

  it('excludes once dayImpressions reaches maxImpressionsPerDay', () => {
    expect(isWithinFrequencyCaps({ maxImpressionsPerDay: 3 }, freqState({ dayImpressions: 3 }))).toBe(false);
  });

  it('excludes once totalImpressions reaches maxImpressionsPerVisitor', () => {
    expect(isWithinFrequencyCaps({ maxImpressionsPerVisitor: 1 }, freqState({ totalImpressions: 1 }))).toBe(false);
  });

  it('excludes while inside the cooldown window', () => {
    const state = freqState({ lastShownAt: Date.now() - 5 * 60_000 });
    expect(isWithinFrequencyCaps({ cooldownMinutes: 10 }, state)).toBe(false);
    expect(isWithinFrequencyCaps({ cooldownMinutes: 3 }, state)).toBe(true);
  });

  it('excludes a permanently suppressed campaign regardless of other caps', () => {
    expect(isWithinFrequencyCaps({}, freqState({ suppressed: true }))).toBe(false);
  });

  it('ignores a cap whose value is not a finite number', () => {
    expect(isWithinFrequencyCaps({ maxImpressionsPerSession: 'unlimited' }, freqState({ sessionImpressions: 999 }))).toBe(true);
  });
});

describe('initPopups frequency-cap gating', () => {
  it('never mounts or triggers a campaign that is already over cap', async () => {
    const host = fakeHost([campaign({ frequencyCaps: { maxImpressionsPerSession: 1 } })]);
    host.setState('c1', freqState({ sessionImpressions: 1 }));
    await initPopups(host);
    expect(mountedShadowRoot('c1')).toBeNull();
  });

  it('mounts a campaign that is within every configured cap', async () => {
    const host = fakeHost([campaign({ frequencyCaps: { maxImpressionsPerSession: 3 } })]);
    host.setState('c1', freqState({ sessionImpressions: 1 }));
    await initPopups(host);
    expect(mountedShadowRoot('c1')).not.toBeNull();
  });

  it('never mounts a permanently suppressed campaign', async () => {
    const host = fakeHost([campaign({ frequencyCaps: { suppressAfterDismiss: true } })]);
    host.setState('c1', freqState({ suppressed: true }));
    await initPopups(host);
    expect(mountedShadowRoot('c1')).toBeNull();
  });
});

describe('initPopups arbitration', () => {
  it('mounts only the first (highest-priority, server-sorted) of several simultaneously eligible page_load campaigns', async () => {
    const host = fakeHost([
      campaign({ campaignId: 'high', priority: 100 }),
      campaign({ campaignId: 'low', priority: 0 }),
    ]);
    await initPopups(host);
    expect(mountedShadowRoot('high')).not.toBeNull();
    expect(mountedShadowRoot('low')).toBeNull();
  });

  it('records an impression for the winning campaign only', async () => {
    const host = fakeHost([
      campaign({ campaignId: 'high', priority: 100 }),
      campaign({ campaignId: 'low', priority: 0 }),
    ]);
    await initPopups(host);
    expect(host.impressions).toEqual(['high']);
  });
});

describe('initPopups places', () => {
  const visible = (...ids: string[]) => ids.filter((id) => mountedShadowRoot(id) !== null);

  it('a bar or a form inside the page does not keep a window away, and two pop-ups never share a place', async () => {
    await initPopups(fakeHost([
      campaign({ campaignId: 'bar', format: 'top_announcement_bar' }),
      campaign({ campaignId: 'bar2', format: 'top_announcement_bar' }),
      campaign({ campaignId: 'form', format: 'embedded_form' }),
      campaign({ campaignId: 'form2', format: 'embedded_form' }),
      campaign({ campaignId: 'modal', format: 'centered_modal' }),
      campaign({ campaignId: 'slide', format: 'slide_in' }),
    ]));
    expect(visible('bar', 'bar2', 'form', 'form2', 'modal', 'slide')).toEqual(['bar', 'form', 'form2', 'modal']);
  });
});

describe('a pop-up that offers notifications', () => {
  const design = designWithButtonAction({ type: 'enable_push' });
  const names = (host: TestHost) => host.events.map((e) => e.name);
  const press = async () => { mountedShadowRoot('c1')!.querySelector('button')!.click(); await new Promise((resolve) => { setTimeout(resolve, 0); }); };

  it('does not show where the button could not work, and leaves other pop-ups alone', async () => {
    const host = fakeHost([campaign({ designDocument: design }), campaign({ campaignId: 'c2' })], 'saved', { offer: false });
    await initPopups(host);
    expect(mountedShadowRoot('c1')).toBeNull();
    expect(mountedShadowRoot('c2')).not.toBeNull();
  });

  it('is a conversion once this browser is subscribed, and says so in place of the button', async () => {
    const host = fakeHost([campaign({ designDocument: design, frequencyCaps: { suppressAfterConversion: true } })]);
    await initPopups(host);
    await press();
    expect(names(host)).toEqual(['popup_impression', 'popup_click', 'popup_convert']);
    expect(host.suppressions).toEqual(['c1']);
    expect(mountedShadowRoot('c1')!.querySelector('button')).toBeNull();
    expect(mountedShadowRoot('c1')!.textContent).toContain('Notifications are on.');
  });

  it.each([[true, null], [false, 'Close']])('takes "Maybe later" away after a yes (with a ×: %s), and keeps a way out', async (cross, left) => {
    const whole = design as { root: PopupNode };
    const later: PopupNode = { id: 'later', type: 'button', props: { label: 'Maybe later', action: { type: 'close' } }, children: [] };
    const row: PopupNode = { id: 'row', type: 'container', props: {}, children: [later] };
    const x: PopupNode = { id: 'x', type: 'close_button', props: {}, children: [] };
    const root = { ...whole.root, children: [...(whole.root.children ?? []), row, ...(cross ? [x] : [])] };
    const host = fakeHost([campaign({ designDocument: { ...whole, root } })]);
    await initPopups(host);
    const shadow = mountedShadowRoot('c1')!;
    expect(shadow.querySelector('#ms-n-later')!.textContent).toBe('Maybe later');
    await press();
    expect(shadow.querySelector('#ms-n-later')?.textContent ?? null).toBe(left);
    expect(shadow.querySelector('.ms-close') !== null).toBe(cross);
    shadow.querySelector<HTMLButtonElement>(cross ? '.ms-close' : '#ms-n-later')!.click();
    expect(mountedShadowRoot('c1')).toBeNull();
  });

  it.each(['subscribed', 'failed'] as const)('says that it is working only after the yes, and no longer once it %s', async (outcome) => {
    let yes = (): void => {}; let done = (): void => {};
    const wait = { yes: new Promise<void>((r) => { yes = r; }), done: new Promise<void>((r) => { done = r; }) };
    await initPopups(fakeHost([campaign({ designDocument: design })], 'saved', { outcome, wait }));
    const button = (): HTMLButtonElement | null => mountedShadowRoot('c1')!.querySelector('button');
    const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
    const label = button()!.textContent;
    await press();
    expect(button()!.textContent).toBe(label); // the browser's question is still open
    yes();
    await settle();
    expect(button()!.textContent).toBe('Turning on…');
    expect(button()!.getAttribute('aria-busy')).toBe('true');
    done();
    await settle();
    expect(button()?.textContent ?? null).toBe(outcome === 'subscribed' ? null : label);
  });

  it('keeps the button and gives a reason when the visitor says no', async () => {
    const host = fakeHost([campaign({ designDocument: design })], 'saved', { outcome: 'denied' });
    await initPopups(host);
    await press();
    expect(names(host)).toEqual(['popup_impression', 'popup_click']);
    expect(mountedShadowRoot('c1')!.querySelector('button')).not.toBeNull();
    expect(mountedShadowRoot('c1')!.querySelector('[role=alert]')?.textContent).toContain('not turned on');
  });
});

describe('leaving a visitor alone after an offer of notifications (ADR-048)', () => {
  const design = designWithButtonAction({ type: 'enable_push' });
  const closeOffer = async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((resolve) => { setTimeout(resolve, 0); }); };

  it('starts when the offer is closed, and not when another pop-up is', async () => {
    const offer = fakeHost([campaign({ designDocument: design })]);
    await initPopups(offer);
    await closeOffer();
    expect(offer.events.map((e) => e.name)).toContain('popup_dismiss');
    expect(offer.rests).toHaveLength(1);

    document.body.innerHTML = '';
    resetPopupsForTests();
    const other = fakeHost([campaign({})]);
    await initPopups(other);
    await closeOffer();
    expect(other.events.map((e) => e.name)).toContain('popup_dismiss');
    expect(other.rests).toHaveLength(0);
  });

  it('does not start for someone who subscribed and then closed it', async () => {
    const host = fakeHost([campaign({ designDocument: design })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.click();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    await closeOffer();
    expect(host.rests).toHaveLength(0);
  });

  it('works with the script of a page from before there was a pause', async () => {
    const host = fakeHost([campaign({ designDocument: design })]);
    delete host.restPush;
    delete host.pushResting;
    await initPopups(host);
    expect(mountedShadowRoot('c1')).not.toBeNull();
    await closeOffer();
    expect(mountedShadowRoot('c1')).toBeNull();
  });

  it('also stops an offer that was waiting for its moment', async () => {
    const host = fakeHost([campaign({ designDocument: design, trigger: { type: 'delay', afterSeconds: 0.05 } })]);
    await initPopups(host);
    host.restPush!();
    await new Promise((resolve) => { setTimeout(resolve, 120); });
    expect(mountedShadowRoot('c1')).toBeNull();
  });

  it('shows an iPhone visitor the three steps in place of the button', async () => {
    const host = fakeHost([campaign({ designDocument: design })], 'saved', { outcome: 'home_screen' });
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.click();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    const steps = mountedShadowRoot('c1')!.querySelector('.ms-c-home-screen')!;
    expect(steps.getAttribute('role')).toBe('status');
    expect(steps.querySelectorAll('li')).toHaveLength(3);
    expect(steps.textContent).toContain('Add to Home Screen');
    for (const button of ['Share', '•••', '≡', 'View More']) expect(steps.textContent).toContain(button);
    expect(host.events.map((e) => e.name)).toEqual(['popup_impression', 'popup_click']);
  });

  it('keeps the button when the browser\'s question was closed', async () => {
    const host = fakeHost([campaign({ designDocument: design })], 'saved', { outcome: 'unanswered' });
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.click();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(mountedShadowRoot('c1')!.querySelector('button')).not.toBeNull();
    expect(mountedShadowRoot('c1')!.querySelector('[role=alert]')?.textContent).toContain('question was closed');
  });
});

describe('initPopups reported events', () => {
  const names = (host: TestHost) => host.events.map((e) => e.name);
  const click = async () => { mountedShadowRoot('c1')!.querySelector('button')!.click(); await new Promise((resolve) => { setTimeout(resolve, 0); }); };

  it('closing is a dismissal, not a click', async () => {
    const host = fakeHost([campaign({})]);
    await initPopups(host);
    await click();
    expect(names(host)).toEqual(['popup_impression', 'popup_dismiss']);
  });

  it('a conversion is reported once the answers are saved, and not when they are not', async () => {
    const design = designWithButtonAction({ type: 'submit_form' });
    const saved = fakeHost([campaign({ designDocument: design })]);
    await initPopups(saved);
    await click();
    expect(names(saved)).toEqual(['popup_impression', 'popup_click', 'popup_convert']);
    expect(saved.events[2]!.properties).toEqual({ campaignId: 'c1', versionId: 'v1', variantId: 'var1' });

    document.body.innerHTML = '';
    resetPopupsForTests();
    const failed = fakeHost([campaign({ designDocument: design })], 'failed');
    await initPopups(failed);
    await click();
    expect(names(failed)).toEqual(['popup_impression', 'popup_click']);
  });

  it('a floating button counts one impression, when it is first opened', async () => {
    const host = fakeHost([campaign({ format: 'floating_button' })]);
    await initPopups(host);
    expect(names(host)).toEqual([]);
    const button = mountedShadowRoot('c1')!.querySelector<HTMLButtonElement>('.ms-fab')!;
    button.click(); button.click(); button.click();
    expect(names(host)).toEqual(['popup_impression', 'popup_open', 'popup_open']);
    expect(host.impressions).toEqual(['c1']);
  });
});

describe('initPopups suppression on dismiss/conversion', () => {
  it('records suppression on dismiss when suppressAfterDismiss is set', async () => {
    const host = fakeHost([campaign({ frequencyCaps: { suppressAfterDismiss: true }, designDocument: designWithButtonAction({ type: 'close' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.suppressions).toEqual(['c1']);
  });

  it('does not record suppression on dismiss when suppressAfterDismiss is not set', async () => {
    const host = fakeHost([campaign({ frequencyCaps: {}, designDocument: designWithButtonAction({ type: 'close' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.suppressions).toEqual([]);
  });

  it('does not record suppression when the answers were not saved, and a retry keeps the same submission id', async () => {
    const host = fakeHost([campaign({ frequencyCaps: { suppressAfterConversion: true }, designDocument: designWithButtonAction({ type: 'submit_form' }) })], 'failed');
    await initPopups(host);
    const click = async () => { mountedShadowRoot('c1')!.querySelector('button')!.click(); await new Promise((resolve) => { setTimeout(resolve, 0); }); };
    await click();
    await click();
    expect(host.suppressions).toEqual([]);
    expect(host.submittedLeads.map((l) => l.submissionId)).toEqual(['submission-1', 'submission-1']);
  });

  it('records suppression on a submit_form action when suppressAfterConversion is set', async () => {
    const host = fakeHost([campaign({ frequencyCaps: { suppressAfterConversion: true }, designDocument: designWithButtonAction({ type: 'submit_form' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(host.suppressions).toEqual(['c1']);
    // Dispatching submit_form on a plain button (not a form) never dismisses on its own — the campaign
    // stays mounted, popupPlacement.ts only sets the flag (and Phase 8H still attempts a lead submission).
    expect(mountedShadowRoot('c1')).not.toBeNull();
  });

  it('does not record suppression on a submit_form action when suppressAfterConversion is not set', async () => {
    const host = fakeHost([campaign({ frequencyCaps: {}, designDocument: designWithButtonAction({ type: 'submit_form' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.suppressions).toEqual([]);
  });
});

describe('Phase 8J: initPopups picks a variant per this visitor\'s stable assignment fraction', () => {
  function twoVariants(): EligibleCampaignWire['variants'] {
    return [
      { variantId: 'control', trafficWeight: 50, versionId: 'v-control', format: 'centered_modal', designDocument: designWithButtonAction({ type: 'close' }) },
      { variantId: 'challenger', trafficWeight: 50, versionId: 'v-challenger', format: 'slide_in', designDocument: designWithButtonAction({ type: 'close' }) },
    ];
  }

  it('mounts the control variant\'s own format/version for a fraction landing in its bucket', async () => {
    const host = fakeHost([campaign({ variants: twoVariants() })]);
    host.getVariantAssignment = () => 0.1;
    await initPopups(host);
    expect(host.submittedLeads).toEqual([]); // sanity: nothing submitted yet, just checking it mounted
    const root = mountedShadowRoot('c1');
    expect(root).not.toBeNull();
  });

  it('attributes the impression/dismiss events and the submitted lead to the picked variant\'s own ids', async () => {
    const host = fakeHost([campaign({
      variants: [
        { variantId: 'control', trafficWeight: 0, versionId: 'v-control', format: 'centered_modal', designDocument: designWithButtonAction({ type: 'submit_form' }) },
        { variantId: 'challenger', trafficWeight: 100, versionId: 'v-challenger', format: 'centered_modal', designDocument: designWithButtonAction({ type: 'submit_form' }) },
      ],
    })]);
    host.getVariantAssignment = () => 0.5; // control has 0 weight, so any fraction lands on challenger
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.submittedLeads).toEqual([{ campaignId: 'c1', versionId: 'v-challenger', fields: {}, submissionId: 'submission-1' }]);
    const impression = host.events.find((e) => e.name === 'popup_impression');
    expect(impression?.properties).toMatchObject({ campaignId: 'c1', versionId: 'v-challenger', variantId: 'challenger' });
  });

  it('calls getVariantAssignment with the campaignId, never the variantId', async () => {
    const seen: string[] = [];
    const host = fakeHost([campaign({ variants: twoVariants() })]);
    host.getVariantAssignment = (campaignId) => { seen.push(campaignId); return 0; };
    await initPopups(host);
    expect(seen).toEqual(['c1']);
  });
});

describe('Phase 8H: initPopups submits a real lead on submit_form', () => {
  it('calls host.submitLead with the campaign/version id and the fields collected from the real form', async () => {
    const design = {
      schemaVersion: POPUP_SCHEMA_VERSION,
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [
          { id: 'f1', type: 'email_field', props: { name: 'email' }, children: [] },
        ] }],
      },
    };
    const host = fakeHost([campaign({ designDocument: design })]);
    await initPopups(host);
    const root = mountedShadowRoot('c1')!;
    (root.querySelector('input[name="email"]') as HTMLInputElement).value = 'shopper@example.com';
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(host.submittedLeads).toEqual([{ campaignId: 'c1', versionId: 'v1', fields: { email: 'shopper@example.com' }, submissionId: 'submission-1' }]);
  });

  it('still calls host.submitLead (with an empty fields object) for a submit_form action with no form fields', async () => {
    const host = fakeHost([campaign({ designDocument: designWithButtonAction({ type: 'submit_form' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.submittedLeads).toEqual([{ campaignId: 'c1', versionId: 'v1', fields: {}, submissionId: 'submission-1' }]);
  });

  it('never calls host.submitLead for a non-submit_form action', async () => {
    const host = fakeHost([campaign({ designDocument: designWithButtonAction({ type: 'close' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.submittedLeads).toEqual([]);
  });
});
