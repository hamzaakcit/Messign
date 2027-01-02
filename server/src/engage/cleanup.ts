import { withEngageScheduler } from './db.js';
import { logInfo } from './log.js';
import { tracked } from './ops/errors.js';
import { JOB_NAMES, registerJobHandler, scheduleJob } from '../services/jobQueue.js';

/**
 * Removes what nothing reads any more (WP-46, ADR-056): journey triggers handled a week ago, keys of events too old to be
 * accepted again, website events older than 13 months, and (migration 187) invitations nobody used and the names of people who left
 * long ago. How old is written in the database functions (migration 183), not here: this only repeats them in small pieces, each its own transaction, until there is no more or the time is up.
 */
const PIECE = 10_000;
const TIME_LIMIT_MS = 5 * 60_000;

export interface CleanupStats { triggers: number; keys: number; team: number; droppedMonth: string | null }

export async function runEngageCleanup(opts: { piece?: number; timeLimitMs?: number; /** Where to begin; real ids start at 1 (tests put old rows before them). */ after?: string } = {}): Promise<CleanupStats> {
  const piece = opts.piece ?? PIECE;
  const end = Date.now() + (opts.timeLimitMs ?? TIME_LIMIT_MS);
  const stats: CleanupStats = { triggers: 0, keys: 0, team: 0, droppedMonth: null };

  let after = opts.after ?? '0';
  for (let more = true; more && Date.now() < end;) {
    const r = (await withEngageScheduler((c) => c.query<{ last_id: string; removed: number; more: boolean }>(
      'SELECT last_id, removed, more FROM engage.prune_trigger_outbox($1, $2)', [after, piece]))).rows[0]!;
    after = r.last_id; more = r.more; stats.triggers += r.removed;
  }
  for (let n = piece; n >= piece && Date.now() < end;) {
    n = (await withEngageScheduler((c) => c.query<{ n: number }>('SELECT engage.prune_event_keys($1) AS n', [piece]))).rows[0]!.n;
    stats.keys += n;
  }
  stats.team = (await withEngageScheduler((c) => c.query<{ n: number }>('SELECT engage.prune_team() AS n'))).rows[0]!.n;
  try {
    stats.droppedMonth = (await withEngageScheduler((c) => c.query<{ part: string | null }>('SELECT engage.drop_old_website_events() AS part'))).rows[0]!.part;
  } catch (err) {
    if ((err as { code?: string }).code !== '55P03') throw err; // somebody was using the table: the next hour tries again
    logInfo('old website events are in use, trying again next hour', {});
  }
  if (stats.triggers || stats.keys || stats.team || stats.droppedMonth) logInfo('cleanup', { ...stats });
  return stats;
}

export async function registerEngageCleanupJob(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_CLEANUP, tracked('cleanup_job', async () => { await runEngageCleanup(); }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_CLEANUP, '41 * * * *');
  logInfo('cleanup job registered');
}
