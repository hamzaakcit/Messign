import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { enrollMany } from '../journeys/enroll.js';
import type { JourneyDefinition } from '../journeys/definition.js';
import { buildSegmentQuery, compileCondition } from '../segments/compile.js';
import type { SegmentCondition, SegmentDefinition } from '../segments/definition.js';
import { SEGMENT_CHUNK } from '../segments/runs.js';

/**
 * The background half of a campaign start (WP-44, ADR-055), driven by the journey tick. Two kinds of step, each one
 * transaction that holds the campaign row:
 *
 *   1. read    the audience is read once, one statement, into engage.campaign_audience.
 *   2. enroll  a chunk is taken off that list and enrolled; the counts and the cursor move with it.
 *
 * A break anywhere (crash, deploy, lost connection) rolls back to the last finished step and the next tick goes on from
 * there, so nobody is left out. Nobody is enrolled twice: a customer leaves the list in the transaction that enrolls them,
 * and the enrollment key (campaign, customer) is unique.
 */

export type CampaignChannel = 'email' | 'whatsapp';
type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];

/**
 * Who actually receives a campaign: the segment's customers with marketing consent for the channel, and for WhatsApp a phone
 * number (a customer without one would only be recorded as blocked). The gate checks every message again.
 */
export function audienceOf(def: SegmentDefinition, channel: CampaignChannel = 'email'): SegmentDefinition {
  return { where: { all: [def.where, ...channelAsks(channel)] } };
}

/** Before every id there is. */
const NOBODY = '00000000-0000-0000-0000-000000000000';
/** What the channel asks of a customer on top of the segment. */
const channelAsks = (channel: CampaignChannel): SegmentCondition[] => (channel === 'whatsapp'
  ? [{ field: 'consent.whatsapp', op: 'eq', value: 'granted' }, { field: 'contact.phone', op: 'exists' }]
  : [{ field: 'consent.email', op: 'eq', value: 'granted' }]);

/** `read` and `enrolled`: more may follow. `done`: nothing is left to do. `busy`: another server has this campaign now. */
export type CampaignStep = 'read' | 'enrolled' | 'done' | 'busy';

export interface AdvanceOptions {
  /** Customers per transaction (tests use small numbers). */
  chunk?: number;
  now?: () => Date;
}

interface Row {
  status: string; queued_at: Date | null; audience_total: number | null; journey_id: string; segment_key: string; segment_version: number;
  matched: number; last_profile_id: string | null; created_at: Date; channel: CampaignChannel;
}

async function end(c: Tx, orgId: string, campaignId: string, status: 'sent' | 'failed', errorCode: string | null): Promise<'done'> {
  await c.query(`DELETE FROM engage.campaign_audience WHERE organization_id = $1 AND campaign_id = $2`, [orgId, campaignId]);
  await c.query(`UPDATE engage.campaigns SET status = $3, finished_at = clock_timestamp(), error_code = $4 WHERE organization_id = $1 AND id = $2`,
    [orgId, campaignId, status, errorCode]);
  return 'done';
}

/** One step of one queued campaign. */
export async function advanceCampaign(orgId: string, campaignId: string, opts: AdvanceOptions = {}): Promise<CampaignStep> {
  const chunk = opts.chunk ?? SEGMENT_CHUNK;
  const now = opts.now?.() ?? new Date();
  return withEngageTenant(orgId, async (c) => {
    const k = (await c.query<Row>(
      `SELECT status, queued_at, audience_total, journey_id, segment_key, segment_version, matched, last_profile_id, created_at,
              COALESCE((SELECT t.channel FROM engage.templates t WHERE t.organization_id = campaigns.organization_id AND t.key = campaigns.template_key), 'email') AS channel
         FROM engage.campaigns WHERE organization_id = $1 AND id = $2 FOR UPDATE SKIP LOCKED`, [orgId, campaignId])).rows[0];
    if (!k) return 'busy';
    if (k.status !== 'sending' || !k.queued_at) return 'done';

    const active = (await c.query<{ id: string; definition: JourneyDefinition }>(
      `SELECT id, definition FROM engage.journey_versions WHERE organization_id = $1 AND journey_id = $2 AND activated_at IS NOT NULL AND deactivated_at IS NULL`,
      [orgId, k.journey_id])).rows[0];
    // The journey was stopped from outside the campaign: the send ends where it is, and nothing more is enrolled.
    if (!active) return end(c, orgId, campaignId, 'failed', 'journey_stopped');

    if (k.audience_total === null) {
      const segment = (await c.query<{ definition: SegmentDefinition }>(
        `SELECT v.definition FROM engage.segments s JOIN engage.segment_versions v ON v.organization_id = s.organization_id AND v.segment_id = s.id
          WHERE s.organization_id = $1 AND s.key = $2 AND v.version = $3`, [orgId, k.segment_key, k.segment_version])).rows[0]?.definition;
      if (!segment) return end(c, orgId, campaignId, 'failed', 'segment_missing');
      // As of the moment the campaign was asked for; consent is what it is now, and is asked again below and by the gate.
      // The cursor is only set for a campaign the server from before had partly enrolled: those customers are not read again.
      const q = buildSegmentQuery(audienceOf(segment, k.channel), orgId, new Date(k.created_at), { mode: 'all', afterId: k.last_profile_id });
      const read = (await c.query(
        `INSERT INTO engage.campaign_audience (organization_id, campaign_id, profile_id)
         SELECT $1, $${q.params.length + 1}::uuid, s.id FROM (${q.text}) s`, [...q.params, campaignId])).rowCount ?? 0;
      await c.query(`UPDATE engage.campaigns SET audience_total = $3 WHERE organization_id = $1 AND id = $2`, [orgId, campaignId, k.matched + read]);
      if (k.matched + read === 0) return end(c, orgId, campaignId, 'failed', 'no_audience');
      if (read === 0) return end(c, orgId, campaignId, 'sent', null);
      return 'read';
    }

    // In two steps, each straight by the key from the cursor on. As one statement the database could choose to read the whole list
    // for every chunk until it had counted the table. This campaign's row is locked, so nobody takes anything in between.
    const taken = (await c.query<{ profile_id: string }>(
      `SELECT profile_id FROM engage.campaign_audience
        WHERE organization_id = $1 AND campaign_id = $2 AND profile_id > $3::uuid ORDER BY profile_id LIMIT $4`,
      [orgId, campaignId, k.last_profile_id ?? NOBODY, chunk])).rows.map((r) => r.profile_id);
    await c.query(
      `DELETE FROM engage.campaign_audience WHERE organization_id = $1 AND campaign_id = $2 AND profile_id = ANY($3::uuid[])`, [orgId, campaignId, taken]);
    // Who withdrew the consent (or lost the phone number) or had their data deleted since the read is not enrolled; they
    // are counted as skipped.
    const still = compileCondition({ all: channelAsks(k.channel) }, 3);
    const ids = (await c.query<{ id: string }>(
      `SELECT p.id FROM engage.profiles p WHERE p.organization_id = $1 AND p.id = ANY($2::uuid[]) AND p.erased_at IS NULL AND ${still.where} ORDER BY p.id`,
      [orgId, taken, ...still.params])).rows.map((r) => r.id);
    const enrolled = await enrollMany(c, orgId, {
      journeyId: k.journey_id, versionId: active.id, kind: 'api', requestHash: null,
      payload: { campaign: campaignId }, enteredAt: new Date(k.created_at), definition: active.definition, now, bulk: true,
    }, ids, (profileId) => `campaign:${campaignId}:${profileId}`);
    const finished = taken.length < chunk;
    await c.query(
      `UPDATE engage.campaigns SET matched = matched + $3, enrolled = enrolled + $4, skipped = skipped + $5,
              last_profile_id = COALESCE($6::uuid, last_profile_id) WHERE organization_id = $1 AND id = $2`,
      [orgId, campaignId, taken.length, enrolled, taken.length - enrolled, taken.at(-1) ?? null]);
    return finished ? end(c, orgId, campaignId, 'sent', null) : 'enrolled';
  });
}

/** How the journey tick runs it (journeys/tickLanes.ts): each step in its turn, and between two steps it may be asked to stop. */
export interface CampaignTurns extends AdvanceOptions {
  turn?: <T>(fn: () => Promise<T>) => Promise<T>;
  stopped?: () => boolean;
  /** After each step that did something, the last one included. */
  onStep?: (step: Exclude<CampaignStep, 'busy'>) => void | Promise<void>;
}

/** Takes one campaign as far as it gets: to the end, or until asked to stop, or not at all while another server has it. */
export async function runCampaignEnrollment(orgId: string, campaignId: string, opts: CampaignTurns = {}): Promise<'done' | 'busy' | 'stopped'> {
  const turn = opts.turn ?? ((fn) => fn());
  for (;;) {
    if (opts.stopped?.()) return 'stopped';
    const step = await turn(() => advanceCampaign(orgId, campaignId, opts));
    if (step === 'busy') return step;
    await opts.onStep?.(step);
    if (step === 'done') {
      const k = (await withEngageTenant(orgId, (c) => c.query(
        `SELECT status, matched, enrolled, skipped, error_code FROM engage.campaigns WHERE organization_id = $1 AND id = $2`, [orgId, campaignId]))).rows[0];
      if (k) logInfo('campaign audience enrolled', { campaignId, status: k.status, matched: k.matched, enrolled: k.enrolled, skipped: k.skipped, errorCode: k.error_code });
      return 'done';
    }
  }
}

/** The shop's queued campaigns that are not finished, the oldest first. */
export async function queuedCampaigns(orgId: string): Promise<string[]> {
  return withEngageTenant(orgId, async (c) => (await c.query<{ id: string }>(
    `SELECT id FROM engage.campaigns WHERE organization_id = $1 AND status = 'sending' AND queued_at IS NOT NULL ORDER BY created_at, id`, [orgId])).rows.map((r) => r.id));
}

/**
 * Goes on with the shop's campaigns, including any queued meanwhile. `tried` is what this tick leaves alone: taken by
 * another server, or failed (the next tick tries again).
 */
export async function enrollQueuedCampaigns(orgId: string, tried: Set<string>, opts: CampaignTurns & { failed: (campaignId: string, err: unknown) => void }): Promise<void> {
  const turn = opts.turn ?? ((fn) => fn());
  for (;;) {
    if (opts.stopped?.()) return;
    const id = (await turn(() => queuedCampaigns(orgId))).find((x) => !tried.has(x));
    if (!id) return;
    try {
      if (await runCampaignEnrollment(orgId, id, opts) !== 'done') tried.add(id);
    } catch (err) {
      tried.add(id);
      opts.failed(id, err);
    }
  }
}
