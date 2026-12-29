import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { requestJourneyTick } from '../journeys/journeyJob.js';
import { logInfo } from '../log.js';
import { verificationOpen } from './audience.js';
import { authenticateSiteKey, type ResolvedSite } from './authenticate.js';
import { processWebsiteEnvironment } from './environment.js';
import { markVerificationExpired } from './installations.js';
import {
  allowPopupFetchInstall, allowPopupFetchIp, allowPopupLeadInstall, allowPopupLeadIp,
  allowPopupPreviewFetchInstall, allowPopupPreviewFetchIp, noteKeyFailure,
} from './limits.js';
import type { PopupFrequencyCaps } from './popupCampaigns.js';
import { leadSpecFor, loadLiveCampaignVersion, recordPopupLead, validateLeadFields } from './popupLeads.js';
import { verifyPreviewToken } from './popupPreviewToken.js';
import {
  classifyDevice, evaluateAudienceRuleForRequest, globToLike, type AudienceRule, type DeviceType, type PopupAudienceContext,
} from './pushAudience.js';
import { setWebsiteCors } from './publicCors.js';
import { requestAudience } from './siteAudience.js';
import { WebsiteError } from './errors.js';
import { hashEquals, looksLikeVisitorToken, sha256Hex } from './tokens.js';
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
 * POST /api/engage/website/v1/popup-campaigns (Phase 8C, extended in Phase 8G). A read, but the page address and the
 * visitor token belong in the body: a query string ends up in access logs. GET with the same names in the query still
 * answers copies of the script from before that change. Interactions (impressions,
 * clicks, dismissals, opens, step transitions) all reuse the existing generic events pipeline from the SDK
 * side (`popup.ts`'s `reportEvent` → `enqueueEvent` → POST /events), per "do not introduce a parallel
 * analytics system without architectural justification." There is nothing else for the server to do for
 * interactions that `events.ts` doesn't already do.
 *
 * Phase 8G wires the audience engine in: the caller may report its current page, referrer and an optional
 * visitor token as query parameters (the same client-supplied-context pattern `events.ts` already uses for
 * `visitorToken` in its POST body), and only campaigns whose `audience_rule` evaluates to true for that
 * context are returned. `audience_rule` itself is still never served to the page (requirement §6's "avoid
 * leaking sensitive targeting... information") — only the pass/fail result is. `frequencyCaps` and
 * `priority` ARE served: frequency-cap and arbitration enforcement is deliberately client-side (the SDK
 * has no per-recipient send ledger to enforce them against here, the same pull-model decision already made
 * for the rest of this feature — see migration 154's comment), so the SDK needs these values to enforce
 * them itself. Rows come back ordered highest-priority-first so the SDK's arbitration logic (mount only the
 * top eligible campaign) needs no further sort. `Cache-Control: no-store` (same as every other public
 * website endpoint) is what keeps a paused/archived/superseded/now-ineligible campaign from staying
 * reachable through a stale response — there is no separate caching layer to go stale in the first place.
 */

const MAX_CONTEXT_STRING_LEN = 2000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/** Trims and bounds a client-supplied context string (current URL / referrer). Anything else, including
 * `undefined`/non-string query values, degrades to "unknown" (`null`) rather than failing the request —
 * the same posture `events.ts` takes toward a missing/invalid `visitorToken`. */
function sanitizeContextString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_CONTEXT_STRING_LEN) return null;
  return trimmed;
}

/**
 * The read-only counterpart to `events.ts`'s private `resolveVisitorId` — same lookup and constant-time
 * hash check, but also returns `created_at` (needed by `new_visitors`/`returning_visitors` audience rules)
 * and is never destructive: unlike `visitors.ts`'s `validateVisitor`, it takes no `FOR UPDATE` lock and
 * never touches `recovery_ciphertext`, which matters here because this runs on every pop-up fetch, a much
 * higher-frequency read path than visitor recovery.
 */
async function resolvePopupVisitor(c: PoolClient, site: ResolvedSite, visitorToken: string): Promise<{ id: string; createdAt: Date } | null> {
  const hash = sha256Hex(visitorToken);
  const r = await c.query<{ id: string; visitor_hash: string; created_at: Date }>(
    `SELECT id, visitor_hash, created_at FROM engage.website_visitors
      WHERE organization_id = $1 AND installation_id = $2 AND visitor_hash = $3
        AND revoked_at IS NULL AND storage_withdrawn_at IS NULL AND expires_at > now()`,
    [site.organizationId, site.installationId, hash],
  );
  const row = r.rows[0];
  if (!row || !hashEquals(row.visitor_hash, visitorToken)) return null;
  return { id: row.id, createdAt: row.created_at };
}

/** The `checkHistory` callback `evaluateAudienceRuleForRequest` calls for a `viewed_page`/`performed_event`
 * leaf once a visitor is resolved — a direct, single-leaf equivalent of `compileAudienceRule`'s correlated
 * EXISTS subqueries in pushAudience.ts, against the one already-resolved visitor row instead of a join. */
async function checkPopupEventHistory(
  c: PoolClient, site: ResolvedSite, visitorId: string,
  rule: { viewed_page: { pattern: string; withinDays: number } } | { performed_event: { name: string; withinDays: number } },
): Promise<boolean> {
  if ('viewed_page' in rule) {
    const like = globToLike(rule.viewed_page.pattern);
    const r = await c.query(
      `SELECT 1 FROM engage.website_events
        WHERE organization_id = $1 AND installation_id = $2 AND visitor_id = $3 AND name = 'page_view'
          AND (properties ->> 'url') LIKE $4 ESCAPE '\\' AND occurred_at >= now() - ($5::text || ' days')::interval
        LIMIT 1`,
      [site.organizationId, site.installationId, visitorId, like, rule.viewed_page.withinDays],
    );
    return (r.rowCount ?? 0) > 0;
  }
  const r = await c.query(
    `SELECT 1 FROM engage.website_events
      WHERE organization_id = $1 AND installation_id = $2 AND visitor_id = $3 AND name = $4::text
        AND occurred_at >= now() - ($5::text || ' days')::interval
      LIMIT 1`,
    [site.organizationId, site.installationId, visitorId, rule.performed_event.name, rule.performed_event.withinDays],
  );
  return (r.rowCount ?? 0) > 0;
}

interface EligibleVariant {
  variantId: string;
  trafficWeight: number;
  versionId: string;
  format: string;
  designDocument: unknown;
}
interface EligibleCampaign {
  campaignId: string;
  trigger: { type: string } | null;
  audienceRule: AudienceRule;
  frequencyCaps: PopupFrequencyCaps;
  priority: number;
  variants: EligibleVariant[];
}

interface RequestContext {
  currentUrl: string | null;
  referrer: string | null;
  device: DeviceType;
  visitorToken: string | null;
}

/** Loads the schedule-and-status-eligible campaigns, each with its currently `running` variants that have
 * an actual current published version (Phase 8J — a `running` variant with no published version yet, e.g.
 * mid-edit right after `createPopupVariant`, is defensively excluded rather than served with nothing to
 * render), then resolves the visitor (if any) and filters to campaigns whose `audience_rule` also evaluates
 * to true for this request — ordered highest-priority-first so the SDK's arbitration logic can simply take
 * the first one it is able to mount. Which variant within a campaign a given visitor sees is a client-side
 * decision (the SDK's `pickVariant`, from this same `variants` array) — the server's job here is only to
 * say which variants are currently in play and in what relative proportion. */
async function loadEligibleCampaigns(site: ResolvedSite, ctx: RequestContext): Promise<{ eligible: EligibleCampaign[]; pushAskAgainDays: number }> {
  return withEngageTenant(site.organizationId, async (c) => {
    const visitor = ctx.visitorToken ? await resolvePopupVisitor(c, site, ctx.visitorToken) : null;
    const r = await c.query<{
      campaign_id: string; trigger: { type: string } | null; audience_rule: AudienceRule; frequency_caps: PopupFrequencyCaps; priority: number;
      variant_id: string; traffic_weight: number; version_id: string; format: string; design_document: unknown;
    }>(
      `SELECT c.id AS campaign_id, c.trigger, c.audience_rule, c.frequency_caps, c.priority,
              variant.id AS variant_id, variant.traffic_weight, v.id AS version_id, v.format, v.design_document
         FROM engage.website_popup_campaigns c
         JOIN engage.website_popup_campaign_variants variant
           ON variant.organization_id = c.organization_id AND variant.campaign_id = c.id AND variant.status = 'running'
         JOIN engage.website_popup_campaign_versions v
           ON v.organization_id = c.organization_id AND v.variant_id = variant.id
          AND v.published_at IS NOT NULL AND v.superseded_at IS NULL
        WHERE c.organization_id = $1 AND c.installation_id = $2
          AND (
            c.status = 'active'
            OR (c.status = 'scheduled' AND c.scheduled_at <= now() AND (c.ends_at IS NULL OR c.ends_at > now()))
          )
        ORDER BY c.priority DESC, c.created_at ASC, variant.position ASC
        LIMIT 200`,
      [site.organizationId, site.installationId],
    );

    const byCampaign = new Map<string, EligibleCampaign>();
    for (const row of r.rows) {
      let campaign = byCampaign.get(row.campaign_id);
      if (!campaign) {
        campaign = {
          campaignId: row.campaign_id, trigger: row.trigger, audienceRule: row.audience_rule,
          frequencyCaps: row.frequency_caps, priority: row.priority, variants: [],
        };
        byCampaign.set(row.campaign_id, campaign);
      }
      campaign.variants.push({
        variantId: row.variant_id, trafficWeight: row.traffic_weight, versionId: row.version_id,
        format: row.format, designDocument: row.design_document,
      });
    }

    const checkHistory: PopupAudienceContext['checkHistory'] = async (rule) => {
      if (!visitor) return false; // evaluateAudienceRuleForRequest never calls this without a resolved visitor
      return checkPopupEventHistory(c, site, visitor.id, rule);
    };
    const audienceCtx: PopupAudienceContext = {
      currentUrl: ctx.currentUrl, referrer: ctx.referrer, device: ctx.device,
      visitor: visitor ? { createdAt: visitor.createdAt } : null,
      checkHistory,
    };

    const eligible: EligibleCampaign[] = [];
    for (const campaign of byCampaign.values()) {
      if (campaign.variants.length === 0) continue;
      // "Has been here before" is an earlier visit. The browser only knows that it has a token, which it gets on the first one.
      if (campaign.trigger?.type === 'returning_visitor' && !(await evaluateAudienceRuleForRequest({ returning_visitors: true }, audienceCtx))) continue;
      if (await evaluateAudienceRuleForRequest(campaign.audienceRule, audienceCtx)) eligible.push(campaign);
    }
    const inst = await c.query<{ days: number }>(
      `SELECT push_ask_again_days AS days FROM engage.website_installations WHERE organization_id = $1 AND id = $2`, [site.organizationId, site.installationId]);
    return { eligible, pushAskAgainDays: inst.rows[0]!.days };
  });
}

export async function handleFetchPopupCampaigns(req: Request, res: Response): Promise<void> {
  try {
    if (!await allowPopupFetchIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    const gate = await installationGate(site);
    if (gate) return void send(res, gate);
    if (!await allowPopupFetchInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

    // In test mode only an enrolled test browser is served. Nothing to show is an ordinary answer, not an error.
    if (await requestAudience(site, req) === 'none') return void send(res, { status: 200, body: { campaigns: [] } });

    const sent = (req.method === 'POST' ? req.body ?? {} : req.query) as { url?: unknown; referrer?: unknown; visitorToken?: unknown };
    const rawVisitorToken = typeof sent.visitorToken === 'string' ? sent.visitorToken : undefined;
    const ctx: RequestContext = {
      currentUrl: sanitizeContextString(sent.url),
      referrer: sanitizeContextString(sent.referrer),
      device: classifyDevice(req.header('user-agent')),
      visitorToken: rawVisitorToken && looksLikeVisitorToken(rawVisitorToken) ? rawVisitorToken : null,
    };

    const { eligible, pushAskAgainDays } = await loadEligibleCampaigns(site, ctx);
    const campaigns = eligible.map((row) => ({
      campaignId: row.campaignId,
      trigger: row.trigger,
      frequencyCaps: row.frequencyCaps,
      priority: row.priority,
      // Defense-in-depth (Phase 8D.4A): publishing already strips the editor-only layer `name`, but this is
      // where a document crosses to a visitor's browser, so every variant is stripped again.
      variants: row.variants.map((v) => ({
        variantId: v.variantId, trafficWeight: v.trafficWeight, versionId: v.versionId, format: v.format, designDocument: stripDesignDocumentNames(v.designDocument),
      })),
    }));
    send(res, { status: 200, body: { campaigns, pushAskAgainDays } });
  } catch (err) {
    logInfo('website popup campaigns fetch', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

/** Loads one specific variant's current open draft, regardless of status/schedule — the preview path's
 * whole point is to bypass that filtering, unlike `loadEligibleCampaigns` above. Scoped to installation as
 * well as organization, same as every other public query here, even though the token itself already
 * carries both: belt and suspenders costs nothing on a query that already has the org/installation in its
 * WHERE. Scoped to `variantId` too (Phase 8J) — a campaign can now have several concurrently open drafts,
 * one per variant, so campaignId alone no longer identifies a single row. */
async function loadPreviewDraft(
  site: ResolvedSite, campaignId: string, variantId: string,
): Promise<{ version_id: string; format: string; design_document: unknown } | null> {
  return withEngageTenant(site.organizationId, async (c) => {
    const r = await c.query<{ version_id: string; format: string; design_document: unknown }>(
      `SELECT v.id AS version_id, v.format, v.design_document
         FROM engage.website_popup_campaigns c
         JOIN engage.website_popup_campaign_variants variant
           ON variant.organization_id = c.organization_id AND variant.campaign_id = c.id AND variant.id = $4
         JOIN engage.website_popup_campaign_versions v
           ON v.organization_id = c.organization_id AND v.variant_id = variant.id AND v.published_at IS NULL
        WHERE c.organization_id = $1 AND c.installation_id = $2 AND c.id = $3
        LIMIT 1`,
      [site.organizationId, site.installationId, campaignId, variantId],
    );
    return r.rows[0] ?? null;
  });
}

/**
 * GET /api/engage/website/v1/popup-campaigns/:campaignId/preview?token=... (§12 of the MVP journey, admin
 * "preview on site"). Site-key authenticated like every other public popup endpoint, but additionally
 * requires `token` to verify against this exact campaign/organization/installation — the SDK on the real
 * page has no admin session, only this token, minted a moment ago by `createPopupPreviewLink`
 * (popupCampaigns.ts) from the dashboard. Always serves the current draft, whatever `status` the campaign
 * is in and whatever mode the website is in — eligibility, trigger, audience, test-browser enrollment and
 * frequency caps are all deliberately bypassed; this is a
 * design-fidelity check, not a dry run of real serving logic (that logic already has its own tests).
 */
export async function handleFetchPopupPreview(req: Request, res: Response): Promise<void> {
  try {
    const campaignId = req.params.campaignId ?? '';
    if (!UUID_RE.test(campaignId)) return void send(res, codeReply(400, 'Invalid campaign', 'invalid'));

    if (!await allowPopupPreviewFetchIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    const gate = await installationGate(site);
    if (gate) return void send(res, gate);
    if (!await allowPopupPreviewFetchInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

    const claims = verifyPreviewToken(req.query.token);
    if (!claims || claims.campaignId !== campaignId || claims.organizationId !== site.organizationId || claims.installationId !== site.installationId) {
      return void send(res, codeReply(401, 'Invalid or expired preview token', 'invalid_token'));
    }

    const row = await loadPreviewDraft(site, campaignId, claims.variantId);
    if (!row) return void send(res, codeReply(404, 'Campaign not found', 'not_found'));
    send(res, { status: 200, body: { campaignId, versionId: row.version_id, format: row.format, designDocument: stripDesignDocumentNames(row.design_document) } });
  } catch (err) {
    logInfo('website popup preview fetch', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

/**
 * POST /api/engage/website/v1/popup-campaigns/:campaignId/leads (Phase 8H). A real form submission:
 * server-side validated against the exact field/consent-checkbox nodes the campaign's currently
 * published version actually shows (popupLeads.ts's `leadSpecFor`/`validateLeadFields`), never a raw
 * passthrough of the request body. Idempotent: a retried submission, or the same answers from the same
 * visitor, resolve to the lead already recorded rather than erroring or duplicating (recordPopupLead).
 */
export async function handleSubmitPopupLead(req: Request, res: Response): Promise<void> {
  try {
    const campaignId = req.params.campaignId ?? '';
    if (!UUID_RE.test(campaignId)) return void send(res, codeReply(400, 'Invalid campaign', 'invalid'));

    if (!await allowPopupLeadIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
    if (!site) {
      if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
      return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    }
    setWebsiteCors(res, site.origin);
    const gate = await installationGate(site);
    if (gate) return void send(res, gate);
    if (!await allowPopupLeadInstall(site.installationId, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

    // Same audience as the fetch: whoever is not shown a pop-up cannot answer one. A test browser's answer is saved like
    // any other, so the whole path, up to the customer record, can be checked before going live.
    if (await requestAudience(site, req) === 'none') return void send(res, codeReply(403, 'This website is in test mode', 'test_mode'));

    const body = (req.body ?? {}) as { visitorToken?: unknown; submissionId?: unknown; versionId?: unknown; fields?: unknown };
    const rawVisitorToken = typeof body.visitorToken === 'string' ? body.visitorToken : '';
    const visitor = looksLikeVisitorToken(rawVisitorToken)
      ? await withEngageTenant(site.organizationId, (c) => resolvePopupVisitor(c, site, rawVisitorToken))
      : null;
    // Who refused analytics has no visitor token, and one can expire or be withdrawn. The answers are saved either way:
    // the submission id is what keeps a retry from saving them twice.
    const submissionId = typeof body.submissionId === 'string' && UUID_RE.test(body.submissionId) ? body.submissionId.toLowerCase() : null;
    const submitter = visitor ? { visitorId: visitor.id, submissionId } : submissionId ? { submissionId } : null;
    if (!submitter) return void send(res, codeReply(400, 'A submission id is required', 'submission_required'));

    if (typeof body.versionId !== 'string' || !UUID_RE.test(body.versionId)) {
      return void send(res, codeReply(400, 'A versionId is required', 'invalid'));
    }

    const rawFields = body.fields;
    if (typeof rawFields !== 'object' || rawFields === null || Array.isArray(rawFields)) {
      return void send(res, codeReply(400, 'fields must be an object', 'invalid'));
    }

    const live = await loadLiveCampaignVersion(site.organizationId, site.installationId, campaignId, body.versionId);
    if (!live) return void send(res, codeReply(404, 'This campaign is not currently live', 'not_live'));

    const spec = leadSpecFor(live.document);
    const validated = validateLeadFields(spec, rawFields as Record<string, unknown>);
    const result = await recordPopupLead(site.organizationId, site.installationId, campaignId, live.versionId, submitter, validated);
    if (result.started) requestJourneyTick();
    send(res, { status: 200, body: { leadId: result.leadId, created: result.created } });
  } catch (err) {
    if (err instanceof WebsiteError) return void send(res, codeReply(err.status, err.message, err.code));
    logInfo('website popup lead submit', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}
