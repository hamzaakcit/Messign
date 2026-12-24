import type { Request, Response } from 'express';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { verificationOpen } from './audience.js';
import { authenticateSiteKey, type ResolvedSite } from './authenticate.js';
import { processWebsiteEnvironment } from './environment.js';
import { markVerificationExpired } from './installations.js';
import { allowPopupFetchInstall, allowPopupFetchIp, clientIp, noteKeyFailure } from './limits.js';
import { setWebsiteCors } from './publicCors.js';
import { stripEditorOnlyFields, type PopupNode } from './popupSchema.js';

/** `row.design_document` is the whole `{schemaVersion, root}` document (what `publishPopupDraft` writes
 * and what `parsePopupDesignDocument` on the SDK side expects), never a bare `PopupNode` — this just
 * applies `stripEditorOnlyFields` to its `root`. Defensive about shape (this is the one place a stored
 * document crosses the trust boundary to the public internet): an unrecognized shape is passed through
 * unchanged rather than thrown on, since a thrown error here would be a 500 for every visitor of an
 * otherwise-valid campaign, which is worse than occasionally failing to strip a field no renderer reads.
 */
function stripDesignDocumentNames(value: unknown): unknown {
  if (!value || typeof value !== 'object' || !('root' in value)) return value;
  const doc = value as { root: unknown };
  if (!doc.root || typeof doc.root !== 'object') return value;
  return { ...value, root: stripEditorOnlyFields(doc.root as PopupNode) };
}

/**
 * GET /api/engage/website/v1/popup-campaigns (Phase 8C). The only new public endpoint this subphase
 * adds — impressions, clicks, dismissals, opens and step transitions all reuse the existing generic
 * events pipeline from the SDK side (`popup.ts`'s `reportEvent` → `enqueueEvent` → POST /events), per
 * "do not introduce a parallel analytics system without architectural justification." There is nothing
 * else for the server to do for interactions that `events.ts` doesn't already do.
 *
 * Deliberately excludes `audience_rule` from the response — it is never served to a page (requirement
 * §6's "avoid leaking sensitive targeting... information"), and is not evaluated here either: 8C ships
 * before the trigger/audience engines (8F/8G), so eligibility is schedule-and-status only, mirroring
 * `isPopupCampaignEffectivelyActive` in popupCampaigns.ts exactly. `Cache-Control: no-store` (same as
 * every other public website endpoint) is what keeps a paused/archived/superseded campaign from staying
 * reachable through a stale response — there is no separate caching layer to go stale in the first place.
 */

interface Reply { status: number; body: Record<string, unknown> }
function codeReply(status: number, error: string, code: string): Reply {
  return { status, body: { error, code } };
}
function send(res: Response, reply: Reply): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(reply.status).json(reply.body);
}

/** Same gate as every other website public endpoint, factored per-file by this codebase's own convention. */
async function installationGate(site: ResolvedSite): Promise<Reply | null> {
  const now = new Date();
  const processEnv = processWebsiteEnvironment();
  if (!processEnv) return codeReply(503, 'Website environment is not configured', 'environment_unset');
  if (site.environment !== processEnv) return codeReply(403, 'This server does not serve that installation', 'environment_mismatch');
  if (site.status !== 'active') {
    const code = site.status === 'disabled' ? 'disabled' : 'not_active';
    return codeReply(403, 'Installation is not active', code);
  }
  if (!verificationOpen(site.verificationExpiresAt, now)) {
    try { await markVerificationExpired(site.organizationId, site.installationId, now); } catch { /* deny either way */ }
    const code = site.verificationExpiresAt ? 'verification_expired' : 'verification_required';
    return codeReply(403, 'Domain verification is not current', code);
  }
  return null;
}

interface EligibleRow {
  campaign_id: string;
  version_id: string;
  format: string;
  design_document: unknown;
  trigger: { type: string } | null;
}

async function loadEligibleCampaigns(site: ResolvedSite): Promise<EligibleRow[]> {
  return withEngageTenant(site.organizationId, async (c) => {
    const r = await c.query<EligibleRow>(
      `SELECT c.id AS campaign_id, v.id AS version_id, v.format, v.design_document, c.trigger
         FROM engage.website_popup_campaigns c
         JOIN engage.website_popup_campaign_versions v
           ON v.organization_id = c.organization_id AND v.campaign_id = c.id
          AND v.published_at IS NOT NULL AND v.superseded_at IS NULL
        WHERE c.organization_id = $1 AND c.installation_id = $2
          AND (
            c.status = 'active'
            OR (c.status = 'scheduled' AND c.scheduled_at <= now() AND (c.ends_at IS NULL OR c.ends_at > now()))
          )
        ORDER BY c.created_at ASC
        LIMIT 50`,
      [site.organizationId, site.installationId],
    );
    return r.rows;
  });
}

export async function handleFetchPopupCampaigns(req: Request, res: Response): Promise<void> {
  try {
    const ip = clientIp(req);
    if (!allowPopupFetchIp(ip)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!noteKeyFailure(ip)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    const gate = await installationGate(site);
    if (gate) return void send(res, gate);
    if (!allowPopupFetchInstall(site.installationId)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

    const rows = await loadEligibleCampaigns(site);
    const campaigns = rows.map((row) => ({
      campaignId: row.campaign_id,
      versionId: row.version_id,
      format: row.format,
      trigger: row.trigger,
      // Defense-in-depth (Phase 8D.4A): `publishPopupDraft` already strips the editor-only layer `name`
      // before writing a published row, so this is normally a no-op — but this handler is the one place
      // that actually crosses the trust boundary to a visitor's browser, so it strips again rather than
      // assuming every past or future write path to a published row got that right.
      designDocument: stripDesignDocumentNames(row.design_document),
    }));
    send(res, { status: 200, body: { campaigns } });
  } catch (err) {
    logInfo('website popup campaigns fetch', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}
