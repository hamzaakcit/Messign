import { holdOf, iysHelp, missingWords, otherAttention, recordLines, recordsNote, sentenceOf, siteHelp, tileText, type ConnectionId } from '@/engage/state/words';
import type { ShopState } from '@/engage/settingsApi';
import { at, GOOD, LOST, NONE, NOW, RECORDS_GONE, shop, site } from './helpers/shopState';

/** The one sentence of Settings and the words on its tiles (LW-06). The most serious thing is said, and only what is true. */
const say = (s: ShopState, critical = 0) => sentenceOf(s, critical, NOW);
const tile = (id: ConnectionId, s: ShopState) => tileText(id, s, NOW);

describe('the one sentence', () => {
  it('everything works', () => {
    expect(say(GOOD)).toEqual({ tone: 'good', title: 'Everything works', text: 'I check this all day. If something breaks, I tell you here.' });
    expect(holdOf(GOOD, NOW)).toBeNull();
  });

  it('says who stopped the emails, when, and how many wait', () => {
    const stopped = (by: 'you' | 'admin' | 'messign', email = 0) => say(shop({ sending: 'stopped', stopped: { at: at(30, 14, 20), by }, waiting: { email, other: 0 } }));
    expect(stopped('you')).toMatchObject({ tone: 'red', title: 'You stopped all emails', text: 'That was yesterday at 14:20. No email goes out, not even a reminder. Your pop-ups keep working.', action: { do: 'let-go' } });
    expect(stopped('admin', 1)).toMatchObject({ title: 'An admin stopped all emails', text: 'That was yesterday at 14:20. 1 email waits. Your pop-ups keep working.' });
    expect(stopped('messign', 1200).text).toContain('1,200 emails wait.');
    expect(stopped('messign', 10_001)).toMatchObject({ title: 'Messign stopped all emails', text: expect.stringContaining('More than 10,000 emails wait.') });
  });

  it('stopped comes before everything else that is wrong', () => {
    const s = shop({ sending: 'stopped', stopped: { at: at(31, 9), by: 'you' }, missing: RECORDS_GONE }, { email: LOST, website: { state: 'bad', sites: [site({ state: 'bad', reason: 'proof_ended' })] } });
    expect(say(s, 3).title).toBe('You stopped all emails');
  });

  it('on hold: only when the records of the address are all that is missing, and only for live emails', () => {
    const hold = shop({ missing: RECORDS_GONE, waiting: { email: 12, other: 0 } }, { email: LOST });
    expect(say(hold)).toMatchObject({ tone: 'red', title: 'Your emails are on hold', text: 'A record of your sending address is missing. 12 emails wait. Your pop-ups keep working.', action: { label: 'Show the missing record', do: 'email' } });
    const two = shop({ missing: RECORDS_GONE }, { email: { ...LOST, records: { spf: 'spf_missing', dkim: [], dmarc: 'found' } } });
    expect(say(two)).toMatchObject({ text: expect.stringContaining('2 records of your sending address are missing.'), action: { label: 'Show the missing records' } });
    const old = shop({ missing: RECORDS_GONE }, { email: { state: 'wait', reason: 'check_old' } });
    expect(say(old)).toMatchObject({ title: 'Your emails are on hold', text: expect.stringContaining('have to be checked again'), action: { label: 'Check them now', do: 'email' } });
    const more = shop({ missing: [{ ...RECORDS_GONE[0]!, items: ['dpa_signed', 'email_domain_authenticated'] }] }, { email: LOST });
    expect(say(more)).toMatchObject({ title: 'Your emails cannot go out', list: ['The agreement about your customers’ data is not signed.', 'The records of your sending address are not confirmed.'], action: { do: 'rules' } });
    expect(say(shop({ missing: [...RECORDS_GONE, { code: 'no_budget_cap', message: 'x' }] }, { email: LOST })).title).toBe('Your emails cannot go out');
  });

  it('then pop-ups that are not shown, İYS, and what else needs an admin', () => {
    const lost = site({ state: 'bad', reason: 'proof_ended', proof: { code: 'absent', method: 'dns', endsAt: at(30, 9) } });
    const s = shop({}, { website: { state: 'bad', sites: [site({}), lost] }, iys: { state: 'bad', data: { pullStatus: 'critical' } } });
    expect(say(s, 2)).toMatchObject({ tone: 'red', title: 'Your pop-ups are not shown', text: expect.stringContaining('www.shop.example is yours. Emails are not affected.'), action: { do: 'website' } });
    expect(say(shop({}, { iys: { state: 'bad', data: { pullStatus: 'critical' } } }), 2)).toMatchObject({ title: 'İYS needs a look', text: 'No answer for days.' });
    expect(say(GOOD, 1).title).toBe('One thing needs you');
    expect(say(GOOD, 2).title).toBe('2 things need you');
  });

  it('a new shop is calm: nothing, one, two connected, then ready to turn on', () => {
    const fresh = { sending: 'never' as const, missing: [{ code: 'no_email_account', message: 'x' }] };
    expect(say(shop(fresh, NONE))).toMatchObject({ tone: 'calm', title: 'Nothing is connected yet', text: expect.stringContaining('No email goes out yet.') });
    expect(say(shop(fresh, { ...NONE, website: GOOD.connections.website })).title).toBe('One of three is connected');
    expect(say(shop(fresh, { email: NONE.email })).title).toBe('Two of three are connected');
    // An address that nobody confirmed is not connected.
    expect(say(shop(fresh, { ...NONE, website: { state: 'wait', sites: [site({ state: 'wait', reason: 'unconfirmed' })] } })).title).toBe('Nothing is connected yet');
    expect(say(shop({ sending: 'never' }, { store: NONE.store }))).toMatchObject({ title: 'Your emails are ready', action: { do: 'turn-on' } });
    expect(say(shop({ sending: 'never', missing: [{ code: 'no_budget_cap', message: 'x' }] }))).toMatchObject({ title: 'Emails are not turned on yet', list: ['Your monthly limit is not set.'], action: { do: 'rules' } });
    expect(holdOf(shop({ sending: 'never', missing: fresh.missing }), NOW)).toBeNull();
  });

  it('never says that emails go out while the server does not send, or sends only to a test list', () => {
    for (const sending of ['on', 'never'] as const) {
      const off = say(shop({ sending, sendMode: 'off', missing: [{ code: 'no_budget_cap', message: 'x' }] }));
      expect(off).toMatchObject({ tone: 'calm', title: 'Emails do not go out yet' });
      expect(off.action).toBeUndefined(); // the server would refuse to turn them on
    }
    expect(say(shop({ sendMode: 'sandbox' }))).toMatchObject({ title: 'Messign is in test mode', text: 'Emails go only to the addresses on your test list.' });
    expect(say(shop({ sendMode: 'sandbox', missing: [{ code: 'account_mode_mismatch', message: 'x' }] })).list).toEqual(['Your sending address is set up for real emails, but Messign is in test mode here.']);
  });

  it('works, with something to look at', () => {
    const ending = site({ state: 'wait', reason: 'proof_ending', proof: { code: 'absent', method: 'dns', endsAt: at(4, 9, 0, 0).replace('2026', '2027') } });
    expect(say(shop({}, { website: { state: 'wait', sites: [ending] } }))).toMatchObject({ tone: 'calm', title: 'Your emails go out', text: 'The proof that www.shop.example is yours ends on 4 January 2027. Then your pop-ups stop.', action: { do: 'website' } });
    expect(say(shop({}, { iys: { state: 'wait', data: { pullStatus: 'stale' } } }))).toMatchObject({ text: 'İYS: no answer for a while.', action: { do: 'iys' } });
    expect(say(shop({}, { store: { state: 'wait', reason: 'quiet', lastOrderAt: at(12, 9), lastCartAt: null } })).text).toBe('Your store has sent nothing since 12 December.');
    expect(say(shop({}, { store: { state: 'wait', reason: 'no_order', lastOrderAt: null } })).text).toMatch(/A reminder could reach somebody who already bought/);
    expect(say(shop({}, { website: { state: 'wait', sites: [site({ state: 'wait', reason: 'test_mode' })] } })).text).toMatch(/visitors see no pop-ups/);
    expect(say(shop({}, { store: NONE.store }))).toMatchObject({ tone: 'good', title: 'Your emails go out', text: 'Your store is not connected yet. That is fine.' });
    expect(say(shop({}, { store: NONE.store, website: NONE.website })).text).toBe('Your website and your store are not connected yet. That is fine.');
    expect(say(shop({}, { ...NONE, iys: GOOD.connections.iys })).text).toBe('Your website, your store and your sending address are not connected yet. That is fine.');
  });
});

describe('the tiles', () => {
  it('say when something was last heard: a time today, a day before that', () => {
    expect([tile('website', GOOD), tile('store', GOOD), tile('email', GOOD), tile('iys', GOOD)]).toEqual(['Last visit 08:38', 'Last order 08:28', 'Checked 08:10', 'Everything is reported']);
    expect(tile('store', shop({}, { store: { lastCartAt: at(31, 9) } }))).toBe('Last basket 09:00');
    expect(tile('website', shop({}, { website: { sites: [site({ lastVisitAt: at(30, 23) })] } }))).toBe('Last visit yesterday');
    expect(tile('store', shop({}, { store: { state: 'wait', reason: 'quiet', lastOrderAt: at(12, 9), lastCartAt: null } }))).toBe('Nothing since 12 December');
    expect(tile('store', shop({}, { store: { state: 'wait', reason: 'no_order', lastOrderAt: null } }))).toBe('Baskets arrive, no order yet');
  });
  it('nothing connected', () => {
    for (const id of ['website', 'store', 'email', 'iys'] as const) expect(tile(id, shop({}, NONE))).toBe('Not connected yet');
  });
  it('the website that needs somebody speaks for the others', () => {
    const w = (over: Parameters<typeof site>[0]) => site({ state: 'wait', lastVisitAt: null, ...over });
    const of = (...sites: ReturnType<typeof site>[]) => tile('website', shop({}, { website: { state: 'wait', sites } }));
    expect(of(w({ reason: 'unconfirmed' }))).toBe('Not finished yet');
    expect(of(w({ reason: 'test_mode' }))).toBe('In test, visitors see nothing');
    expect(of(w({ reason: 'no_visit' }))).toBe('Waiting for the first visit');
    expect(of(w({ reason: 'unconfirmed' }), site({}))).toBe('Last visit 08:38');
    expect(of(site({}), w({ reason: 'proof_ending', proof: { code: 'absent', method: 'dns', endsAt: at(31, 23) } }))).toBe('The proof ends today');
    expect(of(site({}), w({ state: 'bad', reason: 'proof_ended' }))).toBe('The proof is gone');
  });
  it('İYS says the most serious thing', () => {
    const i = (data: Record<string, unknown>) => tile('iys', shop({}, { iys: { state: 'wait', data: { pullStatus: 'ok', ...data } } }));
    expect(i({ pullStatus: 'never' })).toBe('Waiting for the first answer');
    expect(i({ late: 2 })).toBe('Some reports are late');
    expect(i({ failed: 1, late: 2 })).toBe('Some reports were refused');
    expect(i({ breached: 1, failed: 1 })).toBe('Some reports were too late');
    expect(i({ pullStatus: 'critical', breached: 1 })).toBe('No answer for days');
    expect(iysHelp({ pullStatus: 'ok', breached: 1, deadlineMissed: 1, late: 1 })).toEqual(['2 unsubscribes did not reach İYS within three working days.', '1 unsubscribe has waited for more than a day.']);
    expect(iysHelp({ pullStatus: 'ok' })).toEqual([]);
  });
});

describe('the records of the address', () => {
  it('name what is missing with everything a colleague needs, and make up no value', () => {
    const lines = recordLines('mail.shop.example', { spf: 'spf_missing', dkim: [{ selector: 's1', code: 'found' }, { selector: 's2', code: 'dkim_missing' }], dmarc: 'dmarc_missing' });
    expect(lines.map((l) => [l.tech, l.ok, l.add.map((a) => `${a.type} ${a.name}`)])).toEqual([
      ['SPF', false, ['TXT mail.shop.example']], ['DKIM', false, ['CNAME s2._domainkey.mail.shop.example']], ['DMARC', false, ['TXT _dmarc.mail.shop.example']],
    ]);
    const note = recordsNote('mail.shop.example', lines);
    expect(note).toContain('Name: s2._domainkey.mail.shop.example\nValue: Your Messign contact has the exact value');
    expect(note).toContain('Name: _dmarc.mail.shop.example\nValue: v=DMARC1; p=none');
  });
  it('a record that is there twice is not asked for again', () => {
    const lines = recordLines('mail.shop.example', { spf: 'spf_multiple', dkim: [], dmarc: 'lookup_failed' });
    expect(lines.flatMap((l) => l.add)).toEqual([]);
    expect(lines.map((l) => l.problem)).toEqual([expect.stringMatching(/There are two of them/), expect.stringMatching(/do not know the name/), expect.stringMatching(/could not reach/)]);
    expect(recordsNote('mail.shop.example', lines)).toContain('SPF: There are two of them.');
  });
  it('a passed check has nothing to add', () => {
    expect(recordLines('x', GOOD.connections.email.records!).every((l) => l.ok && !l.problem && !l.add.length)).toBe(true);
  });
});

it('a server reason without words of its own is shown as it came', () => {
  expect(missingWords({ sendMode: 'live', missing: [{ code: 'something_new', message: 'A new reason.' }, { code: 'readiness_missing', message: 'Items: x', items: ['x'] }] })).toEqual(['A new reason.', 'Items: x']);
});

it('the help for a website names the reason and the way back', () => {
  const ended = (code: string, method: 'dns' | 'file' | null) => siteHelp(site({ reason: 'proof_ended', proof: { code, method, endsAt: at(30, 9) } }), NOW)!;
  expect(ended('absent', 'dns')).toMatch(/because the DNS record is gone\. Visitors see no pop-ups until this is solved\. Put the record back/);
  expect(ended('http_404', 'file')).toMatch(/because the file is gone\..*Put the file back/);
  expect(ended('no_proof', null)).toMatch(/Get a new code in the setup\.$/);
  expect(siteHelp(site({}), NOW)).toBeNull();
});

it('what a tile already shows is not listed again', () => {
  const item = (code: string) => ({ code, severity: 'critical' as const, since: null, data: {} });
  expect(otherAttention([item('email_domain_lost'), item('iys_sync'), item('website_verification_lapsing'), item('bounce_rate_high')]).map((i) => i.code)).toEqual(['bounce_rate_high']);
});
