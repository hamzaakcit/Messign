import { useRef, useState } from 'react';
import { Building2, Reply } from 'lucide-react';
import { setCompany, setReplyTo, type Company } from '../settingsApi';
import { addressProblem, bottomLines, companyText, elsewhere, isAddress, NOT_AN_ADDRESS, NUMBER, numberLooksWrong, plainNumber, replyText } from '../state/sender';
import { Frame, Rule, useRuleSave, Wrong, type FormProps, type RowProps } from './RuleRow';

/** Where answers go, and who an email is from, as rows of Settings (LW-08). Both are written into every email. */
export function SenderRows(p: RowProps): JSX.Element {
  const lacks = (code: string): boolean => p.s.sending === 'on' && p.s.missing.some((m) => m.code === code);
  return (
    <>
      <Rule {...p} id="reply" icon={Reply} title="Where answers go" text={replyText(p.s)} tag={p.s.sender.replyTo ? 'Change' : 'Choose'} red={lacks('no_reply_address')} form={ReplyForm} />
      <Rule {...p} id="company" icon={Building2} title="At the bottom of every email" text={companyText(p.s)} tag={p.s.sender.company ? 'Change' : 'Add'} red={lacks('no_company')} form={CompanyForm} />
    </>
  );
}

function ReplyForm({ s, done, cancel }: FormProps): JSX.Element {
  const [typed, setTyped] = useState(s.sender.replyTo ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const save = useRuleSave(setReplyTo, () => done('Where answers go is saved.'));
  const other = elsewhere(typed, s.connections.email.domain);
  const shown = problem ?? addressProblem(save.error, typed);
  return (
    <Frame save="Save" failed={save.isError && !shown} busy={save.isPending} cancel={cancel}
      onSubmit={() => {
        if (isAddress(typed)) { save.mutate(typed.trim(), { onError: () => field.current?.focus() }); return; }
        setProblem(NOT_AN_ADDRESS);
        field.current?.focus();
      }}>
      <label htmlFor="rule-reply" className="lw-rule-label">When somebody answers your email, it goes to</label>
      <input ref={field} id="rule-reply" className="lw-input lw-rule-field" type="email" inputMode="email" autoComplete="off" spellCheck={false} maxLength={254} value={typed}
        aria-invalid={shown ? true : undefined} aria-describedby={shown ? 'rule-problem rule-reply-is' : 'rule-reply-is'}
        onChange={(e) => { setTyped(e.target.value); setProblem(null); save.reset(); }} />
      {shown && <Wrong>{shown}</Wrong>}
      <p className="lw-hint lw-rule-is" id="rule-reply-is" aria-live="polite" data-testid="reply-is">{other ? `${other} is not the address of your shop. That is fine if it is yours.` : ' '}</p>
      <p className="lw-hint">Choose an address that somebody reads. People also see it at the bottom of your emails.</p>
    </Frame>
  );
}

const KINDS: Array<[Company['kind'], string]> = [['company', 'A company, or a trader in the trade registry'], ['trader', 'A sole trader (esnaf)']];
type Field = 'name' | 'number' | 'address';

function CompanyForm({ s, done, cancel }: FormProps): JSX.Element {
  const now = s.sender.company;
  const [kind, setKind] = useState<Company['kind']>(now?.kind ?? 'company');
  const [name, setName] = useState(now?.name ?? '');
  const [number, setNumber] = useState(now?.number ?? '');
  const [address, setAddress] = useState(now?.address ?? '');
  const [problem, setProblem] = useState<{ field: Field; text: string } | null>(null);
  const fields = { name: useRef<HTMLInputElement>(null), number: useRef<HTMLInputElement>(null), address: useRef<HTMLInputElement>(null) };
  const save = useRuleSave(setCompany, () => done('The lines at the bottom of your emails are saved.'));
  const { label, hint, wrong, ok } = NUMBER[kind];
  const lines = bottomLines(kind, name, number, address, s.sender.replyTo);
  const markup = /[<>{}]/;
  const check = (): { field: Field; text: string } | null => {
    if (name.trim().length < 2) return { field: 'name', text: kind === 'company' ? 'Write the name of your company.' : 'Write your name and surname.' };
    if (markup.test(name)) return { field: 'name', text: 'The name cannot have the signs < > { }.' };
    if (!ok.test(plainNumber(number))) return { field: 'number', text: wrong };
    if (address.trim() && address.trim().length < 5) return { field: 'address', text: 'Write the full address, or leave it empty.' };
    return markup.test(address) ? { field: 'address', text: 'The address cannot have the signs < > { }.' } : null;
  };
  const input = (field: Field, id: string, value: string, set: (v: string) => void, over: { hint?: string; max: number; numeric?: boolean }): JSX.Element => (<>
    <input ref={fields[field]} id={id} className="lw-input lw-rule-field" autoComplete="off" spellCheck={false} inputMode={over.numeric ? 'numeric' : undefined} maxLength={over.max} value={value}
      aria-invalid={problem?.field === field ? true : undefined}
      aria-describedby={[problem?.field === field && 'rule-problem', over.hint].filter(Boolean).join(' ') || undefined}
      onChange={(e) => { set(e.target.value); setProblem(null); }} />
    {problem?.field === field && <Wrong>{problem.text}</Wrong>}
  </>);
  return (
    <Frame save="Save" failed={save.isError} busy={save.isPending} cancel={cancel}
      onSubmit={() => {
        const found = check();
        setProblem(found);
        if (found) fields[found.field].current?.focus();
        else save.mutate({ kind, name: name.trim(), number: plainNumber(number), address: address.trim() || null });
      }}>
      <fieldset className="lw-choices">
        <legend className="lw-rule-label">You are</legend>
        {KINDS.map(([k, words]) => <label key={k}><input type="radio" name="rule-kind" checked={kind === k} onChange={() => { setKind(k); setProblem(null); }} /><span>{words}</span></label>)}
      </fieldset>
      <div className="lw-rule-fields">
        <div>
          <label htmlFor="rule-company" className="lw-rule-label">{kind === 'company' ? 'Company name' : 'Name and surname'}</label>
          {input('name', 'rule-company', name, setName, { hint: 'rule-name-hint', max: 200 })}
          <p className="lw-hint" id="rule-name-hint">{kind === 'company' ? 'The full name, as it is registered (ticaret unvanı).' : 'Your shop name does not replace it.'}</p>
        </div>
        <div>
          <label htmlFor="rule-number" className="lw-rule-label">{label}</label>
          {input('number', 'rule-number', number, setNumber, { hint: 'rule-number-hint rule-number-is', max: 24, numeric: true })}
          <p className="lw-hint" id="rule-number-hint">{hint}</p>
          <p className="lw-hint lw-rule-doubt" id="rule-number-is" aria-live="polite" data-testid="number-is">{numberLooksWrong(kind, number) ? 'One digit looks wrong. Please compare it with your document once more.' : ''}</p>
        </div>
        <div>
          <label htmlFor="rule-address" className="lw-rule-label">Address <i>if you want it there</i></label>
          {input('address', 'rule-address', address, setAddress, { max: 300 })}
        </div>
      </div>
      <figure className="lw-bottom" data-testid="bottom-is">
        <figcaption>What people see at the bottom</figcaption>
        {lines.length ? <p>{lines.map((l) => <span key={l}>{l}</span>)}</p> : <p><span>Nothing yet</span></p>}
      </figure>
      {!s.sender.replyTo && <p className="lw-hint lw-rule-is" data-testid="bottom-lacks">Also choose where answers go, so that people can reach you.</p>}
      <p className="lw-hint">In Turkey these details belong in every promotional email. I write them as you enter them and cannot check them. The unsubscribe link is always there, and nobody can take it out.</p>
    </Frame>
  );
}
