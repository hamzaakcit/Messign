import type { JourneyResults } from '@/engage/builderApi';
import type { WorkItem, WorkNumber } from '@/engage/work/workApi';
import { asksFor, figureOf, holdFor, kindOf, outcomeOf, partOf, partsOf, said, showMore, standing, summary, type Around } from '@/engage/work/words';
import { at, GOOD, NOW, RECORDS_GONE, shop } from './helpers/shopState';

/** How the things on the Campaigns page are said (LW-11): the part they are in, one line, one number. */

const work = (kind: WorkItem['kind'], state: WorkItem['state'], o: Partial<WorkItem> = {}): WorkItem => ({
  kind, id: 'w1', name: 'Gift guide', state, channel: kind === 'popup' ? null : kind === 'notification' ? 'push' : 'email', at: at(12, 10), endsAt: null, changed: false,
  site: kind === 'popup' || kind === 'notification' ? { id: 's1', origin: 'https://www.shop.example' } : null, hidden: null, journeyId: 'j1', audience: null, compared: false,
  templateId: null, segmentId: null, asks: false, ready: null, ...o,
});
const around = (o: Partial<Around> = {}): Around => ({ shop: GOOD, pushHold: null, now: NOW, ...o });
const line = (w: WorkItem, o?: Partial<Around>): string => said(w, around(o)).text;
const number = (o: Partial<WorkNumber> = {}): WorkNumber => ({ people: 0, week: 0, waiting: 0, acted: 0, actedWeek: 0, ...o });
const results = (treatment: [number, number], holdout: [number, number], significant = true): JourneyResults => ({
  conversion: {
    treatment: { n: treatment[1], converted: treatment[0] }, holdout: { n: holdout[1], converted: holdout[0] },
    uplift: { difference: treatment[0] / treatment[1] - holdout[0] / holdout[1], significant },
  },
} as unknown as JourneyResults);

describe('the three parts', () => {
  it('everything is in exactly one, and what Lucy is making does not wait for anybody', () => {
    const parts = { waiting: ['failed', 'draft', 'stuck'], running: ['making', 'later', 'going', 'on', 'off'], finished: ['sent', 'ended', 'stopped', 'not_sent'] } as const;
    for (const [part, states] of Object.entries(parts)) for (const state of states) expect(partOf(work('email', state)), state).toBe(part);
  });

  it('what needs somebody and what moves comes first, and the newest first among equals', () => {
    const named = (name: string, state: WorkItem['state'], day: number | null) => work('email', state, { id: name, name, at: day === null ? null : at(day, 10) });
    const { waiting, running, finished } = partsOf([
      named('old draft', 'draft', 1), named('new draft', 'draft', 9), named('stuck', 'stuck', 2), named('no date', 'draft', null),
      named('off', 'off', 30), named('on', 'on', 3), named('going', 'going', 4), named('later', 'later', 31), named('making', 'making', 31),
      named('sent', 'sent', 5), named('stopped', 'stopped', 7), named('ended', 'ended', 6),
    ]);
    expect(waiting.map((w) => w.name)).toEqual(['stuck', 'new draft', 'old draft', 'no date']);
    expect(running.map((w) => w.name)).toEqual(['going', 'making', 'later', 'on', 'off']);
    expect(finished.map((w) => w.name)).toEqual(['stopped', 'ended', 'sent']);
  });

  it('the sentence under the title', () => {
    const say = (waiting: number, running: number, isAdmin = true) => summary({ waiting, running }, isAdmin);
    expect([say(1, 2), say(3, 1), say(12, 0), say(0, 4), say(0, 0)]).toEqual([
      'One thing waits for you, two are running.', 'Three things wait for you, one is running.', '12 things wait for you, nothing is running.',
      'Nothing waits for you, four are running.', 'Nothing waits for you, and nothing is running.',
    ]);
    expect([say(3, 0, false), say(3, 1, false), say(3, 6, false)], 'nothing waits for somebody who cannot change it').toEqual(['Nothing is running.', 'One thing is running.', 'Six things are running.']);
    expect([showMore(1, 'more'), showMore(3, 'more'), showMore(1, 'older'), showMore(14, 'older')]).toEqual(['Show one more', 'Show three more', 'Show one older one', 'Show 14 older ones']);
  });
});

describe('where it stands', () => {
  it('in one line, for every kind and state', () => {
    const lines: Array<[WorkItem, string]> = [
      [work('design', 'making'), 'Lucy is working on it. This takes a minute or two'], [work('design', 'failed'), 'Lucy could not finish this one'],
      [work('design', 'draft'), 'Not finished yet'], [work('design', 'draft', { templateId: 't1' }), 'The design is ready. Nobody has got it yet'],
      [work('automatic', 'draft'), 'Not turned on yet'], [work('popup', 'draft'), 'Not on your website yet'], [work('notification', 'draft'), 'Not sent yet'],
      [work('email', 'stuck'), 'It stopped on the way, and some people have not got it yet'], [work('email', 'going'), 'On its way'],
      [work('notification', 'later', { at: at(4, 9, 0, 0).replace('2026', '2027') }), 'Goes out on 4 January at 09:00'],
      [work('popup', 'later', { at: at(31, 18) }), 'Goes live today at 18:00'],
      [work('popup', 'on'), 'Live on your website since 12 December'], [work('popup', 'on', { endsAt: at(31, 18) }), 'Live on your website until today at 18:00'],
      [work('automatic', 'on'), 'On since 12 December'], [work('automatic', 'on', { at: null }), 'On'],
      [work('automatic', 'off'), 'Turned off. Nobody gets it'], [work('popup', 'off'), 'Paused. Nobody sees it'], [work('notification', 'off'), 'Paused. Nobody else gets it'],
      [work('email', 'sent'), 'Sent on 12 December'], [work('email', 'sent', { at: at(31, 8) }), 'Sent today'], [work('popup', 'ended'), 'Ended on 12 December'],
      [work('email', 'stopped'), 'Stopped on 12 December'], [work('email', 'not_sent'), 'Not sent. Nobody could get it'],
    ];
    for (const [w, text] of lines) expect(line(w), `${w.kind} ${w.state}`).toBe(text);
  });

  it('never says "on" for something that reaches nobody, and knows where to change it', () => {
    const stopped = shop({ sending: 'stopped', stopped: { at: at(31, 9), by: 'you' } });
    expect(said(work('email', 'going'), around({ shop: stopped }))).toEqual({ mark: 'hold', text: 'On hold. You stopped all emails' });
    expect(holdFor(work('automatic', 'on', { channel: 'whatsapp' }), around({ shop: stopped }))).toMatchObject({ where: 'settings' });
    expect(line(work('automatic', 'on'), { shop: shop({ sending: 'never' }) })).toBe('On hold. Your emails are not turned on yet');
    expect(holdFor(work('automatic', 'on'), around({ shop: shop({ sendMode: 'off' }) }))).toEqual({ text: 'Messign has not turned on sending here', where: null });
    for (const [hidden, text] of [['website_off', 'Your website is turned off here'], ['website_unverified', 'Your website has to be confirmed again'], ['website_test_mode', 'Your website is still in test mode']] as const) {
      expect(said(work('popup', 'on', { hidden }), around())).toEqual({ mark: 'hold', text: `Nobody sees it. ${text}` });
      expect(holdFor(work('popup', 'on', { hidden }), around())?.where).toBe('site-setup');
    }
    expect(line(work('notification', 'later'), { pushHold: 'tenant_send_disabled' })).toBe('On hold. Sending is off for your shop');
    expect(holdFor(work('notification', 'going'), around({ pushHold: 'send_mode_off' }))?.where).toBeNull();
  });

  it('holds only what it is about', () => {
    const gone = around({ shop: shop({ missing: RECORDS_GONE }) });
    expect(holdFor(work('automatic', 'on'), gone)).not.toBeNull();
    expect(holdFor(work('automatic', 'on', { channel: 'whatsapp' }), gone), 'the records are about emails').toBeNull();
    const stopped = around({ shop: shop({ sending: 'stopped', stopped: { at: at(31, 9), by: 'you' } }) });
    for (const w of [work('popup', 'on'), work('email', 'sent'), work('automatic', 'off'), work('design', 'draft'), work('notification', 'going')]) expect(holdFor(w, stopped), `${w.kind} ${w.state}`).toBeNull();
    expect(holdFor(work('automatic', 'on'), around({ shop: undefined })), 'nothing is claimed before the shop is known').toBeNull();
  });

  it('the word above the title', () => {
    const word = (w: WorkItem, o?: Partial<Around>): string => standing(w, around(o));
    expect([word(work('popup', 'on')), word(work('automatic', 'on')), word(work('automatic', 'off')), word(work('popup', 'off')), word(work('email', 'sent')), word(work('email', 'stuck'))])
      .toEqual(['Live', 'On', 'Turned off', 'Paused', 'Finished', 'Waits for you']);
    expect([word(work('popup', 'on', { hidden: 'website_off' })), word(work('email', 'going'), { shop: shop({ sending: 'never' }) })]).toEqual(['Nobody sees it', 'On hold']);
    expect([kindOf(work('email', 'sent', { channel: 'whatsapp' })), kindOf(work('design', 'draft')), kindOf(work('automatic', 'on', { channel: 'whatsapp' }))]).toEqual(['WhatsApp', 'Email', 'Runs by itself']);
  });
});

describe('the one number', () => {
  const figure = (w: WorkItem, n?: Partial<WorkNumber>, r?: JourneyResults) => figureOf(w, { ...(n && { number: number(n) }), ...(r && { results: r }), now: NOW });

  it('an email that was compared says whether it helped, both sides out of the same round number', () => {
    const email = work('email', 'sent', { compared: true });
    expect(figure(email, undefined, results([135, 2180], [25, 1000]))).toEqual({ big: 'It helped', small: '62 of 1,000 ordered, 25 without it', words: true, good: true });
    expect(figure(email, undefined, results([39, 1000], [33, 1000], false))).toMatchObject({ big: 'Too close to say', good: false });
    expect(figure(email, undefined, results([10, 1000], [40, 1000]))).toMatchObject({ big: 'It did not help', good: false });
    expect(outcomeOf(results([12, 120], [3, 40], false))).toEqual({ verdict: 'close', base: 100, got: 10, without: 8, leftOut: 40 });
    expect(outcomeOf(results([12, 120], [0, 0])).verdict, 'nobody was left out yet').toBe('early');
  });

  it('asks for the comparison only when three days have gone by, and never claims anything before', () => {
    const fresh = work('email', 'sent', { compared: true, at: at(29, 10) });
    expect([asksFor(fresh, NOW), asksFor(work('email', 'sent', { compared: true }), NOW), asksFor(work('email', 'sent'), NOW)]).toEqual([null, 'results', 'number']);
    expect(figure(fresh, undefined, results([135, 2180], [25, 1000]))).toEqual({ big: 'Too early to say', small: 'A fair answer takes three days', words: true });
    for (const w of [work('design', 'draft'), work('popup', 'later'), work('email', 'going'), work('email', 'not_sent'), work('notification', 'draft')]) expect(asksFor(w, NOW), `${w.kind} ${w.state}`).toBeNull();
    for (const w of [work('popup', 'on'), work('automatic', 'off'), work('notification', 'going')]) expect(asksFor(w, NOW)).toBe('number');
  });

  it('something that runs is said by the week, and by all time when the week was quiet', () => {
    expect(figure(work('automatic', 'on'), { people: 412, week: 31 })).toEqual({ big: '31', small: 'people got it this week' });
    expect(figure(work('automatic', 'on'), { people: 412, week: 1 })).toEqual({ big: '1', small: 'person got it this week' });
    expect(figure(work('automatic', 'on'), { people: 412 })).toEqual({ big: '412', small: 'people got it, none this week' });
    expect(figure(work('automatic', 'on'), {})).toEqual({ big: 'Nobody has got it yet', words: true });
    expect(figure(work('popup', 'on', { asks: true }), { people: 900, week: 90, acted: 50, actedWeek: 4 })).toEqual({ big: '4', small: 'new sign-ups this week' });
    expect(figure(work('popup', 'on'), { people: 900, week: 90 })).toEqual({ big: '90', small: 'people saw it this week' });
  });

  it('something finished is said in all', () => {
    expect(figure(work('email', 'sent'), { people: 1940 })).toEqual({ big: '1,940', small: 'people got it' });
    expect(figure(work('notification', 'sent'), { people: 1020, acted: 84 })).toEqual({ big: '1,020', small: 'people got it, 84 pressed it' });
    expect(figure(work('popup', 'ended', { asks: true }), { people: 6100, acted: 1 })).toEqual({ big: '1', small: 'sign-up' });
    expect(figure(work('email', 'stopped'), {})).toEqual({ big: 'Nobody got it', words: true });
    expect(figure(work('notification', 'going'), {})).toEqual({ big: 'Just started', words: true });
    expect(figure(work('email', 'going', { audience: 12840 }))).toEqual({ big: '12,840', small: 'people on the list' });
    expect(figure(work('automatic', 'on')), 'no number yet, so none is shown').toBeNull();
  });
});
