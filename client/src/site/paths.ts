import { experiencePaths } from './growth/experiencePaths';
import { splitLocalePath } from './i18n/paths';

/**
 * Paths that belong to the public website.
 * `/` is the marketing homepage. The signed-in workspace starts at `/dashboard`
 * (engage sessions are sent on to `/marketing` by the existing surface gate).
 */

const EXACT = new Set([
  '/growth',
  '/lucy-studio',
  '/products/email',
  '/products/whatsapp',
  '/products/sms',
  '/products/web-push',
  '/products/on-site-marketing',
  '/products/customer-journeys',
  '/products/customer-intelligence',
  ...experiencePaths.map((path) => `/${path}`),
  '/',
  '/engage',
  '/infrastructure',
  '/developers',
  '/company',
  '/contact',
  '/signup',
  '/join',
]);

/** Public address spaces that show the not-found page. They render without the dev sign-in screen as well. */
const PUBLIC_PREFIXES = ['/engage', '/developers', '/company', '/contact', '/infrastructure', '/not-found'];

/**
 * Routes that must render during local auto-login instead of the sign-in screen.
 * Includes the marketing site, the sign-up notice, the public unsubscribe link and the page of an invitation. A locale segment, published or
 * planned, is part of the public address space, so the check applies to the path after it.
 */
export function skipsDevLoginScreen(pathname: string): boolean {
  const split = splitLocalePath(pathname);
  const path = split.segment !== null ? split.rest : pathname;
  if (EXACT.has(path)) return true;
  if (path === '/solutions' || path.startsWith('/solutions/')) return true;
  for (const prefix of PUBLIC_PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return true;
  }
  if (path.startsWith('/u/')) return true;
  return false;
}
