/** Where a person lands after signing in: the page they asked for, or the workspace. */

const HOME = '/dashboard';
/** The public front page, and the pages that are only about signing in: nobody signs in to see those. */
const NOT_A_TARGET = /^\/((login|signup|force-password-change)(\/|$)|$)/;

interface Place { pathname: string; search?: string; hash?: string; state?: unknown }

const addressOf = (p: Place): string => `${p.pathname}${p.search ?? ''}${p.hash ?? ''}`;

/** The address when it is a page of this app, otherwise null: `next` can be written by anybody who makes a link. */
function ownPage(address: unknown): string | null {
  if (typeof address !== 'string' || !address.startsWith('/')) return null;
  try {
    // The browser's own reading decides, so `//other.site` and `/\other.site` count as what they are: another site.
    const url = new URL(address, window.location.origin);
    if (url.origin !== window.location.origin || NOT_A_TARGET.test(url.pathname)) return null;
    return addressOf(url);
  } catch {
    return null;
  }
}

/** `/login` for somebody whose session ended while they were on a page. The page itself is loaded again after it. */
export function signInAddress(here: Place): string {
  const page = ownPage(addressOf(here));
  return page ? `/login?next=${encodeURIComponent(page)}` : '/login';
}

/**
 * Reads what the guards (`state.from`) or `signInAddress` (`?next=`) left on the sign-in page. When the sign-in form is
 * drawn at the asked address itself, that address is the answer.
 */
export function pageAfterSignIn(here: Place): string {
  if (!NOT_A_TARGET.test(here.pathname)) return addressOf(here);
  const from = (here.state as { from?: Partial<Place> } | null | undefined)?.from;
  const asked = typeof from?.pathname === 'string' ? addressOf(from as Place) : new URLSearchParams(here.search).get('next');
  return ownPage(asked) ?? HOME;
}
