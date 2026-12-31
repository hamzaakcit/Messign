import { withEngageTenant } from './db.js';
import { ORDERS_CTE, compileCondition, readsOrders } from './segments/compile.js';
import type { SegmentDefinition } from './segments/definition.js';
import {
  ProfileInputError, ProfileNotFoundError, STOPPED_IN_APP, WAS_NEVER_GIVEN, addSuppressionOn, normalizeEmail, recordConsentOn,
} from './profiles.js';

/**
 * The people of a tenant (LW-04): who gets its emails and who does not, finding somebody, and stopping emails to one
 * person. Every number and every row uses the one rule of `STATUS`, so the total above the list is what the list shows.
 */

/**
 * What an email to this person would meet:
 *   yes    they said yes, and the address works
 *   ask    nobody has a yes from them, and no "no" either
 *   no     they said no, marked an email as spam, or the shop stopped it
 *   bad    the address does not take emails
 *   none   there is no email address
 */
export type PersonStatus = 'yes' | 'ask' | 'no' | 'bad' | 'none';
/** The parts of the list. `no` holds everybody whose emails are blocked, so also an address that does not work. */
export const PEOPLE_PARTS = ['all', 'yes', 'ask', 'no', 'none'] as const;
export type PeoplePart = (typeof PEOPLE_PARTS)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (v: unknown): string | null => (v ? new Date(v as string).toISOString() : null);

export class ProfileListInputError extends Error {}

const activeAddress = (type: 'email' | 'phone'): string =>
  `(SELECT i.value_normalized FROM engage.identifiers i WHERE i.organization_id = p.organization_id AND i.profile_id = p.id AND i.type = '${type}' AND i.is_active)`;

/**
 * Lookups per person instead of joins, on purpose: without statistics about a new shop the database compares everybody with
 * everybody when it joins these tables (ADR-063).
 */
export const ADDRESSES = `CROSS JOIN LATERAL (SELECT ${activeAddress('email')} AS email OFFSET 0) a`;
export const STATUS = `CROSS JOIN LATERAL (SELECT CASE WHEN a.email IS NULL THEN 'none' ELSE COALESCE(
    (SELECT CASE WHEN x.reason IN ('hard_bounce', 'invalid') THEN 'bad' ELSE 'no' END FROM engage.suppressions x
      WHERE x.organization_id = p.organization_id AND x.channel = 'email' AND x.value_normalized = a.email),
    (SELECT CASE WHEN cs.status = 'granted' THEN 'yes' WHEN ${WAS_NEVER_GIVEN('cs')} THEN 'ask' ELSE 'no' END FROM engage.consent_state cs
      WHERE cs.organization_id = p.organization_id AND cs.profile_id = p.id AND cs.channel = 'email' AND cs.purpose = 'marketing'),
    'ask') END AS status OFFSET 0) st`;

// ---------------------------------------------------------------------------------------------------------------
// Finding somebody
// ---------------------------------------------------------------------------------------------------------------

/** "Işıl Çağlar" and "isil caglar" are the same to somebody who looks for a person. */
export const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').toLowerCase();
/** The same in the database: every accented Latin letter and its plain one, side by side. */
const LETTERS = Array.from({ length: 0x180 - 0xc0 }, (_, i) => String.fromCharCode(0xc0 + i)).filter((l) => /^[a-z]$/.test(fold(l)));
const FROM = `I${LETTERS.join('')}`;
const TO = fold(FROM);
export const NAME = `concat_ws(' ', p.attributes->>'first_name', p.attributes->>'last_name')`;

/**
 * The people `p` to choose from: everybody, or only those a group's rule finds (LW-05). The statement has the organization in $1
 * and the moment of the question in $2. The group is found once and as a whole, newest first; what a statement asks about its
 * people is then looked up for each of them. So a page costs the same for a small and a large group, and in a new shop, where
 * the database has no statistics yet and would otherwise add up all orders again for every person.
 */
function peopleOf(rule: SegmentDefinition | undefined, firstParam: number): { first: string; from: string; params: unknown[] } {
  if (!rule) return { first: '', from: 'engage.profiles p', params: [] };
  const c = compileCondition(rule.where, firstParam);
  const orders = readsOrders(rule.where);
  return {
    first: `${orders ? `${ORDERS_CTE},` : 'WITH'} m AS MATERIALIZED (
      SELECT p.id, p.created_at FROM engage.profiles p ${orders ? 'LEFT JOIN o ON o.profile_id = p.id' : ''}
       WHERE p.organization_id = $1 AND p.erased_at IS NULL AND $2::timestamptz IS NOT NULL AND (${c.where}))`,
    from: `(SELECT id FROM m ORDER BY created_at DESC, id DESC OFFSET 0) m
           CROSS JOIN LATERAL (SELECT * FROM engage.profiles x WHERE x.organization_id = $1 AND x.id = m.id OFFSET 0) p`,
    params: c.params,
  };
}

const literal = (s: string): string => s.replace(/[\\%_]/g, (m) => `\\${m}`);

interface Search { email: string | null; words: string[] | null; idStart: string | null }
/** A whole email address finds everybody who ever had it. Anything else is parts of a name, address or phone number, or the start of a customer number. */
function readSearch(raw: string): Search {
  const q = raw.trim();
  if (q.length > 200) throw new ProfileListInputError('Search is too long');
  const email = normalizeEmail(q);
  if (!q || email) return { email, words: null, idStart: null };
  // "0532 123 45 67" is stored as +905321234567.
  const phone = /^[+\d\s()./-]+$/.test(q) ? q.replace(/\D/g, '').replace(/^0+/, '') : '';
  const words = phone.length >= 3 ? [phone] : fold(q).split(/\s+/);
  return { email: null, words: words.slice(0, 10).map((w) => `%${literal(w)}%`), idStart: `${literal(q)}%` };
}

export interface ProfileListItem {
  id: string; externalId: string; name: string | null; email: string | null; phone: string | null; status: PersonStatus;
  emailConsent: 'granted' | 'revoked' | null; suppressed: boolean; erased: boolean;
  createdAt: string; lastEventAt: string | null; lastOrderAt: string | null;
}

/** Cursor: createdAt and id of the last row, base64url. Newest first. */
const encodeCursor = (createdAt: string, id: string) => Buffer.from(`${createdAt}|${id}`).toString('base64url');
function decodeCursor(raw: string): { createdAt: string; id: string } {
  const [createdAt, id] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  if (!createdAt || !id || !UUID_RE.test(id) || Number.isNaN(Date.parse(createdAt))) throw new ProfileListInputError('Invalid cursor');
  return { createdAt, id };
}

/** Newest first, 1-100 per page. `who` and `rule` leave out everybody else, and always the customers whose data was deleted. */
export async function listProfiles(orgId: string, opts: { q?: string; who?: string; rule?: SegmentDefinition; cursor?: string; limit?: number } = {}): Promise<{ profiles: ProfileListItem[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 50), 1), 100);
  const search = readSearch(opts.q ?? '');
  const who = opts.who as PeoplePart | undefined;
  if (who !== undefined && !PEOPLE_PARTS.includes(who)) throw new ProfileListInputError('Unknown part of the list');
  const after = opts.cursor ? decodeCursor(opts.cursor) : null;
  const people = peopleOf(opts.rule, 10);

  return withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `${people.first}
       SELECT f.*, ${activeAddress('phone')} AS phone,
              (SELECT cs.status FROM engage.consent_state cs WHERE cs.organization_id = p.organization_id AND cs.profile_id = p.id
                  AND cs.channel = 'email' AND cs.purpose = 'marketing') AS email_consent,
              EXISTS (SELECT 1 FROM engage.suppressions s WHERE s.organization_id = p.organization_id AND s.channel = 'email'
                       AND s.value_normalized = f.email) AS suppressed,
              (SELECT max(e.occurred_at) FROM engage.events e WHERE e.organization_id = p.organization_id AND e.profile_id = p.id) AS last_event_at,
              (SELECT max(e.occurred_at) FROM engage.events e WHERE e.organization_id = p.organization_id AND e.profile_id = p.id
                  AND e.name = 'order_completed') AS last_order_at
         FROM (SELECT p.id, p.organization_id, p.external_id, ${NAME} AS name, p.created_at, p.erased_at, a.email, st.status
                 FROM ${people.from} ${ADDRESSES} ${STATUS}
                WHERE p.organization_id = $1 AND $2::timestamptz IS NOT NULL
                  AND ($3::text IS NULL OR EXISTS (SELECT 1 FROM engage.identifiers i WHERE i.organization_id = p.organization_id AND i.profile_id = p.id
                                                    AND i.type = 'email' AND i.value_normalized = $3))
                  AND ($4::text[] IS NULL OR (p.external_id LIKE $5 AND p.external_id !~ '^(list|popup_lead)_')
                       OR concat_ws(' ', lower(translate(${NAME}, '${FROM}', '${TO}')), a.email, ${activeAddress('phone')}) LIKE ALL ($4::text[]))
                  AND ($6::timestamptz IS NULL OR (p.created_at, p.id) < ($6::timestamptz, $7::uuid))
                  AND ($8::text IS NULL OR (p.erased_at IS NULL AND ($8 = 'all' OR CASE st.status WHEN 'bad' THEN 'no' ELSE st.status END = $8)))
                ORDER BY p.created_at DESC, p.id DESC
                LIMIT $9) f
         JOIN engage.profiles p ON p.organization_id = f.organization_id AND p.id = f.id
        ORDER BY f.created_at DESC, f.id DESC`,
      [orgId, new Date().toISOString(), search.email, search.words, search.idStart, after?.createdAt ?? null, after?.id ?? null, who ?? null, limit + 1, ...people.params]);
    const rows = r.rows.slice(0, limit);
    const profiles = rows.map((x): ProfileListItem => ({
      id: x.id, externalId: x.external_id, name: x.name.trim() || null, email: x.email ?? null, phone: x.phone ?? null, status: x.status,
      emailConsent: x.email_consent ?? null, suppressed: x.suppressed, erased: Boolean(x.erased_at),
      createdAt: iso(x.created_at)!, lastEventAt: iso(x.last_event_at), lastOrderAt: iso(x.last_order_at),
    }));
    const last = rows.at(-1);
    return { profiles, nextCursor: r.rows.length > limit && last ? encodeCursor(new Date(last.created_at).toISOString(), last.id) : null };
  });
}

export interface PeopleCounts { all: number; yes: number; ask: number; no: number; none: number }

/** How many people are in each part of the list, or of one group. */
export async function countPeople(orgId: string, rule?: SegmentDefinition): Promise<PeopleCounts> {
  const people = peopleOf(rule, 3);
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query<{ status: PersonStatus; n: number }>(
      `${people.first} SELECT st.status, count(*)::int AS n FROM ${people.from} ${ADDRESSES} ${STATUS}
        WHERE p.organization_id = $1 AND p.erased_at IS NULL AND $2::timestamptz IS NOT NULL GROUP BY 1`, [orgId, new Date().toISOString(), ...people.params]);
    const of = (...parts: PersonStatus[]): number => r.rows.filter((x) => parts.includes(x.status)).reduce((sum, x) => sum + x.n, 0);
    return { all: of('yes', 'ask', 'no', 'bad', 'none'), yes: of('yes'), ask: of('ask'), no: of('no', 'bad'), none: of('none') };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// One person
// ---------------------------------------------------------------------------------------------------------------

export interface PersonFacts { status: PersonStatus; orders: { count: number; totals: Array<{ currency: string | null; amount: number }> } }

/** The status, and what they bought. An order with an amount that is not a number counts as an order without one. */
export async function getPersonFacts(orgId: string, profileId: string): Promise<PersonFacts> {
  return withEngageTenant(orgId, async (c) => {
    const s = (await c.query<{ status: PersonStatus }>(
      `SELECT st.status FROM engage.profiles p ${ADDRESSES} ${STATUS} WHERE p.organization_id = $1 AND p.id = $2`, [orgId, profileId])).rows[0];
    if (!s) throw new ProfileNotFoundError('Profile not found');
    const orders = (await c.query<{ currency: string | null; n: number; amount: string | null }>(
      `SELECT currency, count(*)::int AS n, sum(total)::text AS amount
         FROM (SELECT properties->>'currency' AS currency,
                      CASE WHEN properties->>'total' ~ '^[0-9]{1,12}(\\.[0-9]{1,6})?$' THEN (properties->>'total')::numeric END AS total
                 FROM engage.events WHERE organization_id = $1 AND profile_id = $2 AND name = 'order_completed') o
        GROUP BY 1 ORDER BY sum(total) DESC NULLS LAST`, [orgId, profileId])).rows;
    return {
      status: s.status,
      orders: {
        count: orders.reduce((sum, o) => sum + o.n, 0),
        totals: orders.filter((o) => o.amount !== null).map((o) => ({ currency: o.currency, amount: Number(o.amount) })),
      },
    };
  });
}

/**
 * The shop stops emails to one person, for example because they asked on the phone. As strong as an unsubscribe link: the
 * address is blocked for good, and a yes in a later file does not undo it. Who did it is kept with the consent record.
 */
export async function stopEmails(orgId: string, userId: string, profileId: string): Promise<void> {
  if (!UUID_RE.test(profileId)) throw new ProfileNotFoundError('Profile not found');
  await withEngageTenant(orgId, async (c) => {
    const p = (await c.query<{ erased_at: Date | null }>(
      `SELECT erased_at FROM engage.profiles WHERE organization_id = $1 AND id = $2 FOR UPDATE`, [orgId, profileId])).rows[0];
    if (!p) throw new ProfileNotFoundError('Profile not found');
    if (p.erased_at) throw new ProfileInputError('This customer\'s data was deleted');
    const now = (await c.query<{ email: string | null; status: PersonStatus; said_no: boolean; at: Date | null }>(
      `SELECT a.email, st.status, COALESCE(cs.status = 'revoked' AND NOT ${WAS_NEVER_GIVEN('cs')}, false) AS said_no, cs.updated_at AS at
         FROM engage.profiles p ${ADDRESSES} ${STATUS}
         LEFT JOIN engage.consent_state cs ON cs.organization_id = p.organization_id AND cs.profile_id = p.id AND cs.channel = 'email' AND cs.purpose = 'marketing'
        WHERE p.organization_id = $1 AND p.id = $2`, [orgId, profileId])).rows[0]!;
    if (!now.email) throw new ProfileInputError('This person has no email address');
    if (!now.said_no) {
      const at = new Date();
      await recordConsentOn(c, orgId, profileId, {
        channel: 'email', status: 'revoked', source: 'import',
        evidence: { method: STOPPED_IN_APP, stopped_by: userId, stopped_at: at.toISOString() },
        // The state follows the latest date, so this must not be a moment older than the last answer.
        recordedAt: new Date(Math.max(at.getTime(), now.at ? now.at.getTime() + 1 : 0)),
      });
    }
    await addSuppressionOn(c, orgId, 'email', now.email, 'manual');
  });
}
