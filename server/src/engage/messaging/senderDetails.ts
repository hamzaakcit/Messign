/**
 * Who an email is from and where answers go (LW-08, ADR-067). Pure: no database, no network.
 *
 * Both are the shop's settings and are written into every email when it is made, whoever made it: a campaign, an automation,
 * the Studio or an imported template. So nobody has to remember them in a template, and a correction reaches every template.
 *
 * What the lines hold comes from the Turkish regulation on commercial electronic messages (RG 29417, as amended by RG 30998),
 * article 8: (2) a merchant's trade name and MERSIS number, a sole trader's name and T.C. or tax number; (5) at least one way
 * to reach the sender. The address answers go to is that way. This writes what the shop entered; it does not check that it is true.
 */

export type CompanyKind = 'company' | 'trader';
export interface Company { kind: CompanyKind; name: string; number: string; address: string | null }
export interface SenderDetails { replyTo: string | null; company: Company | null }

export interface SenderDetailsRow {
  reply_to: string | null; company_kind: string | null; company_name: string | null; company_number: string | null; company_address: string | null;
}
/** Of engage.tenant_settings, as `s`. */
export const SENDER_DETAILS_COLS = 's.reply_to, s.company_kind, s.company_name, s.company_number, s.company_address';
export const senderDetailsOf = (r: SenderDetailsRow | undefined): SenderDetails => ({
  replyTo: r?.reply_to ?? null,
  company: r?.company_kind && r.company_name && r.company_number
    ? { kind: r.company_kind as CompanyKind, name: r.company_name, number: r.company_number, address: r.company_address } : null,
});

const numberLabel = (c: Company): string => (c.kind === 'company' ? 'MERSİS No' : c.number.length === 11 ? 'T.C. Kimlik No' : 'Vergi No');
/** One thing on each line: a registered name is long, and most of these are read on a phone. */
const linesOf = (c: Company, replyTo: string | null): string[] => [c.name, `${numberLabel(c)}: ${c.number}`, ...(c.address ? [c.address] : []), ...(replyTo ? [replyTo] : [])];

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

// ---------------------------------------------------------------------------------------------------- a color that can be read

const DARK_TEXT = '#595b66';
const LIGHT_TEXT = '#d6d6e0';
function rgb(color: string): [number, number, number] | null {
  const c = color.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(c);
  if (short) return [1, 2, 3].map((i) => parseInt(short[i]! + short[i]!, 16)) as [number, number, number];
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(c);
  if (long) return [1, 2, 3].map((i) => parseInt(long[i]!, 16)) as [number, number, number];
  const fn = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*1(?:\.0+)?\s*)?\)$/.exec(c);
  if (fn) return [1, 2, 3].map((i) => Math.min(255, Number(fn[i]))) as [number, number, number];
  return c === 'black' ? [0, 0, 0] : null;
}
function luminance([r, g, b]: [number, number, number]): number {
  const part = (v: number): number => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
}
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** The lines stand on the background of the page itself, which an email may have made dark. */
function inkFor(html: string): string {
  const tag = /<body\b[^>]*>/i.exec(html)?.[0] ?? '';
  const found = /background(?:-color)?\s*:\s*([^;"']+)/i.exec(tag)?.[1] ?? /\bbgcolor\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1];
  const ground = luminance((found && rgb(found)) || [255, 255, 255]);
  const best = [DARK_TEXT, LIGHT_TEXT].sort((a, b) => contrast(luminance(rgb(b)!), ground) - contrast(luminance(rgb(a)!), ground))[0]!;
  if (contrast(luminance(rgb(best)!), ground) >= 4.5) return best;
  return contrast(0, ground) >= contrast(1, ground) ? '#000000' : '#ffffff';
}

// ---------------------------------------------------------------------------------------------------- writing them

const mailto = (address: string): string => { const at = address.lastIndexOf('@'); return `mailto:${encodeURIComponent(address.slice(0, at))}@${address.slice(at + 1)}`; };

/** Before the last </body>, or at the end of a part of a page. */
function atTheBottom(html: string, block: string): string {
  let last = -1;
  for (const m of html.matchAll(/<\/body\s*>/gi)) last = m.index!;
  return last < 0 ? html + block : html.slice(0, last) + block + html.slice(last);
}

/** True when a part of an email already names the company and the address, for example because its own footer does. */
const says = (part: string, number: string, replyTo: string | null): boolean =>
  part.includes(number) && (replyTo === null || part.includes(replyTo) || part.includes(escapeHtml(replyTo)));

/** The content of an email with the lines at its bottom and the address answers go to. An email that could not be rendered stays as it is. */
export function withSenderDetails(content: Record<string, unknown>, d: SenderDetails): Record<string, unknown> {
  if (content.render_error !== undefined || (!d.replyTo && !d.company)) return content;
  const out: Record<string, unknown> = { ...content, ...(d.replyTo ? { reply_to: d.replyTo } : {}) };
  if (!d.company) return out;
  const { number } = d.company;
  out.company_number = number;
  const lines = linesOf(d.company, d.replyTo);
  const html = text(content.html);
  if (html && !says(html, number, d.replyTo)) {
    const ink = inkFor(html);
    const shown = lines.map((l) => (l === d.replyTo ? `<a href="${escapeHtml(mailto(l))}" style="color:${ink};text-decoration:underline">${escapeHtml(l)}</a>` : escapeHtml(l)));
    out.html = atTheBottom(html, '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
      + `<td align="center" style="padding:16px 24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:${ink}">${shown.join('<br>')}</td></tr></table>`);
  }
  const plain = text(content.text);
  if (plain && !says(plain, number, d.replyTo)) out.text = `${plain.replace(/\s+$/, '')}\n\n${lines.join('\n')}\n`;
  return out;
}

/** Whether every part of an email says who sent it and how to reach them. The send gate asks this of a live campaign email. */
export function saysWhoSentIt(content: Record<string, unknown>): boolean {
  const [number, replyTo] = [text(content.company_number), text(content.reply_to)];
  const parts = [text(content.html), text(content.text)].filter((p): p is string => p !== null);
  return number !== null && replyTo !== null && parts.length > 0 && parts.every((p) => says(p, number, replyTo));
}
