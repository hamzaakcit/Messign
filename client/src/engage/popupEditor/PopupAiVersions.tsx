import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { changePopupWithAi, draftPopupWithAi, type AiPopupRequest, type AiPopupVersion, type PopupCampaign, type WebsiteInstallation } from '../websiteApi';
import { Button, Field, inputClass } from '../ui';
import type { EditorViewport } from './FormatCanvas';
import { CAMPAIGN_FORMAT_LABELS } from './FormatCanvas';
import { AiProblem } from './AiProblem';
import { triggerLabel } from './PopupDisplaySettings';
import { PopupPreview } from './PopupPreview';
import { PopupThumbnail } from './PopupThumbnail';

/**
 * PX-04 (ADR-042): the versions AI made, next to each other. A person picks one, changes it in words as often as they
 * like, and only "Use this design" saves it, as a draft that opens in the editor.
 */

const CHANGE_MAX = 300;
const IDEAS = ['Make it darker', 'Make the text shorter', 'Make it a small box in the corner', 'Show it when the visitor is about to leave'];
const COUNTDOWN = 'Add a countdown until ';

const last = (history: AiPopupVersion[]): AiPopupVersion => history[history.length - 1]!;
const endText = (iso: string): string => new Date(iso).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

export function PopupAiVersions({ installation, request, versions, leftOut, onCreated, onBack }: {
  installation: WebsiteInstallation; request: AiPopupRequest; versions: AiPopupVersion[]; leftOut: number;
  onCreated: (campaign: PopupCampaign) => void; onBack: () => void;
}): JSX.Element {
  /** Every state of every version, the newest last, so that a change can be taken back. */
  const [histories, setHistories] = useState<AiPopupVersion[][]>(() => versions.map((v) => [v]));
  const [chosen, setChosen] = useState(0);
  const [change, setChange] = useState('');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [preview, setPreview] = useState<EditorViewport | null>(null);
  const [unchanged, setUnchanged] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const history = histories[chosen]!;
  const current = last(history);
  const replace = (index: number, next: AiPopupVersion[]): void => setHistories((all) => all.map((h, i) => (i === index ? next : h)));

  const apply = useMutation({
    mutationFn: (input: { text: string; index: number; from: AiPopupVersion }) => changePopupWithAi(installation.id, { ...request, idea: input.from.idea, changes: input.from.changes, change: input.text }),
    onSuccess: (r, { index }) => {
      setUnchanged(r.unchanged);
      if (r.unchanged) return;
      setHistories((all) => all.map((h, i) => (i === index ? [...h, r.version] : h)));
      setChange('');
    },
  });
  const use = useMutation({
    mutationFn: () => draftPopupWithAi(installation.id, { ...request, idea: current.idea, changes: current.changes }),
    onSuccess: onCreated,
  });
  const busy = apply.isPending || use.isPending;
  const send = (text: string): void => { setUnchanged(false); use.reset(); apply.mutate({ text, index: chosen, from: current }); };
  const choose = (index: number): void => { setChosen(index); setUnchanged(false); apply.reset(); use.reset(); };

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
      {leftOut > 0 && <p className="text-xs text-app-muted" data-testid="popup-ai-left-out">{leftOut === 1 ? 'One version did not pass our checks and was left out.' : `${leftOut} versions did not pass our checks and were left out.`}</p>}

      <div className="grid gap-3 md:grid-cols-3">
        {histories.map((h, index) => {
          const version = last(h);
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

      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (change.trim().length >= 3 && !busy) send(change.trim()); }}>
        <Field label={`What should change in version ${chosen + 1}?`}>
          <div className="flex gap-2">
            <input ref={inputRef} className={inputClass} value={change} maxLength={CHANGE_MAX} onChange={(e) => setChange(e.target.value)} placeholder="Make it warmer, with a shorter heading" data-testid="popup-ai-change" />
            <Button type="submit" disabled={busy || change.trim().length < 3} testId="popup-ai-apply">{apply.isPending ? 'Changing…' : 'Change'}</Button>
          </div>
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {IDEAS.map((text) => (
            <button key={text} type="button" disabled={busy} onClick={() => send(text)} className="rounded-full border border-app-border px-2.5 py-1 text-xs text-app-text hover:bg-app-muted/10 disabled:opacity-50">{text}</button>
          ))}
          <button type="button" disabled={busy} onClick={() => { setChange(COUNTDOWN); inputRef.current?.focus(); }} className="rounded-full border border-app-border px-2.5 py-1 text-xs text-app-text hover:bg-app-muted/10 disabled:opacity-50">Add a countdown until…</button>
        </div>
      </form>
      <div role="status">
        {apply.isPending && <p className="text-sm text-app-muted">The AI is changing version {chosen + 1}. This takes a few seconds.</p>}
        {unchanged && <p className="text-sm text-app-text" data-testid="popup-ai-unchanged">Nothing changed. Try other words. A countdown needs the day it ends, for example “until 31 December”.</p>}
      </div>
      <AiProblem error={apply.error ?? use.error} />

      <div className="flex flex-wrap gap-2">
        <Button kind="primary" onClick={() => use.mutate()} disabled={busy} testId="popup-ai-use">{use.isPending ? 'Saving…' : 'Use this design'}</Button>
        <Button onClick={() => setPreview(device)} disabled={busy} testId="popup-ai-preview">See it full size</Button>
        {history.length > 1 && <Button onClick={() => { setUnchanged(false); apply.reset(); replace(chosen, history.slice(0, -1)); }} disabled={busy} testId="popup-ai-undo">Undo the last change</Button>}
        <Button onClick={onBack} disabled={busy} testId="popup-ai-back">Back to the description</Button>
      </div>
      {preview && <PopupPreview format={current.format} designDocument={current.document} language={request.language} viewport={preview} onViewportChange={setPreview} onClose={() => setPreview(null)} />}
    </div>
  );
}
