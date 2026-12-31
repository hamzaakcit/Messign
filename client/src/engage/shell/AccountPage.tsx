import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { useLookStore } from './look';
import { LwButton } from './parts';

/** The signed-in person: who they are here, signing out, and the way back to the old look while both exist. */
export function AccountPage(): JSX.Element {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  /** The next person to sign in here starts at the first page, not at this one. */
  const signOut = (): void => { void logout().then(() => navigate('/login', { replace: true })); };
  const setLook = useLookStore((s) => s.setLook);
  return (
    <ul className="lw-list" data-testid="account-page">
      <li>
        <span><b>{user?.name || user?.email}</b>{user?.name && <small>{user.email}</small>}</span>
        <LwButton onClick={signOut} testId="account-sign-out">Sign out</LwButton>
      </li>
      <li>
        <span><b>New look</b><small>You see the new Messign in this browser. Your records are the same in both.</small></span>
        <LwButton onClick={() => setLook('old')} testId="account-old-look">Back to the old look</LwButton>
      </li>
    </ul>
  );
}
