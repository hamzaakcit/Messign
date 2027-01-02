import { staffEmail } from '../ops/staffEmailFrame.js';
import type { StaffEmail } from '../ops/staffMail.js';

/** The email with the link (LW-10). The person who gets it may never have heard of Messign, so it says who asked and that nothing happens without them. */
export function invitationEmail(o: { shop: string | null; by: string | null; role: 'admin' | 'member'; email: string; href: string }): StaffEmail {
  const shop = o.shop ?? 'a shop';
  const who = o.by ?? 'Somebody';
  return staffEmail({
    subject: `${who} invites you to ${shop} on Messign`, shop: o.shop, hello: 'Hello,',
    parts: [{
      title: `${who} invites you to ${shop}`,
      text: `${shop} makes its emails and pop-ups with Messign. ${o.role === 'admin' ? 'As an admin you can send, and change everything.' : 'As a member you prepare things, and an admin sends them.'} Choose a name and a password, and you are in.`,
      href: o.href, label: `Join ${shop}`,
    }],
    why: `The link is only for ${o.email}. It works once, for seven days. If you do not know ${o.by ?? 'this shop'}, leave it: nothing happens.`,
  });
}
