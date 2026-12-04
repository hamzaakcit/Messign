import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDownToLine, Clapperboard, Film, Loader2, Play, Settings2, Sparkles } from 'lucide-react';
import { fetchAPI } from '@/lib/apiCore';
import { reelPrice as usd, reelVideoApi, reelVideoPath, type ReelJob, type ReelOptions, type ReelProfile as Profile, type ReelStatus as Status } from './reelVideoApi';
import './reel-video-panel.css';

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
  provider_rejected: 'Fal rejected the request. Check the account and cover, then try again.',
  extended_cover_required: 'Save a 9:16 Reel cover before generating an extended video.',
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

export function ReelVideoPanel({ contentId, coverUrl, initialJob, shots }: {
  contentId: string;
  coverUrl?: string | null;
  initialJob?: ReelJob;
  shots?: string[];
}) {
  const path = reelVideoPath(contentId);
  const panelId = useId();
  const [view, setView] = useState<ReelView | null>(() => initialJob ? {
    configured: true, monthlyLimitCents: null, canConfigure: false, canGenerate: false, profiles: [], jobs: [initialJob],
  } : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [pollDelayed, setPollDelayed] = useState(false);
  const [profile, setProfile] = useState<Profile>('studio');
  const [motion, setMotion] = useState<(typeof motions)[number][0]>('push_in');
  const [apiKey, setApiKey] = useState('');
  const [budget, setBudget] = useState('25');
  const [access, setAccess] = useState<(ReelAccess & { jobId: string }) | null>(null);
  const requestKey = useRef<{ shape: string; id: string }>();
  const pendingJob = view?.jobs.find(active);
  const workingJob = pendingJob?.id;

  useEffect(() => {
    if (initialJob) return;
    let cancelled = false;
    loadView(path).then(data => {
      if (!cancelled) {
        setView(data);
        if (data.monthlyLimitCents) setBudget(String(data.monthlyLimitCents / 100));
      }
    }).catch(err => { if (!cancelled) setError(formatError(err)); });
    return () => { cancelled = true; };
  }, [path, coverUrl, initialJob]);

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
        if (!active(job)) return;
      } catch (err) {
        if (cancelled) return;
        setPollDelayed(true);
        if (unavailable(err)) return;
      }
      timer = setTimeout(poll, 8000);
    };
    timer = setTimeout(poll, 6500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [path, workingJob]);

  if (!view) return error ? <p role="alert" className="text-sm text-red-700">{error}</p> : <p role="status" className="text-sm">Loading Reel video…</p>;
  const quality = view.profiles.find(item => item.id === profile);
  const readyJob = view.jobs.find(job => job.id === access?.jobId) ?? view.jobs.find(job => job.status === 'ready');
  const studioJob = initialJob ? view.jobs.find(job => job.id === initialJob.id) : null;
  const extended = profile === 'extended_15' || profile === 'extended_30';

  async function saveSettings() {
    setBusy(true);
    setError('');
    try {
      await request('/engage/reel-videos/settings', 'PUT', { apiKey, monthlyLimitCents: Math.round(Number(budget) * 100) });
      setApiKey('');
      setView(await loadView(path));
    } catch (err) { setError(formatError(err)); }
    finally { setBusy(false); }
  }

  async function generate() {
    if (!quality || busy || workingJob || !view?.canGenerate || !coverUrl) return;
    const shape = JSON.stringify([contentId, profile, motion, quality.costCents, shots]);
    if (requestKey.current?.shape !== shape) requestKey.current = { shape, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    setPollDelayed(false);
    try {
      const result = await reelVideoApi.start(contentId, quality, motion, requestKey.current.id, shots);
      requestKey.current = undefined;
      setView(current => current && { ...current, jobs: [result.job, ...current.jobs.filter(job => job.id !== result.job.id)].slice(0, 8) });
    } catch (err) { setError(formatError(err)); }
    finally { setBusy(false); }
  }

  async function preview(jobId: string) {
    if (previewing) return;
    setPreviewing(true);
    setError('');
    try { setAccess({ jobId, ...await fetchAPI<ReelAccess>(`${path}/${jobId}/access`) }); }
    catch (err) { setError(formatError(err)); }
    finally { setPreviewing(false); }
  }

  return (
    <section className="reel-video" aria-labelledby={`${panelId}-title`}>
      <header className="reel-video__header">
        <span className="reel-video__mark"><Clapperboard size={20} aria-hidden="true" /></span>
        <div>
          <h4 id={`${panelId}-title`}>Reel video</h4>
          <p>{initialJob ? '1080p · 9:16 · MP4 · Silent' : 'Animate your cover into a vertical video.'}</p>
        </div>
      </header>
      <div className="reel-video__layout">
        <div className="reel-video__monitor">
          <div className="reel-video__frame">
            {access ? (
              <video src={access.previewUrl} controls playsInline preload="metadata" aria-label="Reel video preview" />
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
              <Play size={15} aria-hidden="true" /> Open video
            </button>
          ) : null}
        </div>
        <div className="reel-video__controls">
          {!initialJob && (view.canConfigure && view.configured ? (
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
              <p className="reel-video__help" id={`${panelId}-format`}>1080p · 9:16 · MP4 · No dialogue track{extended ? ' · Requires a saved 9:16 cover' : ''}</p>
              {!coverUrl ? <p className="reel-video__help">Create a Reel cover to start.</p> : null}
              {coverUrl && !view.canGenerate ? <p className="reel-video__help">Video generation is available for Reel drafts and approved Reels.</p> : null}
              <button className="reel-video__generate" type="button" aria-describedby={`${panelId}-format`} onClick={() => void generate()}
                disabled={!view.canGenerate || !coverUrl || !quality || busy || Boolean(pendingJob)}>
                {pendingJob || busy ? <Loader2 className="reel-video__spinner" size={17} aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
                {pendingJob ? 'Video in progress' : busy ? 'Submitting…' : `Generate video${quality ? ` · est. ${usd(quality.costCents)}` : ''}`}
              </button>
            </>
          ) : <p className="reel-video__help">{view.canConfigure ? 'Connect Fal and set a monthly limit to start generating videos.' : 'A workspace admin can generate videos for this Reel.'}</p>)}
          {pendingJob ? <p className="reel-video__help" role="status">{pollDelayed ? 'Status update delayed. Reopen this Reel to check progress.' : `${labels[pendingJob.status]} · You can leave and return to check progress.`}</p> : null}
          {studioJob?.status === 'failed' || studioJob?.status === 'unknown' ? (
            <p className="reel-video__error" role="alert">{studioJob.status === 'unknown'
              ? 'The video result needs review. Check the workspace Fal account before retrying.'
              : jobHelp[studioJob.errorCode ?? ''] ?? 'Video generation failed. Your cover and storyboard are saved.'}</p>
          ) : null}
          {error ? <p className="reel-video__error" role="alert">{error}</p> : null}
          {!initialJob && view.canConfigure ? (
            <details className="reel-video__settings" open={!view.configured || undefined}>
              <summary><Settings2 size={15} aria-hidden="true" /> Fal settings{view.monthlyLimitCents ? ` · ${usd(view.monthlyLimitCents)}/month` : ''}</summary>
              <form onSubmit={event => { event.preventDefault(); void saveSettings(); }}>
                <label className="reel-video__field">Fal API key<input type="password" autoComplete="off" required minLength={12} maxLength={512} value={apiKey} onChange={event => setApiKey(event.target.value)} /></label>
                <label className="reel-video__field">Monthly limit (USD)<input type="number" min="1.60" max="1000" step="0.01" required value={budget} onChange={event => setBudget(event.target.value)} /></label>
                <button className="reel-video__secondary" disabled={busy || Boolean(workingJob)} type="submit">Save Fal settings</button>
              </form>
            </details>
          ) : null}
        </div>
      </div>
      {!initialJob && view.jobs.length ? (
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
