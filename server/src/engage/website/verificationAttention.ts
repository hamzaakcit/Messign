import type { PoolClient } from 'pg';
import { processWebsiteEnvironment } from './environment.js';

/** The admin is told this long before the window closes. Renewal starts 14 days before, so by then it has failed for a week. */
export const WARN_WITHIN_DAYS = 7;

export interface LapsingWebsite {
  id: string;
  origin: string;
  method: 'dns' | 'file' | null;
  /** Why it was not renewed: the code of the last automatic check, `no_proof` when none is remembered, `not_checked` when the job never looked. */
  reason: string;
  expiresAt: string;
  closed: boolean;
  /** The first automatic check that failed since the proof was last seen. */
  failingSince: string | null;
}

/**
 * Websites that are on and will lose, or have lost, their verification (ADR-032). A renewal that works moves the window 30
 * days ahead, so a window this close to its end is itself the evidence that renewal did not work, also when the job is down.
 */
export async function websitesLosingVerification(c: PoolClient, orgId: string, now: Date): Promise<LapsingWebsite[]> {
  const environment = processWebsiteEnvironment();
  if (!environment) return [];
  const r = await c.query<{ id: string; origin: string; method: 'dns' | 'file' | null; expires: Date; failing_since: Date | null; last_code: string | null }>(
    `SELECT i.id, i.origin, i.verification_proof_method AS method, i.verification_expires_at AS expires, f.failing_since, f.last_code
       FROM engage.website_installations i
       LEFT JOIN LATERAL (
         SELECT min(v.checked_at) AS failing_since, (array_agg(v.code ORDER BY v.checked_at DESC))[1] AS last_code
           FROM engage.website_verification_checks v
          WHERE v.organization_id = i.organization_id AND v.installation_id = i.id
            AND v.checked_by IS NULL AND NOT v.passed AND v.checked_at > i.verified_at
       ) f ON true
      WHERE i.organization_id = $1 AND i.environment = $2 AND i.status = 'active'
        AND i.verification_expires_at <= $3::timestamptz + make_interval(days => $4)
      ORDER BY i.verification_expires_at, i.id`,
    [orgId, environment, now, WARN_WITHIN_DAYS]);
  return r.rows.map((w) => ({
    id: w.id, origin: w.origin, method: w.method,
    reason: w.method === null ? 'no_proof' : w.last_code ?? 'not_checked',
    expiresAt: w.expires.toISOString(), closed: w.expires.getTime() <= now.getTime(),
    failingSince: w.failing_since?.toISOString() ?? null,
  }));
}
