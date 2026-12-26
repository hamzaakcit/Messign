import { EMPTY_FORM, pageAddress, pushFormProblem } from '@/engage/pushForm';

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
