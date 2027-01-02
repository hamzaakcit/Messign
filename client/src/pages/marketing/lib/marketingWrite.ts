import { useAuthStore } from '@/stores/authStore';

/**
 * The server's rule for the Company-OS marketing API (`middleware/marketingWriteRole`): only a manager or admin changes
 * things, everybody else reads. Screens use this so they do not offer what would be refused. Engage screens have their
 * own roles and do not use it.
 */
export function useCanWriteMarketing(): boolean {
  const role = useAuthStore((state) => state.user?.role);
  return role === 'manager' || role === 'admin';
}
