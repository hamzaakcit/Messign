import type { PoolClient } from 'pg';
import { webPushHold, WEB_PUSH_HOLD_MESSAGE, type WebPushHold } from '../messaging/gate.js';
import { audienceFor, verificationOpen } from './audience.js';
import type { WebsiteEnvironment } from './environment.js';
import type { InstallationMode, InstallationStatus } from './installations.js';

/**
 * Why a push campaign is waiting: the send switches (webPushHold, ADR-004), then the website's own state. A push goes
 * to everyone who subscribed and a subscription is not tied to a test browser, so a website in test mode holds its
 * campaigns. A test send to one chosen subscriber does not ask here (pushTestSend.ts).
 */
export type PushCampaignHold = WebPushHold | 'website_off' | 'website_unverified' | 'website_test_mode';

export const PUSH_CAMPAIGN_HOLD_MESSAGE: Record<PushCampaignHold, string> = {
  ...WEB_PUSH_HOLD_MESSAGE,
  website_off: 'This website is turned off.',
  website_unverified: 'The domain proof of this website is not current.',
  website_test_mode: 'This website is in test mode: push campaigns are not delivered to visitors.',
};

interface SiteState { id: string; environment: WebsiteEnvironment; mode: InstallationMode; status: InstallationStatus; verification_expires_at: Date | null }

const STATE_SQL = `SELECT id, environment, mode, status, verification_expires_at FROM engage.website_installations WHERE organization_id = $1`;

export type WebsiteHold = Exclude<PushCampaignHold, WebPushHold>;
function siteHold(site: SiteState | undefined, now: Date): WebsiteHold | null {
  if (!site || site.status !== 'active') return 'website_off';
  if (!verificationOpen(site.verification_expires_at, now)) return 'website_unverified';
  // The process environment gates the public endpoints, not the dispatcher, so it is not part of this decision.
  const audience = audienceFor({
    status: site.status, mode: site.mode, environment: site.environment, processEnvironment: site.environment,
    verificationExpiresAt: site.verification_expires_at, enrolled: false, campaignMode: 'live', now,
  });
  return audience === 'live' ? null : 'website_test_mode';
}

export async function pushCampaignHold(c: PoolClient, orgId: string, installationId: string): Promise<PushCampaignHold | null> {
  const switches = await webPushHold(c, orgId, 'campaign');
  if (switches) return switches;
  const site = (await c.query<SiteState>(`${STATE_SQL} AND id = $2`, [orgId, installationId])).rows[0];
  return siteHold(site, new Date());
}

/** Every website of the tenant, and what keeps its visitors from getting anything. Its pop-ups wait for the same. */
export async function websiteHolds(c: PoolClient, orgId: string, now = new Date()): Promise<Map<string, WebsiteHold | null>> {
  return new Map((await c.query<SiteState>(STATE_SQL, [orgId])).rows.map((site) => [site.id, siteHold(site, now)]));
}

/** The tenant's websites whose campaigns may go out now. The dispatcher claims sends of these only. */
export async function deliverableInstallations(c: PoolClient, orgId: string): Promise<string[]> {
  return [...await websiteHolds(c, orgId)].flatMap(([id, hold]) => (hold === null ? [id] : []));
}
