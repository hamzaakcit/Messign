import { mountCampaign, type CampaignFormat, type CampaignInstance, type LeadOutcome, type PushOptInOutcome } from './popupPlacement.js';
import { parsePopupDesignDocument } from './popupSchema.js';
import { AUTO_TRIGGER_TYPES, createTriggerWatcher, NEVER_AUTO_TRIGGER_TYPES, type TriggerHost } from './popupTriggers.js';
import type { PopupNode } from './popupSchema.js';
import type { PopupPreviewWire } from './schema.js';

/**
 * Campaign fetch + mount orchestration (Phase 8C). This is the only module that talks to the network or
 * to the host SDK's event queue — popupRender.ts and popupPlacement.ts stay pure DOM. `PopupHost` is
 * dependency-injected by runtime.ts the same way `BannerHost` wires banner.ts in (see onConsentBanner),
 * so this module has no idea whether it's really talking to `fetch` or to a test double.
 *
 * Interaction naming matches requirement §9's own list exactly, as five distinct event names reusing the
 * existing website-events pipeline (`enqueueEvent` in runtime.ts): `popup_impression`, `popup_click`,
 * `popup_dismiss`, `popup_open`, `popup_step`, `popup_convert` — not a parallel analytics system, the same consent gate,
 * batching, retry and server-side dedup/validation every other tracked event already goes through.
 */

export interface EligibleVariantWire {
  variantId: string;
  trafficWeight: number;
  versionId: string;
  format: string;
  designDocument: unknown;
}
export interface EligibleCampaignWire {
  campaignId: string;
  trigger: { type: string; [key: string]: unknown } | null;
  frequencyCaps: Record<string, unknown>;
  priority: number;
  /** Phase 8J A/B testing: always at least one element (see schema.ts's `PopupCampaignWire`). */
  variants: EligibleVariantWire[];
}
export type FetchCampaignsOutcome =
  | { kind: 'ok'; campaigns: EligibleCampaignWire[] }
  | { kind: 'unavailable' }
  | { kind: 'network' };

/**
 * Phase 8J: picks the variant a visitor sees, given their own stable, persisted `fraction` in `[0, 1)`
 * (`runtime.ts`'s `getVariantAssignment` — generated once per `(siteKey, campaignId)` and reused forever,
 * so the same visitor always lands in the same bucket across reloads). Weights are RELATIVE among exactly
 * the variants present here (the server already dropped anything not `running`/published — see
 * migration 166's comment on `traffic_weight`), never assumed to sum to 100: this normalizes by their own
 * sum. A non-positive total (every weight 0, which the admin UI should prevent but this must not crash on)
 * falls back to the first variant. Pure and host-free so it is unit-testable without mounting anything.
 */
export function pickVariant<T extends { trafficWeight: number }>(variants: T[], fraction: number): T {
  const total = variants.reduce((sum, v) => sum + Math.max(0, v.trafficWeight), 0);
  if (total <= 0) return variants[0]!;
  const target = Math.min(Math.max(fraction, 0), 1) * total;
  let cumulative = 0;
  for (const v of variants) {
    cumulative += Math.max(0, v.trafficWeight);
    if (target < cumulative) return v;
  }
  return variants[variants.length - 1]!;
}

/** Phase 8G client-side frequency state for one campaign, read fresh on every eligibility check — the
 * counterpart to `PopupFrequencyCaps` (server/src/engage/website/popupCampaigns.ts): the server has no
 * per-recipient send ledger for pop-ups (the same pull-model decision migration 154 already made for the
 * rest of this feature), so this state lives entirely in the browser (`runtime.ts`'s storage helpers). */
export interface PopupFrequencyState {
  sessionImpressions: number;
  dayImpressions: number;
  totalImpressions: number;
  /** Epoch ms of the most recent impression, or null if this campaign has never been shown here. */
  lastShownAt: number | null;
  /** Set once and permanent (until storage is cleared) by `suppressAfterDismiss`/`suppressAfterConversion`. */
  suppressed: boolean;
}

export interface PopupHost extends TriggerHost {
  fetchCampaigns(): Promise<FetchCampaignsOutcome>;
  reportEvent(name: string, category: 'analytics', properties: Record<string, unknown>): void;
  debug(message: string, fields?: Record<string, string | number | null>): void;
  getFrequencyState(campaignId: string): PopupFrequencyState;
  recordImpression(campaignId: string): void;
  recordSuppression(campaignId: string): void;
  /** Phase 8J: this visitor's stable, persisted `[0, 1)` fraction for this campaign's A/B experiment —
   * generated once (`runtime.ts`) and reused on every later fetch so the same visitor always lands in the
   * same variant bucket, including across page reloads and the debounced SPA-navigation `refresh()`. */
  getVariantAssignment(campaignId: string): number;
  /** Phase 8H: sends a form's answers and says what became of them. Never rejects. `submissionId` is the same for
   * every try from one shown pop-up, so a retry after a lost reply cannot save the answers twice. */
  submitLead(campaignId: string, versionId: string, fields: Record<string, string | boolean>, submissionId: string): Promise<LeadOutcome>;
  newSubmissionId(): string;
  /** Whether a pop-up with an `enable_push` button can lead anywhere for this browser now. Never asks for permission. */
  canOfferPush(): Promise<boolean>;
  /** The visitor pressed that button. Never rejects. `onAllowed`: they said yes, and the rest can take a while. A page that
   * still runs an older script never calls it. */
  enablePush(campaignId: string, onAllowed?: () => void): Promise<PushOptInOutcome>;
  /** The visitor closed an offer of notifications: no pop-up of this site offers them again for a while (ADR-048).
   * Both are missing when the page still runs a script from before PX-08 with this newer file (ADR-028, point 7). */
  restPush?(): void;
  pushResting?(): boolean;
}

function offersPush(node: PopupNode): boolean {
  const action = node.props.action as { type?: unknown } | undefined;
  return action?.type === 'enable_push' || (node.children ?? []).some(offersPush);
}

/** True when `state` still satisfies every cap `caps` configures. An unconfigured cap (key absent, or not
 * a number/boolean of the right shape) never excludes — only a cap the admin actually set can suppress a
 * campaign. Pure and host-free so it is unit-testable without mounting anything. */
export function isWithinFrequencyCaps(caps: Record<string, unknown>, state: PopupFrequencyState): boolean {
  if (state.suppressed) return false;
  const maxSession = caps.maxImpressionsPerSession;
  if (typeof maxSession === 'number' && state.sessionImpressions >= maxSession) return false;
  const maxDay = caps.maxImpressionsPerDay;
  if (typeof maxDay === 'number' && state.dayImpressions >= maxDay) return false;
  const maxVisitor = caps.maxImpressionsPerVisitor;
  if (typeof maxVisitor === 'number' && state.totalImpressions >= maxVisitor) return false;
  const cooldownMinutes = caps.cooldownMinutes;
  if (typeof cooldownMinutes === 'number' && state.lastShownAt !== null && Date.now() - state.lastShownAt < cooldownMinutes * 60_000) return false;
  return true;
}

const KNOWN_FORMATS = new Set<CampaignFormat>([
  'centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar', 'bottom_announcement_bar',
  'fullscreen_overlay', 'embedded_form', 'floating_button', 'multi_step',
]);

/** Where a pop-up sits on the page. Two never share a place, but a bar at the top or a form inside the page leaves
 * the window free: otherwise an announcement that is always there would keep every other pop-up away. */
const PLACE: Partial<Record<CampaignFormat, string>> = {
  top_announcement_bar: 'top', bottom_announcement_bar: 'bottom', floating_button: 'button', embedded_form: 'page',
};
/** `page`: every embedded form has its own slot in the page, so those never exclude each other. */
function placeTaken(format: CampaignFormat): boolean {
  const place = PLACE[format];
  if (place === 'page') return false;
  return Array.from(mounted.values()).some((instance) => PLACE[instance.format] === place);
}

let started = false;
const mounted = new Map<string, CampaignInstance>();
/** Trigger watchers currently waiting to fire, keyed by campaignId, so a repeat `refresh()` (debounced
 * SPA route-change re-check) does not register a second listener/timer for the same pending campaign. */
const pending = new Map<string, () => void>();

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

  // A campaign that was pending (waiting on its trigger) but is no longer in this fetch's eligible list
  // (paused, archived, or its schedule window closed) must stop waiting — otherwise a stale timer/listener
  // could still mount it later, after the server would no longer serve it.
  const stillEligible = new Set(outcome.campaigns.map((c) => c.campaignId));
  for (const [campaignId, cancel] of pending) {
    if (!stillEligible.has(campaignId)) {
      cancel();
      pending.delete(campaignId);
    }
  }

  // Asked once per pass and before the loop, so that the loop itself stays free of waiting (two passes can overlap).
  const pushWanted = JSON.stringify(outcome.campaigns.map((c) => c.variants)).includes('"enable_push"');
  const pushOffered = pushWanted && await host.canOfferPush();

  for (const wire of outcome.campaigns) {
    if (mounted.has(wire.campaignId) || pending.has(wire.campaignId)) continue;
    if (!isWithinFrequencyCaps(wire.frequencyCaps, host.getFrequencyState(wire.campaignId))) continue;
    const triggerType = wire.trigger?.type;
    if (!triggerType || NEVER_AUTO_TRIGGER_TYPES.has(triggerType)) continue;

    // Phase 8J: which variant this visitor sees is decided once per eligibility pass, from their own
    // stable per-campaign fraction — never re-rolled, so a `refresh()` mid-visit (SPA navigation) can only
    // ever confirm the same bucket, not flip the visitor into a different one.
    const variant = pickVariant(wire.variants, host.getVariantAssignment(wire.campaignId));
    if (!KNOWN_FORMATS.has(variant.format as CampaignFormat)) {
      host.debug('popups unknown format', { campaignId: wire.campaignId, format: variant.format });
      continue;
    }
    const doc = parsePopupDesignDocument(variant.designDocument);
    if (!doc) {
      host.debug('popups invalid document', { campaignId: wire.campaignId });
      continue;
    }
    const forPush = offersPush(doc.root);
    if (!pushOffered && forPush) {
      host.debug('popups push not available', { campaignId: wire.campaignId });
      continue;
    }

    // Phase 8G arbitration: never show a second campaign over one already on the page. Priority ordering
    // (highest first, enforced server-side in popupPublic.ts) means that among several campaigns whose
    // triggers fire at once, the first one reached here — and so the first to mount — is the
    // highest-priority one; a lower-priority campaign whose trigger fires later while one is still showing
    // is simply skipped, not queued to appear once the first is dismissed.
    const suppressAfterDismiss = wire.frequencyCaps.suppressAfterDismiss === true;
    const suppressAfterConversion = wire.frequencyCaps.suppressAfterConversion === true;
    const mount = (): void => {
      if (forPush && host.pushResting?.()) return; // another offer was closed while this one waited for its trigger
      if (placeTaken(variant.format as CampaignFormat)) {
        host.debug('popups arbitration skipped a lower-priority campaign', { campaignId: wire.campaignId });
        return;
      }
      const submissionId = host.newSubmissionId();
      let subscribed = false;
      const attribution = { campaignId: wire.campaignId, versionId: variant.versionId, variantId: variant.variantId };
      const instance = mountCampaign(
        { campaignId: wire.campaignId, versionId: variant.versionId, format: variant.format as CampaignFormat, designDocument: doc },
        {
          onImpression: () => {
            host.recordImpression(wire.campaignId);
            host.reportEvent('popup_impression', 'analytics', { ...attribution, format: variant.format });
          },
          onOpen: () => host.reportEvent('popup_open', 'analytics', attribution),
          onDismiss: () => {
            mounted.delete(wire.campaignId);
            if (suppressAfterDismiss) host.recordSuppression(wire.campaignId);
            if (forPush && !subscribed) host.restPush?.();
            host.reportEvent('popup_dismiss', 'analytics', attribution);
          },
          onAction: (action, _node, fields) => {
            const type = typeof action.type === 'string' ? action.type : 'unknown';
            // Closing is not a click: `onDismiss` reports it.
            const name = type === 'next_step' || type === 'previous_step' ? 'popup_step' : 'popup_click';
            if (type !== 'close') host.reportEvent(name, 'analytics', { ...attribution, action: type });
            if (type !== 'submit_form') return undefined;
            return host.submitLead(wire.campaignId, variant.versionId, fields ?? {}, submissionId).then((outcome) => {
              // Only a saved answer is a conversion: a visitor whose answers were lost is asked again.
              if (outcome === 'saved') {
                host.reportEvent('popup_convert', 'analytics', attribution);
                if (suppressAfterConversion) host.recordSuppression(wire.campaignId);
              }
              return outcome;
            });
          },
          onEnablePush: (onAllowed) => host.enablePush(wire.campaignId, onAllowed).then((outcome) => {
            if (outcome === 'subscribed') {
              subscribed = true;
              host.reportEvent('popup_convert', 'analytics', attribution);
              if (suppressAfterConversion) host.recordSuppression(wire.campaignId);
            }
            return outcome;
          }),
        },
      );
      mounted.set(wire.campaignId, instance);
    };

    if (AUTO_TRIGGER_TYPES.has(triggerType)) {
      mount();
      continue;
    }

    const watcher = createTriggerWatcher(wire.trigger!, host);
    if (!watcher) {
      host.debug('popups invalid trigger', { campaignId: wire.campaignId, type: triggerType });
      continue;
    }
    const cancel = watcher.start(() => {
      pending.delete(wire.campaignId);
      mount();
    });
    pending.set(wire.campaignId, cancel);
  }
}

/** Test-only: lets each test start from a clean slate without reloading the module. */
export function resetPopupsForTests(): void {
  started = false;
  mounted.clear();
  for (const cancel of pending.values()) cancel();
  pending.clear();
}

export type FetchPreviewOutcome = { kind: 'ok'; campaign: PopupPreviewWire } | { kind: 'unavailable' } | { kind: 'network' };

/** Preview-on-site host (§12 of the MVP journey): deliberately a different, much smaller surface than
 * `PopupHost` — a preview is never a real visitor, so there is no frequency state, no trigger watching
 * (triggers and arbitration are both already covered, tested, elsewhere; this path is only about render
 * fidelity on the real page), and no write path at all. `debug` is the only thing a preview can do besides
 * mount/unmount, mirroring pushTestSend.ts's "never writes a row, never appears in real metrics" rule. */
export interface PreviewPopupHost {
  fetchPreviewCampaign(campaignId: string): Promise<FetchPreviewOutcome>;
  debug(message: string, fields?: Record<string, string | number | null>): void;
}

let previewInstance: CampaignInstance | null = null;

/**
 * Shows one draft campaign immediately, bypassing trigger/audience/frequency entirely (an admin asking to
 * preview a specific draft wants to see it now, not wait on its trigger) — reusing the exact same
 * `mountCampaign` renderer a real visitor gets, per "don't build a parallel renderer." Nothing here reports
 * an event or submits a lead: `onAction`'s `submit_form` case is a no-op beyond the `debug` call and returns no
 * outcome, which popupPlacement.ts answers with the success message, so the admin sees the real success UX
 * with nothing recorded. At most one preview instance exists at a time — a second call replaces
 * the first rather than stacking two panels.
 */
export async function previewPopup(host: PreviewPopupHost, campaignId: string): Promise<void> {
  const outcome = await host.fetchPreviewCampaign(campaignId);
  if (outcome.kind !== 'ok') {
    host.debug('preview fetch failed', { result: outcome.kind });
    return;
  }
  const wire = outcome.campaign;
  if (!KNOWN_FORMATS.has(wire.format as CampaignFormat)) {
    host.debug('preview unknown format', { campaignId: wire.campaignId, format: wire.format });
    return;
  }
  const doc = parsePopupDesignDocument(wire.designDocument);
  if (!doc) {
    host.debug('preview invalid document', { campaignId: wire.campaignId });
    return;
  }
  previewInstance?.dismiss();
  previewInstance = mountCampaign(
    { campaignId: wire.campaignId, versionId: wire.versionId, format: wire.format as CampaignFormat, designDocument: doc },
    {
      onImpression: () => host.debug('preview impression', { campaignId: wire.campaignId }),
      onOpen: () => host.debug('preview open', { campaignId: wire.campaignId }),
      onDismiss: () => {
        previewInstance = null;
        host.debug('preview dismiss', { campaignId: wire.campaignId });
      },
      onAction: (action) => {
        const type = typeof action.type === 'string' ? action.type : 'unknown';
        host.debug('preview action', { campaignId: wire.campaignId, action: type });
      },
    },
  );
}

/** Test-only, mirrors resetPopupsForTests. */
export function resetPopupPreviewForTests(): void {
  previewInstance = null;
}
