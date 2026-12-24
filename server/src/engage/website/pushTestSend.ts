import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { decryptPushSubscription, type PushSubscriptionSecrets } from '../crypto.js';
import { logInfo } from '../log.js';
import { webPushHold, WEB_PUSH_HOLD_MESSAGE } from '../messaging/gate.js';
import { categoryGranted, publishedConsentVersion } from './consent.js';
import { WebsiteError } from './errors.js';
import { allowPushTestSendInstall } from './limits.js';
import {
  MAX_ACTIONS, TITLE_MAX, BODY_MAX, assertReady, isHttpsUrl, isNonEmptyString, isSameOrigin,
  loadInstallationOrigin, validateActions, validateUrl, type PushAction,
} from './pushCampaigns.js';
import { sendOne } from './pushDispatch.js';
import { loadVapidKeys } from './pushVapid.js';

/**
 * Phase 7.1: "Send test notification" from the campaign builder. Deliberately not a 7c/7d send — it never
 * writes a engage.website_push_sends row, so it can never appear in a real campaign's sendCounts or the
 * dashboard's click metrics, and it goes out through web-push directly rather than the dispatch queue, so
 * there is no retry: a transient failure here is reported once, not requeued. The one thing it reuses from
 * the real path is sendOne (pushDispatch.ts) — the exact same network call and error classification, so
 * "accepted"/"failed" means the same thing it means for a real send. It obeys the send switches (webPushHold):
 * refused with SEND_MODE off or the tenant's sending off; allowed in sandbox, unlike a campaign.
 *
 * Only ever targets a subscriptionId already on file for this installation — never a client-supplied raw
 * endpoint — so the SSRF allowlist in push.ts (checked once, at subscribe time, for every subscription that
 * can ever exist here) covers this path too, with no new validation of its own needed.
 */

export interface TestSendCandidate { id: string; browserHint: string | null; createdAt: string; lastDeliveredAt: string | null }

/** For the "pick your own subscription" dropdown — never the endpoint or keys, only enough to let an admin
 * recognize their own browser among recent active subscribers. */
export async function listTestSendCandidates(orgId: string, installationId: string): Promise<TestSendCandidate[]> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query<{ id: string; browser_hint: string | null; created_at: Date; last_delivered_at: Date | null }>(
      `SELECT id, browser_hint, created_at, last_delivered_at FROM engage.website_push_subscriptions
        WHERE organization_id = $1 AND installation_id = $2 AND status = 'active'
        ORDER BY created_at DESC LIMIT 20`,
      [orgId, installationId],
    );
    return r.rows.map((row) => ({
      id: row.id, browserHint: row.browser_hint,
      createdAt: row.created_at.toISOString(), lastDeliveredAt: row.last_delivered_at?.toISOString() ?? null,
    }));
  });
}

export interface SendTestPushInput {
  subscriptionId: unknown;
  title: unknown;
  body?: unknown;
  iconUrl?: unknown;
  imageUrl?: unknown;
  destinationUrl?: unknown;
  actions?: unknown;
}

export interface TestSendResult { status: 'accepted' | 'failed'; code?: string }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function validateContent(raw: SendTestPushInput): { title: string; body: string | null; iconUrl: string | null; imageUrl: string | null; destinationUrl: string | null; actions: PushAction[] } {
  if (!isNonEmptyString(raw.title, TITLE_MAX)) throw new WebsiteError(400, 'Invalid title', 'invalid');
  let body: string | null = null;
  if (raw.body !== undefined && raw.body !== null) {
    if (!isNonEmptyString(raw.body, BODY_MAX)) throw new WebsiteError(400, 'Invalid body', 'invalid');
    body = raw.body;
  }
  return {
    title: raw.title.trim(),
    body,
    iconUrl: validateUrl(raw.iconUrl, 'iconUrl'),
    imageUrl: validateUrl(raw.imageUrl, 'imageUrl'),
    destinationUrl: validateUrl(raw.destinationUrl, 'destinationUrl'),
    actions: validateActions(raw.actions).slice(0, MAX_ACTIONS),
  };
}

interface SubscriptionRow { visitor_id: string; client_consent_id: string | null; secret_ciphertext: Buffer; key_id: string; status: string }

export async function sendTestPushNotification(orgId: string, installationId: string, raw: SendTestPushInput): Promise<TestSendResult> {
  if (!allowPushTestSendInstall(installationId)) throw new WebsiteError(429, 'Rate limit exceeded', 'rate_limited');
  if (typeof raw.subscriptionId !== 'string' || !UUID_RE.test(raw.subscriptionId)) throw new WebsiteError(400, 'Invalid subscriptionId', 'invalid');
  const content = validateContent(raw);

  return withEngageTenant(orgId, async (c) => {
    const hold = await webPushHold(c, orgId, 'test');
    if (hold) throw new WebsiteError(409, WEB_PUSH_HOLD_MESSAGE[hold], hold);
    const origin = await loadInstallationOrigin(c, orgId, installationId);
    if (content.destinationUrl && !isSameOrigin(content.destinationUrl, origin)) {
      throw new WebsiteError(400, "destinationUrl must be on the installation's own origin", 'cross_origin_destination');
    }
    await assertReady(c, orgId, installationId);

    const sub = await loadSubscription(c, orgId, installationId, raw.subscriptionId as string);
    if (sub.status !== 'active') throw new WebsiteError(409, 'Subscription is not active', 'subscription_not_active');

    const published = await publishedConsentVersion(c, orgId, installationId);
    const granted = sub.client_consent_id != null && published != null
      && await categoryGranted(c, orgId, installationId, sub.client_consent_id, 'website_marketing', published);
    if (!granted) throw new WebsiteError(403, 'Marketing consent is required', 'consent_required');

    const keys = await loadVapidKeys(orgId, installationId);
    if (!keys) throw new WebsiteError(409, 'VAPID keys are not available', 'vapid_unavailable');

    let secrets: PushSubscriptionSecrets;
    try {
      secrets = decryptPushSubscription(sub.secret_ciphertext, sub.key_id, { organizationId: orgId, installationId, visitorId: sub.visitor_id });
    } catch {
      throw new WebsiteError(409, 'Subscription is corrupt', 'subscription_corrupt');
    }

    // The "[Test] " marker is fixed, never the admin's own text, so a test send is always visually
    // distinguishable on the receiving device from a real campaign's notification.
    const payload = JSON.stringify({
      title: `[Test] ${content.title}`,
      body: content.body ?? undefined,
      icon: content.iconUrl ?? undefined,
      image: content.imageUrl ?? undefined,
      url: content.destinationUrl ?? undefined,
      actions: content.actions.length > 0 ? content.actions : undefined,
    });

    const outcome = await sendOne(secrets, payload, keys);
    if (outcome.kind === 'accepted') {
      logInfo('website push test send', { organizationId: orgId, installationId, result: 'accepted' });
      return { status: 'accepted' };
    }
    const code = outcome.kind === 'failed' ? outcome.code : `${outcome.code}_not_retried`;
    if (outcome.kind === 'failed' && outcome.invalidateSubscription) {
      await c.query(`UPDATE engage.website_push_subscriptions SET status = 'invalid', updated_at = now() WHERE id = $1 AND status <> 'revoked'`, [raw.subscriptionId]);
    }
    logInfo('website push test send', { organizationId: orgId, installationId, result: 'failed', code });
    return { status: 'failed', code };
  });
}

async function loadSubscription(c: PoolClient, orgId: string, installationId: string, subscriptionId: string): Promise<SubscriptionRow> {
  const r = await c.query<SubscriptionRow>(
    `SELECT visitor_id, client_consent_id, secret_ciphertext, key_id, status FROM engage.website_push_subscriptions
      WHERE organization_id = $1 AND installation_id = $2 AND id = $3`,
    [orgId, installationId, subscriptionId],
  );
  const row = r.rows[0];
  if (!row) throw new WebsiteError(404, 'Subscription not found', 'not_found');
  return row;
}
