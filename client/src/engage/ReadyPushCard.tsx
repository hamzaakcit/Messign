import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getBrandLook, type ReadyPush, type ReadyPushInput, type WebsiteInstallation } from './websiteApi';
import { PageField, TextLink } from './PushComposer';
import { EMPTY_FORM, pageAddress, pushContent, pushFormProblem, type PushForm } from './pushForm';
import { HELD_NOTE } from './pushHeld';
import { PushPreview } from './PushPreview';
import { brandLookKey } from './WebsiteLook';
import { ImagePropertyField } from './popupEditor/propertyControls';
import { Button, ErrorLine, Field, inputClass } from './ui';

/** A push that goes out by itself: one switch on the Push screen, and an ordinary journey underneath (ADR-049, ADR-059). */

const n = (value: number): string => value.toLocaleString('en');

export interface ReadyPushCardProps<T extends ReadyPush> {
  installation: WebsiteInstallation;
  /** Also the beginning of every test id. */
  id: 'push-welcome' | 'push-cart';
  title: string;
  data: T;
  queryKey: readonly unknown[];
  /** Under the title, while it is off and while it is on. */
  summary: ReactNode;
  /** More figures behind the usual ones. */
  figures?: string;
  stopTitle: string;
  stopText: string;
  suggested: Record<'Turkish' | 'English', { title: string; body: string }>;
  formNote: string;
  /** Settings of its own, above the texts. */
  extra?: ReactNode;
  /** Shown instead of the button that opens the form. */
  blocked?: ReactNode;
  children?: ReactNode;
  /** Opened for this one from the list of everything (LW-11): its form is open and in sight. */
  start?: boolean;
  save: (content: ReadyPushInput) => Promise<T>;
  stop: () => Promise<T>;
}

export function ReadyPushCard<T extends ReadyPush>(props: ReadyPushCardProps<T>): JSX.Element {
  const { id, title, data, queryKey, stopTitle, stopText } = props;
  const qc = useQueryClient();
  const [open, setOpen] = useState<'edit' | 'stop' | null>(props.start && data.simple && !props.blocked ? 'edit' : null);
  const card = useRef<HTMLElement>(null);
  useEffect(() => { if (props.start) card.current?.scrollIntoView?.({ block: 'start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (next: T): void => {
    qc.setQueryData(queryKey, next);
    void qc.invalidateQueries({ queryKey: ['engage', 'journeys'] });
    if (next.journeyId) void qc.invalidateQueries({ queryKey: ['engage', 'journey', next.journeyId] });
    setOpen(null);
  };
  const stop = useMutation({ mutationFn: props.stop, onSuccess: done });
  const { on, simple, results, heldReason } = data;
  const ever = results.waiting + results.sent + results.notSent > 0 || Boolean(props.figures);
  return (
    <section ref={card} aria-labelledby={`${id}-heading`} className="scroll-mt-4 space-y-3 rounded-lg border border-app-border bg-app-card p-3" data-testid={id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`${id}-heading`} className="text-sm font-medium text-app-text">
            {title} <span className={`ml-1 rounded px-2 py-0.5 text-xs font-medium ${on ? 'bg-emerald-500/15 text-emerald-700' : 'bg-app-muted/15 text-app-muted'}`} data-testid={`${id}-state`}>{on ? 'On' : 'Off'}</span>
          </h3>
          <p className="break-words text-sm text-app-muted" data-testid={`${id}-summary`}>{props.summary}</p>
        </div>
        {open === null && (
          <div className="flex flex-wrap gap-2">
            {simple && !props.blocked && <Button kind={on ? 'secondary' : 'primary'} onClick={() => { stop.reset(); setOpen('edit'); }} testId={`${id}-edit`}>{on ? 'Change' : 'Set up'}</Button>}
            {on && <Button onClick={() => { stop.reset(); setOpen('stop'); }} testId={`${id}-stop`}>Turn off</Button>}
          </div>
        )}
      </div>
      {!simple && <p className="text-xs text-app-muted" data-testid={`${id}-journeys`}>Someone made more of it in Journeys, so its texts are changed there.</p>}
      {props.blocked}
      {props.children}
      {on && heldReason && (
        <p role="status" className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-app-text" data-testid={`${id}-held`}><span className="font-medium">On hold.</span> {HELD_NOTE[heldReason]}</p>
      )}
      {ever && (
        <p className="text-xs text-app-muted" data-testid={`${id}-results`}>
          {n(results.sent)} sent · {n(results.received)} reached the browser · {n(results.clicked)} clicked
          {results.waiting > 0 && ` · ${n(results.waiting)} waiting`}{results.notSent > 0 && ` · ${n(results.notSent)} not sent`}{props.figures && ` · ${props.figures}`}
        </p>
      )}
      {open === 'stop' && (
        <div role="group" aria-labelledby={`${id}-stop-title`} className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
          <p id={`${id}-stop-title`} className="text-sm font-medium text-app-text">{stopTitle}</p>
          <p className="text-sm text-app-text">{stopText}</p>
          <ErrorLine error={stop.error} />
          <div className="flex gap-2">
            <Button kind="danger" onClick={() => stop.mutate()} disabled={stop.isPending} testId={`${id}-stop-confirm`}>{stop.isPending ? 'Turning off…' : 'Yes, turn it off'}</Button>
            <Button onClick={() => setOpen(null)} disabled={stop.isPending}>Keep it</Button>
          </div>
        </div>
      )}
      {open === 'edit' && <ReadyPushForm {...props} onSaved={done} onClose={() => setOpen(null)} />}
    </section>
  );
}

function ReadyPushForm<T extends ReadyPush>({ installation, id, data: { on, content }, suggested, extra, formNote, save: send, onSaved, onClose }:
  ReadyPushCardProps<T> & { onSaved: (next: T) => void; onClose: () => void }): JSX.Element {
  const { id: site, origin } = installation;
  const [form, setForm] = useState<PushForm>({
    ...EMPTY_FORM,
    ...(content ? { title: content.title, body: content.body ?? '', icon: content.iconUrl ?? '', image: content.imageUrl ?? '', page: content.destinationUrl?.replace(origin, '').replace(/^\/$/, '') ?? '' } : suggested.Turkish),
  });
  const brand = useQuery({ queryKey: brandLookKey(site), queryFn: () => getBrandLook(site) });
  const ownIcon = brand.data?.iconUrl ?? '';
  const icon = form.icon ?? ownIcon;
  const save = useMutation({ mutationFn: () => send(pushContent(form, origin, ownIcon)), onSuccess: onSaved });
  const change = (patch: Partial<PushForm>): void => { save.reset(); setForm((f) => ({ ...f, ...patch })); };
  const problem = pushFormProblem(form, origin, false);
  return (
    <form className="space-y-4 border-t border-app-border pt-3" onSubmit={(e) => { e.preventDefault(); if (!problem) save.mutate(); }}>
      <fieldset disabled={save.isPending} className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-4">
          {extra}
          {!content && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-app-muted">
              <span>Suggested text:</span>
              {(Object.keys(suggested) as Array<keyof typeof suggested>).map((language) => <TextLink key={language} onClick={() => change(suggested[language])} testId={`${id}-${language}`}>{language}</TextLink>)}
            </div>
          )}
          <Field label="Title" hint="Up to about 40 characters fit everywhere"><input value={form.title} onChange={(e) => change({ title: e.target.value })} maxLength={100} className={inputClass} data-testid={`${id}-title-input`} /></Field>
          <Field label="Message" hint="Optional. One short sentence reads best"><textarea value={form.body} onChange={(e) => change({ body: e.target.value })} maxLength={300} rows={2} className={`${inputClass} resize-y`} data-testid={`${id}-body`} /></Field>
          <PageField label="Page it opens" value={form.page} onChange={(page) => change({ page })} origin={origin} empty="Opens your home page." testId={`${id}-page`} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <ImagePropertyField label="Icon (small, square)" value={icon} installationId={site} onCommit={(v) => change({ icon: v })} testId={`${id}-icon`} valueText={icon && icon === ownIcon ? 'Website icon' : 'Your picture'} />
              {icon && <TextLink onClick={() => change({ icon: '' })}>No icon</TextLink>}
            </div>
            <div className="space-y-1.5">
              <ImagePropertyField label="Picture (optional, twice as wide as high)" value={form.image} installationId={site} onCommit={(v) => change({ image: v })} testId={`${id}-image`} valueText="Your picture" />
              {form.image && <TextLink onClick={() => change({ image: '' })}>Remove picture</TextLink>}
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium text-app-text">Preview</p>
          <PushPreview look={{ title: form.title, body: form.body, iconUrl: icon, imageUrl: form.image, buttons: [] }} site={new URL(origin).host} />
        </div>
      </fieldset>
      <p className="text-xs text-app-muted">{formNote}</p>
      {problem && pageAddress(form.page, origin) !== null && <p role="alert" className="text-sm text-red-600" data-testid={`${id}-problem`}>{problem}</p>}
      <ErrorLine error={save.error} />
      <div className="flex gap-2">
        <Button kind="primary" type="submit" disabled={problem !== null || save.isPending} testId={`${id}-save`}>{save.isPending ? 'Saving…' : on ? 'Save' : 'Turn it on'}</Button>
        <Button onClick={onClose} disabled={save.isPending}>Cancel</Button>
      </div>
    </form>
  );
}
