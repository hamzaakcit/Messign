// @vitest-environment jsdom
import {
  initPopups, isWithinFrequencyCaps, resetPopupsForTests,
  type EligibleCampaignWire, type FetchCampaignsOutcome, type PopupFrequencyState, type PopupHost,
} from './popup.js';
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

function campaign(overrides: Partial<EligibleCampaignWire> = {}): EligibleCampaignWire {
  return {
    campaignId: 'c1', versionId: 'v1', format: 'centered_modal',
    trigger: { type: 'page_load' }, designDocument: designWithButtonAction({ type: 'close' }), frequencyCaps: {}, priority: 0,
    ...overrides,
  };
}

interface TestHost extends PopupHost {
  events: Array<{ name: string; properties: Record<string, unknown> }>;
  suppressions: string[];
  impressions: string[];
  submittedLeads: Array<{ campaignId: string; versionId: string; fields: Record<string, string | boolean> }>;
  setState: (campaignId: string, state: PopupFrequencyState) => void;
}

function fakeHost(campaigns: EligibleCampaignWire[]): TestHost {
  const events: TestHost['events'] = [];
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
    submitLead: (campaignId, versionId, fields) => { submittedLeads.push({ campaignId, versionId, fields }); },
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

  it('records suppression on a submit_form action when suppressAfterConversion is set', async () => {
    const host = fakeHost([campaign({ frequencyCaps: { suppressAfterConversion: true }, designDocument: designWithButtonAction({ type: 'submit_form' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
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
    expect(host.submittedLeads).toEqual([{ campaignId: 'c1', versionId: 'v1', fields: { email: 'shopper@example.com' } }]);
  });

  it('still calls host.submitLead (with an empty fields object) for a submit_form action with no form fields', async () => {
    const host = fakeHost([campaign({ designDocument: designWithButtonAction({ type: 'submit_form' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.submittedLeads).toEqual([{ campaignId: 'c1', versionId: 'v1', fields: {} }]);
  });

  it('never calls host.submitLead for a non-submit_form action', async () => {
    const host = fakeHost([campaign({ designDocument: designWithButtonAction({ type: 'close' }) })]);
    await initPopups(host);
    mountedShadowRoot('c1')!.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    expect(host.submittedLeads).toEqual([]);
  });
});
