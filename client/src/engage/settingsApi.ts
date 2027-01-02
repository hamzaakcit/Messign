import { fetchAPI } from '@/lib/apiCore';

/** Engage tenant settings (WP-22). Mirrors server/src/engage/settings/settings.ts. Only tenant admins can call these. */

export type Channel = 'email' | 'sms' | 'whatsapp';

export interface ReadinessProblem { code: string; message: string }

/** `company`: in the trade registry, with a MERSIS number of 16 digits. `trader`: a sole trader, with a tax (10) or T.C. identity (11) number. */
export interface Company { kind: 'company' | 'trader'; name: string; number: string; address: string | null }

export interface TenantSettings {
  sendEnabled: boolean;
  /** The name customers know the shop by. {{sender_name}} in a template or a draft is filled from it. */
  senderName: string | null;
  /** Where answers go, and who an email is from: both stand at the bottom of every email (LW-08). */
  replyTo: string | null;
  company: Company | null;
  timezone: string;
  quietHours: { start: string; end: string } | null;
  frequencyCap: { max: number; windowHours: number };
  readiness: { sendMode: 'off' | 'sandbox' | 'live'; ready: boolean; problems: ReadinessProblem[] };
  requiredItems: Record<Channel, string[]>;
  readinessItems: Array<{ channel: Channel; item: string; value: string; evidenceUrl: string | null; recordedAt: string }>;
  budgetCaps: Array<{ channel: Channel; monthlyCapMinor: number; currency: string; updatedAt: string }>;
  rateCards: Array<{ channel: Channel; category: 'marketing' | 'transactional'; route: string; unitCostMinor: number; currency: string; effectiveFrom: string }>;
  channelAccounts: Array<{
    id: string; channel: Channel; provider: string; mode: 'test' | 'live'; label: string; hint: string | null;
    status: 'active' | 'disabled'; createdAt: string; disabledAt: string | null;
  }>;
}

export interface GateSettingsInput {
  timezone?: string;
  quietHours?: { start: string; end: string } | null;
  frequencyCap?: { max: number; windowHours: number };
}

export const getSettings = (): Promise<TenantSettings> => fetchAPI<TenantSettings>('/engage/settings');

export const setSenderName = (senderName: string | null): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>('/engage/settings/sender', { method: 'PUT', body: JSON.stringify({ senderName }) });

export const setReplyTo = (replyTo: string): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>('/engage/settings/reply', { method: 'PUT', body: JSON.stringify({ replyTo }) });

export const setCompany = (company: Company): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>('/engage/settings/company', { method: 'PUT', body: JSON.stringify({ company }) });

export const setSendEnabled = (enabled: boolean): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>('/engage/settings/send-enabled', { method: 'PUT', body: JSON.stringify({ enabled }) });

export const updateGateSettings = (input: GateSettingsInput): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>('/engage/settings/gate', { method: 'PUT', body: JSON.stringify(input) });

export const setBudgetCap = (channel: Channel, monthlyCapMinor: number, currency: string): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>(`/engage/settings/budget-caps/${channel}`, { method: 'PUT', body: JSON.stringify({ monthlyCapMinor, currency }) });

export const addRateCard = (input: { channel: Channel; category: 'marketing' | 'transactional'; unitCostMinor: number; currency: string }): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>('/engage/settings/rate-cards', { method: 'POST', body: JSON.stringify(input) });

export const recordReadinessItem = (channel: Channel, item: string, value: string, evidenceUrl: string | null): Promise<TenantSettings> =>
  fetchAPI<TenantSettings>(`/engage/settings/readiness/${channel}/${item}`, { method: 'PUT', body: JSON.stringify({ value, evidenceUrl }) });

/** The email domain check (WP-39). Mirrors server/src/engage/settings/emailDomain.ts. */
export interface DomainMechanism { ok: boolean; code: string }
export interface EmailDomainCheck {
  id: string; domain: string; dkimSelectors: string[];
  spf: DomainMechanism; dkim: Array<DomainMechanism & { selector: string }>; dmarc: DomainMechanism & { policy?: string };
  passed: boolean; checkedAt: string;
  /** True when the scheduled re-check made it, not an admin. */
  automatic: boolean;
}
export interface EmailDomainView {
  account: { id: string; label: string; domain: string | null } | null;
  accountProblem: 'no_email_account' | 'email_account_ambiguous' | null;
  lastCheck: EmailDomainCheck | null;
}

export const getEmailDomain = (): Promise<EmailDomainView> => fetchAPI<EmailDomainView>('/engage/settings/email-domain');

/** Without selectors the server reuses the last check's. */
export const checkEmailDomain = (dkimSelectors: string[] | null): Promise<EmailDomainView> =>
  fetchAPI<EmailDomainView>('/engage/settings/email-domain/check', { method: 'POST', body: JSON.stringify(dkimSelectors === null ? {} : { dkimSelectors }) });

/** Whether emails go out, and how the four connections are doing (LW-06). Mirrors server/src/engage/settings/state.ts; everybody may read it. */
export type ConnectionState = 'ok' | 'wait' | 'bad' | 'none';
export interface SiteState {
  id: string; origin: string; state: ConnectionState;
  reason: 'unconfirmed' | 'proof_ended' | 'proof_ending' | 'test_mode' | 'no_visit' | null;
  proof: { code: string; method: 'dns' | 'file' | null; endsAt: string } | null;
  lastVisitAt: string | null;
}
export interface ShopState {
  sending: 'on' | 'stopped' | 'never';
  stopped: { at: string; by: 'you' | 'admin' | 'messign' } | null;
  sendMode: TenantSettings['readiness']['sendMode'];
  missing: Array<ReadinessProblem & { items?: string[] }>;
  waiting: { email: number; other: number };
  whatsapp: boolean;
  sender: { replyTo: string | null; company: Company | null };
  /** The rules every email follows (LW-07). Money in minor units. */
  rules: {
    /** `reached`: the next campaign email does not fit any more. `renewsOn`: the first day of the next month, "2027-02-01". */
    limit: { capMinor: number; spentMinor: number; currency: string; reached: boolean; renewsOn: string } | null;
    price: { unitMinor: number; currency: string } | null;
    /** `now`: it is quiet at this moment. Times are the shop's, "21:00". */
    quiet: { start: string; end: string; now: boolean } | null;
    often: { max: number; windowHours: number };
    timezone: string;
  };
  connections: {
    website: { state: ConnectionState; sites: SiteState[] };
    store: { state: ConnectionState; reason: 'quiet' | 'no_order' | null; lastOrderAt: string | null; lastCartAt: string | null };
    email: {
      state: ConnectionState; domain: string | null; from: string | null; senderName: string | null;
      reason: 'no_account' | 'several_accounts' | 'not_checked' | 'check_old' | 'records_missing' | null;
      checkedAt: string | null;
      records: { spf: string; dkim: Array<{ selector: string; code: string }>; dmarc: string } | null;
    };
    iys: { state: ConnectionState; lastPullAt: string | null; data: Record<string, unknown> | null };
  };
}
/** A release reaches the website minutes before the server, so the answer may still be without its newest parts. Then it counts as not reached, and is asked again. */
export const getShopState = async (): Promise<ShopState> => {
  const s = await fetchAPI<Omit<ShopState, 'rules' | 'sender'> & Partial<Pick<ShopState, 'rules' | 'sender'>>>('/engage/settings/state');
  if (!s.rules || !s.sender) throw new Error('The server is one release behind.');
  return { ...s, rules: s.rules, sender: s.sender };
};

/** Who works in the shop, and who of them gets an email when something breaks (LW-09). Mirrors server/src/engage/settings/people.ts. */
export interface ShopPerson { id: string; name: string | null; email: string; role: 'admin' | 'member'; canSignIn: boolean; alerts: boolean; you: boolean }
export interface ShopPeople {
  people: ShopPerson[];
  /** False: no such email can leave yet, so the page must not promise one. */
  canWrite: boolean;
  /** An admin adds and removes people here (LW-10). Missing: a server from before. */
  manage?: boolean;
  /** Who was invited and has not joined yet; only an admin gets them. */
  invitations?: OpenInvitation[];
}
export type TeamRole = ShopPerson['role'];
export interface OpenInvitation { id: string; email: string; role: TeamRole; invitedAt: string; expiresAt: string; over: boolean }
/** The one answer that holds the secret of a link. Nothing else ever shows it again. */
export interface InvitationLink { id: string; email: string; token: string; expiresAt: string; mailed: boolean }
export interface Invited { link: InvitationLink; people: ShopPeople }
export const getPeople = (): Promise<ShopPeople> => fetchAPI<ShopPeople>('/engage/settings/people');
export const setAlerts = (id: string, on: boolean): Promise<ShopPeople> =>
  fetchAPI<ShopPeople>(`/engage/settings/people/${encodeURIComponent(id)}/alerts`, { method: 'PUT', body: JSON.stringify({ on }) });

/** Adding people, their role, and removing them (LW-10). Mirrors server/src/engage/settings/team.ts. */
const PEOPLE = '/engage/settings/people';
const PERSON = (id: string): string => `${PEOPLE}/${encodeURIComponent(id)}`;
const INVITATION = (id: string): string => `${PEOPLE}/invitations/${encodeURIComponent(id)}`;
export const invitePerson = (email: string, role: TeamRole): Promise<Invited> => fetchAPI<Invited>(`${PEOPLE}/invitations`, { method: 'POST', body: JSON.stringify({ email, role }) });
export const inviteAgain = (id: string): Promise<Invited> => fetchAPI<Invited>(`${INVITATION(id)}/again`, { method: 'POST' });
export const takeInvitationBack = (id: string): Promise<ShopPeople> => fetchAPI<ShopPeople>(INVITATION(id), { method: 'DELETE' });
export const changePerson = (id: string, change: { role: TeamRole; alerts?: boolean }): Promise<ShopPeople> => fetchAPI<ShopPeople>(PERSON(id), { method: 'PUT', body: JSON.stringify(change) });
export const removePerson = (id: string): Promise<ShopPeople> => fetchAPI<ShopPeople>(PERSON(id), { method: 'DELETE' });

/** What changed, and who did it (LW-09). Mirrors server/src/engage/settings/records.ts; the words are in state/records.ts. */
export type RecordKind = 'changes' | 'signins';
export interface ShopRecord {
  seq: number; at: string; action: string; details: Record<string, unknown>;
  who: { kind: 'you' | 'person' | 'gone' | 'store' | 'messign'; name: string | null };
  about: string | null; people?: number;
}
export interface ShopRecords { records: ShopRecord[]; more: boolean; first?: { intact: boolean; agreement: string | null } }
export const getRecords = (kind: RecordKind, beforeSeq?: number): Promise<ShopRecords> =>
  fetchAPI<ShopRecords>(`/engage/settings/records?kind=${kind}${beforeSeq === undefined ? '' : `&beforeSeq=${beforeSeq}`}`);

/** What needs an admin's attention (the email domain lost by the scheduled re-check, the İYS sync late or stale). */
export interface AttentionItem {
  /** Derived by server/src/engage/settings/attention.ts, or the rule of an open ops alert (WP-29). */
  code: string;
  /** What the item is about, when there can be more than one: a channel account id, a gate denial code or a website id. */
  subject?: string;
  severity: 'warning' | 'critical';
  since: string | null;
  data: Record<string, unknown>;
}
/** How each channel account is delivering now (WP-29). Mirrors server/src/engage/ops/health.ts. */
export interface AccountHealth {
  accountId: string; label: string; channel: string; provider: string; mode: string;
  status: 'ok' | 'degraded' | 'failing';
  last15m: { sent: number; failed: number; retried: number };
  last24h: { sent: number; bounced: number; complained: number; reports: number };
  waitingForReport: number;
  issues: Array<{ rule: string; severity: 'warning' | 'critical' }>;
}
export interface DeliveryHealth {
  checkedAt: string;
  accounts: AccountHealth[];
  tenant: Array<{ rule: string; subject: string; severity: 'warning' | 'critical' }>;
}
export const getDeliveryHealth = (): Promise<DeliveryHealth> => fetchAPI<DeliveryHealth>('/engage/settings/delivery-health');

export const getAttention = (): Promise<AttentionItem[]> => fetchAPI<{ items: AttentionItem[] }>('/engage/settings/attention').then((r) => r.items);

/** The İYS connection and sync report (WP-26). Mirrors server/src/engage/iys/report.ts; never carries credentials. */
export interface IysReport {
  health: 'ok' | 'warning' | 'critical';
  push: {
    pending: number; sent: number; skipped: number; failed: number; deadlineMissed: number;
    onTrack: number; late: number; atRisk: number; breached: number; oldestPendingAt: string | null; oldestPendingAgeHours: number | null;
  };
  pull: { status: 'ok' | 'stale' | 'critical' | 'never'; lastPullAt: string | null; lastAttemptAt: string | null; lastOutcome: string | null; lastErrorCode: string | null; lastApplied: number };
}
export interface IysView {
  connection: { accountId: string; provider: string; mode: 'test' | 'live'; iysCode: number | null; brandCode: number | null } | null;
  report: IysReport | null;
}
export interface IysCheck { ok: boolean; code: string | null; message: string | null; brandFound: boolean }
export const getIys = (): Promise<IysView> => fetchAPI<IysView>('/engage/settings/iys');
export const checkIys = (): Promise<IysCheck> => fetchAPI<IysCheck>('/engage/settings/iys/check', { method: 'POST' });

/** The WhatsApp card (WP-40c). Mirrors server/src/engage/whatsapp/operate.ts; never carries a secret or a phone number. */
export type WhatsappSetupStep = 'account' | 'waba_id' | 'webhook_url' | 'template_check' | 'templates_in_use' | 'sending_ready';
export interface WhatsappTemplateInUse {
  metaName: string; language: string; journeyKeys: string[]; recentMessages: number;
  status: string | null; quality: string | null; rejectedReason: string | null;
}
export interface WhatsappSetup {
  account: { id: string; label: string; provider: string; mode: string; phoneNumberId: string | null; wabaId: string | null } | null;
  accountProblem: 'no_whatsapp_account' | 'whatsapp_account_ambiguous' | null;
  webhook: {
    url: string | null; urlProblem: 'public_api_url_not_set' | 'public_api_url_invalid' | null; fields: string[];
    lastDeliveryReportAt: string | null; lastTemplateUpdateAt: string | null;
  };
  check: { lastAttemptAt: string | null; lastOkAt: string | null; lastError: string | null; consecutiveFailures: number; templatesSeen: number };
  pacing: { limit: number; limitIsDefault: boolean; contacted24h: number; waiting: number; waitingOverADay: number } | null;
  templatesInUse: WhatsappTemplateInUse[];
  readiness: { sendMode: 'off' | 'sandbox' | 'live'; ready: boolean; problems: ReadinessProblem[] };
  steps: Array<{ step: WhatsappSetupStep; done: boolean }>;
}
export const getWhatsappSetup = (): Promise<WhatsappSetup> => fetchAPI<WhatsappSetup>('/engage/whatsapp/setup');
export const runWhatsappTemplateCheck = (): Promise<{ ok: boolean; seen: number; changed: number; error: string | null }> =>
  fetchAPI('/engage/whatsapp/templates/check', { method: 'POST' });

export const disableChannelAccount = (id: string): Promise<unknown> =>
  fetchAPI(`/engage/channel-accounts/${encodeURIComponent(id)}/disable`, { method: 'POST' });

/** The problems a refused request carries (409 from send-enabled), or an empty list. */
export function problemsOf(error: unknown): ReadinessProblem[] {
  const body = (error as { body?: { problems?: ReadinessProblem[] } } | null)?.body;
  return Array.isArray(body?.problems) ? body.problems : [];
}

/** Field-level issues a refused request carries (400), as "path: message" lines. */
export function issuesOf(error: unknown): string[] {
  const body = (error as { body?: { issues?: Array<{ path: string; message: string }> } } | null)?.body;
  return Array.isArray(body?.issues) ? body.issues.map((i) => `${i.path}: ${i.message}`) : [];
}
