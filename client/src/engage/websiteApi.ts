import { fetchAPI } from '@/lib/apiCore';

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

/** Installations for this organization. Key material on the payload is dropped before it reaches the screen. */
export async function listWebsiteInstallations(): Promise<WebsiteInstallation[]> {
  const body = await fetchAPI<{ installations: InstallationPayload[] }>('/engage/website/installations');
  return body.installations.map(installationOf);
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
