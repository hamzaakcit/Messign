import { render, screen } from '@testing-library/react';
import { TestOutcome, TestPlan, visibleDifference } from '@/engage/PushTest';
import { EMPTY_FORM, formFromDraft, pushFormProblem, pushInput } from '@/engage/pushForm';
import type { PushCampaign, PushTest } from '@/engage/websiteApi';

/** PX-13: two texts in one push. What the screens say about a test, and what they never claim. */

const fig = (clicked: number, sent: number) => ({ sent, clicked });
const TEST: PushTest = {
  title: 'Second text', body: null, percent: 50, waitHours: 4, a: fig(20, 500), b: fig(40, 500),
  rest: { waiting: 1000, a: fig(0, 0), b: fig(0, 0) }, decidesAt: null, decidedAt: null, result: null, laterWinner: null };
const campaign = (test: Partial<PushTest>, over: object = {}) => ({ title: 'First text', status: 'scheduled', expiredSends: 0, test: { ...TEST, ...test }, ...over }) as unknown as PushCampaign;
const state = (test: Partial<PushTest>, over: object = {}): string => {
  const { unmount } = render(<TestOutcome campaign={campaign(test, over)} />);
  const text = screen.getByTestId('push-test-state').textContent!;
  unmount();
  return text;
};

describe('the result of a test', () => {
  it('names no text while the clicks are not compared, even when one is ahead', () => {
    expect(state({})).toBe('The clicks are compared 4 hours after the last notification of the test went out.');
    expect(state({ decidesAt: '2031-01-01T10:00:00.000Z' })).toMatch(/^The clicks are compared on .*Until then neither text counts as better\.$/);
    expect(state({}, { status: 'paused' })).toMatch(/after you resume/);
    expect(state({}, { status: 'canceled' })).toBe('Cancelled before the clicks were compared.');
  });
  it('names the better text with the figures it was judged on, not with later clicks', () => {
    const decided = { decidedAt: '2026-12-27T10:00:00.000Z', result: { winner: 'b' as const, a: fig(10, 500), b: fig(30, 500) }, rest: { waiting: 0, a: fig(0, 0), b: fig(55, 1000) } };
    expect(state(decided)).toBe('Text B was clearly better: 30 of 500 clicked, against 10 of 500. The rest gets it.');
    render(<TestOutcome campaign={campaign(decided)} />);
    expect(screen.getByTestId('push-test-row-b')).toHaveTextContent('B Second text500408.0%');
    expect(screen.getByTestId('push-test-rest')).toHaveTextContent('The rest: 55 of 1,000 clicked text B.');
  });
  it('says plainly when the figures are not enough', () => {
    const open = { decidedAt: '2026-12-27T10:00:00.000Z', result: { winner: null, a: fig(3, 10), b: fig(0, 10) } };
    expect(state(open)).toBe('Not enough data to name a better text: 3 of 10 clicked text A and 0 of 10 text B, which can be chance. The rest gets both, half and half.');
    expect(state({ ...open, percent: 100 })).not.toMatch(/rest/);
    expect(state(open, { status: 'canceled' })).not.toMatch(/rest/);
    expect(state(open, { expiredSends: 5 })).not.toMatch(/rest/);
    render(<TestOutcome campaign={campaign({ ...open, laterWinner: 'a' })} />);
    expect(screen.getByTestId('push-test-later')).toHaveTextContent('With everything sent by now, text A is clearly better.');
  });
  it('is nothing for a notification with one text', () => {
    const { container } = render(<TestOutcome campaign={{ title: 'T', status: 'completed' } as unknown as PushCampaign} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('what a test can show', () => {
  it('needs a big difference with few people, a small one with many, and says when it is hopeless', () => {
    expect(visibleDifference(9, 0.05)).toBeNull();
    expect(visibleDifference(250, 0.05)).toBeCloseTo(2.09, 2);
    expect(visibleDifference(50_000, 0.05)).toBeLessThan(1.1);
  });
  it('tells who gets what before it is sent', () => {
    const { rerender } = render(<TestPlan test={{ title: 'B', body: '', percent: 20, waitHours: 1 }} recipients={1240} />);
    expect(screen.getByTestId('push-confirm-test')).toHaveTextContent('About 124 get text A and 124 get text B. The other 992 wait. 1 hour after the test went out');
    rerender(<TestPlan test={{ title: 'B', body: '', percent: 100, waitHours: 1 }} recipients={9} />);
    expect(screen.getByTestId('push-confirm-test')).toHaveTextContent(/^About 5 get text A and 4 get text B\.$/);
  });
});

describe('the form', () => {
  const SITE = 'https://shop.example';
  const test = { title: ' Second ', body: ' ', percent: 30, waitHours: 2 };
  const form = { ...EMPTY_FORM, title: 'First', test };
  it('sends the second text along, and only then', () => {
    expect(pushInput(form, SITE, '').test).toEqual({ title: 'Second', body: undefined, percent: 30, waitHours: 2 });
    expect(pushInput({ ...form, test: null }, SITE, '')).not.toHaveProperty('test');
  });
  it('asks for a second title that differs', () => {
    expect(pushFormProblem(form, SITE, true)).toBeNull();
    expect(pushFormProblem({ ...form, test: { ...test, title: ' ' } }, SITE, false)).toMatch(/title of text B/);
    expect(pushFormProblem({ ...form, test: { ...test, title: 'First' } }, SITE, false)).toMatch(/are the same/);
  });
  it('comes back from a draft', () => {
    const draft = { name: 'N', title: 'First', body: null, iconUrl: null, imageUrl: null, destinationUrl: null, actions: [], audienceRule: { all: true }, scheduledAt: null, timezone: 'UTC', visitorTime: false };
    expect(formFromDraft({ ...draft, test: TEST } as unknown as PushCampaign, SITE)!.test).toEqual({ title: 'Second text', body: '', percent: 50, waitHours: 4 });
    expect(formFromDraft(draft as unknown as PushCampaign, SITE)!.test).toBeNull();
  });
});
