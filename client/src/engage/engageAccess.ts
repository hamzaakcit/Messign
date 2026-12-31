import { useQuery } from '@tanstack/react-query';
import { getProductSurface, type ProductSurface } from '@/lib/productSurface';
import { useAuthStore } from '@/stores/authStore';
import { engageMeQuery, hasAnsweredEngageMe } from './engageMe';

export interface EngageAccess {
  /** Whether the engage sections can be shown to this user on this page. */
  available: boolean;
  /** Whether this user may create and change journeys, segments and templates (tenant admin). */
  isAdmin: boolean;
  /**
   * `engage`: a tenant, who gets the engage page without the Company-OS Lucy chat and tools (ADR-009). `all`: the
   * platform organization, who gets both on one page (ADR-016). Unknown (`undefined`) when engage is not available.
   */
  product?: 'engage' | 'all';
  /** True while the answer is still on its way (only on the `all` surface). */
  loading: boolean;
}

/**
 * On the engage surface every user is a tenant user, so engage is always there. On the `all` surface the engage API
 * answers for the organizations that may use it (a tenant, or the platform organization once an operator enabled it,
 * ADR-016) and refuses the rest; a refusal means "no engage here" and the page stays as it was. On `workspace` the
 * engage API is not mounted at all, so nothing is asked.
 */
export function useEngageAccess(surface: ProductSurface = getProductSurface()): EngageAccess {
  const storeAdmin = useAuthStore((s) => s.isAdmin);
  const userId = useAuthStore((s) => s.user?.id);
  const probe = useQuery({ ...engageMeQuery(userId), enabled: surface === 'all' });
  if (surface === 'engage') return { available: true, isAdmin: Boolean(storeAdmin), product: 'engage', loading: false };
  if (surface === 'all' && probe.data) return { available: true, isAdmin: probe.data.role === 'admin', product: probe.data.product, loading: false };
  return { available: false, isAdmin: false, loading: surface === 'all' && !hasAnsweredEngageMe(probe) };
}

/**
 * Whether this user may look but not change: a member of an organization that uses engage. The server refuses the change
 * anyway; this is for telling the user before they try. False while the answer is on its way.
 */
export function useEngageReadOnly(): boolean {
  const access = useEngageAccess();
  return access.available && !access.isAdmin;
}
