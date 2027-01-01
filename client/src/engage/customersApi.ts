import { fetchAPI } from '@/lib/apiCore';

/** Engage customer list and audit trail (WP-19, LW-04). Mirrors server/src/engage/people.ts and profileTrail.ts. */

/** What an email to a person would meet: yes, nobody asked them yet, no, an address that does not work, no address. */
export type PersonStatus = 'yes' | 'ask' | 'no' | 'bad' | 'none';
/** The parts of the list. An address that does not work is in `no`. */
export type PeoplePart = 'yes' | 'ask' | 'no' | 'none';
export type PeopleCounts = Record<PeoplePart | 'all', number>;

export interface CustomerListItem {
  id: string; externalId: string; name: string | null; email: string | null; phone: string | null; status: PersonStatus;
  emailConsent: 'granted' | 'revoked' | null; suppressed: boolean; erased: boolean;
  createdAt: string; lastEventAt: string | null; lastOrderAt: string | null;
}
/** An ID that Messign made itself (a list without customer numbers, a form on the website). It says nothing to a person. */
export const isOwnId = (externalId: string): boolean => /^(list|popup_lead)_[0-9a-f-]{36}$/.test(externalId);

export interface CustomerPage { profiles: CustomerListItem[]; nextCursor: string | null }

export interface TrailDecision {
  id: string; decision: 'allow' | 'deny' | 'defer'; code: string; reasons: Array<{ rule?: string; code?: string; event?: string }>;
  sendMode: string; createdAt: string; retryAt: string | null;
  consentInForce: { id: string; status: string; source: string; recordedAt: string } | null;
}
export interface TrailMessage {
  id: string; channel: string; purpose: string; status: string; errorCode: string | null; createdAt: string;
  subject: string | null; template: { id: string; version: number } | null; renderError: string | null;
  journey: { enrollmentId: string; journeyKey: string; stepId: string } | null;
  events: Array<{ type: string; source: string; occurredAt: string; errorCode: string | null }>;
  decisions: TrailDecision[];
}
export interface TrailEnrollment {
  id: string; journeyKey: string; journeyName: string; version: number; status: string; endReason: string | null;
  cohort: string; triggerKind: string; enteredAt: string; endedAt: string | null; currentStep: string;
  steps: Array<{ stepId: string; stepType: string; status: string; outcome: string | null; startedAt: string; wakeAt: string | null; doneAt: string | null; messageId: string | null }>;
}
export interface CustomerTrail {
  status: PersonStatus;
  orders: { count: number; totals: Array<{ currency: string | null; amount: number }> };
  profile: {
    id: string; externalId: string; attributes: Record<string, unknown>; timezone: string | null; locale: string | null;
    createdAt: string; updatedAt: string; erasedAt: string | null;
    identifiers: { email: string | null; phone: string | null };
    consents: Partial<Record<string, 'granted' | 'revoked'>>;
  };
  identifiers: Array<{ type: string; value: string; active: boolean; firstSeenAt: string; deactivatedAt: string | null }>;
  consents: Array<{ id: string; channel: string; status: string; source: string; recordedAt: string; evidence: Record<string, unknown> }>;
  suppressions: Array<{ channel: string; value: string; reason: string; createdAt: string }>;
  enrollments: TrailEnrollment[];
  messages: TrailMessage[];
  events: Array<{ id: string; name: string; occurredAt: string; receivedAt: string; properties: Record<string, unknown> }>;
  /** Only the newest of each kind are here: before this moment something is missing. Null when everything is here. */
  completeFrom: string | null;
}

/** `who` leaves out everybody else, and always the customers whose data was deleted. */
export function listCustomers(params: { q?: string; who?: PeoplePart | 'all'; group?: string | null; cursor?: string | null; limit?: number } = {}): Promise<CustomerPage> {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set('q', params.q.trim());
  if (params.who) sp.set('who', params.who);
  if (params.group) sp.set('group', params.group);
  if (params.cursor) sp.set('cursor', params.cursor);
  if (params.limit) sp.set('limit', String(params.limit));
  const qs = sp.toString();
  return fetchAPI<CustomerPage>(`/engage/profiles${qs ? `?${qs}` : ''}`);
}

export const countPeople = (group?: string | null): Promise<PeopleCounts> => fetchAPI<PeopleCounts>(`/engage/profiles/counts${group ? `?group=${encodeURIComponent(group)}` : ''}`);

/** Stops emails to one person for good (admins). Neither the shop nor a later file can undo it. */
export function stopEmails(id: string): Promise<{ stopped: true }> {
  return fetchAPI(`/engage/profiles/${encodeURIComponent(id)}/stop-emails`, { method: 'POST', body: '{}' });
}

export function getCustomerTrail(id: string): Promise<CustomerTrail> {
  return fetchAPI<CustomerTrail>(`/engage/profiles/${encodeURIComponent(id)}/trail`);
}

export interface NewCustomerInput {
  external_id: string | null; first_name?: string | null; last_name?: string | null; email?: string | null; phone?: string | null; email_consent: boolean; whatsapp_consent?: boolean; consent_note?: string | null;
}
/** Everything stored about one customer (WP-35). `incomplete` names the parts too large for one document. */
export function exportCustomer(id: string): Promise<Record<string, unknown> & { incomplete: string[] }> {
  return fetchAPI(`/engage/profiles/${encodeURIComponent(id)}/export`, { method: 'POST', body: '{}' });
}

/** Deletes the customer's personal data for good. `confirm` is the customer ID, typed by the admin. */
export function eraseCustomer(id: string, confirm: string): Promise<{ erasedAt: string }> {
  return fetchAPI(`/engage/profiles/${encodeURIComponent(id)}/erase`, { method: 'POST', body: JSON.stringify({ confirm }) });
}

/** Add one customer by hand (admins). The server stores email consent only with a note of where the customer agreed. */
export function createCustomer(input: NewCustomerInput): Promise<{ id: string; externalId: string }> {
  return fetchAPI('/engage/profiles', { method: 'POST', body: JSON.stringify(input) });
}
