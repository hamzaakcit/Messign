import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { emailDomainProven, type SendMode } from '../messaging/gate.js';
import { teamOn } from '../settings/people.js';
import { shopEmail, shopWords, type ShopNews } from './shopAlertText.js';
import { appOrigin, staffMail, type StaffMail } from './staffMail.js';
import type { Severity } from './types.js';

/**
 * Tells the people of a shop when something breaks (LW-09, ADR-068). It follows the alerts the ops check keeps anyway
 * (alerts.ts), beside what the operators are told:
 *   when it starts, and when it gets worse;
 *   once more after three days, when it is something that can be repaired and nobody did;
 *   when it is over, if that is worth knowing.
 * Everything there is to say at one moment is one email. Only when at least one person could be reached does it count as said.
 */

export const STILL_AFTER_MS = 3 * 24 * 3_600_000;
/** What comes and goes is not written about again within this time. If it lasts, it is said then. */
export const SAME_THING_MS = 6 * 3_600_000;

interface Row {
  id: string; rule: string; severity: Severity; state: 'open' | 'resolved'; data: Record<string, unknown>;
  shop_told_at: Date | null; shop_told_severity: Severity | null; shop_told_times: number; just_said: boolean;
  /** An alert also ends when somebody checks the records by hand or turns the website off. Only what works again is good news. */
  works: boolean;
}

/** What to say about this alert now, if anything. Pure. */
export function newsOf(a: Row, ctx: { mode: SendMode; sendingOn: boolean; now: Date }): ShopNews | null {
  const words = shopWords(a);
  if (!words) return null;
  if (a.state === 'resolved') return a.shop_told_at && a.works && words.over ? { words, kind: 'over' } : null;
  // The records hold up live emails only. Who sends nothing has nothing on hold.
  if (a.rule === 'email_domain_lost' && !(ctx.mode === 'live' && ctx.sendingOn)) return null;
  if (!a.shop_told_at) return a.just_said ? null : { words, kind: 'new' };
  if (a.severity === 'critical' && a.shop_told_severity === 'warning') return { words, kind: 'new' };
  return words.over && a.shop_told_times === 1 && ctx.now.getTime() - a.shop_told_at.getTime() >= STILL_AFTER_MS ? { words, kind: 'still' } : null;
}

export interface ShopAlertDeps { mail?: StaffMail | null; origin?: string | null }

/** How many people were written to. */
export async function tellShop(orgId: string, ctx: { mode: SendMode; sendingOn: boolean; now: Date }, deps: ShopAlertDeps = {}): Promise<number> {
  const mail = deps.mail === undefined ? staffMail() : deps.mail;
  const origin = deps.origin === undefined ? appOrigin() : deps.origin;
  if (!mail || !origin) return 0;
  const { alerts, team, shop } = await withEngageTenant(orgId, async (c) => {
    const alerts = (await c.query<Row>(
      `SELECT a.id, a.rule, a.severity, a.state, a.data, a.shop_told_at, a.shop_told_severity, a.shop_told_times,
              EXISTS (SELECT 1 FROM engage.ops_alerts p WHERE p.organization_id = $1 AND p.rule = a.rule AND p.subject = a.subject AND p.id <> a.id
                         AND p.shop_told_at > $2 AND (p.shop_told_severity = 'critical' OR a.severity = 'warning')) AS just_said,
              CASE a.rule
                WHEN 'website_verification_lapsing' THEN EXISTS (SELECT 1 FROM engage.website_installations i
                  WHERE i.organization_id = $1 AND i.id::text = a.subject AND i.status = 'active' AND i.verification_status = 'verified' AND i.verification_expires_at > $4)
                WHEN 'email_domain_lost' THEN $5 ELSE true END AS works
         FROM engage.ops_alerts a
        WHERE a.organization_id = $1 AND (a.state = 'open' OR (a.shop_told_at IS NOT NULL AND a.shop_told_over_at IS NULL AND a.resolved_at > $3))
        ORDER BY (a.state = 'open') DESC, (a.severity = 'critical') DESC, a.opened_at, a.id`,
      [orgId, new Date(ctx.now.getTime() - SAME_THING_MS), new Date(ctx.now.getTime() - 24 * 3_600_000), ctx.now, await emailDomainProven(c, orgId, ctx.now)])).rows;
    if (!alerts.length) return { alerts, team: [], shop: null };
    return {
      alerts, team: (await teamOn(c, orgId)).filter((m) => m.alerts && m.canSignIn),
      shop: (await c.query<{ name: string | null }>(`SELECT COALESCE(sender_name, engage.organization_name()) AS name FROM engage.tenant_settings WHERE organization_id = $1`, [orgId])).rows[0]?.name ?? null,
    };
  });
  const due = alerts.flatMap((a) => { const news = newsOf(a, ctx); return news ? [{ a, news }] : []; });
  if (!due.length || !team.length) return 0;

  let reached = 0;
  for (const person of team) {
    if (await mail(person.email, shopEmail(due.map((x) => x.news), { name: person.name, shop, origin }), `shop-alert:${due[0]!.a.id}:${person.id}`)) reached++;
  }
  logInfo('shop told about alerts', { organizationId: orgId, alerts: due.length, people: team.length, reached });
  if (!reached) return 0;
  await withEngageTenant(orgId, async (c) => {
    for (const { a, news } of due) {
      await c.query(news.kind === 'over'
        ? `UPDATE engage.ops_alerts SET shop_told_over_at = $3 WHERE organization_id = $1 AND id = $2`
        : `UPDATE engage.ops_alerts SET shop_told_at = $3, shop_told_severity = severity, shop_told_times = shop_told_times + 1 WHERE organization_id = $1 AND id = $2`,
      [orgId, a.id, ctx.now]);
    }
  });
  return reached;
}
