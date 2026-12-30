import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { encryptPushSubscription, type PushSubscriptionSecrets } from '../crypto.js';
import { startWithOpenCart } from '../journeys/cartJourney.js';
import { requestJourneyTick } from '../journeys/journeyJob.js';
import { startPushJourneys } from '../journeys/pushJourney.js';
import { logInfo } from '../log.js';
import { verificationOpen } from './audience.js';
import { authenticateSiteKey, type ResolvedSite } from './authenticate.js';
import { categoryGranted, publishedConsentVersion } from './consent.js';
import { processWebsiteEnvironment } from './environment.js';
import { markVerificationExpired } from './installations.js';
import {
  allowPushConfigInstall, allowPushConfigIp, allowPushRenewInstall, allowPushRenewIp, allowPushStatusInstall, allowPushStatusIp,
  allowPushSubscribeInstall, allowPushSubscribeIp, allowPushUnsubscribeInstall, allowPushUnsubscribeIp,
  forSite, noteKeyFailure, pushSubscribeInstallDayLimit,
} from './limits.js';
import { issueRenewToken, verifyRenewToken } from './pushClickToken.js';
import { isTimeZone } from './pushLimits.js';
import { getOrCreateVapidPublicKey } from './pushVapid.js';
import { setWebsiteCors } from './publicCors.js';
import { requestAudience } from './siteAudience.js';
import { consumePushSubscribeQuotaOn, utcDay } from './quota.js';
import { hashEquals, looksLikeVisitorToken, sha256Hex } from './tokens.js';

/**
 * POST /api/engage/website/v1/push/{subscribe,unsubscribe,status,renew}, GET .../push/config.
 * Phase 7a: subscription lifecycle only. No delivery here (7c) and no campaign/audience code (7d).
 *
 * A push subscription requires a visitor — unlike events.ts's track/page, which degrade a missing or invalid
 * visitor to "no visitor" because identity there is attribution metadata, here the visitor IS what makes a
 * subscription revocable and re-checkable at send time (architecture doc §5). A subscribe or status call
 * with no valid visitor is refused, not silently anonymized.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_ENDPOINT_LEN = 2000;
const MAX_KEY_LEN = 400;

// Push-service endpoints a legitimate Web Push subscription can ever point at. Anything else is refused
// before the server ever makes an outbound request to it (SSRF — architecture doc §10).
const ALLOWED_PUSH_HOSTS: RegExp[] = [
  /^fcm\.googleapis\.com$/,                 // Chrome, Edge, most Chromium browsers (FCM)
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /(^|\.)push\.apple\.com$/,                // Safari (macOS and iOS/iPadOS home-screen apps)
  /(^|\.)notify\.windows\.com$/,            // Legacy Edge/WNS
];

interface Reply { status: number; body: Record<string, unknown> }
class PushFailure extends Error {
  constructor(readonly status: number, readonly error: string, readonly code: string) {
    super(code);
    this.name = 'PushFailure';
  }
}

function codeReply(status: number, error: string, code: string): Reply {
  return { status, body: { error, code } };
}
function send(res: Response, reply: Reply): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(reply.status).json(reply.body);
}

/** In test mode only an enrolled test browser can subscribe. Status and unsubscribe stay open to everyone. */
const testModeReply = (): Reply => codeReply(403, 'This website is in test mode', 'test_mode');

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** HTTPS only on its normal port, no user name, a bounded length, and a hostname matching a known push service. */
export function isAllowedPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > MAX_ENDPOINT_LEN) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  return ALLOWED_PUSH_HOSTS.some((re) => re.test(url.hostname));
}

function isKeyString(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= MAX_KEY_LEN;
}

/** A coarse, storable browser family — never the raw User-Agent string. */
export function browserHint(userAgent: string | undefined): string | null {
  const ua = userAgent ?? '';
  if (!ua) return null;
  if (/Edg\//.test(ua)) return 'edge';
  if (/OPR\//.test(ua)) return 'opera';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/CriOS\//.test(ua)) return 'chrome_ios';
  if (/FxiOS\//.test(ua)) return 'firefox_ios';
  if (/Chrome\//.test(ua)) return 'chrome';
  if (/Version\/.*Safari\//.test(ua)) return 'safari';
  return 'other';
}

/** What the browser's own subscription says. */
function parseSubscription(subscription: unknown): PushSubscriptionSecrets | null {
  if (!isPlainObject(subscription)) return null;
  const subKeys = Object.keys(subscription);
  if (subKeys.length !== 2 || !subKeys.includes('endpoint') || !subKeys.includes('keys')) return null;
  if (!isAllowedPushEndpoint(subscription.endpoint)) return null;
  const keys = subscription.keys;
  if (!isPlainObject(keys)) return null;
  const keyKeys = Object.keys(keys);
  if (keyKeys.length !== 2 || !keyKeys.includes('p256dh') || !keyKeys.includes('auth')) return null;
  if (!isKeyString(keys.p256dh) || !isKeyString(keys.auth)) return null;
  return { endpoint: subscription.endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

interface SubscribePayload {
  clientConsentId: string;
  policyVersion: number;
  visitorToken: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  /** The browser's own, for quiet hours and "at this hour for each visitor" (ADR-046). An unknown one is not kept. */
  timeZone: string | null;
}

function parseSubscribePayload(body: unknown): SubscribePayload | null {
  if (!isPlainObject(body)) return null;
  const keys = Object.keys(body);
  const allowed = new Set(['clientConsentId', 'policyVersion', 'visitorToken', 'subscription', 'timeZone']);
  if (keys.some((key) => !allowed.has(key)) || !['clientConsentId', 'policyVersion', 'visitorToken', 'subscription'].every((key) => keys.includes(key))) {
    return null;
  }
  const { clientConsentId, policyVersion, visitorToken, subscription, timeZone } = body as Record<string, unknown>;
  if (typeof clientConsentId !== 'string' || !UUID_RE.test(clientConsentId.toLowerCase())) return null;
  if (typeof policyVersion !== 'number' || !Number.isInteger(policyVersion) || policyVersion < 1) return null;
  if (typeof visitorToken !== 'string' || !looksLikeVisitorToken(visitorToken)) return null;
  const secrets = parseSubscription(subscription);
  if (!secrets) return null;
  return {
    clientConsentId: clientConsentId.toLowerCase(),
    policyVersion,
    visitorToken,
    ...secrets,
    timeZone: typeof timeZone === 'string' ? timeZone : null,
  };
}

interface IdentifyPayload { visitorToken: string; endpoint: string }

function parseIdentifyPayload(body: unknown): IdentifyPayload | null {
  if (!isPlainObject(body)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 2 || !keys.includes('visitorToken') || !keys.includes('endpoint')) return null;
  const { visitorToken, endpoint } = body as Record<string, unknown>;
  if (typeof visitorToken !== 'string' || !looksLikeVisitorToken(visitorToken)) return null;
  if (!isAllowedPushEndpoint(endpoint)) return null;
  return { visitorToken, endpoint };
}

interface StatusPayload extends IdentifyPayload { clientConsentId: string }

/** Status also needs the client-consent id: eligibility is a consent-ledger read, and that ledger is keyed
 * by clientConsentId (same subject the SDK's consent/track calls already carry), not by visitor id. */
function parseStatusPayload(body: unknown): StatusPayload | null {
  if (!isPlainObject(body)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 3 || !keys.includes('visitorToken') || !keys.includes('endpoint') || !keys.includes('clientConsentId')) return null;
  const { visitorToken, endpoint, clientConsentId } = body as Record<string, unknown>;
  if (typeof visitorToken !== 'string' || !looksLikeVisitorToken(visitorToken)) return null;
  if (!isAllowedPushEndpoint(endpoint)) return null;
  if (typeof clientConsentId !== 'string' || !UUID_RE.test(clientConsentId.toLowerCase())) return null;
  return { visitorToken, endpoint, clientConsentId: clientConsentId.toLowerCase() };
}

/** Same gate as events.ts's installationGate, factored per-file by this codebase's own convention. */
async function installationGate(site: ResolvedSite, opts: { requireActive: boolean }): Promise<Reply | null> {
  const now = new Date();
  const processEnv = processWebsiteEnvironment();
  if (!processEnv) return codeReply(503, 'Website environment is not configured', 'environment_unset');
  if (site.environment !== processEnv) return codeReply(403, 'This server does not serve that installation', 'environment_mismatch');
  if (!opts.requireActive) return null;
  if (site.status !== 'active') {
    const code = site.status === 'disabled' ? 'disabled' : 'not_active';
    return codeReply(403, 'Installation is not active', code);
  }
  if (!verificationOpen(site.verificationExpiresAt, now)) {
    try { await markVerificationExpired(site.organizationId, site.installationId, now); } catch { /* deny either way */ }
    const code = site.verificationExpiresAt ? 'verification_expired' : 'verification_required';
    return codeReply(403, 'Domain verification is not current', code);
  }
  return null;
}

/** A missing, expired, revoked, or withdrawn token is a resolved "null" here — callers decide whether that
 * refuses the request (subscribe, status) or is treated as already-done (unsubscribe). */
async function resolveVisitorId(c: PoolClient, site: ResolvedSite, visitorToken: string): Promise<string | null> {
  const hash = sha256Hex(visitorToken);
  const r = await c.query<{ id: string; visitor_hash: string }>(
    `SELECT id, visitor_hash FROM engage.website_visitors
      WHERE organization_id = $1 AND installation_id = $2 AND visitor_hash = $3
        AND revoked_at IS NULL AND storage_withdrawn_at IS NULL AND expires_at > now()`,
    [site.organizationId, site.installationId, hash],
  );
  const row = r.rows[0];
  if (!row || !hashEquals(row.visitor_hash, visitorToken)) return null;
  return row.id;
}

// ---------------------------------------------------------------------------------------------------------------
// GET /push/config
// ---------------------------------------------------------------------------------------------------------------

export async function handlePushConfig(req: Request, res: Response): Promise<void> {
  try {
    if (!await allowPushConfigIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    const gate = await installationGate(site, { requireActive: true });
    if (gate) return void send(res, gate);
    if (!await allowPushConfigInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    if (await requestAudience(site, req) === 'none') return void send(res, testModeReply());
    const publicKey = await getOrCreateVapidPublicKey(site.organizationId, site.installationId);
    send(res, { status: 200, body: { publicKey, timeZone: true } }); // timeZone: this server takes one on subscribe; an older one refuses the request
  } catch (err) {
    logInfo('website push config', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

// ---------------------------------------------------------------------------------------------------------------
// POST /push/subscribe
// ---------------------------------------------------------------------------------------------------------------

export async function handlePushSubscribe(req: Request, res: Response): Promise<void> {
  try {
    await serveSubscribe(req, res);
  } catch (err) {
    if (err instanceof PushFailure) {
      logInfo('website push subscribe', { result: err.code });
      send(res, codeReply(err.status, err.error, err.code));
      return;
    }
    logInfo('website push subscribe', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

async function serveSubscribe(req: Request, res: Response): Promise<void> {
  if (!await allowPushSubscribeIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

  const parsed = parseSubscribePayload(req.body ?? {});
  if (!parsed) return void send(res, codeReply(400, 'Invalid request', 'invalid'));

  const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
  if (!site) {
    if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
  }
  setWebsiteCors(res, site.origin);

  const gate = await installationGate(site, { requireActive: true });
  if (gate) return void send(res, gate);
  if (!await allowPushSubscribeInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
  if (await requestAudience(site, req) === 'none') return void send(res, testModeReply());

  const hint = browserHint(req.header('user-agent'));
  const { started, ...reply } = await withEngageTenant(site.organizationId, (c) => recordSubscribe(c, site, parsed, hint));
  if (started) requestJourneyTick(); // the welcome push does not wait for the next minute
  logInfo('website push subscribe', { installationId: site.installationId, result: reply.status === 200 ? 'subscribed' : String(reply.body.code ?? 'error') });
  send(res, reply);
}

async function recordSubscribe(c: PoolClient, site: ResolvedSite, payload: SubscribePayload, hint: string | null): Promise<Reply & { started: boolean }> {
  const published = await publishedConsentVersion(c, site.organizationId, site.installationId);
  if (published == null) throw new PushFailure(404, 'No published policy', 'policy_unpublished');
  if (published !== payload.policyVersion) throw new PushFailure(409, 'Policy version is not current', 'stale_policy');

  const visitorId = await resolveVisitorId(c, site, payload.visitorToken);
  if (!visitorId) throw new PushFailure(403, 'Visitor is not active', 'visitor_unknown');

  const granted = await categoryGranted(c, site.organizationId, site.installationId, payload.clientConsentId, 'website_marketing', published);
  if (!granted) throw new PushFailure(403, 'Marketing consent is required', 'consent_required');

  const endpointHash = sha256Hex(payload.endpoint);
  const existing = await c.query<{ status: string }>(
    `SELECT status FROM engage.website_push_subscriptions WHERE installation_id = $1 AND endpoint_hash = $2`,
    [site.installationId, endpointHash],
  );
  if (existing.rows.length === 0) {
    const allowed = await consumePushSubscribeQuotaOn(c, site.organizationId, site.installationId, utcDay(), forSite(site.installationId, pushSubscribeInstallDayLimit()));
    if (!allowed) throw new PushFailure(429, 'Rate limit exceeded', 'quota_exceeded');
  }

  const secrets: PushSubscriptionSecrets = { endpoint: payload.endpoint, p256dh: payload.p256dh, auth: payload.auth };
  const sealed = encryptPushSubscription(secrets, { organizationId: site.organizationId, installationId: site.installationId, visitorId });

  const timeZone = await isTimeZone(c, payload.timeZone) ? payload.timeZone : null;
  const row = await c.query<{ id: string }>(
    `INSERT INTO engage.website_push_subscriptions
       (organization_id, installation_id, visitor_id, client_consent_id, endpoint_hash, secret_ciphertext, key_id, browser_hint, time_zone, status, revoked_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', NULL)
     ON CONFLICT (installation_id, endpoint_hash) DO UPDATE SET
       visitor_id = EXCLUDED.visitor_id, client_consent_id = EXCLUDED.client_consent_id,
       secret_ciphertext = EXCLUDED.secret_ciphertext, key_id = EXCLUDED.key_id,
       browser_hint = EXCLUDED.browser_hint, time_zone = COALESCE(EXCLUDED.time_zone, website_push_subscriptions.time_zone), status = 'active', revoked_at = NULL, updated_at = now()
     RETURNING id`,
    [site.organizationId, site.installationId, visitorId, payload.clientConsentId, endpointHash, sealed.ciphertext, sealed.keyId, hint, timeZone],
  );

  const subscriptionId = row.rows[0]!.id;
  // The page also sends an active subscription again, for example after a visitor pressed the button twice: that is nobody new.
  const started = existing.rows[0]?.status !== 'active' && await startPushJourneys(c, site.organizationId, site.installationId, visitorId, subscriptionId);
  if (existing.rows[0]?.status !== 'active') await startWithOpenCart(c, site.organizationId, site.installationId, visitorId);
  return { started, status: 200, body: { subscriptionId, status: 'active', renewToken: issueRenewToken(subscriptionId, site.organizationId) } };
}

// ---------------------------------------------------------------------------------------------------------------
// POST /push/renew
// ---------------------------------------------------------------------------------------------------------------

/**
 * The browser has a new address for a subscription that is already here (PX-08, ADR-048). The same row gets it, so what
 * waits for this visitor still goes out. It is not a new subscriber: no daily room is used, and test mode is not asked
 * again. 410 is final, for someone who unsubscribed or withdrew; anything else the browser tries again later.
 */
export async function handlePushRenew(req: Request, res: Response): Promise<void> {
  try {
    if (!await allowPushRenewIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const body: unknown = req.body;
    const secrets = isPlainObject(body) && Object.keys(body).length === 2 && 'token' in body ? parseSubscription(body.subscription) : null;
    if (!secrets) return void send(res, codeReply(400, 'Invalid request', 'invalid'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    const gate = await installationGate(site, { requireActive: true });
    if (gate) return void send(res, gate);
    if (!await allowPushRenewInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const claims = verifyRenewToken((body as { token: unknown }).token);
    if (!claims || claims.organizationId !== site.organizationId) return void send(res, codeReply(403, 'Invalid token', 'invalid_token'));

    const reply = await withEngageTenant(site.organizationId, (c) => recordRenewal(c, site, claims.subscriptionId, secrets));
    logInfo('website push renew', { installationId: site.installationId, result: reply.status === 200 ? 'renewed' : String(reply.body.code) });
    send(res, reply);
  } catch (err) {
    logInfo('website push renew', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

async function recordRenewal(c: PoolClient, site: ResolvedSite, subscriptionId: string, secrets: PushSubscriptionSecrets): Promise<Reply> {
  const row = (await c.query<{ visitor_id: string; client_consent_id: string | null }>(
    `SELECT sub.visitor_id, sub.client_consent_id
       FROM engage.website_push_subscriptions sub
       JOIN engage.website_visitors v ON v.id = sub.visitor_id AND v.organization_id = sub.organization_id
      WHERE sub.organization_id = $1 AND sub.installation_id = $2 AND sub.id = $3 AND sub.status <> 'revoked'
        AND v.revoked_at IS NULL AND v.storage_withdrawn_at IS NULL AND v.expires_at > now()
        FOR UPDATE OF sub`, [site.organizationId, site.installationId, subscriptionId])).rows[0];
  if (!row) return codeReply(410, 'This subscription has ended', 'ended');
  const published = await publishedConsentVersion(c, site.organizationId, site.installationId);
  if (published == null || !row.client_consent_id
    || !await categoryGranted(c, site.organizationId, site.installationId, row.client_consent_id, 'website_marketing', published)) {
    return codeReply(403, 'Marketing consent is required', 'consent_required');
  }

  const sealed = encryptPushSubscription(secrets, { organizationId: site.organizationId, installationId: site.installationId, visitorId: row.visitor_id });
  await c.query('SAVEPOINT push_renewal');
  try {
    await c.query(
      `UPDATE engage.website_push_subscriptions
          SET endpoint_hash = $2, secret_ciphertext = $3, key_id = $4, status = 'active', renewed_at = now(), updated_at = now()
        WHERE id = $1`, [subscriptionId, sha256Hex(secrets.endpoint), sealed.ciphertext, sealed.keyId]);
    return { status: 200, body: { status: 'active' } };
  } catch (err) {
    if ((err as { code?: string }).code !== '23505') throw err;
    // This browser subscribed anew with that address in the meantime. That one counts, and this one is over.
    await c.query('ROLLBACK TO SAVEPOINT push_renewal');
    await c.query(`UPDATE engage.website_push_subscriptions SET status = 'invalid', updated_at = now() WHERE id = $1`, [subscriptionId]);
    return codeReply(410, 'This browser has another subscription', 'replaced');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// POST /push/unsubscribe
// ---------------------------------------------------------------------------------------------------------------

export async function handlePushUnsubscribe(req: Request, res: Response): Promise<void> {
  try {
    if (!await allowPushUnsubscribeIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const parsed = parseIdentifyPayload(req.body ?? {});
    if (!parsed) return void send(res, codeReply(400, 'Invalid request', 'invalid'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    // Only the hard routing check — unsubscribing must keep working even while an installation is disabled
    // or unverified, the same way withdrawing consent always has to.
    const gate = await installationGate(site, { requireActive: false });
    if (gate) return void send(res, gate);
    if (!await allowPushUnsubscribeInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

    await withEngageTenant(site.organizationId, async (c) => {
      const visitorId = await resolveVisitorId(c, site, parsed.visitorToken);
      if (!visitorId) return; // Nothing to revoke for an unknown visitor — idempotent no-op, not an error.
      const endpointHash = sha256Hex(parsed.endpoint);
      await c.query(
        `UPDATE engage.website_push_subscriptions
            SET status = 'revoked', revoked_at = now(), updated_at = now()
          WHERE organization_id = $1 AND installation_id = $2 AND visitor_id = $3 AND endpoint_hash = $4 AND status <> 'revoked'`,
        [site.organizationId, site.installationId, visitorId, endpointHash],
      );
    });
    logInfo('website push unsubscribe', { installationId: site.installationId, result: 'revoked' });
    send(res, { status: 200, body: { status: 'revoked' } });
  } catch (err) {
    logInfo('website push unsubscribe', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

// ---------------------------------------------------------------------------------------------------------------
// POST /push/status
// ---------------------------------------------------------------------------------------------------------------

export async function handlePushStatus(req: Request, res: Response): Promise<void> {
  try {
    if (!await allowPushStatusIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const parsed = parseStatusPayload(req.body ?? {});
    if (!parsed) return void send(res, codeReply(400, 'Invalid request', 'invalid'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    const gate = await installationGate(site, { requireActive: true });
    if (gate) return void send(res, gate);
    if (!await allowPushStatusInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

    const result = await withEngageTenant(site.organizationId, async (c) => {
      const visitorId = await resolveVisitorId(c, site, parsed.visitorToken);
      if (!visitorId) return { eligible: false, subscribed: false };
      const published = await publishedConsentVersion(c, site.organizationId, site.installationId);
      const eligible = published != null
        && await categoryGranted(c, site.organizationId, site.installationId, parsed.clientConsentId, 'website_marketing', published);
      const endpointHash = sha256Hex(parsed.endpoint);
      const sub = (await c.query<{ id: string; status: string }>(
        `SELECT id, status FROM engage.website_push_subscriptions
          WHERE organization_id = $1 AND installation_id = $2 AND visitor_id = $3 AND endpoint_hash = $4 AND status <> 'revoked'`,
        [site.organizationId, site.installationId, visitorId, endpointHash],
      )).rows[0];
      // With a token and `subscribed: false` the push service has ended this address, and the page puts a new one in its place.
      return { eligible, subscribed: sub?.status === 'active', ...(sub ? { renewToken: issueRenewToken(sub.id, site.organizationId) } : {}) };
    });
    send(res, { status: 200, body: result });
  } catch (err) {
    logInfo('website push status', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}
