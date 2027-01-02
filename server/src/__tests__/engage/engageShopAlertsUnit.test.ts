/** What the people of a shop are told when something breaks (LW-09): the words, when they are said, and the door they leave by. */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { money, shopEmail, shopWords } from '../../engage/ops/shopAlertText.js';
import { newsOf, STILL_AFTER_MS } from '../../engage/ops/shopAlerts.js';
import { appOrigin, staffMail, staffMailReady } from '../../engage/ops/staffMail.js';
import { evaluateRules } from '../../engage/ops/rules.js';
import { DEFAULT_THRESHOLDS as T } from '../../engage/ops/thresholds.js';
import type { Snapshot } from '../../engage/ops/types.js';

const NOW = new Date('2027-01-20T10:00:00Z');
const live = { mode: 'live' as const, sendingOn: true, now: NOW };
type Row = Parameters<typeof newsOf>[0];
const row = (o: Partial<Row> = {}): Row => ({
  id: 'a1', rule: 'email_domain_lost', severity: 'critical', state: 'open', data: { domain: 'shop.example', reasons: ['spf_missing'] },
  shop_told_at: null, shop_told_severity: null, shop_told_times: 0, just_said: false, works: true, ...o,
});
const limit = (spentMinor: number, capMinor = 100_000) => ({ capMinor, spentMinor, currency: 'TRY', renewsOn: '2027-02-01' });
/** Every rule the operators have a line for, which is every rule there is (engageOpsUnit.test.ts). */
const RULES = [...readFileSync(new URL('../../engage/ops/describe.ts', import.meta.url), 'utf8').matchAll(/case '([a-z_]+)'/g)].map((m) => m[1]!);

describe('the monthly limit as something to say', () => {
  const snap = (o: Partial<Snapshot>): Snapshot => ({
    at: NOW, accounts: [], denials: { byCode: {} }, attention: [],
    queue: { sendingOn: true, overdue: 0, oldestOverdueSeconds: 0, staleSending: 0, outboxPending: 0, oldestOutboxSeconds: 0, outboxFailed: 0 }, ...o,
  });
  const rules = (o: Partial<Snapshot>) => evaluateRules(snap(o), T).map((c) => c.rule);
  const at = (spentMinor: number, reached = false, capMinor?: number) => rules({ limit: { ...limit(spentMinor, capMinor), reached } });

  it('is said at four fifths, and again when nothing is left; never both', () => {
    expect(at(79_999)).toEqual([]);
    expect(at(80_000)).toEqual(['limit_near']);
    expect(at(99_990)).toEqual(['limit_near']);
    expect(at(99_990, true)).toEqual(['limit_reached']); // less is left than the next email costs
    expect(at(120_000, true)).toEqual(['limit_reached']);
  });
  it('is not said for a limit of nothing, without a limit, or while nothing is sent', () => {
    expect(at(0, true, 0)).toEqual([]);
    expect(rules({ limit: null })).toEqual([]);
    expect(rules({ limit: { ...limit(100_000), reached: true }, queue: { ...snap({}).queue, sendingOn: false } })).toEqual([]);
  });
});

describe('when something is said', () => {
  it('at the start, once', () => {
    expect(newsOf(row(), live)?.kind).toBe('new');
    expect(newsOf(row({ shop_told_at: new Date(NOW.getTime() - 60_000), shop_told_severity: 'critical', shop_told_times: 1 }), live)).toBeNull();
  });
  it('again when it gets worse, but not when it gets better', () => {
    const told = { rule: 'website_verification_lapsing', data: { origin: 'https://shop.example', closed: true }, shop_told_at: new Date(NOW.getTime() - 60_000), shop_told_times: 1 };
    expect(newsOf(row({ ...told, severity: 'critical', shop_told_severity: 'warning' }), live)?.kind).toBe('new');
    expect(newsOf(row({ ...told, severity: 'warning', shop_told_severity: 'critical' }), live)).toBeNull();
  });
  it('once more after three days, and then never again', () => {
    const told = (ms: number, times: number) => row({ shop_told_at: new Date(NOW.getTime() - ms), shop_told_severity: 'critical', shop_told_times: times });
    expect(newsOf(told(STILL_AFTER_MS - 1, 1), live)).toBeNull();
    expect(newsOf(told(STILL_AFTER_MS, 1), live)?.kind).toBe('still');
    expect(newsOf(told(STILL_AFTER_MS * 3, 2), live)).toBeNull();
  });
  it('a limit is not repeated: there is nothing to repair', () => {
    expect(newsOf(row({ rule: 'limit_reached', severity: 'warning', data: limit(100_000), shop_told_at: new Date(NOW.getTime() - STILL_AFTER_MS * 2), shop_told_severity: 'warning', shop_told_times: 1 }), live)).toBeNull();
  });
  it('when it is over, only to those who heard that it began, and only when it really works', () => {
    const over = { state: 'resolved' as const, shop_told_at: new Date(NOW.getTime() - 60_000), shop_told_severity: 'critical' as const, shop_told_times: 1 };
    expect(newsOf(row(over), live)?.kind).toBe('over');
    expect(newsOf(row({ ...over, works: false }), live)).toBeNull();
    expect(newsOf(row({ ...over, shop_told_at: null, shop_told_times: 0 }), live)).toBeNull();
    expect(newsOf(row({ ...over, rule: 'limit_near', data: limit(80_000) }), live)).toBeNull();
  });
  it('not about the same thing twice in a short time', () => {
    expect(newsOf(row({ just_said: true }), live)).toBeNull();
  });
  it('missing records hold up live emails only: without them nothing is on hold', () => {
    expect(newsOf(row(), { ...live, mode: 'sandbox' })).toBeNull();
    expect(newsOf(row(), { ...live, mode: 'off' })).toBeNull();
    expect(newsOf(row(), { ...live, sendingOn: false })).toBeNull();
  });
});

describe('the words', () => {
  const words = (rule: string, data: Record<string, unknown> = {}, severity = 'critical') => shopWords({ rule, severity, data });
  /** What stays with the operators. A new rule has to be put on one of the two sides on purpose. */
  const OPERATORS_ONLY = ['audit_chain_broken', 'delivery_reports_missing', 'gate_denials_spike', 'messages_stuck', 'provider_failing', 'trigger_outbox_stuck',
    'whatsapp_frequency_limited', 'whatsapp_pacing_holding', 'whatsapp_template_check_failing'];

  it('every rule is either for the shop or, on purpose, for the operators only', () => {
    const silent = RULES.filter((rule) => words(rule, { code: 'company_missing', ...limit(1) }) === null);
    expect(silent.sort()).toEqual(OPERATORS_ONLY.sort());
  });
  it('names what is wrong with the records, and the day the pop-ups stop', () => {
    expect(words('email_domain_lost', { domain: 'shop.example', reasons: ['spf_missing', 'dkim_missing', 'something_new'] })).toMatchObject({
      title: 'Your emails are on hold', button: { label: 'Show me what to do' },
      text: 'Something is wrong with the records of shop.example: there is no SPF record, and a DKIM record is missing. Your emails wait until that is put right. One that waits for more than a day is not sent.',
    });
    expect(words('website_verification_lapsing', { origin: 'https://www.shop.example', expiresAt: '2027-02-03T09:00:00.000Z', closed: false }, 'warning')!.title).toBe('Your pop-ups stop on 3 February');
  });
  it('gives the amounts of the limit as the shop writes them', () => {
    expect(money(124_000, 'TRY')).toBe('1,240 TL');
    expect(money(124_050, 'TRY')).toBe('1,240.50 TL');
    expect(money(5, 'EUR')).toBe('0.05 EUR');
    expect(words('limit_near', limit(80_000), 'warning')!.text).toBe('800 TL of 1,000 TL. At the limit no more emails go out until 1 February.');
  });
  it('a refusal the shop cannot do anything about, or has heard of already, is not theirs', () => {
    expect(words('gate_denials_systemic', { code: 'company_missing', count: 12 })!.text).toBe('12 messages were refused, because your company details or the address for answers are not set. They are not sent later.');
    expect(words('gate_denials_systemic', { code: 'no_rate_card', count: 1200 })!.text).toContain('1,200 messages were refused, because something in the setup of your account is wrong');
    for (const code of ['gate_error', 'gate_unavailable', 'budget_exceeded']) expect(words('gate_denials_systemic', { code, count: 50 })).toBeNull();
  });
  it('İYS and templates only when it is serious', () => {
    for (const rule of ['iys_sync', 'whatsapp_template_unhealthy']) { expect(words(rule, {}, 'warning')).toBeNull(); expect(words(rule)).not.toBeNull(); }
  });
});

describe('the email', () => {
  const domain = { words: shopWords({ rule: 'email_domain_lost', severity: 'critical', data: { domain: 'shop.example', reasons: ['spf_missing'] } })!, kind: 'new' as const };
  const near = { words: shopWords({ rule: 'limit_near', severity: 'warning', data: limit(80_000) })!, kind: 'new' as const };
  const to = { name: 'Ayşe Demir', shop: 'Lilyana', origin: 'https://www.messign.com' };

  it('one for several things, with a button for each and a word about why it came', () => {
    const e = shopEmail([domain, near], to);
    expect(e.subject).toBe('Your emails are on hold (and 1 more)');
    expect(e.text).toContain('Hello Ayşe,');
    expect(e.text).toContain('Show me what to do: https://www.messign.com/marketing?section=settings');
    expect(e.text).toContain('Four fifths of your monthly limit are used');
    expect(e.text).toContain('You get this because you are chosen in Messign for Lilyana, in Settings under People. You can turn it off there.');
    expect(e.html.match(/<a href="https:\/\/www\.messign\.com\/marketing\?section=settings"/g)).toHaveLength(2);
    expect(e.html.match(/<h1/g)).toHaveLength(2);
  });
  it('says that it is still so, and that it is over', () => {
    expect(shopEmail([{ ...domain, kind: 'still' }], to).subject).toBe('Still: Your emails are on hold');
    const over = shopEmail([{ ...domain, kind: 'over' }], to);
    expect(over.subject).toBe('Your sending address works again');
    expect(over.text).not.toContain('on hold');
  });
  it('a name or a shop cannot put anything into the page', () => {
    const e = shopEmail([domain], { ...to, name: '<img src=x> Y', shop: '"><script>alert(1)</script>' });
    expect(e.html).not.toMatch(/<img|<script/);
    expect(e.html).toContain('&lt;script&gt;');
  });
  it('without a name it says hello without one, and never uses an address as a name', () => {
    for (const name of [null, 'ayse@shop.example']) expect(shopEmail([domain], { ...to, name }).text.startsWith('Hello,\n')).toBe(true);
  });
});

describe('the door it leaves by', () => {
  const env = {
    ENGAGE_STAFF_MAIL_REGION: 'eu-central-1', ENGAGE_STAFF_MAIL_ACCESS_KEY_ID: 'AKIATEST', ENGAGE_STAFF_MAIL_SECRET_ACCESS_KEY: 'secret-value',
    ENGAGE_STAFF_MAIL_FROM: 'lucy@messign.example', ENGAGE_PUBLIC_APP_URL: 'https://www.messign.com/anything?x=1',
  } as NodeJS.ProcessEnv;
  const mail = { subject: 's', html: '<p>h</p>', text: 't' };
  const answer = (status: number, body: unknown = { MessageId: 'm1' }) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it('is closed until every value is there', () => {
    expect(staffMailReady(env)).toBe(true);
    for (const k of Object.keys(env)) {
      const without = { ...env, [k]: ' ' };
      expect(staffMailReady(without), k).toBe(false);
      expect(staffMail(without), k).toBeNull();
    }
    expect(staffMailReady({ ...env, ENGAGE_STAFF_MAIL_FROM: 'Lucy <lucy@messign.example>' })).toBe(false);
  });
  it('links only to a secure page, and only to its start', () => {
    expect(appOrigin(env)).toBe('https://www.messign.com');
    for (const v of ['http://www.messign.com', 'javascript:alert(1)', 'www.messign.com', '']) expect(appOrigin({ ENGAGE_PUBLIC_APP_URL: v } as NodeJS.ProcessEnv)).toBeNull();
  });
  it('sends from Messign, with the reply address when there is one', async () => {
    const f = answer(200);
    expect(await staffMail({ ...env, ENGAGE_STAFF_MAIL_REPLY_TO: 'hello@messign.example' }, { fetch: f as unknown as typeof fetch })!('ayse@shop.example', mail, 'k1')).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, { body: string }];
    expect(String(url)).toContain('eu-central-1');
    expect(init.body).toContain('ayse@shop.example');
    expect(init.body).toContain('lucy@messign.example');
    expect(init.body).toContain('hello@messign.example');
    expect(init.body).not.toContain('secret-value');
  });
  it('says no when the provider says no, without throwing and without the address in the log', async () => {
    const said: string[] = [];
    const spies = (['error', 'warn', 'log'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { said.push(JSON.stringify(a)); }));
    try {
      expect(await staffMail(env, { fetch: answer(403, { message: 'no ayse@shop.example' }) as unknown as typeof fetch })!('ayse@shop.example', mail, 'k1')).toBe(false);
      expect(await staffMail(env, { fetch: vi.fn(async () => { throw new Error('ayse@shop.example'); }) as unknown as typeof fetch })!('ayse@shop.example', mail, 'k1')).toBe(false);
      expect(said.length).toBeGreaterThan(0);
      expect(said.join('\n')).not.toContain('ayse@shop.example');
    } finally { spies.forEach((s) => s.mockRestore()); }
  });
  it('does not try an address that is none', async () => {
    const f = answer(200);
    expect(await staffMail(env, { fetch: f as unknown as typeof fetch })!('nobody', mail, 'k1')).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});
