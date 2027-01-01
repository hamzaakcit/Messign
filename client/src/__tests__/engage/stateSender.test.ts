import { bottomLines, companyText, elsewhere, isAddress, numberLooksWrong, plainNumber, replyText } from '@/engage/state/sender';
import { missingWords, sentenceOf } from '@/engage/state/words';
import { GOOD, NONE, shop } from './helpers/shopState';

/** Where answers go and who an email is from, in plain words (LW-08). */
describe('the two lines', () => {
  it('say what is set', () => {
    expect(replyText(GOOD)).toBe('hello@shop.example');
    expect(companyText(GOOD)).toBe('Shop Ticaret A.Ş.');
  });
  it('say what happens while nothing is set', () => {
    const empty = { replyTo: null, company: null };
    expect(replyText(shop({ sender: empty }))).toBe('Not chosen yet. They go to hello@mail.shop.example, where your emails come from');
    expect(replyText({ sender: empty, connections: NONE })).toBe('Not chosen yet');
    expect(companyText(shop({ sender: empty }))).toBe('Not there yet. Add your company');
  });
});

describe('an address', () => {
  it('is one full address', () => {
    for (const ok of ['a@b.co', ' hello@shop.com.tr ', 'merhaba@çiçek.com', "o'neil+x@shop.com"]) expect(isAddress(ok), ok).toBe(true);
    for (const no of ['', 'hello', 'a@b', 'a@b.c', 'a b@shop.com', 'a@shop.com, b@shop.com', '<a@shop.com>', 'a@@shop.com', 'a@shop.com.']) expect(isAddress(no), no).toBe(false);
  });
  it('that is not at the shop is said, above and below its own domain is not', () => {
    for (const own of ['a@mail.shop.example', 'a@shop.example', 'a@team.mail.shop.example', 'A@SHOP.example']) expect(elsewhere(own, 'mail.shop.example'), own).toBeNull();
    expect(elsewhere('a@gmail.com', 'mail.shop.example')).toBe('gmail.com');
    expect(elsewhere('a@myshop.example', 'shop.example')).toBe('myshop.example');
    expect(elsewhere('a@gma', 'shop.example')).toBeNull(); // still typing
    expect(elsewhere('a@gmail.com', null)).toBeNull();
  });
});

describe('the number of a company', () => {
  it('is read the way people copy it', () => {
    expect(plainNumber(' 0265-0179 9100.0011 ')).toBe('0265017991000011');
  });
  // Numbers that companies publish on their own websites: the check must never doubt a real one.
  it('fits for real ones', () => {
    for (const n of ['0265017991000011', '0313055766900016', '0877001340600016', '0879001756600379', '0876004746400017', '0622052951300016']) expect(numberLooksWrong('company', n), n).toBe(false);
    for (const n of ['2650179910', '3130557669', '8770013406', '8790017566', '10000000146']) expect(numberLooksWrong('trader', n), n).toBe(false);
    expect(numberLooksWrong('company', '1000000014600001')).toBe(false); // a trader in the registry: the number starts with theirs
  });
  it('looks wrong after a typo, and says nothing while somebody types', () => {
    for (const n of ['0265017981000011', '0265017919000011', '1000000014700001', '0000000000000001']) expect(numberLooksWrong('company', n), n).toBe(true);
    for (const n of ['2650179911', '6250179910', '10000000147', '10000000416', '00000000000']) expect(numberLooksWrong('trader', n), n).toBe(true);
    for (const n of ['', '02650179', '026501799100001']) expect(numberLooksWrong('company', n), n).toBe(false);
  });
});

it('the lines at the bottom are the ones the server writes, one thing on each', () => {
  expect(bottomLines('company', ' Shop  Ticaret A.Ş. ', '0265-0179-9100-0011', ' Cadde 1 ', 'a@shop.example')).toEqual(['Shop Ticaret A.Ş.', 'MERSİS No: 0265017991000011', 'Cadde 1', 'a@shop.example']);
  expect(bottomLines('trader', 'Ayşe Yılmaz', '1234567890', '', null)).toEqual(['Ayşe Yılmaz', 'Vergi No: 1234567890']);
  expect(bottomLines('trader', 'Ayşe Yılmaz', '10000000146', '', null)).toEqual(['Ayşe Yılmaz', 'T.C. Kimlik No: 10000000146']);
  expect(bottomLines('company', '', '', '', null)).toEqual([]);
});

describe('when live emails cannot go out because of them', () => {
  const lacks = (...codes: string[]) => shop({ missing: codes.map((code) => ({ code, message: 'x' })) });
  it('the first sentence says which, and leads to the row', () => {
    expect(missingWords(lacks('no_company', 'no_reply_address'))).toEqual(['Your company details are not at the bottom of your emails.', 'Nobody has chosen where answers go.']);
    expect(sentenceOf(lacks('no_company', 'no_reply_address'), 0)).toMatchObject({ tone: 'red', title: 'Your emails cannot go out', action: { label: 'Add your company', do: 'company' } });
    expect(sentenceOf(lacks('no_reply_address'), 0).action).toEqual({ label: 'Choose where answers go', do: 'reply' });
    expect(sentenceOf(lacks('no_budget_cap', 'no_company'), 0).action).toMatchObject({ do: 'limit' });
  });
});
