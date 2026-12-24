// @vitest-environment jsdom
import { mountCampaign, type PlacementEvents, type MountableCampaign } from './popupPlacement.js';
import type { PopupNode } from './popupSchema.js';

/**
 * Contract tests for the action dispatcher inside mountCampaign's onAction closure (Phase 8D.4
 * integration review, Part C §8/§9): this is the one place a design document's `open_url`/`submit_form`
 * actually touches the real page (window.open / window.location.assign), so it is the dispatch path's
 * security boundary, not popupRender.ts (which only ever hands the action object back to the caller).
 * Previously exercised only indirectly through popup.test.ts's full built-bundle fixtures; this file
 * targets the source module directly so the specific behaviors below have their own failure signal.
 */

function events(): PlacementEvents & { actions: Array<Record<string, unknown>> } {
  const actions: Array<Record<string, unknown>> = [];
  return {
    actions,
    onImpression: () => {},
    onOpen: () => {},
    onDismiss: () => {},
    onAction: (action) => { actions.push(action); },
  };
}

function campaignWithButtonAction(action: Record<string, unknown>): MountableCampaign {
  const button: PopupNode = { id: 'btn1', type: 'button', props: { label: 'Go', action }, children: [] };
  return {
    campaignId: 'c1', versionId: 'v1', format: 'centered_modal',
    designDocument: { root: { id: 'root', type: 'container', props: {}, children: [button] } } as MountableCampaign['designDocument'],
  };
}

function campaignWithForm(submitAction: Record<string, unknown>, formProps: Record<string, unknown> = {}): MountableCampaign {
  const field: PopupNode = { id: 'f1', type: 'input_field', props: { name: 'email', label: 'Email' }, children: [] };
  const form: PopupNode = { id: 'form1', type: 'form', props: { submitAction, ...formProps }, children: [field] };
  return {
    campaignId: 'c2', versionId: 'v1', format: 'centered_modal',
    designDocument: { root: { id: 'root', type: 'container', props: {}, children: [form] } } as MountableCampaign['designDocument'],
  };
}

function mountedHost(campaignId: string): ShadowRoot {
  const host = document.querySelector<HTMLElement>(`[data-messign-popup="${campaignId}"]`);
  if (!host?.shadowRoot) throw new Error('campaign host/shadow root not found');
  return host.shadowRoot;
}

/** jsdom's Location.assign is non-configurable, so vi.spyOn can't redefine it directly - replace the
 * whole location object with a plain, configurable stand-in instead. */
function spyOnAssign(): ReturnType<typeof vi.fn> {
  const assign = vi.fn();
  Object.defineProperty(window, 'location', {
    value: { ...window.location, assign }, writable: true, configurable: true,
  });
  return assign;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('mountCampaign action dispatch (open_url / submit_form security contract)', () => {
  it('navigates in the same tab for a plain http(s) URL', () => {
    const assign = spyOnAssign();
    const e = events();
    mountCampaign(campaignWithButtonAction({ type: 'open_url', url: 'https://example.com/offer' }), e);
    mountedHost('c1').querySelector('button')!.click();
    expect(assign).toHaveBeenCalledWith('https://example.com/offer');
    expect(e.actions).toEqual([{ type: 'open_url', url: 'https://example.com/offer' }]);
  });

  it('opens a new tab with noopener,noreferrer when newTab is true, and does not also navigate the current tab', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const assign = spyOnAssign();
    mountCampaign(campaignWithButtonAction({ type: 'open_url', url: 'https://example.com/offer', newTab: true }), events());
    mountedHost('c1').querySelector('button')!.click();
    expect(open).toHaveBeenCalledWith('https://example.com/offer', '_blank', 'noopener,noreferrer');
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'not a url',
    '',
  ])('refuses to navigate for an unsafe or malformed URL: %s', (url) => {
    const assign = spyOnAssign();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    mountCampaign(campaignWithButtonAction({ type: 'open_url', url }), events());
    expect(() => mountedHost('c1').querySelector('button')!.click()).not.toThrow();
    expect(assign).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('is a true no-op for submit_form: no navigation, no network call, the campaign stays open, but onAction still fires for analytics', () => {
    const assign = spyOnAssign();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => { throw new Error('must not be called'); });
    const e = events();
    mountCampaign(campaignWithButtonAction({ type: 'submit_form' }), e);
    const host = mountedHost('c1');
    host.querySelector('button')!.click();
    expect(assign).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(e.actions).toEqual([{ type: 'submit_form' }]);
    expect(document.querySelector('[data-messign-popup="c1"]')).not.toBeNull(); // dismiss() was not called
  });

  it('dispatches the exact same action, exactly once, for Enter-key form submission as it would for a click', () => {
    const e = events();
    mountCampaign(campaignWithForm({ type: 'submit_form' }), e);
    const form = mountedHost('c2').querySelector('form')!;
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(e.actions).toEqual([{ type: 'submit_form' }]);
  });

  it('never performs a real HTTP form submission (navigation is always prevented)', () => {
    const e = events();
    mountCampaign(campaignWithForm({ type: 'submit_form' }), e);
    const form = mountedHost('c2').querySelector('form')!;
    const submitEvent = new Event('submit', { cancelable: true, bubbles: true });
    form.dispatchEvent(submitEvent);
    expect(submitEvent.defaultPrevented).toBe(true);
  });

  it('does not accumulate duplicate dispatches across repeated clicks', () => {
    const e = events();
    mountCampaign(campaignWithButtonAction({ type: 'close' }), e);
    const button = mountedHost('c1').querySelector('button')!;
    // close() dismisses and removes the host on the first click, so only the first click can land.
    button.click();
    expect(e.actions).toHaveLength(1);
    expect(document.querySelector('[data-messign-popup="c1"]')).toBeNull();
  });
});

describe('Phase 8H: submit_form optimistic successMessage and field pass-through', () => {
  it('forwards the collected field values to events.onAction on submit_form', () => {
    const fieldsSeen: Array<Record<string, string | boolean> | undefined> = [];
    const e: PlacementEvents = {
      onImpression: () => {}, onOpen: () => {}, onDismiss: () => {},
      onAction: (_action, _node, fields) => { fieldsSeen.push(fields); },
    };
    mountCampaign(campaignWithForm({ type: 'submit_form' }), e);
    const form = mountedHost('c2').querySelector('form')!;
    (form.querySelector('input[name="email"]') as HTMLInputElement).value = 'shopper@example.com';
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(fieldsSeen).toEqual([{ email: 'shopper@example.com' }]);
  });

  it('replaces the form with its successMessage text, without touching any other mounted content', () => {
    mountCampaign(campaignWithForm({ type: 'submit_form' }, { successMessage: 'Thanks, check your inbox!' }), events());
    const root = mountedHost('c2');
    const form = root.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector('.ms-c-form-success')?.textContent).toBe('Thanks, check your inbox!');
  });

  it('leaves the form in place when the campaign sets no successMessage', () => {
    mountCampaign(campaignWithForm({ type: 'submit_form' }), events());
    const root = mountedHost('c2');
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(root.querySelector('form')).not.toBeNull();
    expect(root.querySelector('.ms-c-form-success')).toBeNull();
  });

  it('does not swap in a successMessage for a non-submit_form action, even one configured on the form', () => {
    mountCampaign(campaignWithForm({ type: 'close' }, { successMessage: 'Thanks!' }), events());
    const root = mountedHost('c2');
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    // close() already dismisses and removes the whole host - nothing left to assert the form against,
    // but the host itself must be gone, not replaced by a stray success message.
    expect(document.querySelector('[data-messign-popup="c2"]')).toBeNull();
  });
});

/**
 * Phase 8D.7 (editor preview): `options.previewMode`/`options.targetDocument` on `mountCampaign`. Every
 * production caller omits `options` entirely, so the tests above (none of which pass a 3rd argument)
 * already double as "default behavior is unchanged" coverage; these tests exercise the new argument only.
 */
describe('mountCampaign preview options (Phase 8D.7)', () => {
  function freshIframeDocument(): Document {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const doc = iframe.contentDocument;
    if (!doc) throw new Error('iframe produced no contentDocument - test environment issue, not a product one');
    return doc;
  }

  it('previewMode suppresses the real open_url navigation, but still calls events.onAction', () => {
    const assign = spyOnAssign();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const e = events();
    mountCampaign(campaignWithButtonAction({ type: 'open_url', url: 'https://example.com/offer' }), e, { previewMode: true });
    mountedHost('c1').querySelector('button')!.click();
    expect(assign).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(e.actions).toEqual([{ type: 'open_url', url: 'https://example.com/offer' }]);
  });

  it('previewMode still suppresses navigation for a newTab open_url action', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    mountCampaign(campaignWithButtonAction({ type: 'open_url', url: 'https://example.com/offer', newTab: true }), events(), { previewMode: true });
    mountedHost('c1').querySelector('button')!.click();
    expect(open).not.toHaveBeenCalled();
  });

  it('without previewMode (the default), open_url still navigates exactly as before', () => {
    const assign = spyOnAssign();
    mountCampaign(campaignWithButtonAction({ type: 'open_url', url: 'https://example.com/offer' }), events());
    mountedHost('c1').querySelector('button')!.click();
    expect(assign).toHaveBeenCalledWith('https://example.com/offer');
  });

  it('targetDocument mounts the campaign host into that document, not the ambient global document', () => {
    const doc = freshIframeDocument();
    mountCampaign(campaignWithButtonAction({ type: 'close' }), events(), { targetDocument: doc });
    expect(document.querySelector('[data-messign-popup="c1"]')).toBeNull(); // not in the top document
    expect(doc.querySelector('[data-messign-popup="c1"]')).not.toBeNull(); // in the target instead
  });

  it('with targetDocument, Escape still dismisses - the focus-trap listener binds to the target document, not the ambient one', () => {
    const doc = freshIframeDocument();
    const e = events();
    mountCampaign(campaignWithButtonAction({ type: 'close' }), e, { targetDocument: doc });
    expect(doc.querySelector('[data-messign-popup="c1"]')).not.toBeNull();
    doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(doc.querySelector('[data-messign-popup="c1"]')).toBeNull(); // dismissed
    expect(e.actions).toEqual([]); // Escape dismisses directly, it is not itself a design-document action
  });

  it('with targetDocument, dispatching Escape on the ambient document does nothing (listener is correctly scoped)', () => {
    const doc = freshIframeDocument();
    mountCampaign(campaignWithButtonAction({ type: 'close' }), events(), { targetDocument: doc });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(doc.querySelector('[data-messign-popup="c1"]')).not.toBeNull(); // still mounted, unaffected
  });

  it('multi_step navigation works the same with a targetDocument as with the default document', () => {
    const step1: PopupNode = { id: 's1', type: 'step', props: {}, children: [{ id: 'b1', type: 'button', props: { label: 'Next', action: { type: 'next_step' } }, children: [] }] };
    const step2: PopupNode = { id: 's2', type: 'step', props: {}, children: [{ id: 'h2', type: 'heading', props: { text: 'Step two' }, children: [] }] };
    const campaign: MountableCampaign = {
      campaignId: 'ms1', versionId: 'v1', format: 'multi_step',
      designDocument: { root: { id: 'root', type: 'container', props: {}, children: [step1, step2] } } as MountableCampaign['designDocument'],
    };
    const doc = freshIframeDocument();
    mountCampaign(campaign, events(), { targetDocument: doc });
    const host = doc.querySelector<HTMLElement>('[data-messign-popup="ms1"]');
    const shadow = host?.shadowRoot;
    if (!shadow) throw new Error('host/shadow root not found in target document');
    expect(shadow.textContent).not.toContain('Step two');
    shadow.querySelector('button')!.click();
    expect(shadow.textContent).toContain('Step two');
  });
});
