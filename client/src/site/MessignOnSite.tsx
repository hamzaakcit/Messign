import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { splitLocalePath } from './i18n/paths';
import { skipsDevLoginScreen } from './paths';

/**
 * Messign on messign.com: the code Website → Setup gives every shop, on our own public pages. It loads only when the build
 * has the website's (publishable) site key, and never on the signed-in app, or on the sign-up, invitation and unsubscribe pages.
 * `/messign-push-sw.js`, which push needs at the site's root, is written by client/scripts/build-sdk.mjs.
 */
type Queue = ((...args: unknown[]) => void) & { q?: unknown[] };
const LOADER_ID = 'messign-loader';

export function isMessignPage(pathname: string): boolean {
  return skipsDevLoginScreen(pathname) && !['/signup', '/join'].includes(pathname) && !pathname.startsWith('/u/');
}

export function MessignOnSite({ siteKey = import.meta.env.VITE_MESSIGN_SITE_KEY }: { siteKey?: string }): null {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!siteKey) return;
    const w = window as unknown as { Messign?: Queue };
    const loaded = document.getElementById(LOADER_ID) !== null;
    const locale = splitLocalePath(pathname).segment === 'tr' ? 'tr' : 'en';
    if (!isMessignPage(pathname)) {
      // The script cannot be unloaded, and a pop-up still waiting for its moment must not open over the app.
      if (loaded) window.location.reload();
      return;
    }
    if (!loaded) {
      const queue: Queue = (...args) => { (queue.q = queue.q ?? []).push(args); };
      w.Messign = queue;
      queue('init', { siteKey });
      queue('consentBanner', { locale });
      queue('popups');
      const script = document.createElement('script');
      script.id = LOADER_ID;
      script.async = true;
      script.src = '/sdk/v1/loader.js';
      document.head.append(script);
    } else {
      // The language menu does not reload the page. The bar follows it.
      w.Messign?.('consentBanner', { locale });
    }
    // One page view per address, once the visitor has allowed analytics. It also looks for pop-ups meant for this page.
    w.Messign?.('page');
  }, [pathname, siteKey]);
  return null;
}
