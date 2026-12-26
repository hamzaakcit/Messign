import { JOB_NAMES, enqueueJob, getQueue, registerJobHandler, scheduleJob } from '../../services/jobQueue.js';
import { logInfo } from '../log.js';
import { tracked } from '../ops/errors.js';
import { dispatchDueAcrossTenants, dispatcherRunning } from '../messaging/index.js';
import { runJourneyTick } from './engine.js';

/**
 * The journey executor's wake-up (WP-16, ADR-012). pg-boss runs the tick every minute; ingestion and the trigger API
 * also ask for one right away so a new enrollment does not wait for the minute. The tick itself finds its work in the
 * database, so a lost or doubled wake-up changes nothing but latency.
 *
 * The dispatcher (WP-17, WP-42) sends due messages through the send gate in a job of its own, so journeys go on while a
 * campaign is being sent. It starts every minute and works for most of it; a tick that did something asks for it at once,
 * unless it is already at work here. With SEND_MODE off it does nothing. A push step asks the push dispatcher the same way.
 */
export async function registerEngageJourneyHandler(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_JOURNEY_TICK, tracked('journey_tick', async () => {
    const s = await runJourneyTick();
    if (s.triggers || s.runs || s.errors) logInfo('journey tick', { ...s });
    if (s.runs && !dispatcherRunning()) void enqueueJob(JOB_NAMES.ENGAGE_DISPATCH, {}, { retryLimit: 0 });
    if (s.pushes) void enqueueJob(JOB_NAMES.ENGAGE_WEBSITE_PUSH_DISPATCH, {}, { singletonKey: 'engage-journey-push', retryLimit: 0 });
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_JOURNEY_TICK, '* * * * *');
  await registerJobHandler(JOB_NAMES.ENGAGE_DISPATCH, tracked('dispatch', async () => {
    const sent = await dispatchDueAcrossTenants();
    if (Object.keys(sent).length) logInfo('dispatch tick', sent);
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_DISPATCH, '* * * * *');
  logInfo('journey tick and dispatch handlers registered');
}

/** Best effort: without the queue (tests, ENABLE_PG_BOSS=false) the scheduled tick is the only wake-up. */
export function requestJourneyTick(): void {
  try { getQueue(); } catch { return; }
  void enqueueJob(JOB_NAMES.ENGAGE_JOURNEY_TICK, {}, { singletonKey: 'engage-journey-tick', retryLimit: 0 });
}
