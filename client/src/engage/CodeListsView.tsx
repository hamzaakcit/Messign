import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addCodes, codeListEnd, codeListsKey, createCodeList, listCodeLists, readCodes, removeUnusedCodes, type CodeList, type CodesAdded } from './codeListsApi';
import { Button, Card, Empty, ErrorLine, Field, Select, inputClass } from './ui';

/** Discount codes (PX-11): the shop puts in the single-use codes it made, and a journey gives each customer one of their own. */

const n = (value: number): string => value.toLocaleString('en');
const plural = (count: number): string => `${n(count)} ${count === 1 ? 'code' : 'codes'}`;
const addedText = (r: CodesAdded): string => `${plural(r.added)} added.${r.alreadyThere ? ` ${n(r.alreadyThere)} ${r.alreadyThere === 1 ? 'was' : 'were'} already in one of your lists.` : ''}`;

function CodesField({ value, onChange, testId }: { value: string; onChange: (v: string) => void; testId: string }): JSX.Element {
  const count = readCodes(value).length;
  return (
    <Field label="Codes" hint={count ? plural(count) : 'One per line. Up to 10,000 at once'}>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={5} spellCheck={false} className={`${inputClass} font-mono text-xs`} data-testid={testId} />
    </Field>
  );
}

export function NewCodeList({ onSaved, onCancel }: { onSaved: (r: CodesAdded) => void; onCancel?: () => void }): JSX.Element {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [end, setEnd] = useState<'days' | 'day' | 'none'>('days');
  const [days, setDays] = useState('14');
  const [lastDay, setLastDay] = useState('');
  const [text, setText] = useState('');
  const codes = readCodes(text);
  const create = useMutation({
    mutationFn: () => createCodeList({ name: name.trim(), codes, ...(end === 'days' ? { validDays: Number(days) } : end === 'day' ? { endsOn: lastDay } : {}) }),
    onSuccess: async (r) => { await qc.invalidateQueries({ queryKey: codeListsKey }); onSaved(r); },
  });
  const ready = name.trim() !== '' && codes.length > 0 && (end === 'none' || (end === 'day' ? lastDay !== '' : /^\d+$/.test(days) && Number(days) >= 1 && Number(days) <= 365));
  return (
    <form className="space-y-3" data-testid="new-code-list" onSubmit={(e) => { e.preventDefault(); if (ready) create.mutate(); }}>
      <p className="text-sm text-app-muted">
        Make single-use codes in your shop system, then paste them here. Your shop decides what a code is worth and until when it works, so set the same end date in both places.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Newsletter 10%" className={inputClass} data-testid="code-list-name" /></Field>
        <Field label="Codes end">
          <Select value={end} onChange={setEnd} ariaLabel="Codes end" testId="code-list-end"
            options={[{ value: 'days', label: 'Some days after someone gets one' }, { value: 'day', label: 'All on the same day' }, { value: 'none', label: 'Never' }]} />
        </Field>
        {end === 'days' && <Field label="Days" hint="1 to 365"><input value={days} onChange={(e) => setDays(e.target.value)} inputMode="numeric" className={inputClass} data-testid="code-list-days" /></Field>}
        {end === 'day' && <Field label="Last day"><input type="date" value={lastDay} onChange={(e) => setLastDay(e.target.value)} className={inputClass} data-testid="code-list-last-day" /></Field>}
      </div>
      <CodesField value={text} onChange={setText} testId="code-list-codes" />
      <ErrorLine error={create.error} />
      <div className="flex gap-2">
        <Button kind="primary" type="submit" disabled={!ready || create.isPending} testId="code-list-save">{create.isPending ? 'Saving…' : 'Save codes'}</Button>
        {onCancel && <Button onClick={onCancel} disabled={create.isPending}>Cancel</Button>}
      </div>
    </form>
  );
}

function CodeListRow({ list, isAdmin }: { list: CodeList; isAdmin: boolean }): JSX.Element {
  const qc = useQueryClient();
  const [open, setOpen] = useState<'add' | 'remove' | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const finish = async (message: string): Promise<void> => { setOpen(null); setText(''); setNote(message); await qc.invalidateQueries({ queryKey: codeListsKey }); };
  const add = useMutation({ mutationFn: () => addCodes(list.id, readCodes(text)), onSuccess: (r) => finish(addedText(r)) });
  const remove = useMutation({ mutationFn: () => removeUnusedCodes(list.id), onSuccess: (r) => finish(`${plural(r.removed)} removed.`) });
  return (
    <li className="space-y-2 rounded-md border border-app-border p-3" data-testid={`code-list-${list.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-app-text">{list.name}</p>
          <p className="text-xs text-app-muted">{n(list.given)} given · {n(list.left)} left · {codeListEnd(list)}</p>
        </div>
        {isAdmin && open === null && (
          <div className="flex flex-wrap gap-2">
            {!list.ended && <Button onClick={() => { setNote(null); setOpen('add'); }}>Add codes</Button>}
            {list.left > 0 && <Button onClick={() => { setNote(null); setOpen('remove'); }}>Remove unused</Button>}
          </div>
        )}
      </div>
      {list.ended ? <p className="text-xs text-app-text">These codes have ended. Nobody gets one any more.</p>
        : list.waiting > 0 && list.left === 0 ? <p role="status" className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-app-text">{n(list.waiting)} {list.waiting === 1 ? 'customer is' : 'customers are'} waiting for a code. Add codes within a week and they get one by themselves.</p>
        : list.left === 0 ? <p className="text-xs text-amber-700">No codes left. Add more before the next customer needs one.</p> : null}
      {note && <p role="status" className="text-xs text-app-text">{note}</p>}
      {open === 'add' && (
        <div className="space-y-2">
          <CodesField value={text} onChange={setText} testId="code-list-more" />
          <ErrorLine error={add.error} />
          <div className="flex gap-2">
            <Button kind="primary" onClick={() => add.mutate()} disabled={!readCodes(text).length || add.isPending} testId="code-list-more-save">{add.isPending ? 'Adding…' : 'Add codes'}</Button>
            <Button onClick={() => setOpen(null)} disabled={add.isPending}>Cancel</Button>
          </div>
        </div>
      )}
      {open === 'remove' && (
        <div role="group" aria-label={`Remove unused codes of ${list.name}`} className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
          <p className="text-sm text-app-text">Remove the {plural(list.left)} that nobody has yet? Codes that customers already have stay theirs. This cannot be undone.</p>
          <ErrorLine error={remove.error} />
          <div className="flex gap-2">
            <Button kind="danger" onClick={() => remove.mutate()} disabled={remove.isPending} testId="code-list-remove-confirm">{remove.isPending ? 'Removing…' : 'Yes, remove them'}</Button>
            <Button onClick={() => setOpen(null)} disabled={remove.isPending}>Keep them</Button>
          </div>
        </div>
      )}
    </li>
  );
}

export function CodeListsPanel({ isAdmin }: { isAdmin: boolean }): JSX.Element {
  const q = useQuery({ queryKey: codeListsKey, queryFn: listCodeLists });
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="space-y-4" data-testid="code-lists">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm text-app-muted">A journey can give each customer a code of their own from a list. One customer gets one code per list.</p>
        {isAdmin && !adding && <Button kind="primary" onClick={() => { setNote(null); setAdding(true); }} testId="code-list-new">New list</Button>}
      </div>
      {!isAdmin && <p className="text-xs text-app-muted">Only a tenant admin can add or remove codes.</p>}
      {adding && <Card title="New list"><NewCodeList onSaved={(r) => { setAdding(false); setNote(addedText(r)); }} onCancel={() => setAdding(false)} /></Card>}
      {note && <p role="status" className="text-sm text-app-text">{note}</p>}
      {q.isPending && <p className="text-sm text-app-muted">Loading…</p>}
      <ErrorLine error={q.error} />
      {q.data && q.data.length === 0 && !adding && <Empty>No codes yet.</Empty>}
      {q.data && q.data.length > 0 && <ul className="space-y-3">{q.data.map((l) => <CodeListRow key={l.id} list={l} isAdmin={isAdmin} />)}</ul>}
    </div>
  );
}
