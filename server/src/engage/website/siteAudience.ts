import type { Request } from 'express';
import { audienceFor, type Audience } from './audience.js';
import type { ResolvedSite } from './authenticate.js';
import { processWebsiteEnvironment } from './environment.js';
import { enrollmentActive } from './enrollments.js';
import { looksLikeBrowserId } from './tokens.js';

/** Carries the `mbt_` id a test browser was enrolled with. The SDK sends it only from a browser that holds one. */
export const TEST_BROWSER_HEADER = 'x-test-browser';

/**
 * Who this browser is to this site right now, decided by `audienceFor` from stored state. The enrollment is looked up
 * only in test mode, so an ordinary visitor of a live site costs no extra query. Every public endpoint that serves
 * campaigns or signs a visitor up for them asks here: resolve's own answer is never proof for a later request.
 */
export async function siteAudience(site: ResolvedSite, browserId: string | null | undefined, now = new Date()): Promise<Audience> {
  const enrolled = site.mode === 'test' && browserId && looksLikeBrowserId(browserId)
    ? await enrollmentActive(site.organizationId, site.installationId, browserId)
    : false;
  return audienceFor({
    status: site.status,
    mode: site.mode,
    environment: site.environment,
    processEnvironment: processWebsiteEnvironment(),
    verificationExpiresAt: site.verificationExpiresAt,
    enrolled,
    campaignMode: site.mode,
    now,
  });
}

export const requestAudience = (site: ResolvedSite, req: Request): Promise<Audience> => siteAudience(site, req.header(TEST_BROWSER_HEADER));
