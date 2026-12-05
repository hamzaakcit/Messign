import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDownToLine, Clapperboard, Film, Loader2, Play, Sparkles } from 'lucide-react';
import { fetchAPI } from '@/lib/apiCore';
import { marketingRequest } from '@/lib/marketingApi/helpers';
import { useAuthStore } from '@/stores/authStore';
import { InstagramConnectionCard } from './InstagramConnectionCard';
import {
  reelPrice as usd,
  reelVideoApi,
  reelVideoPath,
  type ReelJob,
  type ReelOptions,
  type ReelProfile as Profile,
  type ReelResolution,
  type ReelStatus as Status,
} from './reelVideoApi';
import './reel-video-panel.css';

/** Veo scene budget minus wrapper — keep editable prompt under Fal OpenAPI max. */
const SCENE_PROMPT_MAX = 19_100;

interface ReelView extends ReelOptions {
  monthlyLimitCents: number | null;
  canGenerate: boolean;
  jobs: ReelJob[];
}
interface ReelAccess { previewUrl: string; downloadUrl: string }

const presets: Record<Profile, { title: string; description: string }> = {
  fast: { title: 'Fast', description: 'Veo 3.1 Fast' },
  studio: { title: 'Studio', description: 'Veo 3.1' },
  extended_15: { title: 'Extended', description: 'Kling 4.0' },
  extended_30: { title: 'Extended', description: 'Kling 4.0' },
};
const labels: Record<Status, string> = {
  submitting: 'Submitting', queued: 'Queued', rendering: 'Generating', ready: 'Ready', failed: 'Failed', unknown: 'Needs review',
};
const motions = [['push_in', 'Slow push-in'], ['reveal', 'Reveal the scene'], ['ambient', 'Subtle background motion']] as const;
const active = (job: ReelJob) => ['submitting', 'queued', 'rendering'].includes(job.status);
const formatError = (error: unknown) => error instanceof Error ? error.message : 'Could not complete the video request.';
const unavailable = (error: unknown) => [401, 403, 404].includes((error as { status?: number } | null)?.status ?? 0);
const jobHelp: Record<string, string> = {
  storage_unavailable: 'The video could not be saved. Ask your workspace admin to check private storage.',
  provider_rejected: 'The provider rejected this request. Check the cover and try again.',
  extended_cover_required: 'Could not normalize the cover to exact 9:16 for Extended (Kling). Regenerate the Reel cover, then try again.',
};

function request<T>(path: string, method: 'POST' | 'PUT', body: object) {
  return fetchAPI<T>(path, { method, body: JSON.stringify(body) });
}

async function loadView(path: string) {
  const data = await fetchAPI<ReelView>(path);
  if (!Array.isArray(data?.profiles) || !Array.isArray(data.jobs)) {
    throw new Error('Could not load Reel video settings. Reopen the Reel to try again.');
  }
  return data;
}

export function ReelVideoPanel({ contentId, coverUrl, initialJob, shots, onJobUpdate, publishedMediaId }: {
  contentId: string;
  coverUrl?: string | null;
  initialJob?: ReelJob;
  shots?: string[];
  onJobUpdate?: (job: ReelJob) => void;
  publishedMediaId?: string | null;
}) {
  const path = reelVideoPath(contentId);
  const panelId = useId();
  const role = useAuthStore((state) => state.user?.role);
  const [sharing, setSharing] = useState(false);
  const [reconnectIg, setReconnectIg] = useState(false);
  const [sharedMedia, setSharedMedia] = useState(publishedMediaId);
  const [view, setView] = useState<ReelView | null>(() => initialJob ? {
    configured: true, monthlyLimitCents: null, canConfigure: false, canGenerate: false, profiles: [], jobs: [initialJob],
  } : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [pollDelayed, setPollDelayed] = useState(false);
  const [profile, setProfile] = useState<Profile>('studio');
  const [motion, setMotion] = useState<(typeof motions)[number][0]>('push_in');
  const [resolution, setResolution] = useState<ReelResolution>('1080p');
  const [withAudio, setWithAudio] = useState(true);
  const [scenePrompt, setScenePrompt] = useState(() => (shots ?? []).map((shot, i) => `${i + 1}. ${shot}`).join('\n'));
  const [negativePrompt, setNegativePrompt] = useState('');
  const [seed, setSeed] = useState('');
  const [access, setAccess] = useState<(ReelAccess & { jobId: string }) | null>(null);
  const requestKey = useRef<{ shape: string; id: string }>();
  const autoPreviewFor = useRef<string | null>(null);
  const pendingJob = view?.jobs.find(active);
  const workingJob = pendingJob?.id;

  useEffect(() => {
    if (!shots?.length) return;
    setScenePrompt((current) => current.trim() ? current : shots.map((shot, i) => `${i + 1}. ${shot}`).join('\n'));
  }, [shots]);

  // Always reload from the API so finished MP4s in engage.reel_video_jobs reappear like covers.
  useEffect(() => {
    let cancelled = false;
    loadView(path).then(data => {
      if (cancelled) return;
      setView(current => {
        const local = current?.jobs ?? [];
        const byId = new Map<string, ReelJob>();
        for (const job of data.jobs) byId.set(job.id, job);
        for (const job of local) {
          if (!byId.has(job.id)) byId.set(job.id, job);
        }
        return { ...data, jobs: [...byId.values()].slice(0, 8) };
      });
    }).catch(err => { if (!cancelled) setError(formatError(err)); });
    return () => { cancelled = true; };
  }, [path, coverUrl]);

  useEffect(() => {
    if (!initialJob) return;
    setView(current => {
      if (!current) {
        return {
          configured: true, monthlyLimitCents: null, canConfigure: false, canGenerate: false, profiles: [], jobs: [initialJob],
        };
      }
      const exists = current.jobs.some(job => job.id === initialJob.id);
      return {
        ...current,
        jobs: exists
          ? current.jobs.map(job => (job.id === initialJob.id ? { ...job, ...initialJob } : job))
          : [initialJob, ...current.jobs].slice(0, 8),
      };
    });
  }, [initialJob]);

  useEffect(() => {
    if (!workingJob) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const { job } = await request<{ job: ReelJob }>(`${path}/${workingJob}/refresh`, 'POST', {});
        if (cancelled) return;
        setPollDelayed(false);
        setView(current => current && { ...current, jobs: current.jobs.map(previous => previous.id === job.id ? job : previous) });
        onJobUpdate?.(job);
        if (!active(job)) return;
      } catch (err) {
        if (cancelled) return;
        setPollDelayed(true);
        if (unavailable(err)) return;
      }
      timer = setTimeout(poll, 8000);
    };
    timer = setTimeout(poll, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [path, workingJob, onJobUpdate]);

  // Open a saved MP4 automatically once it is ready (same as a cover image appearing).
  useEffect(() => {
    const readyId = view?.jobs.find(job => job.status === 'ready')?.id;
    if (!readyId || access?.jobId === readyId || autoPreviewFor.current === readyId) return;
    let cancelled = false;
    autoPreviewFor.current = readyId;
    setPreviewing(true);
    setError('');
    void fetchAPI<ReelAccess>(`${path}/${readyId}/access`)
      .then((urls) => {
        if (cancelled) return;
        if (!urls?.previewUrl) throw new Error('Could not open the saved Reel video.');
        setAccess({ jobId: readyId, ...urls });
      })
      .catch((err) => {
        if (cancelled) return;
        autoPreviewFor.current = null;
        setError(formatError(err));
      })
      .finally(() => {
        if (!cancelled) setPreviewing(false);
      });
    return () => {
      cancelled = true;
      // Allow a remount/effect re-run to retry if this attempt never landed access.
      if (autoPreviewFor.current === readyId) autoPreviewFor.current = null;
    };
  }, [view, access?.jobId, path]);

  if (!view) return error ? <p role="alert" className="text-sm text-red-700">{error}</p> : <p role="status" className="text-sm">Loading Reel video…</p>;
  const quality = view.profiles.find(item => item.id === profile);
  const readyJob = view.jobs.find(job => job.id === access?.jobId) ?? view.jobs.find(job => job.status === 'ready');
  const studioJob = initialJob ? view.jobs.find(job => job.id === initialJob.id) : view.jobs.find(job => job.status === 'failed' || job.status === 'unknown') ?? null;
  const extended = profile === 'extended_15' || profile === 'extended_30';

  async function generate() {
    if (!quality || busy || workingJob || !view?.canGenerate || !coverUrl) return;
    const prompt = scenePrompt.trim().slice(0, SCENE_PROMPT_MAX);
    const seedValue = seed.trim() === '' ? undefined : Number(seed);
    if (seedValue != null && (!Number.isInteger(seedValue) || seedValue < 0)) {
      setError('Seed must be a whole number ≥ 0.');
      return;
    }
    const shape = JSON.stringify([contentId, profile, motion, quality.costCents, prompt, withAudio, resolution, negativePrompt, seedValue]);
    if (requestKey.current?.shape !== shape) requestKey.current = { shape, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    setPollDelayed(false);
    try {
      const result = await reelVideoApi.start(contentId, quality, motion, requestKey.current.id, {
        ...(prompt ? { prompt } : shots ? { shots } : {}),
        withAudio: extended ? false : withAudio,
        resolution,
        ...(negativePrompt.trim() && !extended ? { negativePrompt: negativePrompt.trim() } : {}),
        ...(seedValue != null && !extended ? { seed: seedValue } : {}),
      });
      requestKey.current = undefined;
      setView(current => current && { ...current, jobs: [result.job, ...current.jobs.filter(job => job.id !== result.job.id)].slice(0, 8) });
      onJobUpdate?.(result.job);
    } catch (err) { setError(formatError(err)); }
    finally { setBusy(false); }
  }

  async function preview(jobId: string) {
    if (previewing) return;
    setPreviewing(true);
    setError('');
    try {
      const urls = await fetchAPI<ReelAccess>(`${path}/${jobId}/access`);
      if (!urls?.previewUrl) throw new Error('Could not open the saved Reel video.');
      autoPreviewFor.current = jobId;
      setAccess({ jobId, ...urls });
    } catch (err) { setError(formatError(err)); }
    finally { setPreviewing(false); }
  }

  async function share(jobId: string) {
    if (sharing || sharedMedia || busy || workingJob) return;
    setSharing(true);
    setError('');
    try {
      const result = await marketingRequest<{ mediaId: string }>(`/content/${encodeURIComponent(contentId)}/publish-reel`, {
        method: 'POST', body: JSON.stringify({ jobId }),
      }, undefined, 150_000);
      setSharedMedia(result.mediaId);
      setReconnectIg(false);
    } catch (err) {
      const message = formatError(err);
      setError(message);
      if (/reconnect Instagram|unreadable|Connect this workspace/i.test(message)) setReconnectIg(true);
    } finally { setSharing(false); }
  }

  return (
    <section className="reel-video" aria-labelledby={`${panelId}-title`}>
      <header className="reel-video__header">
        <span className="reel-video__mark"><Clapperboard size={20} aria-hidden="true" /></span>
        <div>
          <h4 id={`${panelId}-title`}>Reel video</h4>
          <p>Animate your cover into a vertical video.</p>
        </div>
      </header>
      <div className="reel-video__layout">
        <div className="reel-video__monitor">
          <div className="reel-video__frame">
            {access ? (
              <video
                key={access.previewUrl}
                src={access.previewUrl}
                controls
                playsInline
                preload="auto"
                autoPlay
                aria-label="Reel video preview"
                onError={() => setError('Preview could not play in the browser. Use Download MP4.')}
              />
            ) : coverUrl ? (
              <img src={coverUrl} alt="Reel cover" loading="lazy" />
            ) : <Film size={30} aria-hidden="true" />}
          </div>
          <div className="reel-video__monitor-footer">
            <span>{access && readyJob ? `${readyJob.seconds}s video` : coverUrl ? 'Cover preview' : 'No cover yet'}</span>
            <span>9:16</span>
          </div>
          {access ? <a className="reel-video__download" href={access.downloadUrl}><ArrowDownToLine size={15} aria-hidden="true" /> Download MP4</a> : null}
          {!access && readyJob ? (
            <button className="reel-video__download" disabled={previewing} type="button" onClick={() => void preview(readyJob.id)}>
              <Play size={15} aria-hidden="true" /> {previewing ? 'Opening…' : 'Open video'}
            </button>
          ) : null}
        </div>
        <div className="reel-video__controls">
          {view.canConfigure && view.configured ? (
            <>
              <fieldset className="reel-video__presets" disabled={busy || Boolean(pendingJob)}>
                <legend>Length and quality</legend>
                {view.profiles.map(item => (
                  <label className="reel-video__preset" key={item.id}>
                    <input name={`${panelId}-profile`} type="radio" value={item.id} checked={profile === item.id} onChange={() => setProfile(item.id)} />
                    <span className="reel-video__choice">
                      <span><strong>{presets[item.id].title}</strong> <span>{item.seconds}s</span></span>{' '}
                      <small>{presets[item.id].description} · {usd(item.costCents)}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className="reel-video__field">Camera motion
                <select value={motion} disabled={busy || Boolean(pendingJob)} onChange={event => setMotion(event.target.value as typeof motion)}>
                  {motions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="reel-video__field">Resolution
                <select value={resolution} disabled={busy || Boolean(pendingJob)} onChange={event => setResolution(event.target.value as ReelResolution)}>
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                  <option value="4k">4K</option>
                </select>
              </label>
              <label className="reel-video__field">Fal prompt / storyboard
                <textarea
                  rows={6}
                  maxLength={SCENE_PROMPT_MAX}
                  value={scenePrompt}
                  disabled={busy || Boolean(pendingJob)}
                  onChange={event => setScenePrompt(event.target.value)}
                  placeholder="Describe the motion beats Fal should animate from the cover…"
                />
              </label>
              {!extended ? (
                <>
                  <label className="reel-video__check">
                    <input type="checkbox" checked={withAudio} disabled={busy || Boolean(pendingJob)} onChange={event => setWithAudio(event.target.checked)} />
                    Generate audio (Veo)
                  </label>
                  <label className="reel-video__field">Negative prompt
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={negativePrompt}
                      disabled={busy || Boolean(pendingJob)}
                      onChange={event => setNegativePrompt(event.target.value)}
                      placeholder="Optional — what Fal should avoid"
                    />
                  </label>
                  <label className="reel-video__field">Seed
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={seed}
                      disabled={busy || Boolean(pendingJob)}
                      onChange={event => setSeed(event.target.value)}
                      placeholder="Optional"
                    />
                  </label>
                </>
              ) : null}
              <p className="reel-video__help" id={`${panelId}-format`}>
                {resolution} · 9:16 · MP4{extended ? ' · Silent (Kling) · Cover auto-normalized to 9:16' : withAudio ? ' · Audio on (Veo)' : ' · Silent (Veo)'}
              </p>
              {!coverUrl ? <p className="reel-video__help">Create a Reel cover to start.</p> : null}
              {coverUrl && !view.canGenerate ? <p className="reel-video__help">Video generation is available for Reel drafts and approved Reels.</p> : null}
              <button className="reel-video__generate" type="button" aria-describedby={`${panelId}-format`} onClick={() => void generate()}
                disabled={!view.canGenerate || !coverUrl || !quality || busy || Boolean(pendingJob)}>
                {pendingJob || busy ? <Loader2 className="reel-video__spinner" size={17} aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
                {pendingJob ? 'Video in progress' : busy ? 'Submitting…' : `Generate video${quality ? ` · est. ${usd(quality.costCents)}` : ''}`}
              </button>
            </>
          ) : <p className="reel-video__help">{view.canConfigure ? 'Video generation is currently unavailable for this workspace.' : 'A workspace admin can generate videos for this Reel.'}</p>}
          {pendingJob ? <p className="reel-video__help" role="status">{pollDelayed ? 'Status update delayed. Reopen this Reel to check progress.' : `${labels[pendingJob.status]} · You can leave and return to check progress.`}</p> : null}
          {studioJob?.status === 'failed' || studioJob?.status === 'unknown' ? (
            <p className="reel-video__error" role="alert">{studioJob.status === 'unknown'
              ? 'The video result needs review. Check the workspace Fal account before retrying.'
              : jobHelp[studioJob.errorCode ?? ''] ?? 'Video generation failed. Your cover and storyboard are saved.'}</p>
          ) : null}
          {error ? <p className="reel-video__error" role="alert">{error}</p> : null}
          {sharedMedia ? <p role="status">Published on Instagram.</p> : readyJob && coverUrl && (role === 'admin' || role === 'manager') ? (
            <>
              <InstagramConnectionCard
                open={reconnectIg}
                onChange={(connection) => {
                  if (connection.connected && !connection.needsReconnect) setReconnectIg(false);
                  if (connection.needsReconnect) setReconnectIg(true);
                }}
              />
              <button className="reel-video__generate" type="button" disabled={sharing || busy || Boolean(workingJob)}
                onClick={() => void share(readyJob.id)}>{sharing ? 'Publishing…' : 'Publish Reel to Instagram'}</button>
              <p className="reel-video__help">Live Instagram share for this finished MP4. Requires SEND_MODE=live and a readable Instagram Graph connection.</p>
            </>
          ) : readyJob && coverUrl ? (
            <p className="reel-video__help">A workspace admin or manager can publish this Reel to Instagram.</p>
          ) : null}
        </div>
      </div>
      {view.jobs.length ? (
        <section className="reel-video__history" aria-labelledby={`${panelId}-history`}>
          <h5 id={`${panelId}-history`}>Video history</h5>
          <ul>
            {view.jobs.map(job => (
              <li key={job.id}>
                <div>
                  <strong>{presets[job.profile].title} · {job.seconds}s</strong>
                  <span className="reel-video__job-status" data-status={job.status}>{labels[job.status]}</span>
                  {job.status === 'unknown' ? <p className="reel-video__help">Check the workspace Fal account before retrying.</p> : null}
                  {job.errorCode && jobHelp[job.errorCode] ? <p className="reel-video__help">{jobHelp[job.errorCode]}</p> : null}
                </div>
                {job.status === 'ready' ? (
                  <button className="reel-video__secondary" type="button" disabled={previewing} onClick={() => void preview(job.id)}
                    aria-label={`Preview ${presets[job.profile].title} ${job.seconds}s video`}>
                    <Play size={14} aria-hidden="true" /> Preview
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
