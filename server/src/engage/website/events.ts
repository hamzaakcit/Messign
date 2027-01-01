import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { followCart } from '../journeys/cartJourney.js';
import { logInfo } from '../log.js';
import { verificationOpen } from './audience.js';
import { authenticateSiteKey, type ResolvedSite } from './authenticate.js';
import { categoryGranted, publishedConsentVersion, type ConsentCategory } from './consent.js';
import { processWebsiteEnvironment } from './environment.js';
import { markVerificationExpired } from './installations.js';
import { allowEventsWriteInstall, allowEventsWriteIp, eventsInstallDayLimit, forSite, noteKeyFailure } from './limits.js';
import { setWebsiteCors } from './publicCors.js';
import { consumeEventQuotaOn, utcDay } from './quota.js';
import { hashEquals, looksLikeVisitorToken, sha256Hex } from './tokens.js';

/**
 * POST /api/engage/website/v1/events
 * The site key and Origin choose the installation, same as resolve/visitors/consent. The wire format
 * carries an explicit `category` per event rather than the server inferring one from `name`: a
 * name-to-category taxonomy is a client-side convenience (the SDK's Messign('track')/('page') fill it
 * in for the standard event names), not a server trust boundary — a page that can choose which `name`
 * to send could equally choose whichever name maps to a granted category, so deriving category from
 * name server-side would not add a real security property, only a second copy of the taxonomy map to
 * keep in sync between the SDK bundle and the server.
 */

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NON_ESSENTIAL: readonly ConsentCategory[] = ['analytics', 'personalization', 'website_marketing'];
const MAX_BATCH = 20;
const MAX_PROPERTIES_JSON = 4000;
/** One day less than the database makes a month for, so that whatever is accepted here can be stored (as in ingest.ts). */
const WINDOW_PAST_DAYS = 399;
const WINDOW_FUTURE_DAYS = 2;

interface IncomingEvent {
  clientEventId: string;
  name: string;
  category: Exclude<ConsentCategory, 'essential'>;
  properties: Record<string, unknown>;
  occurredAt: string;
}

interface Submission {
  clientConsentId: string;
  policyVersion: number;
  visitorToken: string | null;
  events: IncomingEvent[];
}

interface Reply {
  status: number;
  body: Record<string, unknown>;
}

interface Outcome {
  clientEventId: string;
  accepted: boolean;
  code?: string;
}

class EventsFailure extends Error {
  constructor(readonly status: number, readonly error: string, readonly code: string) {
    super(code);
    this.name = 'EventsFailure';
  }
}

function codeReply(status: number, error: string, code: string): Reply {
  return { status, body: { error, code } };
}

function send(res: Response, reply: Reply): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(reply.status).json(reply.body);
}

function isCategory(value: unknown): value is Exclude<ConsentCategory, 'essential'> {
  return typeof value === 'string' && (NON_ESSENTIAL as readonly string[]).includes(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function occurredAtValid(value: string, now: number): boolean {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  return ms >= now - WINDOW_PAST_DAYS * 86_400_000 && ms <= now + WINDOW_FUTURE_DAYS * 86_400_000;
}

function parseEvent(value: unknown, now: number): IncomingEvent | null {
  if (!isPlainObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.length < 4 || keys.length > 5) return null;
  if (!keys.includes('clientEventId') || !keys.includes('name') || !keys.includes('category') || !keys.includes('occurredAt')) return null;
  if (keys.length === 5 && !keys.includes('properties')) return null;
  const { clientEventId, name, category, occurredAt } = value as Record<string, unknown>;
  if (typeof clientEventId !== 'string' || clientEventId.length < 1 || clientEventId.length > 200) return null;
  if (typeof name !== 'string' || !EVENT_NAME_RE.test(name)) return null;
  if (!isCategory(category)) return null;
  if (typeof occurredAt !== 'string' || !occurredAtValid(occurredAt, now)) return null;
  const properties = 'properties' in value ? value.properties : {};
  if (!isPlainObject(properties)) return null;
  if (JSON.stringify(properties).length > MAX_PROPERTIES_JSON) return null;
  return { clientEventId, name, category, properties, occurredAt: new Date(occurredAt).toISOString() };
}

function parseSubmission(body: unknown, now: number): Submission | null {
  if (!isPlainObject(body)) return null;
  const keys = Object.keys(body);
  const allowed = new Set(['clientConsentId', 'policyVersion', 'visitorToken', 'events']);
  if (keys.some((key) => !allowed.has(key)) || !keys.includes('clientConsentId') || !keys.includes('policyVersion') || !keys.includes('events')) {
    return null;
  }
  const { clientConsentId, policyVersion, visitorToken, events } = body as Record<string, unknown>;
  if (typeof clientConsentId !== 'string' || !UUID_RE.test(clientConsentId.toLowerCase())) return null;
  if (typeof policyVersion !== 'number' || !Number.isInteger(policyVersion) || policyVersion < 1) return null;
  if (visitorToken !== undefined && (typeof visitorToken !== 'string' || !looksLikeVisitorToken(visitorToken))) return null;
  if (!Array.isArray(events) || events.length < 1 || events.length > MAX_BATCH) return null;
  const parsedEvents: IncomingEvent[] = [];
  const seen = new Set<string>();
  for (const item of events) {
    const parsed = parseEvent(item, now);
    if (!parsed || seen.has(parsed.clientEventId)) return null;
    seen.add(parsed.clientEventId);
    parsedEvents.push(parsed);
  }
  return {
    clientConsentId: clientConsentId.toLowerCase(),
    policyVersion,
    visitorToken: typeof visitorToken === 'string' ? visitorToken : null,
    events: parsedEvents,
  };
}

export async function handleWebsiteEvents(req: Request, res: Response): Promise<void> {
  try {
    await serveEvents(req, res);
  } catch (err) {
    if (err instanceof EventsFailure) {
      logInfo('website events', { result: err.code });
      send(res, codeReply(err.status, err.error, err.code));
      return;
    }
    logInfo('website events', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

async function serveEvents(req: Request, res: Response): Promise<void> {
  if (!await allowEventsWriteIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

  const parsed = parseSubmission(req.body ?? {}, Date.now());
  if (!parsed) return void send(res, codeReply(400, 'Invalid request', 'invalid'));

  const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
  if (!site) {
    if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
  }
  setWebsiteCors(res, site.origin);

  const gate = await installationGate(site);
  if (gate) return void send(res, gate);

  if (!await allowEventsWriteInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

  const record = (): Promise<Reply> => withEngageTenant(site.organizationId, (c) => recordEvents(c, site, parsed));
  const reply = await record().catch(async (err: unknown) => {
    if (!monthIsMissing(err)) throw err;
    await makeMonths(parsed.events); // everything above was rolled back, so nothing is stored or counted twice
    return record();
  });
  logInfo('website events', { installationId: site.installationId, result: reply.status === 200 ? 'recorded' : String(reply.body.code ?? 'error') });
  send(res, reply);
}

async function installationGate(site: ResolvedSite): Promise<Reply | null> {
  const now = new Date();
  const processEnv = processWebsiteEnvironment();
  if (!processEnv) return codeReply(503, 'Website environment is not configured', 'environment_unset');
  if (site.environment !== processEnv) return codeReply(403, 'This server does not serve that installation', 'environment_mismatch');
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

/** An event was to be stored, and its month has no table. A broken CHECK has the same code, but names the table of the month. */
function monthIsMissing(err: unknown): boolean {
  const e = err as { code?: string; table?: string };
  return e.code === '23514' && e.table === 'website_events';
}

/**
 * The hourly job (partitions.ts) makes only the coming days, and a browser with a wrong clock sends events of any month. One is
 * made only when an event that passed every check needs it, and never more than fourteen: the database refuses anything older
 * than 400 days, and each is made once.
 * In a transaction of its own, because making a month locks engage.website_events for everybody, then website_installations
 * and organizations. Held until the request's own transaction ends, that lock would make every website wait for whatever this
 * request waits for; taken in the middle of it, two requests could wait for each other.
 */
async function makeMonths(events: IncomingEvent[]): Promise<void> {
  await withEngageScheduler((c) => c.query(
    'SELECT engage.ensure_website_event_partition(at) FROM unnest($1::timestamptz[]) AS at', [events.map((event) => event.occurredAt)]));
}

/**
 * One transaction. The shared lock on the installation row keeps out consent.ts's recordSubmission and a policy publish,
 * which lock it for themselves, but not other visitors' events: a shop's page views must not wait for each other.
 */
async function recordEvents(c: PoolClient, site: ResolvedSite, submission: Submission): Promise<Reply> {
  await c.query(
    `SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2 FOR SHARE`,
    [site.organizationId, site.installationId],
  );
  const published = await publishedConsentVersion(c, site.organizationId, site.installationId);
  if (published == null) throw new EventsFailure(404, 'No published policy', 'policy_unpublished');
  if (published !== submission.policyVersion) throw new EventsFailure(409, 'Policy version is not current', 'stale_policy');

  const visitorId = submission.visitorToken ? await resolveVisitorId(c, site, submission.visitorToken) : null;

  const existing = await c.query<{ client_event_id: string }>(
    `SELECT client_event_id FROM engage.website_event_keys WHERE installation_id = $1 AND client_event_id = ANY($2::text[])`,
    [site.installationId, submission.events.map((event) => event.clientEventId)],
  );
  const alreadySeen = new Set(existing.rows.map((row) => row.client_event_id));

  const outcomes: Outcome[] = [];
  const toInsert: IncomingEvent[] = [];
  for (const event of submission.events) {
    if (alreadySeen.has(event.clientEventId)) {
      outcomes.push({ clientEventId: event.clientEventId, accepted: true });
      continue;
    }
    const granted = await categoryGranted(c, site.organizationId, site.installationId, submission.clientConsentId, event.category, published);
    if (!granted) {
      outcomes.push({ clientEventId: event.clientEventId, accepted: false, code: 'consent_required' });
      continue;
    }
    outcomes.push({ clientEventId: event.clientEventId, accepted: true });
    toInsert.push(event);
  }

  if (toInsert.length > 0) {
    // In the order of their ids, so two requests with the same events never wait for each other in a circle.
    const ids = new Map<string, string>();
    for (const event of [...toInsert].sort((a, b) => (a.clientEventId < b.clientEventId ? -1 : 1))) {
      const id = await insertOne(c, site, submission.clientConsentId, visitorId, published, event);
      if (id) ids.set(event.clientEventId, id);
    }
    // In the order the page sent them: an order after a full cart is not the same as a full cart after an order.
    if (visitorId) {
      await followCart(c, site.organizationId, site.installationId, visitorId,
        toInsert.flatMap((event) => (ids.has(event.clientEventId) ? [{ id: ids.get(event.clientEventId)!, name: event.name }] : [])));
    }
    // Last, because all of a website's events count on one row and wait for it. Over the cap, everything above is rolled back.
    const allowed = await consumeEventQuotaOn(c, site.organizationId, site.installationId, utcDay(), toInsert.length, forSite(site.installationId, eventsInstallDayLimit()));
    if (!allowed) throw new EventsFailure(429, 'Rate limit exceeded', 'quota_exceeded');
  }

  return { status: 200, body: { results: outcomes } };
}

/**
 * A savepoint per event: a concurrent request for the same (installation, clientEventId) loses the
 * website_event_keys primary-key race and is treated as an already-accepted replay, not an error —
 * the same idempotency contract consent.ts and visitors.ts already give the rest of this API. Returns the event's id, or null
 * for such a replay.
 */
async function insertOne(
  c: PoolClient, site: ResolvedSite, clientConsentId: string, visitorId: string | null, policyVersion: number, event: IncomingEvent,
): Promise<string | null> {
  await c.query('SAVEPOINT website_event_insert');
  try {
    const inserted = await c.query<{ id: string }>(
      `INSERT INTO engage.website_events (
         organization_id, installation_id, visitor_id, client_consent_id, client_event_id,
         name, category, policy_version, properties, occurred_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::timestamptz)
       RETURNING id`,
      [site.organizationId, site.installationId, visitorId, clientConsentId, event.clientEventId,
        event.name, event.category, policyVersion, JSON.stringify(event.properties), event.occurredAt],
    );
    await c.query(
      `INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz)`,
      [site.organizationId, site.installationId, event.clientEventId, inserted.rows[0]!.id, event.occurredAt],
    );
    await c.query('RELEASE SAVEPOINT website_event_insert');
    return inserted.rows[0]!.id;
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT website_event_insert');
    if ((err as { code?: string }).code !== '23505') throw err;
    return null;
  }
}

/**
 * A missing, expired, revoked, or withdrawn token degrades to "no visitor" rather than failing the
 * request: visitor identity is attribution metadata here, not what authorizes the event (the category
 * grant is). A withdrawn visitor's token specifically must not be attached, per the consent contract.
 */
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
