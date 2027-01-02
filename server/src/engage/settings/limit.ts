import type { PoolClient } from 'pg';
import { priceOn, spentThisMonth } from '../messaging/gate.js';

/** The monthly limit for emails and how much of it is used: one place for the Settings page (state.ts) and the alerts (ops/). The sums are the gate's own. */

export interface EmailLimit {
  /** In minor units. */
  capMinor: number; spentMinor: number; currency: string;
  /** The next campaign email does not fit any more. */
  reached: boolean;
  /** The first day of the next month in the shop's time zone, "2027-02-01". */
  renewsOn: string;
}

export async function emailLimitOn(c: PoolClient, orgId: string, emailConfig: Record<string, unknown> | undefined, now: Date): Promise<{ limit: EmailLimit | null; price: { unitMinor: number; currency: string } | null }> {
  const s = (await c.query<{ timezone: string; renews: string }>(
    `SELECT timezone, to_char(date_trunc('month', $2::timestamptz AT TIME ZONE timezone) + interval '1 month', 'YYYY-MM-DD') AS renews
       FROM engage.tenant_settings WHERE organization_id = $1`, [orgId, now])).rows[0]!;
  const cap = (await c.query<{ cap: string; currency: string }>(
    `SELECT monthly_cap_minor::text AS cap, currency FROM engage.budget_caps WHERE organization_id = $1 AND channel = 'email'`, [orgId])).rows[0];
  const row = await priceOn(c, orgId, 'email', 'marketing', emailConfig, now);
  const price = row ? { unitMinor: Number(row.unit_cost_minor), currency: row.currency } : null;
  if (!cap) return { limit: null, price };
  const spentMinor = await spentThisMonth(c, orgId, 'email', cap.currency, s.timezone, now);
  return {
    price,
    limit: { capMinor: Number(cap.cap), spentMinor, currency: cap.currency, renewsOn: s.renews, reached: price?.currency === cap.currency && spentMinor + price.unitMinor > Number(cap.cap) },
  };
}
