import { STEP_TYPES, definitionToForm, describeStep, emptyForm, formToDefinition, newStep, stepFits, parseValue, whatsappOrEmailSteps } from '@/engage/journeyForm';

const cart = {
  trigger: { type: 'event', event: 'cart_updated', filter: { field: 'event.total', op: 'gte', value: 100 } },
  exit_when: [{ event: 'order_completed' }],
  re_entry: 'after_exit',
  holdout_percent: 10,
  steps: [
    { id: 'wait-1h', type: 'delay', minutes: 60 },
    { id: 'route', type: 'branch', branches: [{ when: { field: 'attributes.tier', op: 'in', value: ['gold', 'silver'] }, next: 'gold' }], otherwise: 'reminder' },
    { id: 'gold', type: 'message', channel: 'email', template: 'cart-gold', template_version: 2, purpose: 'marketing', next: 'done' },
    { id: 'reminder', type: 'message', channel: 'email', template: 'cart-reminder-1', purpose: 'marketing' },
    { id: 'checkout', type: 'wait_until', event: 'checkout_started', filter: { field: 'event.cart_id', op: 'exists' }, timeout_minutes: 1440, on_timeout: 'exit' },
    { id: 'done', type: 'exit' },
  ],
};
const segment = {
  trigger: { type: 'segment', segment: 'lapsed', segment_version: 3, every_days: 7, at_local_time: '10:00' },
  exit_when: [], re_entry: 'never', holdout_percent: 0,
  steps: [{ id: 'm', type: 'message', channel: 'email', template: 'winback', purpose: 'marketing' }],
};

describe('journey builder form model (WP-20)', () => {
  it('round-trips a definition through the form unchanged (event trigger, filter, branch, pinned template, wait, exit)', () => {
    const r = definitionToForm(cart);
    expect(r.ok).toBe(true);
    if (r.ok) expect(formToDefinition(r.form)).toEqual(cart);
  });

  it('round-trips the scheduled segment trigger and the API trigger', () => {
    const s = definitionToForm(segment);
    expect(s.ok && formToDefinition(s.form)).toEqual(segment);
    const api = { trigger: { type: 'api' }, exit_when: [], re_entry: 'never', holdout_percent: 10, steps: [{ id: 'x', type: 'exit' }] };
    const a = definitionToForm(api);
    expect(a.ok && formToDefinition(a.form)).toEqual(api);
  });

  it('defaults what an older definition leaves out (holdout 10, re-entry never, no exits)', () => {
    const r = definitionToForm({ trigger: { type: 'api' }, steps: [{ id: 'x', type: 'exit' }] });
    expect(r.ok && formToDefinition(r.form)).toMatchObject({ exit_when: [], re_entry: 'never', holdout_percent: 10 });
  });

  it('sends richer definitions to the JSON editor instead of dropping anything', () => {
    const tree = { all: [{ field: 'attributes.a', op: 'exists' }, { field: 'attributes.b', op: 'exists' }] };
    expect(definitionToForm({ ...cart, trigger: { type: 'event', event: 'x', filter: tree } })).toMatchObject({ ok: false, reason: expect.stringMatching(/trigger filter/) });
    expect(definitionToForm({ ...cart, exit_when: [{ event: 'order_completed', filter: { field: 'event.x', op: 'exists' } }] })).toMatchObject({ ok: false, reason: expect.stringMatching(/exit condition/) });
    expect(definitionToForm({ ...cart, steps: [{ id: 'b', type: 'branch', branches: [{ when: tree, next: 'x' }], otherwise: 'x' }] })).toMatchObject({ ok: false });
    expect(definitionToForm({ trigger: { type: 'something_new', x: 1 }, steps: [] })).toMatchObject({ ok: false, reason: expect.stringMatching(/no form/) });
    expect(definitionToForm('nope')).toMatchObject({ ok: false });
  });

  it('reads values the way a marketer types them', () => {
    expect(parseValue('42')).toBe(42);
    expect(parseValue('-1.5')).toBe(-1.5);
    expect(parseValue('true')).toBe(true);
    expect(parseValue('false')).toBe(false);
    expect(parseValue('gold')).toBe('gold');
    expect(parseValue('"42"')).toBe('42');
    expect(parseValue('İstanbul')).toBe('İstanbul');
    // A string that looks like a number keeps its quotes in the form, so it survives a round trip as a string.
    const r = definitionToForm({ ...segment, trigger: { type: 'event', event: 'x', filter: { field: 'event.code', op: 'eq', value: '007' } } });
    expect(r.ok && formToDefinition(r.form)).toMatchObject({ trigger: { filter: { value: '007' } } });
  });

  it('a new form is a sensible start, and new steps get unique ids', () => {
    const f = emptyForm();
    expect(formToDefinition(f)).toMatchObject({ trigger: { type: 'event', event: 'cart_updated' }, holdout_percent: 10, steps: [{ id: 'wait', type: 'delay', minutes: 60 }] });
    const a = newStep('message', f.steps);
    const b = newStep('message', [...f.steps, a]);
    expect(a.id).not.toBe(b.id);
    expect(newStep('wait_until', []).id).toMatch(/^wait-until-/);
  });

  it('a number field left empty or with text becomes NaN in the definition, which the server rejects with a field message', () => {
    const f = emptyForm();
    f.steps[0]!.minutes = 'an hour';
    expect((formToDefinition(f).steps as Array<{ minutes: number }>)[0]!.minutes).toBeNaN();
  });

  it('describes steps in a line', () => {
    expect(describeStep(newStep('delay', []))).toBe('Wait 60 minutes');
    expect(describeStep({ ...newStep('message', []), template: 'hello', templateVersion: '2' })).toBe('Send email "hello" v2 (marketing)');
    expect(describeStep(newStep('exit', []))).toBe('End the journey');
  });
});

describe('the date-attribute trigger (WP-25)', () => {
  const stored = {
    trigger: { type: 'date_attribute', attribute: 'anniversary_date', offset_days: -7, at_local_time: '09:30' },
    exit_when: [], re_entry: 'after_exit', holdout_percent: 10,
    steps: [{ id: 'reminder', type: 'message', channel: 'email', template: 'occasion-reminder', purpose: 'marketing' }, { id: 'done', type: 'exit' }],
  };
  it('opens in the form and saves back to the same definition', () => {
    const r = definitionToForm(stored);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.form.trigger).toMatchObject({ type: 'date_attribute', attribute: 'anniversary_date', offsetDays: '-7', atLocalTime: '09:30' });
    expect(formToDefinition(r.form)).toEqual(stored);
  });
  it('always asks to re-enter, whatever the form says, because the date comes round every year', () => {
    const r = definitionToForm(stored);
    if (!r.ok) throw new Error('expected a form');
    expect(formToDefinition({ ...r.form, reEntry: 'never' })).toMatchObject({ re_entry: 'after_exit' });
    // The other triggers keep what was chosen.
    expect(formToDefinition({ ...r.form, trigger: { ...r.form.trigger, type: 'api' }, reEntry: 'never' })).toMatchObject({ re_entry: 'never' });
  });
  it('sends whole numbers of days, trimmed names and the other fields as typed', () => {
    const r = definitionToForm(stored);
    if (!r.ok) throw new Error('expected a form');
    const def = formToDefinition({ ...r.form, trigger: { ...r.form.trigger, attribute: ' birth_date ', offsetDays: ' 3 ', atLocalTime: ' 08:15 ' } });
    expect(def.trigger).toEqual({ type: 'date_attribute', attribute: 'birth_date', offset_days: 3, at_local_time: '08:15' });
    expect((formToDefinition({ ...r.form, trigger: { ...r.form.trigger, offsetDays: 'a week' } }).trigger as { offset_days: number }).offset_days).toBeNaN();
  });
});

describe('WhatsApp steps (WP-40b)', () => {
  it('a WhatsApp message step round-trips with its channel, and is described as WhatsApp', () => {
    const def = { trigger: { type: 'api' }, exit_when: [], re_entry: 'never', holdout_percent: 10, steps: [{ id: 'wa', type: 'message', channel: 'whatsapp', template: 'cart-wa', purpose: 'marketing' }] };
    const r = definitionToForm(def);
    expect(r.ok && r.form.steps[0]!.channel).toBe('whatsapp');
    expect(r.ok && formToDefinition(r.form)).toEqual(def);
    expect(r.ok && describeStep(r.form.steps[0]!)).toBe('Send WhatsApp "cart-wa" (marketing)');
  });
  it('the WhatsApp-else-email preset is a valid branch: WhatsApp when reachable, email otherwise, both then end', () => {
    const steps = whatsappOrEmailSteps([{ ...newStep('delay', []), id: 'wait' }]);
    const f = { ...emptyForm(), steps: [{ ...newStep('delay', []), id: 'wait' }, ...steps] };
    expect((formToDefinition(f).steps as unknown[]).slice(1)).toEqual([
      { id: 'choose-1', type: 'branch', branches: [{ when: { field: 'reachable.whatsapp', op: 'eq', value: true }, next: 'whatsapp-1' }], otherwise: 'email-1' },
      { id: 'whatsapp-1', type: 'message', channel: 'whatsapp', template: '', purpose: 'marketing', next: 'done-1' },
      { id: 'email-1', type: 'message', channel: 'email', template: '', purpose: 'marketing', next: 'done-1' },
      { id: 'done-1', type: 'exit' },
    ]);
  });
});

describe('a journey for new push subscribers (PX-09)', () => {
  const website = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
  const stored = {
    trigger: { type: 'push_subscribed', website }, exit_when: [], re_entry: 'never', holdout_percent: 0,
    steps: [
      { id: 'hello', type: 'push', title: 'Merhaba', body: 'Iyi ki geldiniz', url: 'https://shop.example/yeni', icon: 'https://cdn.example/i.png', image: 'https://cdn.example/p.png', next: 'wait' },
      { id: 'wait', type: 'delay', minutes: 1440 },
      { id: 'again', type: 'push', title: 'Ilk siparis' },
    ],
  };
  it('round-trips', () => {
    const r = definitionToForm(stored);
    expect(r.ok && formToDefinition(r.form, 'https://shop.example')).toEqual(stored);
    expect(r.ok && describeStep(r.form.steps[0]!)).toBe('Send push "Merhaba", opens https://shop.example/yeni');
  });
  it('takes a page as people write it, and sends one of another website as typed for the server to refuse', () => {
    const f = { ...emptyForm(), trigger: { ...emptyForm().trigger, type: 'push_subscribed' as const, website }, exitEvents: ['order_completed'], steps: [{ ...newStep('push', []), id: 'p', title: ' T ', page: 'yeni' }] };
    expect(formToDefinition(f, 'https://shop.example')).toEqual({
      trigger: { type: 'push_subscribed', website }, exit_when: [], re_entry: 'never', holdout_percent: 0, steps: [{ id: 'p', type: 'push', title: 'T', url: 'https://shop.example/yeni' }] });
    const elsewhere = { ...f, steps: [{ ...f.steps[0]!, page: 'https://other.example/x' }] };
    expect((formToDefinition(elsewhere, 'https://shop.example').steps as Array<{ url: string }>)[0]!.url).toBe('https://other.example/x');
  });
  it('knows which steps fit which journey', () => {
    expect(STEP_TYPES.filter((t) => stepFits(t, 'push_subscribed'))).toEqual(['delay', 'push', 'exit']);
    expect(STEP_TYPES.filter((t) => stepFits(t, 'event'))).toEqual(['delay', 'wait_until', 'branch', 'message', 'code', 'wait_code_end', 'exit']);
  });
});

describe('a journey for pop-up answers (PX-11)', () => {
  const id = (n: number) => `6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6${n}`;
  const stored = {
    trigger: { type: 'popup_answered', website: id(1), popup: id(2) }, exit_when: [{ event: 'order_completed' }], re_entry: 'never', holdout_percent: 0,
    steps: [
      { id: 'give', type: 'code', list: id(3) },
      { id: 'mail', type: 'message', channel: 'email', template: 'signup-code', purpose: 'marketing' },
      { id: 'wait', type: 'wait_code_end', days_before: 2, at_local_time: '10:00', next: 'remind' },
      { id: 'remind', type: 'message', channel: 'email', template: 'signup-code-reminder', purpose: 'marketing' },
    ],
  };
  it('round-trips, and never has a holdout', () => {
    const r = definitionToForm(stored);
    expect(r.ok && formToDefinition(r.form)).toEqual(stored);
    expect(r.ok && formToDefinition({ ...r.form, holdoutPercent: '10' }).holdout_percent).toBe(0);
    expect(r.ok && describeStep(r.form.steps[2]!)).toBe('Wait until 2 day(s) before the code ends, 10:00');
    expect(newStep('wait_code_end', []).id).toBe('wait-code-end-1');
  });
});

describe('a journey for a cart left on the website (PX-10)', () => {
  const website = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
  const stored = { trigger: { type: 'cart_left', website, after_minutes: 90 }, exit_when: [], re_entry: 'after_exit', holdout_percent: 0, steps: [{ id: 'reminder', type: 'push', title: 'Sepetiniz' }] };
  it('round-trips, and takes the steps of a browser', () => {
    const r = definitionToForm(stored);
    expect(r.ok && formToDefinition(r.form, 'https://shop.example')).toEqual(stored);
    expect(STEP_TYPES.filter((t) => stepFits(t, 'cart_left'))).toEqual(['delay', 'push', 'exit']);
  });
});
