import { NO_ANSWERS, asksForCode, guidedBrief, type BriefAnswers } from '@/engage/popupEditor/guidedBrief';
import { BRIEF_MAX, briefProblem } from '@/engage/copyDraftText';
import type { AiShoppingDay } from '@/engage/websiteApi';

const TODAY = '2026-12-30';
const DAYS: AiShoppingDay[] = [
  { id: 'valentines-day', name: "Valentine's Day", when: '14 February 2027', about: '', sale: false, line: "Occasion: Valentine's Day (in Turkish: Sevgililer Günü), 14 February 2027. Gift ideas." },
  { id: 'black-friday', name: 'Black Friday', when: '26 November 2027', about: '', sale: true, line: 'Occasion: Black Friday, 26 November 2027. The Black Friday sale.' },
];
const make = (over: Partial<BriefAnswers>) => guidedBrief({ ...NO_ANSWERS, ...over }, DAYS, TODAY);

describe('the guided description', () => {
  it('is ready without a single answer, and promises nothing', () => {
    const r = make({});
    expect(r).toMatchObject({ goal: 'email', audience: null, problem: null });
    expect(r.brief).toContain('There is no discount');
    expect(briefProblem(r.brief)).toBeNull();
  });

  it('puts every answer into the text that the AI reads', () => {
    const r = make({ goal: 'code', offer: 'percent', amount: '10', code: ' YENI10 ', until: '2027-02-14', day: 'valentines-day', tone: 'warm', audience: 'new', about: 'Light colors' });
    expect(r).toMatchObject({ goal: 'code', audience: 'new', problem: null });
    for (const part of ['10% off', 'The code is YENI10.', 'ends on 14 February 2027', 'Sevgililer Günü', 'warm and personal', 'first time', 'Light colors']) expect(r.brief).toContain(part);
  });

  it('a pop-up for notifications gives no offer and no code, whatever was chosen before', () => {
    const r = make({ goal: 'push', offer: 'percent', amount: '99', code: 'OLD99', until: '2020-01-01' });
    expect(r.problem).toBeNull();
    expect(r.brief).toContain('Do not promise a discount');
    expect(r.brief).not.toMatch(/99|2020/);
    expect(asksForCode({ ...NO_ANSWERS, goal: 'push', offer: 'percent' })).toBe(false);
  });

  it('an answer that is no longer asked for does not stay in the text', () => {
    expect(make({ goal: 'email', offer: 'none', code: 'OLD99', amount: '99', until: '2027-01-01' }).brief).not.toMatch(/99|January/);
    expect(make({ offer: 'shipping', code: 'OLD99' }).brief).not.toContain('OLD99');
  });

  it.each<[string, Partial<BriefAnswers>, RegExp]>([
    ['nothing to announce', { goal: 'tell' }, /Choose a day/],
    ['a sale day without an offer', { day: 'black-friday' }, /expect an offer on Black Friday/],
    ['no percent', { offer: 'percent' }, /from 1 to 100/],
    ['too many percent', { offer: 'percent', amount: '120' }, /from 1 to 100/],
    ['no percent at all', { offer: 'percent', amount: '0' }, /from 1 to 100/],
    ['words as an amount', { offer: 'amount', amount: 'ten' }, /amount in TL/],
    ['an unnamed gift', { offer: 'gift' }, /what the gift is/],
    ['no code', { goal: 'code' }, /as it is in your shop/],
    ['a code nobody can type', { goal: 'code', code: 'YENİ 10' }, /without Turkish characters/],
    ['an offer that is over', { offer: 'shipping', until: '2026-12-29' }, /in the past/],
    ['too many words', { about: 'a'.repeat(BRIEF_MAX) }, /too long/],
  ])('says what is wrong with %s', (_what, over, problem) => { expect(make(over).problem).toMatch(problem); });

  it('takes the last day itself, a decimal comma and a day to announce', () => {
    expect(make({ offer: 'shipping', until: TODAY }).problem).toBeNull();
    expect(make({ offer: 'amount', amount: '49,90' }).problem).toBeNull();
    expect(make({ goal: 'tell', day: 'valentines-day' })).toMatchObject({ goal: null, problem: null });
  });
});
