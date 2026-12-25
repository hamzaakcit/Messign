import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { categoryGranted, publishedConsentVersion } from './consent.js';
import { allowPushClickIp, allowPushReceiptIp, clientIp } from './limits.js';
import { verifyClickToken } from './pushClickToken.js';

/**
 * POST /api/engage/website/v1/push/click. Phase 7.1. No site key and no admin session — the service worker
 * that calls this has neither (push-worker.ts's own doc comment, and pushClickToken.ts's). The token is the
 * entire authentication: it is checked for a valid signature before any database access, and even once
 * verified it only ever lets this request do one thing — flip the one send row it names from 'accepted' to
 * 'clicked', once. Never returns anything about the send beyond whether that happened; there is nothing here
 * for a caller to read back.
 *
 * PX-02 (ADR-040): the same token also reports `event: 'received'` (the browser got the push and was told to show it)
 * and `event: 'closed'`. Those go to engage.website_push_receipts, never to the send row, which the dispatcher may still
 * hold locked. A request without `event` is a click, as from worker files that shops already host.
 */

type PushEvent = 'click' | 'received' | 'closed';

function parseEvent(value: unknown): PushEvent | null {
  if (value === undefined) return 'click';
  return value === 'received' || value === 'closed' ? value : null;
}

const MAX_ACTION_LEN = 100;

function corsHeaders(res: Response): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
}

export async function handlePushClick(req: Request, res: Response): Promise<void> {
  corsHeaders(res);
  try {
    const body = req.body;
    const event = parseEvent(body && typeof body === 'object' ? (body as Record<string, unknown>).event : undefined);
    if (!(event === 'click' ? allowPushClickIp : allowPushReceiptIp)(clientIp(req))) {
      res.status(429).json({ ok: false });
      return;
    }
    const token = body && typeof body === 'object' ? (body as Record<string, unknown>).token : undefined;
    const rawAction = body && typeof body === 'object' ? (body as Record<string, unknown>).action : undefined;
    const action = typeof rawAction === 'string' && rawAction.length >= 1 && rawAction.length <= MAX_ACTION_LEN ? rawAction : null;

    const claims = verifyClickToken(token);
    if (!claims || !event) {
      res.status(400).json({ ok: false });
      return;
    }
    const ok = await withEngageTenant(claims.organizationId, async (c) => {
      const recorded = event === 'click'
        ? await recordClick(c, claims.organizationId, claims.sendId, action)
        : await recordReceipt(c, claims.organizationId, claims.sendId, event);
      return recorded || recordTest(c, claims.organizationId, claims.sendId, event);
    });
    res.status(ok ? 200 : 400).json({ ok });
  } catch {
    // A click must never fail loudly back to the service worker — it already has the destination URL and
    // opens it regardless (push-worker.ts). Reporting ok:false here only means "not recorded", never an error.
    if (!res.headersSent) res.status(200).json({ ok: false });
  }
}

/** True when the token names a campaign send of this tenant. A close after a click is not a dismissal, so it is dropped.
 * The read takes no lock, and the insert's foreign key does not conflict with the dispatcher's claim. */
async function recordReceipt(c: PoolClient, orgId: string, sendId: string, event: 'received' | 'closed'): Promise<boolean> {
  const r = await c.query(
    `INSERT INTO engage.website_push_receipts AS r (send_id, organization_id, closed_at)
     SELECT s.id, s.organization_id, CASE WHEN $3 AND s.status <> 'clicked' THEN now() END
       FROM engage.website_push_sends s WHERE s.id = $1 AND s.organization_id = $2
     ON CONFLICT (send_id) DO UPDATE SET closed_at = COALESCE(r.closed_at, EXCLUDED.closed_at)`,
    [sendId, orgId, event === 'closed'],
  );
  return (r.rowCount ?? 0) > 0;
}

/** "Send test" carries the same kind of token, for a row that is no campaign send (pushTestSend.ts). */
async function recordTest(c: PoolClient, orgId: string, testId: string, event: PushEvent): Promise<boolean> {
  const r = await c.query(
    `UPDATE engage.website_push_tests
        SET received_at = COALESCE(received_at, now()),
            clicked_at = CASE WHEN $3 = 'click' THEN COALESCE(clicked_at, now()) ELSE clicked_at END,
            closed_at = CASE WHEN $3 = 'closed' AND clicked_at IS NULL THEN COALESCE(closed_at, now()) ELSE closed_at END
      WHERE id = $1 AND organization_id = $2`,
    [testId, orgId, event],
  );
  return (r.rowCount ?? 0) > 0;
}

interface ClickedRow { id: string; campaign_id: string; subscription_id: string; installation_id: string; visitor_id: string; client_consent_id: string | null }

/** True if this call (or an earlier, duplicate one for the same send) recorded the click. False only for a
 * token whose send row does not exist in this tenant, or was never actually accepted by a push service. */
async function recordClick(c: PoolClient, orgId: string, sendId: string, action: string | null): Promise<boolean> {
  const validAction = action ? await actionBelongsToCampaign(c, orgId, sendId, action) : null;
  const claimed = await c.query<ClickedRow>(
    `WITH clicked AS (
       UPDATE engage.website_push_sends s
          SET status = 'clicked', clicked_at = now(), clicked_action = $3, updated_at = now()
        WHERE s.id = $1 AND s.organization_id = $2 AND s.status = 'accepted'
       RETURNING s.id, s.campaign_id, s.subscription_id
     )
     SELECT clicked.id, clicked.campaign_id, clicked.subscription_id,
            sub.installation_id, sub.visitor_id, sub.client_consent_id
       FROM clicked JOIN engage.website_push_subscriptions sub ON sub.id = clicked.subscription_id`,
    [sendId, orgId, validAction],
  );
  const row = claimed.rows[0];
  if (!row) {
    // Not a fresh click: either this send was already clicked (a legitimate duplicate — the browser can fire
    // notificationclick more than once for the same notification) or the token names a send that was never
    // accepted, or never existed, in this tenant. Only the first of those is success.
    const already = await c.query(`SELECT 1 FROM engage.website_push_sends WHERE id = $1 AND organization_id = $2 AND status = 'clicked'`, [sendId, orgId]);
    const duplicate = (already.rowCount ?? 0) > 0;
    logInfo('website push click', { organizationId: orgId, result: duplicate ? 'duplicate' : 'not_found' });
    return duplicate;
  }
  await recordClickedEvent(c, orgId, row);
  logInfo('website push click', { organizationId: orgId, installationId: row.installation_id, result: 'clicked' });
  return true;
}

/** An action id that doesn't match one of the campaign's own buttons is dropped (stored NULL) rather than
 * rejecting the whole click — a stale or tampered action id should never cost the click itself. */
async function actionBelongsToCampaign(c: PoolClient, orgId: string, sendId: string, action: string): Promise<string | null> {
  const r = await c.query<{ actions: Array<{ action: string }> }>(
    `SELECT cmp.actions FROM engage.website_push_sends s
       JOIN engage.website_push_campaigns cmp ON cmp.id = s.campaign_id
      WHERE s.id = $1 AND s.organization_id = $2`,
    [sendId, orgId],
  );
  const actions = r.rows[0]?.actions ?? [];
  return actions.some((a) => a.action === action) ? action : null;
}

/** Same shape and dedup convention as pushDispatch.ts's recordDeliveredEvent — best-effort: a missing
 * published policy (narrowed since the send went out) skips the event, never the click itself. So does a consent
 * withdrawn since: the notification can still be on the screen, but nothing more is recorded about this visitor. */
async function recordClickedEvent(c: PoolClient, orgId: string, row: ClickedRow): Promise<void> {
  const published = await publishedConsentVersion(c, orgId, row.installation_id);
  if (published == null || row.client_consent_id == null) return;
  if (!(await categoryGranted(c, orgId, row.installation_id, row.client_consent_id, 'website_marketing', published))) return;
  await c.query('SELECT engage.ensure_website_event_partition(now())');
  const clientEventId = `push-clicked-${row.id}`;
  await c.query('SAVEPOINT push_clicked_event');
  try {
    const inserted = await c.query<{ id: string }>(
      `INSERT INTO engage.website_events (
         organization_id, installation_id, visitor_id, client_consent_id, client_event_id,
         name, category, policy_version, properties, occurred_at
       ) VALUES ($1, $2, $3, $4, $5, 'push_clicked', 'website_marketing', $6, $7::jsonb, now())
       RETURNING id`,
      [orgId, row.installation_id, row.visitor_id, row.client_consent_id, clientEventId, published, JSON.stringify({ campaignId: row.campaign_id })],
    );
    await c.query(
      `INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at)
       VALUES ($1, $2, $3, $4, now())`,
      [orgId, row.installation_id, clientEventId, inserted.rows[0]!.id],
    );
    await c.query('RELEASE SAVEPOINT push_clicked_event');
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT push_clicked_event');
    if ((err as { code?: string }).code !== '23505') throw err;
  }
}
