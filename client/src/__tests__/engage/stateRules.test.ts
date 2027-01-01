import { emailsFor, hourChoices, limitProblem, limitText, oftenChoices, oftenText, oftenWords, parseAmount, quietText } from '@/engage/state/rules';
import { holdOf, quietNow, sentenceOf } from '@/engage/state/words';
import type { ShopState } from '@/engage/settingsApi';
import { GOOD, NOW, RECORDS_GONE, shop } from './helpers/shopState';

/** The three rules in words (LW-07), what somebody types as money, and when the rules are the one sentence of Settings. */
type Rules = ShopState['rules'];
const rules = (over: Partial<Rules> = {}): Rules => ({ ...GOOD.rules, ...over });
const limit = (over: Partial<NonNullable<Rules['limit']>> = {}): Partial<Rules> => ({ limit: { ...GOOD.rules.limit!, ...over } });
const withRules = (over: Partial<Rules>, rest: Parameters<typeof shop>[0] = {}): ShopState => shop({ ...rest, rules: rules(over) });

describe('money that somebody types', () => {
  it.each([
    ['1500', 150_000], ['1,500', 150_000], ['1.500', 150_000], ['1 500', 150_000], ['1.500,50', 150_050], ['1,500.50', 150_050], ['1500,5', 150_050], ['1500.05', 150_005],
    ['12.345.678', 1_234_567_800], ['0', 0], ['0,40', 40], ['1.500 TL', 150_000], ['₺250', 25_000], ['250 try', 25_000], ['1.50', 150], ['007', 700],
  ])('%s', (typed, minor) => { expect(parseAmount(typed)).toBe(minor); });
  it.each(['', '  ', 'a lot', '-5', '1,50,0', '1.5000', '1,500,50', '1.500.50', '12,34.56', '1e5', '1500 USD', '5%', '99999999999999999'])('"%s" is not an amount', (typed) => { expect(parseAmount(typed)).toBeNull(); });
});

describe('the monthly limit', () => {
  it('says how much is used, and since when', () => {
    expect(limitText(rules())).toBe('1,500 TL. 224 TL used in December');
    expect(limitText(rules(limit({ spentMinor: 0, renewsOn: '2027-02-01' })))).toBe('1,500 TL. Nothing used in January yet');
    expect(limitText(rules(limit({ spentMinor: 150_000, reached: true, renewsOn: '2027-02-01' })))).toBe('1,500 TL is reached. Emails go out again on 1 February');
    expect(limitText(rules({ limit: null }))).toBe('Not set yet. No email goes out without one');
  });
  it('the number of emails is rounded down, and missing where it cannot be known', () => {
    const price = { unitMinor: 5, currency: 'TRY' };
    expect([495, 499, 4_999, 21_935].map((m) => emailsFor(m, price, 'TRY'))).toEqual(['99', '99', '990', '4,300']);
    expect(emailsFor(-20, price, 'TRY')).toBe('0');
    expect(emailsFor(5_000, null, 'TRY')).toBeNull();
    expect(emailsFor(5_000, { unitMinor: 0, currency: 'TRY' }, 'TRY')).toBeNull();
    expect(emailsFor(5_000, { unitMinor: 5, currency: 'USD' }, 'TRY')).toBeNull();
  });
  it('refuses what would stop every email at once, and says why', () => {
    const why = (minor: number | null, r = rules()) => limitProblem(minor, 'TRY', r);
    expect(why(null)).toMatch(/for example 1,500/);
    expect(why(0)).toMatch(/Stop all emails/);
    expect(why(22_400)).toBe('You already used 224 TL this month. Choose more than that.');
    expect(why(22_405)).toBeNull();
    expect(why(4, rules({ limit: null }))).toMatch(/single email/);
    expect(why(5, rules({ limit: null }))).toBeNull();
    expect(why(100, rules(limit({ currency: 'USD' })))).toBeNull(); // what was used in another currency cannot be compared
  });
});

describe('quiet at night, and how often', () => {
  it('in one line', () => {
    expect(quietText(rules())).toBe('No campaigns or reminders between 21:00 and 09:00. They go out at 09:00');
    expect(quietText(rules({ quiet: null }))).toBe('Off. Emails can go out at any hour');
    expect(oftenText(rules())).toBe('At most three emails a week for each person');
  });
  it('an unusual rule from before is said and stays a choice', () => {
    expect([{ max: 1, windowHours: 168 }, { max: 7, windowHours: 168 }, { max: 4, windowHours: 72 }, { max: 1, windowHours: 24 }, { max: 2, windowHours: 336 }, { max: 2, windowHours: 1 }, { max: 2, windowHours: 30 }].map(oftenWords)).toEqual([
      'one email a week', '7 emails a week', '4 emails in 3 days', '1 email a day', '2 emails in 2 weeks', '2 emails an hour', '2 emails in 30 hours',
    ]);
    expect(oftenChoices({ max: 3, windowHours: 168 }).map((c) => c.max)).toEqual([1, 2, 3, 5]);
    expect(oftenChoices({ max: 3, windowHours: 72 })).toHaveLength(5);
    expect(oftenChoices({ max: 3, windowHours: 72 }).pop()).toEqual({ max: 3, windowHours: 72 });
    expect(hourChoices('21:00')).toHaveLength(24);
    expect(hourChoices('21:30').slice(20, 23)).toEqual(['20:00', '21:00', '21:30']);
  });
});

describe('the rules in the one sentence', () => {
  const say = (s: ShopState) => sentenceOf(s, 0, NOW);
  const full = limit({ spentMinor: 149_998, reached: true });

  it('the limit is reached: says until when, and that nothing is sent later', () => {
    expect(say(withRules(full))).toEqual({
      tone: 'red', title: 'Your monthly limit is reached',
      text: '1,499.98 TL of 1,500 TL are used. No email goes out until 1 January, and what is due before then is not sent later. Your pop-ups keep working.',
      action: { label: 'Raise the limit', do: 'limit' },
    });
  });
  it('but not while emails are off anyway, and not before what is missing', () => {
    expect(holdOf(withRules(full, { sendMode: 'off' }), NOW)).toBeNull();
    expect(holdOf(withRules(full, { sending: 'never' }), NOW)).toBeNull();
    expect(say(withRules(full, { sending: 'stopped', stopped: null })).title).toBe('All emails are stopped');
    expect(say(withRules(full, { missing: [{ code: 'no_rate_card', message: 'x' }] })).title).toBe('Your emails cannot go out');
  });
  it('from four fifths on it is worth a look', () => {
    expect(say(withRules(limit({ spentMinor: 119_999 }))).title).toBe('Everything works');
    expect(say(withRules(limit({ spentMinor: 120_000 })))).toMatchObject({ tone: 'calm', title: 'Your emails go out', text: '1,200 TL of 1,500 TL are used this month. At the limit no more emails go out until 1 January.', action: { do: 'limit' } });
  });
  it('the button leads to the first thing somebody can do', () => {
    const needs = (...codes: string[]) => say(shop({ missing: codes.map((code) => ({ code, message: 'x' })) })).action;
    expect(needs('no_email_account', 'no_rate_card', 'no_budget_cap')).toEqual({ label: 'Set the limit', do: 'limit' });
    expect(needs('currency_mismatch')).toEqual({ label: 'Set the limit again', do: 'limit' });
    expect(needs('no_email_account', 'no_rate_card')).toEqual({ label: 'Set the price', do: 'rules' });
    expect(needs('no_email_account')).toEqual({ label: 'Show the address', do: 'email' });
    expect(needs('public_links_missing')).toEqual({ label: 'Open more settings', do: 'rules' });
    expect(say(shop({ missing: [{ code: 'currency_mismatch', message: 'x' }] })).list).toEqual(['Your monthly limit and the price of an email are in different currencies.']);
  });
  it('that it is night is no problem: a line, and only while emails go out', () => {
    const night = { quiet: { start: '21:00', end: '09:00', now: true } };
    const here = 'Europe/Istanbul';
    expect(say(withRules(night)).title).toBe('Everything works');
    expect(quietNow(withRules(night), here)).toBe('It is quiet until 09:00. Campaigns and reminders go out then.');
    expect(quietNow(withRules(night), 'Europe/Berlin')).toBe('It is quiet until 09:00, Istanbul time. Campaigns and reminders go out then.');
    expect(quietNow(GOOD, here)).toBeNull();
    for (const off of [{ sending: 'never' as const }, { sendMode: 'off' as const }, { missing: RECORDS_GONE }]) expect(quietNow(withRules(night, off), here)).toBeNull();
    expect(quietNow(withRules({ ...night, ...full }), here)).toBeNull();
  });
});
