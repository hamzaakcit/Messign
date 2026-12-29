import type { Request, Response } from 'express';
import { withOriginLookup } from '../db.js';
import { logError } from '../log.js';
import { processWebsiteEnvironment } from './environment.js';
import { allowOptionsIp } from './limits.js';

export const WEBSITE_RESOLVE_PATH = '/api/engage/website/v1/resolve';
export const WEBSITE_VISITORS_PATH = '/api/engage/website/v1/visitors';
export const WEBSITE_CONSENT_POLICY_PATH = '/api/engage/website/v1/consent/policy';
export const WEBSITE_CONSENT_PATH = '/api/engage/website/v1/consent';
export const WEBSITE_EVENTS_PATH = '/api/engage/website/v1/events';
export const WEBSITE_PUSH_CONFIG_PATH = '/api/engage/website/v1/push/config';
export const WEBSITE_PUSH_SUBSCRIBE_PATH = '/api/engage/website/v1/push/subscribe';
export const WEBSITE_PUSH_UNSUBSCRIBE_PATH = '/api/engage/website/v1/push/unsubscribe';
export const WEBSITE_PUSH_STATUS_PATH = '/api/engage/website/v1/push/status';
export const WEBSITE_PUSH_RENEW_PATH = '/api/engage/website/v1/push/renew';
export const WEBSITE_PUSH_CLICK_PATH = '/api/engage/website/v1/push/click';
export const WEBSITE_POPUP_CAMPAIGNS_PATH = '/api/engage/website/v1/popup-campaigns';
export const WEBSITE_POPUP_IMPRESSIONS_PATH = '/api/engage/website/v1/popup-impressions';
export const WEBSITE_POPUP_INTERACTIONS_PATH = '/api/engage/website/v1/popup-interactions';

export function isWebsiteResolvePath(url: string | undefined): boolean {
  return websitePath(url) === WEBSITE_RESOLVE_PATH;
}

/** Public website paths share CORS and the small JSON body limit. No credentials. */
export function isWebsitePublicPath(url: string | undefined): boolean {
  const path = websitePath(url);
  return path === WEBSITE_RESOLVE_PATH || path === WEBSITE_VISITORS_PATH
    || path === WEBSITE_CONSENT_POLICY_PATH || path === WEBSITE_CONSENT_PATH
    || path === WEBSITE_EVENTS_PATH
    || path === WEBSITE_PUSH_CONFIG_PATH || path === WEBSITE_PUSH_SUBSCRIBE_PATH
    || path === WEBSITE_PUSH_UNSUBSCRIBE_PATH || path === WEBSITE_PUSH_STATUS_PATH
    || path === WEBSITE_PUSH_RENEW_PATH || path === WEBSITE_PUSH_CLICK_PATH
    || path === WEBSITE_POPUP_CAMPAIGNS_PATH || path === WEBSITE_POPUP_IMPRESSIONS_PATH || path === WEBSITE_POPUP_INTERACTIONS_PATH;
}

/** The two routes under one pop-up campaign: a form's answers, and "Preview on site". */
const POPUP_CAMPAIGN_ROUTE = new RegExp(`^${WEBSITE_POPUP_CAMPAIGNS_PATH}/[^/]+/(leads|preview)$`);

/**
 * Every path a shop's page calls, so the browser's preflight is answered for the shop's own origin. Kept apart from
 * `isWebsitePublicPath`, which also picks the smallest JSON body limit: what a pop-up sends may be larger than that.
 */
export function isWebsiteCorsPath(url: string | undefined): boolean {
  return isWebsitePublicPath(url) || POPUP_CAMPAIGN_ROUTE.test(websitePath(url));
}

/** A form's answers, and the fetch with its two page addresses. Neither fits the smallest body limit. */
export function isWebsitePopupPath(url: string | undefined): boolean {
  return websitePath(url) === WEBSITE_POPUP_CAMPAIGNS_PATH || POPUP_CAMPAIGN_ROUTE.test(websitePath(url));
}

export function isWebsiteEventsPath(url: string | undefined): boolean {
  return websitePath(url) === WEBSITE_EVENTS_PATH;
}

function websitePath(url: string | undefined): string {
  return (url ?? '').split('?')[0]?.toLowerCase() ?? '';
}

/** CORS for the resolve path only. No credentials. Not authentication. */
export function setWebsiteCors(res: Response, origin: string): void {
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  // Without this a shop's page cannot read how long a refused request should wait.
  res.setHeader('Access-Control-Expose-Headers', 'Retry-After');
}

/**
 * OPTIONS has no site key. Reflect the origin only when a non-disabled installation
 * for this process environment has that exact origin.
 */
/**
 * The click endpoint answers its own preflight with a wildcard origin, never the registered-origin lookup
 * every other website path uses below. It has no site key to resolve a registered origin from in the first
 * place (same reason pushClickToken.ts's token carries its own proof), and a wildcard here is safe because
 * the only thing a caller can ever do with it is present a token — unforgeable, and narrowly scoped to
 * flipping one already-sent notification's own send row to "clicked" exactly once (architecture doc §16).
 */
async function handlePushClickPreflight(req: Request, res: Response): Promise<void> {
  if (!await allowOptionsIp(req, res)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(429).end();
    return;
  }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Cache-Control', 'no-store');
  res.status(204).end();
}

export async function handleWebsitePreflight(req: Request, res: Response): Promise<void> {
  try {
    if (websitePath(req.originalUrl ?? req.url) === WEBSITE_PUSH_CLICK_PATH) {
      await handlePushClickPreflight(req, res);
      return;
    }
    const origin = req.header('origin');
    const environment = processWebsiteEnvironment();
    if (!origin || !environment) {
      res.status(204).end();
      return;
    }
    if (!await allowOptionsIp(req, res)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(429).end();
      return;
    }
    const registered = await withOriginLookup(origin, environment, async (c) => {
      const r = await c.query(
        `SELECT 1 FROM engage.website_installations
          WHERE origin = $1 AND environment = $2 AND status <> 'disabled' LIMIT 1`,
        [origin, environment],
      );
      return (r.rowCount ?? 0) > 0;
    });
    if (!registered) {
      res.status(204).end();
      return;
    }
    setWebsiteCors(res, origin);
    const path = websitePath(req.originalUrl ?? req.url);
    const isGet = path === WEBSITE_CONSENT_POLICY_PATH || path === WEBSITE_PUSH_CONFIG_PATH
      || (POPUP_CAMPAIGN_ROUTE.test(path) && path.endsWith('/preview'));
    res.setHeader('Access-Control-Allow-Methods', isGet ? 'GET' : path === WEBSITE_POPUP_CAMPAIGNS_PATH ? 'GET, POST' : 'POST');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Site-Key, X-Test-Browser');
    res.setHeader('Access-Control-Max-Age', '600');
    res.status(204).end();
  } catch (err) {
    logError('website preflight failed', { code: (err as { code?: string }).code ?? 'error' });
    if (!res.headersSent) res.status(204).end();
  }
}
