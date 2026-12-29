import { createHash } from 'crypto';
import { beforeCodeEndsOn, codePayloadOn, giveCodeOn } from '../codes/codes.js';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { enrollQueuedCampaigns, queuedCampaigns, runCampaignEnrollment } from '../campaigns/enrollment.js';
import { errorFields, logError } from '../log.js';
import { dispatchingStopped } from '../messaging/dispatcher.js';
import { canonical } from '../messaging/messages.js';
import { upsertProfileOn } from '../profiles.js';
import { createTemplatedMessageOn } from '../templates/templates.js';
import { createWhatsappTemplatedMessageOn } from '../whatsapp/templates.js';
import { customerChannelsOn } from './channels.js';
import { matches, type ConditionContext } from './conditions.js';
import { defaultNext, readsChannels, type JourneyDefinition, type JourneyStep } from './definition.js';
import { enroll } from './enroll.js';
import { queueStepPush } from './pushJourney.js';
import { runSegmentSchedule } from '../segments/runs.js';
import { runDateSchedule } from './dateTrigger.js';
import { drain, TICK_CONCURRENCY, workInLanes, type Lane } from './tickLanes.js';

export { drawCohort } from './enroll.js';

/**
 * The journey executor (WP-16, ADR-012). The database is the truth; pg-boss only wakes the executor up.
 *
 *   trigger_outbox row (written with the event, WP-08)
 *     -> processTriggerOutbox: enroll the profile in every active journey the event starts, wake its running ones
 *   POST /v1/journeys/:key/trigger
 *     -> triggerApiJourney: enroll once per idempotency key
 *   a browser subscribes to push (PX-09)
 *     -> startPushJourneys (pushJourney.ts): enroll that browser, which is no customer
 *   a subscribed browser fills a cart and leaves (PX-10)
 *     -> followCart (cartJourney.ts): enroll it, start the clock again while it is still there, end it on an order
 *   someone sends the form of a pop-up (PX-11)
 *     -> startPopupJourneys (popupJourney.ts): enroll the customer that the answer belongs to
 *   due enrollment (next_run_at <= now)
 *     -> runEnrollment: exit check, then steps until one has to wait or the journey ends
 *
 * Enrolling (WP-17) applies the re-entry rule and draws the cohort once: treatment, or holdout (the definition's
 * holdout_percent, default 10). A message step creates the message in the same transaction as the step, with the
 * idempotency key journey:<enrollment>:<step>; a holdout enrollment records the step as held out and gets no message.
 * The message is then sent by the dispatcher, through the send gate, like any other message. A push step queues a push the
 * same way, for the push dispatcher.
 *
 * Every function here does its work in one tenant transaction and holds the row lock of what it works on
 * (FOR UPDATE SKIP LOCKED), so two workers never act on the same enrollment, and a crash rolls back to the last
 * committed state. Each step is recorded once in engage.enrollment_steps; a step that is recorded as done is never
 * run again, so a retry, a crash or a duplicate wake-up never repeats a step's effect.
 *
 * Time is passed in (`now`) so tests can drive the clock.
 */

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];

const KEY_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** Older events are stored but start nothing, so a backfill of history cannot enroll (and later message) everyone. */
export const MAX_TRIGGER_AGE_MS = 24 * 3600_000;
/** A run that fails unexpectedly is tried again this much later. */
export const RETRY_DELAY_MS = 5 * 60_000;
/** While a code list is empty, whoever waits for a code is tried again this often, for this long after they began to wait. */
export const CODE_RETRY_MS = 60 * 60_000;
export const CODE_GIVE_UP_MS = 7 * 24 * 60 * 60_000;
const MAX_EVENTS_SCANNED = 500;

export class JourneyTriggerError extends Error {
  constructor(message: string, public readonly code: 'not_found' | 'profile_not_found' | 'not_api_triggered' | 'key_reused') { super(message); }
}

const ACTIVE_VERSION = `v.activated_at IS NOT NULL AND v.deactivated_at IS NULL`;

// ---------------------------------------------------------------------------------------------------------------
// Event triggers
// ---------------------------------------------------------------------------------------------------------------

export type OutboxResult = { status: 'skipped' } | { status: 'done' | 'failed'; enrolled: number; woken: number };

export async function processTriggerOutbox(orgId: string, outboxId: string, now: Date = new Date()): Promise<OutboxResult> {
  return withEngageTenant(orgId, async (c) => {
    const o = await c.query<{ event_id: string; occurred_at: Date }>(
      `SELECT event_id, occurred_at FROM engage.trigger_outbox
        WHERE organization_id = $1 AND id = $2 AND status = 'pending' FOR UPDATE SKIP LOCKED`, [orgId, outboxId]);
    const item = o.rows[0];
    if (!item) return { status: 'skipped' };
    const finish = async (status: 'done' | 'failed', enrolled: number, woken: number): Promise<OutboxResult> => {
      await c.query(`UPDATE engage.trigger_outbox SET status = $3, processed_at = now() WHERE organization_id = $1 AND id = $2`, [orgId, outboxId, status]);
      return { status, enrolled, woken };
    };

    const ev = (await c.query<{ id: string; name: string; properties: Record<string, unknown>; occurred_at: Date; profile_id: string; attributes: Record<string, unknown>; erased_at: Date | null }>(
      `SELECT e.id, e.name, e.properties, e.occurred_at, e.profile_id, p.attributes, p.erased_at
         FROM engage.events e JOIN engage.profiles p ON p.organization_id = e.organization_id AND p.id = e.profile_id
        WHERE e.organization_id = $1 AND e.id = $2 AND e.occurred_at = $3`, [orgId, item.event_id, item.occurred_at])).rows[0];
    if (!ev) {
      logError('journey trigger: outbox row without its event', { organizationId: orgId, outboxId });
      return finish('failed', 0, 0);
    }
    if (ev.erased_at) return finish('done', 0, 0);

    let enrolled = 0;
    if (now.getTime() - ev.occurred_at.getTime() <= MAX_TRIGGER_AGE_MS) {
      const journeys = await c.query<{ journey_id: string; version_id: string; definition: JourneyDefinition }>(
        `SELECT j.id AS journey_id, v.id AS version_id, v.definition
           FROM engage.journeys j JOIN engage.journey_versions v ON v.organization_id = j.organization_id AND v.journey_id = j.id
          WHERE j.organization_id = $1 AND ${ACTIVE_VERSION}
            AND v.definition->'trigger'->>'type' = 'event' AND v.definition->'trigger'->>'event' = $2
          ORDER BY j.id`, [orgId, ev.name]);
      for (const j of journeys.rows) {
        const t = j.definition.trigger;
        if (t.type !== 'event' || t.event !== ev.name) continue;
        if (!matches(t.filter, { attributes: ev.attributes, event: ev.properties })) continue;
        const out = await enroll(c, orgId, {
          journeyId: j.journey_id, versionId: j.version_id, profileId: ev.profile_id, kind: 'event', key: `event:${ev.id}`,
          requestHash: null, payload: ev.properties, enteredAt: ev.occurred_at, definition: j.definition, now,
        });
        if ('id' in out) enrolled++;
      }
    }

    // Wake the profile's running enrollments: this event may end a wait or meet an exit condition. Locks are taken
    // in id order so two events for the same profile cannot deadlock.
    const woken = await c.query(
      `UPDATE engage.enrollments SET next_run_at = $3, updated_at = now()
        WHERE organization_id = $1 AND status = 'active' AND id IN (
          SELECT id FROM engage.enrollments WHERE organization_id = $1 AND profile_id = $2 AND status = 'active' AND next_run_at > $3
           ORDER BY id FOR UPDATE)`, [orgId, ev.profile_id, now]);
    return finish('done', enrolled, woken.rowCount ?? 0);
  });
}

/**
 * Closes, in one statement, the waiting events that concern no journey: no active journey starts with an event of that name,
 * and no journey the customer is in ends on one or waits for one. On a shop's website that is nearly every event (each
 * product looked at), and handling them one by one would hold up everybody's journeys. Returns the ids it closed; the others
 * go to processTriggerOutbox.
 */
export async function closeIdleTriggers(orgId: string, outboxIds: readonly string[]): Promise<Set<string>> {
  return withEngageTenant(orgId, async (c) => new Set((await c.query<{ id: string }>(
    // MATERIALIZED: found once. On a young database, without statistics, Postgres would look for them again for each event.
    `WITH idle AS MATERIALIZED (
        SELECT o.id FROM engage.trigger_outbox o
          JOIN engage.events e ON e.organization_id = o.organization_id AND e.id = o.event_id AND e.occurred_at = o.occurred_at
         WHERE o.organization_id = $1 AND o.id = ANY($2::bigint[]) AND o.status = 'pending'
           AND NOT EXISTS (SELECT 1 FROM engage.enrollments en JOIN engage.journey_versions v ON v.organization_id = en.organization_id AND v.id = en.journey_version_id
                            WHERE en.organization_id = $1 AND en.profile_id = e.profile_id AND en.status = 'active'
                              AND (v.definition->'exit_when' @> jsonb_build_array(jsonb_build_object('event', e.name))
                                OR v.definition->'steps' @> jsonb_build_array(jsonb_build_object('type', 'wait_until', 'event', e.name))))
           AND NOT EXISTS (SELECT 1 FROM engage.journey_versions v WHERE v.organization_id = $1 AND ${ACTIVE_VERSION}
                              AND v.definition->'trigger'->>'type' = 'event' AND v.definition->'trigger'->>'event' = e.name)
           FOR UPDATE OF o SKIP LOCKED)
      UPDATE engage.trigger_outbox SET status = 'done', processed_at = now()
       WHERE organization_id = $1 AND id IN (SELECT id FROM idle)
      RETURNING id`, [orgId, outboxIds])).rows.map((r) => String(r.id))));
}

// ---------------------------------------------------------------------------------------------------------------
// API triggers
// ---------------------------------------------------------------------------------------------------------------

export interface ApiTriggerInput { externalId: string; idempotencyKey: string; payload: Record<string, unknown>; createIfMissing?: boolean }
export type ApiTriggerResult =
  | { status: 'enrolled' | 'duplicate'; enrollmentId: string }
  | { status: 'not_enrolled'; reason: 'already_in_journey' | 're_entry_not_allowed' };

export const triggerRequestHash = (externalId: string, payload: Record<string, unknown>) =>
  createHash('sha256').update(canonical({ externalId, payload })).digest('hex');

/**
 * Starts an API-triggered journey for a profile. The idempotency key is unique per journey: the same request again
 * returns the same enrollment (duplicate), the same key with a different profile or payload is refused.
 */
export async function triggerApiJourney(orgId: string, journeyKey: string, input: ApiTriggerInput, now: Date = new Date()): Promise<ApiTriggerResult> {
  if (!KEY_RE.test(journeyKey)) throw new JourneyTriggerError('No active journey with this key', 'not_found');
  const hash = triggerRequestHash(input.externalId, input.payload);
  const triggerKey = `api:${input.idempotencyKey}`;
  return withEngageTenant(orgId, async (c) => {
    const previous = async (): Promise<ApiTriggerResult | null> => {
      const r = await c.query<{ id: string; request_hash: string | null }>(
        `SELECT e.id, e.request_hash FROM engage.enrollments e
           JOIN engage.journeys j ON j.organization_id = e.organization_id AND j.id = e.journey_id
          WHERE e.organization_id = $1 AND j.key = $2 AND e.trigger_key = $3`, [orgId, journeyKey, triggerKey]);
      const row = r.rows[0];
      if (!row) return null;
      if (row.request_hash !== hash) throw new JourneyTriggerError('This idempotency key was already used for a different request', 'key_reused');
      return { status: 'duplicate', enrollmentId: row.id };
    };
    // A retry gets the first answer, even if the journey was changed or stopped in between.
    const seen = await previous();
    if (seen) return seen;

    const j = (await c.query<{ journey_id: string; version_id: string; definition: JourneyDefinition }>(
      `SELECT j.id AS journey_id, v.id AS version_id, v.definition
         FROM engage.journeys j JOIN engage.journey_versions v ON v.organization_id = j.organization_id AND v.journey_id = j.id
        WHERE j.organization_id = $1 AND j.key = $2 AND ${ACTIVE_VERSION}`, [orgId, journeyKey])).rows[0];
    if (!j) throw new JourneyTriggerError('No active journey with this key', 'not_found');
    if (j.definition.trigger.type !== 'api') throw new JourneyTriggerError('This journey is not started through the API', 'not_api_triggered');

    const p = (await c.query<{ id: string; erased_at: Date | null }>(
      `SELECT id, erased_at FROM engage.profiles WHERE organization_id = $1 AND external_id = $2`, [orgId, input.externalId])).rows[0];
    let profileId = p && !p.erased_at ? p.id : null;
    if (!p && input.createIfMissing) profileId = (await upsertProfileOn(c, orgId, { externalId: input.externalId })).id;
    if (!profileId) throw new JourneyTriggerError('Unknown or erased profile', 'profile_not_found');

    const out = await enroll(c, orgId, {
      journeyId: j.journey_id, versionId: j.version_id, profileId, kind: 'api', key: triggerKey,
      requestHash: hash, payload: input.payload, enteredAt: now, definition: j.definition, now,
    });
    if ('id' in out) return { status: 'enrolled', enrollmentId: out.id };
    // Not inserted: either a concurrent request with the same key won (answer like a retry), or the profile is
    // already in this journey, or was and may not come back.
    return (await previous()) ?? { status: 'not_enrolled', reason: out.refused };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Running an enrollment
// ---------------------------------------------------------------------------------------------------------------

export type RunResult =
  | { status: 'skipped' }
  | { status: 'waiting'; step: string; until: Date; pushes?: number }
  | { status: 'completed' | 'exited' | 'failed'; reason: string; pushes?: number };

interface EnrollmentRow {
  id: string; journey_id: string; journey_version_id: string; trigger_kind: string; trigger_key: string;
  /** A customer, or a browser that subscribed to push. */
  profile_id: string | null; visitor_id: string | null;
  payload: Record<string, unknown>; entered_at: Date; current_step: string; cohort: 'treatment' | 'holdout'; is_bulk: boolean;
  definition: JourneyDefinition; attributes: Record<string, unknown> | null; erased_at: Date | null; journey_running: boolean;
}

interface StepRow { status: 'started' | 'done'; started_at: Date; wake_at: Date | null; next_step: string | null }

export async function runEnrollment(orgId: string, enrollmentId: string, now: Date = new Date()): Promise<RunResult> {
  return withEngageTenant(orgId, async (c) => {
    const e = (await c.query<EnrollmentRow>(
      `SELECT e.id, e.journey_id, e.journey_version_id, e.profile_id, e.visitor_id, e.trigger_kind, e.trigger_key, e.payload, e.entered_at, e.current_step, e.cohort, e.is_bulk,
              v.definition, p.attributes, p.erased_at,
              EXISTS (SELECT 1 FROM engage.journey_versions a WHERE a.organization_id = e.organization_id AND a.journey_id = e.journey_id
                         AND a.activated_at IS NOT NULL AND a.deactivated_at IS NULL) AS journey_running
         FROM engage.enrollments e
         JOIN engage.journey_versions v ON v.organization_id = e.organization_id AND v.id = e.journey_version_id
         LEFT JOIN engage.profiles p ON p.organization_id = e.organization_id AND p.id = e.profile_id
        WHERE e.organization_id = $1 AND e.id = $2 AND e.status = 'active'
        FOR UPDATE OF e SKIP LOCKED`, [orgId, enrollmentId])).rows[0];
    if (!e) return { status: 'skipped' };

    const def = e.definition;
    // The event that started the enrollment never counts as a later event (an exit or a wait on the same name).
    const triggerEventId = e.trigger_kind === 'event' ? e.trigger_key.slice('event:'.length) : null;
    const base: ConditionContext = { attributes: e.attributes ?? {}, payload: e.payload ?? {} };
    let current: string | null = e.current_step;
    let last = e.current_step;
    let pushes = 0;
    const pushed = () => (pushes ? { pushes } : {});

    const end = async (status: 'completed' | 'exited' | 'failed', reason: string): Promise<RunResult> => {
      await c.query(
        `UPDATE engage.enrollments SET status = $3, end_reason = $4, ended_at = $5, current_step = $6, updated_at = now()
          WHERE organization_id = $1 AND id = $2`, [orgId, e.id, status, reason, now, last]);
      return { status, reason, ...pushed() };
    };
    const wait = async (step: string, until: Date): Promise<RunResult> => {
      await c.query(
        `UPDATE engage.enrollments SET current_step = $3, next_run_at = $4, updated_at = now() WHERE organization_id = $1 AND id = $2`,
        [orgId, e.id, step, until]);
      return { status: 'waiting', step, until, ...pushed() };
    };
    const eventsSince = (names: string[], from: Date, to: Date | null) => c.query<{ name: string; properties: Record<string, unknown> }>(
      `SELECT name, properties FROM engage.events
        WHERE organization_id = $1 AND profile_id = $2 AND name = ANY($3::text[]) AND occurred_at >= $4
          AND ($5::timestamptz IS NULL OR occurred_at <= $5) AND ($6::uuid IS NULL OR id <> $6::uuid)
        ORDER BY occurred_at LIMIT ${MAX_EVENTS_SCANNED}`, [orgId, e.profile_id, names, from, to, triggerEventId]).then((r) => r.rows);

    if (e.erased_at) return end('exited', 'profile_erased');
    // Activating a newer version leaves running enrollments on theirs; stopping the journey stops them.
    if (!e.journey_running) return end('exited', 'journey_stopped');

    // Exit conditions first, on every run, before any step: an order that arrives (even out of order, with an
    // earlier timestamp than other events) ends the enrollment before anything else happens.
    const exitWhen = def.exit_when ?? [];
    if (exitWhen.length) {
      const evs = await eventsSince([...new Set(exitWhen.map((x) => x.event))], e.entered_at, null);
      const hit = evs.some((ev) => exitWhen.some((x) => x.event === ev.name && matches(x.filter, { ...base, event: ev.properties })));
      if (hit) return end('exited', 'exit_event');
    }

    const index = new Map(def.steps.map((s, i) => [s.id, i]));
    // The definition is acyclic, so a run visits each step at most once; the bound is a second line of defence.
    for (let visited = 0; visited <= def.steps.length; visited++) {
      if (current === null) return end('completed', 'end');
      last = current;
      const i = index.get(current);
      if (i === undefined) return end('failed', 'unknown_step');
      const step = def.steps[i]!;

      let s = (await c.query<StepRow>(
        `SELECT status, started_at, wake_at, next_step FROM engage.enrollment_steps
          WHERE organization_id = $1 AND enrollment_id = $2 AND step_id = $3`, [orgId, e.id, step.id])).rows[0];
      if (s?.status === 'done') { current = s.next_step; continue; }

      if (!s) {
        // The first step counts from when the trigger happened (a one-hour delay after a cart event means one hour
        // after the cart changed); later steps count from when the previous one finished. A cart_left journey has already waited.
        const startedAt = i === 0 && e.trigger_kind !== 'cart_left' ? new Date(Math.min(e.entered_at.getTime(), now.getTime())) : now;
        const minutes = step.type === 'delay' ? step.minutes : step.type === 'wait_until' ? step.timeout_minutes : null;
        const list = step.type === 'wait_code_end' && e.cohort === 'treatment' ? await currentCodeList(c, orgId, e) : null;
        const wakeAt = step.type === 'wait_code_end' ? list && await beforeCodeEndsOn(c, orgId, list, e.profile_id!, step.days_before, step.at_local_time)
          : minutes === null ? null : new Date(startedAt.getTime() + minutes * 60_000);
        s = (await c.query<StepRow>(
          `INSERT INTO engage.enrollment_steps (organization_id, enrollment_id, step_id, step_type, started_at, wake_at)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING status, started_at, wake_at, next_step`,
          [orgId, e.id, step.id, step.type, startedAt, wakeAt])).rows[0]!;
      }
      const done = async (outcome: string, next: string | null, messageId: string | null = null) => {
        await c.query(
          `UPDATE engage.enrollment_steps SET status = 'done', outcome = $4, next_step = $5, done_at = $6, message_id = $7
            WHERE organization_id = $1 AND enrollment_id = $2 AND step_id = $3`, [orgId, e.id, step.id, outcome, next, now, messageId]);
        current = next;
      };

      if (step.type === 'exit') {
        await done('exit', null);
        return end('completed', 'exit_step');
      }
      if (step.type === 'branch') {
        // Branches are tried in order on the profile's attributes and the enrollment's payload, and, when a condition asks, the
        // customer's channels as they are now (WP-40b); the first match wins.
        if (step.branches.some((b) => readsChannels(b.when))) Object.assign(base, await customerChannelsOn(c, orgId, e.profile_id!)); // validateDefinition: a browser's journey has no branches
        const hit = step.branches.find((b) => matches(b.when, base));
        await done(hit ? 'matched' : 'otherwise', hit ? hit.next : step.otherwise);
        continue;
      }
      if (step.type === 'message') {
        // Holdout: the step runs (and is recorded) but no message is created, so the uplift can be measured.
        if (e.cohort === 'holdout') {
          await done('held_out', defaultNext(def.steps, i));
          continue;
        }
        const msg = await createStepMessage(c, orgId, e, step);
        if ('failed' in msg) return end('failed', msg.failed);
        await done('queued', defaultNext(def.steps, i), msg.messageId);
        continue;
      }
      if (step.type === 'push') {
        const outcome = await queueStepPush(c, orgId, { versionId: e.journey_version_id, visitorId: e.visitor_id! }, step);
        if (outcome === 'queued') pushes += 1;
        await done(outcome, defaultNext(def.steps, i));
        continue;
      }
      if (step.type === 'delay') {
        if (now < s.wake_at!) return wait(step.id, s.wake_at!);
        await done('elapsed', defaultNext(def.steps, i));
        continue;
      }
      if (step.type === 'code') {
        if (e.cohort === 'holdout') { await done('held_out', defaultNext(def.steps, i)); continue; }
        const given = await giveCodeOn(c, orgId, step.list, e.profile_id!, now);
        if (given === 'none_left') {
          // The shop can still add codes: whoever was promised one gets it then.
          if (now.getTime() - s.started_at.getTime() < CODE_GIVE_UP_MS) return wait(step.id, new Date(now.getTime() + CODE_RETRY_MS));
          await done('none_left', null);
          return end('failed', 'no_codes_left');
        }
        await done(given, given === 'ended' ? null : defaultNext(def.steps, i));
        if (given === 'ended') return end('exited', 'code_ended');
        continue;
      }
      if (step.type === 'wait_code_end') {
        if (e.cohort === 'holdout') { await done('held_out', defaultNext(def.steps, i)); continue; }
        if (!s.wake_at || s.wake_at <= s.started_at) {
          await done('too_late', null);
          return end('exited', 'too_late_for_reminder');
        }
        if (now < s.wake_at) return wait(step.id, s.wake_at);
        await done('elapsed', defaultNext(def.steps, i));
        continue;
      }
      // wait_until: an event that happened between the start of the step and its deadline continues the journey.
      const evs = await eventsSince([step.event], s.started_at, s.wake_at);
      if (evs.some((ev) => matches(step.filter, { ...base, event: ev.properties }))) {
        await done('matched', defaultNext(def.steps, i));
        continue;
      }
      if (now < s.wake_at!) return wait(step.id, s.wake_at!);
      if (step.on_timeout === 'exit') {
        await done('timed_out', null);
        return end('exited', 'wait_timeout');
      }
      await done('timed_out', defaultNext(def.steps, i));
    }
    return end('failed', 'step_limit');
  });
}

type MessageStep = Extract<JourneyStep, { type: 'message' }>;

/** The list of the last code step that this enrollment went through. */
async function currentCodeList(c: Tx, orgId: string, e: EnrollmentRow): Promise<string | null> {
  if (!e.definition.steps.some((s) => s.type === 'code')) return null;
  const stepId = (await c.query<{ step_id: string }>(
    `SELECT step_id FROM engage.enrollment_steps WHERE organization_id = $1 AND enrollment_id = $2 AND step_type = 'code' AND status = 'done' AND outcome IN ('given', 'already_given')
      ORDER BY id DESC LIMIT 1`, [orgId, e.id])).rows[0]?.step_id;
  const step = e.definition.steps.find((s) => s.id === stepId);
  return step?.type === 'code' ? step.list : null;
}

/**
 * Creates the message of a message step, in the run's transaction. The idempotency key is the enrollment and the step,
 * so even a step whose recording was lost could not create a second message. The account is the tenant's one active
 * email account; with none, or more than one, the enrollment fails rather than guess.
 */
async function createStepMessage(c: Tx, orgId: string, e: EnrollmentRow, step: MessageStep): Promise<{ messageId: string } | { failed: string }> {
  const channel = step.channel;
  const t = (await c.query<{ id: string }>(`SELECT id FROM engage.templates WHERE organization_id = $1 AND key = $2 AND channel = $3`, [orgId, step.template, channel])).rows[0];
  if (!t) return { failed: 'template_missing' };
  const accounts = (await c.query<{ id: string }>(
    `SELECT id FROM engage.channel_accounts WHERE organization_id = $1 AND channel = $2 AND status = 'active' ORDER BY created_at LIMIT 2`, [orgId, channel])).rows;
  if (accounts.length === 0) return { failed: `no_${channel}_account` };
  if (accounts.length > 1) return { failed: `${channel}_account_ambiguous` };
  const list = await currentCodeList(c, orgId, e);
  const payload = list ? { ...e.payload, ...await codePayloadOn(c, orgId, list, e.profile_id!) } : e.payload;
  const input = {
    profileId: e.profile_id!, templateId: t.id, version: step.template_version, purpose: step.purpose,
    channelAccountId: accounts[0]!.id, idempotencyKey: `journey:${e.id}:${step.id}`, payload, bulk: e.is_bulk,
  };
  const { message } = channel === 'whatsapp' ? await createWhatsappTemplatedMessageOn(c, orgId, input) : await createTemplatedMessageOn(c, orgId, input);
  return { messageId: message.id };
}

// ---------------------------------------------------------------------------------------------------------------
// The tick: find work across tenants (ids only), do each piece in its tenant
// ---------------------------------------------------------------------------------------------------------------

export interface TickSummary { triggers: number; enrolled: number; runs: number; pushes: number; segmentRuns: number; dateRuns: number; errors: number }
export interface TickOptions {
  now?: () => Date; batch?: number; budgetMs?: number;
  /** Pieces of work at once, so also database connections. */
  concurrency?: number;
  /** Only these tenants (tests and tools on their own tenants). The scheduled tick passes nothing: every tenant. */
  onlyOrganizations?: string[];
}

async function deferEnrollment(orgId: string, id: string, until: Date): Promise<void> {
  await withEngageTenant(orgId, (c) => c.query(
    `UPDATE engage.enrollments SET next_run_at = $3, updated_at = now() WHERE organization_id = $1 AND id = $2 AND status = 'active'`,
    [orgId, id, until])).catch(() => undefined);
}

/** How many new events of a shop are looked at together; those that concern no journey are closed in one statement. */
const EVENTS_AT_ONCE = 200;
/** How long a work list is asked for: the most shops that one look can find. */
const SHOPS_LISTED = 200;
/** How many customers of a shop are taken at a time: the most that a new cart reminder can be behind in its own shop. */
const CUSTOMERS_AT_ONCE = 25;

/**
 * One tick for every shop (WP-45, ADR-052): several customers at once, and the shops take turns (tickLanes.ts). Within a shop,
 * what a single customer waits for goes before a campaign to many. It ends when nothing is due, when the time is up, or when
 * the server shuts down (stopDispatching); what has begun is finished.
 */
export async function runJourneyTick(opts: TickOptions = {}): Promise<TickSummary> {
  const clock = opts.now ?? (() => new Date());
  const batch = opts.batch ?? EVENTS_AT_ONCE;
  const concurrency = opts.concurrency ?? TICK_CONCURRENCY;
  const only = opts.onlyOrganizations ?? null;
  const stopAt = Date.now() + (opts.budgetMs ?? 45_000);
  const stopped = () => dispatchingStopped() || Date.now() >= stopAt;
  const summary: TickSummary = { triggers: 0, enrolled: 0, runs: 0, pushes: 0, segmentRuns: 0, dateRuns: 0, errors: 0 };
  const failed = (what: string, fields: Record<string, unknown>, err: unknown): void => {
    summary.errors++;
    logError(what, { ...fields, ...errorFields(err) });
  };
  /** The shops in one of the work lists. The lists take turns between shops, so every shop is near the top. */
  const shopsIn = async (text: string, params: unknown[]) => (await withEngageScheduler((c) => c.query<{ organization_id: string }>(
    `SELECT DISTINCT organization_id FROM ${text}`, params))).rows.map((r) => r.organization_id);

  /** Events of one customer are handled one after the other, as they came in; those of different customers side by side. */
  const handleEvents = async (lane: Lane): Promise<void> => {
    const orgId = lane.shop;
    for (let more = true; more && !stopped();) {
      const work = await lane.turn(() => withEngageTenant(orgId, async (c) => (await c.query<{ id: string; profile_id: string | null }>(
        `SELECT o.id, e.profile_id FROM engage.trigger_outbox o
           LEFT JOIN engage.events e ON e.organization_id = o.organization_id AND e.id = o.event_id AND e.occurred_at = o.occurred_at
          WHERE o.organization_id = $1 AND o.status = 'pending' AND o.id <> ALL ($2::bigint[]) ORDER BY o.id LIMIT $3`, [orgId, [...lane.tried], batch])).rows));
      if (!work.length) return;
      more = work.length === batch;
      let idle = new Set<string>();
      try {
        idle = await lane.turn(() => closeIdleTriggers(orgId, work.map((w) => String(w.id))));
      } catch (err) { failed('closing idle triggers failed', { organizationId: orgId }, err); }
      if (idle.size) { summary.triggers += idle.size; lane.did(); }
      const customers = new Map<string, string[]>();
      for (const w of work) {
        const id = String(w.id);
        if (idle.has(id)) continue;
        const who = w.profile_id ?? `event ${id}`;
        customers.set(who, [...customers.get(who) ?? [], id]);
      }
      await inParallel([...customers.values()], concurrency, async (ids) => {
        for (const id of ids) {
          await lane.turn(async () => {
            if (stopped()) return;
            try {
              const r = await processTriggerOutbox(orgId, id, clock());
              if (r.status === 'skipped') { lane.tried.add(id); return; }
              summary.triggers++; summary.enrolled += r.enrolled; lane.did();
            } catch (err) {
              lane.tried.add(id);
              failed('journey trigger failed', { organizationId: orgId, outboxId: id }, err);
            }
          });
        }
      });
    }
  };

  const runCustomers = (lane: Lane): Promise<void> => drain(lane, {
    concurrency, stopped,
    take: (except) => withEngageTenant(lane.shop, async (c) => (await c.query<{ id: string }>(
      `SELECT e.id FROM (VALUES (false), (true)) AS b(bulk) CROSS JOIN LATERAL (
         SELECT id, next_run_at FROM engage.enrollments
          WHERE organization_id = $1 AND status = 'active' AND is_bulk = b.bulk AND next_run_at <= $2 AND id <> ALL ($3::uuid[])
          ORDER BY next_run_at LIMIT $4) e
        ORDER BY b.bulk, e.next_run_at LIMIT $4`, [lane.shop, clock(), except, Math.min(batch, CUSTOMERS_AT_ONCE)])).rows.map((r) => r.id)),
    one: async (id) => {
      const w = { organization_id: lane.shop, enrollment_id: id };
      try {
        const r = await runEnrollment(w.organization_id, w.enrollment_id, clock());
        if (r.status === 'skipped') { lane.tried.add(id); return; }
        summary.runs++; summary.pushes += r.pushes ?? 0; lane.did();
      } catch (err) {
        lane.tried.add(id);
        failed('journey run failed', { organizationId: w.organization_id, enrollmentId: w.enrollment_id }, err);
        await deferEnrollment(w.organization_id, w.enrollment_id, new Date(clock().getTime() + RETRY_DELAY_MS));
      }
    },
  });

  // Scheduled segments and date-attribute runs (WP-25): looked at once, at the start. A large audience is enrolled chunk by
  // chunk, one turn each; when the time is up the next tick goes on where this one stopped.
  type Schedule = { kind: 'segment' | 'date'; journeyId: string };
  let schedules: Map<string, Schedule[]> | null = null;
  const scheduledShops = async (): Promise<string[]> => {
    if (schedules) return [];
    schedules = new Map();
    for (const kind of ['segment', 'date'] as const) {
      const rows = (await withEngageScheduler((c) => c.query<{ organization_id: string; journey_id: string }>(
        `SELECT organization_id, journey_id FROM engage.due_${kind}_work($1::uuid[])`, [only]))).rows;
      for (const w of rows) schedules.set(w.organization_id, [...schedules.get(w.organization_id) ?? [], { kind, journeyId: w.journey_id }]);
    }
    return [...schedules.keys()];
  };
  const runSchedules = async (lane: Lane): Promise<void> => {
    for (const { kind, journeyId } of schedules?.get(lane.shop) ?? []) {
      if (stopped()) return;
      try {
        const how = { turn: lane.turn, stopped };
        const r = kind === 'segment' ? await runSegmentSchedule(lane.shop, journeyId, clock(), how) : await runDateSchedule(lane.shop, journeyId, clock(), how);
        if (r.status !== 'done' && r.status !== 'failed') continue;
        if (kind === 'segment') summary.segmentRuns++; else summary.dateRuns++;
        summary.enrolled += r.enrolled; lane.did();
      } catch (err) { failed(`${kind} run failed`, { organizationId: lane.shop, journeyId }, err); }
    }
  };

  // Campaigns that were started (WP-44): the audience is read and enrolled here, a chunk a turn.
  const runCampaigns = (lane: Lane): Promise<void> => enrollQueuedCampaigns(lane.shop, lane.tried, {
    turn: lane.turn, stopped, now: clock, onStep: () => lane.did(),
    failed: (campaignId, err) => failed('campaign enrollment failed', { organizationId: lane.shop, campaignId }, err),
  });

  await workInLanes([
    { name: 'campaigns', shops: () => shopsIn('engage.due_campaign_work($1::uuid[])', [only]), work: runCampaigns },
    { name: 'events', shops: () => shopsIn('engage.pending_trigger_work($1, $2::uuid[])', [SHOPS_LISTED, only]), work: handleEvents },
    { name: 'schedules', shops: scheduledShops, work: runSchedules },
    { name: 'customers', shops: () => shopsIn('engage.due_enrollment_work($1, $2, $3::uuid[])', [SHOPS_LISTED, clock(), only]), work: runCustomers },
  ], { concurrency, stopped, failed: (kind, shop, err) => failed('journey tick: work broke off', { kind, organizationId: shop }, err) });
  return summary;
}

/** Runs fn over items with at most `concurrency` at a time. */
async function inParallel<T>(items: readonly T[], concurrency: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => { while (next < items.length) await fn(items[next++]!); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, worker));
}

export interface TenantTickSummary { triggers: number; enrolled: number; runs: number; segmentRuns: number; dateRuns: number }

/**
 * One tick for ONE tenant, inside its own tenant context (no work lists across tenants), for tools that drive a
 * tenant's journeys on their own clock: the cart simulator (WP-18), demos. Errors are thrown, not deferred, so a tool
 * sees them. The scheduled tick (runJourneyTick) is unchanged: the clock passed here never touches other tenants.
 */
export async function runTenantTick(orgId: string, now: Date, opts: { concurrency?: number } = {}): Promise<TenantTickSummary> {
  const concurrency = opts.concurrency ?? 4;
  const summary: TenantTickSummary = { triggers: 0, enrolled: 0, runs: 0, segmentRuns: 0, dateRuns: 0 };
  for (const id of await queuedCampaigns(orgId)) await runCampaignEnrollment(orgId, id, { now: () => now });
  for (let round = 0; round < 1000; round++) {
    const ids = (await withEngageTenant(orgId, (c) => c.query<{ id: string }>(
      `SELECT id FROM engage.trigger_outbox WHERE organization_id = $1 AND status = 'pending' ORDER BY id LIMIT 500`, [orgId]))).rows.map((r) => String(r.id));
    if (!ids.length) break;
    let progressed = 0;
    await inParallel(ids, concurrency, async (id) => {
      const r = await processTriggerOutbox(orgId, id, now);
      if (r.status !== 'skipped') { progressed++; summary.triggers++; summary.enrolled += r.enrolled; }
    });
    if (!progressed) break;
  }
  const journeys = (await withEngageTenant(orgId, (c) => c.query<{ journey_id: string }>(
    `SELECT journey_id FROM engage.journey_versions WHERE organization_id = $1 AND activated_at IS NOT NULL AND deactivated_at IS NULL
        AND definition->'trigger'->>'type' = 'segment'`, [orgId]))).rows;
  for (const j of journeys) {
    const r = await runSegmentSchedule(orgId, j.journey_id, now);
    if (r.status === 'done' || r.status === 'failed') { summary.segmentRuns++; summary.enrolled += r.enrolled; }
  }
  const dateJourneys = (await withEngageTenant(orgId, (c) => c.query<{ journey_id: string }>(
    `SELECT journey_id FROM engage.journey_versions WHERE organization_id = $1 AND activated_at IS NOT NULL AND deactivated_at IS NULL
        AND definition->'trigger'->>'type' = 'date_attribute'`, [orgId]))).rows;
  for (const j of dateJourneys) {
    const r = await runDateSchedule(orgId, j.journey_id, now);
    if (r.status === 'done' || r.status === 'failed') { summary.dateRuns++; summary.enrolled += r.enrolled; }
  }
  for (let round = 0; round < 1000; round++) {
    const ids = (await withEngageTenant(orgId, (c) => c.query<{ id: string }>(
      `SELECT id FROM engage.enrollments WHERE organization_id = $1 AND status = 'active' AND next_run_at <= $2 ORDER BY next_run_at LIMIT 500`,
      [orgId, now]))).rows.map((r) => r.id);
    if (!ids.length) break;
    let progressed = 0;
    await inParallel(ids, concurrency, async (id) => {
      if ((await runEnrollment(orgId, id, now)).status !== 'skipped') { progressed++; summary.runs++; }
    });
    if (!progressed) break;
  }
  return summary;
}
