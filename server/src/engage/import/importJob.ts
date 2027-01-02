import { JOB_NAMES, enqueueJob, registerJobHandler } from '../../services/jobQueue.js';
import { logInfo } from '../log.js';
import { tracked } from '../ops/errors.js';
import type { MatchBy } from './importers.js';
import { markFailed, runImportJob } from './run.js';

/** Queue the job for an import record (ADR-003: pg-boss is the only async substrate). Returns false if the queue is down. */
export async function enqueueImport(orgId: string, importId: string, match?: MatchBy): Promise<boolean> {
  const jobId = await enqueueJob(JOB_NAMES.ENGAGE_IMPORT, { importId, organizationId: orgId, ...(match ? { match } : {}) }, { singletonKey: importId, retryLimit: 2, retryDelay: 30 });
  if (!jobId) {
    await markFailed(orgId, importId, 'The job queue is not available; try again shortly');
    return false;
  }
  return true;
}

/** Two workers, so the check of a short list does not wait behind another shop's long file. */
const WORKERS = 2;

export async function registerEngageImportHandler(): Promise<void> {
  for (let i = 0; i < WORKERS; i++) {
    await registerJobHandler<{ importId: string; organizationId: string; match?: MatchBy }>(JOB_NAMES.ENGAGE_IMPORT, tracked('import_job', async ([job]) => {
      await runImportJob(job!.data);
    }), { batchSize: 1, pollingIntervalSeconds: 0.5 }); // somebody is looking at the screen while a list is checked
  }
  logInfo('import job handler registered');
}
