import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MoonStar } from 'lucide-react';
import { getPushLimits, pushLimitsKey, savePushLimits, type PushLimits as Limits, type WebsiteInstallation } from './websiteApi';
import { Button, ErrorLine, Field, inputClass } from './ui';

/** PX-07 (ADR-046): when a visitor is left in peace, and how many campaigns one subscriber gets in a week. The server keeps both, whatever a campaign says. */

const MAX = 50;

export function limitsSummary({ quietHours, weeklyMax }: Limits): string {
  return [
    quietHours ? `Nothing arrives from ${quietHours.start} to ${quietHours.end}, on each visitor's own clock` : 'Notifications arrive at any hour',
    weeklyMax === null ? 'no weekly limit' : `at most ${weeklyMax} a week for one subscriber`,
  ].join(' · ');
}

export function PushLimits({ installation }: { installation: WebsiteInstallation }): JSX.Element | null {
  const q = useQuery({ queryKey: pushLimitsKey(installation.id), queryFn: () => getPushLimits(installation.id) });
  const [editing, setEditing] = useState(false);
  if (q.isError) return <ErrorLine error={q.error} />;
  if (!q.data) return null;
  return (
    <div className="rounded-lg border border-app-border bg-app-card p-3" data-testid="push-limits">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-sm text-app-text">
          <MoonStar className="h-4 w-4 shrink-0 text-app-muted" aria-hidden="true" />
          <span data-testid="push-limits-summary">{limitsSummary(q.data)}</span>
        </p>
        {!editing && <Button onClick={() => setEditing(true)} testId="push-limits-edit">Change</Button>}
      </div>
      {editing && <LimitsForm installation={installation} limits={q.data} onDone={() => setEditing(false)} />}
    </div>
  );
}

function LimitsForm({ installation, limits, onDone }: { installation: WebsiteInstallation; limits: Limits; onDone: () => void }): JSX.Element {
  const qc = useQueryClient();
  const [quiet, setQuiet] = useState(limits.quietHours !== null);
  const [hours, setHours] = useState(limits.quietHours ?? { start: '22:00', end: '09:00' });
  const [limited, setLimited] = useState(limits.weeklyMax !== null);
  const [max, setMax] = useState(String(limits.weeklyMax ?? 3));
  const save = useMutation({
    mutationFn: () => savePushLimits(installation.id, { quietHours: quiet ? hours : null, weeklyMax: limited ? Number(max) : null }),
    onSuccess: (next) => { qc.setQueryData(pushLimitsKey(installation.id), next); onDone(); },
  });
  const problem = quiet && (!hours.start || !hours.end) ? 'Choose both hours.'
    : quiet && hours.start === hours.end ? 'Choose two different hours.'
    : limited && !(/^\d+$/.test(max) && Number(max) >= 1 && Number(max) <= MAX) ? `Choose a number from 1 to ${MAX}.` : null;
  return (
    <form className="mt-3 space-y-4 border-t border-app-border pt-3" onSubmit={(e) => { e.preventDefault(); if (!problem) save.mutate(); }}>
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-medium text-app-text">
          <input type="checkbox" checked={quiet} onChange={(e) => setQuiet(e.target.checked)} data-testid="push-quiet" /> Quiet hours
        </label>
        {quiet && (
          <div className="flex flex-wrap gap-3">
            <Field label="From"><input type="time" value={hours.start} onChange={(e) => setHours({ ...hours, start: e.target.value })} className={`${inputClass} !w-auto`} data-testid="push-quiet-start" /></Field>
            <Field label="To"><input type="time" value={hours.end} onChange={(e) => setHours({ ...hours, end: e.target.value })} className={`${inputClass} !w-auto`} data-testid="push-quiet-end" /></Field>
          </div>
        )}
        <p className="text-xs text-app-muted">
          What is due in these hours waits until they end, on the clock of each visitor. For someone whose time zone is not known, the clock is {limits.timeZone}.
        </p>
      </div>
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-medium text-app-text">
          <input type="checkbox" checked={limited} onChange={(e) => setLimited(e.target.checked)} data-testid="push-limited" /> Weekly limit
        </label>
        {limited && (
          <Field label="Campaigns in seven days"><input type="number" min={1} max={MAX} value={max} onChange={(e) => setMax(e.target.value)} className={`${inputClass} !w-24`} data-testid="push-weekly-max" /></Field>
        )}
        <p className="text-xs text-app-muted">Someone who already got that many is left out of the next one, and does not get it later. A browser counts as one subscriber.</p>
      </div>
      <p className="text-xs text-app-muted">Both also count for campaigns that are already waiting. A test you send to your own browser is never held back.</p>
      {problem && <p role="alert" className="text-sm text-red-600" data-testid="push-limits-problem">{problem}</p>}
      <ErrorLine error={save.error} />
      <div className="flex gap-2">
        <Button kind="primary" type="submit" disabled={problem !== null || save.isPending} testId="push-limits-save">{save.isPending ? 'Saving…' : 'Save'}</Button>
        <Button onClick={onDone} disabled={save.isPending}>Cancel</Button>
      </div>
    </form>
  );
}
