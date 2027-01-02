/** Who an email is from, at its bottom, and where answers go (LW-08, ADR-067). Pure. */
import { describe, expect, it } from 'vitest';
import { saysWhoSentIt, senderDetailsOf, withSenderDetails, type Company, type SenderDetails } from '../../engage/messaging/senderDetails.js';

const AS: Company = { kind: 'company', name: 'Kitap Evi Yayıncılık A.Ş.', number: '0265017991000011', address: 'Bağdat Cad. No: 1, Kadıköy / İstanbul' };
const D: SenderDetails = { replyTo: 'merhaba@kitapevi.example', company: AS };
const html = (content: Record<string, unknown>): string => content.html as string;
const block = (h: string): string => /<table role="presentation" width="100%"[^]*?<\/table>/.exec(h)?.[0] ?? '';
const ink = (h: string): string => /color:(#[0-9a-f]{6})/.exec(block(h))![1]!;

describe('the lines at the bottom of an email', () => {
  it('name the company, its number, its address and the way to reach it, in both parts', () => {
    const out = withSenderDetails({ subject: 's', html: '<html><body><p>Hi</p></body></html>', text: 'Hi\n\n' }, D);
    expect(block(html(out)).replace(/<a [^>]*>/, '<a>')).toContain(
      '>Kitap Evi Yayıncılık A.Ş.<br>MERSİS No: 0265017991000011<br>Bağdat Cad. No: 1, Kadıköy / İstanbul<br><a>merhaba@kitapevi.example</a></td>');
    expect(html(out)).toContain('href="mailto:merhaba@kitapevi.example"');
    expect(html(out)).toMatch(/^<html><body><p>Hi<\/p><table .*<\/table><\/body><\/html>$/);
    expect(out.text).toBe('Hi\n\nKitap Evi Yayıncılık A.Ş.\nMERSİS No: 0265017991000011\nBağdat Cad. No: 1, Kadıköy / İstanbul\nmerhaba@kitapevi.example\n');
    expect(out).toMatchObject({ subject: 's', reply_to: 'merhaba@kitapevi.example', company_number: '0265017991000011' });
  });
  it('call the number of a sole trader by its name: tax number or identity number', () => {
    const say = (number: string): string => withSenderDetails({ text: 'Hi' }, { replyTo: null, company: { kind: 'trader', name: 'Ayşe Yılmaz', number, address: null } }).text as string;
    expect(say('1234567890')).toBe('Hi\n\nAyşe Yılmaz\nVergi No: 1234567890\n');
    expect(say('10000000146')).toBe('Hi\n\nAyşe Yılmaz\nT.C. Kimlik No: 10000000146\n');
  });
  it('stand before the last </body>, also after an "İ", and at the end when there is none', () => {
    expect(html(withSenderDetails({ html: '<body><!-- </body> --><p>İİİ İndirim</p></BODY ></html>' }, D))).toMatch(/İndirim<\/p><table .*<\/table><\/BODY ><\/html>$/);
    expect(html(withSenderDetails({ html: '<p>Hi</p>' }, D))).toMatch(/^<p>Hi<\/p><table .*<\/table>$/);
  });
  it('cannot carry markup, and the address cannot carry anything into the link', () => {
    const out = html(withSenderDetails({ html: '<p>Hi</p>' }, { replyTo: "o'neil+a&b?subject=x@shop.example", company: { ...AS, name: 'A & "B" <i>' } }));
    expect(out).toContain('A &amp; &quot;B&quot; &lt;i&gt;<br>MERSİS');
    expect(out).toContain('href="mailto:o&#39;neil%2Ba%26b%3Fsubject%3Dx@shop.example"');
    expect(out).toContain('>o&#39;neil+a&amp;b?subject=x@shop.example</a>');
  });
  it('can be read on the background of the email', () => {
    const on = (body: string): string => ink(html(withSenderDetails({ html: `<html><body ${body}>x</body></html>` }, D)));
    expect(on('')).toBe('#595b66');
    expect(on('style="margin:0;background-color:#FFFFFF"')).toBe('#595b66');
    for (const dark of ['style="background:#111"', "style='background-color: rgb(18, 18, 24)'", 'bgcolor="#14143a"', 'style="background:black"']) expect(on(dark), dark).toBe('#d6d6e0');
    expect(on('style="background:#808080"')).toBe('#000000'); // neither gray is clear enough on a middle gray
    expect(on('style="background:url(x.png)"')).toBe('#595b66');
  });
  it('are not written twice when the email already names the company and the address', () => {
    const own = '<body><p>Kitap Evi, 0265017991000011, merhaba@kitapevi.example</p></body>';
    expect(html(withSenderDetails({ html: own, text: 'Hi' }, D))).toBe(own);
    expect(withSenderDetails({ html: own, text: 'Hi' }, D).text).toContain('MERSİS');
    expect(html(withSenderDetails({ html: '<body><p>0265017991000011</p></body>' }, D))).toContain('<table role'); // the way to reach them is missing
  });
  it('leave an email alone that failed to render, or when the shop has set nothing', () => {
    const failed = { render_error: { code: 'missing_variable' } };
    expect(withSenderDetails(failed, D)).toBe(failed);
    const plain = { subject: 's', html: '<p>Hi</p>' };
    expect(withSenderDetails(plain, { replyTo: null, company: null })).toBe(plain);
  });
  it('only the address: the email itself stays as it is', () => {
    expect(withSenderDetails({ html: '<p>Hi</p>' }, { replyTo: 'a@shop.example', company: null })).toEqual({ html: '<p>Hi</p>', reply_to: 'a@shop.example' });
  });
});

describe('whether an email says who sent it', () => {
  const full = withSenderDetails({ subject: 's', html: '<p>Hi</p>', text: 'Hi' }, D);
  it('is true only when every part does, with a way to reach them', () => {
    expect(saysWhoSentIt(full)).toBe(true);
    expect(saysWhoSentIt({ ...full, text: 'Hi' })).toBe(false);
    expect(saysWhoSentIt({ ...full, html: '<p>Hi</p>' })).toBe(false);
    expect(saysWhoSentIt(withSenderDetails({ html: '<p>Hi</p>' }, { replyTo: null, company: AS }))).toBe(false);
    expect(saysWhoSentIt(withSenderDetails({ html: '<p>Hi</p>' }, { replyTo: D.replyTo, company: null }))).toBe(false);
    expect(saysWhoSentIt({ company_number: AS.number, reply_to: D.replyTo })).toBe(false);
  });
});

it('reads a row of the settings; a shop without them has none', () => {
  expect(senderDetailsOf(undefined)).toEqual({ replyTo: null, company: null });
  expect(senderDetailsOf({ reply_to: 'a@b.example', company_kind: null, company_name: null, company_number: null, company_address: null })).toEqual({ replyTo: 'a@b.example', company: null });
  expect(senderDetailsOf({ reply_to: null, company_kind: 'company', company_name: AS.name, company_number: AS.number, company_address: AS.address })).toEqual({ replyTo: null, company: AS });
});
