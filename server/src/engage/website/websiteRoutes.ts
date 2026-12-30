import { Router } from 'express';
import multer from 'multer';
import { z, isoDatetime, maxUnits } from '../../utils/zod.js';
import { errorFields, logError } from '../log.js';
import { requireEngageAdmin, requireEngageUser } from '../middleware/auth.js';
import { WEBSITE_ENVIRONMENTS, processWebsiteEnvironment } from './environment.js';
import { WebsiteError } from './errors.js';
import { createEnrollment, listEnrollments, revokeEnrollment } from './enrollments.js';
import { activateInstallation, createInstallation, disableInstallation, getInstallation, listInstallations, setInstallationMode } from './installations.js';
import { handleWebsiteResolve } from './resolve.js';
import { getVisitor, listVisitors, parseVisitorListQuery, revokeVisitor } from './visitorAdmin.js';
import { CONSENT_CATEGORIES, handleWebsiteConsent, handleWebsiteConsentPolicy } from './consent.js';
import { handleWebsiteEvents } from './events.js';
import { getEventsStats, parseStatsRangeQuery } from './eventsStats.js';
import { handlePushConfig, handlePushRenew, handlePushStatus, handlePushSubscribe, handlePushUnsubscribe } from './push.js';
import { proposePushTexts, type PushAiInput } from './pushAiDraft.js';
import { handlePushClick } from './pushClick.js';
import { handleFetchPopupCampaigns, handleFetchPopupPreview, handleSubmitPopupLead } from './popupPublic.js';
import { listPopupLeads } from './popupLeads.js';
import { getPopupAnalyticsSummary, getPopupCampaignStats, getPopupCampaignTimeseries, parseTimeseriesDays } from './popupStats.js';
import {
  cancelPushCampaign, createPushCampaign, deletePushDraft, estimatePushAudience, getPushCampaign, listPushCampaigns, pausePushCampaign,
  resumePushCampaign, sendPushDraft, updatePushDraft,
  type CreatePushCampaignInput, type PushEstimateInput,
} from './pushCampaigns.js';
import { getPushLimits, savePushLimits } from './pushLimits.js';
import { getPushOptIn, parseOptInDays, savePushAskAgain } from './pushOptIn.js';
import { getSignupCode, setUpSignupCode } from '../journeys/signupCode.js';
import { getCartReminder, saveCartReminder, stopCartReminder } from './cartReminder.js';
import { getWelcomePush, saveWelcomePush, stopWelcomePush } from './welcomePush.js';
import { getTestSendProgress, listTestSendCandidates, sendTestPushNotification, type SendTestPushInput } from './pushTestSend.js';
import {
  activatePopupCampaign, archivePopupCampaign, createPopupCampaign, createPopupPreviewLink, createPopupVariant, getPopupCampaign,
  listPopupCampaignVersions, listPopupCampaigns, pausePopupCampaign, pausePopupVariant, publishPopupDraft, resumePopupVariant,
  rollbackPopupDraftTo, savePopupDraft, schedulePopupCampaign, selectPopupVariantWinner, unschedulePopupCampaign,
  updatePopupCampaignSettings, updatePopupVariant,
  type CreatePopupCampaignInput, type CreatePopupVariantInput, type SaveDraftInput, type UpdatePopupSettingsInput, type UpdatePopupVariantInput,
} from './popupCampaigns.js';
import { allowPopupPreviewLinkInstall } from './limits.js';
import { getConsentPolicy, publishConsentDraft, saveConsentDraft } from './consentAdmin.js';
import { getBrandLook, saveBrandLook } from './brandLook.js';
import { readBrandLook } from './brandReader.js';
import { popupTemplatesFor } from './popupTemplates.js';
import { changePopup, createPopupFromBrief, proposePopups, type PopupAiInput } from './popupAiDraft.js';
import { changePiece, rewriteWords, type PopupPieceInput, type RewriteInput } from './popupAiPiece.js';
import { aiFormHelp, surprise } from './popupAiSurprise.js';
import { handleWebsiteVisitor } from './visitors.js';
import { createSiteKey, revokeSiteKey, rotateSiteKey } from './siteKeys.js';
import { checkVerification, issueChallenge, listChecks } from './verification.js';
import { listWebsiteAssets, uploadWebsiteAsset } from './assets.js';
import { checkVideo } from './videoCheck.js';
import '../types.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(res: import('express').Response, err: unknown): void {
  if (err instanceof WebsiteError) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(err.status).json({ error: err.message, code: err.code, ...(err.reasons ? { reasons: err.reasons } : {}) });
    return;
  }
  logError('website request failed', errorFields(err));
  res.status(500).json({ error: 'Request failed' });
}

async function run(res: import('express').Response, fn: () => Promise<void>): Promise<void> {
  try { await fn(); } catch (err) { fail(res, err); }
}

// Memory storage, never disk: the file goes straight to Supabase Storage (assets.ts) and is never written
// to this process's own filesystem. Multer's own middleware runs *before* the route handler and raises a
// MulterError outside `run`'s try/catch, so it needs its own adapter to land in the same `fail()` shape
// (a 400 for an oversized file, not the generic 500 an unhandled MulterError would otherwise produce).
const assetUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
function uploadSingle(field: string) {
  const mw = assetUpload.single(field);
  return (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction): void => {
    mw(req, res, (err: unknown) => {
      if (!err) { next(); return; }
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        fail(res, new WebsiteError(400, 'Images must be 5MB or smaller.', 'invalid'));
        return;
      }
      fail(res, err);
    });
  };
}

const createBody = z.object({
  origin: z.string(),
  environment: z.enum(WEBSITE_ENVIRONMENTS),
  label: z.string().optional(),
}).strict();

const modeBody = z.object({ mode: z.enum(['test', 'live']) }).strict();
const checkBody = z.object({ method: z.enum(['dns', 'file']) }).strict();
const enrollBody = z.object({ label: z.string().optional() }).strict();

const rollbackBody = z.object({ version: z.number().int().min(1).max(100000), variantId: z.string().optional() }).strict();
const scheduleBody = z.object({ scheduledAt: isoDatetime(), endsAt: isoDatetime().optional() }).strict();
// `.optional()`: a missing name gets the service's own answer (zod 4 would otherwise require the key).
const createVariantBody = z.object({ name: z.unknown().optional() }).strict();
const updateVariantBody = z.object({ name: z.unknown().optional(), trafficWeight: z.unknown().optional() }).strict();

/** Phase 8J: an optional `variantId` a caller may pass to scope a version-editing call to one variant
 * instead of the campaign's primary one — read from the query string on GET, the body otherwise. Invalid
 * shape is a 400 here; whether it actually belongs to the campaign is `resolveVariantId`'s job. */
function optionalVariantId(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string' || !UUID_RE.test(raw)) throw new WebsiteError(400, 'Invalid variantId', 'invalid');
  return raw;
}

const consentDraftBody = z.object({
  policyText: z.string().check(maxUnits(20_000)),
  categories: z.array(z.enum(CONSENT_CATEGORIES)).max(CONSENT_CATEGORIES.length),
}).strict();

export const websitePublicRouter = Router();
websitePublicRouter.post('/resolve', handleWebsiteResolve);
websitePublicRouter.post('/visitors', handleWebsiteVisitor);
websitePublicRouter.get('/consent/policy', handleWebsiteConsentPolicy);
websitePublicRouter.post('/consent', handleWebsiteConsent);
websitePublicRouter.post('/events', handleWebsiteEvents);
websitePublicRouter.get('/push/config', handlePushConfig);
websitePublicRouter.post('/push/subscribe', handlePushSubscribe);
websitePublicRouter.post('/push/unsubscribe', handlePushUnsubscribe);
websitePublicRouter.post('/push/status', handlePushStatus);
websitePublicRouter.post('/push/renew', handlePushRenew);
websitePublicRouter.post('/push/click', handlePushClick);
websitePublicRouter.post('/popup-campaigns', handleFetchPopupCampaigns);
websitePublicRouter.get('/popup-campaigns', handleFetchPopupCampaigns); // copies of the script from before the POST
websitePublicRouter.post('/popup-campaigns/:campaignId/leads', handleSubmitPopupLead);
websitePublicRouter.get('/popup-campaigns/:campaignId/preview', handleFetchPopupPreview);

export const websiteAdminRouter = Router();

websiteAdminRouter.post('/installations', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    const body = createBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const view = await createInstallation(req.engageUser!.organizationId, req.engageUser!.userId, body.data);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(view);
  });
});

websiteAdminRouter.get('/installations', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    res.setHeader('Cache-Control', 'no-store');
    // `environment` is the only one this server will create an installation for; null means the feature is off.
    res.json({ installations: await listInstallations(req.engageUser!.organizationId), environment: processWebsiteEnvironment() });
  });
});

websiteAdminRouter.get('/installations/:id', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getInstallation(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.post('/installations/:id/activate', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await activateInstallation(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.post('/installations/:id/disable', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await disableInstallation(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.put('/installations/:id/mode', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const body = modeBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid mode', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await setInstallationMode(req.engageUser!.organizationId, req.params.id!, body.data.mode));
  });
});

websiteAdminRouter.post('/installations/:id/keys', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const created = await createSiteKey(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ ...created.view, siteKey: created.plaintext });
  });
});

websiteAdminRouter.post('/installations/:id/keys/rotate', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const created = await rotateSiteKey(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ ...created.view, siteKey: created.plaintext, revokedIds: created.revokedIds });
  });
});

websiteAdminRouter.post('/installations/:id/keys/:keyId/revoke', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.keyId ?? '')) throw new WebsiteError(400, 'Invalid site key', 'invalid');
    await revokeSiteKey(req.engageUser!.organizationId, req.params.id!, req.params.keyId!);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ revoked: true });
  });
});

websiteAdminRouter.post('/installations/:id/verification', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const issued = await issueChallenge(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(issued);
  });
});

websiteAdminRouter.post('/installations/:id/verification/check', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const body = checkBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid verification check', 'invalid');
    const check = await checkVerification(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!, body.data.method);
    res.setHeader('Cache-Control', 'no-store');
    res.json(check);
  });
});

websiteAdminRouter.get('/installations/:id/verification', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ checks: await listChecks(req.engageUser!.organizationId, req.params.id!) });
  });
});

websiteAdminRouter.post('/installations/:id/enrollments', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const body = enrollBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid enrollment', 'invalid');
    const created = await createEnrollment(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!, body.data.label);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(created);
  });
});

websiteAdminRouter.get('/installations/:id/enrollments', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ enrollments: await listEnrollments(req.engageUser!.organizationId, req.params.id!) });
  });
});

websiteAdminRouter.get('/visitors', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    const parsed = parseVisitorListQuery(req.query as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await listVisitors(req.engageUser!.organizationId, parsed));
  });
});

websiteAdminRouter.get('/visitors/:id', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getVisitor(req.engageUser!.organizationId, req.params.id ?? ''));
  });
});

websiteAdminRouter.post('/visitors/:id/revoke', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await revokeVisitor(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id ?? ''));
  });
});

websiteAdminRouter.get('/installations/:id/events/stats', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const range = parseStatsRangeQuery(req.query as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getEventsStats(req.engageUser!.organizationId, req.params.id!, range.from, range.to));
  });
});

websiteAdminRouter.post('/installations/:id/push-campaigns', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const result = await createPushCampaign(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as CreatePushCampaignInput);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(result);
  });
});

websiteAdminRouter.get('/installations/:id/push-campaigns', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ campaigns: await listPushCampaigns(req.engageUser!.organizationId, req.params.id!) });
  });
});

websiteAdminRouter.get('/installations/:id/push-campaigns/:campaignId', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPushCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

/** Replaces the content of a draft (PX-06). */
websiteAdminRouter.put('/installations/:id/push-campaigns/:campaignId', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await updatePushDraft(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, (req.body ?? {}) as CreatePushCampaignInput));
  });
});

websiteAdminRouter.delete('/installations/:id/push-campaigns/:campaignId', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    await deletePushDraft(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ deleted: true });
  });
});

websiteAdminRouter.post('/installations/:id/push-campaigns/:campaignId/send', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await sendPushDraft(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

/** Three texts from a description. Nothing is saved or sent. */
websiteAdminRouter.post('/installations/:id/push-ai-texts', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await proposePushTexts(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as PushAiInput));
  });
});

websiteAdminRouter.post('/installations/:id/push-campaigns/:campaignId/cancel', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await cancelPushCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/push-campaigns/:campaignId/pause', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await pausePushCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/push-campaigns/:campaignId/resume', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await resumePushCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/push-audience-estimate', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await estimatePushAudience(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as PushEstimateInput));
  });
});

/** Quiet hours and the weekly limit of push campaigns (PX-07). */
websiteAdminRouter.get('/installations/:id/push-limits', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPushLimits(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.put('/installations/:id/push-limits', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await savePushLimits(req.engageUser!.organizationId, req.params.id!, req.body));
  });
});

/** How visitors subscribe, step by step, and how long nobody is asked again (PX-08). */
websiteAdminRouter.get('/installations/:id/push-opt-in', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPushOptIn(req.engageUser!.organizationId, req.params.id!, parseOptInDays(req.query.days)));
  });
});

websiteAdminRouter.put('/installations/:id/push-opt-in', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await savePushAskAgain(req.engageUser!.organizationId, req.params.id!, req.body));
  });
});

/** The push that every new subscriber gets (PX-09): one journey behind one switch. */
websiteAdminRouter.get('/installations/:id/push-welcome', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getWelcomePush(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.put('/installations/:id/push-welcome', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await saveWelcomePush(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!, (req.body ?? {}) as Omit<SendTestPushInput, 'subscriptionId'>));
  });
});

websiteAdminRouter.post('/installations/:id/push-welcome/stop', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await stopWelcomePush(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!));
  });
});

/** The push for a cart that was left on the website (PX-10): the same, with how long to wait. */
websiteAdminRouter.get('/installations/:id/push-cart', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getCartReminder(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.put('/installations/:id/push-cart', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await saveCartReminder(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!, (req.body ?? {}) as Omit<SendTestPushInput, 'subscriptionId'>));
  });
});

websiteAdminRouter.post('/installations/:id/push-cart/stop', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await stopCartReminder(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!));
  });
});

websiteAdminRouter.get('/installations/:id/push-test-candidates', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ candidates: await listTestSendCandidates(req.engageUser!.organizationId, req.params.id!) });
  });
});

websiteAdminRouter.post('/installations/:id/push-test-send', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await sendTestPushNotification(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as SendTestPushInput));
  });
});

websiteAdminRouter.get('/installations/:id/push-tests/:testId', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.testId ?? '')) throw new WebsiteError(400, 'Invalid test', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTestSendProgress(req.engageUser!.organizationId, req.params.id!, req.params.testId!));
  });
});

websiteAdminRouter.get('/installations/:id/brand-look', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ look: await getBrandLook(req.engageUser!.organizationId, req.params.id!) });
  });
});

websiteAdminRouter.put('/installations/:id/brand-look', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ look: await saveBrandLook(req.engageUser!.organizationId, req.params.id!, (req.body as { look?: unknown } | undefined)?.look) });
  });
});

/** Reads the website and proposes a look. Saves nothing. */
websiteAdminRouter.post('/installations/:id/brand-look/read', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await readBrandLook(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.get('/popup-templates', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await popupTemplatesFor(req.engageUser!.organizationId, req.query));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const campaign = await createPopupCampaign(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as CreatePopupCampaignInput);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(campaign);
  });
});

/** Three AI versions of one description, or one of them with a change (PX-04). Neither saves anything. */
websiteAdminRouter.post('/installations/:id/popup-ai/versions', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await proposePopups(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as PopupAiInput));
  });
});
websiteAdminRouter.post('/installations/:id/popup-ai/change', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await changePopup(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as PopupAiInput));
  });
});

/** One piece of a version that is not saved yet; everything else stays (PX-15). */
websiteAdminRouter.post('/installations/:id/popup-ai/piece', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await changePiece(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as PopupPieceInput));
  });
});
/** Other words for one component in the editor. Saves nothing. */
websiteAdminRouter.post('/installations/:id/popup-ai/rewrite', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await rewriteWords(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as RewriteInput));
  });
});
/** Three ideas without a description. They cost three requests to the model and are not saved. */
websiteAdminRouter.post('/installations/:id/popup-ai/surprise', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await surprise(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as Record<string, unknown>));
  });
});
/** The shopping days and the lines that show how this shop writes. */
websiteAdminRouter.get('/installations/:id/popup-ai/form', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await aiFormHelp(req.engageUser!.organizationId, req.params.id!));
  });
});

/** A new draft campaign from the AI version a person chose, or written from a description (WP 8K). */
websiteAdminRouter.post('/installations/:id/popup-campaigns/ai-draft', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const campaign = await createPopupFromBrief(req.engageUser!.organizationId, req.params.id!, (req.body ?? {}) as PopupAiInput);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(campaign);
  });
});

websiteAdminRouter.get('/installations/:id/popup-campaigns', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ campaigns: await listPopupCampaigns(req.engageUser!.organizationId, req.params.id!) });
  });
});

// Registered before the `:campaignId` route below (same path shape, one extra segment) so Express's
// first-match-wins routing never mistakes "analytics-summary" for a campaign id.
websiteAdminRouter.get('/installations/:id/popup-campaigns/analytics-summary', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPopupAnalyticsSummary(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.get('/installations/:id/popup-campaigns/:campaignId', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPopupCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.get('/installations/:id/popup-campaigns/:campaignId/versions', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const variantId = optionalVariantId(req.query.variantId);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ versions: await listPopupCampaignVersions(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, variantId) });
  });
});

websiteAdminRouter.get('/installations/:id/popup-campaigns/:campaignId/leads', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ leads: await listPopupLeads(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!) });
  });
});

/** The journey that sends a discount code to whoever answers this pop-up (PX-11). Setting it up makes drafts, nothing that runs. */
websiteAdminRouter.get('/installations/:id/popup-campaigns/:campaignId/signup-code', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getSignupCode(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/signup-code', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(await setUpSignupCode(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!, req.params.campaignId!, (req.body ?? {}) as { listId?: unknown; reminderDays?: unknown }));
  });
});

websiteAdminRouter.get('/installations/:id/popup-campaigns/:campaignId/stats', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPopupCampaignStats(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.get('/installations/:id/popup-campaigns/:campaignId/stats/timeseries', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const days = parseTimeseriesDays(req.query.days);
    const variantId = optionalVariantId(req.query.variantId);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ days: await getPopupCampaignTimeseries(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, days, variantId) });
  });
});

websiteAdminRouter.put('/installations/:id/popup-campaigns/:campaignId/draft', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const { variantId: rawVariantId, ...rest } = (req.body ?? {}) as SaveDraftInput & { variantId?: unknown };
    const draft = await savePopupDraft(
      req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, rest as SaveDraftInput, optionalVariantId(rawVariantId),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(draft);
  });
});

websiteAdminRouter.put('/installations/:id/popup-campaigns/:campaignId/settings', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const campaign = await updatePopupCampaignSettings(
      req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, (req.body ?? {}) as UpdatePopupSettingsInput,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(campaign);
  });
});

// Phase 8D.6C: assets reusable across a campaign's images (the popup editor's Image control) — not nested
// under a specific campaign, since the whole point is reuse *across* campaigns for one installation.
websiteAdminRouter.get('/installations/:id/assets', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ assets: await listWebsiteAssets(req.engageUser!.organizationId, req.params.id!) });
  });
});

websiteAdminRouter.post('/installations/:id/assets', requireEngageUser, requireEngageAdmin, uploadSingle('file'), (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    if (!req.file) throw new WebsiteError(400, 'No file uploaded', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(await uploadWebsiteAsset(req.engageUser!.organizationId, req.params.id!, { buffer: req.file.buffer }));
  });
});

// PX-16: a video or GIF for the background of a pop-up is hosted by the shop. This only looks at the file.
websiteAdminRouter.post('/installations/:id/video-check', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await checkVideo(req.engageUser!.organizationId, req.params.id!, (req.body as { url?: unknown } | undefined)?.url));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/publish', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const variantId = optionalVariantId((req.body as { variantId?: unknown } | undefined)?.variantId);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await publishPopupDraft(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, req.engageUser!.userId, variantId));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/rollback', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const body = rollbackBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const draft = await rollbackPopupDraftTo(
      req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, body.data.version, optionalVariantId(body.data.variantId),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(draft);
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/schedule', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const body = scheduleBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const campaign = await schedulePopupCampaign(
      req.engageUser!.organizationId, req.params.id!, req.params.campaignId!,
      new Date(body.data.scheduledAt), body.data.endsAt ? new Date(body.data.endsAt) : null,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(campaign);
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/unschedule', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await unschedulePopupCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/activate', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await activatePopupCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/pause', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await pausePopupCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/archive', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await archivePopupCampaign(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/preview-link', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    if (!await allowPopupPreviewLinkInstall(req.engageUser!.organizationId, req.params.id!, res)) throw new WebsiteError(429, 'Rate limit exceeded', 'rate_limited');
    const variantId = optionalVariantId((req.body as { variantId?: unknown } | undefined)?.variantId);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await createPopupPreviewLink(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, variantId));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/variants', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '')) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const body = createVariantBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const campaign = await createPopupVariant(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, body.data as CreatePopupVariantInput);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(campaign);
  });
});

websiteAdminRouter.put('/installations/:id/popup-campaigns/:campaignId/variants/:variantId', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '') || !UUID_RE.test(req.params.variantId ?? '')) {
      throw new WebsiteError(400, 'Invalid request', 'invalid');
    }
    const body = updateVariantBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid request', 'invalid');
    const campaign = await updatePopupVariant(
      req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, req.params.variantId!, body.data as UpdatePopupVariantInput,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(campaign);
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/variants/:variantId/pause', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '') || !UUID_RE.test(req.params.variantId ?? '')) {
      throw new WebsiteError(400, 'Invalid request', 'invalid');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(await pausePopupVariant(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, req.params.variantId!));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/variants/:variantId/resume', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '') || !UUID_RE.test(req.params.variantId ?? '')) {
      throw new WebsiteError(400, 'Invalid request', 'invalid');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(await resumePopupVariant(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, req.params.variantId!));
  });
});

websiteAdminRouter.post('/installations/:id/popup-campaigns/:campaignId/variants/:variantId/select-winner', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.campaignId ?? '') || !UUID_RE.test(req.params.variantId ?? '')) {
      throw new WebsiteError(400, 'Invalid request', 'invalid');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(await selectPopupVariantWinner(req.engageUser!.organizationId, req.params.id!, req.params.campaignId!, req.params.variantId!));
  });
});

websiteAdminRouter.get('/installations/:id/consent-policy', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getConsentPolicy(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.put('/installations/:id/consent-policy', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    const body = consentDraftBody.safeParse(req.body ?? {});
    if (!body.success) throw new WebsiteError(400, 'Invalid policy', 'invalid');
    res.setHeader('Cache-Control', 'no-store');
    res.json(await saveConsentDraft(req.engageUser!.organizationId, req.params.id!, body.data.policyText, body.data.categories));
  });
});

websiteAdminRouter.post('/installations/:id/consent-policy/publish', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '')) throw new WebsiteError(400, 'Invalid installation', 'invalid');
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body) && Object.keys(req.body as object).length > 0) {
      throw new WebsiteError(400, 'Invalid policy', 'invalid');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(await publishConsentDraft(req.engageUser!.organizationId, req.params.id!));
  });
});

websiteAdminRouter.post('/installations/:id/enrollments/:enrollmentId/revoke', requireEngageUser, requireEngageAdmin, (req, res) => {
  void run(res, async () => {
    if (!UUID_RE.test(req.params.id ?? '') || !UUID_RE.test(req.params.enrollmentId ?? '')) throw new WebsiteError(400, 'Invalid enrollment', 'invalid');
    await revokeEnrollment(req.engageUser!.organizationId, req.params.id!, req.params.enrollmentId!);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ revoked: true });
  });
});

/** Platform admin bootstrap: the first installation for a tenant organization. */
export async function createInstallationForOrg(orgId: string, userId: string, body: unknown): Promise<import('./installations.js').InstallationView> {
  const parsed = createBody.safeParse(body ?? {});
  if (!parsed.success) throw new WebsiteError(400, 'Invalid installation', 'invalid');
  return createInstallation(orgId, userId, parsed.data);
}
