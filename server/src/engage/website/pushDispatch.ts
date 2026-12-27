import { setImmediate as nextTurn } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import * as webpush from 'web-push';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import type { PushSubscriptionSecrets } from '../crypto.js';
import { errorFields, logError, logInfo } from '../log.js';
import { JOB_NAMES, registerJobHandler, scheduleJob } from '../../services/jobQueue.js';
import { currentSendMode } from '../messaging/gate.js';
import { dispatchingStopped, FairPermits } from '../messaging/dispatcher.js';
import { tracked } from '../ops/errors.js';
import { decidePushTests } from './pushAbTest.js';
import { issueClickToken } from './pushClickToken.js';
import { recordResults, SEND_LIFETIME_HOURS, takeHandful, type Handful, type ReadySend, type SendResult } from './pushHandful.js';
import { deferQuietSends, QUIET_BATCH } from './pushLimits.js';
import { vapidSubject } from './pushVapid.js';

/**
 * Sends the push campaigns (Phase 7c; pace and fair share: ADR-047, the same idea as messaging/dispatcher.ts). A campaign's
 * rows in engage.website_push_sends (pushCampaigns.ts) are this job's whole input.
 *
 *   time      every minute it works until nothing is due or 50 seconds are over, not on a fixed number of sends.
 *   handfuls  a few sends of one campaign are judged and taken in one short transaction, handed over side by side with no
 *             transaction open, and recorded (pushHandful.ts). So every rule is asked right before the hand-over, and a
 *             slow push service holds no database connection.
 *   permits   at most HANDFULS at once. A free one goes to the shop that has the fewest, so a shop with one notification
 *             waits for one handful, never for another shop's campaign.
 *   start     a campaign starts with one send and doubles with every handful the push service takes. So a switch turned
 *             off at the start, a wrong key or a push service in trouble meets one visitor, not a hundred. "Too fast"
 *             starts again at one, and after MAX_TROUBLE sends in a row that failed the campaign waits for the next run.
 *
 * Send switches (ADR-004, `webPushHold` in messaging/gate.ts): campaigns go out only with SEND_MODE=live and the tenant's
 * send_enabled on. Otherwise nothing is taken and the sends stay `queued`. SEND_MODE is read before every network call, the
 * rest before every handful, as are pausing, cancelling and the website's own state (pushHold.ts): what is already being
 * handed over, at most HANDFULS x HANDFUL, still leaves. As with a held message, a send more than 24 hours overdue when
 * sending resumes is closed as `expired` rather than delivered late.
 *
 * Click tracking (Phase 7.1): each payload carries a clickToken (pushClickToken.ts) and the absolute URL of the public click
 * endpoint (pushClick.ts), read from ENGAGE_WEBSITE_PUBLIC_API_ORIGIN. Unset, the send goes out without them. `receipts`
 * tells the worker that this server also takes "received" and "closed" (ADR-040); without it the worker stays quiet: a
 * server from before it would count them as clicks.
 */

const HANDFUL = 25;
const HANDFULS = 4;
/** Database connections it uses at a time, of the pool's ten. The message dispatcher takes up to six. */
const CONNECTIONS = 2;
/** Just under the minute between two scheduled runs. */
const BUDGET_MS = 50_000;
/** How often a running job looks for campaigns that have something new to send. */
const LOOK_AGAIN_MS = 1000;
/** An answer is written down at the latest this long after it came, however long the others of the handful take. */
const RECORD_MS = 500;
const MAX_TROUBLE = 10;
/** How soon to look again at sends that wait for another campaign, and how often in vain before the next run gets them. */
const WAIT_MS = 200;
const WAIT_LOOKS = 5;
const PUSH_TTL_SECONDS = 4 * 24 * 60 * 60; // 4 days: long enough to matter, short enough not to surprise someone days later

export interface DispatchStats {
  organizations: number;
  accepted: number;
  failed: number;
}

export interface PushDispatchOptions {
  budgetMs?: number;
  /** Narrows a run to some shops (tests running in parallel); the database does the narrowing. */
  onlyOrganizations?: string[];
}

/** A push service that never answers must not hold up every other website's notifications. Tried again like any other
 * network error. */
const PUSH_TIMEOUT_MS = 10_000;

export type SendOutcome =
  | { kind: 'accepted'; statusCode: number }
  | { kind: 'retry'; code: string; retryAfterMs: number | null }
  | { kind: 'failed'; code: string; invalidateSubscription: boolean };

/** The actual network call, swappable in tests the same way eventsRollupDeps/engage's other job
 * dependencies already are — nothing here should ever make a real HTTPS call in CI. Exported so the
 * test-send feature (pushTestSend.ts) sends through the exact same path, never a second implementation. */
export const pushDispatchDeps = {
  sendWebPush: (subscription: webpush.PushSubscription, payload: string, options: webpush.RequestOptions) =>
    webpush.sendNotification(subscription, payload, options),
};

/** The public click endpoint's absolute URL, or null when this deployment hasn't configured one — a send
 * still goes out either way; it just carries no clickToken, so a click on it is simply never recorded. */
export function websitePushClickEndpoint(env: NodeJS.ProcessEnv = process.env): string | null {
  const origin = env.ENGAGE_WEBSITE_PUBLIC_API_ORIGIN?.trim();
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return new URL('/api/engage/website/v1/push/click', url).toString();
  } catch {
    return null;
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });

interface Lane {
  org: string; campaign: string;
  /** Sends in the next handful. */
  size: number;
  /** How often the push service said "too fast" in this run. */
  slowed: number;
  /** Sends in a row that the push service did not take. */
  trouble: number;
  /** Waiting for another campaign that is on its way to the same visitor (pushHandful.ts). */
  waiting: Set<string>;
  quietMoved: boolean;
  /** Nothing more in this run: held, or the push service is in trouble. */
  over: boolean;
  restUntil: number;
}
interface Run { permits: FairPermits; connections: FairPermits; stopped: () => boolean; stats: DispatchStats; served: Set<string> }

/** The network call for one send. Null: not made, because SEND_MODE changed a moment ago. */
async function handOver(orgId: string, handful: Handful, send: ReadySend): Promise<SendResult> {
  if (currentSendMode() !== 'live') return { send, outcome: null };
  const { content } = handful;
  const clickEndpoint = websitePushClickEndpoint();
  const payload = JSON.stringify({
    title: send.title,
    body: send.body ?? undefined,
    icon: content.icon_url ?? undefined,
    image: content.image_url ?? undefined,
    url: content.destination_url ?? undefined,
    actions: content.actions.length > 0 ? content.actions : undefined,
    clickEndpoint: clickEndpoint ?? undefined,
    clickToken: clickEndpoint ? issueClickToken(send.id, orgId) : undefined,
    receipts: clickEndpoint ? true : undefined,
  });
  return { send, outcome: await sendOne(send.secrets, payload, handful.keys!) };
}

/** False: nothing more of this campaign is due, or it may not go on. */
async function runHandful(run: Run, lane: Lane): Promise<boolean> {
  const { stats } = run;
  const asked = lane.size;
  const slowed = lane.slowed;
  const handful = await run.connections.run(lane.org, () => withEngageTenant(lane.org, (c) => takeHandful(c, lane.org, lane.campaign, asked, [...lane.waiting])));
  if (!handful) { lane.over = true; return false; }
  stats.failed += handful.closed;
  if (handful.closed + handful.ready.length > 0) run.served.add(lane.org);
  for (const id of handful.waiting) lane.waiting.add(id);

  const stop = (what: string, err: unknown): void => {
    lane.over = true;
    logError(what, { organizationId: lane.org, campaignId: lane.campaign, ...errorFields(err) });
  };
  const answered: SendResult[] = [];
  const calls = (async () => {
    const open: Promise<void>[] = [];
    for (const send of handful.ready) {
      open.push(handOver(lane.org, handful, send).catch((err: unknown) => { stop('website push: send failed', err); return { send, outcome: null }; })
        .then((r) => {
          answered.push(r);
          // Heard at once, not when the handful is written down: until then the others would go on at full pace.
          if (r.outcome?.kind === 'retry' && r.outcome.code === 'rate_limited') { lane.slowed += 1; lane.size = 1; }
        }));
      await nextTurn(); // encrypting is work for the processor: requests to the server get their turn in between
    }
    await Promise.all(open);
  })();
  let done = handful.ready.length === 0;
  void calls.then(() => { done = true; });
  while (!done || answered.length > 0) {
    await Promise.race([calls, sleep(RECORD_MS)]);
    const results = answered.splice(0);
    if (results.length === 0) continue;
    for (const { outcome } of results) {
      if (!outcome) continue;
      if (outcome.kind === 'accepted') stats.accepted += 1; else if (outcome.kind === 'failed') stats.failed += 1;
      const taken = outcome.kind === 'accepted' || (outcome.kind === 'failed' && outcome.invalidateSubscription);
      lane.trouble = taken ? 0 : lane.trouble + 1;
    }
    await run.connections.run(lane.org, () => recordResults(lane.org, lane.campaign, handful, results))
      .catch((err: unknown) => stop('website push: results not recorded', err)); // the others are still on their way
  }
  if (handful.quiet > 0 && !lane.quietMoved) { // night has begun for some: move the rest of them in one go, now that nobody waits for it
    lane.quietMoved = true;
    while (await run.connections.run(lane.org, () => withEngageTenant(lane.org, (c) => deferQuietSends(c, lane.org, [handful.installationId], SEND_LIFETIME_HOURS))) === QUIET_BATCH);
  }
  if (lane.trouble >= MAX_TROUBLE) lane.over = true;
  // Not after a "too fast" since it began: the handfuls beside the one that heard it would speed up again at once.
  if (lane.trouble === 0 && lane.slowed === slowed) lane.size = Math.min(HANDFUL, lane.size * 2);
  return !lane.over && handful.found === asked;
}

/** Hands over one campaign's sends, handful after handful, until nothing of it is due, it may not go on, or the run ends. */
async function runDue(run: Run, lane: Lane): Promise<void> {
  const going = new Set<Promise<void>>();
  let more = true;
  while (more && !run.stopped()) {
    await run.permits.acquire(lane.org);
    if (!more || run.stopped()) { run.permits.release(lane.org); break; }
    const one: Promise<void> = runHandful(run, lane)
      .then((again) => { if (!again) more = false; }, (err: unknown) => {
        more = false;
        lane.over = true;
        run.stats.failed += 1;
        logError('website push dispatch: campaign stopped for this run', { organizationId: lane.org, campaignId: lane.campaign, ...errorFields(err) });
      })
      .finally(() => { run.permits.release(lane.org); going.delete(one); });
    going.add(one);
    if (lane.size < HANDFUL) await one;
  }
  await Promise.all(going);
}

/** The whole campaign, also what waited for another campaign on its way to the same visitor: that is decided in a moment. */
async function runLane(run: Run, lane: Lane): Promise<void> {
  let left = Infinity;
  for (let fruitless = 0; fruitless < WAIT_LOOKS;) {
    await runDue(run, lane);
    if (lane.over || run.stopped() || lane.waiting.size === 0) break;
    fruitless = lane.waiting.size < left ? 0 : fruitless + 1;
    left = lane.waiting.size;
    await sleep(WAIT_MS);
    lane.waiting.clear();
  }
  lane.restUntil = performance.now() + LOOK_AGAIN_MS;
}

/** Sends what is due, for every shop, until nothing is due or the time is up. Without SEND_MODE=live it reads nothing. */
export async function runPushDispatch(opts: PushDispatchOptions = {}): Promise<DispatchStats> {
  const until = performance.now() + (opts.budgetMs ?? BUDGET_MS);
  const run: Run = {
    permits: new FairPermits(HANDFULS), connections: new FairPermits(CONNECTIONS),
    stopped: () => dispatchingStopped() || currentSendMode() !== 'live' || performance.now() >= until,
    stats: { organizations: 0, accepted: 0, failed: 0 }, served: new Set(),
  };
  const lanes = new Map<string, Lane>();
  const working = new Map<string, Promise<void>>();
  // Before the sends are looked for, so that what waited for a test's result leaves in this run.
  if (!run.stopped()) await decidePushTests(opts.onlyOrganizations);
  try {
    while (!run.stopped()) {
      const due = (await run.connections.run('', () => withEngageScheduler((c) => c.query<{ organization_id: string; campaign_id: string }>(
        'SELECT organization_id, campaign_id FROM engage.due_push_lanes($1::uuid[])', [opts.onlyOrganizations ?? null])))).rows;
      for (const { organization_id: org, campaign_id: campaign } of due) {
        const lane = lanes.get(campaign) ?? { org, campaign, size: 1, slowed: 0, trouble: 0, waiting: new Set<string>(), quietMoved: false, over: false, restUntil: 0 };
        lanes.set(campaign, lane);
        if (lane.over || working.has(campaign) || performance.now() < lane.restUntil) continue;
        working.set(campaign, runLane(run, lane).finally(() => { working.delete(campaign); }));
      }
      if (working.size === 0) break;
      await Promise.race([Promise.all(working.values()), sleep(LOOK_AGAIN_MS)]);
    }
  } finally {
    await Promise.all(working.values());
  }
  run.stats.organizations = run.served.size;
  if (run.stats.accepted || run.stats.failed) logInfo('website push dispatch', { ...run.stats });
  return run.stats;
}

/** Exported for pushTestSend.ts — same network call and error classification as a real dispatch, so a test
 * send's "accepted"/"failed" result means exactly what it means for a real campaign. */
export async function sendOne(secrets: PushSubscriptionSecrets, payload: string, keys: { publicKey: string; privateKey: string }): Promise<SendOutcome> {
  if (currentSendMode() === 'off') throw new Error('send_mode_off'); // the one network call: closed whoever calls it
  try {
    const result = await pushDispatchDeps.sendWebPush(
      { endpoint: secrets.endpoint, keys: { p256dh: secrets.p256dh, auth: secrets.auth } },
      payload,
      { vapidDetails: { subject: vapidSubject(), publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: PUSH_TTL_SECONDS, timeout: PUSH_TIMEOUT_MS },
    );
    return { kind: 'accepted', statusCode: result.statusCode };
  } catch (err) {
    return classifyError(err);
  }
}

/** 404/410: the push service says this subscription will never work again — the protocol's own signal,
 * not a guess, so the subscription is invalidated immediately. 429/5xx: transient, retried with backoff
 * (honoring Retry-After when the service sent one). Anything else: a permanent failure for this send only.
 * Exported for pushTestSend.ts, which has no retry queue of its own but still needs the same classification
 * to decide, and report, "accepted" vs. "failed" and whether to invalidate the subscription. */
export function classifyError(err: unknown): SendOutcome {
  if (err instanceof webpush.WebPushError) {
    const status = err.statusCode;
    if (status === 404 || status === 410) return { kind: 'failed', code: 'gone', invalidateSubscription: true };
    if (status === 429) return { kind: 'retry', code: 'rate_limited', retryAfterMs: parseRetryAfter(err.headers) };
    if (status >= 500) return { kind: 'retry', code: `server_${status}`, retryAfterMs: null };
    return { kind: 'failed', code: `rejected_${status}`, invalidateSubscription: false };
  }
  return { kind: 'retry', code: 'network', retryAfterMs: null };
}

function parseRetryAfter(headers: Record<string, string> | undefined): number | null {
  const raw = headers?.['retry-after'];
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const when = Date.parse(raw);
  return Number.isFinite(when) ? Math.max(0, when - Date.now()) : null;
}

export async function registerEngageWebsitePushDispatchJob(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_WEBSITE_PUSH_DISPATCH, tracked('website_push_dispatch_job', async () => {
    await runPushDispatch();
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_WEBSITE_PUSH_DISPATCH, '* * * * *');
  logInfo('website push dispatch job registered');
}
