import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getBrandLook, getWelcomePush, saveWelcomePush, stopWelcomePush, welcomePushKey, type WebsiteInstallation, type WelcomePush } from './websiteApi';
import { PageField, TextLink } from './PushComposer';
import { EMPTY_FORM, pageAddress, pushContent, pushFormProblem, type PushForm } from './pushForm';
import { HELD_NOTE } from './pushHeld';
import { PushPreview } from './PushPreview';
import { brandLookKey } from './WebsiteLook';
import { ImagePropertyField } from './popupEditor/propertyControls';
import { Button, ErrorLine, Field, inputClass } from './ui';

/** PX-09 (ADR-049): the one push that every new subscriber gets by itself. One switch here, and an ordinary journey underneath. */

const SUGGESTED = {
  Turkish: { title: 'Aramıza hoş geldiniz', body: 'Yeni ürünleri ve kampanyaları ilk siz öğreneceksiniz.' },
  English: { title: 'Welcome', body: 'You will be the first to hear about new products and offers.' },
};
const n = (value: number): string => value.toLocaleString('en');

export function PushWelcome({ installation }: { installation: WebsiteInstallation }): JSX.Element | null {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: welcomePushKey(installation.id), queryFn: () => getWelcomePush(installation.id) });
  const [open, setOpen] = useState<'edit' | 'stop' | null>(null);
  const done = (next: WelcomePush): void => {
    qc.setQueryData(welcomePushKey(installation.id), next);
    void qc.invalidateQueries({ queryKey: ['engage', 'journeys'] });
    if (next.journeyId) void qc.invalidateQueries({ queryKey: ['engage', 'journey', next.journeyId] });
    setOpen(null);
  };
  const stop = useMutation({ mutationFn: () => stopWelcomePush(installation.id), onSuccess: done });
  if (q.isError) return <ErrorLine error={q.error} />;
  if (!q.data) return null;
  const { on, content, simple, results, heldReason } = q.data;
  const ever = results.waiting + results.sent + results.notSent > 0;
  return (
    <section aria-labelledby="push-welcome-title" className="space-y-3 rounded-lg border border-app-border bg-app-card p-3" data-testid="push-welcome">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id="push-welcome-title" className="text-sm font-medium text-app-text">
            Welcome push <span className={`ml-1 rounded px-2 py-0.5 text-xs font-medium ${on ? 'bg-emerald-500/15 text-emerald-700' : 'bg-app-muted/15 text-app-muted'}`} data-testid="push-welcome-state">{on ? 'On' : 'Off'}</span>
          </h3>
          <p className="break-words text-sm text-app-muted" data-testid="push-welcome-summary">
            {on && content ? <>Every new subscriber gets &ldquo;{content.title}&rdquo;{simple ? ' right after subscribing.' : ' and what else its journey says.'}</>
              : 'One push that every new subscriber gets by itself, right after subscribing.'}
          </p>
        </div>
        {open === null && (
          <div className="flex flex-wrap gap-2">
            {simple && <Button kind={on ? 'secondary' : 'primary'} onClick={() => { stop.reset(); setOpen('edit'); }} testId="push-welcome-edit">{on ? 'Change' : 'Set up'}</Button>}
            {on && <Button onClick={() => { stop.reset(); setOpen('stop'); }} testId="push-welcome-stop">Turn off</Button>}
          </div>
        )}
      </div>
      {!simple && <p className="text-xs text-app-muted" data-testid="push-welcome-journeys">Someone made more of it in Journeys, so its texts are changed there.</p>}
      {on && heldReason && (
        <p role="status" className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-app-text" data-testid="push-welcome-held"><span className="font-medium">On hold.</span> {HELD_NOTE[heldReason]}</p>
      )}
      {ever && (
        <p className="text-xs text-app-muted" data-testid="push-welcome-results">
          {n(results.sent)} sent · {n(results.received)} reached the browser · {n(results.clicked)} clicked
          {results.waiting > 0 && ` · ${n(results.waiting)} waiting`}{results.notSent > 0 && ` · ${n(results.notSent)} not sent`}
        </p>
      )}
      {open === 'stop' && (
        <div role="group" aria-labelledby="push-welcome-stop-title" className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
          <p id="push-welcome-stop-title" className="text-sm font-medium text-app-text">Turn off the welcome push?</p>
          <p className="text-sm text-app-text">New subscribers get nothing any more, and what still waits is not sent. The text is kept.</p>
          <ErrorLine error={stop.error} />
          <div className="flex gap-2">
            <Button kind="danger" onClick={() => stop.mutate()} disabled={stop.isPending} testId="push-welcome-stop-confirm">{stop.isPending ? 'Turning off…' : 'Yes, turn it off'}</Button>
            <Button onClick={() => setOpen(null)} disabled={stop.isPending}>Keep it</Button>
          </div>
        </div>
      )}
      {open === 'edit' && <WelcomeForm installation={installation} welcome={q.data} onSaved={done} onClose={() => setOpen(null)} />}
    </section>
  );
}

function WelcomeForm({ installation, welcome: { on, content }, onSaved, onClose }: {
  installation: WebsiteInstallation; welcome: WelcomePush; onSaved: (next: WelcomePush) => void; onClose: () => void;
}): JSX.Element {
  const { id, origin } = installation;
  const [form, setForm] = useState<PushForm>({
    ...EMPTY_FORM,
    ...(content ? { title: content.title, body: content.body ?? '', icon: content.iconUrl ?? '', image: content.imageUrl ?? '', page: content.destinationUrl?.replace(origin, '').replace(/^\/$/, '') ?? '' } : SUGGESTED.Turkish),
  });
  const brand = useQuery({ queryKey: brandLookKey(id), queryFn: () => getBrandLook(id) });
  const ownIcon = brand.data?.iconUrl ?? '';
  const icon = form.icon ?? ownIcon;
  const save = useMutation({ mutationFn: () => saveWelcomePush(id, pushContent(form, origin, ownIcon)), onSuccess: onSaved });
  const change = (patch: Partial<PushForm>): void => { save.reset(); setForm((f) => ({ ...f, ...patch })); };
  const problem = pushFormProblem(form, origin, false);
  return (
    <form className="space-y-4 border-t border-app-border pt-3" onSubmit={(e) => { e.preventDefault(); if (!problem) save.mutate(); }}>
      <fieldset disabled={save.isPending} className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-4">
          {!content && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-app-muted">
              <span>Suggested text:</span>
              {(Object.keys(SUGGESTED) as Array<keyof typeof SUGGESTED>).map((language) => <TextLink key={language} onClick={() => change(SUGGESTED[language])} testId={`push-welcome-${language}`}>{language}</TextLink>)}
            </div>
          )}
          <Field label="Title" hint="Up to about 40 characters fit everywhere"><input value={form.title} onChange={(e) => change({ title: e.target.value })} maxLength={100} className={inputClass} data-testid="push-welcome-title-input" /></Field>
          <Field label="Message" hint="Optional. One short sentence reads best"><textarea value={form.body} onChange={(e) => change({ body: e.target.value })} maxLength={300} rows={2} className={`${inputClass} resize-y`} data-testid="push-welcome-body" /></Field>
          <PageField label="Page it opens" value={form.page} onChange={(page) => change({ page })} origin={origin} empty="Opens your home page." testId="push-welcome-page" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <ImagePropertyField label="Icon (small, square)" value={icon} installationId={id} onCommit={(v) => change({ icon: v })} testId="push-welcome-icon" valueText={icon && icon === ownIcon ? 'Website icon' : 'Your picture'} />
              {icon && <TextLink onClick={() => change({ icon: '' })}>No icon</TextLink>}
            </div>
            <div className="space-y-1.5">
              <ImagePropertyField label="Picture (optional, twice as wide as high)" value={form.image} installationId={id} onCommit={(v) => change({ image: v })} testId="push-welcome-image" valueText="Your picture" />
              {form.image && <TextLink onClick={() => change({ image: '' })}>Remove picture</TextLink>}
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium text-app-text">Preview</p>
          <PushPreview look={{ title: form.title, body: form.body, iconUrl: icon, imageUrl: form.image, buttons: [] }} site={new URL(origin).host} />
        </div>
      </fieldset>
      <p className="text-xs text-app-muted">
        It goes to whoever subscribes from now on, once per browser. Someone who subscribes in your quiet hours gets it when those end, and it counts for the weekly limit.
      </p>
      {problem && pageAddress(form.page, origin) !== null && <p role="alert" className="text-sm text-red-600" data-testid="push-welcome-problem">{problem}</p>}
      <ErrorLine error={save.error} />
      <div className="flex gap-2">
        <Button kind="primary" type="submit" disabled={problem !== null || save.isPending} testId="push-welcome-save">{save.isPending ? 'Saving…' : on ? 'Save' : 'Turn it on'}</Button>
        <Button onClick={onClose} disabled={save.isPending}>Cancel</Button>
      </div>
    </form>
  );
}
