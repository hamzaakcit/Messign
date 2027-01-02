import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import type { ShopState, TenantSettings } from '../settingsApi';
import { askRecordsAgain } from '../state/useRecords';
import { STATE_KEY } from '../state/useShopState';
import { LwButton } from './parts';

/**
 * One rule of every email as a row of Settings: it says the rule in one line; an admin opens it, changes it and is back at the
 * same row. One is open at a time. The rules themselves are in RuleRows.tsx (LW-07) and SenderRows.tsx (LW-08); the people of the
 * shop, and who was invited, are rows of the same kind (PeopleRows.tsx, LW-09 and LW-10).
 */
export type RuleId = 'limit' | 'quiet' | 'often' | 'reply' | 'company' | `person-${string}` | `invite-${string}`;
export interface RowProps { s: ShopState; isAdmin: boolean; open: RuleId | null; setOpen: (id: RuleId | null) => void; onSaved: (said: string) => void }

export interface FormProps<S = ShopState> { s: S; done: (said: string) => void; cancel: () => void }

/** `isAdmin`: this person may open the row. `mark` stands in the place of the icon. */
export function Rule<S = ShopState>({ s, isAdmin, open, setOpen, onSaved, id, icon: Icon, mark, title, text, tag = 'Change', red = false, form: Form }: Omit<RowProps, 's'> & {
  s: S; id: RuleId; icon?: LucideIcon; mark?: ReactNode; title: string; text: string; tag?: string; red?: boolean; form: (p: FormProps<S>) => JSX.Element;
}): JSX.Element {
  const button = useRef<HTMLButtonElement>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return undefined;
    const t = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(t);
  }, [saved]);
  const isOpen = isAdmin && open === id;
  /** Back at the row, where the new rule can be read. */
  const back = (): void => { setOpen(null); button.current?.focus(); };
  const line = (
    <>
      {Icon ? <span className="lw-set-icon" aria-hidden><Icon size={22} strokeWidth={1.8} /></span> : mark}
      <span><b>{title}</b><small>{text}</small></span>
    </>
  );
  return (
    <li className={red ? 'lw-set-red' : undefined} data-testid={`rule-${id}`}>
      {isAdmin ? (
        <button ref={button} type="button" className="lw-set lw-rule" aria-expanded={isOpen} aria-controls={isOpen ? `rule-${id}-form` : undefined}
          onClick={() => { setSaved(false); setOpen(isOpen ? null : id); }} data-testid={`rule-${id}-open`}>
          {line}
          <span className={`lw-rule-tag ${saved ? 'lw-rule-saved' : ''}`}>{saved ? <><Check size={17} strokeWidth={2.4} aria-hidden />Saved</> : isOpen ? '' : tag}<ChevronDown size={20} aria-hidden /></span>
        </button>
      ) : <div className="lw-set">{line}</div>}
      {isOpen && (
        <div id={`rule-${id}-form`} className="lw-rule-form">
          <Form s={s} cancel={back} done={(said) => { setSaved(true); back(); onSaved(said); }} />
        </div>
      )}
    </li>
  );
}

/** Saves, waits until the page shows the new rule, and then closes the row. */
export function useRuleSave<A>(run: (input: A) => Promise<TenantSettings>, done: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (settings) => {
      qc.setQueryData(['engage', 'settings'], settings);
      void askRecordsAgain(qc);
      await qc.invalidateQueries({ queryKey: STATE_KEY });
      done();
    },
  });
}

/** What is wrong with a field, right under it: on a phone the end of the form is out of sight while somebody types. */
export const Wrong = ({ children }: { children: ReactNode }): JSX.Element => <p role="alert" id="rule-problem" className="lw-rule-wrong" data-testid="rule-problem">{children}</p>;

/** `also`: one more button, apart from saving and leaving. */
export function Frame({ children, problem, failed, busy, save, cancel, onSubmit, also }: {
  children: ReactNode; also?: ReactNode; problem?: string | null; failed: boolean; busy: boolean; save: string; cancel: () => void; onSubmit: () => void;
}): JSX.Element {
  const submit = (e: FormEvent): void => { e.preventDefault(); if (!busy) onSubmit(); };
  return (
    <form onSubmit={submit} noValidate>
      {children}
      {(problem || failed) && <p role="alert" id="rule-problem" className="lw-problem" data-testid="rule-problem">{problem ?? 'That did not work, so nothing has changed. Try again.'}</p>}
      <div className="lw-rule-do">
        <LwButton kind="main" type="submit" disabled={busy} testId="rule-save">{busy ? 'Saving…' : save}</LwButton>
        <LwButton onClick={cancel} disabled={busy} testId="rule-cancel">Cancel</LwButton>
        {also}
      </div>
    </form>
  );
}
