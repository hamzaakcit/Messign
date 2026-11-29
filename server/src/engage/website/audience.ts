import type { InstallationMode, InstallationStatus } from './installations.js';
import type { WebsiteEnvironment } from './environment.js';

export type Audience = 'test' | 'live' | 'none';

export function verificationOpen(expiresAt: Date | string | null, now: Date): boolean {
  if (!expiresAt) return false;
  const t = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime();
  return Number.isFinite(t) && t > now.getTime();
}

export interface AudienceInput {
  status: InstallationStatus;
  mode: InstallationMode;
  environment: WebsiteEnvironment;
  processEnvironment: WebsiteEnvironment | null;
  verificationExpiresAt: Date | string | null;
  /** True only when this browser holds an unrevoked test enrollment. Never a live grant. */
  enrolled: boolean;
  /** The campaign that would run. Public resolve passes the installation mode. */
  campaignMode: InstallationMode;
  now: Date;
}

/**
 * The only delivery decision. A stored `verified` status is ignored: the timestamp is what counts.
 * A test enrollment never produces a live audience.
 */
export function audienceFor(input: AudienceInput): Audience {
  if (!input.processEnvironment || input.environment !== input.processEnvironment) return 'none';
  if (input.status !== 'active') return 'none';
  if (!verificationOpen(input.verificationExpiresAt, input.now)) return 'none';
  if (input.campaignMode === 'live') return input.mode === 'live' ? 'live' : 'none';
  if (input.mode !== 'test') return 'none';
  return input.enrolled ? 'test' : 'none';
}
