import { isIP } from 'node:net';
import { WebsiteError } from './errors.js';
import type { WebsiteEnvironment } from './environment.js';

const HOST_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/**
 * Accept only an origin that is already in canonical form.
 * Canonical means lowercase host, no userinfo, no path, no query, no fragment, and no default port.
 * Localhost is accepted only as http, and only for a development installation.
 */
export function canonicalOrigin(raw: unknown, environment: WebsiteEnvironment): string {
  if (typeof raw !== 'string' || raw.length < 8 || raw.length > 200 || raw !== raw.trim()) {
    throw new WebsiteError(400, 'Origin is not a canonical URL', 'origin_invalid');
  }
  if (/[\s@?#\\]/.test(raw) || raw.endsWith('/')) {
    throw new WebsiteError(400, 'Origin is not a canonical URL', 'origin_invalid');
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new WebsiteError(400, 'Origin is not a canonical URL', 'origin_invalid');
  }
  if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new WebsiteError(400, 'Origin is not a canonical URL', 'origin_invalid');
  }
  if (url.origin !== raw) throw new WebsiteError(400, 'Origin is not a canonical URL', 'origin_invalid');
  const port = url.port === '' ? null : Number(url.port);
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new WebsiteError(400, 'Origin is not a canonical URL', 'origin_invalid');
  }
  const host = url.hostname;
  const local = host === 'localhost' || host === '127.0.0.1';
  if (url.protocol === 'http:' && environment === 'development' && local) return url.origin;
  if (url.protocol !== 'https:' || local || host.endsWith('.local') || isIP(host) !== 0 || !HOST_RE.test(host)) {
    throw new WebsiteError(400, 'Origin is not a canonical URL', 'origin_invalid');
  }
  return url.origin;
}
