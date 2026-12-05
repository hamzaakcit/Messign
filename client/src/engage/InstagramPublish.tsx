import { useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, Loader2, Send } from 'lucide-react';
import { marketingAPI } from '@/lib/marketingApi';
import { marketingRequest } from '@/lib/marketingApi/helpers';
import { useAuthStore } from '@/stores/authStore';
import { InstagramConnectionCard, type InstagramConnectionState } from './InstagramConnectionCard';
import './reel-video-panel.css';

export type InstagramPublishKind = 'photo' | 'story' | 'carousel' | 'reel';

const NOUN: Record<InstagramPublishKind, string> = { photo: 'post', story: 'story', carousel: 'carousel', reel: 'Reel' };

type Result =
  | { state: 'published'; mediaId: string; permalink: string | null }
  | { state: 'processing' }
  | { state: 'mock' }
  | { state: 'needs_confirmation'; message: string };

type Phase =
  | { name: 'idle' }
  | { name: 'confirm' }
  | { name: 'working'; waiting: boolean }
  | { name: 'still_processing' }
  | { name: 'needs_confirmation'; message: string }
  | { name: 'failed'; message: string }
  | { name: 'published'; permalink: string | null };

const POLL_MS = 5_000;
/** Meta advises polling a video for up to five minutes. */
const MAX_WAIT_MS = 6 * 60_000;
const CONNECTION_PROBLEM = /reconnect Instagram|unreadable|Connect this workspace|instagram_content_publish/i;

/**
 * One publish control for every Instagram format: confirm, wait while Instagram prepares the media, then link to the
 * live post. The server resumes a half-finished share, so pressing again never posts twice.
 */
export function InstagramPublish({ contentId, kind, caption, jobId, publishedMediaId, blockedReason, onPublished }: {
  contentId: string;
  kind: InstagramPublishKind;
  caption?: string | null;
  jobId?: string;
  publishedMediaId?: string | null;
  /** Something the person must finish first (an image, a video). */
  blockedReason?: string;
  onPublished?: () => void;
}): JSX.Element | null {
  const userId = useAuthStore((state) => state.user?.authUserId ?? state.user?.id ?? '');
  const role = useAuthStore((state) => state.user?.role);
  const allowed = role === 'admin' || role === 'manager';
  const [mode, setMode] = useState<'mock' | 'live' | null>(null);
  const [connection, setConnection] = useState<InstagramConnectionState | null>(null);
  const [fixConnection, setFixConnection] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearTimeout(timer.current); };
  }, []);

  useEffect(() => {
    if (!userId || !allowed) return;
    let current = true;
    void Promise.resolve(marketingAPI.instagramPublishMode?.(userId)).then((row) => {
      if (current && row) setMode(row.mode === 'live' ? 'live' : 'mock');
    }).catch(() => undefined);
    return () => { current = false; };
  }, [userId, allowed]);

  const noun = NOUN[kind];
  // A Reel goes only to the workspace's own connection. For images the server may hold a platform credential.
  const needsConnection = kind === 'reel' && connection !== null && (!connection.connected || connection.needsReconnect);
  if (publishedMediaId || phase.name === 'published') {
    const permalink = phase.name === 'published' ? phase.permalink : null;
    return (
      <div className="reel-video ig-publish">
        <p className="ig-publish__done" role="status"><Check size={15} aria-hidden="true" /> Published on Instagram.</p>
        {permalink ? (
          <a className="reel-video__secondary" href={permalink} target="_blank" rel="noreferrer">
            <ExternalLink size={14} aria-hidden="true" /> View on Instagram
          </a>
        ) : null}
      </div>
    );
  }
  if (!allowed) return <p className="reel-video__help">A workspace admin or manager can publish this {noun} to Instagram.</p>;

  async function publish(confirmNotPosted = false) {
    const started = Date.now();
    setPhase({ name: 'working', waiting: false });
    const attempt = async () => {
      try {
        const result = await marketingRequest<Result>(`/content/${encodeURIComponent(contentId)}/publish-instagram`, {
          method: 'POST',
          body: JSON.stringify({ ...(jobId ? { jobId } : {}), ...(confirmNotPosted ? { confirmNotPosted: true } : {}) }),
        }, userId, 150_000);
        if (!alive.current) return;
        if (result.state === 'published') {
          setPhase({ name: 'published', permalink: result.permalink });
          onPublished?.();
        } else if (result.state === 'mock') {
          setMode('mock');
          setPhase({ name: 'idle' });
        } else if (result.state === 'needs_confirmation') {
          setPhase({ name: 'needs_confirmation', message: result.message });
        } else if (Date.now() - started >= MAX_WAIT_MS) {
          setPhase({ name: 'still_processing' });
        } else {
          setPhase({ name: 'working', waiting: true });
          timer.current = setTimeout(() => void attempt(), POLL_MS);
        }
      } catch (error) {
        if (!alive.current) return;
        const message = error instanceof Error ? error.message : 'Could not publish to Instagram. Try again.';
        if (CONNECTION_PROBLEM.test(message)) setFixConnection(true);
        setPhase({ name: 'failed', message });
      }
    };
    await attempt();
  }

  const working = phase.name === 'working';
  return (
    <div className="reel-video ig-publish">
      <InstagramConnectionCard
        open={fixConnection}
        onChange={(next) => {
          setConnection(next);
          setFixConnection(next.needsReconnect);
          if (next.connected && !next.needsReconnect) setPhase((value) => (value.name === 'failed' ? { name: 'idle' } : value));
        }}
      />
      {mode === 'mock' ? (
        <p className="ig-publish__notice">Live publishing is turned off on this server, so nothing can be posted yet. An administrator needs to set <code>SEND_MODE=live</code>.</p>
      ) : null}
      {phase.name === 'confirm' ? (
        <div className="ig-publish__confirm" role="group" aria-label="Confirm publishing">
          <p><strong>Publish this {noun} now{connection?.username ? ` to @${connection.username}` : ''}?</strong> It will be public immediately.</p>
          {kind === 'story' ? <p className="reel-video__help">Stories are published without a caption.</p>
            : caption ? <p className="ig-publish__caption">{caption}</p> : null}
          <div className="ig-publish__row">
            <button className="reel-video__generate" type="button" onClick={() => void publish()}>Publish now</button>
            <button className="reel-video__secondary" type="button" onClick={() => setPhase({ name: 'idle' })}>Cancel</button>
          </div>
        </div>
      ) : phase.name === 'needs_confirmation' ? (
        <div className="ig-publish__confirm" role="group" aria-label="Check Instagram">
          <p role="alert">{phase.message}</p>
          <div className="ig-publish__row">
            <button className="reel-video__generate" type="button" onClick={() => void publish(true)}>It is not there, publish again</button>
            <button className="reel-video__secondary" type="button" onClick={() => setPhase({ name: 'idle' })}>Cancel</button>
          </div>
        </div>
      ) : (
        <button className="reel-video__generate" type="button"
          disabled={working || mode === 'mock' || needsConnection || Boolean(blockedReason)}
          onClick={() => setPhase({ name: 'confirm' })}>
          {working ? <Loader2 className="reel-video__spinner" size={16} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
          {working ? 'Publishing…' : phase.name === 'failed' || phase.name === 'still_processing' ? `Try publishing again` : `Publish ${noun} to Instagram`}
        </button>
      )}
      {blockedReason ? <p className="reel-video__help">{blockedReason}</p> : null}
      {working ? (
        <p className="reel-video__help" role="status">
          {phase.waiting ? `Instagram is preparing the ${noun}. This can take a few minutes; keep this page open.` : 'Sending to Instagram…'}
        </p>
      ) : null}
      {phase.name === 'still_processing' ? (
        <p className="reel-video__help" role="status">Instagram is still preparing the {noun}. Try again in a few minutes; it continues where it stopped.</p>
      ) : null}
      {phase.name === 'failed' ? <p className="reel-video__error" role="alert">{phase.message}</p> : null}
    </div>
  );
}
