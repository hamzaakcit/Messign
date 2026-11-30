/**
 * Paths that belong to the public website.
 * `/` is the marketing homepage. The signed-in workspace starts at `/dashboard`
 * (engage sessions are sent on to `/marketing` by the existing surface gate).
 */

const EXACT = new Set([
  '/',
  '/engage',
  '/infrastructure',
  '/developers',
  '/company',
  '/contact',
  '/signup',
]);

/**
 * Routes that must render during local auto-login instead of the sign-in screen.
 * Includes the marketing site, the sign-up notice, and the public unsubscribe link.
 */
/** Public address spaces that show the not-found page. They render without the dev sign-in screen as well. */
const PUBLIC_PREFIXES = ['/engage', '/developers', '/company', '/contact', '/infrastructure', '/not-found'];

export function skipsDevLoginScreen(pathname: string): boolean {
  if (EXACT.has(pathname)) return true;
  if (pathname === '/solutions' || pathname.startsWith('/solutions/')) return true;
  for (const prefix of PUBLIC_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return true;
  }
  if (pathname.startsWith('/u/')) return true;
  return false;
}
