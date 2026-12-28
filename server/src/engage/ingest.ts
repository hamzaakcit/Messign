import type { PoolClient } from 'pg';
import { z, isoDatetime, issuesOf, maxUnits } from '../utils/zod.js';
import { withEngageTenant } from './db.js';
import {
  ProfileInputError, recordConsentOn, upsertProfileOn,
  type ConsentInput, type ProfileView, type UpsertProfileInput,
} from './profiles.js';

/**
 * Ingestion (WP-08). Schemas are strict: an unknown field, including a body `organization_id`, is a 400. The tenant
 * is always the one the API key belongs to. Error messages name fields, never echo values (values can be personal data).
 */

export const RESERVED_EVENTS = ['cart_updated', 'checkout_started', 'order_completed', 'product_viewed', 'profile_attribute_changed'] as const;
export const MAX_BATCH = 500;
export const MAX_PROPERTIES_BYTES = 8_000;
const FUTURE_SKEW_MS = 5 * 60_000;
const MAX_AGE_MS = 399 * 24 * 3600_000;

const externalId = z.string().min(1).check(maxUnits(200));
const jsonObject = z.record(z.string(), z.unknown());
const sizeLimited = (max: number) => (v: Record<string, unknown>) => JSON.stringify(v).length <= max;

const consentSchema = z.object({
  channel: z.enum(['sms', 'email', 'call', 'whatsapp']),
  status: z.enum(['granted', 'revoked']),
  // The tenant may not claim sources only Messign itself can observe (iys, unsubscribe_link, stop_keyword).
  source: z.enum(['api', 'web', 'import']).default('api'),
  evidence: jsonObject.optional(),
  recorded_at: isoDatetime({ offset: true }).optional(),
}).strict();

export const upsertSchema = z.object({
  external_id: externalId,
  identifiers: z.object({ email: z.string().check(maxUnits(320)).nullable().optional(), phone: z.string().check(maxUnits(40)).nullable().optional() }).strict().optional(),
  attributes: jsonObject.refine(sizeLimited(32_000), 'attributes are too large (max 32 KB)').optional(),
  timezone: z.string().check(maxUnits(64)).nullable().optional(),
  locale: z.string().check(maxUnits(35)).nullable().optional(),
  consents: z.array(consentSchema).max(8).optional(),
  // Accepted for forward compatibility; profile upserts start no journeys yet (attribute triggers are WP-25).
  skip_triggers: z.boolean().optional(),
}).strict();

const eventSchema = z.object({
  client_event_id: z.string().min(1).check(maxUnits(200)),
  external_id: externalId,
  name: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, 'name must be lower_snake_case, up to 64 characters'),
  occurred_at: isoDatetime({ offset: true }),
  properties: jsonObject.refine(sizeLimited(MAX_PROPERTIES_BYTES), `properties are too large (max ${MAX_PROPERTIES_BYTES} bytes)`).default({}),
}).strict();

export const trackSchema = z.object({ events: z.array(eventSchema).min(1).max(MAX_BATCH) }).strict();

export const triggerSchema = z.object({
  external_id: externalId,
  idempotency_key: z.string().min(1).check(maxUnits(200)),
  payload: jsonObject.refine(sizeLimited(MAX_PROPERTIES_BYTES), 'payload is too large').default({}),
  create_if_missing: z.boolean().optional(),
}).strict();

/** Field paths and messages only. Never the offending value. */
export function describeIssues(err: z.ZodError): Array<{ path: string; message: string }> {
  return issuesOf(err).slice(0, 20).map((i) => ({ path: i.path.join('.') || '(body)', message: i.message }));
}

const reservedChecks: Record<string, (p: Record<string, unknown>) => string | null> = {
  cart_updated: (p) => (typeof p.cart_id === 'string' && Array.isArray(p.items) && p.items.length <= 200 ? null : 'cart_updated needs cart_id (string) and items (array, max 200)'),
  checkout_started: (p) => (typeof p.cart_id === 'string' ? null : 'checkout_started needs cart_id (string)'),
  order_completed: (p) => (typeof p.order_id === 'string' ? null : 'order_completed needs order_id (string)'),
  product_viewed: (p) => (typeof p.product_id === 'string' ? null : 'product_viewed needs product_id (string)'),
  profile_attribute_changed: (p) => (typeof p.attribute === 'string' ? null : 'profile_attribute_changed needs attribute (string)'),
};

export interface TrackResult {
  client_event_id: string;
  status: 'accepted' | 'duplicate' | 'rejected';
  duplicate?: true;
  error?: string;
}

export async function upsertFromApi(orgId: string, body: z.infer<typeof upsertSchema>): Promise<ProfileView> {
  const input: UpsertProfileInput = {
    externalId: body.external_id,
    email: body.identifiers?.email,
    phone: body.identifiers?.phone,
    attributes: body.attributes,
    timezone: body.timezone,
    locale: body.locale,
  };
  return withEngageTenant(orgId, async (c) => {
    let view = await upsertProfileOn(c, orgId, input);
    for (const consent of body.consents ?? []) {
      const ci: ConsentInput = {
        channel: consent.channel, status: consent.status, source: consent.source, evidence: consent.evidence,
        recordedAt: consent.recorded_at ? new Date(consent.recorded_at) : undefined,
      };
      if (ci.status === 'granted' && Object.keys(ci.evidence ?? {}).length === 0) {
        throw new ProfileInputError('A consent needs evidence (source, text version, timestamp, IP or channel)');
      }
      view = await recordConsentOn(c, orgId, view.id, ci);
    }
    return view;
  });
}

/**
 * Store a batch in one transaction. Every event is checked on its own first (its time, its reserved fields, a known
 * customer), and a rejected one leaves no trace. The rest is written with one statement: claim the dedup key, insert the
 * event, insert its outbox row. A database error fails the whole request (the caller retries; dedup makes that safe).
 */
export async function trackEvents(orgId: string, events: Array<z.infer<typeof eventSchema>>): Promise<TrackResult[]> {
  const now = Date.now();
  return withEngageTenant(orgId, async (c) => {
    // Create missing monthly partitions before writing anything. Creating one waits for a lock on engage.events; if
    // this transaction already held that table (an earlier event of the batch), a second batch creating another month
    // at the same time would wait for us while we wait for it: a deadlock (seen with a batch across a month boundary).
    const months = new Map<string, string>();
    for (const ev of events) {
      const at = new Date(ev.occurred_at).getTime();
      if (at <= now + FUTURE_SKEW_MS && at >= now - MAX_AGE_MS) months.set(new Date(at).toISOString().slice(0, 7), ev.occurred_at);
    }
    for (const ts of months.values()) await c.query('SELECT engage.ensure_event_partition($1)', [ts]);

    const profiles = await findLiveProfileIds(c, orgId, [...new Set(events.map((ev) => ev.external_id))]);
    const good = new Map<string, { ev: (typeof events)[number]; profileId: string }>();
    const out = events.map((ev): TrackResult => {
      const reject = (error: string): TrackResult => ({ client_event_id: ev.client_event_id, status: 'rejected', error });
      const at = new Date(ev.occurred_at).getTime();
      if (at > now + FUTURE_SKEW_MS) return reject('occurred_at is in the future');
      if (at < now - MAX_AGE_MS) return reject('occurred_at is older than the retention window');
      const problem = reservedChecks[ev.name]?.(ev.properties);
      if (problem) return reject(problem);
      const profileId = profiles.get(ev.external_id);
      if (!profileId) return reject('unknown or erased profile (upsert it first)');
      if (good.has(ev.client_event_id)) return { client_event_id: ev.client_event_id, status: 'duplicate', duplicate: true };
      good.set(ev.client_event_id, { ev, profileId });
      return { client_event_id: ev.client_event_id, status: 'accepted' };
    });
    if (good.size === 0) return out;

    const rows = [...good.values()];
    // The keys are claimed in the order of their ids, so two batches with the same events never wait for each other in a circle.
    const stored = await c.query<{ client_event_id: string }>(
      `WITH input AS (
         SELECT * FROM unnest($2::text[], $3::uuid[], $4::text[], $5::text[], $6::timestamptz[])
           WITH ORDINALITY AS t(client_event_id, profile_id, name, properties, occurred_at, n)),
       keys AS (
         INSERT INTO engage.event_keys (organization_id, client_event_id, event_id, occurred_at)
         SELECT $1, client_event_id, gen_random_uuid(), occurred_at FROM input ORDER BY client_event_id
         ON CONFLICT (organization_id, client_event_id) DO NOTHING RETURNING client_event_id, event_id),
       stored AS (
         INSERT INTO engage.events (organization_id, id, profile_id, client_event_id, name, properties, occurred_at)
         SELECT $1, k.event_id, i.profile_id, i.client_event_id, i.name, i.properties::jsonb, i.occurred_at FROM keys k JOIN input i USING (client_event_id) ORDER BY i.n),
       queued AS (
         INSERT INTO engage.trigger_outbox (organization_id, event_id, occurred_at)
         SELECT $1, k.event_id, i.occurred_at FROM keys k JOIN input i USING (client_event_id) ORDER BY i.n)
       SELECT client_event_id FROM keys`,
      [orgId, rows.map((r) => r.ev.client_event_id), rows.map((r) => r.profileId), rows.map((r) => r.ev.name),
        rows.map((r) => JSON.stringify(r.ev.properties)), rows.map((r) => r.ev.occurred_at)]);
    const isNew = new Set(stored.rows.map((r) => r.client_event_id));
    return out.map((r) => (r.status === 'accepted' && !isNew.has(r.client_event_id) ? { client_event_id: r.client_event_id, status: 'duplicate', duplicate: true } : r));
  });
}

async function findLiveProfileIds(c: PoolClient, orgId: string, externalIds: string[]): Promise<Map<string, string>> {
  const r = await c.query<{ id: string; external_id: string }>(
    `SELECT id, external_id FROM engage.profiles WHERE organization_id = $1 AND external_id = ANY($2::text[]) AND erased_at IS NULL`, [orgId, externalIds]);
  return new Map(r.rows.map((x) => [x.external_id, x.id]));
}
