import { lazy, Suspense, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PageSkeleton } from '@/components/ui';
import { mountsFrozenModules } from '@/lib/productSurface';
import { useEngageAccess } from './engageWorkspace';
import { useLook, useOwnFrame } from './shell/look';

const EmailStudioRoute = lazy(() =>
  import('@/features/email-studio/EmailStudioRoute').then((m) => ({ default: m.EmailStudioRoute })),
);

const EngageFrame = lazy(() => import('./shell/EngageFrame').then((m) => ({ default: m.EngageFrame })));

/**
 * Which page `/marketing` is (ADR-015, ADR-016). One page everywhere, and the signed-in organization decides what is on it:
 *  - engage surface, or a tenant on a shared deployment: the engage page. A tenant never gets the Company-OS Lucy chat
 *    or tools (frozen for tenants, ADR-009, and their API is not tenant-safe).
 *  - the platform organization with engage enabled: the Company-OS Lucy page, which then holds the engage sections too.
 *  - anyone else: the Company-OS Lucy page exactly as it was.
 * On a shared deployment nothing is shown until the engage API has answered, so a tenant never sees the Lucy page flash by.
 *
 * AI Email Studio (`/marketing/email-studio`) is engage-native and must mount for tenants too — EngageHub alone has
 * no nested routes, so without this short-circuit the hub tile 404s into the hub.
 *
 * With the new look on in this browser (ADR-062), everybody who may use engage gets the new frame around the same screens.
 */
export function MarketingEntry({ lucy, hub }: { lucy: ReactNode; hub: ReactNode }): JSX.Element {
  const location = useLocation();
  const access = useEngageAccess(mountsFrozenModules() ? undefined : 'engage');
  const framed = useLook() === 'new' && (access.loading || access.available);
  useOwnFrame(framed);
  const isEmailStudio = /^\/marketing\/email-studio\/?$/.test(location.pathname);

  const emailStudio = (
    <Suspense fallback={<PageSkeleton variant="dashboard" />}>
      <EmailStudioRoute />
    </Suspense>
  );

  if (framed) {
    if (access.loading) return <PageSkeleton variant="dashboard" />;
    return (
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <EngageFrame access={access} lucy={lucy} emailStudio={emailStudio} />
      </Suspense>
    );
  }
  if (isEmailStudio) return emailStudio;

  if (!mountsFrozenModules()) return <>{hub}</>;
  if (access.loading) return <PageSkeleton variant="dashboard" />;
  return <>{access.available && access.product === 'engage' ? hub : lucy}</>;
}
