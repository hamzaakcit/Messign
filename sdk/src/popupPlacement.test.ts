// @vitest-environment jsdom
import { mountCampaign, type LeadOutcome, type PlacementEvents, type MountableCampaign } from './popupPlacement.js';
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

describe('the root dresses the whole pop-up', () => {
  const panel = (format: MountableCampaign['format'], rootProps: Record<string, unknown>): HTMLElement => {
    const campaign = campaignWithButtonAction({ type: 'close' });
    campaign.designDocument.root.props = rootProps;
    mountCampaign({ ...campaign, format }, events());
    return mountedHost('c1').querySelector<HTMLElement>('.ms-panel, .ms-anchored, .ms-bar, .ms-embedded')!;
  };

  it('puts the background, text colour and corners on the panel, not on a box inside it', () => {
    const el = panel('centered_modal', { background: '#0b0b0b', color: '#f5f5f5', borderRadius: 0 });
    expect(el.style.backgroundColor).toBe('rgb(11, 11, 11)');
    expect(el.style.color).toBe('rgb(245, 245, 245)');
    expect(el.style.borderRadius).toBe('0px');
    expect(el.classList.contains('ms-dark')).toBe(true);
  });
  it('takes the gradient, font, width and edges, and draws the gradient once', () => {
    const el = panel('centered_modal', { background: '#112233', backgroundEnd: '#445566', font: 'elegant', width: 'wide', edgeToEdge: true });
    expect(el.style.backgroundImage).toContain('linear-gradient');
    expect(el.querySelector<HTMLElement>('[data-ms-body]')!.style.background).toBe('transparent');
    expect(el.style.getPropertyValue('--ms-font')).toContain('Georgia');
    expect(el.style.maxWidth).toBe('720px');
    expect(el.classList.contains('ms-edge')).toBe(true);
  });
  it('a bar and a full-screen pop-up keep their width', () => {
    for (const format of ['top_announcement_bar', 'fullscreen_overlay'] as const) expect(panel(format, { width: 'narrow' }).style.maxWidth).toBe('');
  });
  it('chooses a text colour that can be read when only a background is set', () => {
    expect(panel('slide_in', { background: '#101820' }).style.color).toBe('rgb(255, 255, 255)');
    document.body.innerHTML = '';
    const light = panel('top_announcement_bar', { background: '#ffe066' });
    expect(light.style.color).toBe('rgb(17, 17, 17)');
    expect(light.classList.contains('ms-light')).toBe(true);
  });
  it('rounds no corners where the pop-up reaches the edges of the window', () => {
    for (const format of ['fullscreen_overlay', 'bottom_announcement_bar'] as const) {
      expect(panel(format, { borderRadius: 24 }).style.borderRadius).toBe('');
      document.body.innerHTML = '';
    }
  });
  it('changes nothing for a design without a look, or with something that is not a colour', () => {
    for (const props of [{}, { background: 'url(https://evil.example)', color: 'red' }]) {
      const el = panel('centered_modal', props);
      expect(el.getAttribute('style')).toBeNull();
      expect(el.className).toBe('ms-panel');
      document.body.innerHTML = '';
    }
  });
});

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

  it('sends nothing itself for submit_form: no navigation, no network call, the campaign stays open, and onAction gets it', () => {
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

describe('Phase 8H: submit_form outcome and field pass-through', () => {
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

  it('thanks the visitor in the language of the page when the campaign sets no successMessage', () => {
    document.documentElement.lang = 'tr-TR';
    try {
      mountCampaign(campaignWithForm({ type: 'submit_form' }), events());
      const root = mountedHost('c2');
      root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      expect(root.querySelector('form')).toBeNull();
      expect(root.querySelector('.ms-c-form-success')?.textContent).toBe('Teşekkürler. Yanıtlarınızı aldık.');
    } finally { document.documentElement.lang = ''; }
  });

  /** A caller that sends the answers and reports each outcome in turn, like the live site. */
  function sending(...outcomes: LeadOutcome[]): { events: PlacementEvents; sent: Array<Record<string, string | boolean> | undefined> } {
    const sent: Array<Record<string, string | boolean> | undefined> = [];
    return {
      sent,
      events: {
        onImpression: () => {}, onOpen: () => {}, onDismiss: () => {},
        onAction: (action, _node, fields) => {
          if (action.type !== 'submit_form') return undefined;
          sent.push(fields);
          return Promise.resolve(outcomes[sent.length - 1]!);
        },
      },
    };
  }
  const settle = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 0); });
  const field = (id: string, type: string, props: Record<string, unknown>): PopupNode => ({ id, type, props, children: [] }) as PopupNode;
  const submitButton: PopupNode = { id: 'send', type: 'button', props: { label: 'Send', action: { type: 'submit_form' } }, children: [] };
  function design(format: MountableCampaign['format'], children: PopupNode[]): MountableCampaign {
    return {
      campaignId: 'c3', versionId: 'v1', format,
      designDocument: { root: { id: 'root', type: 'container', props: {}, children } } as MountableCampaign['designDocument'],
    };
  }

  it('asks for email permission with an empty box, and does not promise an email to whoever leaves it empty', async () => {
    const submit = async (tick: boolean): Promise<{ text: string | null | undefined; sent: unknown }> => {
      document.body.innerHTML = '';
      const s = sending('saved');
      const form: PopupNode = {
        id: 'f', type: 'form', props: { submitAction: { type: 'submit_form' }, successMessage: 'Your code is in your inbox.', successWithoutPermission: 'Thank you.' },
        // `required` and `checked` do not exist for this box: a document that has them anyway changes nothing.
        children: [field('e', 'email_field', { name: 'email', label: 'Email' }), field('ok', 'email_permission', { label: 'I want emails', required: true, checked: true })],
      } as PopupNode;
      mountCampaign(design('centered_modal', [form]), s.events);
      const root = mountedHost('c3');
      const box = root.querySelector<HTMLInputElement>('input[name="permission_email"]')!;
      expect([box.type, box.checked, box.required]).toEqual(['checkbox', false, false]);
      root.querySelector<HTMLInputElement>('input[name="email"]')!.value = 'shopper@example.com';
      box.checked = tick;
      root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      await settle();
      return { text: root.querySelector('.ms-c-form-success')?.textContent, sent: s.sent[0] };
    };
    expect(await submit(true)).toEqual({ text: 'Your code is in your inbox.', sent: { email: 'shopper@example.com', permission_email: true } });
    expect(await submit(false)).toEqual({ text: 'Thank you.', sent: { email: 'shopper@example.com', permission_email: false } });
  });

  it('says thank you only after the answers are saved, and ignores a second click while they are on their way', async () => {
    const s = sending('saved');
    mountCampaign(campaignWithForm({ type: 'submit_form' }, { successMessage: 'Thanks!' }), s.events);
    const root = mountedHost('c2');
    const submit = () => root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    submit();
    submit();
    expect(root.querySelector('.ms-c-form-success')).toBeNull();
    await settle();
    expect(s.sent).toHaveLength(1);
    expect(root.querySelector('.ms-c-form-success')?.textContent).toBe('Thanks!');
  });

  it('keeps the form and what was typed when the answers are not saved, says so, and lets the visitor try again', async () => {
    const s = sending('failed', 'invalid', 'saved');
    mountCampaign(campaignWithForm({ type: 'submit_form' }, { successMessage: 'Thanks!' }), s.events);
    const root = mountedHost('c2');
    root.querySelector<HTMLInputElement>('input[name="email"]')!.value = 'shopper@example.com';
    const submit = async () => { root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); await settle(); };
    await submit();
    expect(root.querySelector('[role="alert"]')?.textContent).toBe('Your answers could not be sent. Please try again.');
    expect(root.querySelector<HTMLInputElement>('input[name="email"]')!.value).toBe('shopper@example.com');
    await submit();
    expect(root.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(root.querySelector('[role="alert"]')?.textContent).toBe('Please check your answers and try again.');
    await submit();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector('.ms-c-form-success')?.textContent).toBe('Thanks!');
    expect(s.sent).toEqual([1, 2, 3].map(() => ({ email: 'shopper@example.com' })));
  });

  it('a submit button inside the form sends what was typed, once the required fields are filled in', async () => {
    const s = sending('saved');
    mountCampaign(design('centered_modal', [{
      id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' }, successMessage: 'Thanks!' },
      children: [field('f1', 'email_field', { name: 'email', label: 'Email', required: true }), submitButton],
    }]), s.events);
    const root = mountedHost('c3');
    const input = root.querySelector<HTMLInputElement>('input[name="email"]')!;
    const send = root.querySelector<HTMLButtonElement>('form button')!;
    send.click();
    input.value = 'not an address';
    send.click();
    expect(s.sent).toEqual([]);
    input.value = 'shopper@example.com';
    send.click();
    await settle();
    expect(s.sent).toEqual([{ email: 'shopper@example.com' }]);
    expect(root.querySelector('.ms-c-form-success')?.textContent).toBe('Thanks!');
  });

  it('a multi-step design keeps the answers of earlier steps, sends all of them, and shows them again on the way back', async () => {
    const s = sending('saved');
    const go = (id: string, type: string): PopupNode => ({ id, type: 'button', props: { label: id, action: { type } }, children: [] });
    mountCampaign(design('multi_step', [
      { id: 's1', type: 'step', props: {}, children: [
        field('f1', 'input_field', { name: 'city', label: 'City', required: true }), field('f2', 'checkbox', { name: 'gift', label: 'Gift' }), go('next', 'next_step'),
      ] },
      { id: 's2', type: 'step', props: {}, children: [field('f3', 'email_field', { name: 'email', label: 'Email' }), go('back', 'previous_step'), submitButton] },
    ]), s.events);
    const root = mountedHost('c3');
    const input = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    const click = (label: string) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent === label)!.click();
    click('next');
    expect(input('email')).toBeNull(); // the required field is empty
    input('city')!.value = 'Izmir';
    input('gift')!.checked = true;
    click('next');
    input('email')!.value = 'shopper@example.com';
    click('back');
    expect(input('city')!.value).toBe('Izmir');
    expect(input('gift')!.checked).toBe(true);
    click('next');
    expect(input('email')!.value).toBe('shopper@example.com');
    click('Send');
    await settle();
    expect(s.sent).toEqual([{ city: 'Izmir', gift: true, email: 'shopper@example.com' }]);
    expect(root.querySelector('.ms-c-form-success')?.textContent).toBe('Thank you. We received your answers.');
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

  it('leaveFocus: a picture of a pop-up does not take the keyboard, a real one does', () => {
    mountCampaign(campaignWithButtonAction({ type: 'close' }), events(), { previewMode: true, leaveFocus: true });
    expect(document.activeElement).toBe(document.body);
    document.querySelector('[data-messign-popup="c1"]')!.remove();
    mountCampaign(campaignWithButtonAction({ type: 'close' }), events());
    expect(document.activeElement).toBe(document.querySelector('[data-messign-popup="c1"]'));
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

describe('the step counter', () => {
  it('speaks the language of the page, on every step', () => {
    const next: PopupNode = { id: 'b', type: 'button', props: { label: 'Go', action: { type: 'next_step' } }, children: [] };
    const root = { id: 'root', type: 'container', props: {}, children: [{ id: 's1', type: 'step', props: {}, children: [next] }, { id: 's2', type: 'step', props: {}, children: [] }] };
    const counts = (lang: string): Array<string | null | undefined> => {
      document.documentElement.lang = lang;
      const shown = mountCampaign({ campaignId: 'c', versionId: 'v', format: 'multi_step', designDocument: { root } as unknown as MountableCampaign['designDocument'] }, events());
      const shadow = document.querySelector('[data-messign-popup="c"]')!.shadowRoot!;
      const first = shadow.querySelector('.ms-step-nav')?.textContent;
      shadow.querySelector<HTMLElement>('button.ms-c-button')!.click();
      const second = shadow.querySelector('.ms-step-nav')?.textContent;
      shown.dismiss();
      return [first, second];
    };
    expect(counts('tr-TR')).toEqual(['Adım 1 / 2', 'Adım 2 / 2']);
    expect(counts('en')).toEqual(['Step 1 of 2', 'Step 2 of 2']);
    document.documentElement.lang = '';
  });
});

describe('an embedded form', () => {
  it('is drawn in the place the shop made for it, and at the end of the page without one', () => {
    const form = campaignWithForm({ type: 'submit_form' });
    const embedded: MountableCampaign = { ...form, format: 'embedded_form' };
    const place = document.createElement('div');
    place.setAttribute('data-messign-popup-embed', form.campaignId);
    document.body.append(place);
    const shown = mountCampaign(embedded, events());
    expect(place.querySelector('[data-messign-popup]')?.shadowRoot?.querySelector('.ms-embedded input')).not.toBeNull();
    shown.dismiss();
    place.remove();
    mountCampaign(embedded, events());
    expect(document.body.lastElementChild?.shadowRoot?.querySelector('.ms-embedded input')).not.toBeNull();
    document.body.lastElementChild?.remove();
  });
});
