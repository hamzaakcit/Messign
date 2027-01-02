import type { StaffEmail } from './staffMail.js';

/** How every email to the people of a shop looks (ADR-068, ADR-069). Everything that comes in is text and is escaped here. */

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface StaffEmailPart { title: string; text: string; href: string; label: string }

/** `why`: under the email, why this person gets it and what they can do about it. */
export function staffEmail(o: { subject: string; shop: string | null; hello: string; parts: StaffEmailPart[]; why: string }): StaffEmail {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(o.parts[0]!.title)}</title></head>
<body style="margin:0;background:#f5f4fa;color:#14163a;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.55">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 20px;font-weight:700;color:#5b3fa6">Messign${o.shop ? ` <span style="font-weight:400;color:#5b5f7d">${esc(o.shop)}</span>` : ''}</p>
<div style="background:#ffffff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 20px">${esc(o.hello)}</p>
${o.parts.map((p) => `<h1 style="margin:0 0 8px;font-size:21px;line-height:1.3">${esc(p.title)}</h1>
<p style="margin:0 0 18px">${esc(p.text)}</p>
<p style="margin:0 0 30px"><a href="${esc(p.href)}" style="display:inline-block;background:#14163a;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">${esc(p.label)}</a></p>`).join('\n')}
<p style="margin:0">Lucy, at Messign</p>
</div>
<p style="margin:20px 4px 0;font-size:14px;color:#5b5f7d">${esc(o.why)}</p>
</div></body></html>`;
  const text = [o.hello, '', ...o.parts.flatMap((p) => [p.title, p.text, `${p.label}: ${p.href}`, '']), 'Lucy, at Messign', '', o.why].join('\n');
  return { subject: o.subject, html, text };
}
