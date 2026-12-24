import { JOB_NAMES, registerJobHandler, scheduleJob } from '../../services/jobQueue.js';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { logError, logInfo, logWarn } from '../log.js';
import { tracked } from '../ops/errors.js';
import { processWebsiteEnvironment, type WebsiteEnvironment } from './environment.js';
import { VERIFICATION_TTL_MS } from './tokens.js';
import { readProof } from './verification.js';

/**
 * Keeps a verified website verified (ADR-032). In the last two weeks of a 30-day window the DNS record or file that
 * passed is looked at again. The window moves only when that same proof is still in place, so it never outlives the last
 * time the proof was seen by more than 30 days. A check that fails is written down and changes nothing else. A window
 * that has closed is never reopened here: that takes a new code and a person.
 *
 * The database clock decides everything, so a missed or doubled run only changes how soon a proof is looked at.
 */

/** Renewal starts this long before the window closes: a week of tries before the admin is told (settings/attention.ts). */
const RENEW_WITHIN = '14 days';
const RETRY_AFTER = '6 hours';
/** One after another at up to about 15 seconds each, so a run ends well before the next hourly one. */
const BATCH = 50;

/** What has to hold both when the proof is read and when the result is saved. */
const STILL_OPEN = `status <> 'disabled' AND verification_expires_at > now() AND verification_proof_hash IS NOT NULL`;

export type RenewalOutcome = 'renewed' | 'failed' | 'skipped';

export async function renewVerification(orgId: string, installationId: string, environment: WebsiteEnvironment): Promise<RenewalOutcome> {
  const proof = await withEngageTenant(orgId, async (c) => (await c.query<{ origin: string; hash: string; method: 'dns' | 'file' }>(
    `SELECT origin, verification_proof_hash AS hash, verification_proof_method AS method
       FROM engage.website_installations i
      WHERE organization_id = $1 AND id = $2 AND environment = $3 AND ${STILL_OPEN}
        AND verification_expires_at <= now() + $4::interval
        AND NOT EXISTS (SELECT 1 FROM engage.website_verification_checks v
                         WHERE v.organization_id = $1 AND v.installation_id = i.id AND v.checked_by IS NULL AND v.checked_at > now() - $5::interval)`,
    [orgId, installationId, environment, RENEW_WITHIN, RETRY_AFTER])).rows[0]);
  if (!proof) return 'skipped';

  // Outside any transaction: a slow resolver or site never holds a connection.
  const code = await readProof(proof.origin, proof.hash, proof.method);
  const passed = code === 'match';

  const outcome = await withEngageTenant(orgId, async (c): Promise<RenewalOutcome> => {
    // The admin may have verified with a new code, or turned the website off, or the window may have closed meanwhile.
    const same = await c.query(
      `SELECT 1 FROM engage.website_installations
        WHERE organization_id = $1 AND id = $2 AND ${STILL_OPEN} AND verification_proof_hash = $3 AND verification_proof_method = $4
        FOR UPDATE`,
      [orgId, installationId, proof.hash, proof.method]);
    if ((same.rowCount ?? 0) === 0) return 'skipped';
    if (passed) {
      await c.query(
        `UPDATE engage.website_installations
            SET verification_status = 'verified', verified_at = now(), updated_at = now(),
                verification_expires_at = GREATEST(verification_expires_at, now() + $3 * interval '1 millisecond')
          WHERE organization_id = $1 AND id = $2`,
        [orgId, installationId, VERIFICATION_TTL_MS]);
    }
    // No user: that is what marks a check as automatic.
    await c.query(
      `INSERT INTO engage.website_verification_checks (organization_id, installation_id, method, passed, code, checked_by, checked_at)
       VALUES ($1, $2, $3, $4, $5, NULL, now())`,
      [orgId, installationId, proof.method, passed, code]);
    return passed ? 'renewed' : 'failed';
  });
  const fields = { installationId, method: proof.method, code, outcome };
  if (outcome === 'failed') logWarn('website verification renewal did not pass', fields);
  else logInfo('website verification renewal', fields);
  return outcome;
}

export interface RenewalSummary { due: number; renewed: number; failed: number; skipped: number; error: number }

/** One scheduled run. A process with no website environment set has the feature closed and renews nothing. */
export async function renewDueVerifications(limit = BATCH): Promise<RenewalSummary> {
  const tally: RenewalSummary = { due: 0, renewed: 0, failed: 0, skipped: 0, error: 0 };
  const environment = processWebsiteEnvironment();
  if (!environment) return tally;
  const due = (await withEngageScheduler((c) => c.query<{ organization_id: string; installation_id: string }>(
    'SELECT organization_id, installation_id FROM engage.website_verification_renewal_work($1, $2::interval, $3::interval, $4)',
    [environment, RENEW_WITHIN, RETRY_AFTER, limit]))).rows;
  tally.due = due.length;
  for (const d of due) {
    try { tally[await renewVerification(d.organization_id, d.installation_id, environment)]++; } catch (err) {
      tally.error++;
      logError('website verification renewal error', { installationId: d.installation_id, name: err instanceof Error ? err.name : 'error' });
    }
  }
  return tally;
}

/** Hourly wake-up. The websites that are due are found in the database (migration 167). */
export async function registerEngageWebsiteVerificationRenewalJob(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_WEBSITE_VERIFICATION_RENEWAL, tracked('website_verification_renewal_job', async () => {
    const s = await renewDueVerifications();
    if (s.due) logInfo('website verification renewal run', { ...s });
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_WEBSITE_VERIFICATION_RENEWAL, '41 * * * *');
  logInfo('website verification renewal job registered');
}
