import { fetchAPI } from '@/lib/apiCore';
import type { PopupDesignDocument } from '../../../sdk/src/popupSchema';

/** Tenant-admin website visitors. Mirrors the admin routes on /engage/website. */

export type WebsiteEnvironment = 'development' | 'staging' | 'production';
export type VisitorStatus = 'active' | 'expired' | 'revoked';
export type VisitorSort = 'created_at' | 'last_seen' | 'expires_at';

export interface WebsiteInstallation {
  id: string;
  label: string | null;
  origin: string;
  environment: WebsiteEnvironment;
  status: 'pending' | 'active' | 'disabled';
  /** `test`: pop-ups show only in enrolled test browsers and push campaigns wait. */
  mode: 'test' | 'live';
  verificationStatus: 'unverified' | 'verified' | 'expired';
}

export interface VisitorListItem {
  id: string;
  installationId: string;
  origin: string;
  label: string | null;
  environment: WebsiteEnvironment;
  createdAt: string;
  firstSeenAt: string;
  lastSeenAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
  status: VisitorStatus;
}

export interface VisitorDetail extends VisitorListItem {
  recoveryState: 'open' | 'closed';
  recoveryExpiresAt: string | null;
  revokedBy: string | null;
  deletesAt: string;
}

export interface VisitorListResult {
  visitors: VisitorListItem[];
  nextCursor: string | null;
}

export interface VisitorRevokeResult {
  id: string;
  status: 'revoked';
  revokedAt: string;
  revokedBy: string | null;
  alreadyRevoked: boolean;
}

export interface VisitorListQuery {
  limit?: number;
  cursor?: string | null;
  sort?: VisitorSort;
  installationId?: string | null;
  environment?: WebsiteEnvironment | null;
  status?: VisitorStatus | null;
  q?: string | null;
}

interface InstallationPayload extends WebsiteInstallation {
  keys?: unknown;
}

function installationOf(row: InstallationPayload): WebsiteInstallation {
  return {
    id: row.id,
    label: row.label,
    origin: row.origin,
    environment: row.environment,
    status: row.status,
    mode: row.mode,
    verificationStatus: row.verificationStatus,
  };
}

function visitorOf(row: VisitorListItem): VisitorListItem {
  return {
    id: row.id,
    installationId: row.installationId,
    origin: row.origin,
    label: row.label,
    environment: row.environment,
    createdAt: row.createdAt,
    firstSeenAt: row.firstSeenAt,
    lastSeenAt: row.lastSeenAt,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    status: row.status,
  };
}

function detailOf(row: VisitorDetail): VisitorDetail {
  return {
    ...visitorOf(row),
    recoveryState: row.recoveryState,
    recoveryExpiresAt: row.recoveryExpiresAt,
    revokedBy: row.revokedBy,
    deletesAt: row.deletesAt,
  };
}

export interface WebsiteInstallationList {
  installations: WebsiteInstallation[];
  /** The environment this server adds websites for. Null when adding websites is switched off on it. */
  environment: WebsiteEnvironment | null;
}

/** Installations for this organization. Key material on the payload is dropped before it reaches the screen. */
export async function listWebsiteInstallations(): Promise<WebsiteInstallationList> {
  const body = await fetchAPI<{ installations: InstallationPayload[]; environment?: WebsiteEnvironment | null }>('/engage/website/installations');
  return { installations: body.installations.map(installationOf), environment: body.environment ?? null };
}

export interface WebsiteSiteKey {
  id: string;
  prefix: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

/** One website as the Setup screen needs it. Keys carry their prefix only; the full key is returned once, on create. */
export interface WebsiteSetupDetail extends WebsiteInstallation {
  verificationExpiresAt: string | null;
  /** Where the proof that passed is, and is looked for again. Null when Messign cannot renew it by itself. */
  verificationMethod: 'dns' | 'file' | null;
  challengeExpiresAt: string | null;
  keys: WebsiteSiteKey[];
}

export interface WebsiteChallenge {
  challengeToken: string;
  expiresAt: string;
  dnsName: string;
  dnsValue: string;
  fileUrl: string;
}

export interface WebsiteVerificationCheck { passed: boolean; code: string }

const installationPath = (id: string, rest = ''): string => `/engage/website/installations/${encodeURIComponent(id)}${rest}`;
const post = <T>(path: string, body: unknown = {}): Promise<T> => fetchAPI<T>(path, { method: 'POST', body: JSON.stringify(body) });

export async function createWebsiteInstallation(input: { origin: string; environment: WebsiteEnvironment; label?: string }): Promise<WebsiteInstallation> {
  return installationOf(await post<InstallationPayload>('/engage/website/installations', input));
}

export async function getWebsiteSetup(id: string): Promise<WebsiteSetupDetail> {
  const row = await fetchAPI<WebsiteSetupDetail>(installationPath(id));
  return {
    ...installationOf(row),
    verificationExpiresAt: row.verificationExpiresAt,
    verificationMethod: row.verificationMethod ?? null,
    challengeExpiresAt: row.challengeExpiresAt,
    keys: row.keys.map((k) => ({ id: k.id, prefix: k.prefix, createdAt: k.createdAt, revokedAt: k.revokedAt, lastUsedAt: k.lastUsedAt })),
  };
}

/** Replaces any earlier code. The token is returned once. */
export const issueWebsiteChallenge = (id: string): Promise<WebsiteChallenge> => post(installationPath(id, '/verification'));
export const checkWebsiteVerification = (id: string, method: 'dns' | 'file'): Promise<WebsiteVerificationCheck> =>
  post(installationPath(id, '/verification/check'), { method });
export const activateWebsite = (id: string): Promise<unknown> => post(installationPath(id, '/activate'));
export const disableWebsite = (id: string): Promise<unknown> => post(installationPath(id, '/disable'));

export const setWebsiteMode = (id: string, mode: WebsiteInstallation['mode']): Promise<unknown> =>
  fetchAPI(installationPath(id, '/mode'), { method: 'PUT', body: JSON.stringify({ mode }) });

export interface TestBrowser { id: string; label: string | null; createdAt: string; revokedAt: string | null }

export async function listTestBrowsers(id: string): Promise<TestBrowser[]> {
  const { enrollments } = await fetchAPI<{ enrollments: TestBrowser[] }>(installationPath(id, '/enrollments'));
  return enrollments.map((e) => ({ id: e.id, label: e.label, createdAt: e.createdAt, revokedAt: e.revokedAt }));
}
/** The browser id is returned once. */
export async function addTestBrowser(id: string, label: string): Promise<string> {
  return (await post<{ browserId: string }>(installationPath(id, '/enrollments'), label ? { label } : {})).browserId;
}
export const removeTestBrowser = (id: string, enrollmentId: string): Promise<unknown> =>
  post(installationPath(id, `/enrollments/${encodeURIComponent(enrollmentId)}/revoke`));

/** Issues a key and revokes every earlier one, so a site has one working key. The full key is returned once. */
export async function issueWebsiteSiteKey(id: string): Promise<string> {
  return (await post<{ siteKey: string }>(installationPath(id, '/keys/rotate'))).siteKey;
}

/** One page of visitors. The caller supplies only filters the admin chose. */
export async function listWebsiteVisitors(params: VisitorListQuery = {}): Promise<VisitorListResult> {
  const sp = new URLSearchParams();
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.cursor) sp.set('cursor', params.cursor);
  if (params.sort) sp.set('sort', params.sort);
  if (params.installationId) sp.set('installationId', params.installationId);
  if (params.environment) sp.set('environment', params.environment);
  if (params.status) sp.set('status', params.status);
  if (params.q) sp.set('q', params.q);
  const qs = sp.toString();
  const body = await fetchAPI<VisitorListResult & { visitors: VisitorListItem[] }>(`/engage/website/visitors${qs ? `?${qs}` : ''}`);
  return { visitors: body.visitors.map(visitorOf), nextCursor: body.nextCursor };
}

/** One visitor. Extra credential fields on the payload are not copied. */
export async function getWebsiteVisitor(id: string): Promise<VisitorDetail> {
  return detailOf(await fetchAPI<VisitorDetail>(`/engage/website/visitors/${encodeURIComponent(id)}`));
}

export type ConsentPolicyStatus = 'draft' | 'published' | 'retired';
export type ConsentCategory = 'essential' | 'analytics' | 'personalization' | 'website_marketing';

export interface ConsentPolicyVersion {
  id: string;
  status: ConsentPolicyStatus;
  version: number | null;
  policyText: string;
  textHash: string | null;
  categories: string[];
  publishedAt: string | null;
  retiredAt: string | null;
}

export interface ConsentPolicyView {
  draft: ConsentPolicyVersion | null;
  published: ConsentPolicyVersion | null;
  versions: ConsentPolicyVersion[];
}

export interface ConsentDraftInput {
  policyText: string;
  categories: ConsentCategory[];
}

const CONSENT_CATEGORIES: readonly ConsentCategory[] = ['essential', 'analytics', 'personalization', 'website_marketing'];

function consentVersionOf(row: ConsentPolicyVersion): ConsentPolicyVersion {
  return {
    id: row.id,
    status: row.status,
    version: row.version,
    policyText: row.policyText,
    textHash: row.textHash,
    categories: row.categories.filter((category) => (CONSENT_CATEGORIES as readonly string[]).includes(category)),
    publishedAt: row.publishedAt,
    retiredAt: row.retiredAt,
  };
}

function consentViewOf(body: ConsentPolicyView): ConsentPolicyView {
  return {
    draft: body.draft ? consentVersionOf(body.draft) : null,
    published: body.published ? consentVersionOf(body.published) : null,
    versions: body.versions.map(consentVersionOf),
  };
}

/** The installation's draft, published policy, and numbered versions. */
export async function getConsentPolicy(installationId: string): Promise<ConsentPolicyView> {
  return consentViewOf(await fetchAPI<ConsentPolicyView>(`/engage/website/installations/${encodeURIComponent(installationId)}/consent-policy`));
}

/** Creates or replaces the working draft. Published and retired versions are not changed. */
export async function saveConsentDraft(installationId: string, input: ConsentDraftInput): Promise<ConsentPolicyView> {
  return consentViewOf(await fetchAPI<ConsentPolicyView>(`/engage/website/installations/${encodeURIComponent(installationId)}/consent-policy`, {
    method: 'PUT',
    body: JSON.stringify({ policyText: input.policyText, categories: input.categories }),
  }));
}

/** Publishes the current draft through the server's publish endpoint. */
export async function publishConsentPolicy(installationId: string): Promise<ConsentPolicyView> {
  return consentViewOf(await fetchAPI<ConsentPolicyView>(`/engage/website/installations/${encodeURIComponent(installationId)}/consent-policy/publish`, {
    method: 'POST',
    body: JSON.stringify({}),
  }));
}

export interface DayEventStats {
  name: string;
  count: number;
  uniqueVisitors: number;
}

export interface DayStats {
  day: string;
  events: DayEventStats[];
}

export interface EventsStatsView {
  installationId: string;
  from: string;
  to: string;
  days: DayStats[];
}

/** Daily event rollups for one installation, from the engage.website_event_daily_stats table. `from`/`to` are `YYYY-MM-DD`; the server defaults to the last 30 days and refuses a span over 92 days. */
export async function getWebsiteEventsStats(installationId: string, range: { from?: string; to?: string } = {}): Promise<EventsStatsView> {
  const sp = new URLSearchParams();
  if (range.from) sp.set('from', range.from);
  if (range.to) sp.set('to', range.to);
  const qs = sp.toString();
  return fetchAPI<EventsStatsView>(`/engage/website/installations/${encodeURIComponent(installationId)}/events/stats${qs ? `?${qs}` : ''}`);
}

/** `url`: the page this button opens. Without one it opens the notification's page. */
export interface PushAction { action: string; title: string; url?: string }

export type AudienceRule =
  | { all: true }
  | { new_visitors: { sinceDays: number } }
  | { returning_visitors: true }
  | { viewed_page: { pattern: string; withinDays: number } }
  | { performed_event: { name: string; withinDays: number } }
  | { did_not_perform_event: { name: string; withinDays: number } }
  // Pop-ups only: the page that is open now.
  | { current_page: { pattern: string } }
  | { referrer: { pattern: string } }
  | { device: { type: 'desktop' | 'mobile' | 'tablet' } }
  | { and: AudienceRule[] }
  | { or: AudienceRule[] };

export interface PushSendCounts { queued: number; sending: number; accepted: number; failed: number; clicked: number }

export type PushCampaignStatus = 'draft' | 'scheduled' | 'sending' | 'paused' | 'completed' | 'canceled';

/** `clickThroughRate` is clicks over sends the push service accepted (accepted + clicked), not over every
 * send queued — see server/src/engage/website/pushCampaigns.ts's ClickMetrics for why. `null` until at
 * least one send has been accepted. */
export interface PushClickMetrics {
  totalClicks: number;
  uniqueClickedSends: number;
  clickThroughRate: number | null;
  byAction: Record<string, number>;
}

/** Clicks of the notifications that went out. */
export interface PushTestFigures { sent: number; clicked: number }

/** Two texts in one campaign (PX-13). `a` and `b` are the test itself, `rest` is who waited for its result. */
export interface PushTest {
  title: string;
  body: string | null;
  percent: number;
  waitHours: number;
  a: PushTestFigures;
  b: PushTestFigures;
  rest: { waiting: number; a: PushTestFigures; b: PushTestFigures };
  /** When the clicks are compared. Null while the test is still going out, and once they were or the campaign stopped. */
  decidesAt: string | null;
  decidedAt: string | null;
  /** `winner` null: the figures did not show a better text. */
  result: { winner: 'a' | 'b' | null; a: PushTestFigures; b: PushTestFigures } | null;
  /** No winner then, but everything sent by now shows one. */
  laterWinner: 'a' | 'b' | null;
}

export interface PushCampaign {
  id: string;
  name: string;
  title: string;
  body: string | null;
  iconUrl: string | null;
  imageUrl: string | null;
  destinationUrl: string | null;
  actions: PushAction[];
  audienceRule: AudienceRule;
  status: PushCampaignStatus;
  /** Why the queued sends are not going out right now (the server's send switches); null when nothing holds them. */
  heldReason: 'send_mode_off' | 'send_mode_sandbox' | 'tenant_send_disabled' | 'website_off' | 'website_unverified' | 'website_test_mode' | null;
  /** Sends dropped, never attempted, because they were more than 24 hours overdue. */
  expiredSends: number;
  /** Null only for a draft without a time. */
  scheduledAt: string | null;
  timezone: string;
  /** The hour is meant on each visitor's own clock. */
  visitorTime: boolean;
  /** Left out: these subscribers already got as many campaigns that week as the website allows. */
  limitedSends: number;
  /** Waiting for the end of the visitor's quiet hours. */
  quietSends: number;
  createdAt: string;
  sendCounts: PushSendCounts;
  clicks: PushClickMetrics;
  /** What browsers reported: `received` means the browser got it and was told to show it, not that anyone saw it. */
  receipts: { received: number; closed: number };
  /** Null, or missing from an older server: one text. */
  test?: PushTest | null;
}

export interface CreatePushCampaignInput {
  name: string;
  title: string;
  body?: string;
  iconUrl?: string;
  imageUrl?: string;
  destinationUrl?: string;
  actions?: PushAction[];
  audienceRule?: AudienceRule;
  scheduledAt?: string;
  timezone?: string;
  /** `scheduledAt` is an hour in `timezone`, and each visitor gets it at that hour on their own clock. */
  visitorTime?: boolean;
  /** A second text for a part of the audience. Left out: one text. */
  test?: { title: string; body?: string; percent: number; waitHours: number };
  idempotencyKey?: string;
}

/** The installation's push campaigns, newest first. */
export async function listPushCampaigns(installationId: string): Promise<PushCampaign[]> {
  const body = await fetchAPI<{ campaigns: PushCampaign[] }>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-campaigns`);
  return body.campaigns;
}

/** One campaign with its current, live send counts. */
export async function getPushCampaign(installationId: string, campaignId: string): Promise<PushCampaign> {
  return fetchAPI<PushCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-campaigns/${encodeURIComponent(campaignId)}`);
}

const pushCampaignPath = (installationId: string, campaignId = '', tail = ''): string => (
  `/engage/website/installations/${encodeURIComponent(installationId)}/push-campaigns${campaignId && `/${encodeURIComponent(campaignId)}`}${tail}`);

/** Keeps the content as a draft, a new one or `draftId`. Nothing is sent. */
export async function savePushDraft(installationId: string, input: CreatePushCampaignInput, draftId: string | null): Promise<PushCampaign> {
  if (draftId) return fetchAPI<PushCampaign>(pushCampaignPath(installationId, draftId), { method: 'PUT', body: JSON.stringify(input) });
  const made = await fetchAPI<{ campaign: PushCampaign }>(pushCampaignPath(installationId), { method: 'POST', body: JSON.stringify({ ...input, draft: true }) });
  return made.campaign;
}

export async function deletePushDraft(installationId: string, draftId: string): Promise<void> {
  await fetchAPI(pushCampaignPath(installationId, draftId), { method: 'DELETE' });
}

/** Sends a draft, or schedules it when it has a time. The server does this once per draft. */
export async function sendPushDraft(installationId: string, draftId: string): Promise<{ campaign: PushCampaign; recipientsQueued: number }> {
  return fetchAPI<{ campaign: PushCampaign; recipientsQueued: number }>(pushCampaignPath(installationId, draftId, '/send'), { method: 'POST', body: JSON.stringify({}) });
}

export interface PushText { name: string; title: string; body: string; buttons: string[] }

/** Texts to choose from, written by the AI from a description. Nothing is saved. */
export async function proposePushTexts(installationId: string, input: { brief: string; language: 'tr' | 'en' }): Promise<{ versions: PushText[]; leftOut: number }> {
  return fetchAPI<{ versions: PushText[]; leftOut: number }>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-ai-texts`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** `atLimit`: how many of them are left out by the weekly limit. `quiet`: how many of the others get it after their quiet hours. */
export interface PushEstimate { estimate: number; atLimit: number; quiet: number }

/** How many active subscriptions a rule currently matches — a live count, not a snapshot, meant to be
 * shown before creating (and, for an unscheduled campaign, immediately sending) it. */
export async function estimatePushAudience(
  installationId: string, input: Pick<CreatePushCampaignInput, 'audienceRule' | 'scheduledAt' | 'timezone' | 'visitorTime'>,
): Promise<PushEstimate> {
  return fetchAPI<PushEstimate>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-audience-estimate`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** Quiet hours and the weekly limit of one website's push campaigns. `timeZone` is used for visitors whose own is not known. */
export interface PushLimits { quietHours: { start: string; end: string } | null; weeklyMax: number | null; timeZone: string }

const pushLimitsPath = (installationId: string): string => `/engage/website/installations/${encodeURIComponent(installationId)}/push-limits`;
export const pushLimitsKey = (installationId: string): string[] => ['engage', 'website', 'push-limits', installationId];
export async function getPushLimits(installationId: string): Promise<PushLimits> {
  return fetchAPI<PushLimits>(pushLimitsPath(installationId));
}
export async function savePushLimits(installationId: string, limits: Omit<PushLimits, 'timeZone'>): Promise<PushLimits> {
  return fetchAPI<PushLimits>(pushLimitsPath(installationId), { method: 'PUT', body: JSON.stringify(limits) });
}

export interface PushOptInSteps {
  shown: number;
  pressed: number;
  ends: Record<'subscribed' | 'refused' | 'unanswered' | 'home_screen' | 'no_file' | 'failed' | 'unknown', number>;
}
export interface PushOptIn {
  days: number;
  askAgainDays: number;
  subscribers: { now: number; added: number; ended: number; renewed: number };
  total: PushOptInSteps;
  popups: Array<PushOptInSteps & { campaignId: string; name: string }>;
  ownButton: PushOptInSteps | null;
}
const pushOptInPath = (installationId: string): string => `/engage/website/installations/${encodeURIComponent(installationId)}/push-opt-in`;
/** Without `days`: every period of this website. */
export const pushOptInKey = (installationId: string, days?: number): Array<string | number> => ['engage', 'website', 'push-opt-in', installationId, ...(days ? [days] : [])];
export async function getPushOptIn(installationId: string, days: number): Promise<PushOptIn> {
  return fetchAPI<PushOptIn>(`${pushOptInPath(installationId)}?days=${days}`);
}
/** What the shop's own code has to say for an event: shown to people who copy it, so it must be what the website script takes. */
export const trackCode = (event: string): string => `Messign('track', { name: '${event}' });`;

/** A journey with one push behind one switch: the welcome push (PX-09) and the cart reminder (PX-10). */
export interface ReadyPush {
  on: boolean;
  journeyId: string | null;
  content: { title: string; body: string | null; destinationUrl: string | null; iconUrl: string | null; imageUrl: string | null } | null;
  /** False once someone made more of it in Journeys: then its text is changed there. */
  simple: boolean;
  results: { waiting: number; sent: number; received: number; clicked: number; notSent: number };
  heldReason: PushCampaign['heldReason'];
}
export type ReadyPushInput = Omit<SendTestPushInput, 'subscriptionId'>;
export const welcomePushKey = (installationId: string) => ['engage', 'website', 'push-welcome', installationId] as const;
const welcomePushPath = (installationId: string) => `/engage/website/installations/${encodeURIComponent(installationId)}/push-welcome`;
export const getWelcomePush = (installationId: string): Promise<ReadyPush> => fetchAPI<ReadyPush>(welcomePushPath(installationId));
/** Switches it on with this text, or changes the text of the one that is on. */
export const saveWelcomePush = (installationId: string, content: ReadyPushInput): Promise<ReadyPush> =>
  fetchAPI<ReadyPush>(welcomePushPath(installationId), { method: 'PUT', body: JSON.stringify(content) });
export const stopWelcomePush = (installationId: string): Promise<ReadyPush> =>
  fetchAPI<ReadyPush>(`${welcomePushPath(installationId)}/stop`, { method: 'POST', body: JSON.stringify({}) });

export interface CartReminder extends ReadyPush {
  /** Minutes after the visitor's last sign of life. Null: never made. */
  afterMinutes: number | null;
  /** When the website last reported a cart and an order; null: not in the last 30 days. */
  reports: { cart: string | null; order: string | null };
  /** Carts that were ordered, or emptied, before their reminder went out. */
  closedFirst: number;
}
export const cartReminderKey = (installationId: string) => ['engage', 'website', 'push-cart', installationId] as const;
const cartReminderPath = (installationId: string) => `/engage/website/installations/${encodeURIComponent(installationId)}/push-cart`;
export const getCartReminder = (installationId: string): Promise<CartReminder> => fetchAPI<CartReminder>(cartReminderPath(installationId));
export const saveCartReminder = (installationId: string, content: ReadyPushInput & { afterMinutes: number }): Promise<CartReminder> =>
  fetchAPI<CartReminder>(cartReminderPath(installationId), { method: 'PUT', body: JSON.stringify(content) });
export const stopCartReminder = (installationId: string): Promise<CartReminder> =>
  fetchAPI<CartReminder>(`${cartReminderPath(installationId)}/stop`, { method: 'POST', body: JSON.stringify({}) });

export async function savePushAskAgain(installationId: string, askAgainDays: number): Promise<{ askAgainDays: number }> {
  return fetchAPI<{ askAgainDays: number }>(pushOptInPath(installationId), { method: 'PUT', body: JSON.stringify({ askAgainDays }) });
}

/** Stops every send still queued. One already sent, failed, or clicked is left as it is. */
export async function cancelPushCampaign(installationId: string, campaignId: string): Promise<PushCampaign> {
  return fetchAPI<PushCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-campaigns/${encodeURIComponent(campaignId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

/** Stops new sends from being dispatched; what's already queued stays queued, untouched, until resumed. */
export async function pausePushCampaign(installationId: string, campaignId: string): Promise<PushCampaign> {
  return fetchAPI<PushCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-campaigns/${encodeURIComponent(campaignId)}/pause`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

/** Lets the remaining queued sends be claimed again — consent and subscription eligibility are revalidated
 * for each one at that point, same as any other send. */
export async function resumePushCampaign(installationId: string, campaignId: string): Promise<PushCampaign> {
  return fetchAPI<PushCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-campaigns/${encodeURIComponent(campaignId)}/resume`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export interface PushTestSendCandidate { id: string; browserHint: string | null; createdAt: string; lastDeliveredAt: string | null }

/** Recent active subscriptions for this installation, for the "send a test to" picker — never the
 * endpoint or keys, just enough to recognize one's own browser. */
export async function listPushTestSendCandidates(installationId: string): Promise<PushTestSendCandidate[]> {
  const body = await fetchAPI<{ candidates: PushTestSendCandidate[] }>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-test-candidates`);
  return body.candidates;
}

export interface SendTestPushInput {
  subscriptionId: string;
  title: string;
  body?: string;
  iconUrl?: string;
  imageUrl?: string;
  destinationUrl?: string;
  actions?: PushAction[];
}

/** `testId` follows the test with getTestPushProgress; null when this server cannot follow it. */
export interface TestSendResult { status: 'accepted' | 'failed'; code?: string; testId: string | null }

export interface TestPushProgress { receivedAt: string | null; clickedAt: string | null; closedAt: string | null }

/** What the browser has reported about one test so far. */
export async function getTestPushProgress(installationId: string, testId: string): Promise<TestPushProgress> {
  return fetchAPI<TestPushProgress>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-tests/${encodeURIComponent(testId)}`);
}

/** Sends once, directly, to one chosen subscription — never queued, never counted in a real campaign's
 * sendCounts or click metrics. */
export async function sendTestPushNotification(installationId: string, input: SendTestPushInput): Promise<TestSendResult> {
  return fetchAPI<TestSendResult>(`/engage/website/installations/${encodeURIComponent(installationId)}/push-test-send`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Pop-up campaigns (Phase 8B lifecycle API, 8D editor)
// ---------------------------------------------------------------------------------------------------------------

export type PopupCampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'archived';
export type PopupFormat =
  | 'centered_modal' | 'slide_in' | 'floating_notification' | 'top_announcement_bar' | 'bottom_announcement_bar'
  | 'fullscreen_overlay' | 'embedded_form' | 'floating_button' | 'multi_step';

export interface PopupVersion {
  id: string;
  version: number;
  /** Optimistic-concurrency token (migration 163) — a plain counter the server increments by 1 on every
   * accepted save, never a timestamp. Pass the value last read back as `expectedRevision` on the next save. */
  revision: number;
  format: PopupFormat;
  designDocument: PopupDesignDocument;
  createdVia: 'manual' | 'ai_draft';
  createdAt: string;
  /** Display/audit only — not part of the concurrency contract (see `revision`). */
  updatedAt: string;
  publishedAt: string | null;
  isDraft: boolean;
  isCurrent: boolean;
}
/** Phase 8J: one arm of a campaign's A/B experiment. `trafficWeight` is a RELATIVE share among the
 * campaign's currently `running` variants — it need not sum to 100 across them. */
export interface PopupVariant {
  id: string;
  name: string;
  trafficWeight: number;
  status: 'running' | 'paused' | 'completed';
  isWinner: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
  draft: PopupVersion;
  current: PopupVersion | null;
}
/** Same shapes as `popupCampaigns.ts` on the server, which validates them. */
export type PopupTrigger = { type: string; afterSeconds?: number; percent?: number; minPages?: number; pattern?: string; eventName?: string; inactivityMinutes?: number };
export interface PopupFrequencyCaps {
  maxImpressionsPerSession?: number;
  maxImpressionsPerDay?: number;
  maxImpressionsPerVisitor?: number;
  cooldownMinutes?: number;
  suppressAfterConversion?: boolean;
  suppressAfterDismiss?: boolean;
}
export interface PopupDisplaySettings { audienceRule?: AudienceRule; trigger?: PopupTrigger; frequencyCaps?: PopupFrequencyCaps; priority?: number }
export interface PopupCampaign {
  id: string;
  name: string;
  status: PopupCampaignStatus;
  audienceRule: AudienceRule;
  trigger: PopupTrigger;
  frequencyCaps: PopupFrequencyCaps;
  /** The higher number is shown when two pop-ups want to open at the same time. */
  priority: number;
  scheduledAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** The campaign's primary ("Control") variant's draft/current — kept for every caller that predates
   * variants and never passes a variantId. */
  draft: PopupVersion;
  current: PopupVersion | null;
  variants: PopupVariant[];
}
/** The look of one website (PX-03): what a person saved, or what was read from the site as a proposal. */
export interface BrandLook {
  background: string; text: string; accent: string; button: string; buttonText: string;
  corners: 'square' | 'soft' | 'round';
  font: 'modern' | 'elegant' | 'friendly' | 'condensed';
  logoUrl: string | null;
  iconUrl: string | null;
}
export interface BrandProposal { look: BrandLook; found: { colors: boolean; font: boolean; logo: boolean } }

export async function getBrandLook(installationId: string): Promise<BrandLook | null> {
  return (await fetchAPI<{ look: BrandLook | null }>(installationPath(installationId, '/brand-look'))).look;
}
export async function saveBrandLook(installationId: string, look: BrandLook | null): Promise<BrandLook | null> {
  return (await fetchAPI<{ look: BrandLook | null }>(installationPath(installationId, '/brand-look'), { method: 'PUT', body: JSON.stringify({ look }) })).look;
}
/** Reads the website's home page. Saves nothing. */
export async function readBrandLook(installationId: string): Promise<BrandProposal> {
  return post<BrandProposal>(installationPath(installationId, '/brand-look/read'));
}

export interface CreatePopupCampaignInput {
  name: string;
  format: PopupFormat;
  designDocument?: PopupDesignDocument;
  trigger?: PopupTrigger;
  audienceRule?: AudienceRule;
  frequencyCaps?: PopupFrequencyCaps;
  /** Start with the website's saved look, if there is one. */
  useBrandLook?: boolean;
}
export interface CreatePopupVariantInput { name: string }
export interface UpdatePopupVariantInput { name?: string; trafficWeight?: number }

export async function listPopupCampaigns(installationId: string): Promise<PopupCampaign[]> {
  const body = await fetchAPI<{ campaigns: PopupCampaign[] }>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns`);
  return body.campaigns;
}
export async function getPopupCampaign(installationId: string, campaignId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}`);
}
export async function createPopupCampaign(installationId: string, input: CreatePopupCampaignInput): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
/** What the marketer asked for. */
/** What a pop-up is for and who it is for (PX-15). The description says it too; these also decide what the pop-up can do. */
export type AiPopupGoal = 'email' | 'code' | 'push' | 'cart';
export type AiPopupAudience = 'new' | 'returning';
export interface AiPopupRequest {
  brief: string; language: 'tr' | 'en'; link?: string; imageUrl?: string | null; goal?: AiPopupGoal | null; audience?: AiPopupAudience | null;
  /** Take the tone from headlines this website published before. */
  useVoice?: boolean;
}
/** The parts of a version that can be changed by themselves. */
export type AiPopupPiece = 'heading' | 'text' | 'button' | 'eyebrow' | 'note' | 'success' | 'picture';
/** One version that AI made (PX-04). Not saved anywhere: `idea`, `changes` and `basis` go back to the server as they came. */
export interface AiPopupVersion {
  name: string; format: PopupFormat; document: PopupDesignDocument; trigger: PopupTrigger; endsAt: string | null;
  idea: Record<string, unknown>; changes: string[];
  /** Both are missing from a server older than PX-15. */
  basis?: { brief: string; goal: AiPopupGoal | null; audience: AiPopupAudience | null; imageUrl: string | null };
  pieces?: AiPopupPiece[];
}
export interface AiShoppingDay { id: string; name: string; when: string | null; about: string; sale: boolean; line: string }
/** The days that can be chosen, and the published lines that the tone would come from. */
export async function getPopupAiForm(installationId: string): Promise<{ days: AiShoppingDay[]; voice: string[] }> {
  return fetchAPI(installationPath(installationId, '/popup-ai/form'));
}
/** Three ideas without a description. Three requests to the model, and nothing is saved. */
export async function surprisePopupsWithAi(installationId: string, input: { language: 'tr' | 'en'; round: number; useVoice?: boolean }): Promise<{ versions: AiPopupVersion[]; leftOut: number }> {
  return post(installationPath(installationId, '/popup-ai/surprise'), input);
}
/** One piece of a version. The server refuses the change when anything else would move. */
export async function changePopupPieceWithAi(
  installationId: string, input: AiPopupRequest & Pick<AiPopupVersion, 'idea' | 'changes'> & { piece: AiPopupPiece; wish?: string; picture?: string },
): Promise<{ version: AiPopupVersion; unchanged: boolean }> {
  return post(installationPath(installationId, '/popup-ai/piece'), input);
}
/** Other words for one component in the editor. Only the words come back; nothing is saved. */
export async function rewritePopupWordsWithAi(
  installationId: string, input: { language: 'tr' | 'en'; piece: 'heading' | 'text' | 'button'; words: string; around: string; wish: string; useVoice?: boolean },
): Promise<{ words: string; unchanged: boolean }> {
  return post(installationPath(installationId, '/popup-ai/rewrite'), input);
}
export async function proposePopupsWithAi(installationId: string, input: AiPopupRequest): Promise<{ versions: AiPopupVersion[]; leftOut: number }> {
  return post(installationPath(installationId, '/popup-ai/versions'), input);
}
export async function changePopupWithAi(installationId: string, input: AiPopupRequest & Pick<AiPopupVersion, 'idea' | 'changes'> & { change: string }): Promise<{ version: AiPopupVersion; unchanged: boolean }> {
  return post(installationPath(installationId, '/popup-ai/change'), input);
}
/** Saves the chosen version as a new draft campaign. */
export async function draftPopupWithAi(installationId: string, input: AiPopupRequest & Pick<AiPopupVersion, 'idea' | 'changes'>): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/ai-draft`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
/** When, to whom and how often a pop-up shows. Applies at once, also to a live campaign; a left-out field stays. */
export async function updatePopupDisplaySettings(installationId: string, campaignId: string, settings: PopupDisplaySettings): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/settings`, {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
export async function listPopupCampaignVersions(installationId: string, campaignId: string, variantId?: string): Promise<PopupVersion[]> {
  const body = await fetchAPI<{ versions: PopupVersion[] }>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/versions${variantId ? `?variantId=${encodeURIComponent(variantId)}` : ''}`);
  return body.versions;
}
/** Autosave/explicit-save both call this — it only ever touches the campaign's one open draft (ADR-027);
 * the published, live version never changes until an explicit `publishPopupDraft` call. `expectedRevision`
 * is the optimistic-concurrency token (migration 163): pass the draft's own `revision` as last read, and
 * the server refuses (409 `draft_conflict`) rather than overwrites if someone else has saved since. A
 * timestamp is deliberately not used here — two distinct accepted saves could share one. `expectedDraftId`
 * must be passed together with it — the draft's own `id` as last read — since `revision` resets to 1 on
 * every new draft row (after a publish rotation) and is not by itself unique across rows. */
export async function savePopupDraft(
  installationId: string, campaignId: string,
  input: { format?: PopupFormat; designDocument?: PopupDesignDocument; expectedRevision?: number; expectedDraftId?: string; variantId?: string },
): Promise<PopupVersion> {
  return fetchAPI<PopupVersion>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/draft`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
export async function publishPopupDraft(installationId: string, campaignId: string, variantId?: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/publish`, {
    method: 'POST',
    body: JSON.stringify(variantId ? { variantId } : {}),
  });
}
export async function archivePopupCampaign(installationId: string, campaignId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/archive`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
export async function schedulePopupCampaign(installationId: string, campaignId: string, input: { scheduledAt: string; endsAt?: string }): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/schedule`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
export async function unschedulePopupCampaign(installationId: string, campaignId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/unschedule`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
export async function activatePopupCampaign(installationId: string, campaignId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/activate`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
export async function pausePopupCampaign(installationId: string, campaignId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/pause`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
/** "Preview on site" (pre-publish test/preview): a signed, short-lived link to the installation's own real
 * origin that shows this campaign's current draft exactly as the SDK renders it, bypassing publish status,
 * schedule, trigger and audience. */
export async function createPopupPreviewLink(installationId: string, campaignId: string, variantId?: string): Promise<{ url: string; expiresInSeconds: number }> {
  return fetchAPI<{ url: string; expiresInSeconds: number }>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/preview-link`, {
    method: 'POST',
    body: JSON.stringify(variantId ? { variantId } : {}),
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Pop-up A/B testing variants (Phase 8J) — every arm of a campaign's experiment. Each call returns the whole
// campaign (with its full `variants[]`), same as the lifecycle calls above, so the caller can just replace its
// cached campaign with the response.
// ---------------------------------------------------------------------------------------------------------------

/** Creates a new variant, seeded from the campaign's primary variant's current content. */
export async function createPopupVariant(installationId: string, campaignId: string, input: CreatePopupVariantInput): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/variants`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
/** Renames a variant and/or changes its relative traffic weight. Never touches status/isWinner. */
export async function updatePopupVariant(installationId: string, campaignId: string, variantId: string, input: UpdatePopupVariantInput): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/variants/${encodeURIComponent(variantId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
/** Stops serving this variant to new visitors (its traffic is redistributed among the rest). */
export async function pausePopupVariant(installationId: string, campaignId: string, variantId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/variants/${encodeURIComponent(variantId)}/pause`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
/** Resumes serving a paused variant. */
export async function resumePopupVariant(installationId: string, campaignId: string, variantId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/variants/${encodeURIComponent(variantId)}/resume`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
/** Ends the experiment: promotes one variant to sole, full-traffic survivor and marks every other variant
 * of this campaign completed (weight 0, excluded from serving, kept for its own historical stats). */
export async function selectPopupVariantWinner(installationId: string, campaignId: string, variantId: string): Promise<PopupCampaign> {
  return fetchAPI<PopupCampaign>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/variants/${encodeURIComponent(variantId)}/select-winner`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Pop-up results (Phase 8I, extended Phase 8J) — campaign analytics + captured leads. The campaign-level stats
// are lifetime totals, not a time series ("basic" MVP analytics is a dashboard number, not a chart) — the
// separate timeseries call below is the chart-ready daily breakdown added in 8J. No attributed-revenue number
// exists anywhere here, on purpose: no reliable purchase event exists yet for a real tenant.
// ---------------------------------------------------------------------------------------------------------------

export interface PopupVariantStats {
  variantId: string;
  name: string;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  /** Shown pop-ups that ended in a saved form, among visitors who accepted analytics. */
  conversions: number;
  conversionRate: number;
}
export interface PopupCampaignAssist { campaignId: string; campaignName: string; assistCount: number }
export interface PopupCampaignStats {
  campaignId: string;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  /** Shown pop-ups that ended in a saved form, among visitors who accepted analytics. */
  conversions: number;
  conversionRate: number;
  variants: PopupVariantStats[];
  /** The variant that is clearly better than every other one, by its conversion rate. Null: the figures do not show one. */
  clearWinner?: string | null;
  /** How many of this campaign's own leads were submitted by a visitor who saw a different campaign's
   * pop-up first (a raw touch count, not a revenue or weighted-credit model — see the file header). */
  assistedLeadCount: number;
  assistedByOtherCampaigns: PopupCampaignAssist[];
}
/** What became of a form's email permission box (PX-11). Null: the form had none. */
export type EmailPermission = 'given' | 'already_given' | 'not_ticked' | 'no_address' | 'unsubscribed';
export interface PopupLead {
  id: string;
  versionId: string;
  profileId: string;
  fields: Record<string, string | boolean>;
  createdAt: string;
  emailPermission: EmailPermission | null;
}
/** The journey that sends a discount code to whoever answers a pop-up. `asks`: what its form asks for. */
export interface SignupCode { asks: { email: boolean; permission: boolean }; journey: { id: string; running: boolean } | null; entered: number; codes: number }
export const signupCodeKey = (installationId: string, campaignId: string) => ['engage', 'website', 'popup-campaigns', installationId, campaignId, 'signup-code'] as const;
const signupCodePath = (installationId: string, campaignId: string) =>
  `/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/signup-code`;
export const getSignupCode = (installationId: string, campaignId: string): Promise<SignupCode> => fetchAPI<SignupCode>(signupCodePath(installationId, campaignId));
/** Makes the emails that are missing and the journey, as drafts. */
export const setUpSignupCode = (installationId: string, campaignId: string, input: { listId: string; reminderDays: number | null }): Promise<SignupCode> =>
  fetchAPI<SignupCode>(signupCodePath(installationId, campaignId), { method: 'POST', body: JSON.stringify(input) });

export interface PopupStatsDay {
  date: string;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  /** Shown pop-ups that ended in a saved form, among visitors who accepted analytics. */
  conversions: number;
  conversionRate: number;
}

export interface PopupTriggerTypeStats {
  triggerType: string;
  campaignCount: number;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  /** Shown pop-ups that ended in a saved form, among visitors who accepted analytics. */
  conversions: number;
  conversionRate: number;
}
export interface PopupAudienceKindStats {
  audienceKind: string;
  campaignCount: number;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  /** Shown pop-ups that ended in a saved form, among visitors who accepted analytics. */
  conversions: number;
  conversionRate: number;
}
export interface PopupAnalyticsSummary {
  byTriggerType: PopupTriggerTypeStats[];
  byAudienceKind: PopupAudienceKindStats[];
}

export async function getPopupCampaignStats(installationId: string, campaignId: string): Promise<PopupCampaignStats> {
  return fetchAPI<PopupCampaignStats>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/stats`);
}
export async function listPopupLeads(installationId: string, campaignId: string): Promise<PopupLead[]> {
  const body = await fetchAPI<{ leads: PopupLead[] }>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/leads`);
  return body.leads;
}
export async function getPopupCampaignTimeseries(installationId: string, campaignId: string, opts: { days?: number; variantId?: string } = {}): Promise<PopupStatsDay[]> {
  const params = new URLSearchParams();
  if (opts.days !== undefined) params.set('days', String(opts.days));
  if (opts.variantId !== undefined) params.set('variantId', opts.variantId);
  const qs = params.toString();
  const body = await fetchAPI<{ days: PopupStatsDay[] }>(
    `/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/${encodeURIComponent(campaignId)}/stats/timeseries${qs ? `?${qs}` : ''}`,
  );
  return body.days;
}
export async function getPopupAnalyticsSummary(installationId: string): Promise<PopupAnalyticsSummary> {
  return fetchAPI<PopupAnalyticsSummary>(`/engage/website/installations/${encodeURIComponent(installationId)}/popup-campaigns/analytics-summary`);
}

// ---------------------------------------------------------------------------------------------------------------
// Pop-up templates (Phase 8E, PX-05): a fixed library, in the look and with the address of one website.
// ---------------------------------------------------------------------------------------------------------------

export type PopupTemplateCategory = 'acquisition' | 'conversion' | 'engagement' | 'retention' | 'occasions';

export interface PopupTemplate {
  id: string;
  category: PopupTemplateCategory;
  name: string;
  description: string;
  language?: 'tr' | 'en';
  format: PopupFormat;
  document: PopupDesignDocument;
  trigger?: PopupTrigger;
  audienceRule?: AudienceRule;
  frequencyCaps?: PopupFrequencyCaps;
  /** What is only an example in it and has to be replaced. */
  check?: string;
  /** The day it is for, for a shopping day. */
  when?: string;
}

/** `colours`: the shop's saved look, or the colours each template was made with. `hasLook`: there is a saved look. */
export async function listPopupTemplates(installationId: string, options: { language: 'tr' | 'en'; colours: 'shop' | 'template' }): Promise<{ templates: PopupTemplate[]; hasLook?: boolean }> {
  return fetchAPI(`/engage/website/popup-templates?${new URLSearchParams({ installation: installationId, ...options }).toString()}`);
}

/** Phase 8D.6C: images reusable across a popup/campaign's Image component, scoped to one installation
 * (not one campaign — the whole point is reuse across campaigns). `uploadWebsiteAsset` sends a `FormData`
 * body; `fetchAPI` (apiCore.ts) already skips setting `Content-Type` for one, so the browser supplies its
 * own multipart boundary. */
export interface WebsiteAsset {
  url: string;
  name: string;
  sizeBytes: number;
  createdAt: string;
}
export async function listWebsiteAssets(installationId: string): Promise<WebsiteAsset[]> {
  const body = await fetchAPI<{ assets: WebsiteAsset[] }>(`/engage/website/installations/${encodeURIComponent(installationId)}/assets`);
  return body.assets;
}
export async function uploadWebsiteAsset(installationId: string, file: File): Promise<WebsiteAsset> {
  const form = new FormData();
  form.append('file', file);
  return fetchAPI<WebsiteAsset>(`/engage/website/installations/${encodeURIComponent(installationId)}/assets`, {
    method: 'POST',
    body: form,
  });
}

/** The server fetches the file once, says what it is, and refuses one that is too large or no video (PX-16). */
export async function checkWebsiteVideo(installationId: string, url: string): Promise<{ kind: 'video' | 'gif'; sizeBytes: number }> {
  return fetchAPI(`/engage/website/installations/${encodeURIComponent(installationId)}/video-check`, { method: 'POST', body: JSON.stringify({ url }) });
}

/** Revoke one visitor. A repeated call reports the original actor and time. */
export async function revokeWebsiteVisitor(id: string): Promise<VisitorRevokeResult> {
  const body = await fetchAPI<VisitorRevokeResult>(`/engage/website/visitors/${encodeURIComponent(id)}/revoke`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return {
    id: body.id,
    status: 'revoked',
    revokedAt: body.revokedAt,
    revokedBy: body.revokedBy,
    alreadyRevoked: body.alreadyRevoked,
  };
}
