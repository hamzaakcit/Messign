import { LOOKS_LIKE_EMAIL, type CustomerFile } from './customerFile';

/**
 * Which column is what, and the list that is sent for checking and loading (LW-03). Only the chosen columns are sent, in the
 * format of docs/onboarding/csv-import-format.md; everything else stays on the shop's computer.
 */

/** Lower case, Turkish letters as plain ones, one space between words: "İzin Tarihi" and "izin_tarihi" become "izin tarihi". */
export const fold = (v: string): string => v.replace(/([a-zçğıöşü])([A-ZÇĞİÖŞÜ])/g, '$1 $2').toLocaleLowerCase('tr').replace(/ı/g, 'i')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const words = (list: string): Set<string> => new Set(list.split(','));
const YES = words('yes,y,true,t,1,evet,e,var,on,x,checked,granted,confirmed,accepted,subscribed,opted in,opt in,abone,onay,onayli,onayladi,onaylandi,onay verdi,onay var,izinli,izin var,izin verdi,izin verildi,kabul,kabul etti,kabul edildi');
const NO = words('no,n,false,f,0,hayir,h,yok,off,none,not subscribed,never subscribed,pending,onaysiz,onay yok,onay vermedi,onay bekliyor,beklemede,izinsiz,izin yok,izin vermedi,izin verilmedi,abone degil,kabul etmedi');
/** The person asked to stop. Not the same as an empty box: it always counts. */
const REFUSED = words('unsubscribed,revoked,opted out,opt out,ret,red,reddetti,reddedildi,iptal,iptal etti,iptal edildi,cikti,ayrildi,abonelikten cikti,abonelik iptal');

export type Answer = 'granted' | 'revoked' | 'not_given';
/** What a cell of the "said yes" column says; null when it cannot be read. An empty cell says nothing. */
export function readAnswer(cell: string): Answer | null {
  if (/^[✓✔☑]$/.test(cell.trim())) return 'granted';
  const v = fold(cell);
  return YES.has(v) ? 'granted' : REFUSED.has(v) ? 'revoked' : NO.has(v) ? 'not_given' : null;
}

/** The day in a cell, at midnight here. Turkish dates put the day first; `monthFirst` is for a column that shows it does not. */
export function readDay(cell: string, monthFirst = false): Date | null {
  const t = cell.trim();
  let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/.exec(t);
  let ymd = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  if (!ymd && (m = /^(\d{1,2})([-./])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/.exec(t))) {
    const [a, b, y] = [Number(m[1]), Number(m[3]), Number(m[4])];
    ymd = [y < 100 ? 2000 + y : y, monthFirst ? a : b, monthFirst ? b : a];
  }
  if (!ymd) return null;
  const [y, mo, d] = ymd as [number, number, number];
  const day = new Date(y, mo - 1, d);
  return day.getFullYear() === y && day.getMonth() === mo - 1 && day.getDate() === d ? day : null;
}

/** "03/25/2026" can only be month first. Without such a row the day comes first. */
export function isMonthFirst(cells: Iterable<string>): boolean {
  let second = false;
  for (const c of cells) {
    const m = /^\s*(\d{1,2})[-/](\d{1,2})[-/]\d{2,4}/.exec(c);
    if (!m) continue;
    if (Number(m[1]) > 12) return false;
    if (Number(m[2]) > 12) second = true;
  }
  return second;
}

/** Column numbers as text, the way a select holds them. '' is "not in this file". */
export interface Columns {
  email: string;
  /** One column ("3"), or first and last name in two ("3+4"). */
  name: string;
  /** A column, or `all`: the shop says that everybody in the list said yes. */
  yes: string;
  when: string;
}
export const EVERYBODY = 'all';

const FIRST_NAME = /^((musteri|uye|kisi) )?(ad|adi|isim|ismi)$|^(first|given) ?name$/;
const LAST_NAME = /^((musteri|uye|kisi) )?(soyad|soyadi|soyisim|soyismi)$|^(last|family) ?name$|^surname$/;
const FULL_NAME = /^((musteri|uye|kisi) )?(ad|adi|isim|ismi) ?(ve )?(soyad|soyadi|soyisim|soyismi)$|^(full |customer |contact |billing )?name$|^(musteri|uye|kisi|alici)$/;
const PERMISSION = /izin|izni|onay|riza|ileti|bulten|abone|kampanya|consent|permission|subscri|newsletter|marketing|opt ?(in|out)|accepts/;
/** Permission for something else, or no permission at all. */
const NOT_EMAIL = /sms|telefon|phone|whatsapp|arama|cagri|kvkk|aydinlatma|sozlesme|cerez|cookie|terms/;
/** "izin tarihi", "opt-in time", "subscribed at" */
const isTime = (name: string): boolean => /tarih|zaman|date|time/.test(name) || name.endsWith(' at');

const SAMPLE = 300;
const share = (cells: string[], fits: (c: string) => boolean): number => {
  const filled = cells.filter(Boolean);
  return filled.length === 0 ? 0 : filled.filter(fits).length / filled.length;
};

/** The first guess. What is not sure stays empty, so the person chooses it. */
export function guessColumns(file: CustomerFile): Columns {
  const names = file.headers.map(fold);
  const column = (i: number): string[] => file.rows.slice(0, SAMPLE).map((r) => r.cells[i] ?? '');
  const best = (score: (name: string, i: number) => number): string => {
    let top = 0; let at = '';
    names.forEach((n, i) => { const s = score(n, i); if (s > top) { top = s; at = String(i); } });
    return at;
  };
  const email = best((n, i) => { const s = share(column(i), (c) => LOOKS_LIKE_EMAIL.test(c)); return s < 0.5 ? 0 : s + (/mail|posta/.test(n) ? 0.2 : 0); })
    || best((n) => (/^(e ?)?(mail|posta)( (adresi|address))?$/.test(n) ? 1 : 0));
  const yes = best((n, i) => (String(i) === email || !PERMISSION.test(n) || isTime(n) || (NOT_EMAIL.test(n) && !/mail|posta/.test(n)) || share(column(i), (c) => readAnswer(c) !== null) < 0.6
    ? 0 : 1 + (/mail|posta/.test(n) ? 1 : 0)));
  const when = best((n, i) => (!PERMISSION.test(n) || !isTime(n) || (NOT_EMAIL.test(n) && !/mail|posta/.test(n)) || share(column(i), (c) => readDay(c) !== null || readDay(c, true) !== null) < 0.6
    ? 0 : 1 + (/mail|posta/.test(n) ? 1 : 0)));
  const last = best((n) => (LAST_NAME.test(n) ? 1 : 0));
  const first = best((n) => (FIRST_NAME.test(n) ? 2 : last && n === 'name' ? 1 : 0));
  const full = best((n) => (FULL_NAME.test(n) ? 1 : 0));
  return { email, name: first && last ? `${first}+${last}` : full || first, yes, when: yes ? when : '' };
}

/** First and last name of a row. A single column with both is split before its last word. */
function nameOf(file: CustomerFile, choice: string, cells: string[]): [string, string] {
  const [a, b] = choice.split('+').map((i) => (cells[Number(i)] ?? '').replace(/\s+/g, ' ').trim());
  if (b !== undefined) return [a!, b];
  const parts = a!.split(' ');
  if (parts.length < 2 || FIRST_NAME.test(fold(file.headers[Number(choice)]!))) return [a!, ''];
  const last = parts.pop()!;
  return [parts.join(' '), last];
}

export interface Given {
  /** Where the people said yes, in the shop's own words. */
  where: string;
  /** One day for the whole list (yyyy-mm-dd), when the file has no column for it. */
  day: string;
}

export interface Prepared {
  csv: string;
  /** Rows with an answer that could not be read, with the first few of them, and rows with an unreadable date. */
  unclear: number; unclearExamples: string[]; badDates: number;
}

const HEADER = ['email', 'first_name', 'last_name', 'consent_email', 'consent_recorded_at', 'consent_evidence_ref'];
const quote = (v: string): string => (/[",;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const clean = (v: string): string => v.replace(/\s+/g, ' ').trim();

/**
 * The list to send. Every row stays on its line of the file, so "row 118" in the answer is row 118 in the spreadsheet; when
 * the file has no header, `lineInFile` takes that one line away again.
 */
export function prepare(file: CustomerFile, columns: Columns, given: Given): Prepared {
  const at = (cells: string[], column: string): string => cells[Number(column)] ?? '';
  const monthFirst = columns.when !== '' && isMonthFirst(file.rows.map((r) => at(r.cells, columns.when)));
  const oneDay = columns.when === '' && given.day ? readDay(given.day) : null;
  const evidence = clean([
    given.where, `File: ${file.name}`,
    ...(columns.yes === EVERYBODY ? ['Said for everybody in the file'] : []), ...(oneDay ? ['The same day was given for everybody'] : []),
  ].join('. ')).slice(0, 300);
  const out: Prepared = { csv: '', unclear: 0, unclearExamples: [], badDates: 0 };
  const lines = [HEADER.join(',')];
  const shift = file.hasHeader ? 0 : 1;
  for (const { line, cells } of file.rows) {
    let answer: Answer | '' = columns.yes === EVERYBODY ? 'granted' : '';
    if (columns.yes !== '' && columns.yes !== EVERYBODY) {
      const cell = at(cells, columns.yes);
      const read = cell === '' ? '' : readAnswer(cell);
      if (read === null) {
        out.unclear++;
        if (out.unclearExamples.length < 2 && !out.unclearExamples.includes(cell)) out.unclearExamples.push(cell);
      } else answer = read;
    }
    let day = oneDay;
    if (answer === 'granted' && columns.when !== '') {
      const cell = at(cells, columns.when);
      day = readDay(cell, monthFirst);
      if (!day && cell !== '') out.badDates++;
    }
    const [first, last] = columns.name === '' ? ['', ''] : nameOf(file, columns.name, cells);
    while (lines.length < line + shift - 1) lines.push('');
    lines.push([
      clean(at(cells, columns.email)), first, last, answer,
      answer === 'granted' && day ? day.toISOString() : '', answer === '' || answer === 'not_given' ? '' : evidence,
    ].map(quote).join(','));
  }
  out.csv = `${lines.join('\n')}\n`;
  return out;
}

export const lineInFile = (file: CustomerFile, sent: number): number => (file.hasHeader ? sent : sent - 1);
