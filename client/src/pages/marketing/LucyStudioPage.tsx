import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Send, Sparkles } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ReelVideoPanel } from '@/engage/ReelVideoPanel';
import { InstagramPublish } from '@/engage/InstagramPublish';
import { reelCost, reelHasAudio, reelPrice, reelVideoApi, type ReelJob, type ReelOptions, type ReelProfile } from '@/engage/reelVideoApi';
import { marketingAPI } from '@/lib/marketingApi';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/stores/authStore';
import { useMarketingContext } from './MarketingContext';
import { ViewportWrapper } from './components/bento/ViewportWrapper';
import { ContentTenantSwitch } from './components/ContentTenantSwitch';
import { appendDictation, LucyDictationControls, useLucyDictation } from './components/LucyDictation';
import { LucyQuestionChoices } from './components/LucyQuestionChoices';
import { useContentTenant, type ContentTenantKey } from './lib/contentTenant';
import { buildReelCoverPrompt, parseReelPackage } from './lib/reelStoryboard';
import { lucyStudioApi, type LucyChannel, type LucyStudioBrief, type LucyStudioDraft, type LucyStudioMessage } from './lib/lucyStudioApi';
import './lucy-studio.css';

const channels = { instagram: 'Instagram post', reel: 'Instagram Reel', email: 'Email' } satisfies Record<LucyChannel, string>;
/** Must fit a full Fal-sized cinematic paste (Kling prompt max 26k / server lucyTurnSchema). */
const MESSAGE_LIMIT = 26_000;
const LENGTH_LABEL: Record<ReelProfile, string> = { fast: 'Fast', studio: 'Studio', extended_15: 'Extended', extended_30: 'Extended' };
/** Openers that fill the composer, so a first message does not start from a blank box. */
const STARTERS = [
  { label: 'Reel', text: 'I want an Instagram Reel about ' },
  { label: 'Instagram post', text: 'I want an Instagram post about ' },
  { label: 'Story', text: 'I want an Instagram Story about ' },
  { label: 'Email', text: 'I want an email about ' },
];

function readChannel(value: string | null): LucyChannel | undefined {
  return value === 'instagram' || value === 'reel' || value === 'email' ? value : undefined;
}

function messageText(message: LucyStudioMessage, previous?: LucyStudioMessage): string {
  const interaction = previous?.role === 'assistant' ? previous.interaction : undefined;
  if (message.role !== 'user' || !message.selected || !interaction || interaction.type === 'text') return message.text;
  const choices = message.selected.map((index) => interaction.options[index]).join(' · ');
  return message.text ? `${choices}\n${message.text}` : choices;
}

export function LucyStudioPage(): JSX.Element {
  const [params] = useSearchParams();
  const { setup } = useContentTenant();
  const channelHint = readChannel(params.get('channel'));
  return <StudioConversation key={`${setup.orgKey}:${channelHint ?? 'all'}`} shop={setup.orgKey} channelHint={channelHint} />;
}

function StudioConversation({ shop, channelHint }: { shop: ContentTenantKey; channelHint?: LucyChannel }): JSX.Element {
  const id = useId();
  const navigate = useNavigate();
  const { openDetail, closeDetail, bumpContentDetail, invalidateWorkspace } = useMarketingContext();
  const { setup } = useContentTenant();
  const userId = useAuthStore((state) => state.user?.authUserId ?? state.user?.id ?? '');
  const [messages, setMessages] = useState<LucyStudioMessage[]>([]);
  const [input, setInput] = useState('');
  const [brief, setBrief] = useState<LucyStudioBrief | null>(null);
  const [draft, setDraft] = useState<LucyStudioDraft | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [stage, setStage] = useState<'thinking' | 'creating' | 'image' | null>(null);
  const [error, setError] = useState('');
  const [draftLocked, setDraftLocked] = useState(false);
  const [videoOptions, setVideoOptions] = useState<ReelOptions | 'unavailable' | null>(null);
  const [videoJob, setVideoJob] = useState<ReelJob | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const latestRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const turnController = useRef<AbortController | null>(null);
  const draftRequestId = useRef<string | null>(null);
  const [coverDirection, setCoverDirection] = useState('');
  const creating = useRef(false);
  const disposed = useRef(false);
  const busy = stage !== null;
  const composerDisabled = busy || draftLocked || messages.length >= 24;
  const dictation = useLucyDictation(composerDisabled || !userId, (text) => {
    setInput((current) => appendDictation(current, text).slice(0, MESSAGE_LIMIT));
  });
  const dictating = dictation.phase !== null;
  const questionIndex = messages.length - (stage === 'thinking' ? 2 : 1);
  const questionMessage = messages[questionIndex];
  const interaction = questionMessage?.role === 'assistant' ? questionMessage.interaction : undefined;
  const questionInTurkish = interaction?.language === 'tr';
  const questionId = `${id}-question-${questionIndex}`;
  const wantsVideo = brief?.channel === 'reel';
  const hasBrief = brief !== null;
  const quote = wantsVideo && videoOptions && videoOptions !== 'unavailable' && videoOptions.configured && videoOptions.canConfigure
    ? videoOptions.profiles.find((profile) => profile.id === (brief.reelProfile ?? 'fast')) : undefined;
  const briefAudio = Boolean(quote && reelHasAudio(quote.id) && brief?.withAudio !== false);
  const videoWorking = Boolean(videoJob && ['submitting', 'queued', 'rendering'].includes(videoJob.status));

  useEffect(() => {
    disposed.current = false;
    return () => { disposed.current = true; turnController.current?.abort(); };
  }, []);

  useEffect(() => {
    if (messages.length || stage === 'thinking') latestRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages, stage]);

  // On a phone the brief sits below the chat: bring it into view so the approval is not missed.
  useEffect(() => {
    if (hasBrief && window.matchMedia?.('(max-width: 48rem)').matches) {
      previewRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    }
  }, [hasBrief]);

  useEffect(() => {
    if (!wantsVideo) {
      setVideoOptions(null);
      return;
    }
    const controller = new AbortController();
    void reelVideoApi.options(controller.signal).then((options) => {
      if (!controller.signal.aborted) setVideoOptions(Array.isArray(options.profiles) ? options : 'unavailable');
    }).catch(() => {
      if (!controller.signal.aborted) setVideoOptions('unavailable');
    });
    return () => controller.abort();
  }, [wantsVideo]);

  function reset() {
    dictation.cancel();
    setMessages([]);
    setInput('');
    setBrief(null);
    setDraft(null);
    setError('');
    setImageUrl('');
    setVideoJob(null);
    setDraftLocked(false);
    draftRequestId.current = null;
    setCoverDirection('');
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function send(selected?: number[]) {
    const text = input.trim();
    if ((!text && !selected?.length) || !userId || turnController.current || creating.current || composerDisabled || dictating) return;
    const next: LucyStudioMessage[] = [...messages, { role: 'user', text, selected }];
    const controller = new AbortController();
    turnController.current = controller;
    setInput('');
    setMessages(next);
    setError('');
    setStage('thinking');
    try {
      const reply = await lucyStudioApi.turn(userId, { shop, channel: channelHint, messages: next }, controller.signal);
      if (disposed.current) return;
      setMessages([...next, { role: 'assistant', text: reply.message, interaction: reply.kind === 'question' ? reply.interaction : undefined }]);
      setBrief(reply.kind === 'brief' ? reply.brief : null);
      draftRequestId.current = null;
    } catch (err) {
      if (disposed.current) return;
      setMessages(messages);
      setInput(text);
      setError(err instanceof Error ? err.message : 'Could not reach Lucy. Try again.');
    } finally {
      turnController.current = null;
      if (!disposed.current) {
        setStage(null);
        if (!selected) requestAnimationFrame(() => inputRef.current?.focus());
      }
    }
  }

  async function createDraft() {
    if (!brief || turnController.current || creating.current || !userId || dictating || (wantsVideo && !videoOptions)) return;
    creating.current = true;
    if (!draftRequestId.current) {
      draftRequestId.current = crypto.randomUUID();
    }
    const requestId = draftRequestId.current;
    setDraftLocked(true);
    setStage('creating');
    setError('');
    try {
      const result = draft ?? await lucyStudioApi.draft(userId, { shop, requestId, brief });
      if (disposed.current) return;
      setDraft(result);
      void invalidateWorkspace();
      if (result.draft.channel !== 'instagram') return;
      let cover = imageUrl || result.draft.image_url || '';
      if (!cover && result.draft.image_prompt) {
        setStage('image');
        // If the earlier response was interrupted, recover the stored cover before regenerating it.
        if (draft) cover = (await marketingAPI.getContent(userId, result.draft.id)).image_url ?? '';
        if (!cover && !disposed.current) {
          const image = await marketingAPI.regenerateContentImage(userId, result.draft.id, {
            image_prompt: result.draft.image_prompt,
            aspect_ratio: brief.channel === 'reel' || brief.format === 'story' ? '9:16' : '1:1',
          });
          if (!image.success || !image.image_url) throw new Error(image.error || 'Could not generate the image. Your copy is saved.');
          cover = image.image_url;
        }
      }
      if (disposed.current) return;
      setImageUrl(cover);
      bumpContentDetail();
    } catch (err) {
      if (!disposed.current) setError(err instanceof Error ? err.message : 'Could not create the draft. Try again.');
    } finally {
      creating.current = false;
      if (!disposed.current) setStage(null);
    }
  }

  async function regenerateCover() {
    if (!draft || !brief || busy || creating.current) return;
    creating.current = true;
    setStage('image');
    setError('');
    try {
      const revised = coverDirection.trim();
      const opening = brief.shots?.[0] ?? brief.creative;
      // Always rebuild from shot 1 so stale drafts (weak prompts) cannot drift from the storyboard.
      const imagePrompt = buildReelCoverPrompt(opening, brief.creative, {
        product: brief.product,
        adjustment: revised || undefined,
      });
      const result = await marketingAPI.regenerateContentImage(userId, draft.draft.id, {
        image_prompt: imagePrompt,
        aspect_ratio: '9:16',
      });
      if (!result.success || !result.image_url) throw new Error(result.error || 'Could not update the Reel cover.');
      setImageUrl(result.image_url);
      bumpContentDetail();
      setCoverDirection('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the Reel cover.');
    } finally {
      creating.current = false;
      if (!disposed.current) setStage(null);
    }
  }

  function openDraft() {
    if (!draft) return;
    const design = draft.draft.body_design;
    const projectId =
      design
      && typeof design === 'object'
      && design.generatorSource === 'ai-email-studio'
      && typeof design.ai_email_project_id === 'string'
        ? design.ai_email_project_id
        : null;
    if (draft.draft.channel === 'email' && projectId) {
      navigate(
        `${ROUTES.MARKETING_EMAIL_STUDIO}?projectId=${encodeURIComponent(projectId)}&contentId=${encodeURIComponent(draft.draft.id)}&returnTo=lucy`,
      );
      return;
    }
    openDetail({ type: 'content', id: draft.draft.id });
  }

  const channel = brief?.channel ?? channelHint;
  const briefFormat = brief?.channel === 'instagram' && brief.format === 'story' ? 'Instagram Story'
    : channel ? channels[channel] : '';
  const approvalLabel = draftLocked ? 'Retry creation' : quote ? 'Approve & create Reel cover'
    : wantsVideo ? 'Approve & save Reel draft' : brief?.channel === 'email' ? 'Approve & create email' : 'Approve & create post';
  const videoNotice = videoOptions && videoOptions !== 'unavailable' && !videoOptions.canConfigure
    ? 'A workspace admin can generate this Reel. You can save the cover and storyboard now.'
    : videoOptions && videoOptions !== 'unavailable' && !videoOptions.configured
      ? 'This workspace has no video account yet. Ask Messign to connect its own Fal key. You can still save the cover and storyboard.'
      : 'Video generation is unavailable for this workspace. You can still save the cover and storyboard.';
  const previewCaption = draft && (parseReelPackage(draft.draft.body ?? '')?.caption ?? draft.draft.body);
  const emailStudioProjectId =
    draft?.draft.body_design
    && typeof draft.draft.body_design === 'object'
    && draft.draft.body_design.generatorSource === 'ai-email-studio'
    && typeof draft.draft.body_design.ai_email_project_id === 'string'
      ? draft.draft.body_design.ai_email_project_id
      : null;
  return (
    <ViewportWrapper className="lucy-studio-surface min-h-0 flex-1">
      <div className="lucy-studio" data-theme="light">
        <header className="lucy-studio__top">
          <Link to={ROUTES.MARKETING} aria-disabled={busy} onClick={(event) => {
            if (busy) event.preventDefault();
            else closeDetail();
          }}><ArrowLeft size={17} aria-hidden="true" /> Offers</Link>
          <Link to={ROUTES.MARKETING_REELS}>Saved Reels</Link>
          <fieldset disabled={busy || dictating} className="lucy-studio__shop"><ContentTenantSwitch /></fieldset>
        </header>
        <div className="lucy-studio__intro">
          <span className="lucy-studio__mark"><Sparkles size={25} strokeWidth={1.65} aria-hidden="true" /></span>
          <div>
            <h1>Create with Lucy</h1>
            <p>Tell Lucy what you want to make. Review the brief here and approve it when you’re ready to create.</p>
          </div>
        </div>

        <div className="lucy-studio__layout">
          <section className="lucy-studio__chat" aria-label="Conversation with Lucy">
            <div className="lucy-studio__bar">
              <div><strong>Lucy</strong>{briefFormat ? <span>{briefFormat}</span> : null}</div>
              {messages.length ? <button type="button" disabled={busy} onClick={reset}>New conversation</button> : null}
            </div>
            <div className="lucy-studio__messages" role="log" aria-live="polite">
              <div className="lucy-studio__message">
                <span className="lucy-studio__avatar" aria-hidden="true"><Sparkles size={16} /></span>
                <p>{channelHint ? `What should this ${channels[channelHint].toLowerCase()} say or show?` : 'What would you like to create? Tell me about the Instagram post, Reel or email you have in mind.'}</p>
              </div>
              {!messages.length && !channelHint ? (
                <div className="lucy-studio__starters" aria-label="Start with">
                  {STARTERS.map((starter) => (
                    <button key={starter.label} type="button" disabled={composerDisabled}
                      onClick={() => { setInput(starter.text); inputRef.current?.focus(); }}>{starter.label}</button>
                  ))}
                </div>
              ) : null}
              {messages.map((message, index) => (
                <div key={index} className={`lucy-studio__message lucy-studio__message--${message.role}`}>
                  {message.role === 'assistant' ? <span className="lucy-studio__avatar" aria-hidden="true"><Sparkles size={16} /></span> : null}
                  <p id={message.role === 'assistant' ? `${id}-question-${index}` : undefined}>
                    <span className="sr-only">{message.role === 'assistant' ? 'Lucy: ' : 'You: '}</span>{messageText(message, messages[index - 1])}
                  </p>
                </div>
              ))}
              {stage === 'thinking' ? <p role="status" className="lucy-studio__status"><Loader2 size={16} aria-hidden="true" /> Lucy is working on your brief…</p> : null}
              <div ref={latestRef} />
            </div>
            {error && !draftLocked ? <p role="alert" className="lucy-studio__error">{error}</p> : null}
            {interaction && interaction.type !== 'text' ? (
              <LucyQuestionChoices key={questionIndex} interaction={interaction} questionId={questionId}
                disabled={composerDisabled || !userId || dictating} onAnswer={(selection) => void send(selection)} />
            ) : null}
            <form className="lucy-studio__composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
              <label className="sr-only" htmlFor={`${id}-idea`}>Message Lucy</label>
              <textarea id={`${id}-idea`} ref={inputRef} rows={2} maxLength={MESSAGE_LIMIT} value={input} disabled={composerDisabled}
                aria-describedby={interaction ? questionId : undefined}
                placeholder={interaction?.type === 'text' ? (questionInTurkish ? 'Kısa yanıtını yaz…' : 'Type a short answer…')
                  : interaction ? (questionInTurkish ? 'Kendi yanıtını yaz veya bir not ekle…' : 'Type your own answer or add a note…')
                    : brief ? 'Tell Lucy what you would change…' : 'Describe your idea, audience or goal…'}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }} />
              <LucyDictationControls dictation={dictation} light />
              <button className="lucy-studio__primary" type="submit" disabled={!input.trim() || composerDisabled || !userId || dictating}>
                <Send size={17} aria-hidden="true" /> {interaction?.type === 'text' ? (questionInTurkish ? 'Yanıtı gönder' : 'Send answer') : 'Send'}
              </button>
              {messages.length >= 24 && !brief ? <p className="lucy-studio__status">Start a new conversation to try a shorter brief.</p> : null}
            </form>
          </section>

          <section ref={previewRef} className="lucy-studio__preview" aria-labelledby={`${id}-preview`}>
            <div className="lucy-studio__preview-content">
              <h2 id={`${id}-preview`}>{draft ? 'Draft preview' : 'Creative brief'}</h2>
              {!brief ? <p className="lucy-studio__muted">Lucy’s proposal will appear here when the idea is ready to review.</p> : null}
              {brief && !draft ? (
                <>
                  <p className="lucy-studio__format">{briefFormat} · {brief.language === 'tr' ? 'Turkish' : 'English'}</p>
                  <h3>{brief.title}</h3>
                  <dl>
                    <div><dt>Goal</dt><dd>{brief.goal}</dd></div>
                    <div><dt>Audience</dt><dd>{brief.audience}</dd></div>
                    <div><dt>Tone</dt><dd>{brief.tone}</dd></div>
                    <div><dt>{brief.channel === 'email' ? 'Email structure' : 'Visual direction'}</dt><dd>{brief.creative}</dd></div>
                    {brief.product ? <div><dt>Product</dt><dd>{brief.product}</dd></div> : null}
                  </dl>
                  {brief.channel === 'reel' && brief.shots ? <ol className="lucy-studio__shots" aria-label="Storyboard">{brief.shots.map((shot, i) => <li key={i}>{shot}</li>)}</ol> : null}
                  {wantsVideo && !videoOptions ? <p role="status" className="lucy-studio__muted">Checking video availability…</p> : null}
                  {quote && videoOptions && videoOptions !== 'unavailable' ? (
                    <fieldset className="lucy-studio__length" disabled={busy || draftLocked}>
                      <legend>Video length</legend>
                      <div>
                        {videoOptions.profiles.map((option) => (
                          <label key={option.id}>
                            <input type="radio" name={`${id}-length`} checked={option.id === quote.id}
                              onChange={() => { setBrief({ ...brief, reelProfile: option.id }); draftRequestId.current = null; }} />
                            <span>{LENGTH_LABEL[option.id]} {option.seconds}s · {reelPrice(reelCost(option, reelHasAudio(option.id) && brief.withAudio !== false))}</span>
                          </label>
                        ))}
                      </div>
                      {reelHasAudio(quote.id) ? (
                        <label className="lucy-studio__sound">
                          <input type="checkbox" checked={briefAudio}
                            onChange={(event) => { setBrief({ ...brief, withAudio: event.target.checked }); draftRequestId.current = null; }} />
                          <span>With sound</span>
                        </label>
                      ) : <p className="lucy-studio__muted">Extended videos are silent.</p>}
                    </fieldset>
                  ) : null}
                  {quote ? <p className="lucy-studio__muted">{quote.seconds}s · 9:16 · {briefAudio ? 'MP4 with sound' : 'Silent MP4'} · Estimated video cost {reelPrice(reelCost(quote, briefAudio))}. It is spent only when you generate the video.</p> : null}
                  {wantsVideo && videoOptions && !quote ? <p className="lucy-studio__muted">{videoNotice}</p> : null}
                </>
              ) : null}
              {draft ? (
                <>
                  <p className="lucy-studio__format"><Check size={14} aria-hidden="true" /> Saved as draft</p>
                  {wantsVideo ? <ReelSteps cover={Boolean(imageUrl)} video={videoJob?.status === 'ready'} /> : null}
                  <h3>{draft.draft.title}</h3>
                  {wantsVideo && imageUrl ? (
                    <ReelVideoPanel
                      key={draft.draft.id}
                      contentId={draft.draft.id}
                      coverUrl={imageUrl}
                      initialJob={videoJob ?? undefined}
                      shots={brief?.shots}
                      onJobUpdate={setVideoJob}
                      initialProfile={brief?.reelProfile}
                      initialWithAudio={brief?.withAudio}
                      caption={previewCaption}
                      publishAllowed={setup.publishAllowed}
                      blockedReason={coverDirection.trim() ? 'Apply or clear the cover change first.' : undefined}
                      onPublished={() => { void invalidateWorkspace(); }}
                    />
                  ) : imageUrl ? (
                    <img className="lucy-studio__image" src={imageUrl} alt="Generated Instagram creative" />
                  ) : null}
                  {draft.draft.channel === 'email'
                    ? (
                      <p className="lucy-studio__muted">
                        {emailStudioProjectId
                          ? 'Open Email Studio to watch the design generate and edit the compiled HTML. Unlayer is not used.'
                          : 'Open the draft to preview and edit the email design.'}
                      </p>
                    )
                    : previewCaption ? <p className="lucy-studio__caption">{previewCaption}</p> : null}
                  {!wantsVideo && draft.draft.channel === 'instagram' && imageUrl && setup.publishAllowed ? (
                    <InstagramPublish
                      key={draft.draft.id}
                      contentId={draft.draft.id}
                      kind={brief?.format === 'story' ? 'story' : 'photo'}
                      caption={previewCaption}
                      onPublished={() => { void invalidateWorkspace(); }}
                    />
                  ) : null}
                  {wantsVideo && imageUrl && !videoWorking ? (
                    <details className="lucy-studio__cover">
                      <summary>Change the cover</summary>
                      <label htmlFor={`${id}-cover`}>Cover adjustments</label>
                      <textarea id={`${id}-cover`} className="rounded-lg border border-[#e6ddd4] p-2" rows={2}
                        maxLength={350} value={coverDirection} disabled={busy}
                        onChange={(event) => setCoverDirection(event.target.value)} placeholder="Describe what to change in the cover…" />
                      <button className="lucy-studio__primary" type="button" disabled={busy}
                        onClick={() => void regenerateCover()}>Regenerate cover</button>
                    </details>
                  ) : null}
                  {stage === 'image' ? <p role="status" className="lucy-studio__status"><Loader2 size={16} aria-hidden="true" /> Generating the {wantsVideo ? 'Reel cover' : 'image'}…</p> : null}
                </>
              ) : null}
              {error && draftLocked ? <p role="alert" className="lucy-studio__error">{error}</p> : null}
            </div>
            {brief && !busy && (!draft || (error && !imageUrl)) ? (
              <div className="lucy-studio__actions">
                {!draftLocked ? <p className="lucy-studio__muted">Review the brief or ask Lucy for changes in the chat.</p> : null}
                <button className="lucy-studio__primary" type="button" disabled={!userId || dictating || Boolean(input.trim()) || (wantsVideo && !videoOptions)} onClick={() => void createDraft()}>
                  <Sparkles size={17} aria-hidden="true" /> {approvalLabel}
                </button>
              </div>
            ) : null}
            {stage === 'creating' ? <p role="status" className="lucy-studio__status lucy-studio__actions"><Loader2 size={16} aria-hidden="true" /> Creating your draft…</p> : null}
            {draft && !busy ? <div className="lucy-studio__actions">
              <button className="lucy-studio__primary" type="button" onClick={openDraft}>Open {wantsVideo ? 'Reel' : draft.draft.channel === 'email' ? 'email' : 'post'} editor <ArrowRight size={17} aria-hidden="true" /></button>
            </div> : null}
          </section>
        </div>
      </div>
    </ViewportWrapper>
  );
}

/** Where the creator is on the way from a saved draft to a published Reel. */
function ReelSteps({ cover, video }: { cover: boolean; video: boolean }): JSX.Element {
  const current = video ? 2 : cover ? 1 : 0;
  return (
    <ol className="lucy-studio__steps" aria-label="Reel progress">
      {['Approve the cover', 'Generate the video', 'Publish'].map((label, index) => (
        <li key={label} aria-current={index === current ? 'step' : undefined} data-done={index < current}>{label}</li>
      ))}
    </ol>
  );
}
