/**
 * Reads the list a shop exports, in the browser (LW-03). Files come from many stores and spreadsheets: comma, semicolon or
 * tab between the columns, UTF-8 or the old Turkish Windows letters, with or without a header row. Nothing leaves the
 * computer here; `columns.ts` decides what is sent.
 */

export class FileProblem extends Error {}

export interface CustomerFile {
  name: string;
  headers: string[];
  /** `line` is the row number a spreadsheet shows for it. */
  rows: Array<{ line: number; cells: string[] }>;
  /** False when the first row is already a customer. The headers are then "Column 1", "Column 2". */
  hasHeader: boolean;
}

export const MAX_FILE_BYTES = 60 * 1024 * 1024;
/** As many as the server is tested with. */
export const MAX_ROWS = 100_000;
export const LOOKS_LIKE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

const EXCEL = 'This is a spreadsheet file, not a CSV file. Open it in Excel, Numbers or Google Sheets, save it as CSV, and choose that file here.';

function textOf(bytes: Uint8Array): string {
  const starts = (...codes: number[]): boolean => codes.every((c, i) => bytes[i] === c);
  if (bytes.length === 0) throw new FileProblem('This file is empty.');
  // A zip (xlsx, numbers, ods) or an old Office file. Some stores also call a web page ".xls".
  if (starts(0x50, 0x4b, 0x03, 0x04) || starts(0xd0, 0xcf, 0x11, 0xe0)) throw new FileProblem(EXCEL);
  if (starts(0xff, 0xfe)) return new TextDecoder('utf-16le').decode(bytes);
  if (starts(0xfe, 0xff)) return new TextDecoder('utf-16be').decode(bytes);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1254').decode(bytes); // what a Turkish Excel writes unless "UTF-8" is chosen
  }
  if (text.includes('\0')) throw new FileProblem('This file is not a list. Export your customers as a CSV file and choose that.');
  if (/^\s*<(!doctype|html|table|\?xml|meta)/i.test(text)) throw new FileProblem(EXCEL);
  return text;
}

const SEPARATORS = [',', ';', '\t'] as const;

/** The separator that the first line uses most, outside quotes. */
function separatorOf(line: string): string {
  const outside = line.replace(/"[^"]*"/g, '');
  const counts = SEPARATORS.map((s) => outside.split(s).length);
  return SEPARATORS[counts.indexOf(Math.max(...counts))]!;
}

/** Every record of the text with its row number. Quoted cells may hold separators, quotes and line breaks. */
function records(text: string, separator: string): Array<{ line: number; cells: string[] }> {
  const out: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = []; let cell = ''; let quoted = false; let line = 1;
  const endRecord = (): void => {
    cells.push(cell.trim());
    if (cells.some(Boolean)) out.push({ line, cells });
    if (out.length > MAX_ROWS + 1) throw new FileProblem(`This list is too long. Split it into files of up to ${MAX_ROWS.toLocaleString('en-US')} rows.`);
    cells = []; cell = ''; line++;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (ch === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (ch === separator) { cells.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; endRecord(); }
    else cell += ch;
  }
  if (quoted) throw new FileProblem('This file ends in the middle of a cell. Export it again and choose the new file.');
  if (cell !== '' || cells.length > 0) endRecord();
  return out;
}

export function parseCustomerFile(name: string, bytes: Uint8Array): CustomerFile {
  let text = textOf(bytes).replace(/^\ufeff/, '');
  let separator: string | undefined;
  const hint = /^sep=(.)\r?\n/i.exec(text); // a line for Excel only, which it does not show as a row
  if (hint) { separator = hint[1]; text = text.slice(hint[0].length); }
  const all = records(text, separator ?? separatorOf(/^\s*(.*)$/m.exec(text)?.[1] ?? ''));
  const first = all[0];
  if (!first) throw new FileProblem('This file is empty.');
  const hasHeader = !first.cells.some((c) => LOOKS_LIKE_EMAIL.test(c));
  const rows = hasHeader ? all.slice(1) : all;
  if (rows.length === 0) throw new FileProblem('This file has the names of the columns, but no customers.');
  // Spreadsheets often write a few empty columns at the end.
  const used = (cells: string[]): number => { let n = cells.length; while (n > 0 && !cells[n - 1]) n--; return n; };
  const width = all.reduce((w, r) => Math.max(w, used(r.cells)), 0);
  const headers = Array.from({ length: width }, (_, i) => (hasHeader && first.cells[i]?.replace(/\s+/g, ' ')) || `Column ${i + 1}`);
  return { name, headers, rows, hasHeader };
}

export async function readCustomerFile(file: File): Promise<CustomerFile> {
  if (file.size > MAX_FILE_BYTES) throw new FileProblem('This file is too big. Export only the columns you need, or split it.');
  return parseCustomerFile(file.name, new Uint8Array(await file.arrayBuffer()));
}
