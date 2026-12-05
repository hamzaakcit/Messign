import { useEffect, useId, useRef, useState } from 'react';
import { marketingAPI } from '@/lib/marketingApi';
import { useAuthStore } from '@/stores/authStore';

export interface InstagramConnectionState {
  connected: boolean;
  accountId: string | null;
  username: string | null;
  needsReconnect: boolean;
}

/**
 * Connect / reconnect the workspace Instagram Graph account used for publishing.
 */
export function InstagramConnectionCard({
  open,
  onChange,
}: {
  /** Force the form open (e.g. after publish returned an unreadable-token error). */
  open?: boolean;
  onChange?: (state: InstagramConnectionState) => void;
}): JSX.Element | null {
  const userId = useAuthStore((state) => state.user?.authUserId ?? state.user?.id ?? '');
  const role = useAuthStore((state) => state.user?.role);
  const formId = useId();
  const canEdit = role === 'admin' || role === 'manager';
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [state, setState] = useState<InstagramConnectionState | null>(null);
  const [accountId, setAccountId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(Boolean(open));

  useEffect(() => {
    if (!userId || !canEdit) return;
    let alive = true;
    void marketingAPI.getInstagramConnection(userId).then((result) => {
      if (!alive) return;
      const next = {
        connected: Boolean(result.connected),
        accountId: result.accountId ?? null,
        username: result.username ?? null,
        needsReconnect: Boolean(result.needsReconnect),
      };
      setState(next);
      if (next.accountId) setAccountId(next.accountId);
      if (next.needsReconnect || !next.connected) setExpanded(true);
      onChangeRef.current?.(next);
    }).catch(() => {
      if (!alive) return;
      setError('Could not load the Instagram connection.');
    });
    return () => { alive = false; };
  }, [userId, canEdit]);

  useEffect(() => {
    if (open) setExpanded(true);
  }, [open]);

  if (!canEdit || !userId) return null;

  async function save() {
    setBusy(true);
    setError('');
    try {
      const result = await marketingAPI.saveInstagramConnection(userId, { accountId, accessToken });
      const next = {
        connected: true,
        accountId: result.accountId,
        username: result.username,
        needsReconnect: false,
      };
      setState(next);
      setAccessToken('');
      setExpanded(false);
      onChange?.(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Instagram.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError('');
    try {
      await marketingAPI.deleteInstagramConnection(userId);
      const next = { connected: false, accountId: null, username: null, needsReconnect: false };
      setState(next);
      setAccessToken('');
      setExpanded(true);
      onChange?.(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disconnect Instagram.');
    } finally {
      setBusy(false);
    }
  }

  const needsForm = !state?.connected || state.needsReconnect || expanded;

  return (
    <section className="reel-video__ig" aria-label="Instagram connection">
      {state?.connected && !state.needsReconnect ? (
        <p className="reel-video__help">
          Instagram connected{state.username ? ` as @${state.username}` : ''}.
          {' '}
          <button type="button" className="reel-video__text-btn" disabled={busy} onClick={() => setExpanded((value) => !value)}>
            {expanded ? 'Hide' : 'Update'}
          </button>
          {' · '}
          <button type="button" className="reel-video__text-btn" disabled={busy} onClick={() => void disconnect()}>
            Disconnect
          </button>
        </p>
      ) : (
        <p className="reel-video__help">
          {state?.needsReconnect
            ? 'Saved Instagram token cannot be read after a server secret change. Paste a fresh Graph token to reconnect.'
            : 'Connect the Instagram professional account to publish.'}
        </p>
      )}
      {needsForm ? (
        <form
          className="reel-video__ig-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label htmlFor={`${formId}-account`}>
            Instagram business account id
            <input
              id={`${formId}-account`}
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              disabled={busy}
              placeholder="178414…"
              required
            />
          </label>
          <label htmlFor={`${formId}-token`}>
            Graph access token
            <input
              id={`${formId}-token`}
              type="password"
              value={accessToken}
              onChange={(event) => setAccessToken(event.target.value)}
              autoComplete="off"
              disabled={busy}
              placeholder="EAAG…"
              required
              minLength={20}
            />
          </label>
          <p className="reel-video__help">
            Use a long-lived token with instagram_basic, instagram_content_publish and pages_read_engagement.
            A Graph API Explorer token expires within hours.
          </p>
          <button className="reel-video__secondary" type="submit" disabled={busy || accountId.trim().length < 5 || accessToken.trim().length < 20}>
            {busy ? 'Saving…' : state?.needsReconnect ? 'Reconnect Instagram' : 'Connect Instagram'}
          </button>
        </form>
      ) : null}
      {error ? <p className="reel-video__error" role="alert">{error}</p> : null}
    </section>
  );
}
