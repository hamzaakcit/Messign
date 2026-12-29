import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { clientAddress } from '../clientAddress.js';
import { logError } from '../log.js';
import { clearLimitCounts, takeFromLimit, type Count } from './limitStore.js';

/**
 * The limits on the public website paths. Counted in Redis, so more server processes do not multiply them (limitStore.ts).
 * A refusal carries `Retry-After`. Explicit environment overrides are the actual cap. Development multiplies only the
 * defaults.
 *
 * Each website has its own count for everything, so one shop cannot use up another's (WP-47, ADR-058):
 * - per website: what one shop may ask in a minute or a day. The defaults carry 600 page views a minute, and
 *   ENGAGE_WEBSITE_SITE_PAGE_VIEWS raises all of one website's numbers together.
 * - per address and website: one address (an office, a mobile network) on one website. Over all websites together it may
 *   ask `ADDRESS_CEILING` times as much, which stops a caller who makes up a new origin for every request.
 *
 * The four kinds of read every page view makes (preflight, resolve, consent policy, pop-up fetch) have room for many
 * visitors behind one address, because offices and mobile networks share addresses, and a refused read means no consent
 * bar or no pop-up on that page (ADR-038). A page view makes up to two policy reads, and a new visitor's browser up to
 * seven preflights, which it then keeps for ten minutes.
 */

export function clearWebsiteLimits(): void {
  clearLimitCounts();
}

function cap(raw: string | undefined, productionDefault: number): number {
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return process.env.NODE_ENV === 'production' ? productionDefault : productionDefault * 10;
}

export function resolveIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_RESOLVE_PER_IP, 300); }
export function optionsIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_OPTIONS_PER_IP, 600); }
export function failureIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_FAIL_PER_IP, 30); }
export function resolveInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_RESOLVE_PER_INSTALL_MIN, 600); }
export function resolveInstallDayLimit(): number { return cap(process.env.ENGAGE_WEBSITE_RESOLVE_PER_INSTALL_DAY, 200_000); }
// Everybody who accepts analytics becomes a visitor (ADR-057), so these follow the number of consents, not of subscribers.
export function visitorCreateIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_CREATE_PER_IP, 60); }
export function visitorCreateInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_CREATE_PER_INSTALL_MIN, 300); }
export function visitorInstallDayLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_PER_INSTALL_DAY, 50_000); }
export function visitorValidateIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_VALIDATE_PER_IP, 300); }
export function visitorValidateInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_VALIDATE_PER_INSTALL_MIN, 120); }
export function consentReadIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_READ_PER_IP, 600); }
export function consentReadInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_READ_PER_INSTALL_MIN, 1200); }
export function consentWriteIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_WRITE_PER_IP, 60); }
export function consentWriteInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_WRITE_PER_INSTALL_MIN, 300); }
export function eventsWriteIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_EVENTS_PER_IP, 300); }
export function eventsWriteInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_EVENTS_PER_INSTALL_MIN, 1200); }
export function eventsInstallDayLimit(): number { return cap(process.env.ENGAGE_WEBSITE_EVENTS_PER_INSTALL_DAY, 200_000); }
export function pushConfigIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_CONFIG_PER_IP, 60); }
export function pushConfigInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_CONFIG_PER_INSTALL_MIN, 120); }
export function pushSubscribeIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_SUBSCRIBE_PER_IP, 30); }
export function pushSubscribeInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_SUBSCRIBE_PER_INSTALL_MIN, 60); }
export function pushSubscribeInstallDayLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_SUBSCRIBE_PER_INSTALL_DAY, 5_000); }
export function pushUnsubscribeIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_UNSUBSCRIBE_PER_IP, 30); }
export function pushUnsubscribeInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_UNSUBSCRIBE_PER_INSTALL_MIN, 60); }
export function pushStatusIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_STATUS_PER_IP, 60); }
export function pushStatusInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_STATUS_PER_INSTALL_MIN, 120); }
// Its own room, so that many renewals at once do not stop new subscribers. One refused here is tried again by the page.
export function pushRenewIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_RENEW_PER_IP, 60); }
export function pushRenewInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_RENEW_PER_INSTALL_MIN, 300); }
// A click's token already proves it was legitimately issued (pushClickToken.ts) — this cap exists only to
// bound how many click requests one IP can throw at the public, site-key-free endpoint, not to bound clicks
// by a real subscriber.
export function pushClickIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_CLICK_PER_IP, 120); }
// "Received" and "closed" come by themselves, for every push, so they have a counter of their own: many browsers behind
// one address must not use up the room for clicks.
export function pushReceiptIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_RECEIPT_PER_IP, 300); }
// Test sends are admin-authenticated, so the per-install cap (not per-IP) is what actually bounds them —
// generous enough for an admin iterating on a draft, far below anything that could look like real delivery.
export function pushTestSendInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_PUSH_TEST_SEND_PER_INSTALL_MIN, 10); }
export function popupFetchIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_FETCH_PER_IP, 300); }
export function popupFetchInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_FETCH_PER_INSTALL_MIN, 600); }
// Lower than the fetch limits on purpose — a real visitor submits a given lead form at most a handful of
// times per minute (typos, retries), nothing like the rate a fetch (page load) can happen at.
export function popupLeadIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_LEAD_PER_IP, 10); }
export function popupLeadInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_LEAD_PER_INSTALL_MIN, 60); }
export function popupLeadInstallDayLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_LEAD_PER_INSTALL_DAY, 5_000); }
// Preview-link minting (admin action) mirrors pushTestSendInstallMinuteLimit's low per-install rate; the
// public preview-fetch endpoint it hands a token to is capped like any other public popup read.
export function popupPreviewLinkInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_PREVIEW_LINK_PER_INSTALL_MIN, 20); }
export function popupPreviewFetchIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_PREVIEW_FETCH_PER_IP, 60); }
export function popupPreviewFetchInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_POPUP_PREVIEW_FETCH_PER_INSTALL_MIN, 60); }

/** An address may ask this many times as much over all websites together as on one. */
const ADDRESS_CEILING = 5;
/** The page views a minute that the per-website defaults carry. */
const STANDARD_PAGE_VIEWS = 600;

let listed: string | undefined;
let bySite = new Map<string, number>();

/** `ENGAGE_WEBSITE_SITE_PAGE_VIEWS`: `<installation id>=<page views a minute>`, comma separated. */
function pageViewsBySite(): Map<string, number> {
  const raw = process.env.ENGAGE_WEBSITE_SITE_PAGE_VIEWS ?? '';
  if (raw === listed) return bySite;
  listed = raw;
  bySite = new Map();
  let ignored = 0;
  for (const entry of raw.split(',').map((part) => part.trim()).filter(Boolean)) {
    const found = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*=\s*([1-9][0-9]{0,6})$/i.exec(entry);
    if (found) bySite.set(found[1]!.toLowerCase(), Number(found[2]));
    else ignored += 1;
  }
  if (ignored) logError('website limits: entries of ENGAGE_WEBSITE_SITE_PAGE_VIEWS are not understood', { ignored });
  return bySite;
}

/** One website's cap: the standard one, scaled when that website is listed with its own page views. */
export function forSite(installationId: string, standard: number): number {
  const views = pageViewsBySite().get(installationId.toLowerCase());
  return views ? Math.ceil((standard * views) / STANDARD_PAGE_VIEWS) : standard;
}

const digest = (value: string): string => createHash('sha256').update(value).digest('hex').slice(0, 32);

async function allow(count: Count, res?: Response): Promise<boolean> {
  const retryAfter = await takeFromLimit(count);
  if (retryAfter === 0) return true;
  res?.setHeader('Retry-After', String(retryAfter));
  return false;
}

/** Per address and website. The website is told by the Origin, which a browser cannot choose. */
function allowAddress(kind: string, req: Request, res: Response, limit: number): Promise<boolean> {
  const address = clientAddress(req);
  return allow({
    key: `${kind}:address:${digest(`${address} ${req.headers.origin ?? ''}`)}`,
    limit,
    ceiling: { key: `${kind}:address-all:${digest(address)}`, limit: limit * ADDRESS_CEILING },
  }, res);
}

/** Per website, after its site key was checked. */
function allowSite(kind: string, installationId: string, res: Response | undefined, standard: number): Promise<boolean> {
  return allow({ key: `${kind}:site:${installationId}`, limit: forSite(installationId, standard) }, res);
}

/** Admin actions of one website. Its traffic does not change how often a person does these. */
function allowAction(kind: string, installationId: string, res: Response | undefined, limit: number): Promise<boolean> {
  return allow({ key: `${kind}:site:${installationId}`, limit }, res);
}

export const allowResolveIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('resolve', req, res, resolveIpLimit());
export const allowOptionsIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('options', req, res, optionsIpLimit());
export const allowVisitorCreateIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('visitor-create', req, res, visitorCreateIpLimit());
export const allowVisitorValidateIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('visitor-validate', req, res, visitorValidateIpLimit());
export const allowConsentReadIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('consent-read', req, res, consentReadIpLimit());
export const allowConsentWriteIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('consent-write', req, res, consentWriteIpLimit());
export const allowEventsWriteIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('events-write', req, res, eventsWriteIpLimit());
export const allowPushConfigIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('push-config', req, res, pushConfigIpLimit());
export const allowPushSubscribeIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('push-subscribe', req, res, pushSubscribeIpLimit());
export const allowPushUnsubscribeIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('push-unsubscribe', req, res, pushUnsubscribeIpLimit());
export const allowPushStatusIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('push-status', req, res, pushStatusIpLimit());
export const allowPushRenewIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('push-renew', req, res, pushRenewIpLimit());
export const allowPushClickIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('push-click', req, res, pushClickIpLimit());
export const allowPushReceiptIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('push-receipt', req, res, pushReceiptIpLimit());
export const allowPopupFetchIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('popup-fetch', req, res, popupFetchIpLimit());
export const allowPopupLeadIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('popup-lead', req, res, popupLeadIpLimit());
export const allowPopupPreviewFetchIp = (req: Request, res: Response): Promise<boolean> =>
  allowAddress('popup-preview-fetch', req, res, popupPreviewFetchIpLimit());

/**
 * Counts a failed key attempt, over all websites. Returns false when this failure crosses the cap.
 */
export const noteKeyFailure = (req: Request, res: Response): Promise<boolean> =>
  allow({ key: `key-failure:${digest(clientAddress(req))}`, limit: failureIpLimit() }, res);

export const allowInstallMinute = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('resolve', installationId, res, resolveInstallMinuteLimit());
export const allowVisitorCreateInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('visitor-create', installationId, res, visitorCreateInstallMinuteLimit());
export const allowVisitorValidateInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('visitor-validate', installationId, res, visitorValidateInstallMinuteLimit());
export const allowConsentReadInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('consent-read', installationId, res, consentReadInstallMinuteLimit());
export const allowConsentWriteInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('consent-write', installationId, res, consentWriteInstallMinuteLimit());
export const allowEventsWriteInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('events-write', installationId, res, eventsWriteInstallMinuteLimit());
export const allowPushConfigInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('push-config', installationId, res, pushConfigInstallMinuteLimit());
export const allowPushSubscribeInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('push-subscribe', installationId, res, pushSubscribeInstallMinuteLimit());
export const allowPushUnsubscribeInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('push-unsubscribe', installationId, res, pushUnsubscribeInstallMinuteLimit());
export const allowPushStatusInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('push-status', installationId, res, pushStatusInstallMinuteLimit());
export const allowPushRenewInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('push-renew', installationId, res, pushRenewInstallMinuteLimit());
export const allowPopupFetchInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('popup-fetch', installationId, res, popupFetchInstallMinuteLimit());
export const allowPopupLeadInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowSite('popup-lead', installationId, res, popupLeadInstallMinuteLimit());

/** Reading a website's look makes this server ask that website for a few files. */
export const allowBrandRead = (installationId: string, res?: Response): Promise<boolean> =>
  allowAction('brand-read', installationId, res, cap(process.env.ENGAGE_WEBSITE_BRAND_READ_PER_INSTALL_MIN, 5));
// These two are counted before anything says that the installation is the caller's, and its id is no secret. With the
// signed-in organization in the key, nobody can use up another shop's room.
export const allowPushTestSendInstall = (orgId: string, installationId: string, res?: Response): Promise<boolean> =>
  allowAction('push-test-send', `${orgId}:${installationId}`, res, pushTestSendInstallMinuteLimit());
export const allowPopupPreviewLinkInstall = (orgId: string, installationId: string, res?: Response): Promise<boolean> =>
  allowAction('popup-preview-link', `${orgId}:${installationId}`, res, popupPreviewLinkInstallMinuteLimit());
export const allowPopupPreviewFetchInstall = (installationId: string, res?: Response): Promise<boolean> =>
  allowAction('popup-preview-fetch', installationId, res, popupPreviewFetchInstallMinuteLimit());
