import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { codeListEnd, codeListsKey, listCodeLists } from '../codeListsApi';
import { NewCodeList } from '../CodeListsView';
import { getSignupCode, setUpSignupCode, signupCodeKey, type PopupCampaign, type WebsiteInstallation } from '../websiteApi';
import { Button, ErrorLine, Field, Select } from '../ui';

/** PX-11 (ADR-050): whoever sends this form gets a discount code of their own by email. An ordinary journey underneath. */

const REMINDERS = [{ value: '', label: 'No reminder' }, ...[1, 2, 3, 5, 7].map((d) => ({ value: String(d), label: `${d} ${d === 1 ? 'day' : 'days'} before the code ends` }))];

export function SignupCodeCard({ installation, campaign }: { installation: WebsiteInstallation; campaign: PopupCampaign }): JSX.Element | null {
  const qc = useQueryClient();
  const key = signupCodeKey(installation.id, campaign.id);
  const q = useQuery({ queryKey: key, queryFn: () => getSignupCode(installation.id, campaign.id) });
  const [open, setOpen] = useState(false);
  if (q.isError) return <ErrorLine error={q.error} />;
  if (!q.data) return null;
  const { asks, journey, entered, codes } = q.data;
  // A pop-up without a form for an address has nobody to email.
  if (!journey && !asks.email) return null;
  return (
    <section aria-labelledby="signup-code-title" className="space-y-3 rounded-lg border border-app-border p-3" data-testid="signup-code">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id="signup-code-title" className="text-sm font-medium text-app-text">
            Send a code by email{journey && <span className={`ml-2 rounded px-2 py-0.5 text-xs font-medium ${journey.running ? 'bg-emerald-500/15 text-emerald-700' : 'bg-app-muted/15 text-app-muted'}`} data-testid="signup-code-state">{journey.running ? 'Running' : 'Not running'}</span>}
          </h3>
          <p className="text-sm text-app-muted">Whoever sends this form gets a discount code of their own, and a reminder before it ends. An order stops the reminder.</p>
        </div>
        {!journey && asks.permission && !open && <Button kind="primary" onClick={() => setOpen(true)} testId="signup-code-set-up">Set up</Button>}
      </div>
      {!asks.permission && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-app-text" data-testid="signup-code-no-box">
          This form asks for an address but not for permission to email it, so nobody can get an email. Add an Email Permission box to the form and publish it{journey ? '.' : ' first.'}
        </p>
      )}
      {journey && !journey.running && <p className="text-xs text-app-text" data-testid="signup-code-next">Read the emails under Templates, then approve and activate &ldquo;Kayıt kodu&rdquo; under Journeys. Nothing is sent before that.</p>}
      {journey && (journey.running || entered > 0) && (
        <p className="text-xs text-app-muted" data-testid="signup-code-results">{entered.toLocaleString('en')} sent the form · {codes.toLocaleString('en')} got a code. The emails and orders are in the journey&apos;s results.</p>
      )}
      {open && !journey && (
        <SignupCodeForm installation={installation} campaign={campaign} onClose={() => setOpen(false)}
          onDone={(next) => { qc.setQueryData(key, next); void qc.invalidateQueries({ queryKey: ['engage', 'journeys'] }); void qc.invalidateQueries({ queryKey: ['engage', 'templates'] }); setOpen(false); }} />
      )}
    </section>
  );
}

function SignupCodeForm({ installation, campaign, onDone, onClose }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; onDone: (next: Awaited<ReturnType<typeof setUpSignupCode>>) => void; onClose: () => void;
}): JSX.Element {
  const lists = useQuery({ queryKey: codeListsKey, queryFn: listCodeLists });
  const usable = (lists.data ?? []).filter((l) => !l.ended);
  const [chosen, setChosen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [reminder, setReminder] = useState('2');
  const list = usable.find((l) => l.id === chosen) ?? usable[0];
  const ends = list ? list.validDays !== null || list.endsOn !== null : false;
  const save = useMutation({
    mutationFn: () => setUpSignupCode(installation.id, campaign.id, { listId: list!.id, reminderDays: ends && reminder ? Number(reminder) : null }), onSuccess: onDone,
  });
  if (lists.isPending) return <p className="text-sm text-app-muted">Loading…</p>;
  if (adding || (lists.data && usable.length === 0)) {
    return <div className="border-t border-app-border pt-3"><NewCodeList onSaved={(r) => { setChosen(r.list.id); setAdding(false); }} onCancel={usable.length ? () => setAdding(false) : onClose} /></div>;
  }
  return (
    <div className="space-y-3 border-t border-app-border pt-3" data-testid="signup-code-form">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Codes from">
          <Select value={list?.id ?? ''} onChange={setChosen} ariaLabel="Codes from" testId="signup-code-list" options={usable.map((l) => ({ value: l.id, label: `${l.name}: ${l.left.toLocaleString('en')} left, ${codeListEnd(l)}` }))} />
        </Field>
        {ends && <Field label="Reminder"><Select value={reminder} onChange={setReminder} ariaLabel="Reminder" testId="signup-code-reminder" options={REMINDERS} /></Field>}
      </div>
      <button type="button" onClick={() => setAdding(true)} className="text-xs font-medium text-primary-600 underline">Add another list of codes</button>
      <p className="text-xs text-app-muted">This makes the emails and the journey as drafts. Only visitors who tick the email box get a code.</p>
      <ErrorLine error={lists.error ?? save.error} />
      <div className="flex gap-2">
        <Button kind="primary" onClick={() => save.mutate()} disabled={!list || save.isPending} testId="signup-code-save">{save.isPending ? 'Preparing…' : 'Prepare drafts'}</Button>
        <Button onClick={onClose} disabled={save.isPending}>Cancel</Button>
      </div>
    </div>
  );
}
