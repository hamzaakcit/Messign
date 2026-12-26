import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getPushOptIn, pushOptInKey, savePushAskAgain, type PushOptIn as OptIn, type PushOptInSteps, type WebsiteInstallation } from './websiteApi';
import { Button, ErrorLine, Field, inputClass } from './ui';

/** PX-08 (ADR-048): how visitors become subscribers, where the others stop, and when they are asked again. */

const MAX_DAYS = 365;
const count = (n: number): string => n.toLocaleString('en');
const selectClass = `${inputClass} !w-auto max-w-full`;

export interface DropOut { key: string; label: string; n: number; hint?: string }

/** Everybody who was offered notifications and is not a subscriber now, the biggest group first. */
export function dropOuts({ shown, pressed, ends }: PushOptInSteps, { origin, askAgainDays }: { origin: string; askAgainDays: number }): DropOut[] {
  return [
    { key: 'not_pressed', label: 'Did not press the button', n: shown - pressed, hint: 'The text, the look and the moment of the pop-up decide this.' },
    { key: 'refused', label: "Said no to the browser's question", n: ends.refused, hint: 'A browser that was told no does not ask again. Only the visitor can change it, in the browser settings.' },
    { key: 'unanswered', label: "Closed the browser's question without an answer", n: ends.unanswered, hint: `They can be asked again after ${askAgainDays} ${askAgainDays === 1 ? 'day' : 'days'}.` },
    { key: 'home_screen', label: 'Got the steps for iPhone and iPad', n: ends.home_screen, hint: 'Notifications work there only from the Home Screen. Whoever follows the steps is offered them again in the new app and counts as another browser.' },
    { key: 'no_file', label: 'The notification file did not open', n: ends.no_file, hint: `Check that ${origin}/messign-push-sw.js opens. The file is in Website, Setup.` },
    { key: 'failed', label: 'Allowed it, but a technical problem stopped it', n: ends.failed, hint: 'The browser could not reach its push service or Messign. Pressing the button again usually helps.' },
    { key: 'unknown', label: 'Pressed the button, and nothing more was reported', n: ends.unknown, hint: "They left the page during the browser's question, or had an older copy of the website code." },
  ].filter((d) => d.n > 0).sort((a, b) => b.n - a.n);
}

export function PushOptIn({ installation }: { installation: WebsiteInstallation }): JSX.Element | null {
  const [days, setDays] = useState(30);
  const [source, setSource] = useState('total');
  const q = useQuery({ queryKey: pushOptInKey(installation.id, days), queryFn: () => getPushOptIn(installation.id, days), placeholderData: (previous) => previous });
  if (q.isError) return <ErrorLine error={q.error} />;
  if (!q.data) return null;
  const data = q.data;
  const popup = data.popups.find((p) => p.campaignId === source);
  // A pop-up that is not in this period any more: back to all of them.
  const steps = popup ?? (source === 'own' && data.ownButton ? data.ownButton : data.total);
  const chosen = popup ? source : steps === data.ownButton ? 'own' : 'total';
  const { now, added, ended, renewed } = data.subscribers;
  return (
    <section aria-labelledby="push-opt-in-title" className="space-y-4 rounded-lg border border-app-border bg-app-card p-3" data-testid="push-opt-in">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id="push-opt-in-title" className="text-sm font-medium text-app-text">How visitors subscribe</h3>
          <p className="text-sm text-app-muted" data-testid="push-opt-in-subscribers">
            {count(now)} {now === 1 ? 'subscriber' : 'subscribers'} now · {count(added)} new and {count(ended)} ended in {days} days
            {renewed > 0 && ` · ${count(renewed)} renewed without the visitor doing anything`}
          </p>
        </div>
        <div className="flex max-w-full flex-wrap gap-2">
          {(data.popups.length > 1 || data.ownButton) && (
            <select aria-label="Offered by" value={chosen} onChange={(e) => setSource(e.target.value)} className={selectClass} data-testid="push-opt-in-source">
              <option value="total">All pop-ups</option>
              {data.popups.map((p) => <option key={p.campaignId} value={p.campaignId}>{p.name}</option>)}
              {data.ownButton && <option value="own">Your own button</option>}
            </select>
          )}
          <select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))} className={selectClass} data-testid="push-opt-in-days">
            {[7, 30, 90].map((n) => <option key={n} value={n}>Last {n} days</option>)}
          </select>
        </div>
      </div>

      {steps.shown === 0 ? (
        <p className="text-sm text-app-muted" data-testid="push-opt-in-empty">
          No pop-up offered notifications in this time. Turn on one made from the template &ldquo;Push opt-in prompt&rdquo;: visitors who accepted website marketing see it.
        </p>
      ) : (
        <Steps steps={steps} own={chosen === 'own'} drops={dropOuts(steps, { origin: installation.origin, askAgainDays: data.askAgainDays })} />
      )}

      <AskAgain installation={installation} days={data.askAgainDays} />
    </section>
  );
}

function Steps({ steps, own, drops }: { steps: PushOptInSteps; own: boolean; drops: DropOut[] }): JSX.Element {
  const rows = [
    ...(own ? [] : [{ label: 'Saw the offer', n: steps.shown, color: '#3b82f6' }]),
    { label: 'Pressed the button', n: steps.pressed, color: '#8b5cf6' },
    { label: 'Subscribed', n: steps.ends.subscribed, color: '#10b981' },
  ];
  return (
    <div className="space-y-4">
      <div className="space-y-2" data-testid="push-opt-in-steps">
        {rows.map((row, i) => {
          const pct = Math.round((row.n / steps.shown) * 100);
          return (
            <div key={row.label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="text-app-text">{row.label}</span>
                <span className="text-app-muted">{count(row.n)}{i > 0 && ` · ${pct}%`}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-app-muted/15"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: row.color }} /></div>
            </div>
          );
        })}
      </div>
      {drops.length > 0 && (
        <div>
          <h4 className="mb-1 text-xs font-medium text-app-text">Where the others stopped</h4>
          <ul className="divide-y divide-app-border" data-testid="push-opt-in-drops">
            {drops.map((d) => (
              <li key={d.key} className="flex items-start justify-between gap-3 py-2 text-xs">
                <span className="min-w-0"><span className="text-app-text">{d.label}</span>{d.hint && <span className="mt-0.5 block break-words text-app-muted">{d.hint}</span>}</span>
                <span className="shrink-0 font-medium text-app-text">{count(d.n)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-app-muted">These steps count browsers that accepted analytics, each one once. The number of subscribers counts everybody, so it can be higher.</p>
    </div>
  );
}

function AskAgain({ installation, days }: { installation: WebsiteInstallation; days: number }): JSX.Element {
  const qc = useQueryClient();
  const [value, setValue] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (askAgainDays: number) => savePushAskAgain(installation.id, askAgainDays),
    onSuccess: ({ askAgainDays }) => {
      qc.setQueriesData<OptIn>({ queryKey: pushOptInKey(installation.id) }, (old) => old && { ...old, askAgainDays });
      setValue(null);
    },
  });
  const ok = value !== null && /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_DAYS;
  return (
    <div className="border-t border-app-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-app-text" data-testid="push-ask-again-summary">
          Whoever closes the offer is not asked again for {days} {days === 1 ? 'day' : 'days'}, by any pop-up
        </p>
        {value === null && <Button onClick={() => setValue(String(days))} testId="push-ask-again-edit">Change</Button>}
      </div>
      {value !== null && (
        <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); if (ok) save.mutate(Number(value)); }}>
          <Field label="Days until a visitor is asked again">
            <input type="number" min={1} max={MAX_DAYS} value={value} onChange={(e) => setValue(e.target.value)} className={`${inputClass} !w-24`} data-testid="push-ask-again-days" />
          </Field>
          <p className="text-xs text-app-muted">It counts from the day they closed it, also for those who already did. A pop-up&rsquo;s own limits still count, and a browser that was told no is never asked again.</p>
          {!ok && <p role="alert" className="text-sm text-red-600" data-testid="push-ask-again-problem">Choose a number from 1 to {MAX_DAYS}.</p>}
          <ErrorLine error={save.error} />
          <div className="flex gap-2">
            <Button kind="primary" type="submit" disabled={!ok || save.isPending} testId="push-ask-again-save">{save.isPending ? 'Saving…' : 'Save'}</Button>
            <Button onClick={() => { save.reset(); setValue(null); }} disabled={save.isPending}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}
