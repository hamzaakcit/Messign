import type { PoolClient } from 'pg';
import { errorFields, logError } from '../log.js';
import type { DefinitionIssue, JourneyDefinition } from './definition.js';
import { enroll } from './enroll.js';

/**
 * Journeys that start when a browser left a cart on the website (PX-10, ADR-059). They run for a browser that subscribed to
 * push, from what that browser itself reported (Messign('track', …)), so nobody needs to be known.
 *
 *   cart_add                         the browser enters, and the clock starts
 *   cart_add, checkout_started,      still there: as long as the first step has not begun, the clock starts again
 *   page_view
 *   order_completed, cart_cleared    it ends at once, and a reminder that waits (for the morning, for example) does not go out
 *
 * The clock is this server's: that of a visitor's computer can be wrong by days.
 */

export const CART_ADDED = 'cart_add';
export const ORDER_DONE = 'order_completed';
const CLOSED: readonly string[] = [ORDER_DONE, 'cart_cleared'];
const STILL_THERE: readonly string[] = [CART_ADDED, 'checkout_started', 'page_view'];
/** A subscriber who left a cart longer ago than this gets no reminder of it, and a report older than the second counts as none. */
const OPEN_CART_HOURS = 24;
const REPORTED_DAYS = 30;

/** Inside the transaction of the events. A failure here never costs the events. `events`: new ones, in the order they happened. */
export async function followCart(c: PoolClient, orgId: string, installationId: string, visitorId: string, events: ReadonlyArray<{ id: string; name: string }>): Promise<void> {
  const last = events.map((e) => CLOSED.includes(e.name)).lastIndexOf(true);
  const after = events.slice(last + 1).filter((e) => STILL_THERE.includes(e.name));
  if (last < 0 && after.length === 0) return;
  await c.query('SAVEPOINT cart_journeys');
  try {
    if (last >= 0) await closeCart(c, orgId, visitorId);
    else await startClockAgain(c, orgId, visitorId);
    const added = after.filter((e) => e.name === CART_ADDED).pop();
    if (added) await startCartJourneys(c, orgId, installationId, visitorId, added.id);
    await c.query('RELEASE SAVEPOINT cart_journeys');
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT cart_journeys');
    logError('cart journeys not updated', { organizationId: orgId, installationId, ...errorFields(err) });
  }
}

/** A browser has just subscribed: the cart it has already filled counts too. */
export async function startWithOpenCart(c: PoolClient, orgId: string, installationId: string, visitorId: string): Promise<void> {
  await c.query('SAVEPOINT cart_journeys');
  try {
    const last = (await c.query<{ id: string; name: string }>(
      `SELECT id, name FROM engage.website_events
        WHERE organization_id = $1 AND visitor_id = $2 AND installation_id = $3 AND name = ANY($4::text[]) AND received_at > now() - make_interval(hours => $5)
        ORDER BY received_at DESC, occurred_at DESC LIMIT 1`, [orgId, visitorId, installationId, [CART_ADDED, ...CLOSED], OPEN_CART_HOURS])).rows[0];
    if (last?.name === CART_ADDED) await startCartJourneys(c, orgId, installationId, visitorId, last.id);
    await c.query('RELEASE SAVEPOINT cart_journeys');
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT cart_journeys');
    logError('cart journeys for a new push subscriber not started', { organizationId: orgId, installationId, ...errorFields(err) });
  }
}

async function startCartJourneys(c: PoolClient, orgId: string, installationId: string, visitorId: string, eventId: string): Promise<void> {
  const running = (await c.query<{ journey_id: string; version_id: string; definition: JourneyDefinition }>(
    `SELECT journey_id, id AS version_id, definition FROM engage.journey_versions
      WHERE organization_id = $1 AND activated_at IS NOT NULL AND deactivated_at IS NULL
        AND definition->'trigger'->>'type' = 'cart_left' AND definition->'trigger'->>'website' = $2
        AND EXISTS (SELECT 1 FROM engage.website_push_subscriptions s WHERE s.organization_id = $1 AND s.visitor_id = $3 AND s.status = 'active')
      ORDER BY journey_id`, [orgId, installationId, visitorId])).rows;
  const now = new Date();
  for (const j of running) {
    if (j.definition.trigger.type !== 'cart_left') continue;
    await enroll(c, orgId, {
      journeyId: j.journey_id, versionId: j.version_id, visitorId, kind: 'cart_left', key: `cart:${eventId}`,
      requestHash: null, payload: {}, enteredAt: now, definition: j.definition, now: new Date(now.getTime() + j.definition.trigger.after_minutes * 60_000),
    });
  }
}

async function startClockAgain(c: PoolClient, orgId: string, visitorId: string): Promise<void> {
  await c.query(
    `UPDATE engage.enrollments e SET next_run_at = $3::timestamptz + make_interval(mins => (v.definition->'trigger'->>'after_minutes')::int), updated_at = now()
       FROM engage.journey_versions v
      WHERE e.organization_id = $1 AND e.visitor_id = $2 AND e.trigger_kind = 'cart_left' AND e.status = 'active'
        AND v.organization_id = $1 AND v.id = e.journey_version_id
        AND NOT EXISTS (SELECT 1 FROM engage.enrollment_steps s WHERE s.organization_id = $1 AND s.enrollment_id = e.id)`, [orgId, visitorId, new Date()]);
}

/**
 * The enrollment first: a run that is just queueing the reminder holds that row, so the second statement sees what it queued.
 * One that is already on its way to the push service cannot be called back.
 */
async function closeCart(c: PoolClient, orgId: string, visitorId: string): Promise<void> {
  await c.query(
    `UPDATE engage.enrollments SET status = 'exited', end_reason = 'exit_event', ended_at = $3, updated_at = now()
      WHERE organization_id = $1 AND visitor_id = $2 AND trigger_kind = 'cart_left' AND status = 'active'`, [orgId, visitorId, new Date()]);
  await c.query(
    `UPDATE engage.website_push_sends s SET status = 'failed', error_code = 'cart_closed', updated_at = now()
       FROM engage.website_push_subscriptions b, engage.website_push_campaigns k, engage.journey_versions v
      WHERE b.organization_id = $1 AND b.visitor_id = $2 AND s.subscription_id = b.id AND s.status = 'queued'
        AND k.id = s.campaign_id AND v.organization_id = $1 AND v.id = k.journey_version_id AND v.definition->'trigger'->>'type' = 'cart_left'`, [orgId, visitorId]);
}

export interface CartReports { cart: string | null; order: string | null }

/** When the website last reported something in a cart, and an order. Null: not in the last 30 days. */
export async function cartReportsOn(c: PoolClient, orgId: string, installationId: string): Promise<CartReports> {
  const at = async (name: string): Promise<string | null> => (await c.query<{ at: Date | null }>(
    `SELECT max(occurred_at) AS at FROM engage.website_events
      WHERE organization_id = $1 AND installation_id = $2 AND name = $3 AND occurred_at > now() - make_interval(days => $4)`,
    [orgId, installationId, name, REPORTED_DAYS])).rows[0]?.at?.toISOString() ?? null;
  return { cart: await at(CART_ADDED), order: await at(ORDER_DONE) };
}

/** At activation: a website that does not report its orders would remind people of what they have already bought. */
export async function cartReportIssues(c: PoolClient, orgId: string, d: JourneyDefinition): Promise<DefinitionIssue[]> {
  if (d.trigger.type !== 'cart_left') return [];
  const reports = await cartReportsOn(c, orgId, d.trigger.website);
  return ([['cart', CART_ADDED], ['order', ORDER_DONE]] as const).filter(([k]) => !reports[k])
    .map(([, name]) => ({ path: 'trigger.website', message: `the website has not reported "${name}" in the last ${REPORTED_DAYS} days` }));
}
