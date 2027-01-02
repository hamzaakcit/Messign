import type { StaffEmail } from './staffMail.js';

/**
 * What an alert means for the people of the shop, in plain words (LW-09). Only what they can do something about, or what makes
 * their emails or pop-ups stop, has words here; the rest is for the operators (describe.ts). Built from the alert's own codes
 * and numbers: no customer, no address, no text from anywhere else.
 */

export interface ShopWords {
  title: string; text: string;
  button: { label: string; section: 'settings' | 'customers' };
  /**
   * What to say when it is over. Without it nothing is said then, and nobody is reminded: there is nothing to repair (a limit),
   * or the alert also ends when nothing is sent any more, which does not mean that it works (a key, addresses).
   */
  over?: { title: string; text: string };
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const count = (v: unknown): string => num(v).toLocaleString('en-GB');
/** "1,240 TL", "1,240.50 TL" */
export function money(minor: unknown, currency: unknown): string {
  const whole = num(minor) % 100 === 0;
  const n = (num(minor) / 100).toLocaleString('en-GB', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return `${n} ${currency === 'TRY' ? 'TL' : String(currency)}`;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "1 February" of "2027-02-01". */
function dayOf(date: unknown): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(typeof date === 'string' ? date : '');
  return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : 'the first of next month';
}

const RECORDS: Record<string, string> = {
  spf_missing: 'there is no SPF record', spf_multiple: 'there is more than one SPF record', dkim_missing: 'a DKIM record is missing',
  dkim_selectors_not_set: 'no DKIM selector is named', dmarc_missing: 'there is no DMARC record', dmarc_multiple: 'there is more than one DMARC record',
  dmarc_invalid: 'the DMARC record has no valid policy',
};
/** Why the gate refuses, when it is the shop's own setting. The others are for the Messign contact. */
const REFUSED: Record<string, { text: string; label: string }> = {
  company_missing: { text: 'your company details or the address for answers are not set', label: 'Add them' },
  no_budget_cap: { text: 'no monthly limit is set', label: 'Set the limit' },
};
/** Our side, or already said by the alert about the limit. */
const NOT_THEIRS = new Set(['gate_error', 'gate_unavailable', 'budget_exceeded']);
const PROVIDER: Record<string, string> = { ses: 'Amazon', whatsapp_cloud: 'Meta' };

const site = (origin: unknown): string => (typeof origin === 'string' ? origin.replace(/^https?:\/\//, '') : 'your website');

/** Null: this alert is not for the shop. */
export function shopWords(a: { rule: string; severity: string; data: Record<string, unknown> }): ShopWords | null {
  const d = a.data;
  const settings = (label: string): ShopWords['button'] => ({ label, section: 'settings' });
  switch (a.rule) {
    case 'email_domain_lost': {
      const why = (Array.isArray(d.reasons) ? d.reasons : []).map((r) => RECORDS[String(r)]).filter((r): r is string => r !== undefined);
      const domain = typeof d.domain === 'string' ? d.domain : 'your sending address';
      return {
        title: 'Your emails are on hold',
        text: `Something is wrong with the records of ${domain}${why.length ? `: ${why.join(', and ')}` : ''}. Your emails wait until that is put right. One that waits for more than a day is not sent.`,
        button: settings('Show me what to do'),
        over: { title: 'Your sending address works again', text: `Everything ${domain} needs is there again.` },
      };
    }
    case 'website_verification_lapsing': {
      const where = site(d.origin);
      const over = d.closed === true
        ? { title: 'Your pop-ups are shown again', text: `I can see again that ${where} is yours.` }
        : { title: 'Your pop-ups stay on', text: `I can see again that ${where} is yours.` };
      if (d.closed === true) return { title: 'Your pop-ups are not shown', text: `I can no longer see the proof that ${where} is yours. Your emails are not affected.`, button: settings('Show me what to do'), over };
      return { title: `Your pop-ups stop on ${dayOf(d.expiresAt)}`, text: `I can no longer see the proof that ${where} is yours. Put it back before then, and everything stays as it is.`, button: settings('Show me what to do'), over };
    }
    case 'iys_sync':
      if (a.severity !== 'critical') return null;
      return {
        title: 'İYS needs a look', text: 'The exchange with İYS is late: unsubscribes may not have arrived there, or ones from there may not have arrived here. Settings shows what is late. If you do not know why, write to your Messign contact.',
        button: settings('Show me'), over: { title: 'İYS is up to date again', text: 'Nothing is late any more.' },
      };
    case 'limit_near':
      return {
        title: 'Four fifths of your monthly limit are used',
        text: `${money(d.spentMinor, d.currency)} of ${money(d.capMinor, d.currency)}. At the limit no more emails go out until ${dayOf(d.renewsOn)}.`, button: settings('See the limit'),
      };
    case 'limit_reached':
      return {
        title: 'Your monthly limit is reached',
        text: `${money(d.spentMinor, d.currency)} of ${money(d.capMinor, d.currency)} are used. No email goes out until ${dayOf(d.renewsOn)}, and what is due before then is not sent later. Your pop-ups keep working.`,
        button: settings('Raise the limit'),
      };
    case 'credentials_rejected': {
      const what = d.channel === 'whatsapp' ? 'WhatsApp messages' : d.channel === 'sms' ? 'text messages' : 'emails';
      return {
        title: `Your ${what} cannot leave`, text: `${PROVIDER[String(d.provider)] ?? 'The provider'} no longer accepts the key of your sending account. Your Messign contact can put in a new one.`,
        button: settings('Open Settings'),
      };
    }
    case 'bounce_rate_high':
      return {
        title: 'Many of your emails do not arrive',
        text: `${count(d.bounced)} of ${count(d.sent)} emails of the last 24 hours went to addresses that do not exist. If that goes on, ${PROVIDER[String(d.provider)] ?? 'the provider'} can stop your account. Check where these addresses come from before you send the next campaign.`,
        button: { label: 'Open your customers', section: 'customers' },
      };
    case 'complaint_rate_high':
      return {
        title: 'People report your emails as spam',
        text: `${count(d.complained)} of ${count(d.sent)} emails of the last 24 hours were reported. Write to fewer people, less often, and only to those who asked for it.`,
        button: { label: 'Open your customers', section: 'customers' },
      };
    case 'gate_denials_systemic': {
      const code = String(d.code);
      if (NOT_THEIRS.has(code)) return null;
      const known = REFUSED[code];
      return {
        title: 'Some messages were not sent',
        text: `${count(d.count)} messages were refused, because ${known ? known.text : 'something in the setup of your account is wrong'}. They are not sent later.${known ? '' : ' Write to your Messign contact.'}`,
        button: settings(known ? known.label : 'Open Settings'),
      };
    }
    case 'whatsapp_template_unhealthy':
      if (a.severity !== 'critical') return null;
      return {
        title: 'Meta stopped a WhatsApp template', text: 'Messages that use it are not sent. You can correct or replace it in WhatsApp Manager.',
        button: settings('Open Settings'), over: { title: 'Your WhatsApp templates work again', text: 'None that you use is stopped any more.' },
      };
    default: return null;
  }
}

export interface ShopNews { words: ShopWords; kind: 'new' | 'still' | 'over' }

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const said = (n: ShopNews): { title: string; text: string } => {
  if (n.kind === 'over' && n.words.over) return n.words.over;
  return n.kind === 'still' ? { title: `Still: ${n.words.title}`, text: n.words.text } : n.words;
};

/** One email for everything there is to say. `news` is not empty; the first is the most important one. */
export function shopEmail(news: ShopNews[], to: { name: string | null; shop: string | null; origin: string }): StaffEmail {
  const first = said(news[0]!);
  const more = news.length - 1;
  const shop = to.shop ? ` for ${to.shop}` : '';
  const hello = to.name && !to.name.includes('@') ? `Hello ${to.name.split(/\s+/)[0]},` : 'Hello,';
  const why = `You get this because you are chosen in Messign${shop}, in Settings under People. You can turn it off there.`;
  const link = (n: ShopNews): string => `${to.origin}/marketing?section=${n.words.button.section}`;
  const parts = news.map((n) => ({ ...said(n), href: link(n), label: n.kind === 'over' ? 'Open Settings' : n.words.button.label }));
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(first.title)}</title></head>
<body style="margin:0;background:#f5f4fa;color:#14163a;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.55">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 20px;font-weight:700;color:#5b3fa6">Messign${to.shop ? ` <span style="font-weight:400;color:#5b5f7d">${esc(to.shop)}</span>` : ''}</p>
<div style="background:#ffffff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 20px">${esc(hello)}</p>
${parts.map((p) => `<h1 style="margin:0 0 8px;font-size:21px;line-height:1.3">${esc(p.title)}</h1>
<p style="margin:0 0 18px">${esc(p.text)}</p>
<p style="margin:0 0 30px"><a href="${esc(p.href)}" style="display:inline-block;background:#14163a;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">${esc(p.label)}</a></p>`).join('\n')}
<p style="margin:0">Lucy, at Messign</p>
</div>
<p style="margin:20px 4px 0;font-size:14px;color:#5b5f7d">${esc(why)}</p>
</div></body></html>`;
  const text = [hello, '', ...parts.flatMap((p) => [p.title, p.text, `${p.label}: ${p.href}`, '']), 'Lucy, at Messign', '', why].join('\n');
  return { subject: `${first.title}${more ? ` (and ${more} more)` : ''}`, html, text };
}
