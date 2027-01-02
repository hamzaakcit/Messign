import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { changeGroup, makeGroup, sizeOfRule, type Group, type Groups } from '../groups/groupsApi';
import { START, TIMES, WHEN, amounts, nameOf, ruleOf, sentenceOf, type Sentence } from '../groups/sentence';
import { failure } from '../people/data';
import { count, money } from '../people/words';
import { LwButton } from './parts';

/** Making a group, or changing one (LW-05): one sentence, and how many people it finds while it is being written. */
export function GroupDialog({ asked, all, onClose, onSaved }: {
  /** The group to change, `new` for a new one, null while the dialog is closed. */
  asked: Group | 'new' | null; all: Groups; onClose: () => void; onSaved: (saved: { id: string; name: string }, write: boolean) => void;
}): JSX.Element {
  return (
    <Dialog.Root open={asked !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        {asked && (
          <Dialog.Content className="lw-dialog lw-group-dialog" aria-describedby={undefined} data-testid="group-dialog"
            onCloseAutoFocus={(e) => { e.preventDefault(); if (!document.querySelector('[role="dialog"]')) document.querySelector<HTMLElement>(asked === 'new' ? '[data-testid="make-group"]' : `[data-testid="group-edit-${asked.ref}"]`)?.focus(); }}>
            <Form group={asked === 'new' ? null : asked} all={all} onSaved={onSaved} />
            <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
          </Dialog.Content>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Form({ group, all, onSaved }: { group: Group | null; all: Groups; onSaved: (saved: { id: string; name: string }, write: boolean) => void }): JSX.Element {
  const qc = useQueryClient();
  const { currency } = all;
  /** Null: the rule says more than this sentence can, so only the name can change here. */
  const [say, setSay] = useState<Sentence | null>(group ? sentenceOf(group.definition.where) : START);
  /** Until somebody writes a name, it follows the sentence. */
  const [own, setOwn] = useState<string | null>(group && !(say && group.name === nameOf(say, currency)) ? group.name : null);
  const [tried, setTried] = useState(false);
  const name = own ?? (say ? nameOf(say, currency) : '');
  const where = say ? ruleOf(say) : group!.definition.where;

  const size = useQuery({ queryKey: ['engage', 'groups', 'size', where], queryFn: () => sizeOfRule(where), placeholderData: keepPreviousData, staleTime: 30_000 });
  const save = useMutation({
    mutationFn: async (_: { write: boolean }) => (group ? changeGroup(group.ref, name.trim(), where) : makeGroup(name.trim(), where)),
    onSuccess: async ({ segment }, { write }) => {
      await Promise.all([['engage', 'groups'], ['engage', 'segments'], ['engage', 'customers']].map((queryKey) => qc.invalidateQueries({ queryKey })));
      onSaved(segment, write);
    },
  });
  const taken = all.groups.some((g) => g.ref !== group?.ref && g.name.toLowerCase() === name.trim().toLowerCase());
  const problem = !name.trim() ? 'Give the group a name.' : taken ? 'You already have a group with this name.' : null;
  const go = (write: boolean): void => { setTried(true); if (!problem && !save.isPending) save.mutate({ write }); };
  const said = tried && problem ? problem : save.isError ? failure(save.error) : null;

  const choose = (key: 'times' | 'when', label: string, options: ReadonlyArray<{ id: string; words: string }>): JSX.Element => (
    <select value={say![key]} onChange={(e) => setSay({ ...say!, [key]: e.target.value })} aria-label={label} data-testid={`group-${key}`}>
      {options.map((o) => <option key={o.id} value={o.id}>{o.words}</option>)}
    </select>
  );
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); go(false); }} noValidate>
      <Dialog.Title>{group ? 'Change the group' : 'Make a group'}</Dialog.Title>
      {say ? (
        <p className="lw-sentence">
          People who {choose('times', 'How often they bought', TIMES)}{' '}
          {say.times !== '0' && (
            <>
              {choose('when', 'When they bought', WHEN)}{' '}
              <span>and spent{' '}
              <select value={say.spent} onChange={(e) => setSay({ ...say, spent: Number(e.target.value) })} aria-label="How much they spent in total" data-testid="group-spent">
                <option value={0}>any amount</option>
                {amounts(currency, say.spent).map((a) => <option key={a} value={a}>more than {money(a, currency)} in total</option>)}
              </select></span>
            </>
          )}
        </p>
      ) : <p className="lw-hint">This group has a rule that is more detailed than a sentence. It stays as it is; you can change the name here.</p>}
      <p className={size.isPlaceholderData ? 'lw-size lw-size-old' : 'lw-size'} role="status" data-testid="group-count">
        {size.data ? <><b>{count(size.data.emailable)}</b> <span>{size.data.count === 0 ? 'Nobody fits right now' : `of ${count(size.data.count)} ${size.data.count === 1 ? 'person gets' : 'people get'} your emails`}</span></>
          : <span>{size.isError ? 'I could not count them. You can still save the group.' : 'Counting…'}</span>}
      </p>
      <label className="lw-label" htmlFor="group-name">Name</label>
      <input id="group-name" className="lw-input" value={name} onChange={(e) => setOwn(e.target.value)} autoComplete="off" maxLength={120} data-testid="group-name" />
      <p className="lw-hint">
        {group?.usedBy.length ? `“${group.usedBy[0]}” keeps going to the people it was approved for. Change it there too if you want the new rule.` : 'The group stays up to date by itself.'}
      </p>
      {said && <p role="alert" className="lw-problem" data-testid="group-problem">{said}</p>}
      <div className="lw-side-do">
        <LwButton type="submit" kind="main" disabled={save.isPending} testId="group-save">{save.isPending ? 'Saving…' : 'Save the group'}</LwButton>
        <LwButton onClick={() => go(true)} disabled={save.isPending || size.data?.emailable === 0} testId="group-save-write">Save and write to them</LwButton>
      </div>
    </form>
  );
}
