export { clientAddress as clientIp } from '../clientAddress.js';

/**
 * In-process counters, same shape as the ingestion limiter: N replicas each allow N times the limit.
 * Explicit environment overrides are the actual cap. Development multiplies only the defaults.
 *
 * The four kinds of read every page view makes (preflight, resolve, consent policy, pop-up fetch) have room for many
 * visitors behind one address, because offices and mobile networks share addresses, and a refused read means no consent
 * bar or no pop-up on that page (ADR-038). A page view makes up to two policy reads, and a new visitor's browser up to
 * seven preflights, which it then keeps for ten minutes.
 */

interface Bucket { start: number; count: number }
const buckets = new Map<string, Bucket>();

export function clearWebsiteLimits(): void {
  buckets.clear();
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
export function resolveInstallDayLimit(): number { return cap(process.env.ENGAGE_WEBSITE_RESOLVE_PER_INSTALL_DAY, 20_000); }
// Everybody who accepts analytics becomes a visitor (ADR-057), so these follow the number of consents, not of subscribers.
export function visitorCreateIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_CREATE_PER_IP, 30); }
export function visitorCreateInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_CREATE_PER_INSTALL_MIN, 300); }
export function visitorInstallDayLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_PER_INSTALL_DAY, 50_000); }
export function visitorValidateIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_VALIDATE_PER_IP, 60); }
export function visitorValidateInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_VISITOR_VALIDATE_PER_INSTALL_MIN, 120); }
export function consentReadIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_READ_PER_IP, 600); }
export function consentReadInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_READ_PER_INSTALL_MIN, 1200); }
export function consentWriteIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_WRITE_PER_IP, 30); }
export function consentWriteInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_CONSENT_WRITE_PER_INSTALL_MIN, 60); }
export function eventsWriteIpLimit(): number { return cap(process.env.ENGAGE_WEBSITE_EVENTS_PER_IP, 60); }
export function eventsWriteInstallMinuteLimit(): number { return cap(process.env.ENGAGE_WEBSITE_EVENTS_PER_INSTALL_MIN, 600); }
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

function allow(key: string, limit: number, now = Date.now()): boolean {
  if (buckets.size > 20_000) {
    for (const [k, v] of buckets) if (now - v.start >= 60_000) buckets.delete(k);
  }
  const cur = buckets.get(key);
  if (!cur || now - cur.start >= 60_000) {
    buckets.set(key, { start: now, count: 1 });
    return true;
  }
  cur.count += 1;
  return cur.count <= limit;
}

export function allowResolveIp(ip: string): boolean {
  return allow(`resolve:${ip}`, resolveIpLimit());
}

export function allowOptionsIp(ip: string): boolean {
  return allow(`options:${ip}`, optionsIpLimit());
}

/** Counts a failed key attempt. Returns false when this failure crosses the cap. */
export function noteKeyFailure(ip: string): boolean {
  return allow(`fail:${ip}`, failureIpLimit());
}

export function allowInstallMinute(installationId: string): boolean {
  return allow(`inst:${installationId}`, resolveInstallMinuteLimit());
}

export function allowVisitorCreateIp(ip: string): boolean {
  return allow(`visitor-create:${ip}`, visitorCreateIpLimit());
}

export function allowVisitorValidateIp(ip: string): boolean {
  return allow(`visitor-validate:${ip}`, visitorValidateIpLimit());
}

export function allowVisitorCreateInstall(installationId: string): boolean {
  return allow(`visitor-inst-create:${installationId}`, visitorCreateInstallMinuteLimit());
}

export function allowVisitorValidateInstall(installationId: string): boolean {
  return allow(`visitor-inst-validate:${installationId}`, visitorValidateInstallMinuteLimit());
}

export function allowConsentReadIp(ip: string): boolean {
  return allow(`consent-read:${ip}`, consentReadIpLimit());
}

export function allowConsentWriteIp(ip: string): boolean {
  return allow(`consent-write:${ip}`, consentWriteIpLimit());
}

export function allowConsentReadInstall(installationId: string): boolean {
  return allow(`consent-inst-read:${installationId}`, consentReadInstallMinuteLimit());
}

export function allowConsentWriteInstall(installationId: string): boolean {
  return allow(`consent-inst-write:${installationId}`, consentWriteInstallMinuteLimit());
}

export function allowEventsWriteIp(ip: string): boolean {
  return allow(`events-write:${ip}`, eventsWriteIpLimit());
}

export function allowEventsWriteInstall(installationId: string): boolean {
  return allow(`events-inst-write:${installationId}`, eventsWriteInstallMinuteLimit());
}

export function allowPushConfigIp(ip: string): boolean {
  return allow(`push-config:${ip}`, pushConfigIpLimit());
}

export function allowPushConfigInstall(installationId: string): boolean {
  return allow(`push-config-inst:${installationId}`, pushConfigInstallMinuteLimit());
}

export function allowPushSubscribeIp(ip: string): boolean {
  return allow(`push-subscribe:${ip}`, pushSubscribeIpLimit());
}

export function allowPushSubscribeInstall(installationId: string): boolean {
  return allow(`push-subscribe-inst:${installationId}`, pushSubscribeInstallMinuteLimit());
}

export function allowPushUnsubscribeIp(ip: string): boolean {
  return allow(`push-unsubscribe:${ip}`, pushUnsubscribeIpLimit());
}

export function allowPushUnsubscribeInstall(installationId: string): boolean {
  return allow(`push-unsubscribe-inst:${installationId}`, pushUnsubscribeInstallMinuteLimit());
}

export function allowPushStatusIp(ip: string): boolean {
  return allow(`push-status:${ip}`, pushStatusIpLimit());
}

export function allowPushStatusInstall(installationId: string): boolean {
  return allow(`push-status-inst:${installationId}`, pushStatusInstallMinuteLimit());
}

export function allowPushRenewIp(ip: string): boolean {
  return allow(`push-renew:${ip}`, pushRenewIpLimit());
}

export function allowPushRenewInstall(installationId: string): boolean {
  return allow(`push-renew-inst:${installationId}`, pushRenewInstallMinuteLimit());
}

export function allowPushClickIp(ip: string): boolean {
  return allow(`push-click:${ip}`, pushClickIpLimit());
}

export function allowPushReceiptIp(ip: string): boolean {
  return allow(`push-receipt:${ip}`, pushReceiptIpLimit());
}

/** Reading a website's look makes this server ask that website for a few files. */
export function allowBrandRead(installationId: string): boolean {
  return allow(`brand-read-inst:${installationId}`, cap(process.env.ENGAGE_WEBSITE_BRAND_READ_PER_INSTALL_MIN, 5));
}

export function allowPushTestSendInstall(installationId: string): boolean {
  return allow(`push-test-send-inst:${installationId}`, pushTestSendInstallMinuteLimit());
}

export function allowPopupFetchIp(ip: string): boolean {
  return allow(`popup-fetch:${ip}`, popupFetchIpLimit());
}
export function allowPopupFetchInstall(installationId: string): boolean {
  return allow(`popup-fetch-inst:${installationId}`, popupFetchInstallMinuteLimit());
}

export function allowPopupLeadIp(ip: string): boolean {
  return allow(`popup-lead:${ip}`, popupLeadIpLimit());
}
export function allowPopupLeadInstall(installationId: string): boolean {
  return allow(`popup-lead-inst:${installationId}`, popupLeadInstallMinuteLimit());
}

export function allowPopupPreviewLinkInstall(installationId: string): boolean {
  return allow(`popup-preview-link-inst:${installationId}`, popupPreviewLinkInstallMinuteLimit());
}
export function allowPopupPreviewFetchIp(ip: string): boolean {
  return allow(`popup-preview-fetch:${ip}`, popupPreviewFetchIpLimit());
}
export function allowPopupPreviewFetchInstall(installationId: string): boolean {
  return allow(`popup-preview-fetch-inst:${installationId}`, popupPreviewFetchInstallMinuteLimit());
}
