import { JOB_NAMES, registerJobHandler, scheduleJob } from '../../services/jobQueue.js';
import { logInfo } from '../log.js';
import { tracked } from '../ops/errors.js';
import { runVisitorRetention } from './visitorRetention.js';

/**
 * Hourly wake-up for visitor retention. pg-boss only starts the pass. The database clock decides
 * which rows are due, so a missed or doubled run does not delete a live visitor or return a token.
 */
export async function registerEngageVisitorRetentionJob(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_VISITOR_RETENTION, tracked('visitor_retention_job', async () => {
    const stats = await runVisitorRetention();
    if (stats.organizations) logInfo('visitor retention job', { organizations: stats.organizations });
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_VISITOR_RETENTION, '11 * * * *');
  logInfo('visitor retention job registered');
}
