import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fetchAPI } from '@/lib/apiCore';
import { Button, Field, inputClass, selectClass } from './ui';
import { setEngageLeaveGuard } from './leaveGuard';

const CHANNELS = ['email', 'sms', 'whatsapp'] as const;
type Channel = (typeof CHANNELS)[number];
type Draft = { subject?: string; body: string };
type Context = { brief: string; language: 'tr' | 'en'; clarification?: { question: string; answer: string } };
type Campaign = { kind: 'drafts'; title: string; drafts: Record<Channel, Draft> };
type Turn = Campaign | { kind: 'question'; question: string };
const LABELS = { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp' };
const LIMITS = { email: 4000, sms: 320, whatsapp: 1024 };

export function LucyMessagesView(): JSX.Element {
  const [brief, setBrief] = useState('');
  const [language, setLanguage] = useState<Context['language']>('tr');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [context, setContext] = useState<Context>();
  const [campaign, setCampaign] = useState<Campaign>();
  const [channel, setChannel] = useState<Channel>('email');
  const [reviewed, setReviewed] = useState<Partial<Record<Channel, boolean>>>({});
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  const draft = campaign?.drafts[channel];
  const hasWork = Boolean(brief.trim() || campaign);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!hasWork) return;
    setEngageLeaveGuard((next) => next === 'lucy-messages' || window.confirm('Leave this campaign? The conversation and drafts are kept only on this tab.'));
    return () => setEngageLeaveGuard(null);
  }, [hasWork]);

  async function post<T>(route: string, input: unknown, apply: (result: T) => void): Promise<void> {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const reply = await fetchAPI<T>(`/engage/lucy-messages/${route}`, {
        method: 'POST', body: JSON.stringify(input), signal: controller.signal,
      });
      if (!controller.signal.aborted) apply(reply);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Lucy could not complete the request.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function start(event: FormEvent): void {
    event.preventDefault();
    const input: Context = { brief: brief.trim(), language, ...(question ? { clarification: { question, answer: answer.trim() } } : {}) };
    if (!input.brief || (question && !input.clarification?.answer)) return;
    void post<Turn>('turn', input, (reply) => {
      if (reply.kind === 'question') setQuestion(reply.question);
      else {
        setContext(input);
        setCampaign(reply);
        setNotice('Three channel drafts are ready.');
      }
    });
  }

  function changeDraft(next: Draft): void {
    setCampaign((current) => current && { ...current, drafts: { ...current.drafts, [channel]: next } });
    setReviewed((current) => ({ ...current, [channel]: false }));
  }

  function revise(event: FormEvent): void {
    event.preventDefault();
    if (!context || !draft || !instruction.trim()) return;
    void post<{ draft: Draft }>('revise', { channel, context, draft, instruction: instruction.trim() }, (reply) => {
      changeDraft(reply.draft);
      setInstruction('');
      setNotice(`${LABELS[channel]} draft updated.`);
    });
  }

  async function copyDraft(): Promise<void> {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText([draft.subject, draft.body].filter(Boolean).join('\n\n'));
      setNotice(`${LABELS[channel]} draft copied.`);
    } catch {
      setNotice('Select the draft text to copy it.');
    }
  }

  function reset(): void {
    if (!window.confirm('Start a new campaign and clear these drafts?')) return;
    setBrief('');
    setQuestion('');
    setAnswer('');
    setContext(undefined);
    setCampaign(undefined);
    setChannel('email');
    setReviewed({});
    setInstruction('');
    setError('');
    setNotice('');
  }

  return (
    <section className="grid gap-4 p-2 text-app-text" aria-label="Lucy message studio">
      <header>
        <h2 className="text-lg font-semibold">Create campaign messages with Lucy</h2>
        <p className="text-sm text-app-muted">Describe one campaign and get editable email, SMS and WhatsApp drafts. Drafts stay on this tab until you leave.</p>
      </header>
      {campaign && <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words text-base font-semibold">{campaign.title}</h3>
        <Button onClick={reset} disabled={busy}>New brief</Button>
      </div>}
      {!campaign && <form onSubmit={start} className="grid gap-3" aria-label="Campaign conversation">
        <Field label="Campaign brief" hint="Describe the audience without names, contact or order details.">
          <textarea className={`${inputClass} w-full`} value={brief} rows={4} maxLength={1800} required disabled={busy || Boolean(question)}
            placeholder="Launch a new collection for returning customers. Use a warm, direct tone." onChange={(event) => setBrief(event.target.value)} />
        </Field>
        <Field label="Draft language">
          <select className={selectClass} value={language} disabled={busy || Boolean(question)}
            onChange={(event) => setLanguage(event.target.value === 'en' ? 'en' : 'tr')}>
            <option value="tr">Türkçe</option><option value="en">English</option>
          </select>
        </Field>
        {question && <Field label={question}>
          <textarea className={`${inputClass} w-full`} value={answer} rows={2} maxLength={800} required disabled={busy} onChange={(event) => setAnswer(event.target.value)} />
        </Field>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" kind="primary" disabled={busy || !brief.trim() || Boolean(question && !answer.trim())}>
            {busy ? 'Lucy is working…' : question ? 'Send answer' : 'Prepare drafts'}
          </Button>
          {question && <Button onClick={reset} disabled={busy}>New brief</Button>}
        </div>
      </form>}
      {draft && <div className="grid gap-3">
        <div role="group" aria-label="Draft channel" className="flex flex-wrap gap-1.5">
          {CHANNELS.map((id) => (
            <button key={id} type="button" aria-pressed={channel === id} disabled={busy}
              className={`rounded-md border px-3 py-1.5 text-sm ${channel === id ? 'border-primary-500 bg-primary-500/15' : 'border-app-border'}`}
              onClick={() => { setChannel(id); setInstruction(''); setError(''); setNotice(''); }}>
              {LABELS[id]}
            </button>
          ))}
        </div>
        {channel === 'email' && <Field label="Subject">
          <input className={`${inputClass} w-full`} value={draft.subject ?? ''} maxLength={120} disabled={busy}
            onChange={(event) => changeDraft({ ...draft, subject: event.target.value })} />
        </Field>}
        <Field label={`${LABELS[channel]} message`} hint={`${draft.body.length}/${LIMITS[channel]}`}>
          <textarea className={`${inputClass} w-full`} rows={channel === 'email' ? 6 : 3} value={draft.body} maxLength={LIMITS[channel]} disabled={busy}
            onChange={(event) => changeDraft({ ...draft, body: event.target.value })} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={Boolean(reviewed[channel])} disabled={busy || !draft.body.trim()}
              onChange={(event) => setReviewed((current) => ({ ...current, [channel]: event.target.checked }))} />
            Reviewed
          </label>
          <Button onClick={() => void copyDraft()} disabled={busy || !draft.body.trim()}>Copy draft</Button>
        </div>
        <form onSubmit={revise} className="grid gap-2" aria-label="Revise this draft with Lucy">
          <Field label={`Ask Lucy to revise ${LABELS[channel]}`}>
            <input className={`${inputClass} w-full`} value={instruction} maxLength={1800} placeholder="Make it shorter and friendlier"
              disabled={busy} onChange={(event) => setInstruction(event.target.value)} />
          </Field>
          <div><Button type="submit" kind="primary" disabled={busy || !instruction.trim() || !draft.body.trim() || (channel === 'email' && !draft.subject?.trim())}>
            {busy ? 'Lucy is working…' : `Revise ${LABELS[channel]}`}
          </Button></div>
        </form>
      </div>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <p role="status" className="text-sm text-app-muted">{notice}</p>
    </section>
  );
}
