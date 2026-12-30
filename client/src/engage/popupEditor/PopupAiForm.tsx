import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  getBrandLook, getPopupAiForm, proposePopupsWithAi, surprisePopupsWithAi,
  type AiPopupRequest, type AiPopupVersion, type AiShoppingDay, type PopupCampaign, type WebsiteInstallation,
} from '../websiteApi';
import { briefProblem } from '../copyDraftText';
import { AiProblem } from './AiProblem';
import { PopupAiVersions } from './PopupAiVersions';
import { ImagePropertyField } from './propertyControls';
import { brandLookKey } from '../WebsiteLook';
import { Button, Field, Select, inputClass } from '../ui';
import { AUDIENCES, GOALS, NO_ANSWERS, OFFERS, TONES, asksForCode, asksForOffer, guidedBrief, type BriefAnswers, type GuidedBrief } from './guidedBrief';

/**
 * "Write with AI" (WP 8K, PX-04): a description becomes three versions to compare (PopupAiVersions.tsx), and the chosen one a
 * draft campaign that opens in the editor. Nothing goes live from here.
 *
 * PX-15 (ADR-060): the description can come from a few questions, or the marketer writes it; "Surprise me" needs none.
 */

type Language = 'tr' | 'en';
/** What one press of a button gave. All of them are kept until this form is left. */
interface Made { request: AiPopupRequest; title: string; versions: AiPopupVersion[]; leftOut: number; more?: (round: number) => Promise<{ versions: AiPopupVersion[]; leftOut: number }> }

const todayInTurkey = (): string => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });

export function PopupAiForm({ installation, onCreated, onCancel }: {
  installation: WebsiteInstallation; onCreated: (campaign: PopupCampaign) => void; onCancel: () => void;
}): JSX.Element {
  const [answers, setAnswers] = useState<BriefAnswers>(NO_ANSWERS);
  /** The marketer's own text. Null while the questions write it. `goal` and `audience` stay with a text that was taken over. */
  const [own, setOwn] = useState<Pick<GuidedBrief, 'brief' | 'goal' | 'audience'> | null>(null);
  const [language, setLanguage] = useState<Language>('tr');
  const [link, setLink] = useState('');
  const [picture, setPicture] = useState('');
  const [voiceOff, setVoiceOff] = useState(false);
  const [made, setMade] = useState<Made[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const seen = useRef(open);
  // The button that opens the other panel is far down in this one, so without this the new one starts out of sight.
  useEffect(() => {
    if (seen.current !== open) topRef.current?.scrollIntoView?.({ block: 'start' });
    seen.current = open;
  }, [open]);

  const brand = useQuery({ queryKey: brandLookKey(installation.id), queryFn: () => getBrandLook(installation.id) });
  // Without it (an older server) the form still works: no days to choose, and no tone to take over.
  const help = useQuery({ queryKey: ['engage', 'website', 'popup-ai-form', installation.id], queryFn: () => getPopupAiForm(installation.id), retry: false });
  const days = help.data?.days ?? [];
  const voice = help.data?.voice ?? [];

  const guided = guidedBrief(answers, days, todayInTurkey());
  const now = own ?? guided;
  const brief = now.brief.trim();
  const problem = own ? (brief ? briefProblem(brief) : null) : guided.problem;
  const extras = voice.length > 0 && !voiceOff ? { useVoice: true } : {};

  const keep = (next: Made): void => { setMade((before) => [...before, next]); setOpen(made.length); };
  const versions = useMutation({
    mutationFn: (request: AiPopupRequest) => proposePopupsWithAi(installation.id, request),
    onSuccess: (r, request) => keep({ request, title: request.brief, versions: r.versions, leftOut: r.leftOut }),
  });
  const surprise = useMutation({
    mutationFn: (input: { language: Language; useVoice?: boolean }) => surprisePopupsWithAi(installation.id, { ...input, round: 0 }),
    onSuccess: (r, input) => keep({
      request: { brief: '', ...input }, title: 'Surprise me', versions: r.versions, leftOut: r.leftOut,
      more: (round) => surprisePopupsWithAi(installation.id, { ...input, round }),
    }),
  });
  const busy = versions.isPending || surprise.isPending;
  const ask = (): void => {
    surprise.reset();
    versions.mutate({
      brief, language, ...(link.trim() ? { link: link.trim() } : {}), ...(picture ? { imageUrl: picture } : {}),
      ...(now.goal ? { goal: now.goal } : {}), ...(now.audience ? { audience: now.audience } : {}), ...extras,
    });
  };

  return (
    <div ref={topRef}>
      {made.map((m, i) => (
        <div key={i} hidden={open !== i}>
          <MadeVersions made={m} installation={installation} onCreated={onCreated} onBack={() => setOpen(null)} />
        </div>
      ))}
      <div hidden={open !== null} className="space-y-4 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-ai-form">
        <p className="text-sm text-app-muted">
          The AI makes three versions, and you choose one and change it in your own words. Visitors see nothing until you publish and activate it. The description goes to the AI model, so leave out customer names and contact details.
        </p>
        {made.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" data-testid="popup-ai-made">
            <span className="text-sm text-app-text">Versions you made:</span>
            {made.map((m, i) => (
              <button key={i} type="button" onClick={() => setOpen(i)} disabled={busy} data-testid={`popup-ai-made-${i + 1}`}
                className="max-w-56 truncate rounded-full border border-app-border px-2.5 py-1 text-xs text-app-text hover:bg-app-muted/10 disabled:opacity-50">{i + 1}. {m.title}</button>
            ))}
          </div>
        )}

        <div className="space-y-2 rounded-md border border-app-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-app-text">No idea yet?</p>
            <Button onClick={() => { versions.reset(); surprise.mutate({ language, ...extras }); }} disabled={busy} testId="popup-ai-surprise">{surprise.isPending ? 'Looking for three ideas…' : 'Surprise me'}</Button>
          </div>
          <p className="text-xs text-app-muted">You get three ideas to look through, in the language chosen below. They promise no discount. This makes three AI requests, which count toward your monthly AI budget. Nothing is saved until you choose one.</p>
          <AiProblem error={surprise.error} />
        </div>

        <div className="flex gap-1" role="group" aria-label="How to describe the pop-up">
          {([[false, 'Answer a few questions', 'popup-ai-guided'], [true, 'Write it yourself', 'popup-ai-own-words']] as const).map(([free, label, testId]) => (
            <button key={testId} type="button" aria-pressed={(own !== null) === free} data-testid={testId}
              onClick={() => { if (free !== (own !== null)) setOwn(free ? { brief: '', goal: null, audience: null } : null); }}
              className={`rounded-md border px-3 py-1.5 text-sm font-medium ${(own !== null) === free ? 'border-blue-600 text-app-text' : 'border-app-border text-app-muted'}`}>{label}</button>
          ))}
        </div>

        {own ? (
          <>
            <Field label="What should the pop-up say and do?">
              <textarea
                className={inputClass} rows={5} value={own.brief} onChange={(e) => setOwn({ ...own, brief: e.target.value })} data-testid="popup-ai-brief"
                placeholder="10% off the first order with the code WELCOME10. Ask for the email address. Dark and elegant, with a gold button."
              />
            </Field>
            {(own.goal || own.audience) && (
              <p className="text-xs text-app-muted" data-testid="popup-ai-kept">
                Kept from your answers: {[GOALS.find((g) => g.value === own.goal)?.label, AUDIENCES.find((a) => a.value === own.audience)?.label].filter(Boolean).join(', ')}.{' '}
                <button type="button" className="underline underline-offset-2" onClick={() => setOwn({ ...own, goal: null, audience: null })} data-testid="popup-ai-kept-remove">Use only my text</button>
              </p>
            )}
          </>
        ) : (
          <Questions answers={answers} days={days} onChange={(next) => setAnswers((before) => ({ ...before, ...next }))} />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Language">
            <Select value={language} onChange={setLanguage} ariaLabel="Language of the pop-up" testId="popup-ai-language"
              options={[{ value: 'tr', label: 'Turkish' }, { value: 'en', label: 'English' }]} />
          </Field>
          {now.goal !== 'push' && (
            <Field label="Page the button opens (optional)">
              <input className={inputClass} type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://shop.example/sale" data-testid="popup-ai-link" />
            </Field>
          )}
        </div>
        {now.goal !== 'push' && <p className="text-xs text-app-muted">Without a page, the button closes the pop-up. In a pop-up with a form, the button sends the form.</p>}
        <ImagePropertyField
          label="Picture (optional). It goes into the design and is not sent to the AI model." value={picture} installationId={installation.id}
          onCommit={setPicture} onReset={picture ? () => setPicture('') : undefined} testId="popup-ai-picture"
        />
        {brand.isSuccess && (
          <p className="text-sm text-app-text" data-testid="popup-ai-look">
            {brand.data ? 'It uses the look you saved for this website, unless you describe another one here.'
              : 'To start every pop-up in the look of your website, save it once in Setup, under Your look.'}
          </p>
        )}
        {voice.length > 0 && (
          <div className="space-y-1" data-testid="popup-ai-voice">
            <label className="flex items-start gap-2 text-sm text-app-text">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={!voiceOff} onChange={(e) => setVoiceOff(!e.target.checked)} data-testid="popup-ai-voice-on" />
              Write in the tone of pop-ups you published on this website
            </label>
            <details className="pl-6 text-xs text-app-muted">
              <summary className="cursor-pointer">See the lines that the AI reads</summary>
              <ul className="mt-1 list-disc pl-4" lang={language}>{voice.map((line) => <li key={line}>{line}</li>)}</ul>
              <p className="mt-1">Only for the tone. Lines with a discount, a number or a code are never used, so an old offer cannot come back.</p>
            </details>
          </div>
        )}

        {!own && (
          <div className="rounded-md bg-app-muted/10 p-3" data-testid="popup-ai-guided-text">
            <p className="text-xs font-medium text-app-text">The AI reads this:</p>
            <p className="mt-1 whitespace-pre-line text-xs text-app-muted">{guided.brief}</p>
            <button type="button" className="mt-1 text-xs text-app-text underline underline-offset-2" data-testid="popup-ai-take-over"
              onClick={() => setOwn({ brief: guided.brief, goal: guided.goal, audience: guided.audience })}>Edit this text yourself</button>
          </div>
        )}
        {problem && <p className="text-xs text-app-text" data-testid="popup-ai-problem">{problem}</p>}
        <AiProblem error={versions.error} />
        <div className="flex gap-2">
          <Button kind="primary" onClick={ask} disabled={!brief || problem !== null || busy} testId="popup-ai-create">
            {versions.isPending ? 'Making three versions…' : 'Make three versions'}
          </Button>
          <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        </div>
      </div>
    </div>
  );
}

/** Counts how often more ideas were asked for, so that they are not the same ones again. */
function MadeVersions({ made, installation, onCreated, onBack }: { made: Made; installation: WebsiteInstallation; onCreated: (campaign: PopupCampaign) => void; onBack: () => void }): JSX.Element {
  const [round, setRound] = useState(1);
  const { more } = made;
  return (
    <PopupAiVersions installation={installation} request={made.request} versions={made.versions} leftOut={made.leftOut} onCreated={onCreated} onBack={onBack}
      onMore={more && (async () => { const r = await more(round); setRound(round + 1); return r; })} />
  );
}

function Questions({ answers: a, days, onChange }: { answers: BriefAnswers; days: readonly AiShoppingDay[]; onChange: (next: Partial<BriefAnswers>) => void }): JSX.Element {
  const goal = GOALS.find((g) => g.value === a.goal)!;
  const withOffer = asksForOffer(a);
  return (
    <div className="space-y-3" data-testid="popup-ai-questions">
      <fieldset>
        <legend className="text-sm font-medium text-app-text">What is the pop-up for?</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {GOALS.map((g) => (
            <label key={g.value} className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm text-app-text ${a.goal === g.value ? 'border-blue-600' : 'border-app-border'}`}>
              <input type="radio" name="popup-ai-goal" checked={a.goal === g.value} onChange={() => onChange({ goal: g.value })} data-testid={`popup-ai-goal-${g.value}`} />
              {g.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-app-muted" data-testid="popup-ai-goal-note">{goal.note}</p>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        {days.length > 0 && (
          <Field label="For a special day? (optional)">
            <Select value={a.day} onChange={(day) => onChange({ day })} testId="popup-ai-day" ariaLabel="Special day"
              options={[{ value: '', label: 'No special day' }, ...days.map((d) => ({ value: d.id, label: d.when ? `${d.name}, ${d.when}` : d.name }))]} />
          </Field>
        )}
        {withOffer && (
          <Field label="What do you offer?">
            <Select value={a.offer} onChange={(offer) => onChange({ offer })} testId="popup-ai-offer" ariaLabel="Offer" options={OFFERS} />
          </Field>
        )}
        {withOffer && (a.offer === 'percent' || a.offer === 'amount') && (
          <Field label={a.offer === 'percent' ? 'How many percent?' : 'How many TL?'}>
            <input className={inputClass} inputMode="decimal" value={a.amount} onChange={(e) => onChange({ amount: e.target.value })} placeholder={a.offer === 'percent' ? '10' : '100'} data-testid="popup-ai-amount" />
          </Field>
        )}
        {withOffer && a.offer === 'gift' && (
          <Field label="What is the gift?">
            <input className={inputClass} value={a.gift} maxLength={100} onChange={(e) => onChange({ gift: e.target.value })} placeholder="a cloth bag with every order" data-testid="popup-ai-gift" />
          </Field>
        )}
        {asksForCode(a) && (
          <Field label={a.goal === 'code' ? 'Discount code' : 'Discount code (optional)'}>
            <input className={inputClass} value={a.code} maxLength={64} onChange={(e) => onChange({ code: e.target.value })} placeholder="WELCOME10" data-testid="popup-ai-code" />
          </Field>
        )}
        {withOffer && a.offer !== 'none' && (
          <Field label="Last day of the offer (optional)">
            <input className={inputClass} type="date" value={a.until} onChange={(e) => onChange({ until: e.target.value })} data-testid="popup-ai-until" />
          </Field>
        )}
        <Field label="Who is it for?">
          <Select value={a.audience} onChange={(audience) => onChange({ audience })} testId="popup-ai-audience" ariaLabel="Audience" options={AUDIENCES} />
        </Field>
        <Field label="How should it sound?">
          <Select value={a.tone} onChange={(tone) => onChange({ tone })} testId="popup-ai-tone" ariaLabel="Tone" options={TONES} />
        </Field>
      </div>
      {a.audience === 'returning' && <p className="text-xs text-app-muted">Messign only recognises visitors who accepted analytics on an earlier visit.</p>}
      <Field label={a.goal === 'tell' ? 'What do you want to announce?' : 'Anything else? (optional)'} hint="For example products, colors or a style">
        <textarea className={inputClass} rows={2} value={a.about} maxLength={600} onChange={(e) => onChange({ about: e.target.value })} placeholder="Linen dresses. Light colors, with a green button." data-testid="popup-ai-about" />
      </Field>
    </div>
  );
}
