import type { CustomerTrail, TrailDecision, TrailEnrollment, TrailMessage } from '@/engage/customersApi';
import { storyOf, whyStatus } from '@/engage/people/story';
import { ago, dayOf, money, onDay } from '@/engage/people/words';

/** One person's story in plain words (LW-04): each sentence comes from what was recorded, and none of them guesses. */

const NOW = new Date('2026-06-15T12:00:00');
beforeEach(() => { vi.useFakeTimers({ now: NOW }); });
afterEach(() => { vi.useRealTimers(); });

const AT = '2026-06-10T09:00:00.000Z';
const base = (o: Partial<CustomerTrail> = {}): CustomerTrail => ({
  status: 'yes', orders: { count: 0, totals: [] }, identifiers: [], consents: [], suppressions: [], enrollments: [], messages: [], events: [], completeFrom: null,
  profile: {
    id: 'p1', externalId: 'kitap-1', attributes: {}, timezone: null, locale: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: AT, erasedAt: null,
    identifiers: { email: 'a@example.com', phone: null }, consents: {},
  }, ...o,
});
const message = (o: Partial<TrailMessage> = {}): TrailMessage => ({
  id: 'm1', channel: 'email', purpose: 'marketing', status: 'delivered', errorCode: null, createdAt: AT, subject: 'Yeni kitaplar', template: null, renderError: null,
  journey: { enrollmentId: 'e1', journeyKey: 'welcome', stepId: 's1' }, events: [], decisions: [], ...o,
});
const enrollment = (o: Partial<TrailEnrollment> = {}): TrailEnrollment => ({
  id: 'e1', journeyKey: 'welcome', journeyName: 'Welcome', version: 1, status: 'completed', endReason: null, cohort: 'treatment', triggerKind: 'event', enteredAt: AT, endedAt: AT,
  currentStep: 's1', steps: [], ...o,
});
const decision = (code: string, o: Partial<TrailDecision> = {}): TrailDecision => ({ id: 'd1', decision: 'deny', code, reasons: [], sendMode: 'live', createdAt: AT, retryAt: null, consentInForce: null, ...o });
const saidNo = { consentInForce: { id: 'c1', status: 'revoked', source: 'web', recordedAt: AT } };
type Consent = CustomerTrail['consents'][number];
const consent = (o: Partial<Consent> = {}): Consent => ({ id: 'c1', channel: 'email', status: 'granted', source: 'web', recordedAt: AT, evidence: {}, ...o });
const stop = (reason: string, channel = 'email', value = 'a@example.com'): CustomerTrail['suppressions'][number] => ({ channel, value, reason, createdAt: AT });

/** The first line of the story: title and detail. */
const said = (t: CustomerTrail): string => { const s = storyOf(t)[0]!; return s.detail ? `${s.title} | ${s.detail}` : s.title; };
const blocked = (code: string, d: Partial<TrailDecision> = {}, t: Partial<CustomerTrail> = {}, m: Partial<TrailMessage> = {}): string =>
  said(base({ messages: [message({ status: 'blocked', journey: null, decisions: [decision(code, d)], ...m })], ...t }));

describe('messages', () => {
  it.each([
    ['delivered', 'Got “Yeni kitaplar” | From “Welcome”'], ['sent', 'Was sent “Yeni kitaplar” | From “Welcome”'],
    ['bounced', '“Yeni kitaplar” came back | Their address did not take it'], ['failed', '“Yeni kitaplar” could not be sent | Something went wrong on the way'],
    ['queued', '“Yeni kitaplar” is waiting | It has not gone out yet'],
  ])('%s', (status, words) => {
    const t = base({ messages: [message({ status })], enrollments: [enrollment()] });
    expect(said(t)).toBe(words);
  });

  it('without a subject it is called after what it came from, or after its channel', () => {
    expect(said(base({ messages: [message({ subject: null, channel: 'whatsapp' })], enrollments: [enrollment()] }))).toBe('Got the WhatsApp message of “Welcome”');
    expect(said(base({ messages: [message({ subject: null, channel: 'sms', journey: null })] }))).toBe('Got a text message');
    expect(said(base({ messages: [message({ subject: 'Welcome' })], enrollments: [enrollment()] })), 'one name is said once').toBe('Got “Welcome”');
  });

  it('says why a message waits, and until when', () => {
    const wait = (code: string, retryAt: string | null) => said(base({ messages: [message({ status: 'queued', journey: null, decisions: [decision(code, { decision: 'defer', retryAt })] })] }));
    expect(wait('quiet_hours', '2026-06-16T06:00:00')).toBe('“Yeni kitaplar” is waiting | You send nothing at this hour. It goes out tomorrow.');
    expect(wait('account_pacing', null)).toBe('“Yeni kitaplar” is waiting | WhatsApp lets you write to only so many new people a day.');
  });
});

describe('why a message did not go out', () => {
  const NOT = 'Did not get “Yeni kitaplar” | ';
  it.each([
    ['hard_bounce', 'Their address does not work'], ['manual', 'You had stopped emails to them'], ['complaint', 'They had marked an email as spam'],
    ['opt_out', 'They had unsubscribed'], ['erased', 'Their data was deleted once, so this address gets nothing'],
  ])('blocked address: %s', (reason, words) => {
    expect(blocked('suppressed', {}, { suppressions: [stop('hard_bounce', 'whatsapp', '+90'), stop(reason)] })).toBe(NOT + words);
  });

  it('the address they have now counts, not one from before', () => {
    expect(blocked('suppressed', {}, { suppressions: [stop('hard_bounce', 'email', 'old@example.com'), stop('opt_out')] })).toBe(`${NOT}They had unsubscribed`);
    expect(blocked('suppressed', {}, { suppressions: [stop('hard_bounce', 'email', 'old@example.com')] })).toBe(`${NOT}Their address does not work`);
  });

  it('no yes, or a no', () => {
    expect(blocked('no_consent')).toBe(`${NOT}They had not said yes to emails`);
    expect(blocked('no_consent', saidNo, {}, { channel: 'sms' })).toBe(`${NOT}They had said no to text messages`);
    expect(blocked('no_recipient')).toBe(`${NOT}There was no email address`);
    expect(blocked('no_recipient', {}, {}, { channel: 'whatsapp' })).toBe(`${NOT}There was no phone number`);
  });

  it('a reason about the person is the answer, even when the setup was not complete either', () => {
    expect(blocked('readiness_missing', { reasons: [{ code: 'readiness_missing' }, { code: 'no_consent' }] })).toBe(`${NOT}They had not said yes to emails`);
  });

  it.each([
    ['frequency_cap', 'They had just got other messages from you'], ['budget_exceeded', 'Your spending limit for the month was reached'], ['expired', 'It was too late for it by then'],
    ['journey_stopped', 'You had stopped this automatic message'], ['no_longer_needed', 'It was not needed any more by then'],
    ['not_allowlisted', 'Sending was in test mode, and this address was not on the test list'], ['readiness_missing', 'Sending was not completely set up yet'],
    ['render_missing_value', 'Something it says about the person was missing'], ['content_something_new', 'The message itself was not complete'], ['a_code_of_tomorrow', 'Sending was not completely set up yet'],
  ])('%s', (code, words) => { expect(blocked(code)).toBe(NOT + words); });

  it('an order during the night is the reason, whatever else was true by then', () => {
    const reasons = [{ rule: 'journey', code: 'no_longer_needed', event: 'order_completed' }, { rule: 'frequency', code: 'frequency_cap' }];
    expect(blocked('no_longer_needed', { reasons })).toBe(`${NOT}They had already ordered by then`);
  });
  it('the last decision counts, and an old message without one still gets a reason', () => {
    expect(said(base({ messages: [message({ status: 'blocked', journey: null, decisions: [decision('quiet_hours', { decision: 'defer' }), decision('expired')] })] }))).toBe(`${NOT}It was too late for it by then`);
    expect(said(base({ messages: [message({ status: 'blocked', journey: null, errorCode: 'no_consent' })] }))).toBe(`${NOT}They had not said yes to emails`);
  });
});

describe('automatic messages and campaigns', () => {
  const step = (o: Partial<TrailEnrollment['steps'][number]>): TrailEnrollment['steps'][number] => ({ stepId: 's', stepType: 'send_email', status: 'done', outcome: null, startedAt: AT, wakeAt: null, doneAt: AT, messageId: null, ...o });
  it('somebody left out to compare is told apart from somebody who was refused', () => {
    expect(said(base({ enrollments: [enrollment({ cohort: 'holdout', steps: [step({ outcome: 'held_out' })] })] }))).toBe('Did not get “Welcome” | Left out on purpose, to compare');
    expect(storyOf(base({ enrollments: [enrollment({ cohort: 'holdout' })] })), 'not before its time came').toHaveLength(1);
  });

  it('says why one ended early', () => {
    const order = { id: 'o1', name: 'order_completed', occurredAt: '2026-06-09T10:00:00.000Z', receivedAt: AT, properties: {} };
    const ended = (o: Partial<TrailEnrollment>, events: CustomerTrail['events'] = []) => said(base({ enrollments: [enrollment({ status: 'exited', enteredAt: '2026-06-08T09:00:00.000Z', ...o })], events }));
    expect(ended({ endReason: 'exit_event' }, [order])).toBe('“Welcome” stopped | They ordered, so nothing more goes out');
    expect(ended({ endReason: 'exit_event' }, [{ ...order, occurredAt: '2026-06-01T10:00:00.000Z' }]), 'an order before it began is not the reason').toBe('“Welcome” stopped | It was not needed any more');
    expect(ended({ endReason: 'journey_stopped' })).toBe('“Welcome” stopped | It was turned off, so nothing more goes out');
    expect(ended({ endReason: 'code_ended' })).toBe('“Welcome” stopped | Its discount code had ended');
    expect(ended({ status: 'failed', endReason: 'email_account_ambiguous' })).toBe('“Welcome” stopped | Sending was not completely set up yet');
    expect(ended({ status: 'failed', endReason: 'step_limit' })).toBe('“Welcome” stopped | Something went wrong');
    expect(ended({ status: 'completed', endReason: null }), 'one that ran to its end is told by its messages').toBe('Added to your customers');
    expect(ended({ status: 'active', endedAt: null, steps: [step({ status: 'waiting', wakeAt: '2026-06-17T09:00:00' })] })).toBe('“Welcome” has started | The next step is on 17 June');
  });
});

describe('what they agreed to', () => {
  it.each<[Partial<Consent>, string]>([
    [{ evidence: { via: 'popup' } }, 'Said yes to emails | In a form on your website'],
    [{ source: 'import', evidence: { method: 'manual_entry', note: 'paper form' } }, 'Said yes to emails | You wrote: paper form'],
    [{ source: 'import', evidence: { evidence_ref: 'At checkout' } }, 'Said yes to emails | Your file says: At checkout'],
    [{ source: 'api', channel: 'whatsapp' }, 'Said yes to WhatsApp messages | Your store says so'],
    [{ status: 'revoked', source: 'unsubscribe_link' }, 'Unsubscribed | With the link in an email'],
    [{ status: 'revoked', source: 'stop_keyword', channel: 'sms' }, 'Asked for no more text messages | In an answer to you'],
    [{ status: 'revoked', source: 'import', evidence: { method: 'stopped_in_app' } }, 'You stopped emails to them'],
    [{ status: 'revoked', source: 'import', evidence: { reason: 'the shop has no yes for this customer' } }, 'No emails until they say yes | Your file has no yes from them'],
    [{ status: 'revoked', source: 'import' }, 'Said no to emails | From your file'],
  ])('%j', (c, words) => { expect(said(base({ consents: [consent(c)] }))).toBe(words); });
});

describe('what they did', () => {
  const event = (name: string, day: number, properties: Record<string, unknown> = {}, hour = 9): CustomerTrail['events'][number] => ({ id: `${name}${day}${hour}`, name, occurredAt: `2026-06-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00.000Z`, receivedAt: AT, properties });
  const titles = (events: CustomerTrail['events'], orders = 0) => storyOf(base({ events, orders: { count: orders, totals: [] } })).slice(0, -1).map((s) => (s.detail ? `${s.title} | ${s.detail}` : s.title));

  it('orders with what they paid, and the first one only when it is surely the first', () => {
    const orders = [event('order_completed', 12, { total: 1250, currency: 'TRY' }), event('order_completed', 3, { total: '89.9', currency: 'EUR' })];
    expect(titles(orders, 2)).toEqual(['Ordered for 1,250 TL', 'Ordered for 89.90 EUR | Their first order']);
    expect(titles(orders, 30), 'the oldest shown is not the oldest there is').toEqual(['Ordered for 1,250 TL', 'Ordered for 89.90 EUR']);
    expect(titles([event('order_completed', 3)], 5)).toEqual(['Ordered']);
  });

  it('a cart is one line a day, looking at products is none, and an event of the store has its name', () => {
    expect(titles([event('cart_updated', 5, {}, 11), event('cart_updated', 5, {}, 10), event('checkout_started', 5), event('cart_updated', 4), event('product_viewed', 4), event('profile_attribute_changed', 3), event('gift_card_used', 2)]))
      .toEqual(['Filled their cart', 'Started to check out', 'Filled their cart', 'Your store sent “gift card used”']);
  });

  it('starts with how they came, and tells a changed address and a spam mark', () => {
    const t = base({
      identifiers: [{ type: 'email', value: 'old@example.com', active: false, firstSeenAt: AT, deactivatedAt: AT }], suppressions: [stop('complaint')],
      profile: { ...base().profile, externalId: 'popup_lead_0b8e1c5e-1111-4222-8333-444455556666' },
    });
    expect(storyOf(t).map((s) => s.title).sort()).toEqual(['Left their details on your website', 'Marked an email as spam', 'Their email address changed']);
  });

  it('ends where the records are not complete any more', () => {
    const t = base({ events: [event('order_completed', 12), event('order_completed', 3)], consents: [consent({ recordedAt: '2026-06-05T09:00:00Z' })], completeFrom: '2026-06-05T09:00:00.000Z' });
    expect(storyOf(t).map((s) => s.kind)).toEqual(['order', 'yes']);
  });

  it('is newest first', () => {
    const t = base({ messages: [message({ createdAt: '2026-06-01T09:00:00Z', journey: null })], consents: [consent({ recordedAt: '2026-06-05T09:00:00Z' })], events: [event('order_completed', 3)] });
    expect(storyOf(t).map((s) => s.kind)).toEqual(['yes', 'order', 'got', 'joined']);
  });
});

describe('the short answer', () => {
  const no = ' They get no emails from you any more.';
  it.each<[string, Partial<CustomerTrail>, string]>([
    ['yes on the website', { consents: [consent()] }, 'They said yes on 10 June, on your website.'],
    ['yes in a file', { consents: [consent({ source: 'import', recordedAt: '2025-03-14T09:00:00Z' })] }, 'They said yes on 14 March 2025, your file says.'],
    ['never asked', { status: 'ask' }, 'You cannot send them campaigns until they say yes.'],
    ['no address', { status: 'none' }, 'There is nowhere to send an email to.'],
    ['bad address', { status: 'bad', suppressions: [stop('hard_bounce')] }, 'An email came back on 10 June. Nothing is sent to this address any more.'],
    ['spam', { status: 'no', suppressions: [stop('complaint')] }, `They marked an email as spam on 10 June.${no}`],
    ['stopped by the shop', { status: 'no', consents: [consent({ status: 'revoked', source: 'import', evidence: { method: 'stopped_in_app' } })], suppressions: [stop('manual')] }, `You stopped it on 10 June.${no}`],
    ['unsubscribed', { status: 'no', consents: [consent({ status: 'revoked', source: 'unsubscribe_link' })], suppressions: [stop('opt_out')] }, `They unsubscribed on 10 June.${no}`],
    ['no in a file', { status: 'no', consents: [consent({ status: 'revoked', source: 'import' })] }, `They said no on 10 June, your file says.${no}`],
    ['blocked with no answer on record', { status: 'no', suppressions: [stop('manual')] }, `It was stopped on 10 June.${no}`],
  ])('%s', (_name, t, words) => { expect(whyStatus(base(t))).toBe(words); });
});

describe('days and money', () => {
  it('counts calendar days, not 24 hours', () => {
    expect([dayOf('2026-06-15T00:05:00'), dayOf('2026-06-14T23:55:00'), dayOf('2026-06-16T00:05:00'), dayOf('2026-06-13T12:00:00'), dayOf('2025-12-31T12:00:00'), dayOf('2025-12-01T12:00:00')])
      .toEqual(['Today', 'Yesterday', 'Tomorrow', '13 June', '31 December', '1 December 2025']);
    expect([onDay('2026-06-15T00:05:00'), onDay('2026-06-13T12:00:00')]).toEqual(['today', 'on 13 June']);
    expect(['2026-06-15T01:00:00', '2026-06-14T12:00:00', '2026-06-10T12:00:00', '2026-05-15T12:00:00', '2026-01-15T12:00:00', '2025-05-15T12:00:00', '2023-05-15T12:00:00'].map((d) => ago(d)))
      .toEqual(['today', 'yesterday', '5 days ago', '4 weeks ago', '5 months ago', 'over a year ago', 'over two years ago']);
    expect([money(1250, 'TRY'), money(0.5, 'EUR'), money(3, null)]).toEqual(['1,250 TL', '0.50 EUR', '3']);
  });
});
