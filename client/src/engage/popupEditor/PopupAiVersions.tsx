import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  changePopupPieceWithAi, changePopupWithAi, draftPopupWithAi,
  type AiPopupPiece, type AiPopupRequest, type AiPopupVersion, type PopupCampaign, type WebsiteInstallation,
} from '../websiteApi';
import { Button, Field, Select, inputClass } from '../ui';
import type { EditorViewport } from './FormatCanvas';
import { CAMPAIGN_FORMAT_LABELS } from './FormatCanvas';
import { AiProblem } from './AiProblem';
import { DesignAdvice } from './DesignAdvice';
import { triggerLabel, triggerNote } from './PopupDisplaySettings';
import { PopupPreview } from './PopupPreview';
import { PopupThumbnail } from './PopupThumbnail';
import { ImagePropertyField } from './propertyControls';

/**
 * PX-04 (ADR-042): the versions AI made, next to each other. A person picks one, changes it in words as often as they
 * like, and only "Use this design" saves it, as a draft that opens in the editor.
 *
 * PX-15 (ADR-060): a change can be about one piece only, which the server enforces, and no state is ever thrown away:
 * going back to an earlier step and changing that one adds a new step at the end.
 */

const CHANGE_MAX = 300;
const IDEAS = ['Make it darker', 'Make the text shorter', 'Make it a small box in the corner', 'Show it when the visitor is about to leave'];
const COUNTDOWN = 'Add a countdown until ';
const PIECES: Record<AiPopupPiece, string> = {
  heading: 'headline', text: 'text below the headline', button: 'text on the button', eyebrow: 'small line above the headline',
  note: 'small print', success: 'thank-you text', picture: 'picture',
};

/** One state of one version. `from` is the step it was made from; the first one has none. */
interface Step { version: AiPopupVersion; label: string; from: number | null }
interface Tried { steps: Step[]; at: number }
const start = (version: AiPopupVersion): Tried => ({ steps: [{ version, label: 'As the AI made it', from: null }], at: 0 });
const shown = (tried: Tried): AiPopupVersion => tried.steps[tried.at]!.version;
const endText = (iso: string): string => new Date(iso).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

export function PopupAiVersions({ installation, request, versions, leftOut, onMore, onCreated, onBack }: {
  installation: WebsiteInstallation; request: AiPopupRequest; versions: AiPopupVersion[]; leftOut: number;
  /** Three more ideas next to the ones that are there ("Surprise me"). */
  onMore?: () => Promise<{ versions: AiPopupVersion[]; leftOut: number }>;
  onCreated: (campaign: PopupCampaign) => void; onBack: () => void;
}): JSX.Element {
  const [all, setAll] = useState<Tried[]>(() => versions.map(start));
  const [chosen, setChosen] = useState(0);
  const [change, setChange] = useState('');
  const [scope, setScope] = useState<'all' | AiPopupPiece>('all');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [preview, setPreview] = useState<EditorViewport | null>(null);
  const [unchanged, setUnchanged] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const tried = all[chosen]!;
  const current = shown(tried);
  const pieces = current.pieces ?? [];
  const piece = scope !== 'all' && pieces.includes(scope) ? scope : null;
  /** What the server needs to build a version again. A surprise has a description of its own, and so may a picture. */
  const asBefore = (v: AiPopupVersion): AiPopupRequest & Pick<AiPopupVersion, 'idea' | 'changes'> => ({ ...request, ...v.basis, idea: v.idea, changes: v.changes });

  const apply = useMutation({
    mutationFn: (input: { index: number; at: number; from: AiPopupVersion; label: string; piece: AiPopupPiece | null; text: string; picture?: string }) => (
      input.piece
        ? changePopupPieceWithAi(installation.id, { ...asBefore(input.from), piece: input.piece, ...(input.picture ? { picture: input.picture } : { wish: input.text }) })
        : changePopupWithAi(installation.id, { ...asBefore(input.from), change: input.text })
    ),
    onSuccess: (r, { index, at, label }) => {
      setUnchanged(r.unchanged);
      if (r.unchanged) return;
      setAll((before) => before.map((t, i) => (i === index ? { steps: [...t.steps, { version: r.version, label, from: at }], at: t.steps.length } : t)));
      setChange('');
    },
  });
  const use = useMutation({ mutationFn: () => draftPopupWithAi(installation.id, asBefore(current)), onSuccess: onCreated });
  const more = useMutation({ mutationFn: () => onMore!(), onSuccess: (r) => setAll((before) => [...before, ...r.versions.map(start)]) });
  const busy = apply.isPending || use.isPending || more.isPending;
  const quiet = (): void => { setUnchanged(false); apply.reset(); use.reset(); };
  const send = (text: string, only: AiPopupPiece | null = null, picture?: string): void => {
    quiet();
    const label = only === null ? text : only === 'picture' ? 'Another picture' : `Only the ${PIECES[only]}${text ? `: ${text}` : ''}`;
    apply.mutate({ index: chosen, at: tried.at, from: current, label, piece: only, text, picture });
  };
  const choose = (index: number): void => { setChosen(index); quiet(); };
  const goTo = (at: number): void => { quiet(); setAll((before) => before.map((t, i) => (i === chosen ? { ...t, at } : t))); };
  const from = tried.steps[tried.at]!.from;
  const ready = !busy && (piece !== null || change.trim().length >= 3);
  const missing = leftOut + (more.data?.leftOut ?? 0);
  const note = triggerNote(current.trigger);

  return (
    <div className="space-y-4 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-ai-versions">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-app-text">Choose the version you like best. You can change it in your own words before you use it. Nothing is saved yet.</p>
        <div className="flex gap-1" role="group" aria-label="Show as">
          {([['desktop', 'Computer'], ['mobile', 'Phone']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={device === value} onClick={() => setDevice(value)} data-testid={`popup-ai-${value}`}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${device === value ? 'border-blue-600 text-app-text' : 'border-app-border text-app-muted'}`}>{label}</button>
          ))}
        </div>
      </div>
      {missing > 0 && <p className="text-xs text-app-muted" data-testid="popup-ai-left-out">{missing === 1 ? 'One version did not pass our checks and was left out.' : `${missing} versions did not pass our checks and were left out.`}</p>}

      <div className="grid gap-3 md:grid-cols-3">
        {all.map((t, index) => {
          const version = shown(t);
          const selected = index === chosen;
          return (
            <div key={index} className={`relative min-w-0 rounded-lg border p-2 ${selected ? 'border-blue-600 ring-1 ring-blue-600' : 'border-app-border'} ${busy && !selected ? 'opacity-60' : ''}`}>
              <PopupThumbnail format={version.format} designDocument={version.document} device={device} language={request.language} />
              {/* The button covers the whole card. The picture is a frame, which may not sit inside a button. */}
              <button type="button" aria-pressed={selected} disabled={busy} onClick={() => choose(index)} data-testid={`popup-ai-version-${index + 1}`}
                className="mt-2 block text-left text-sm font-medium text-app-text after:absolute after:inset-0 after:rounded-lg after:content-[''] disabled:cursor-not-allowed">Version {index + 1}{selected ? ' · chosen' : ''}</button>
              <span className="block truncate text-xs text-app-muted">{version.name}</span>
              <span className="block text-xs text-app-muted">{CAMPAIGN_FORMAT_LABELS[version.format]} · {triggerLabel(version.trigger)}</span>
              {version.endsAt && <span className="block text-xs text-app-text">Countdown ends {endText(version.endsAt)} (Türkiye time)</span>}
            </div>
          );
        })}
      </div>
      {onMore && (
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => { more.reset(); more.mutate(); }} disabled={busy} testId="popup-ai-more">{more.isPending ? 'Looking for three more…' : 'Three more ideas'}</Button>
          <span className="text-xs text-app-muted">Three more AI requests from your monthly AI budget. The ideas above stay.</span>
        </div>
      )}
      <AiProblem error={more.error} />

      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (ready && piece !== 'picture') send(change.trim(), piece); }}>
        <p className="text-sm font-medium text-app-text">What should change in version {chosen + 1}?</p>
        {pieces.length > 0 && (
          <Select value={piece ?? 'all'} onChange={(v) => { setScope(v); quiet(); }} disabled={busy} ariaLabel="Which part should change" testId="popup-ai-scope"
            options={[{ value: 'all', label: 'Anything in this version' }, ...pieces.map((p) => ({ value: p, label: `Only the ${PIECES[p]}` }))]} />
        )}
        {piece === 'picture' ? (
          <ImagePropertyField label="Choose another picture. Everything else stays as it is, and no AI is used." value={current.basis?.imageUrl ?? ''} installationId={installation.id}
            onCommit={(url) => { if (!busy && url && url !== current.basis?.imageUrl) send('', 'picture', url); }} testId="popup-ai-other-picture" />
        ) : (
          <Field label={piece ? 'What should be different? (optional)' : 'In your own words'}>
            <div className="flex gap-2">
              <input ref={inputRef} className={inputClass} value={change} maxLength={CHANGE_MAX} onChange={(e) => setChange(e.target.value)} placeholder={piece ? 'Shorter, and more personal' : 'Make it warmer, with a shorter heading'} data-testid="popup-ai-change" />
              <Button type="submit" disabled={!ready} testId="popup-ai-apply">{apply.isPending ? 'Changing…' : piece ? 'Rewrite' : 'Change'}</Button>
            </div>
          </Field>
        )}
        {piece && piece !== 'picture' && <p className="text-xs text-app-muted">The AI writes only the {PIECES[piece]}. We check that everything else stays exactly as it is.</p>}
        {!piece && (
          <div className="flex flex-wrap gap-1.5">
            {IDEAS.map((text) => (
              <button key={text} type="button" disabled={busy} onClick={() => send(text)} className="rounded-full border border-app-border px-2.5 py-1 text-xs text-app-text hover:bg-app-muted/10 disabled:opacity-50">{text}</button>
            ))}
            <button type="button" disabled={busy} onClick={() => { setChange(COUNTDOWN); inputRef.current?.focus(); }} className="rounded-full border border-app-border px-2.5 py-1 text-xs text-app-text hover:bg-app-muted/10 disabled:opacity-50">Add a countdown until…</button>
          </div>
        )}
      </form>
      <div role="status">
        {apply.isPending && <p className="text-sm text-app-muted">{piece === 'picture' ? 'Changing the picture.' : `The AI is changing version ${chosen + 1}. This takes a few seconds.`}</p>}
        {unchanged && <p className="text-sm text-app-text" data-testid="popup-ai-unchanged">Nothing changed. Try other words.{piece ? '' : ' A countdown needs the day it ends, for example “until 31 December”.'}</p>}
      </div>
      <AiProblem error={apply.error ?? use.error} />

      {tried.steps.length > 1 && (
        <div className="space-y-1" data-testid="popup-ai-steps">
          <p className="text-sm font-medium text-app-text">Steps of version {chosen + 1}</p>
          <ol className="space-y-1">
            {tried.steps.map((step, at) => (
              <li key={at}>
                <button type="button" aria-current={at === tried.at ? 'step' : undefined} disabled={busy} onClick={() => goTo(at)} data-testid={`popup-ai-step-${at + 1}`}
                  className={`w-full rounded-md border px-2.5 py-1 text-left text-xs disabled:opacity-60 ${at === tried.at ? 'border-blue-600 text-app-text' : 'border-app-border text-app-muted hover:bg-app-muted/10'}`}>
                  {at + 1}. {step.label}{step.from !== null && step.from !== at - 1 ? ` (from step ${step.from + 1})` : ''}{at === tried.at ? ' · shown' : ''}
                </button>
              </li>
            ))}
          </ol>
          <p className="text-xs text-app-muted">Go back to any step and carry on from there. The steps are kept until you save a design or leave this page.</p>
        </div>
      )}

      <DesignAdvice document={current.document} format={current.format} />
      {note && <p className="text-xs text-app-muted" data-testid="popup-ai-trigger-note">When it opens: {note}</p>}

      <div className="flex flex-wrap gap-2">
        <Button kind="primary" onClick={() => use.mutate()} disabled={busy} testId="popup-ai-use">{use.isPending ? 'Saving…' : 'Use this design'}</Button>
        <Button onClick={() => setPreview(device)} disabled={busy} testId="popup-ai-preview">See it full size</Button>
        {from !== null && <Button onClick={() => goTo(from)} disabled={busy} testId="popup-ai-undo">Undo the last change</Button>}
        <Button onClick={onBack} disabled={busy} testId="popup-ai-back">Back to the description</Button>
      </div>
      {preview && <PopupPreview format={current.format} designDocument={current.document} language={request.language} viewport={preview} onViewportChange={setPreview} onClose={() => setPreview(null)} />}
    </div>
  );
}
