import { WebsiteError } from './errors.js';

export const WEBSITE_ENVIRONMENTS = ['development', 'staging', 'production'] as const;
export type WebsiteEnvironment = (typeof WEBSITE_ENVIRONMENTS)[number];

/**
 * The environment this process will read and write. Unset means the website feature is closed.
 * Read on each call so a test can switch it without a stale module value.
 */
export function processWebsiteEnvironment(): WebsiteEnvironment | null {
  const raw = process.env.ENGAGE_WEBSITE_ENVIRONMENT?.trim();
  return (WEBSITE_ENVIRONMENTS as readonly string[]).includes(raw ?? '') ? (raw as WebsiteEnvironment) : null;
}

/** This process only manages installations of its own environment. */
export function assertSameEnvironment(environment: WebsiteEnvironment): void {
  const current = processWebsiteEnvironment();
  if (!current) throw new WebsiteError(503, 'Website environment is not configured', 'environment_unset');
  if (current !== environment) throw new WebsiteError(403, 'This server does not manage that environment', 'environment_mismatch');
}
