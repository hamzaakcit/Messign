import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { cartReportsOn, type CartReports } from '../journeys/cartJourney.js';
import { WebsiteError } from './errors.js';
import { loadInstallationOrigin } from './pushCampaigns.js';
import { loadReadyPush, saveReadyPushOn, stopReadyPush, type ReadyPush, type ReadyPushInput, type ReadyPushKind } from './readyPush.js';

/** The cart reminder of a website (PX-10, ADR-059): "a subscriber left a cart -> one push, unless they order first". */
const CART: ReadyPushKind = { name: 'cart-reminder', title: 'Cart reminder', stepId: 'reminder', reEntry: 'after_exit', trigger: 'cart_left' };
/** What the screen offers. Journeys can take any other time. */
export const CART_WAITS = [30, 60, 180, 1440] as const;

export interface CartReminder extends ReadyPush {
  /** How long after the visitor's last sign of life. Null: never made. */
  afterMinutes: number | null;
  /** What the website reported last. Without both it cannot be switched on. */
  reports: CartReports;
  /** Carts that were ordered, or emptied, before their reminder went out. */
  closedFirst: number;
}

async function load(c: PoolClient, orgId: string, installationId: string): Promise<CartReminder> {
  const { trigger, ...push } = await loadReadyPush(c, orgId, installationId, CART);
  const closed = push.journeyId ? (await c.query<{ before: number; waiting: number }>(
    `SELECT (SELECT count(*) FROM engage.enrollments e WHERE e.organization_id = $1 AND e.journey_id = $2 AND e.end_reason = 'exit_event'
               AND NOT EXISTS (SELECT 1 FROM engage.enrollment_steps s WHERE s.organization_id = $1 AND s.enrollment_id = e.id))::int AS before,
            (SELECT count(*) FROM engage.website_push_sends s JOIN engage.website_push_campaigns k ON k.id = s.campaign_id
               JOIN engage.journey_versions v ON v.id = k.journey_version_id
              WHERE v.organization_id = $1 AND v.journey_id = $2 AND s.status = 'failed' AND s.error_code = 'cart_closed')::int AS waiting`,
    [orgId, push.journeyId])).rows[0]! : { before: 0, waiting: 0 };
  return {
    ...push, results: { ...push.results, notSent: push.results.notSent - closed.waiting },
    afterMinutes: trigger?.type === 'cart_left' ? trigger.after_minutes : null,
    reports: await cartReportsOn(c, orgId, installationId), closedFirst: closed.before + closed.waiting,
  };
}

export function getCartReminder(orgId: string, installationId: string): Promise<CartReminder> {
  return withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId, true); // 404 for another shop's website
    return load(c, orgId, installationId);
  });
}

export function saveCartReminder(orgId: string, userId: string, installationId: string, raw: ReadyPushInput & { afterMinutes?: unknown }): Promise<CartReminder> {
  const { afterMinutes, ...content } = raw;
  const minutes = CART_WAITS.find((m) => m === afterMinutes);
  if (!minutes) throw new WebsiteError(400, `Choose how long to wait: ${CART_WAITS.join(', ')} minutes`, 'invalid');
  return withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    const { cart, order } = await cartReportsOn(c, orgId, installationId);
    if (!cart || !order) throw new WebsiteError(409, `This website has not reported ${!cart ? 'a cart' : 'an order'} in the last 30 days, so buyers could be reminded of what they already bought`, 'not_reported');
    await saveReadyPushOn(c, orgId, userId, installationId, CART, { type: 'cart_left', website: installationId, after_minutes: minutes }, content);
    return load(c, orgId, installationId);
  });
}

export async function stopCartReminder(orgId: string, userId: string, installationId: string): Promise<CartReminder> {
  await stopReadyPush(orgId, userId, installationId, CART);
  return getCartReminder(orgId, installationId);
}
