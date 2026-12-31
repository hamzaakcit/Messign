import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { FileUp } from 'lucide-react';
import { EVERYBODY, fold, guessColumns, isMonthFirst, lineInFile, prepare, readDay, type Columns, type Prepared } from '../addCustomers/columns';
import { FileProblem, LOOKS_LIKE_EMAIL, readCustomerFile, type CustomerFile } from '../addCustomers/customerFile';
import { checkList, sendList, type ListCounts } from '../addCustomers/importsApi';
import { LwButton, PageHead } from './parts';
import './addCustomers.css';

/**
 * Bringing the customers a shop already has (LW-03): choose the file, see which column is what and what will happen, then
 * add. The numbers come from the server doing the whole work once and undoing it, so they are what adding really does.
 */

const TITLE = 'Add your customers';
export const count = (n: number): string => n.toLocaleString('en-US');
export const plural = (n: number, one: string, many: string): string => `${count(n)} ${n === 1 ? one : many}`;

export function AddCustomersPage({ onAdded }: { onAdded: (importId: string) => void }): JSX.Element {
  const [chosen, setChosen] = useState<{ file: CustomerFile; id: number } | null>(null);
  const chosenBefore = useRef(0);
  return chosen
    ? <MatchStep key={chosen.id} id={chosen.id} file={chosen.file} onOther={() => setChosen(null)} onAdded={onAdded} />
    : <ChooseStep again={chosenBefore.current > 0} onFile={(file) => setChosen({ file, id: ++chosenBefore.current })} />;
}

/** After a step replaced the one before it, the keyboard and a screen reader start at its title. */
function useStartAtTitle(when: boolean): void {
  useEffect(() => { if (when) document.querySelector<HTMLElement>('.lw-head h1')?.focus(); }, [when]);
}

// ------------------------------------------------------------------------------------------------ choose the file

const EXAMPLE = {
  headers: ['E-posta', 'Ad Soyad', 'E-posta izni', 'İzin tarihi'],
  rows: [['ayse@example.com', 'Ayşe Kaya', 'evet', '14.03.2026'], ['mert@example.com', 'Mert Polat', 'evet', '02.05.2026'], ['ece@example.com', 'Ece Tekin', '', ''], ['onur@example.com', 'Onur Acar', 'hayır', '']],
};

function ChooseStep({ again, onFile }: { again: boolean; onFile: (file: CustomerFile) => void }): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  useStartAtTitle(again);
  const read = useMutation({ mutationFn: readCustomerFile, onSuccess: onFile });
  const take = (file: File | undefined): void => { setOver(false); if (file && !read.isPending) read.mutate(file); };
  return (
    <>
      <PageHead title={TITLE} text="Export them from your store as a CSV file. You check the list before it is added." />
      <div className="lw-add">
        <section className="lw-add-do" aria-label="Your file">
          <div
            className={over ? 'lw-drop lw-drop-over' : 'lw-drop'} data-testid="list-drop"
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); take(e.dataTransfer.files[0]); }}
          >
            <FileUp size={30} strokeWidth={1.7} aria-hidden />
            <p>Drop your file here, or</p>
            <LwButton kind="main" disabled={read.isPending} onClick={() => input.current?.click()} testId="list-choose">{read.isPending ? 'Reading your file…' : 'Choose your customer file'}</LwButton>
            <input
              ref={input} type="file" hidden data-testid="list-file" accept=".csv,.txt,.tsv,.xls,.xlsx,text/csv,text/plain"
              onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }}
            />
          </div>
          {read.isError && <p role="alert" className="lw-problem" data-testid="list-problem">{read.error instanceof FileProblem ? read.error.message : 'I could not read this file. Choose it again, or export a new one.'}</p>}
          <ul className="lw-needs">
            <li><b>An email address</b>One row for each person.</li>
            <li><b>A yes to emails, and its date</b>People without it are added, but get no emails.</li>
          </ul>
          <p className="lw-hint">Only the columns you choose in the next step leave your computer.</p>
        </section>
        <section className="lw-add-see" aria-label="How it can look">
          <h2>This is how it can look</h2>
          <Sample headers={EXAMPLE.headers.map((h) => ({ name: h }))} rows={EXAMPLE.rows} label="An example file" />
        </section>
      </div>
    </>
  );
}

// ------------------------------------------------------------------------------------------ match, check and add

const PLACES = ['At checkout in our shop', 'On a sign-up form', 'On paper, in the shop'];
const ELSEWHERE = 'Somewhere else';
const CHECK_ONLY = 'To be chosen';

const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** The value once it has not changed for a moment, so a check does not start on the way to a choice. */
function useSettled(value: string, ms = 400): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = window.setTimeout(() => setSettled(value), ms); return () => window.clearTimeout(t); }, [value, ms]);
  return settled;
}

function MatchStep({ id, file, onOther, onAdded }: { id: number; file: CustomerFile; onOther: () => void; onAdded: (importId: string) => void }): JSX.Element {
  useStartAtTitle(true);
  const [columns, setColumns] = useState<Columns>(() => guessColumns(file));
  const [place, setPlace] = useState('');
  const [other, setOther] = useState('');
  const [dayText, setDayText] = useState('');
  const uid = useId();

  const needsDay = columns.yes !== '' && columns.when === '';
  const day = needsDay && dayText <= today() ? dayText : '';
  const hasYes = columns.yes !== '' && (columns.when !== '' || day !== '');
  const where = place === ELSEWHERE ? other.trim() : place;

  // Where they said yes does not change any number, so the check does not wait for it.
  const prepared = useMemo(() => prepare(file, columns, { where: CHECK_ONLY, day }), [file, columns, day]);
  const wanted = JSON.stringify([columns.email, columns.yes, columns.when, day]);
  const settled = useSettled(wanted);
  const check = useQuery({
    queryKey: ['engage', 'list-check', id, settled],
    queryFn: ({ signal }) => checkList(prepared.csv, signal),
    enabled: columns.email !== '' && settled === wanted,
    staleTime: Infinity, gcTime: 60_000, retry: false, refetchOnWindowFocus: false, placeholderData: keepPreviousData,
  });
  const fresh = columns.email !== '' && settled === wanted && check.isSuccess && !check.isPlaceholderData;
  const people = fresh ? check.data.people : null;

  const add = useMutation({ mutationFn: () => sendList(prepare(file, columns, { where, day }).csv, false), onSuccess: onAdded });

  const missing = columns.email === '' ? 'Choose the column with the email addresses first.'
    : hasYes && !where ? (place === ELSEWHERE ? 'Write where they said yes first.' : 'Choose where they said yes first.')
      : people && people.added + people.known === 0 ? 'There is nobody to add in this file.' : null;
  const button = add.isPending ? 'Sending your list…'
    : check.isError ? 'Add them'
      : !people ? (columns.email === '' ? 'Add them' : 'Checking your list…')
        : people.added > 0 ? `Add ${plural(people.added, 'person', 'people')}` : people.known > 0 ? `Update ${plural(people.known, 'person', 'people')}` : 'Add them';

  /** A column has one meaning: choosing it here takes it away from where it was. */
  const choose = (key: keyof Columns, value: string): void => setColumns((c) => {
    const next = { ...c, [key]: value };
    for (const k of ['email', 'name', 'yes', 'when'] as const) {
      if (k !== key && value !== '' && value !== EVERYBODY && next[k].split('+').some((i) => value.split('+').includes(i))) next[k] = '';
    }
    return next;
  });
  const options = file.headers.map((h, i) => <option key={i} value={String(i)}>{h}</option>);
  const guessedPair = useMemo(() => guessColumns(file).name, [file]);
  const pairName = guessedPair.includes('+') ? guessedPair.split('+').map((i) => file.headers[Number(i)]).join(' and ') : null;

  return (
    <>
      <PageHead
        title={`${plural(file.rows.length, 'row', 'rows')}. Did I read them right?`} text="I matched your columns. Change one if it is wrong."
        action={<LwButton onClick={onOther} disabled={add.isPending} testId="list-other">Another file</LwButton>}
      />
      <div className="lw-add">
        <section className="lw-add-do" aria-label="Your columns">
          <div className="lw-match">
            <Match label="Email" id={`${uid}e`} value={columns.email} onChange={(v) => choose('email', v)} testId="column-email">
              <option value="">Choose a column</option>{options}
            </Match>
            <Match label="Name" id={`${uid}n`} value={columns.name} onChange={(v) => choose('name', v)} testId="column-name">
              {pairName && <option value={guessedPair}>{pairName}</option>}{options}<option value="">Not in this file</option>
            </Match>
            <Match label="Said yes to emails" id={`${uid}y`} value={columns.yes} onChange={(v) => choose('yes', v)} testId="column-yes">
              {options}<option value={EVERYBODY}>Everybody in this file said yes</option><option value="">Not in this file</option>
            </Match>
            {columns.yes !== '' && (
              <Match label="When they said yes" id={`${uid}w`} value={columns.when} onChange={(v) => choose('when', v)} testId="column-when" hint={<DayHint file={file} column={columns.when} />}>
                {options}<option value="">Not in this file</option>
              </Match>
            )}
            {needsDay && (
              <div className="lw-field">
                <label htmlFor={`${uid}d`}>The day they said yes</label>
                <div>
                  <input id={`${uid}d`} type="date" max={today()} value={dayText} onChange={(e) => setDayText(e.target.value)} aria-describedby={`${uid}dh`} data-testid="list-day" />
                  <p className="lw-hint" id={`${uid}dh`}>{dayText > today() ? 'This day has not come yet.' : 'If it was not the same day for everybody, take the last one.'}</p>
                </div>
              </div>
            )}
          </div>
          {hasYes && (
            <fieldset className="lw-where">
              <legend>Where did they say yes?</legend>
              {[...PLACES, ELSEWHERE].map((p) => (
                <label key={p}><input type="radio" name={`${uid}p`} value={p} checked={place === p} onChange={() => setPlace(p)} /><span>{p}</span></label>
              ))}
              {place === ELSEWHERE && <input type="text" value={other} maxLength={120} onChange={(e) => setOther(e.target.value)} aria-label="Where they said yes" placeholder="For example: at our stand at the book fair" data-testid="list-elsewhere" />}
              <p className="lw-hint">I keep it with each person, so you can show it if somebody asks.</p>
            </fieldset>
          )}
        </section>

        <section className="lw-add-see" aria-label="What is in the file">
          <h2>What happens when you add it</h2>
          {columns.email === '' ? <p className="lw-hint">I need the email addresses to know who is who.</p>
            : check.isError && settled === wanted ? (
              <div className="lw-problem" role="alert">
                <p>I could not check this list. {check.error.message}</p>
                <LwButton onClick={() => void check.refetch()} testId="list-check-again">Check again</LwButton>
              </div>
            ) : check.data ? <Outcome counts={check.data} busy={!fresh} file={file} columns={columns} hasDay={hasYes} prepared={prepared} />
              : <p className="lw-hint" role="status">{file.rows.length > 20_000 ? 'Checking your list. A long one takes up to a minute…' : 'Checking your list…'}</p>}
          <h2>{file.name}</h2>
          <FileSample file={file} columns={columns} />
        </section>

        <div className="lw-add-go">
          <LwButton kind="main" disabled={missing !== null || !people || add.isPending} onClick={() => add.mutate()} aria-describedby={missing ? `${uid}m` : undefined} testId="list-add">{button}</LwButton>
          {missing && <p id={`${uid}m`} className="lw-hint" data-testid="list-missing">{missing}</p>}
          {add.isError && <p role="alert" className="lw-problem">Your list did not go through. {add.error.message} You can send it again: nobody is added twice.</p>}
        </div>
      </div>
    </>
  );
}

function Match({ label, id, value, onChange, testId, hint, children }: {
  label: string; id: string; value: string; onChange: (value: string) => void; testId: string; hint?: ReactNode; children: ReactNode;
}): JSX.Element {
  return (
    <div className="lw-field">
      <label htmlFor={id}>{label}</label>
      <div>
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>{children}</select>
        {hint}
      </div>
    </div>
  );
}

/** Shows how the first date is read: "03/04/2026" is a different day for a Turkish and an American reader. */
function DayHint({ file, column }: { file: CustomerFile; column: string }): JSX.Element | null {
  const text = useMemo(() => {
    if (column === '') return null;
    const cells = file.rows.map((r) => r.cells[Number(column)] ?? '').filter(Boolean);
    const monthFirst = isMonthFirst(cells);
    const example = cells.find((c) => readDay(c, monthFirst));
    if (!example) return 'I cannot read a date in this column.';
    const day = readDay(example, monthFirst)!.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    return `I read “${example}” as ${day}.`;
  }, [file, column]);
  return text ? <p className="lw-hint" data-testid="day-hint">{text}</p> : null;
}

// ------------------------------------------------------------------------------------------------- what will happen

function Outcome({ counts, busy, file, columns, hasDay, prepared }: {
  counts: ListCounts; busy: boolean; file: CustomerFile; columns: Columns; hasDay: boolean; prepared: Prepared;
}): JSX.Element {
  const { people: { added, known, emailable, stopped }, problems } = counts;
  const total = added + known;
  const rowsOf = (...codes: string[]): number => codes.reduce((n, c) => n + (problems[c]?.rows ?? 0), 0);
  const where = (...codes: string[]): string => {
    const lines = codes.flatMap((c) => problems[c]?.lines ?? []).sort((a, b) => a - b).slice(0, 4).map((l) => count(lineInFile(file, l)));
    const more = rowsOf(...codes) - lines.length;
    const list = more > 0 ? [...lines, `${count(more)} more`] : lines;
    return `${rowsOf(...codes) === 1 ? 'row' : 'rows'} ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]}`;
  };

  const whyNot = ['No yes in the file, or they said no.'];
  if (hasDay) {
    const noDay = rowsOf('consent_evidence_missing'); const future = rowsOf('consent_in_future'); const saidNo = rowsOf('consent_said_no');
    if (noDay) whyNot.push(`${plural(noDay, 'yes has', 'yeses have')} no date I can read.`);
    if (future) whyNot.push(`${plural(future, 'date is', 'dates are')} in the future.`);
    if (saidNo) whyNot.push(`${plural(saidNo, 'person', 'people')} said no before, and a file does not change that.`);
  }
  if (prepared.unclear) whyNot.push(`${plural(prepared.unclear, 'answer is', 'answers are')} not clear to me, such as “${prepared.unclearExamples.join('” or “')}”.`);

  const noAddress = ['invalid_email', 'missing_email'] as const;
  const leftOut = [
    ...(rowsOf(...noAddress) ? [`The email address is missing or not complete: ${where(...noAddress)}.`] : []),
    ...(rowsOf('profile_erased') ? [`You deleted their data before: ${where('profile_erased')}.`] : []),
  ];
  return (
    <ul className={busy ? 'lw-sum lw-sum-busy' : 'lw-sum'} aria-busy={busy} aria-live="polite" data-testid="list-outcome" style={{ '--lw-digits': count(Math.max(total, counts.merged_duplicates, counts.rows_rejected)).length } as CSSProperties}>
      <Line id="emailable" n={emailable} tone={emailable ? 'good' : 'bad'} text={emailable === 1 ? 'gets your emails' : 'get your emails'}>
        {columns.yes === '' ? 'Without a yes I write to nobody. Choose the column that says it.' : !hasDay ? 'A yes needs its date. Choose the column, or give one day for everybody.' : 'They said yes, with a date.'}
      </Line>
      {total > emailable && <Line id="silent" n={total - emailable} text={total - emailable === 1 ? 'is added, but gets no emails' : 'are added, but get no emails'}>{whyNot.join(' ')}</Line>}
      {known > 0 && <Line id="known" n={known} text={known === 1 ? 'of them is already here' : 'of them are already here'}>I update them. Nobody is added twice.</Line>}
      {stopped > 0 && <Line id="stopped" n={stopped} tone="bad" text={stopped === 1 ? 'stops getting your emails' : 'stop getting your emails'}>They get them today, but your file has no yes for them any more.</Line>}
      {counts.merged_duplicates > 0 && <Line id="repeated" n={counts.merged_duplicates} text={counts.merged_duplicates === 1 ? 'row repeats a person' : 'rows repeat a person'}>I joined them.</Line>}
      {counts.rows_rejected > 0 && <Line id="left-out" n={counts.rows_rejected} tone="bad" text={counts.rows_rejected === 1 ? 'row is left out' : 'rows are left out'}>{leftOut.join(' ')}</Line>}
    </ul>
  );
}

function Line({ id, n, text, tone, children }: { id: string; n: number; text: string; tone?: 'good' | 'bad'; children: ReactNode }): JSX.Element {
  return <li data-testid={`outcome-${id}`}><b className={tone && `lw-${tone}`}>{count(n)}</b><span>{text}<small>{children}</small></span></li>;
}

// ------------------------------------------------------------------------------------------------ a look at the rows

const SAMPLE_ROWS = 6;
const SAMPLE_COLUMNS = 10;

function FileSample({ file, columns }: { file: CustomerFile; columns: Columns }): JSX.Element {
  const [first, last] = columns.name.split('+');
  const tags = new Map<string, string>([[columns.email, 'Email'], [first ?? '', last ? 'First name' : 'Name'], [last ?? '', 'Last name'], [columns.yes, 'Said yes'], [columns.yes ? columns.when : '', 'When']]);
  tags.delete(''); tags.delete(EVERYBODY);
  const used = [...tags.keys()].map(Number);
  const shown = [...used, ...file.headers.map((_, i) => i).filter((i) => !used.includes(i))].slice(0, SAMPLE_COLUMNS);
  const rest = file.headers.length - shown.length;
  return (
    <>
      <Sample
        label={`The first rows of ${file.name}`}
        headers={shown.map((i) => ({ name: file.headers[i]!, tag: tags.get(String(i)) ?? 'Not used', off: !tags.has(String(i)) }))}
        rows={file.rows.slice(0, SAMPLE_ROWS).map((r) => shown.map((i) => r.cells[i] ?? ''))}
        bad={(cell, i) => String(shown[i]) === columns.email && !LOOKS_LIKE_EMAIL.test(cell)}
      />
      {rest > 0 && <p className="lw-hint">And {plural(rest, 'more column', 'more columns')} that you do not use here.</p>}
    </>
  );
}

function Sample({ label, headers, rows, bad }: {
  label: string; headers: Array<{ name: string; tag?: string; off?: boolean }>; rows: string[][]; bad?: (cell: string, column: number) => boolean;
}): JSX.Element {
  return (
    <div className="lw-sample" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{headers.map((h, i) => <th key={i} scope="col" className={h.off ? 'lw-off' : undefined}>{h.name}{h.tag && fold(h.tag) !== fold(h.name) && <small>{h.tag}</small>}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, y) => (
            <tr key={y}>{r.map((c, i) => <td key={i} className={bad?.(c, i) ? 'lw-bad' : headers[i]?.off ? 'lw-off' : undefined}>{c === '' ? <i>empty</i> : c.length > 60 ? `${c.slice(0, 60)}…` : c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
