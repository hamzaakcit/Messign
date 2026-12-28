import { EMPTY_FORM, formFromDraft, myTimeZone, pageAddress, pushFormProblem, pushTarget } from '@/engage/pushForm';
import type { PushCampaign } from '@/engage/websiteApi';

const SITE = 'https://shop.example';

describe('pageAddress', () => {
  it.each([
    ['', `${SITE}/`], ['/', `${SITE}/`], ['sale', `${SITE}/sale`], ['/sale?x=1#top', `${SITE}/sale?x=1#top`], ['roman.html', `${SITE}/roman.html`],
    ['shop.example/sale', `${SITE}/sale`], ['https://shop.example/sale', `${SITE}/sale`], ['/çocuk', `${SITE}/%C3%A7ocuk`],
  ])('reads %j as a page of the website', (typed, url) => { expect(pageAddress(typed, SITE)).toBe(url); });

  it.each(['https://other.example', 'http://shop.example/sale', 'www.other.example/a.html', 'https://shop.example.evil.example/', 'https://shop.example@evil.example/', 'javascript:alert(1)', 'two words'])(
    'refuses %j', (typed) => { expect(pageAddress(typed, SITE)).toBeNull(); });

  it('never leaves the website, however many slashes', () => { expect(pageAddress('//evil.example/a', SITE)).toBe(`${SITE}/evil.example/a`); });
});

describe('pushFormProblem', () => {
  it('lets a draft wait for its time, and a send not', () => {
    const form = { ...EMPTY_FORM, title: 'Sale', later: true };
    expect(pushFormProblem(form, SITE, false)).toBeNull();
    expect(pushFormProblem(form, SITE, true)).toBe('Choose when it goes out.');
    expect(pushFormProblem({ ...form, at: '2020-01-01T10:00' }, SITE, false)).toBeNull();
    expect(pushFormProblem({ ...form, at: '2020-01-01T10:00' }, SITE, true)).toMatch(/has passed/);
  });
});

describe('an hour on the clock of each visitor', () => {
  it('stays that hour when the draft is opened in another time zone', () => {
    const draft = {
      name: 'N', title: 'T', body: null, iconUrl: null, imageUrl: null, destinationUrl: null, actions: [], audienceRule: { all: true },
      scheduledAt: '2031-05-04T01:30:00.000Z', timezone: 'Asia/Tokyo', visitorTime: true,
    } as unknown as PushCampaign;
    const form = formFromDraft(draft, SITE)!;
    expect(form).toMatchObject({ at: '2031-05-04T10:30', visitorTime: true, later: true });
    expect(pushTarget(form)).toMatchObject({ scheduledAt: new Date('2031-05-04T10:30').toISOString(), timezone: myTimeZone(), visitorTime: true });
  });
  it('is not sent along without a time', () => {
    expect(pushTarget({ ...EMPTY_FORM, visitorTime: true })).not.toHaveProperty('visitorTime');
  });
});
