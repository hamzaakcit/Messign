import { mountCampaign, type CampaignFormat, type CampaignInstance } from './popupPlacement.js';
import { parsePopupDesignDocument } from './popupSchema.js';

/**
 * Campaign fetch + mount orchestration (Phase 8C). This is the only module that talks to the network or
 * to the host SDK's event queue — popupRender.ts and popupPlacement.ts stay pure DOM. `PopupHost` is
 * dependency-injected by runtime.ts the same way `BannerHost` wires banner.ts in (see onConsentBanner),
 * so this module has no idea whether it's really talking to `fetch` or to a test double.
 *
 * Interaction naming matches requirement §9's own list exactly, as five distinct event names reusing the
 * existing website-events pipeline (`enqueueEvent` in runtime.ts): `popup_impression`, `popup_click`,
 * `popup_dismiss`, `popup_open`, `popup_step` — not a parallel analytics system, the same consent gate,
 * batching, retry and server-side dedup/validation every other tracked event already goes through.
 */

export interface EligibleCampaignWire {
  campaignId: string;
  versionId: string;
  format: string;
  trigger: { type: string } | null;
  designDocument: unknown;
}
export type FetchCampaignsOutcome =
  | { kind: 'ok'; campaigns: EligibleCampaignWire[] }
  | { kind: 'unavailable' }
  | { kind: 'network' };

export interface PopupHost {
  fetchCampaigns(): Promise<FetchCampaignsOutcome>;
  reportEvent(name: string, category: 'analytics', properties: Record<string, unknown>): void;
  debug(message: string, fields?: Record<string, string | number | null>): void;
}

const KNOWN_FORMATS = new Set<CampaignFormat>([
  'centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar', 'bottom_announcement_bar',
  'fullscreen_overlay', 'embedded_form', 'floating_button', 'multi_step',
]);
// Only what Phase 8B actually gives a trigger column meaning for — 8F adds the rest (exit_intent,
// scroll_depth, time_on_page, …) as new values this same check accepts without a code change here beyond
// widening this set, since the server already validates the full allowed list.
const AUTO_TRIGGER_TYPES = new Set(['page_load']);

let started = false;
const mounted = new Map<string, CampaignInstance>();

export async function initPopups(host: PopupHost): Promise<void> {
  if (started) {
    host.debug('ignored duplicate popups init');
    return;
  }
  started = true;
  await refresh(host);
}

/** Re-checks eligibility without re-mounting anything already on the page — the SPA-navigation hook
 * (runtime.ts's `onPage`) calls this, debounced, so a route change can surface a newly-eligible campaign
 * (e.g. one whose scheduled window just opened) without ever re-showing one already dismissed this visit. */
export async function refreshPopups(host: PopupHost): Promise<void> {
  if (!started) return;
  await refresh(host);
}

async function refresh(host: PopupHost): Promise<void> {
  const outcome = await host.fetchCampaigns();
  if (outcome.kind !== 'ok') {
    host.debug('popups fetch failed', { result: outcome.kind });
    return;
  }
  for (const wire of outcome.campaigns) {
    if (mounted.has(wire.campaignId)) continue;
    if (!wire.trigger || !AUTO_TRIGGER_TYPES.has(wire.trigger.type)) continue;
    if (!KNOWN_FORMATS.has(wire.format as CampaignFormat)) {
      host.debug('popups unknown format', { campaignId: wire.campaignId, format: wire.format });
      continue;
    }
    const doc = parsePopupDesignDocument(wire.designDocument);
    if (!doc) {
      host.debug('popups invalid document', { campaignId: wire.campaignId });
      continue;
    }
    const attribution = { campaignId: wire.campaignId, versionId: wire.versionId };
    const instance = mountCampaign(
      { campaignId: wire.campaignId, versionId: wire.versionId, format: wire.format as CampaignFormat, designDocument: doc },
      {
        onImpression: () => host.reportEvent('popup_impression', 'analytics', { ...attribution, format: wire.format }),
        onOpen: () => host.reportEvent('popup_open', 'analytics', attribution),
        onDismiss: () => {
          mounted.delete(wire.campaignId);
          host.reportEvent('popup_dismiss', 'analytics', attribution);
        },
        onAction: (action) => {
          const type = typeof action.type === 'string' ? action.type : 'unknown';
          const name = type === 'next_step' || type === 'previous_step' ? 'popup_step' : 'popup_click';
          host.reportEvent(name, 'analytics', { ...attribution, action: type });
        },
      },
    );
    mounted.set(wire.campaignId, instance);
  }
}

/** Test-only: lets each test start from a clean slate without reloading the module. */
export function resetPopupsForTests(): void {
  started = false;
  mounted.clear();
}
