import { createECDH, randomBytes, randomUUID } from 'crypto';
import type pg from 'pg';
import { encryptPushSubscription } from '../engage/crypto.js';
import { withEngageTenant } from '../engage/db.js';
import { ensureVapidKeysOn } from '../engage/website/pushVapid.js';

/**
 * Invented website, subscribers and push campaigns for the pace measurement (engagePushBench.ts) and its tests. Written
 * straight into a LOCAL database: making thousands of subscribers through the public endpoints would take longer than
 * sending to them. The rows are what those endpoints write, with real encryption. `admin` is the local owner's pool.
 */

export interface SeededSite { org: string; installationId: string }

export async function seedPushSite(admin: pg.Pool, org: string): Promise<SeededSite> {
  await admin.query(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [org]);
  const installationId = (await admin.query<{ id: string }>(
    `INSERT INTO engage.website_installations (organization_id, origin, environment, mode, status, verification_status, verified_at, verification_expires_at, push_quiet_start, push_quiet_end)
     VALUES ($1, $2, 'production', 'live', 'active', 'verified', now(), now() + interval '30 days', NULL, NULL) RETURNING id`,
    [org, `https://shop-${randomBytes(6).toString('hex')}.example.com`])).rows[0]!.id;
  const policy = (await admin.query<{ id: string }>(
    `INSERT INTO engage.website_consent_policies (organization_id, installation_id, policy_text, categories)
     VALUES ($1, $2, 'Notifications.', ARRAY['essential', 'website_marketing']) RETURNING id`, [org, installationId])).rows[0]!.id;
  await withEngageTenant(org, async (c) => {
    await c.query('SELECT engage.publish_website_consent_policy($1)', [policy]);
    await ensureVapidKeysOn(c, org, installationId);
  });
  return { org, installationId };
}

/** One subscription each, with consent. Endpoints are `https://fcm.googleapis.com/fcm/send/<name>-<n>`; nothing calls them. */
export async function seedPushSubscribers(admin: pg.Pool, site: SeededSite, people: number, name = 'p'): Promise<void> {
  const browser = createECDH('prime256v1');
  const p256dh = browser.generateKeys('base64url');
  const auth = randomBytes(16).toString('base64url');
  for (let from = 0; from < people; from += 5000) {
    const rows = Array.from({ length: Math.min(5000, people - from) }, (_, i) => {
      const visitor = randomUUID();
      const sealed = encryptPushSubscription(
        { endpoint: `https://fcm.googleapis.com/fcm/send/${name}-${from + i}`, p256dh, auth },
        { organizationId: site.org, installationId: site.installationId, visitorId: visitor });
      return { visitor, consent: randomUUID(), hash: randomBytes(32).toString('hex'), secret: sealed.ciphertext, key: sealed.keyId };
    });
    const args = [site.org, site.installationId, rows.map((r) => r.visitor), rows.map((r) => r.consent), rows.map((r) => r.hash)];
    await admin.query(
      `INSERT INTO engage.website_visitors (id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id)
       SELECT v, $1, $2, 'mvi_' || left(h, 8), h, 'production', now() + interval '300 days', c FROM unnest($3::uuid[], $4::uuid[], $5::text[]) AS x(v, c, h)`, args);
    await admin.query(
      `INSERT INTO engage.website_consent_state (organization_id, installation_id, client_consent_id, policy_version, category, decision, recorded_at, event_seq)
       SELECT $1, $2, c, 1, k, 'granted', now(), 1 FROM unnest($3::uuid[]) AS c CROSS JOIN unnest(ARRAY['essential', 'website_marketing']) AS k`, [site.org, site.installationId, args[3]]);
    await admin.query(
      `INSERT INTO engage.website_push_subscriptions (organization_id, installation_id, visitor_id, client_consent_id, endpoint_hash, secret_ciphertext, key_id)
       SELECT $1, $2, v, c, h, s, k FROM unnest($3::uuid[], $4::uuid[], $5::text[], $6::bytea[], $7::text[]) AS x(v, c, h, s, k)`,
      [...args, rows.map((r) => r.secret), rows.map((r) => r.key)]);
  }
}

/** A campaign to every subscriber of the site, due `dueSql` (now, unless a test wants it late). */
export async function seedPushCampaign(admin: pg.Pool, site: SeededSite, dueSql = 'now()'): Promise<string> {
  const id = (await admin.query<{ id: string }>(
    `INSERT INTO engage.website_push_campaigns (organization_id, installation_id, name, title, body, status, scheduled_at)
     VALUES ($1, $2, 'Bench', 'New arrivals', 'The autumn books are here. Have a look before the weekend.', 'scheduled', now()) RETURNING id`, [site.org, site.installationId])).rows[0]!.id;
  await admin.query(
    `INSERT INTO engage.website_push_sends (organization_id, campaign_id, subscription_id, next_attempt_at)
     SELECT organization_id, $2, id, ${dueSql} FROM engage.website_push_subscriptions WHERE installation_id = $1`, [site.installationId, id]);
  return id;
}
