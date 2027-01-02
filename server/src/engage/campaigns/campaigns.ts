import { createHash } from 'crypto';
import { withEngageTenant } from '../db.js';
import { currentSendMode, EMAIL_DOMAIN_CHECK_MAX_AGE_DAYS, EMAIL_DOMAIN_ITEM, REQUIRED_READINESS, type SendMode } from '../messaging/gate.js';
import { SENDER_DETAILS_COLS, senderDetailsOf, type SenderDetailsRow } from '../messaging/senderDetails.js';
import { audienceOf, type CampaignChannel } from './enrollment.js';
import { unsubscribeConfigProblems } from '../unsubscribe.js';
import type { JourneyDefinition } from '../journeys/definition.js';
import { JourneyConflictError, activateJourneyVersionOn, approveJourneyVersionOn, createJourneyOn } from '../journeys/journeys.js';
import { buildSegmentQuery, readsOrders } from '../segments/compile.js';
import type { SegmentDefinition } from '../segments/definition.js';
import { LATEST_VERSION, countSegmentOn } from '../segments/segments.js';
import { healthOf, loadWhatsappVersionOn } from '../whatsapp/templates.js';
import { getTemplateStatusOn } from '../whatsapp/templateStatus.js';

export { audienceOf, type CampaignChannel };

/**
 * One-off campaigns (WP-38, ADR-018): send ONE template to ONE segment, once, now. A campaign is a one-step journey
 * (trigger `api`, one message step with the template version pinned) that is created, approved and activated in the same
 * transaction as its record, and whose audience is enrolled directly. So everything a journey has applies unchanged:
 * the send gate decides every message (consent, suppression, quiet hours, caps, sandbox allow-list, budget), the
 * holdout is drawn per customer, the results and the customer trail already read it, and the approval and activation
 * record who did it.
 *
 * What is added is care around a bulk action: a readiness check first (nothing is queued for a tenant that cannot send,
 * or it would all go at once when sending is later switched on), the audience is only customers with consent for the channel
 * (and, for WhatsApp, a phone number; WP-40b: the channel is the template's), one
 * idempotency key means one campaign however often the request is repeated, and the request only records the campaign: the
 * journey tick reads the audience once and enrolls it (enrollment.ts, WP-44, ADR-055), however large it is, and goes on by
 * itself after a break.
 */

export class CampaignInputError extends Error {
  constructor(message: string, public readonly issues: Array<{ path: string; message: string }> = []) { super(message); }
}
export class CampaignNotFoundError extends Error {}
/** `items`: which readiness items are not there, when the code is `readiness_missing`. */
export interface ReadinessProblem { code: string; message: string; items?: string[] }
export class CampaignNotReadyError extends Error {
  constructor(public readonly problems: ReadinessProblem[]) { super('Sending is not ready for this organization'); }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_RE = /^[A-Za-z0-9_-]{8,128}$/;
export const CAMPAIGN_STEP_ID = 'send';

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];
const iso = (v: unknown): string | null => (v ? new Date(v as string).toISOString() : null);

// ---------------------------------------------------------------------------------------------------------------
// Readiness
// ---------------------------------------------------------------------------------------------------------------

export interface SendReadiness { sendMode: SendMode; ready: boolean; problems: ReadinessProblem[] }

/** What the send gate would hold or refuse for every message, checked once up front. */
export async function readinessOn(c: Tx, orgId: string, mode: SendMode, channel: CampaignChannel = 'email'): Promise<SendReadiness> {
  const problems: ReadinessProblem[] = [];
  const label = channel === 'whatsapp' ? 'WhatsApp' : 'email';
  if (mode === 'off') problems.push({ code: 'send_mode_off', message: 'Sending is switched off on this server (SEND_MODE).' });
  const settings = (await c.query<{ send_enabled: boolean }>(`SELECT send_enabled FROM engage.tenant_settings WHERE organization_id = $1`, [orgId])).rows[0];
  if (!settings?.send_enabled) problems.push({ code: 'tenant_send_disabled', message: 'Sending is off for your shop. An admin can turn it on in Settings.' });
  const accounts = (await c.query<{ mode: string }>(
    `SELECT mode FROM engage.channel_accounts WHERE organization_id = $1 AND channel = $2 AND status = 'active' ORDER BY created_at LIMIT 2`, [orgId, channel])).rows;
  if (accounts.length === 0) problems.push({ code: `no_${channel}_account`, message: `No ${label} sending account is set up.` });
  else if (accounts.length > 1) problems.push({ code: `${channel}_account_ambiguous`, message: `More than one ${label} sending account is active; keep exactly one.` });
  else if (mode !== 'off' && accounts[0]!.mode !== (mode === 'sandbox' ? 'test' : 'live')) {
    problems.push({ code: 'account_mode_mismatch', message: `The ${label} account is in ${accounts[0]!.mode} mode, but sending runs in ${mode} mode.` });
  }
  // The gate blocks every message without a rate card and a monthly budget cap, so a campaign without them would only record blocks.
  const cards = (await c.query<{ currency: string }>(
    `SELECT DISTINCT ON (route) currency FROM engage.rate_cards WHERE organization_id = $1 AND channel = $2 AND category = 'marketing' AND effective_from <= now()
      ORDER BY route, effective_from DESC, created_at DESC`, [orgId, channel])).rows;
  if (!cards.length) problems.push({ code: 'no_rate_card', message: `No ${label} rate card is set up (the cost of a marketing message).` });
  const cap = (await c.query<{ currency: string }>(`SELECT currency FROM engage.budget_caps WHERE organization_id = $1 AND channel = $2 LIMIT 1`, [orgId, channel])).rows[0];
  if (!cap) problems.push({ code: 'no_budget_cap', message: `No monthly ${label} budget cap is set up.` });
  else if (cards.length && !cards.some((r) => r.currency === cap.currency)) problems.push({ code: 'currency_mismatch', message: `The ${label} price and the monthly budget cap use different currencies.` });
  // A marketing email without a working unsubscribe link must not be created, so without the public origins no message can be.
  // A WhatsApp template carries no link: the customer stops with a reply or WhatsApp's own option.
  const links = channel === 'email' ? unsubscribeConfigProblems() : [];
  if (links.length) problems.push({ code: 'public_links_missing', message: `Unsubscribe links cannot be built: ${links.join('; ')}.` });
  // The gate refuses a live campaign email that does not say who sent it and how to reach them (ADR-067).
  if (mode === 'live' && channel === 'email') {
    const d = senderDetailsOf((await c.query<SenderDetailsRow>(`SELECT ${SENDER_DETAILS_COLS} FROM engage.tenant_settings s WHERE s.organization_id = $1`, [orgId])).rows[0]);
    if (!d.company) problems.push({ code: 'no_company', message: 'The company details that stand at the bottom of every email are not set.' });
    if (!d.replyTo) problems.push({ code: 'no_reply_address', message: 'The address that answers to an email go to is not set.' });
  }
  if (mode === 'live') {
    const have = new Set((await c.query<{ item: string }>(
      `SELECT item FROM engage.tenant_readiness WHERE organization_id = $1 AND channel = $4
          AND (item <> $2 OR recorded_at > now() - make_interval(days => $3))`,
      [orgId, EMAIL_DOMAIN_ITEM, EMAIL_DOMAIN_CHECK_MAX_AGE_DAYS, channel])).rows.map((r) => r.item));
    const missing = REQUIRED_READINESS[channel].filter((i) => !have.has(i));
    if (missing.length) problems.push({ code: 'readiness_missing', message: `Readiness items not recorded yet: ${missing.join(', ')}.`, items: missing });
  }
  return { sendMode: mode, ready: problems.length === 0, problems };
}

export async function getSendReadiness(orgId: string, mode: SendMode = currentSendMode(), channel: CampaignChannel = 'email'): Promise<SendReadiness> {
  return withEngageTenant(orgId, (c) => readinessOn(c, orgId, mode, channel));
}

// ---------------------------------------------------------------------------------------------------------------
// Audience
// ---------------------------------------------------------------------------------------------------------------

export interface WhatsappCampaignTemplate { metaName: string; language: string; category: string; sendable: boolean; problems: string[]; body: string }
interface Loaded {
  template: {
    id: string; key: string; name: string; version: number; channel: CampaignChannel; subject: string | null; hasUnsubscribe: boolean;
    whatsapp: WhatsappCampaignTemplate | null;
  };
  segment: { id: string; key: string; name: string; version: number; definition: SegmentDefinition };
}

async function loadTemplateAndSegment(c: Tx, orgId: string, templateId: string, segmentId: string): Promise<Loaded> {
  const issues: Array<{ path: string; message: string }> = [];
  if (!UUID_RE.test(templateId)) issues.push({ path: 'templateId', message: 'choose a template' });
  if (!UUID_RE.test(segmentId)) issues.push({ path: 'segmentId', message: 'choose a segment' });
  if (issues.length) throw new CampaignInputError('The campaign is not valid', issues);
  const head = (await c.query<{ channel: CampaignChannel }>(`SELECT channel FROM engage.templates WHERE organization_id = $1 AND id = $2`, [orgId, templateId])).rows[0];
  if (!head) throw new CampaignInputError('The campaign is not valid', [{ path: 'templateId', message: 'this template does not exist' }]);
  let template: Loaded['template'];
  if (head.channel === 'whatsapp') {
    const wt = (await c.query<{ key: string; name: string }>(`SELECT key, name FROM engage.templates WHERE organization_id = $1 AND id = $2`, [orgId, templateId])).rows[0]!;
    const v = await loadWhatsappVersionOn(c, orgId, templateId);
    const health = healthOf(v.content, await getTemplateStatusOn(c, orgId, v.content.metaName, v.content.language));
    template = {
      id: templateId, key: wt.key, name: wt.name, version: v.version, channel: 'whatsapp', subject: null, hasUnsubscribe: false,
      whatsapp: { metaName: v.content.metaName, language: v.content.language, category: health.category, sendable: health.sendable, problems: health.problems, body: v.content.bodyText },
    };
  } else {
    const t = (await c.query<{ id: string; key: string; name: string; version: number; subject: string; has_unsubscribe: boolean }>(
      `SELECT t.id, t.key, t.name, v.version, v.subject,
              EXISTS (SELECT 1 FROM jsonb_array_elements(v.variables) x WHERE x->>'name' = 'unsubscribe_url') AS has_unsubscribe
         FROM engage.templates t JOIN engage.template_versions v ON v.organization_id = t.organization_id AND v.template_id = t.id
        WHERE t.organization_id = $1 AND t.id = $2 ORDER BY v.version DESC LIMIT 1`, [orgId, templateId])).rows[0];
    if (!t) throw new CampaignInputError('The campaign is not valid', [{ path: 'templateId', message: 'this template does not exist' }]);
    template = { id: t.id, key: t.key, name: t.name, version: Number(t.version), channel: 'email', subject: t.subject, hasUnsubscribe: t.has_unsubscribe, whatsapp: null };
  }
  const s = (await c.query<{ id: string; key: string; name: string; version: number; definition: SegmentDefinition }>(
    `SELECT s.id, s.key, COALESCE(l.renamed, s.name) AS name, l.version, l.definition
       FROM engage.segments s ${LATEST_VERSION} WHERE s.organization_id = $1 AND s.id = $2`, [orgId, segmentId])).rows[0];
  if (!s) throw new CampaignInputError('The campaign is not valid', [{ path: 'segmentId', message: 'this segment does not exist' }]);
  return {
    template,
    segment: { id: s.id, key: s.key, name: s.name, version: Number(s.version), definition: s.definition },
  };
}

/**
 * A WhatsApp template that Meta would not take blocks the campaign before anything is written: problems it knows about always,
 * a template Meta has never confirmed in live mode only (as the send gate does), and a marketing template is fine for a campaign
 * (campaigns are marketing).
 */
function templateProblems(t: Loaded['template'], mode: SendMode): ReadinessProblem[] {
  if (!t.whatsapp) return [];
  const blocking = t.whatsapp.problems.filter((p) => p !== 'status_unknown' || mode === 'live');
  return blocking.length ? [{ code: 'template_not_sendable', message: `Meta would not take this WhatsApp template now: ${blocking.join(', ')}.` }] : [];
}

function withTemplate(r: SendReadiness, t: Loaded['template']): SendReadiness {
  const problems = [...r.problems, ...templateProblems(t, r.sendMode)];
  return { ...r, problems, ready: problems.length === 0 };
}

export interface CampaignPreview {
  template: {
    id: string; key: string; name: string; version: number; channel: CampaignChannel; subject: string | null; hasUnsubscribeLink: boolean;
    whatsapp: WhatsappCampaignTemplate | null;
  };
  segment: { id: string; key: string; name: string; version: number };
  audience: { inSegment: number; withConsent: number; sample: Array<{ id: string; externalId: string }> };
  readiness: SendReadiness;
}

/** What a send would do, without doing anything: the audience, the template, and whether sending is ready. */
export async function previewCampaign(orgId: string, input: { templateId: string; segmentId: string }, now: Date = new Date()): Promise<CampaignPreview> {
  return withEngageTenant(orgId, async (c) => {
    const { template, segment } = await loadTemplateAndSegment(c, orgId, input.templateId, input.segmentId);
    const inSegment = await countSegmentOn(c, orgId, segment.definition, now, 1);
    const receiving = await countSegmentOn(c, orgId, audienceOf(segment.definition, template.channel), now, 5);
    return {
      template: {
        id: template.id, key: template.key, name: template.name, version: template.version, channel: template.channel, subject: template.subject,
        hasUnsubscribeLink: template.hasUnsubscribe, whatsapp: template.whatsapp,
      },
      segment: { id: segment.id, key: segment.key, name: segment.name, version: segment.version },
      audience: { inSegment: inSegment.count, withConsent: receiving.count, sample: receiving.sample },
      readiness: withTemplate(await readinessOn(c, orgId, currentSendMode(), template.channel), template),
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Campaigns
// ---------------------------------------------------------------------------------------------------------------

export type CampaignStatus = 'sending' | 'sent' | 'failed';
export interface CampaignView {
  id: string; journeyId: string; name: string; channel: CampaignChannel; templateKey: string; templateVersion: number; segmentKey: string; segmentVersion: number;
  holdoutPercent: number; status: CampaignStatus; matched: number; enrolled: number; skipped: number; error: string | null;
  /** How many customers the campaign found to add; null until it has looked. */
  audienceTotal: number | null;
  /** True for a campaign that was left unfinished before campaigns went on by themselves: it waits for `resumeCampaign`. */
  needsResume: boolean;
  /** Only campaigns from before there was no limit can have it. */
  truncated: boolean;
  createdBy: string | null; createdAt: string; finishedAt: string | null;
}
// The channel is the template's (a template's channel never changes).
const COLS = `id, journey_id, name, template_key, template_version, segment_key, segment_version, holdout_percent, status, matched, enrolled, skipped,
              truncated, error_code, created_by, created_at, finished_at, audience_total, queued_at,
              COALESCE((SELECT t.channel FROM engage.templates t WHERE t.organization_id = campaigns.organization_id AND t.key = campaigns.template_key), 'email') AS channel`;
function toView(r: Record<string, unknown>): CampaignView {
  return {
    id: String(r.id), journeyId: String(r.journey_id), name: String(r.name), channel: r.channel as CampaignChannel, templateKey: String(r.template_key), templateVersion: Number(r.template_version),
    segmentKey: String(r.segment_key), segmentVersion: Number(r.segment_version), holdoutPercent: Number(r.holdout_percent), status: r.status as CampaignStatus,
    matched: Number(r.matched), enrolled: Number(r.enrolled), skipped: Number(r.skipped), truncated: Boolean(r.truncated), error: (r.error_code as string | null) ?? null,
    audienceTotal: r.audience_total === null || r.audience_total === undefined ? null : Number(r.audience_total), needsResume: r.status === 'sending' && !r.queued_at,
    createdBy: (r.created_by as string | null) ?? null, createdAt: iso(r.created_at)!, finishedAt: iso(r.finished_at),
  };
}

export interface StartCampaignInput { name: unknown; templateId: unknown; segmentId: unknown; holdoutPercent?: unknown; idempotencyKey: unknown }

function checkInput(input: StartCampaignInput): { name: string; templateId: string; segmentId: string; holdoutPercent: number; idempotencyKey: string } {
  const issues: Array<{ path: string; message: string }> = [];
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 190) issues.push({ path: 'name', message: 'name must be 1-190 characters' });
  const holdout = input.holdoutPercent === undefined ? 0 : input.holdoutPercent;
  if (typeof holdout !== 'number' || !Number.isInteger(holdout) || holdout < 0 || holdout > 50) issues.push({ path: 'holdoutPercent', message: 'holdout must be a whole number from 0 to 50' });
  const key = typeof input.idempotencyKey === 'string' ? input.idempotencyKey : '';
  if (!IDEMPOTENCY_RE.test(key)) issues.push({ path: 'idempotencyKey', message: 'idempotency key must be 8-128 of A-Z, a-z, 0-9, _ or -' });
  if (typeof input.templateId !== 'string' || !UUID_RE.test(input.templateId)) issues.push({ path: 'templateId', message: 'choose a template' });
  if (typeof input.segmentId !== 'string' || !UUID_RE.test(input.segmentId)) issues.push({ path: 'segmentId', message: 'choose a segment' });
  if (issues.length) throw new CampaignInputError('The campaign is not valid', issues);
  return { name, templateId: input.templateId as string, segmentId: input.segmentId as string, holdoutPercent: holdout as number, idempotencyKey: key };
}

/** The journey key of a campaign: derived from the idempotency key, so a repeated request meets its own journey. */
export function campaignJourneyKey(idempotencyKey: string): string {
  return `campaign-${createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 16)}`;
}

async function findByKey(orgId: string, idempotencyKey: string): Promise<CampaignView | null> {
  const r = await withEngageTenant(orgId, (c) => c.query(`SELECT ${COLS} FROM engage.campaigns WHERE organization_id = $1 AND idempotency_key = $2`, [orgId, idempotencyKey]));
  return r.rows[0] ? toView(r.rows[0]) : null;
}

/**
 * Whether anybody would receive it, asked in the request only where the answer is quick: looking stops at the first customer
 * found. A segment that asks about orders needs them added up first, which grows with the shop, so there the tick finds out
 * and ends the campaign with `no_audience`. (The wizard's check has counted the audience before Send can be pressed.)
 */
async function nobodyWouldReceive(c: Tx, orgId: string, audience: SegmentDefinition): Promise<boolean> {
  if (readsOrders(audience.where)) return false;
  const q = buildSegmentQuery(audience, orgId, new Date(), { mode: 'ids', afterId: null, limit: 1 });
  return (await c.query(q.text, q.params)).rowCount === 0;
}

/**
 * Creates the campaign (journey and record, in one transaction) and queues it; the journey tick enrolls its audience. The
 * request's work does not grow with the audience. Repeating a request with the same idempotency key returns the same
 * campaign and changes nothing. Throws CampaignNotReadyError before anything is written when sending is not ready.
 */
export async function startCampaign(orgId: string, userId: string, input: StartCampaignInput): Promise<{ campaign: CampaignView; replayed: boolean }> {
  const v = checkInput(input);
  const seen = await findByKey(orgId, v.idempotencyKey);
  if (seen) return { campaign: seen, replayed: true };

  try {
    const created = await withEngageTenant(orgId, async (c) => {
      const { template, segment } = await loadTemplateAndSegment(c, orgId, v.templateId, v.segmentId);
      const readiness = withTemplate(await readinessOn(c, orgId, currentSendMode(), template.channel), template);
      if (!readiness.ready) throw new CampaignNotReadyError(readiness.problems);
      if (await nobodyWouldReceive(c, orgId, audienceOf(segment.definition, template.channel))) {
        throw new CampaignInputError('Nobody would receive this campaign', [{
          path: 'segmentId', message: template.channel === 'whatsapp' ? 'no customer in this segment has WhatsApp consent and a phone number' : 'no customer in this segment has email consent',
        }]);
      }
      const definition: JourneyDefinition = {
        trigger: { type: 'api' }, exit_when: [], re_entry: 'never', holdout_percent: v.holdoutPercent,
        steps: [{ id: CAMPAIGN_STEP_ID, type: 'message', channel: template.channel, template: template.key, template_version: template.version, purpose: 'marketing' }],
      };
      const { journey } = await createJourneyOn(c, orgId, userId, { key: campaignJourneyKey(v.idempotencyKey), name: `Campaign: ${v.name}`, definition });
      await approveJourneyVersionOn(c, orgId, userId, journey.id, 1);
      await activateJourneyVersionOn(c, orgId, userId, journey.id, 1);
      const ins = await c.query(
        `INSERT INTO engage.campaigns (organization_id, journey_id, name, template_key, template_version, segment_key, segment_version, holdout_percent, idempotency_key, created_by, queued_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, clock_timestamp()) RETURNING ${COLS}`,
        [orgId, journey.id, v.name, template.key, template.version, segment.key, segment.version, v.holdoutPercent, v.idempotencyKey, userId]);
      return toView(ins.rows[0]);
    });
    return { campaign: created, replayed: false };
  } catch (err) {
    // A concurrent request with the same key created it first: this one is a repeat.
    if (err instanceof JourneyConflictError) {
      const again = await findByKey(orgId, v.idempotencyKey);
      if (again) return { campaign: again, replayed: true };
    }
    throw err;
  }
}

/**
 * Queues a campaign that was left unfinished before campaigns went on by themselves: the tick continues after its cursor.
 * A campaign that is queued or finished is returned as it is.
 */
export async function resumeCampaign(orgId: string, campaignId: string): Promise<CampaignView> {
  if (!UUID_RE.test(campaignId)) throw new CampaignNotFoundError('Campaign not found');
  await withEngageTenant(orgId, (c) => c.query(
    `UPDATE engage.campaigns SET queued_at = clock_timestamp() WHERE organization_id = $1 AND id = $2 AND status = 'sending' AND queued_at IS NULL`, [orgId, campaignId]));
  return getCampaign(orgId, campaignId);
}

export interface CampaignOutcome {
  /** Messages created so far (a customer in the holdout, or one still waiting for the executor, has none). */
  messages: number;
  byStatus: Record<string, number>;
  heldOut: number;
  /** The send gate's reason for each blocked message, as the gate recorded it. */
  blockedBecause: Record<string, number>;
  /** Messages the gate told to wait (quiet hours, the WhatsApp account's daily limit), by reason; they are sent later. */
  waitingBecause: Record<string, number>;
  /** Customers still to be processed, or messages still to be sent: the numbers can still change. */
  inFlight: boolean;
}

/** What happened to the campaign's messages, read from the same tables the customer trail reads. */
async function outcomeOn(c: Tx, orgId: string, journeyId: string): Promise<CampaignOutcome> {
  const e = (await c.query<{ held: number; active: number }>(
    `SELECT count(*) FILTER (WHERE cohort = 'holdout')::int AS held, count(*) FILTER (WHERE status = 'active')::int AS active
       FROM engage.enrollments WHERE organization_id = $1 AND journey_id = $2`, [orgId, journeyId])).rows[0]!;
  const byStatus: Record<string, number> = {};
  for (const r of (await c.query<{ status: string; n: number }>(
    `SELECT m.status, count(*)::int AS n
       FROM engage.enrollments en
       JOIN engage.enrollment_steps s ON s.organization_id = en.organization_id AND s.enrollment_id = en.id
       JOIN engage.messages m ON m.organization_id = s.organization_id AND m.id = s.message_id
      WHERE en.organization_id = $1 AND en.journey_id = $2 GROUP BY m.status`, [orgId, journeyId])).rows) byStatus[r.status] = r.n;
  const blockedBecause: Record<string, number> = {};
  for (const r of (await c.query<{ code: string; n: number }>(
    `SELECT d.code, count(*)::int AS n FROM (
        SELECT DISTINCT ON (d.message_id) d.message_id, d.decision, d.code
          FROM engage.send_decisions d
          JOIN engage.enrollment_steps s ON s.organization_id = d.organization_id AND s.message_id = d.message_id
          JOIN engage.enrollments en ON en.organization_id = s.organization_id AND en.id = s.enrollment_id
         WHERE d.organization_id = $1 AND en.journey_id = $2
         ORDER BY d.message_id, d.created_at DESC, d.id DESC) d
      WHERE d.decision = 'deny' GROUP BY d.code`, [orgId, journeyId])).rows) blockedBecause[r.code] = r.n;
  const waitingBecause: Record<string, number> = {};
  for (const r of (await c.query<{ code: string; n: number }>(
    `SELECT d.code, count(*)::int AS n FROM (
        SELECT DISTINCT ON (d.message_id) d.message_id, d.decision, d.code
          FROM engage.send_decisions d
          JOIN engage.enrollment_steps s ON s.organization_id = d.organization_id AND s.message_id = d.message_id
          JOIN engage.enrollments en ON en.organization_id = s.organization_id AND en.id = s.enrollment_id
          JOIN engage.messages m ON m.organization_id = d.organization_id AND m.id = d.message_id
         WHERE d.organization_id = $1 AND en.journey_id = $2 AND m.status = 'queued'
         ORDER BY d.message_id, d.created_at DESC, d.id DESC) d
      WHERE d.decision = 'defer' GROUP BY d.code`, [orgId, journeyId])).rows) waitingBecause[r.code] = r.n;
  const messages = Object.values(byStatus).reduce((a, b) => a + b, 0);
  return { messages, byStatus, heldOut: e.held, blockedBecause, waitingBecause, inFlight: e.active > 0 || (byStatus.queued ?? 0) + (byStatus.sending ?? 0) > 0 };
}

export async function listCampaigns(orgId: string, limit = 100): Promise<CampaignView[]> {
  const r = await withEngageTenant(orgId, (c) => c.query(
    `SELECT ${COLS} FROM engage.campaigns WHERE organization_id = $1 ORDER BY created_at DESC LIMIT $2`, [orgId, Math.min(Math.max(limit, 1), 200)]));
  return r.rows.map(toView);
}

/** One campaign with what happened to its messages. */
export async function getCampaignWithOutcome(orgId: string, campaignId: string): Promise<{ campaign: CampaignView; outcome: CampaignOutcome }> {
  const campaign = await getCampaign(orgId, campaignId);
  const outcome = await withEngageTenant(orgId, (c) => outcomeOn(c, orgId, campaign.journeyId));
  // Customers not added yet have no enrollment to count, but the numbers can certainly still change.
  return { campaign, outcome: { ...outcome, inFlight: outcome.inFlight || campaign.status === 'sending' } };
}

export async function getCampaign(orgId: string, campaignId: string): Promise<CampaignView> {
  if (!UUID_RE.test(campaignId)) throw new CampaignNotFoundError('Campaign not found');
  const r = await withEngageTenant(orgId, (c) => c.query(`SELECT ${COLS} FROM engage.campaigns WHERE organization_id = $1 AND id = $2`, [orgId, campaignId]));
  if (!r.rows[0]) throw new CampaignNotFoundError('Campaign not found');
  return toView(r.rows[0]);
}
