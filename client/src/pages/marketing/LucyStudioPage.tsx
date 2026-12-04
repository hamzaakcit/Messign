import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Check, Film, Instagram, Loader2, Mail, Send, Sparkles } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { marketingAPI } from '@/lib/marketingApi';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/stores/authStore';
import { useMarketingContext } from './MarketingContext';
import { NewOfferPage } from './NewOfferPage';
import { ViewportWrapper } from './components/bento/ViewportWrapper';
import { ContentTenantSwitch } from './components/ContentTenantSwitch';
import { appendDictation, LucyDictationControls, useLucyDictation } from './components/LucyDictation';
import { useContentTenant, type ContentTenantKey } from './lib/contentTenant';
import { parseReelPackage } from './lib/reelStoryboard';
import { lucyStudioApi, type LucyChannel, type LucyStudioBrief, type LucyStudioDraft, type LucyStudioMessage } from './lib/lucyStudioApi';
import './lucy-studio.css';

const channels = {
  instagram: { label: 'Instagram post', icon: Instagram, start: 'I’d like to create an Instagram post.' },
  reel: { label: 'Instagram Reel', icon: Film, start: 'I’d like to create an Instagram Reel.' },
  email: { label: 'Email', icon: Mail, start: 'I’d like to create an email.' },
} satisfies Record<LucyChannel, { label: string; icon: typeof Instagram; start: string }>;
const MESSAGE_LIMIT = 2000;

function readChannel(value: string | null): LucyChannel | undefined {
  return value === 'instagram' || value === 'reel' || value === 'email' ? value : undefined;
}

export function LucyStudioPage(): JSX.Element {
  const [params] = useSearchParams();
  const { setup } = useContentTenant();
  if (params.get('mode') === 'manual') return <NewOfferPage />;
  const channelHint = readChannel(params.get('channel'));
  return <StudioConversation key={`${setup.orgKey}:${channelHint ?? 'all'}`} shop={setup.orgKey} channelHint={channelHint} />;
}

function StudioConversation({ shop, channelHint }: { shop: ContentTenantKey; channelHint?: LucyChannel }): JSX.Element {
  const id = useId();
  const navigate = useNavigate();
  const { openDetail, invalidateWorkspace } = useMarketingContext();
  const userId = useAuthStore((state) => state.user?.authUserId ?? state.user?.id ?? '');
  const [messages, setMessages] = useState<LucyStudioMessage[]>([]);
  const [input, setInput] = useState('');
  const [hint, setHint] = useState(channelHint);
  const [brief, setBrief] = useState<LucyStudioBrief | null>(null);
  const [draft, setDraft] = useState<LucyStudioDraft | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [stage, setStage] = useState<'thinking' | 'creating' | 'image' | null>(null);
  const [error, setError] = useState('');
  const [imageError, setImageError] = useState('');
  const [draftLocked, setDraftLocked] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const latestRef = useRef<HTMLDivElement>(null);
  const turnController = useRef<AbortController | null>(null);
  const draftRequestId = useRef<string | null>(null);
  const creating = useRef(false);
  const disposed = useRef(false);
  const busy = stage !== null;
  const composerDisabled = busy || draftLocked || messages.length >= 24;
  const dictation = useLucyDictation(composerDisabled || !userId, (text) => {
    setInput((current) => appendDictation(current, text).slice(0, MESSAGE_LIMIT));
  });
  const dictating = dictation.phase !== null;

  useEffect(() => {
    disposed.current = false;
    return () => { disposed.current = true; turnController.current?.abort(); };
  }, []);

  useEffect(() => {
    if (messages.length || stage === 'thinking') latestRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages, stage]);

  function reset() {
    dictation.cancel();
    setMessages([]);
    setInput('');
    setHint(channelHint);
    setBrief(null);
    setDraft(null);
    setError('');
    setImageError('');
    setImageUrl('');
    setDraftLocked(false);
    draftRequestId.current = null;
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || !userId || turnController.current || creating.current || composerDisabled || dictating) return;
    const next: LucyStudioMessage[] = [...messages, { role: 'user', text }];
    const controller = new AbortController();
    turnController.current = controller;
    setInput('');
    setMessages(next);
    setError('');
    setStage('thinking');
    try {
      const reply = await lucyStudioApi.turn(userId, { shop, channel: hint, messages: next }, controller.signal);
      if (disposed.current) return;
      setMessages([...next, { role: 'assistant', text: reply.message }]);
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
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }
  }

  async function createDraft() {
    if (!brief || draft || turnController.current || creating.current || !userId || dictating) return;
    creating.current = true;
    draftRequestId.current ??= crypto.randomUUID();
    setDraftLocked(true);
    setStage('creating');
    setError('');
    try {
      const result = await lucyStudioApi.draft(userId, { shop, requestId: draftRequestId.current, brief });
      if (disposed.current) return;
      setDraft(result);
      void invalidateWorkspace();
      setImageUrl(result.draft.image_url ?? '');
      if (result.draft.channel === 'instagram' && result.draft.image_prompt && !result.draft.image_url) {
        setStage('image');
        try {
          const image = await marketingAPI.regenerateContentImage(userId, result.draft.id, {
            image_prompt: result.draft.image_prompt,
            aspect_ratio: brief.channel === 'reel' || brief.format === 'story' ? '9:16' : '1:1',
          });
          if (!disposed.current) {
            if (image.success && image.image_url) setImageUrl(image.image_url);
            else setImageError('The copy is saved. Open the draft to retry the image.');
          }
        } catch {
          if (!disposed.current) setImageError('The copy is saved. Open the draft to check the image.');
        }
      }
    } catch (err) {
      if (!disposed.current) setError(err instanceof Error ? err.message : 'Could not create the draft. Try again.');
    } finally {
      creating.current = false;
      if (!disposed.current) setStage(null);
    }
  }

  function openDraft() {
    if (!draft) return;
    openDetail({ type: 'content', id: draft.draft.id });
    navigate(`${ROUTES.MARKETING}?contentId=${encodeURIComponent(draft.draft.id)}`);
  }

  const channel = brief?.channel ?? hint;
  const briefFormat = brief?.channel === 'instagram' && brief.format === 'story' ? 'Instagram Story'
    : channel ? channels[channel].label : '';
  const previewCaption = draft && (parseReelPackage(draft.draft.body ?? '')?.caption ?? draft.draft.body);
  const emailDesign = draft?.draft.body_design?.va2_manifest;
  const preheader = emailDesign && typeof emailDesign === 'object' && 'preheader' in emailDesign && typeof emailDesign.preheader === 'string'
    ? emailDesign.preheader : '';
  return (
    <ViewportWrapper className="lucy-studio-surface min-h-0 flex-1">
      <div className="lucy-studio" data-theme="light">
        <header className="lucy-studio__top">
          <Link to={ROUTES.MARKETING}><ArrowLeft size={17} aria-hidden="true" /> Offers</Link>
          <fieldset disabled={busy} className="lucy-studio__shop"><ContentTenantSwitch /></fieldset>
          <Link to={`${ROUTES.MARKETING_OFFER_NEW}?mode=manual`}>Manual form</Link>
        </header>
        <div className="lucy-studio__intro">
          <span className="lucy-studio__mark"><Sparkles size={25} strokeWidth={1.65} aria-hidden="true" /></span>
          <div>
            <h1>Create with Lucy</h1>
            <p>Describe what you want to make. Lucy will ask what matters, refine the brief and prepare your draft.</p>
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
                <p>{hint ? `What would you like to say or show in this ${channels[hint].label.toLowerCase()}?` : 'What are you making today? Tell me the idea in your own words.'}</p>
              </div>
              {!messages.length && !hint ? (
                <div className="lucy-studio__starters">
                  {(Object.keys(channels) as LucyChannel[]).map((key) => {
                    const { icon: Icon, label, start } = channels[key];
                    return <button type="button" key={key} onClick={() => {
                      setHint(key);
                      if (!input.trim()) setInput(`${start} `);
                      inputRef.current?.focus();
                    }}><Icon size={16} aria-hidden="true" />{label}</button>;
                  })}
                </div>
              ) : null}
              {messages.map((message, index) => (
                <div key={index} className={`lucy-studio__message lucy-studio__message--${message.role}`}>
                  {message.role === 'assistant' ? <span className="lucy-studio__avatar" aria-hidden="true"><Sparkles size={16} /></span> : null}
                  <p><span className="sr-only">{message.role === 'assistant' ? 'Lucy: ' : 'You: '}</span>{message.text}</p>
                </div>
              ))}
              {stage === 'thinking' ? <p role="status" className="lucy-studio__status"><Loader2 size={16} aria-hidden="true" /> Lucy is working on your brief…</p> : null}
              <div ref={latestRef} />
            </div>
            {error && !draftLocked ? <p role="alert" className="lucy-studio__error">{error}</p> : null}
            <form className="lucy-studio__composer" onSubmit={(event) => void send(event)}>
              <label className="sr-only" htmlFor={`${id}-idea`}>Message Lucy</label>
              <textarea id={`${id}-idea`} ref={inputRef} rows={2} maxLength={MESSAGE_LIMIT} value={input} disabled={composerDisabled}
                placeholder={brief ? 'Tell Lucy what you would change…' : 'Describe your idea, audience or goal…'}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }} />
              <LucyDictationControls dictation={dictation} light />
              <button className="lucy-studio__primary" type="submit" disabled={!input.trim() || composerDisabled || !userId || dictating}>
                <Send size={17} aria-hidden="true" /> Send
              </button>
              {messages.length >= 24 && !brief ? <p className="lucy-studio__status">Start a new conversation to try a shorter brief.</p> : null}
            </form>
          </section>

          <section className="lucy-studio__preview" aria-labelledby={`${id}-preview`}>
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
                  {brief.channel === 'reel' ? <p className="lucy-studio__muted">Creates a cover and storyboard. Video production opens in the saved Reel.</p> : null}
                </>
              ) : null}
              {draft ? (
                <>
                  <p className="lucy-studio__format"><Check size={14} aria-hidden="true" /> Saved as draft</p>
                  <h3>{draft.draft.title}</h3>
                  {preheader ? <p className="lucy-studio__caption">{preheader}</p> : null}
                  {imageUrl ? <img className="lucy-studio__image" src={imageUrl} alt={brief?.channel === 'reel' ? 'Generated Reel cover' : 'Generated Instagram creative'} /> : null}
                  {draft.draft.channel === 'email'
                    ? <p className="lucy-studio__muted">Open the draft to preview and edit the email design.</p>
                    : previewCaption ? <p className="lucy-studio__caption">{previewCaption}</p> : null}
                  {stage === 'image' ? <p role="status" className="lucy-studio__status"><Loader2 size={16} aria-hidden="true" /> Generating the image…</p> : null}
                  {imageError ? <p role="status" className="lucy-studio__muted">{imageError}</p> : null}
                </>
              ) : null}
              {error && draftLocked ? <p role="alert" className="lucy-studio__error">{error}</p> : null}
            </div>
            {brief && !draft && !busy ? (
              <div className="lucy-studio__actions">
                {!draftLocked ? <button className="lucy-studio__edit" type="button" onClick={() => inputRef.current?.focus()}><ArrowDown size={15} aria-hidden="true" /> Refine in chat</button> : null}
                <button className="lucy-studio__primary" type="button" disabled={!userId || dictating || Boolean(input.trim())} onClick={() => void createDraft()}>
                  <Sparkles size={17} aria-hidden="true" /> {draftLocked ? 'Retry creating draft' : 'Create draft'}
                </button>
              </div>
            ) : null}
            {stage === 'creating' ? <p role="status" className="lucy-studio__status lucy-studio__actions"><Loader2 size={16} aria-hidden="true" /> Creating your draft…</p> : null}
            {draft && !busy ? <div className="lucy-studio__actions">
              <button className="lucy-studio__primary" type="button" onClick={openDraft}>Open draft <ArrowRight size={17} aria-hidden="true" /></button>
            </div> : null}
          </section>
        </div>
      </div>
    </ViewportWrapper>
  );
}
