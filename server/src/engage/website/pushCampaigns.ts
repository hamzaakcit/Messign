import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { WebsiteError } from './errors.js';
import { verificationOpen } from './audience.js';
import { pushCampaignHold, PUSH_CAMPAIGN_HOLD_MESSAGE, type PushCampaignHold } from './pushHold.js';
import { ensureVapidKeysOn } from './pushVapid.js';
import { isTimeZone, QUIET_HOURS, quietUntilSql, WEEKLY_LIMIT, weekCountSql } from './pushLimits.js';
import { compileAudienceRule, parseAudienceRule, type AudienceRule } from './pushAudience.js';
import { loadPushTest, parsePushTest, testSplitSql, type PushTestInput, type PushTestView } from './pushAbTest.js';

/**
 * Website push campaign CRUD and audience resolution (Phase 7d). No approval step (architecture doc,
 * decision 2) — mirrors the one-off email/WhatsApp campaign (WP-38, ADR-018): a readiness check, then
 * create-and-schedule in one call. Delivery itself is unchanged from Phase 7c: creating a campaign only
 * inserts rows into engage.website_push_sends; pushDispatch.ts's existing claim-lease job, consent recheck
 * and subscription recheck are the only thing that ever actually sends anything.
 *
 * Pause/resume (Phase 7.1): a campaign's `status` column already allowed 'paused' (migration 150) with no
 * code ever setting it. Pausing needs no send-row state machine of its own — it only ever flips the
 * campaign row, and pushHandful.ts's takeHandful reads that same row fresh for every handful (never a
 * snapshot), so a paused campaign's still-`queued` sends are simply skipped until resumed, not touched or
 * requeued. No consent pre-filter when the audience is built (dispatch's own revalidation already refuses an
 * ineligible send — this only means a since-withdrawn subscriber's send is queued and then correctly refused
 * at send time, not skipped at queue time; an optimization for later, not a correctness gap).
 *
 * Send switches (ADR-004): as with the one-off campaign, a campaign cannot be created while sending is held
 * (pushCampaignHold, which also covers a website that is off, unverified or in test mode). One queued before that waits,
 * and says why in `heldReason`.
 *
 * Drafts (PX-06, ADR-045): a `draft` row has the content and no send rows, so nothing can go out of it. It needs neither a
 * published policy nor open send switches; sendPushDraft makes the same checks as a campaign that is created and sent at once.
 *
 * A row with a journey_version_id belongs to a push step of a journey (PX-09, journeys/pushJourney.ts). It is not a campaign of
 * this list, and is stopped with its journey only.
 */

const NAME_MAX = 200;
export const TITLE_MAX = 200;
export const BODY_MAX = 2000;
export const URL_MAX = 2000;
const TIMEZONE_MAX = 64;
export const MAX_ACTIONS = 2;
const IDEMPOTENCY_RE = /^[A-Za-z0-9_-]{8,128}$/;

/** `url`: the page this button opens, on the website itself. Without one it opens the notification's page. */
export interface PushAction { action: string; title: string; url?: string }

export interface CreatePushCampaignInput {
  name: unknown;
  title: unknown;
  body?: unknown;
  iconUrl?: unknown;
  imageUrl?: unknown;
  destinationUrl?: unknown;
  actions?: unknown;
  audienceRule?: unknown;
  scheduledAt?: unknown;
  timezone?: unknown;
  /** true: `scheduledAt` is an hour in `timezone`, and each visitor gets it at that hour on their own clock. */
  visitorTime?: unknown;
  /** A second text for a part of the audience (pushAbTest.ts). */
  test?: unknown;
  idempotencyKey?: unknown;
  /** true: keep it as a draft instead of sending it. */
  draft?: unknown;
}

interface ValidatedInput {
  name: string;
  title: string;
  body: string | null;
  iconUrl: string | null;
  imageUrl: string | null;
  destinationUrl: string | null;
  actions: PushAction[];
  audienceRule: AudienceRule;
  /** Null: as soon as it is sent. */
  scheduledAt: Date | null;
  timezone: string;
  visitorTime: boolean;
  test: PushTestInput | null;
  idempotencyKey: string | null;
}

export interface SendCounts { queued: number; sending: number; accepted: number; failed: number; clicked: number }

/**
 * `uniqueClickedSends` is always equal to `totalClicks` today — a send row can only ever record one click
 * (the accepted->clicked transition in pushClick.ts is a one-way compare-and-swap), so there is no way for
 * one send to contribute more than one click. Both are still reported, rather than only one, so a reader of
 * this API never has to know that equivalence is true; it would stop being true the day a send could be
 * clicked more than once, and nothing here would need to change to stay correct.
 *
 * `clickThroughRate`'s denominator is sends the push service actually accepted (`accepted + clicked`), not
 * every send the campaign queued — a `queued` or `failed` send was never delivered to a device, so it could
 * not possibly have been clicked, and counting it against CTR would understate it for reasons that have
 * nothing to do with how compelling the notification was. `null` when nothing has been accepted yet.
 */
export interface ClickMetrics {
  totalClicks: number;
  uniqueClickedSends: number;
  clickThroughRate: number | null;
  byAction: Record<string, number>;
}

/**
 * What browsers reported about the sends the push service accepted (ADR-040). `received`: the browser got it and was
 * told to show it, which is not proof that anyone saw it. A click counts as received. Zero can also mean that the shop
 * still hosts a worker file from before these reports.
 */
export interface ReceiptMetrics { received: number; closed: number }

export interface PushCampaignView {
  id: string;
  name: string;
  title: string;
  body: string | null;
  iconUrl: string | null;
  imageUrl: string | null;
  destinationUrl: string | null;
  actions: PushAction[];
  audienceRule: AudienceRule;
  status: string;
  /** Null only for a draft that has no time. */
  scheduledAt: string | null;
  timezone: string;
  visitorTime: boolean;
  createdAt: string;
  sendCounts: SendCounts;
  clicks: ClickMetrics;
  receipts: ReceiptMetrics;
  /** Why the queued sends are not going out right now; null when nothing is queued or nothing holds them. */
  heldReason: PushCampaignHold | null;
  /** Failed sends that were never attempted because they were more than 24 hours overdue. */
  expiredSends: number;
  /** Failed sends of visitors who already got as many campaigns that week as the website allows. */
  limitedSends: number;
  /** Queued sends that wait for the end of the visitor's quiet hours. */
  quietSends: number;
  /** Null: a campaign with one text. */
  test: PushTestView | null;
}

export function isNonEmptyString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= 1 && value.length <= max;
}
export function isHttpsUrl(value: string): boolean {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}
export function isSameOrigin(value: string, origin: string): boolean {
  try { return new URL(value).origin === origin; } catch { return false; }
}

export function validateActions(value: unknown): PushAction[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ACTIONS) throw new WebsiteError(400, 'Invalid actions', 'invalid');
  const actions = value.map((item): PushAction => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new WebsiteError(400, 'Invalid actions', 'invalid');
    const { action, title, url } = item as Record<string, unknown>;
    if (!isNonEmptyString(action, 100) || !isNonEmptyString(title, 50)) throw new WebsiteError(400, 'Invalid actions', 'invalid');
    const page = validateUrl(url, 'actions');
    return { action, title, ...(page ? { url: page } : {}) };
  });
  // The click report names the button by its id only.
  if (new Set(actions.map((a) => a.action)).size !== actions.length) throw new WebsiteError(400, 'Invalid actions', 'invalid');
  return actions;
}

/** Everything a notification opens is on the website itself; the worker refuses anything else. */
export function assertOwnPages(origin: string, destinationUrl: string | null, actions: PushAction[]): void {
  if (destinationUrl && !isSameOrigin(destinationUrl, origin)) {
    throw new WebsiteError(400, 'destinationUrl must be on the installation\'s own origin', 'cross_origin_destination');
  }
  if (actions.some((a) => a.url && !isSameOrigin(a.url, origin))) {
    throw new WebsiteError(400, 'The page of a button must be on the installation\'s own origin', 'cross_origin_destination');
  }
}

export function validateUrl(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (!isNonEmptyString(value, URL_MAX) || !isHttpsUrl(value)) throw new WebsiteError(400, `Invalid ${field}`, 'invalid');
  return value;
}

function validateInput(raw: CreatePushCampaignInput, installationOrigin: string): ValidatedInput {
  if (!isNonEmptyString(raw.name, NAME_MAX)) throw new WebsiteError(400, 'Invalid name', 'invalid');
  if (!isNonEmptyString(raw.title, TITLE_MAX)) throw new WebsiteError(400, 'Invalid title', 'invalid');
  let body: string | null = null;
  if (raw.body !== undefined && raw.body !== null) {
    if (!isNonEmptyString(raw.body, BODY_MAX)) throw new WebsiteError(400, 'Invalid body', 'invalid');
    body = raw.body;
  }

  const iconUrl = validateUrl(raw.iconUrl, 'iconUrl');
  const imageUrl = validateUrl(raw.imageUrl, 'imageUrl');
  const destinationUrl = validateUrl(raw.destinationUrl, 'destinationUrl');
  const actions = validateActions(raw.actions);
  assertOwnPages(installationOrigin, destinationUrl, actions);
  // allowContextLeaves=false: a push send has no "current page" at the moment it goes out, so
  // current_page/referrer/device (pop-up-only context leaves) are rejected at parse time, not silently
  // accepted and then unevaluable.
  const audienceRule = raw.audienceRule === undefined ? { all: true as const } : parseAudienceRule(raw.audienceRule, 0, { count: 0 }, false);
  if (!audienceRule) throw new WebsiteError(400, 'Invalid audienceRule', 'invalid');

  let scheduledAt: Date | null = null;
  if (raw.scheduledAt !== undefined && raw.scheduledAt !== null) {
    if (typeof raw.scheduledAt !== 'string' || !Number.isFinite(Date.parse(raw.scheduledAt))) throw new WebsiteError(400, 'Invalid scheduledAt', 'invalid');
    scheduledAt = new Date(raw.scheduledAt);
  }

  if (raw.visitorTime !== undefined && typeof raw.visitorTime !== 'boolean') throw new WebsiteError(400, 'Invalid visitorTime', 'invalid');
  const visitorTime = raw.visitorTime === true;
  let timezone = 'UTC';
  if (raw.timezone !== undefined && raw.timezone !== null) {
    if (!isNonEmptyString(raw.timezone, TIMEZONE_MAX)) throw new WebsiteError(400, 'Invalid timezone', 'invalid');
    timezone = raw.timezone;
  }

  let idempotencyKey: string | null = null;
  if (raw.idempotencyKey !== undefined && raw.idempotencyKey !== null) {
    if (typeof raw.idempotencyKey !== 'string' || !IDEMPOTENCY_RE.test(raw.idempotencyKey)) throw new WebsiteError(400, 'Invalid idempotencyKey', 'invalid');
    idempotencyKey = raw.idempotencyKey;
  }

  const title = raw.title.trim();
  const test = parsePushTest(raw.test, { title, body, visitorTime });
  return { name: raw.name.trim(), title, body, iconUrl, imageUrl, destinationUrl, actions, audienceRule, scheduledAt, timezone, visitorTime, test, idempotencyKey };
}

/** `forDraft`: a text can be kept while the website is off or its proof has expired. Everything else needs both. */
export async function loadInstallationOrigin(c: PoolClient, orgId: string, installationId: string, forDraft = false): Promise<string> {
  const r = await c.query<{ origin: string; status: string; verification_expires_at: Date | null }>(
    `SELECT origin, status, verification_expires_at FROM engage.website_installations WHERE organization_id = $1 AND id = $2`,
    [orgId, installationId],
  );
  const row = r.rows[0];
  if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
  if (forDraft) return row.origin;
  if (row.status !== 'active') throw new WebsiteError(409, 'Installation is not active', 'not_active');
  if (!verificationOpen(row.verification_expires_at, new Date())) throw new WebsiteError(409, 'Domain verification is not current', 'verification_required');
  return row.origin;
}

/** Published policy must still list website_marketing (a tenant may have narrowed its categories since
 * subscriptions were created), and a VAPID pair must exist before any send is queued against it. */
export async function assertReady(c: PoolClient, orgId: string, installationId: string): Promise<void> {
  const policy = await c.query<{ categories: string[] }>(
    `SELECT categories FROM engage.website_consent_policies WHERE organization_id = $1 AND installation_id = $2 AND status = 'published'`,
    [orgId, installationId],
  );
  const categories = policy.rows[0]?.categories;
  if (!categories) throw new WebsiteError(409, 'No published consent policy', 'policy_unpublished');
  if (!categories.includes('website_marketing')) throw new WebsiteError(409, 'The published policy does not include website_marketing', 'category_not_published');
  await ensureVapidKeysOn(c, orgId, installationId);
}

/** Send switches, website, published policy and VAPID keys: what every campaign needs at the moment it is sent. */
async function assertSendable(c: PoolClient, orgId: string, installationId: string): Promise<void> {
  const hold = await pushCampaignHold(c, orgId, installationId);
  if (hold) throw new WebsiteError(409, PUSH_CAMPAIGN_HOLD_MESSAGE[hold], hold);
  await assertReady(c, orgId, installationId);
}

/** The database works with the zone only for the visitor's own time, so only then it has to know it. */
async function assertZone(c: PoolClient, input: { visitorTime: boolean; timezone: string }): Promise<void> {
  if (input.visitorTime && !await isTimeZone(c, input.timezone)) throw new WebsiteError(400, 'Invalid timezone', 'invalid');
}

/** The columns a person fills in, in the order of the queries below. */
const contentOf = (input: ValidatedInput): unknown[] => [
  input.name, input.title, input.body, input.iconUrl, input.imageUrl, input.destinationUrl,
  JSON.stringify(input.actions), JSON.stringify(input.audienceRule), input.timezone, input.visitorTime,
  input.test?.title ?? null, input.test?.body ?? null, input.test?.percent ?? null, input.test?.waitHours ?? null,
];

export async function createPushCampaign(
  orgId: string, installationId: string, raw: CreatePushCampaignInput,
): Promise<{ campaign: PushCampaignView; recipientsQueued: number }> {
  if (raw.draft !== undefined && typeof raw.draft !== 'boolean') throw new WebsiteError(400, 'Invalid draft', 'invalid');
  const draft = raw.draft === true;
  return withEngageTenant(orgId, async (c) => {
    const origin = await loadInstallationOrigin(c, orgId, installationId, draft);
    const input = validateInput(raw, origin);

    if (input.idempotencyKey) {
      const existing = await c.query<{ id: string }>(
        `SELECT id FROM engage.website_push_campaigns WHERE installation_id = $1 AND idempotency_key = $2`,
        [installationId, input.idempotencyKey],
      );
      if (existing.rows[0]) {
        const campaign = await loadCampaignView(c, orgId, existing.rows[0]!.id);
        return { campaign, recipientsQueued: totalSends(campaign.sendCounts) };
      }
    }

    await assertZone(c, input);
    if (!draft) await assertSendable(c, orgId, installationId);
    const scheduledAt = draft ? input.scheduledAt : input.scheduledAt ?? new Date();
    const inserted = await c.query<{ id: string }>(
      `INSERT INTO engage.website_push_campaigns
         (organization_id, installation_id, name, title, body, icon_url, image_url, destination_url, actions, audience_rule, timezone, visitor_time,
          test_title, test_body, test_percent, test_wait_hours, status, scheduled_at, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, $14, $15, $16, $17, $18, $19)
       RETURNING id`,
      [orgId, installationId, ...contentOf(input), draft ? 'draft' : 'scheduled', scheduledAt?.toISOString() ?? null, input.idempotencyKey],
    );
    const campaignId = inserted.rows[0]!.id;
    const recipientsQueued = scheduledAt && !draft ? await queueSends(c, orgId, installationId, campaignId, input.audienceRule, { at: scheduledAt, zone: input.timezone, visitorTime: input.visitorTime }, input.test?.percent ?? null) : 0;
    const campaign = await loadCampaignView(c, orgId, campaignId);
    logInfo('website push campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: draft ? 'draft_created' : 'created', recipientsQueued });
    return { campaign, recipientsQueued };
  });
}

/** Replaces the content of a draft. A campaign that was sent is history and never changes. */
export async function updatePushDraft(orgId: string, installationId: string, campaignId: string, raw: CreatePushCampaignInput): Promise<PushCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    const input = validateInput(raw, await loadInstallationOrigin(c, orgId, installationId, true));
    await assertZone(c, input);
    const updated = await c.query(
      `UPDATE engage.website_push_campaigns
          SET name = $4, title = $5, body = $6, icon_url = $7, image_url = $8, destination_url = $9, actions = $10::jsonb,
              audience_rule = $11::jsonb, timezone = $12, visitor_time = $13,
              test_title = $14, test_body = $15, test_percent = $16, test_wait_hours = $17, scheduled_at = $18, updated_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL AND status = 'draft'`,
      [orgId, installationId, campaignId, ...contentOf(input), input.scheduledAt?.toISOString() ?? null],
    );
    if ((updated.rowCount ?? 0) === 0) await failLifecycleTransition(c, orgId, installationId, campaignId, 'not_draft');
    return loadCampaignView(c, orgId, campaignId);
  });
}

export async function deletePushDraft(orgId: string, installationId: string, campaignId: string): Promise<void> {
  await withEngageTenant(orgId, async (c) => {
    const deleted = await c.query(
      `DELETE FROM engage.website_push_campaigns WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL AND status = 'draft'`,
      [orgId, installationId, campaignId],
    );
    if ((deleted.rowCount ?? 0) === 0) await failLifecycleTransition(c, orgId, installationId, campaignId, 'not_draft');
    logInfo('website push campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'draft_deleted' });
  });
}

/** Sends a draft, or schedules it when it has a time. The status can leave `draft` only once, so a second request that
 * arrives with the first waits for it and is then refused: nobody gets the notification twice. */
export async function sendPushDraft(orgId: string, installationId: string, campaignId: string): Promise<{ campaign: PushCampaignView; recipientsQueued: number }> {
  return withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    await assertSendable(c, orgId, installationId);
    const started = await c.query<{ audience_rule: AudienceRule; scheduled_at: Date; timezone: string; visitor_time: boolean; test_percent: number | null }>(
      `UPDATE engage.website_push_campaigns SET status = 'scheduled', scheduled_at = COALESCE(scheduled_at, now()), updated_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL AND status = 'draft'
        RETURNING audience_rule, scheduled_at, timezone, visitor_time, test_percent`,
      [orgId, installationId, campaignId],
    );
    const row = started.rows[0] ?? await failLifecycleTransition(c, orgId, installationId, campaignId, 'not_draft');
    const recipientsQueued = await queueSends(c, orgId, installationId, campaignId, row.audience_rule, { at: row.scheduled_at, zone: row.timezone, visitorTime: row.visitor_time }, row.test_percent);
    logInfo('website push campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'created', recipientsQueued });
    return { campaign: await loadCampaignView(c, orgId, campaignId), recipientsQueued };
  });
}

interface SendTime { at: Date; zone: string; visitorTime: boolean }

/** SQL: when the visitor of `sub` gets it: at the time itself, or at the same hour on their own clock. A visitor whose hour
 * has passed gets it at once. The parameters are the time, "on the visitor's clock" and the zone the time was meant in. */
const dueSql = (at: string, own: string, zone: string): string =>
  `greatest(CASE WHEN ${own}::boolean THEN (${at}::timestamptz AT TIME ZONE ${zone}::text) AT TIME ZONE COALESCE(sub.time_zone, ${zone}::text) ELSE ${at}::timestamptz END, now())`;

export interface PushEstimate {
  /** Active subscriptions that match. */
  estimate: number;
  /** Of those, how many already got as many campaigns in the week before as the website allows: they are left out. */
  atLimit: number;
  /** Of the others, how many are in their quiet hours at that time: they get it when those end. */
  quiet: number;
}

export interface PushEstimateInput { audienceRule?: unknown; scheduledAt?: unknown; timezone?: unknown; visitorTime?: unknown }

/**
 * Counts, without queuing anything, how many active subscriptions a rule would currently match — the same
 * join `queueSends` uses, as a COUNT instead of an INSERT. Lets an admin see what a campaign would reach
 * before committing to create (and, for an unscheduled campaign, immediately send) it. A live number, not a
 * snapshot: the real count at send time can differ if visitors subscribe, unsubscribe, or match the rule
 * differently between this call and dispatch.
 */
export async function estimatePushAudience(orgId: string, installationId: string, raw: PushEstimateInput): Promise<PushEstimate> {
  return withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    const rule = raw.audienceRule === undefined ? { all: true as const } : parseAudienceRule(raw.audienceRule);
    if (!rule) throw new WebsiteError(400, 'Invalid audienceRule', 'invalid');
    const at = raw.scheduledAt === undefined || raw.scheduledAt === null ? new Date() : new Date(typeof raw.scheduledAt === 'string' ? raw.scheduledAt : NaN);
    if (!Number.isFinite(at.getTime())) throw new WebsiteError(400, 'Invalid scheduledAt', 'invalid');
    const visitorTime = raw.visitorTime === true;
    if (visitorTime && !await isTimeZone(c, raw.timezone)) throw new WebsiteError(400, 'Invalid timezone', 'invalid');
    const compiled = compileAudienceRule(rule, 6);
    const result = await c.query<PushEstimate>(
      `SELECT count(*)::int AS estimate,
              (count(*) FILTER (WHERE weekly_max <= week_count))::int AS "atLimit",
              (count(*) FILTER (WHERE quiet_until IS NOT NULL AND (weekly_max <= week_count) IS NOT TRUE))::int AS quiet
         FROM (
           SELECT inst.push_weekly_max AS weekly_max,
                  CASE WHEN inst.push_weekly_max IS NOT NULL THEN ${weekCountSql('d.due', 'NULL::uuid')} END AS week_count,
                  ${quietUntilSql('d.due')} AS quiet_until
             FROM engage.website_visitors v
             JOIN engage.website_push_subscriptions sub
               ON sub.visitor_id = v.id AND sub.installation_id = v.installation_id AND sub.status = 'active'
             JOIN engage.website_installations inst ON inst.id = v.installation_id
             LEFT JOIN engage.tenant_settings ts ON ts.organization_id = v.organization_id
             CROSS JOIN LATERAL (SELECT ${dueSql('$3', '$4', '$5')} AS due) d
            WHERE v.organization_id = $1 AND v.installation_id = $2
              AND v.revoked_at IS NULL AND v.storage_withdrawn_at IS NULL AND v.expires_at > now()
              AND (${compiled.where})
         ) audience`,
      [orgId, installationId, at.toISOString(), visitorTime, visitorTime ? raw.timezone : 'UTC', ...compiled.params],
    );
    return result.rows[0]!;
  });
}

/**
 * Resolves the audience rule against eligible visitors, joins to each one's active subscription, and
 * inserts one queued send per subscription — one INSERT ... SELECT, no visitor list ever materialized in
 * this process. ON CONFLICT DO NOTHING makes this safe to call again for the same campaign (it never will
 * be, today, but costs nothing to have be true). `testPercent`: the audience of a campaign with two texts is split by lot.
 */
async function queueSends(
  c: PoolClient, orgId: string, installationId: string, campaignId: string, rule: AudienceRule, time: SendTime, testPercent: number | null,
): Promise<number> {
  const compiled = compileAudienceRule(rule, testPercent === null ? 7 : 8);
  const result = await c.query(
    `WITH audience AS (
     SELECT sub.id, ${dueSql('$2', '$5', '$6')} AS due
       FROM engage.website_visitors v
       JOIN engage.website_push_subscriptions sub
         ON sub.visitor_id = v.id AND sub.installation_id = v.installation_id AND sub.status = 'active'
      WHERE v.organization_id = $3 AND v.installation_id = $4
        AND v.revoked_at IS NULL AND v.storage_withdrawn_at IS NULL AND v.expires_at > now()
        AND (${compiled.where}))
     INSERT INTO engage.website_push_sends (organization_id, campaign_id, subscription_id, next_attempt_at, variant)
     SELECT $3::uuid, $1::uuid, x.id, x.due, x.variant FROM (${testPercent === null ? 'SELECT id, due, NULL::text AS variant FROM audience' : testSplitSql('$7')}) x
     ON CONFLICT (campaign_id, subscription_id) DO NOTHING`,
    [campaignId, time.at.toISOString(), orgId, installationId, time.visitorTime, time.zone, ...(testPercent === null ? [] : [testPercent]), ...compiled.params],
  );
  return result.rowCount ?? 0;
}

export async function listPushCampaigns(orgId: string, installationId: string): Promise<PushCampaignView[]> {
  return withEngageTenant(orgId, async (c) => {
    const ids = await c.query<{ id: string }>(
      `SELECT id FROM engage.website_push_campaigns WHERE organization_id = $1 AND installation_id = $2 AND journey_version_id IS NULL ORDER BY created_at DESC`,
      [orgId, installationId],
    );
    const views: PushCampaignView[] = [];
    for (const row of ids.rows) views.push(await loadCampaignView(c, orgId, row.id));
    return views;
  });
}

export async function getPushCampaign(orgId: string, installationId: string, campaignId: string): Promise<PushCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    const owned = await c.query(`SELECT 1 FROM engage.website_push_campaigns WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL`, [orgId, installationId, campaignId]);
    if ((owned.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Campaign not found', 'not_found');
    return loadCampaignView(c, orgId, campaignId);
  });
}

/** A queued send still waiting to be claimed is canceled outright; one already claimed, sent, or clicked is
 * left exactly as it is — canceling a campaign stops what has not gone out yet, not history. Cancelable from
 * 'paused' too: a tenant who paused a campaign may still decide to stop it for good rather than resume it. */
export async function cancelPushCampaign(orgId: string, installationId: string, campaignId: string): Promise<PushCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    const updated = await c.query(
      `UPDATE engage.website_push_campaigns SET status = 'canceled', updated_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL AND status IN ('scheduled', 'sending', 'paused')`,
      [orgId, installationId, campaignId],
    );
    if ((updated.rowCount ?? 0) === 0) {
      const exists = await c.query(`SELECT 1 FROM engage.website_push_campaigns WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL`, [orgId, installationId, campaignId]);
      throw new WebsiteError((exists.rowCount ?? 0) === 0 ? 404 : 409, (exists.rowCount ?? 0) === 0 ? 'Campaign not found' : 'Campaign is not cancelable', (exists.rowCount ?? 0) === 0 ? 'not_found' : 'not_cancelable');
    }
    await c.query(
      `UPDATE engage.website_push_sends SET status = 'failed', error_code = 'campaign_canceled', updated_at = now()
        WHERE campaign_id = $1 AND status = 'queued'`,
      [campaignId],
    );
    logInfo('website push campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'canceled' });
    return loadCampaignView(c, orgId, campaignId);
  });
}

/** Stops pushHandful.ts's takeHandful from ever taking this campaign's still-queued sends — nothing
 * already claimed, accepted, failed, or clicked is touched. Only from 'scheduled' or 'sending' (the two
 * live states); pausing an already-paused, canceled, or completed campaign is refused, not a silent no-op,
 * so the dashboard's pause button can't be double-clicked into masking a real state the admin didn't expect. */
export async function pausePushCampaign(orgId: string, installationId: string, campaignId: string): Promise<PushCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    const updated = await c.query(
      `UPDATE engage.website_push_campaigns SET status = 'paused', updated_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL AND status IN ('scheduled', 'sending')`,
      [orgId, installationId, campaignId],
    );
    if ((updated.rowCount ?? 0) === 0) await failLifecycleTransition(c, orgId, installationId, campaignId, 'not_pausable');
    logInfo('website push campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'paused' });
    return loadCampaignView(c, orgId, campaignId);
  });
}

/**
 * Resumes into 'scheduled' — pushDispatch.ts's claim query treats 'scheduled' and 'sending' identically (it
 * only ever reads website_push_sends/website_push_campaigns.status, never a campaign's own status to pick a
 * strategy), so there is no distinct "sending" transition for this to restore. Nothing here re-validates
 * consent or subscription status itself: takeHandful in pushHandful.ts already re-reads both, fresh, for
 * every send it claims, paused-and-resumed or not — resuming just lets the next dispatch tick claim this
 * campaign's still-queued sends again, and that revalidation is what actually runs at that point.
 */
export async function resumePushCampaign(orgId: string, installationId: string, campaignId: string): Promise<PushCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    const updated = await c.query(
      `UPDATE engage.website_push_campaigns SET status = 'scheduled', updated_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL AND status = 'paused'`,
      [orgId, installationId, campaignId],
    );
    if ((updated.rowCount ?? 0) === 0) await failLifecycleTransition(c, orgId, installationId, campaignId, 'not_resumable');
    // Time spent paused does not count against a send's 24 hours: resuming makes what is overdue due now.
    await c.query(
      `UPDATE engage.website_push_sends SET next_attempt_at = now(), updated_at = now()
        WHERE organization_id = $1 AND campaign_id = $2 AND status IN ('queued', 'sending') AND next_attempt_at < now()`,
      [orgId, campaignId],
    );
    logInfo('website push campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'resumed' });
    return loadCampaignView(c, orgId, campaignId);
  });
}

async function failLifecycleTransition(c: PoolClient, orgId: string, installationId: string, campaignId: string, code: string): Promise<never> {
  const exists = await c.query(`SELECT 1 FROM engage.website_push_campaigns WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND journey_version_id IS NULL`, [orgId, installationId, campaignId]);
  if ((exists.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Campaign not found', 'not_found');
  throw new WebsiteError(409, 'Campaign is not in a state that allows this', code);
}

function totalSends(counts: SendCounts): number {
  return counts.queued + counts.sending + counts.accepted + counts.failed + counts.clicked;
}

async function loadCampaignView(c: PoolClient, orgId: string, campaignId: string): Promise<PushCampaignView> {
  const row = await c.query<{
    id: string; installation_id: string; name: string; title: string; body: string | null; icon_url: string | null; image_url: string | null;
    destination_url: string | null; actions: PushAction[]; audience_rule: AudienceRule; status: string;
    scheduled_at: Date | null; timezone: string; visitor_time: boolean; created_at: Date;
  }>(
    `SELECT id, installation_id, name, title, body, icon_url, image_url, destination_url, actions, audience_rule, status, scheduled_at, timezone, visitor_time, created_at
       FROM engage.website_push_campaigns WHERE organization_id = $1 AND id = $2`,
    [orgId, campaignId],
  );
  const campaign = row.rows[0];
  if (!campaign) throw new WebsiteError(404, 'Campaign not found', 'not_found');

  const counts = await c.query<{ status: string; n: string }>(
    `SELECT status, count(*)::text AS n FROM engage.website_push_sends WHERE organization_id = $1 AND campaign_id = $2 GROUP BY status`,
    [orgId, campaignId],
  );
  const sendCounts: SendCounts = { queued: 0, sending: 0, accepted: 0, failed: 0, clicked: 0 };
  for (const r of counts.rows) {
    if (r.status in sendCounts) sendCounts[r.status as keyof SendCounts] = Number(r.n);
  }

  const actionCounts = await c.query<{ clicked_action: string | null; n: string }>(
    `SELECT clicked_action, count(*)::text AS n FROM engage.website_push_sends
      WHERE organization_id = $1 AND campaign_id = $2 AND status = 'clicked' GROUP BY clicked_action`,
    [orgId, campaignId],
  );
  const byAction: Record<string, number> = {};
  for (const r of actionCounts.rows) {
    if (r.clicked_action) byAction[r.clicked_action] = Number(r.n);
  }
  const acceptedUniverse = sendCounts.accepted + sendCounts.clicked;
  const clicks: ClickMetrics = {
    totalClicks: sendCounts.clicked,
    uniqueClickedSends: sendCounts.clicked,
    clickThroughRate: acceptedUniverse > 0 ? sendCounts.clicked / acceptedUniverse : null,
    byAction,
  };

  const receipts = await c.query<ReceiptMetrics>(
    `SELECT (count(*) FILTER (WHERE s.status = 'clicked' OR r.send_id IS NOT NULL))::int AS received,
            (count(*) FILTER (WHERE s.status = 'accepted' AND r.closed_at IS NOT NULL))::int AS closed
       FROM engage.website_push_sends s LEFT JOIN engage.website_push_receipts r ON r.send_id = s.id
      WHERE s.organization_id = $1 AND s.campaign_id = $2 AND s.status IN ('accepted', 'clicked')`,
    [orgId, campaignId],
  );

  const live = campaign.status === 'scheduled' || campaign.status === 'sending';
  const waiting = live && sendCounts.queued > 0;
  // Worked out here instead of stored: every recipient is queued when the campaign is made, so it is finished once its
  // time has come and nothing is left to send.
  const finished = live && (campaign.scheduled_at?.getTime() ?? 0) <= Date.now() && sendCounts.queued + sendCounts.sending === 0;
  const heldReason = waiting ? await pushCampaignHold(c, orgId, campaign.installation_id) : null;
  const left = await c.query<{ expired: number; limited: number; quiet: number }>(
    `SELECT (count(*) FILTER (WHERE error_code = 'expired'))::int AS expired,
            (count(*) FILTER (WHERE status = 'failed' AND error_code = '${WEEKLY_LIMIT}'))::int AS limited,
            (count(*) FILTER (WHERE status = 'queued' AND error_code = '${QUIET_HOURS}' AND next_attempt_at > now()))::int AS quiet
       FROM engage.website_push_sends WHERE organization_id = $1 AND campaign_id = $2 AND error_code IS NOT NULL`,
    [orgId, campaignId],
  );

  return {
    id: campaign.id, name: campaign.name, title: campaign.title, body: campaign.body,
    iconUrl: campaign.icon_url, imageUrl: campaign.image_url, destinationUrl: campaign.destination_url,
    actions: campaign.actions, audienceRule: campaign.audience_rule, status: finished ? 'completed' : campaign.status,
    scheduledAt: campaign.scheduled_at?.toISOString() ?? null, timezone: campaign.timezone, visitorTime: campaign.visitor_time, createdAt: campaign.created_at.toISOString(),
    sendCounts, clicks, receipts: receipts.rows[0]!, heldReason, expiredSends: left.rows[0]!.expired,
    limitedSends: left.rows[0]!.limited, quietSends: left.rows[0]!.quiet, test: await loadPushTest(c, orgId, campaignId),
  };
}
