import type { PoolClient } from 'pg';
import { withEngageTenant } from './db.js';
import { ensureErasureKeyOn, hashIdentifier, lockErasures, type ErasableType } from './erasedIdentifiers.js';
import { ProfileNotFoundError } from './profiles.js';

/**
 * A customer's own data on request (WP-35, ADR-034): one document with everything stored about them, and deleting it.
 * What deletion removes and keeps is written once, in engage.erase_profile (migration 170). Both leave an audit entry.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CustomerErasureError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string) { super(message); }
}

export interface ErasureResult {
  erasedAt: string; events: number; messages: number; journeys: number; consents: number; formAnswers: number; pageEvents: number;
}

/** Another request of this customer (an event, a journey step) can hold rows the erasure needs, or meet it halfway. */
const RETRY_CODES = new Set(['40P01', '55P03']);
const ATTEMPTS = 3;

export async function eraseCustomer(orgId: string, profileId: string, confirm: string): Promise<ErasureResult> {
  if (!UUID_RE.test(profileId)) throw new ProfileNotFoundError('Profile not found');
  for (let attempt = 1; ; attempt++) {
    try {
      return await withEngageTenant(orgId, (c) => eraseOn(c, orgId, profileId, confirm));
    } catch (err) {
      if (!RETRY_CODES.has((err as { code?: string }).code ?? '')) throw err;
      if (attempt === ATTEMPTS) throw new CustomerErasureError('This customer\'s data is in use right now. Nothing was deleted. Try again in a minute.', 409, 'busy');
    }
  }
}

async function eraseOn(c: PoolClient, orgId: string, profileId: string, confirm: string): Promise<ErasureResult> {
  // While this waits, every new customer of the tenant waits behind it, so it gives up soon rather than queue.
  await c.query(`SET LOCAL lock_timeout = '5s'`);
  await lockErasures(c, orgId);
  const p = (await c.query<{ external_id: string; erased_at: Date | null }>(
    `SELECT external_id, erased_at FROM engage.profiles WHERE organization_id = $1 AND id = $2 FOR UPDATE`, [orgId, profileId])).rows[0];
  if (!p) throw new ProfileNotFoundError('Profile not found');
  if (p.erased_at) throw new CustomerErasureError('This customer\'s data was already deleted', 409, 'already_erased');
  if (confirm !== p.external_id) throw new CustomerErasureError('Type the customer ID exactly to confirm', 400, 'confirm_mismatch');

  const key = await ensureErasureKeyOn(c, orgId);
  const held = (await c.query<{ type: ErasableType; value: string }>(
    `SELECT DISTINCT type, value_normalized AS value FROM engage.identifiers WHERE organization_id = $1 AND profile_id = $2`, [orgId, profileId])).rows;
  const hashes = [...held, { type: 'external' as const, value: p.external_id }].map((i) => ({ ...i, hash: hashIdentifier(key, i.type, i.value) }));
  const r = (await c.query<{ out: Record<string, number> & { erased_at: string } }>(
    'SELECT engage.erase_profile($1, $2, $3::jsonb) AS out', [orgId, profileId, JSON.stringify(hashes)])).rows[0]!.out;
  return {
    erasedAt: new Date(r.erased_at).toISOString(), events: r.events!, messages: r.messages!, journeys: r.journeys!, consents: r.consents!,
    formAnswers: r.form_answers!, pageEvents: r.page_events!,
  };
}

/** Rows of one kind in a document. Far above any real customer; a document cut short says so in `incomplete`. */
export const EXPORT_ROW_LIMIT = 50_000;

type Rows = Array<Record<string, unknown>>;
export interface CustomerExport {
  exportedAt: string;
  customer: Record<string, unknown>;
  addresses: Rows; consents: Rows; blockedAddresses: Rows; events: Rows; journeys: Rows; messages: Rows; incomingMessages: Rows;
  formAnswers: Rows; discountCodes: Rows; browsers: Rows; websiteEvents: Rows; websiteConsents: Rows;
  /** The parts that hold more rows than one document carries (normally none). */
  incomplete: string[];
}

export async function exportCustomer(orgId: string, profileId: string, limit: number = EXPORT_ROW_LIMIT): Promise<CustomerExport> {
  if (!UUID_RE.test(profileId)) throw new ProfileNotFoundError('Profile not found');
  return withEngageTenant(orgId, async (c) => {
    const p = (await c.query<Record<string, unknown> & { erased: boolean }>(
      `SELECT external_id AS "customerId", attributes, timezone, locale, created_at AS "createdAt", updated_at AS "updatedAt", erased_at IS NOT NULL AS erased
         FROM engage.profiles WHERE organization_id = $1 AND id = $2`, [orgId, profileId])).rows[0];
    if (!p) throw new ProfileNotFoundError('Profile not found');
    const { erased, ...customer } = p;
    if (erased) throw new CustomerErasureError('This customer\'s data was deleted', 409, 'already_erased');

    const incomplete: string[] = [];
    const read = async (name: string, sql: string): Promise<Rows> => {
      const { rows } = await c.query(`${sql} LIMIT ${limit + 1}`, [orgId, profileId]);
      if (rows.length > limit) { incomplete.push(name); rows.length = limit; }
      return rows;
    };
    // The browsers this customer sent a form from, and the consent ids those browsers used: the same reach as the erasure.
    const visitors = `(SELECT visitor_id FROM engage.website_popup_leads WHERE organization_id = $1 AND profile_id = $2 AND visitor_id IS NOT NULL)`;
    const consentIds = `(SELECT client_consent_id FROM engage.website_consent_links WHERE organization_id = $1 AND visitor_id IN ${visitors})`;

    const doc: CustomerExport = {
      exportedAt: new Date().toISOString(),
      customer,
      addresses: await read('addresses',
        `SELECT type, value_normalized AS value, is_active AS active, first_seen_at AS "firstSeenAt", deactivated_at AS "replacedAt"
           FROM engage.identifiers WHERE organization_id = $1 AND profile_id = $2 ORDER BY first_seen_at, id`),
      consents: await read('consents',
        `SELECT channel, purpose, status, source, evidence, recorded_at AS "recordedAt"
           FROM engage.consents WHERE organization_id = $1 AND profile_id = $2 ORDER BY recorded_at, id`),
      blockedAddresses: await read('blockedAddresses',
        `SELECT s.channel, s.value_normalized AS value, s.reason, s.created_at AS "since" FROM engage.suppressions s
          WHERE s.organization_id = $1 AND EXISTS (SELECT 1 FROM engage.identifiers i WHERE i.organization_id = $1 AND i.profile_id = $2
                 AND i.value_normalized = s.value_normalized AND i.type = CASE WHEN s.channel = 'email' THEN 'email' ELSE 'phone' END)
          ORDER BY s.created_at, s.id`),
      events: await read('events',
        `SELECT name, properties, occurred_at AS "occurredAt" FROM engage.events WHERE organization_id = $1 AND profile_id = $2 ORDER BY occurred_at, id`),
      journeys: await read('journeys',
        `SELECT j.name AS journey, e.status, e.end_reason AS "endReason", e.payload AS "startedWith", e.entered_at AS "enteredAt", e.ended_at AS "endedAt"
           FROM engage.enrollments e JOIN engage.journeys j ON j.organization_id = e.organization_id AND j.id = e.journey_id
          WHERE e.organization_id = $1 AND (e.profile_id = $2 OR e.visitor_id IN ${visitors}) ORDER BY e.entered_at, e.id`),
      messages: await read('messages',
        `SELECT m.channel, m.purpose, m.status, m.content, m.created_at AS "createdAt",
                COALESCE((SELECT jsonb_agg(jsonb_build_object('type', x.type, 'at', x.occurred_at) ORDER BY x.id) FROM engage.message_events x
                           WHERE x.organization_id = m.organization_id AND x.message_id = m.id), '[]'::jsonb) AS delivery
           FROM engage.messages m WHERE m.organization_id = $1 AND m.profile_id = $2 ORDER BY m.created_at, m.id`),
      incomingMessages: await read('incomingMessages',
        `SELECT channel, kind, outcome, occurred_at AS "occurredAt" FROM engage.inbound_events WHERE organization_id = $1 AND profile_id = $2 ORDER BY occurred_at, id`),
      formAnswers: await read('formAnswers',
        `SELECT k.name AS popup, l.fields AS answers, l.email_permission AS "emailPermission", l.created_at AS "sentAt" FROM engage.website_popup_leads l
           JOIN engage.website_popup_campaigns k ON k.organization_id = l.organization_id AND k.id = l.campaign_id
          WHERE l.organization_id = $1 AND l.profile_id = $2 ORDER BY l.created_at, l.id`),
      discountCodes: await read('discountCodes',
        `SELECT l.name AS list, d.code, d.given_at AS "givenAt", d.valid_until AS "validUntil" FROM engage.discount_codes d
           JOIN engage.code_lists l ON l.organization_id = d.organization_id AND l.id = d.list_id
          WHERE d.organization_id = $1 AND d.profile_id = $2 ORDER BY d.given_at, d.id`),
      browsers: await read('browsers',
        `SELECT v.first_seen_at AS "firstSeenAt", v.last_seen_at AS "lastSeenAt",
                COALESCE((SELECT jsonb_agg(jsonb_build_object('browser', s.browser_hint, 'timeZone', s.time_zone, 'status', s.status, 'since', s.created_at, 'renewedAt', s.renewed_at) ORDER BY s.created_at)
                            FROM engage.website_push_subscriptions s WHERE s.organization_id = v.organization_id AND s.visitor_id = v.id), '[]'::jsonb) AS "pushSubscriptions"
           FROM engage.website_visitors v WHERE v.organization_id = $1 AND v.id IN ${visitors} ORDER BY v.first_seen_at, v.id`),
      websiteEvents: await read('websiteEvents',
        `SELECT name, category, properties, occurred_at AS "occurredAt" FROM engage.website_events
          WHERE organization_id = $1 AND (visitor_id IN ${visitors} OR client_consent_id IN ${consentIds}) ORDER BY occurred_at, id`),
      websiteConsents: await read('websiteConsents',
        `SELECT category, decision, source, policy_version AS "policyVersion", recorded_at AS "recordedAt" FROM engage.website_consent_events
          WHERE organization_id = $1 AND client_consent_id IN ${consentIds} ORDER BY seq`),
      incomplete,
    };
    await c.query(`SELECT engage.audit_append($1, engage.audit_actor(NULL), 'customer.exported', 'profile', $2::text, $3::jsonb)`,
      [orgId, profileId, JSON.stringify({ incomplete: incomplete.length > 0 })]);
    return doc;
  });
}
